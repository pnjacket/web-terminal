package api_test

import (
	"bytes"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"web-terminal/session"
)

// TELEMETRY-APP-LOG checks: each test forces one failure or client event and
// asserts its line in the captured log. They redirect the global logger, so
// none of them runs in parallel.

type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func captureLog(t *testing.T) *syncBuffer {
	t.Helper()
	buf := &syncBuffer{}
	prev := log.Writer()
	log.SetOutput(buf)
	t.Cleanup(func() { log.SetOutput(prev) })
	return buf
}

func waitForLog(t *testing.T, buf *syncBuffer, want string) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !strings.Contains(buf.String(), want) {
		if time.Now().After(deadline) {
			t.Fatalf("log line %q not written; log:\n%s", want, buf.String())
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestLogSpawnFailed(t *testing.T) {
	logs := captureLog(t)
	srv := newServerWithSpawn(t, func(*session.Session, func(string)) error {
		return http.ErrHandlerTimeout
	})
	defer srv.Close()

	resp, err := http.Post(srv.URL+"/api/sessions", "application/json", strings.NewReader(`{"name":"doomed"}`))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	waitForLog(t, logs, `session "doomed" spawn failed`)
}

func TestLogPresetPersistFailedOnPut(t *testing.T) {
	logs := captureLog(t)
	path := "/nonexistent-dir/deep/presets.json"
	srv := newServerWithPresetPath(t, path)
	defer srv.Close()

	req, _ := http.NewRequest(http.MethodPut, srv.URL+"/api/presets", strings.NewReader(`{"presets":[],"recentlyUsed":[]}`))
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", resp.StatusCode)
	}
	waitForLog(t, logs, "preset store "+path+": preset persist failed")
}

func TestLogPresetPersistFailedOnUse(t *testing.T) {
	logs := captureLog(t)
	dir := filepath.Join(t.TempDir(), "store")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, "presets.json")
	seed := `{"presets":[{"id":"p1","title":"one","content":"echo 1"}],"recentlyUsed":[]}`
	if err := os.WriteFile(path, []byte(seed), 0o600); err != nil {
		t.Fatal(err)
	}
	srv := newServerWithPresetPath(t, path)
	defer srv.Close()
	// The store is loaded; put a plain file where its directory was, so the
	// next write can neither use nor recreate the directory.
	if err := os.RemoveAll(dir); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dir, nil, 0o600); err != nil {
		t.Fatal(err)
	}

	resp, err := http.Post(srv.URL+"/api/presets/p1/use", "application/json", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500, got %d", resp.StatusCode)
	}
	waitForLog(t, logs, "preset store "+path+": preset persist failed")
}

func TestLogWSUpgradeError(t *testing.T) {
	logs := captureLog(t)
	srv, mgr := newWSTestServer(t)
	defer srv.Close()
	s, err := mgr.Create("plain-get")
	if err != nil {
		t.Fatal(err)
	}

	// A plain GET without upgrade headers fails the WebSocket handshake.
	resp, err := http.Get(srv.URL + "/api/sessions/" + s.ID + "/ws")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	waitForLog(t, logs, "session "+s.ID+" WS upgrade error")
}

func TestLogWSClientAttachDisplaceDetach(t *testing.T) {
	logs := captureLog(t)
	srv, mgr := newWSTestServer(t)
	defer srv.Close()
	s, err := mgr.Create("lifecycle")
	if err != nil {
		t.Fatal(err)
	}

	first := attach(t, srv.URL, mgr, s)
	defer first.Close()
	waitForLog(t, logs, "session "+s.ID+" WS client attached")

	second := attach(t, srv.URL, mgr, s)
	waitForLog(t, logs, "session "+s.ID+" WS client displaced")

	second.Close()
	waitForLog(t, logs, "session "+s.ID+" WS client detached")
}
