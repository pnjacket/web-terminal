package api

import (
	"bytes"
	"errors"
	"log"
	"net"
	"strings"
	"testing"
)

// TELEMETRY-APP-LOG: a failed write to a WebSocket client logs a
// "WS write error" line, but a write to a connection the server has already
// closed (the routine end of a client) logs nothing.
func TestPumpLogsWriteError(t *testing.T) {
	cases := []struct {
		name    string
		err     error
		wantLog bool
	}{
		{"broken client", errors.New("write: broken pipe"), true},
		{"closed by server", net.ErrClosed, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var buf bytes.Buffer
			prev := log.Writer()
			log.SetOutput(&buf)
			defer log.SetOutput(prev)

			out := make(chan []byte, 1)
			out <- []byte("x")
			done := make(chan struct{})
			go func() {
				pumpToClient("s1", out, make(chan string), func(wsMessage) error { return tc.err })
				close(done)
			}()
			<-done

			got := strings.Contains(buf.String(), "session s1 WS write error")
			if got != tc.wantLog {
				t.Fatalf("logged=%v, want %v; log: %q", got, tc.wantLog, buf.String())
			}
		})
	}
}
