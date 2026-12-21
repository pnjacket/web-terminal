package session

import (
	"sync"
	"testing"
	"time"
)

func TestRenameChangesName(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	s, _ := m.Create("old")

	view, changed, err := m.Rename(s.ID, "new")
	if err != nil || !changed {
		t.Fatalf("Rename: changed=%v err=%v", changed, err)
	}
	if view.Name != "new" || view.ID != s.ID {
		t.Fatalf("unexpected view %+v", view)
	}
	if got := m.Views()[0].Name; got != "new" {
		t.Fatalf("Views shows %q, want new", got)
	}
}

// INV-SESSION-NAME-UNIQUE on rename: a name held by another session is refused.
func TestRenameConflict(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	a, _ := m.Create("a")
	m.Create("b")

	if _, _, err := m.Rename(a.ID, "b"); err != ErrNameTaken {
		t.Fatalf("expected ErrNameTaken, got %v", err)
	}
	if got := m.ViewOf(a).Name; got != "a" {
		t.Fatalf("name changed to %q after a refused rename", got)
	}
}

// Uniqueness is exact and case-sensitive, as on create.
func TestRenameCaseSensitive(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	a, _ := m.Create("a")
	m.Create("build")

	if _, _, err := m.Rename(a.ID, "Build"); err != nil {
		t.Fatalf("expected Build to be free, got %v", err)
	}
}

func TestRenameSameNameIsNoOp(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	s, _ := m.Create("same")

	view, changed, err := m.Rename(s.ID, "same")
	if err != nil || changed || view.Name != "same" {
		t.Fatalf("same-name rename: view=%+v changed=%v err=%v", view, changed, err)
	}
}

func TestRenameNotFound(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	if _, _, err := m.Rename("nonexistent", "x"); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}

// A renamed session's old name is free again.
func TestRenameFreesOldName(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	s, _ := m.Create("first")
	if _, _, err := m.Rename(s.ID, "second"); err != nil {
		t.Fatal(err)
	}
	if _, err := m.Create("first"); err != nil {
		t.Fatalf("old name not freed: %v", err)
	}
}

// INV-SESSION-RENAME-PRESERVES: a rename changes only the name.
func TestRenamePreservesSession(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	s, _ := m.Create("keep")
	if _, err := s.WriteToPTY([]byte("hello")); err != nil {
		t.Fatal(err)
	}
	waitFor(t, func() bool { return len(s.ScrollbackSnapshot()) == 5 })
	time.Sleep(50 * time.Millisecond) // the mock stamps LastActive just after the scrollback write

	out := make(chan []byte, 4)
	_, _ = s.SetClient(out)
	before := m.ViewOf(s)

	if _, _, err := m.Rename(s.ID, "kept"); err != nil {
		t.Fatal(err)
	}
	after := m.ViewOf(s)
	if after.ID != before.ID || !after.CreatedAt.Equal(before.CreatedAt) ||
		!after.LastActive.Equal(before.LastActive) || after.Connected != before.Connected {
		t.Fatalf("rename changed more than the name: before=%+v after=%+v", before, after)
	}
	if string(s.ScrollbackSnapshot()) != "hello" {
		t.Fatalf("scrollback changed: %q", s.ScrollbackSnapshot())
	}
	select {
	case <-s.Done():
		t.Fatal("process ended after rename")
	default:
	}
	// The attached client still receives output.
	if _, err := s.WriteToPTY([]byte("!")); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-out:
		if string(got) != "!" {
			t.Fatalf("client got %q", got)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("attached client stopped receiving output after rename")
	}
}

// Two concurrent renames to one free name: exactly one wins. Run with -race.
func TestRenameConcurrentOneWins(t *testing.T) {
	for range 50 {
		m := NewManagerWithSpawnFn(MockSpawnFn)
		a, _ := m.Create("a")
		b, _ := m.Create("b")

		var wg sync.WaitGroup
		errs := make([]error, 2)
		for i, id := range []string{a.ID, b.ID} {
			wg.Add(1)
			go func() {
				defer wg.Done()
				_, _, errs[i] = m.Rename(id, "target")
			}()
		}
		// A concurrent reader must see whole names only.
		wg.Add(1)
		go func() {
			defer wg.Done()
			for range 20 {
				for _, v := range m.Views() {
					if v.Name != "a" && v.Name != "b" && v.Name != "target" {
						t.Errorf("observed name %q", v.Name)
					}
				}
			}
		}()
		wg.Wait()

		wins := 0
		for _, err := range errs {
			switch err {
			case nil:
				wins++
			case ErrNameTaken:
			default:
				t.Fatalf("unexpected error %v", err)
			}
		}
		if wins != 1 {
			t.Fatalf("expected exactly one winner, got %d", wins)
		}
	}
}

func waitFor(t *testing.T, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatal("condition not met in time")
		}
		time.Sleep(5 * time.Millisecond)
	}
}
