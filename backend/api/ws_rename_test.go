package api_test

import (
	"encoding/base64"
	"net"
	"net/http"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"web-terminal/session"
)

type wsRenamedMsg struct {
	Type string `json:"type"`
	Data string `json:"data,omitempty"`
	Name string `json:"name,omitempty"`
}

// attach dials the session's WebSocket and waits until the server has
// registered it as the session's client.
func attach(t *testing.T, srvURL string, mgr *session.Manager, s *session.Session) *websocket.Conn {
	t.Helper()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+srvURL[len("http"):]+"/api/sessions/"+s.ID+"/ws", nil)
	if err != nil {
		t.Fatalf("WS dial: %v", err)
	}
	deadline := time.Now().Add(2 * time.Second)
	for !mgr.ViewOf(s).Connected {
		if time.Now().After(deadline) {
			t.Fatal("client never registered")
		}
		time.Sleep(5 * time.Millisecond)
	}
	return conn
}

func readMsg(t *testing.T, conn *websocket.Conn, within time.Duration) (wsRenamedMsg, error) {
	t.Helper()
	conn.SetReadDeadline(time.Now().Add(within)) //nolint:errcheck
	var msg wsRenamedMsg
	err := conn.ReadJSON(&msg)
	return msg, err
}

func isTimeout(err error) bool {
	ne, ok := err.(net.Error)
	return ok && ne.Timeout()
}

// EVT-WS-RENAMED: a changing rename sends one frame with the trimmed name, and
// the connection keeps working (INV-SESSION-RENAME-PRESERVES over a live socket).
func TestWSRenamedFrame(t *testing.T) {
	srv, mgr := newWSTestServer(t)
	defer srv.Close()
	s, _ := mgr.Create("before")
	conn := attach(t, srv.URL, mgr, s)
	defer conn.Close()

	if status, body := patch(t, srv, s.ID, `{"name":"  after  "}`); status != http.StatusOK {
		t.Fatalf("rename: %d %s", status, body)
	}
	msg, err := readMsg(t, conn, 2*time.Second)
	if err != nil {
		t.Fatalf("ReadJSON: %v", err)
	}
	if msg.Type != "renamed" || msg.Name != "after" || msg.Data != "" {
		t.Fatalf("unexpected frame %+v", msg)
	}

	// The attached connection still carries terminal I/O.
	if err := conn.WriteJSON(map[string]string{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte("ok"))}); err != nil {
		t.Fatal(err)
	}
	msg, err = readMsg(t, conn, 2*time.Second)
	if err != nil || msg.Type != "output" {
		t.Fatalf("expected echo after rename, got %+v err=%v", msg, err)
	}
	if got, _ := base64.StdEncoding.DecodeString(msg.Data); string(got) != "ok" {
		t.Fatalf("echo %q", got)
	}
}

// A same-name rename sends nothing; the next frame is the next real rename.
func TestWSRenamedNotSentForSameName(t *testing.T) {
	srv, mgr := newWSTestServer(t)
	defer srv.Close()
	s, _ := mgr.Create("same")
	conn := attach(t, srv.URL, mgr, s)
	defer conn.Close()

	patch(t, srv, s.ID, `{"name":"same"}`)
	if msg, err := readMsg(t, conn, 300*time.Millisecond); !isTimeout(err) {
		t.Fatalf("expected no frame, got %+v err=%v", msg, err)
	}
}

// After displacement only the new client receives the frame.
func TestWSRenamedOnlyToCurrentClient(t *testing.T) {
	srv, mgr := newWSTestServer(t)
	defer srv.Close()
	s, _ := mgr.Create("shared")
	conn1 := attach(t, srv.URL, mgr, s)
	defer conn1.Close()
	conn2 := attach(t, srv.URL, mgr, s)
	defer conn2.Close()

	if msg, err := readMsg(t, conn1, 2*time.Second); err != nil || msg.Type != "displaced" {
		t.Fatalf("conn1: expected displaced, got %+v err=%v", msg, err)
	}
	patch(t, srv, s.ID, `{"name":"moved"}`)

	msg, err := readMsg(t, conn2, 2*time.Second)
	if err != nil || msg.Type != "renamed" || msg.Name != "moved" {
		t.Fatalf("conn2: expected renamed, got %+v err=%v", msg, err)
	}
	if msg, err := readMsg(t, conn1, 300*time.Millisecond); err == nil {
		t.Fatalf("displaced client received %+v", msg)
	}
}
