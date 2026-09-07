package api_test

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"web-terminal/api"
	"web-terminal/preset"
	"web-terminal/session"
)

func newServerWithSpawn(t *testing.T, spawn func(*session.Session, func(string)) error) *httptest.Server {
	t.Helper()
	mgr := session.NewManagerWithSpawnFn(spawn)
	pm := newTestPresetManager(t)
	staticFS := fstest.MapFS{
		"index.html":   {Data: []byte("<html></html>")},
		"session.html": {Data: []byte("<html></html>")},
	}
	return httptest.NewServer(api.RegisterRoutes(mgr, pm, staticFS))
}

func newServerWithPresetPath(t *testing.T, presetPath string) *httptest.Server {
	t.Helper()
	mgr := session.NewManagerWithSpawnFn(session.MockSpawnFn)
	pm, err := preset.NewManager(presetPath)
	if err != nil {
		t.Fatalf("preset.NewManager: %v", err)
	}
	staticFS := fstest.MapFS{
		"index.html":   {Data: []byte("<html></html>")},
		"session.html": {Data: []byte("<html></html>")},
	}
	return httptest.NewServer(api.RegisterRoutes(mgr, pm, staticFS))
}

// ERR-* row: spawn failure on create surfaces as 500 (plain text, no leak).
func TestErrorCreateSession500(t *testing.T) {
	srv := newServerWithSpawn(t, func(*session.Session, func(string)) error {
		return http.ErrHandlerTimeout
	})
	defer srv.Close()

	resp, err := http.Post(srv.URL+"/api/sessions", "application/json", strings.NewReader(`{"name":"stub"}`))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("spawn failure: expected 500, got %d", resp.StatusCode)
	}
}

// ERR-* row: framework 404 for unknown routes — plain text, no HTML leak.
func TestErrorRouteNotFound404(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	resp, err := http.Get(srv.URL + "/api/unknown")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("GET /api/unknown: expected 404, got %d", resp.StatusCode)
	}
	if ct := resp.Header.Get("Content-Type"); strings.Contains(ct, "text/html") {
		t.Fatalf("expected plain-text 404, got Content-Type %q", ct)
	}
	if !strings.Contains(string(body), "not found") {
		t.Fatalf("expected 'not found' in body, got %q", body)
	}
}

// ERR-* row: framework 405 on a wrong method for an existing path.
func TestErrorMethodNotAllowed405(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	req, _ := http.NewRequest(http.MethodDelete, srv.URL+"/api/presets", nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusMethodNotAllowed {
		t.Fatalf("DELETE /api/presets: expected 405, got %d", resp.StatusCode)
	}
}

// ERR-* row: preset store write failure surfaces as 500.
func TestErrorPutPresets500(t *testing.T) {
	srv := newServerWithPresetPath(t, "/nonexistent-dir/deep/presets.json")
	defer srv.Close()

	req, _ := http.NewRequest(http.MethodPut, srv.URL+"/api/presets", strings.NewReader(`{"presets":[],"recentlyUsed":[]}`))
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("unwritable store: expected 500, got %d", resp.StatusCode)
	}
}
