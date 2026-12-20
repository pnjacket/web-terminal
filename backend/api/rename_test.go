package api_test

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// createNamed creates a session through the API and returns its id.
func createNamed(t *testing.T, srv *httptest.Server, name string) string {
	t.Helper()
	resp, err := http.Post(srv.URL+"/api/sessions", "application/json",
		strings.NewReader(`{"name":`+jsonString(name)+`}`))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("create %q: %d", name, resp.StatusCode)
	}
	var s struct {
		ID string `json:"id"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&s); err != nil {
		t.Fatal(err)
	}
	return s.ID
}

func jsonString(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}

// patch sends PATCH /api/sessions/{id} with a raw body and returns status and body.
func patch(t *testing.T, srv *httptest.Server, id, body string) (int, string) {
	t.Helper()
	req, err := http.NewRequest(http.MethodPatch, srv.URL+"/api/sessions/"+id, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(b)
}

func listNames(t *testing.T, srv *httptest.Server) map[string]string {
	t.Helper()
	resp, err := http.Get(srv.URL + "/api/sessions")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var list []struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&list); err != nil {
		t.Fatal(err)
	}
	names := map[string]string{}
	for _, s := range list {
		names[s.ID] = s.Name
	}
	return names
}

// API-RENAME-SESSION happy path: 200 with the 5-field session, trimmed name, visible in the list.
func TestRenameSession200(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	id := createNamed(t, srv, "old")

	status, body := patch(t, srv, id, `{"name":"  new  "}`)
	if status != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", status, body)
	}
	var got map[string]any
	if err := json.Unmarshal([]byte(body), &got); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"id", "name", "created_at", "last_active", "connected"} {
		if _, ok := got[k]; !ok {
			t.Errorf("response missing %q: %s", k, body)
		}
	}
	if got["name"] != "new" || got["id"] != id {
		t.Fatalf("unexpected response %s", body)
	}
	if n := listNames(t, srv)[id]; n != "new" {
		t.Fatalf("list shows %q", n)
	}
}

func TestRenameSessionSameName200(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	id := createNamed(t, srv, "same")

	if status, body := patch(t, srv, id, `{"name":"same"}`); status != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", status, body)
	}
}

func TestRenameSessionBadBody(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	id := createNamed(t, srv, "x")

	for _, body := range []string{`{not json`, `{"name":42}`, `{"name":["a"]}`} {
		status, msg := patch(t, srv, id, body)
		if status != http.StatusBadRequest || strings.TrimSpace(msg) != "invalid request body" {
			t.Errorf("body %s: got %d %q", body, status, msg)
		}
	}
}

// INV-SESSION-NAME-REQUIRED / -TRIM / -MAXLEN on the rename path.
func TestRenameSessionInvalidName(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	id := createNamed(t, srv, "x")

	for _, body := range []string{
		`{"name":""}`,
		`{"name":"   "}`,
		`{"name":null}`,
		`{}`,
		`{"name":"` + strings.Repeat("a", 65) + `"}`,
		`{"name":"` + strings.Repeat("界", 65) + `"}`,
	} {
		status, msg := patch(t, srv, id, body)
		if status != http.StatusBadRequest || strings.TrimSpace(msg) != "invalid session name" {
			t.Errorf("body %.40s: got %d %q", body, status, msg)
		}
	}
	if n := listNames(t, srv)[id]; n != "x" {
		t.Fatalf("name changed to %q after rejected renames", n)
	}
}

func TestRenameSessionMaxLenCodePoints(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	id := createNamed(t, srv, "x")

	if status, body := patch(t, srv, id, `{"name":"`+strings.Repeat("界", 64)+`"}`); status != http.StatusOK {
		t.Fatalf("64 code points: expected 200, got %d: %s", status, body)
	}
}

func TestRenameSessionNotFound(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()

	status, msg := patch(t, srv, "00000000-0000-4000-8000-000000000000", `{"name":"x"}`)
	if status != http.StatusNotFound || strings.TrimSpace(msg) != "session not found" {
		t.Fatalf("got %d %q", status, msg)
	}
}

// INV-SESSION-NAME-UNIQUE on the rename path.
func TestRenameSessionConflict(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	a := createNamed(t, srv, "a")
	createNamed(t, srv, "b")

	status, msg := patch(t, srv, a, `{"name":"b"}`)
	if status != http.StatusConflict || strings.TrimSpace(msg) != "session name already in use" {
		t.Fatalf("got %d %q", status, msg)
	}
}

// Error precedence: body → name → unknown id → name taken.
func TestRenameSessionErrorPrecedence(t *testing.T) {
	srv := newTestServer(t)
	defer srv.Close()
	createNamed(t, srv, "taken")
	unknown := "00000000-0000-4000-8000-000000000000"

	if status, _ := patch(t, srv, unknown, `{"name":""}`); status != http.StatusBadRequest {
		t.Errorf("bad name + unknown id: expected 400, got %d", status)
	}
	if status, _ := patch(t, srv, unknown, `{"name":"taken"}`); status != http.StatusNotFound {
		t.Errorf("taken name + unknown id: expected 404, got %d", status)
	}
}
