package api

import (
	"encoding/base64"
	"errors"
	"log"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/creack/pty"
	"github.com/go-chi/chi/v5"
	"github.com/gorilla/websocket"
)

const (
	// pingInterval is how often the server sends a WebSocket ping frame.
	// Must be less than pongWait and less than any reverse-proxy idle timeout.
	pingInterval = 30 * time.Second
	// pongWait is how long the server waits for a pong response before closing.
	pongWait = 60 * time.Second
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type wsMessage struct {
	Type string `json:"type"`
	Data string `json:"data,omitempty"`
	Cols uint16 `json:"cols,omitempty"`
	Rows uint16 `json:"rows,omitempty"`
	Name string `json:"name,omitempty"`
}

// outChanCap bounds the per-client PTY output pump buffer (performance budget
// constant — guarded by TestOutChanCapBudget).
const outChanCap = 256

// resizeDimsValid is the INV-RESIZE-POSITIVE-DIMS guard: a resize frame is
// applied only when both dimensions are strictly positive.
func resizeDimsValid(cols, rows uint16) bool {
	return cols > 0 && rows > 0
}

func (h *handler) handleWS(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	s, ok := h.manager.Get(id)
	if !ok {
		http.Error(w, "session not found", http.StatusNotFound)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("session %s WS upgrade error: %v", id, err)
		return
	}
	defer conn.Close()

	// Configure ping/pong keepalive so the connection survives reverse-proxy
	// idle timeouts. The client browser responds to pings automatically.
	conn.SetReadDeadline(time.Now().Add(pongWait)) //nolint:errcheck
	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(pongWait))
	})

	// Serialise all WebSocket writes — gorilla/websocket forbids concurrent writes.
	var writeMu sync.Mutex
	writeMsg := func(msg wsMessage) error {
		writeMu.Lock()
		defer writeMu.Unlock()
		return conn.WriteJSON(msg)
	}

	outChan := make(chan []byte, outChanCap)
	kick, ctrl := s.SetClient(outChan) // also sets s.Connected = true; kicks any prior client
	defer s.ClearClient(outChan)       // closes outChan + clears session state if still owner
	log.Printf("session %s WS client attached", s.ID)
	defer log.Printf("session %s WS client detached", s.ID)

	// Replay scrollback
	if snap := s.ScrollbackSnapshot(); len(snap) > 0 {
		msg := wsMessage{
			Type: "output",
			Data: base64.StdEncoding.EncodeToString(snap),
		}
		if err := writeMsg(msg); err != nil {
			logWriteError(s.ID, err)
			return
		}
	}

	// Goroutine: pump live PTY output and control messages (EVT-WS-RENAMED,
	// ADR-0005) to the client. Exits when ClearClient closes outChan.
	// A rename queued before this point is sent after the scrollback replay;
	// clients must not rely on the order of renamed and output frames.
	go pumpToClient(s.ID, outChan, ctrl, writeMsg)

	// Goroutine: watch for session end or displacement and close the connection
	// so ReadJSON below unblocks immediately.
	connDone := make(chan struct{})
	go func() {
		select {
		case <-s.Done():
			writeMsg(wsMessage{Type: "closed"}) //nolint:errcheck
			conn.Close()
		case <-kick:
			// Displaced by a newer connection — tell the client so it stops reconnecting.
			log.Printf("session %s WS client displaced", s.ID)
			writeMsg(wsMessage{Type: "displaced"}) //nolint:errcheck
			conn.Close()
		case <-connDone:
		}
	}()
	defer close(connDone)

	// Goroutine: send periodic pings to keep the connection alive through
	// reverse-proxy idle timeouts.
	go func() {
		ticker := time.NewTicker(pingInterval)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				writeMu.Lock()
				err := conn.WriteMessage(websocket.PingMessage, nil)
				writeMu.Unlock()
				if err != nil {
					return
				}
			case <-connDone:
				return
			}
		}
	}()

	// Main loop: read client messages.
	for {
		var msg wsMessage
		if err := conn.ReadJSON(&msg); err != nil {
			// Client disconnected, or conn was closed by the done-watcher above.
			// Either way the session keeps running.
			return
		}

		switch msg.Type {
		case "input":
			data, err := base64.StdEncoding.DecodeString(msg.Data)
			if err != nil {
				continue
			}
			if _, err := s.WriteToPTY(data); err != nil {
				log.Printf("PTY write error: %v", err)
				return
			}
		case "resize":
			if resizeDimsValid(msg.Cols, msg.Rows) {
				if err := pty.Setsize(s.PTY(), &pty.Winsize{
					Rows: msg.Rows,
					Cols: msg.Cols,
				}); err != nil {
					log.Printf("PTY resize error: %v", err)
				}
			}
		}
	}
}

// pumpToClient sends live PTY output and control messages (EVT-WS-RENAMED,
// ADR-0005) to the client until outChan is closed or a write fails.
func pumpToClient(sessionID string, outChan <-chan []byte, ctrl <-chan string, writeMsg func(wsMessage) error) {
	for {
		var msg wsMessage
		select {
		case data, ok := <-outChan:
			if !ok {
				return
			}
			msg = wsMessage{Type: "output", Data: base64.StdEncoding.EncodeToString(data)}
		case name := <-ctrl:
			msg = wsMessage{Type: "renamed", Name: name}
		}
		if err := writeMsg(msg); err != nil {
			logWriteError(sessionID, err)
			return
		}
	}
}

// logWriteError logs a failed write to a WebSocket client (TELEMETRY-APP-LOG),
// except a write to a connection this server has already closed, which is the
// routine end of every session's client.
func logWriteError(sessionID string, err error) {
	if errors.Is(err, net.ErrClosed) || errors.Is(err, websocket.ErrCloseSent) {
		return
	}
	log.Printf("session %s WS write error: %v", sessionID, err)
}
