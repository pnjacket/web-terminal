package session

import (
	"bytes"
	"log"
	"os"
	"strings"
	"testing"
)

// TELEMETRY-APP-LOG: a PTY read that fails with anything but EOF logs a
// "PTY read error" line naming the session, then ends the session.
func TestReadLoopLogsReadError(t *testing.T) {
	var buf bytes.Buffer
	prev := log.Writer()
	log.SetOutput(&buf)
	defer log.SetOutput(prev)

	r, w, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	defer w.Close()
	r.Close() // reading a closed file fails with os.ErrClosed, not EOF

	s := &Session{ID: "s1", scrollback: newScrollbackBuf(), done: make(chan struct{}), ptmx: r}
	exited := ""
	readLoop(s, func(id string) { exited = id })

	if !strings.Contains(buf.String(), "session s1 PTY read error") {
		t.Fatalf("no PTY read error line; log: %q", buf.String())
	}
	if exited != "s1" {
		t.Fatalf("onExit not called for the session (got %q)", exited)
	}
}
