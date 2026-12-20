package session

import (
	"testing"
	"time"
)

func newBareSession() *Session {
	return &Session{scrollback: newScrollbackBuf(), done: make(chan struct{})}
}

func recvOrNone(ctrl <-chan string) (string, bool) {
	select {
	case v := <-ctrl:
		return v, true
	default:
		return "", false
	}
}

// ADR-0005: with no client attached, posting is a silent no-op.
func TestPostRenamedNoClient(t *testing.T) {
	s := newBareSession()
	s.postRenamed("x") // must not block or panic
}

// ADR-0005: capacity one, the newest name replaces one not yet sent.
func TestPostRenamedNewestWins(t *testing.T) {
	s := newBareSession()
	_, ctrl := s.SetClient(make(chan []byte, 1))

	s.postRenamed("first")
	s.postRenamed("second")
	if v, ok := recvOrNone(ctrl); !ok || v != "second" {
		t.Fatalf("got %q ok=%v, want second", v, ok)
	}
	if v, ok := recvOrNone(ctrl); ok {
		t.Fatalf("queue held a second message %q", v)
	}
}

// A rename pending for a displaced client is discarded; the new client starts empty.
func TestPostRenamedDiscardedOnDisplacement(t *testing.T) {
	s := newBareSession()
	_, ctrl1 := s.SetClient(make(chan []byte, 1))
	s.postRenamed("pending")
	_, ctrl2 := s.SetClient(make(chan []byte, 1))

	if v, ok := recvOrNone(ctrl1); ok {
		t.Fatalf("displaced client still had %q pending", v)
	}
	if v, ok := recvOrNone(ctrl2); ok {
		t.Fatalf("new client inherited %q", v)
	}
	s.postRenamed("later")
	if v, _ := recvOrNone(ctrl2); v != "later" {
		t.Fatalf("new client got %q, want later", v)
	}
	if v, ok := recvOrNone(ctrl1); ok {
		t.Fatalf("displaced client received %q", v)
	}
}

// After the client leaves, posting is a no-op again.
func TestPostRenamedAfterClearClient(t *testing.T) {
	s := newBareSession()
	out := make(chan []byte, 1)
	_, ctrl := s.SetClient(out)
	s.ClearClient(out)
	s.postRenamed("x")
	if v, ok := recvOrNone(ctrl); ok {
		t.Fatalf("cleared client received %q", v)
	}
}

// ADR-0005: a full output queue (ADR-0004 drops output) does not block or drop the rename.
func TestPostRenamedUnaffectedByFullOutput(t *testing.T) {
	s := newBareSession()
	out := make(chan []byte, 1)
	out <- []byte("fills the output queue")
	_, ctrl := s.SetClient(out)

	done := make(chan struct{})
	go func() {
		s.postRenamed("renamed")
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("postRenamed blocked on a full output queue")
	}
	if v, _ := recvOrNone(ctrl); v != "renamed" {
		t.Fatalf("got %q, want renamed", v)
	}
}

// A changing rename posts to the attached client; a same-name rename does not.
func TestRenamePostsOnlyWhenChanged(t *testing.T) {
	m := NewManagerWithSpawnFn(MockSpawnFn)
	s, _ := m.Create("a")
	_, ctrl := s.SetClient(make(chan []byte, 4))

	if _, _, err := m.Rename(s.ID, "a"); err != nil {
		t.Fatal(err)
	}
	if v, ok := recvOrNone(ctrl); ok {
		t.Fatalf("same-name rename posted %q", v)
	}
	if _, _, err := m.Rename(s.ID, "b"); err != nil {
		t.Fatal(err)
	}
	if v, _ := recvOrNone(ctrl); v != "b" {
		t.Fatalf("got %q, want b", v)
	}
}
