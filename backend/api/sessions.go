package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"web-terminal/session"
)

// maxSessionNameLen bounds a session name in Unicode code points, not bytes
// (INV-SESSION-NAME-MAXLEN).
const maxSessionNameLen = 64

// validSessionName trims raw and reports whether the result is a valid session
// name: non-empty (INV-SESSION-NAME-REQUIRED, INV-SESSION-NAME-TRIM) and at most
// maxSessionNameLen code points. It is the one name check shared by every
// handler that accepts a name. The server is authoritative: the browser's trim
// differs on a few code points (U+0085, U+FEFF), and the client shows a
// generic retry message for any 400 it did not predict.
func validSessionName(raw string) (string, bool) {
	name := strings.TrimSpace(raw)
	if name == "" || utf8.RuneCountInString(name) > maxSessionNameLen {
		return "", false
	}
	return name, true
}

func (h *handler) listSessions(w http.ResponseWriter, r *http.Request) {
	sessions := h.manager.Views()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(sessions)
}

func (h *handler) createSession(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	name, ok := validSessionName(req.Name)
	if !ok {
		http.Error(w, "invalid session name", http.StatusBadRequest)
		return
	}

	s, err := h.manager.Create(name)
	if err != nil {
		if errors.Is(err, session.ErrNameTaken) {
			http.Error(w, "session name already in use", http.StatusConflict)
			return
		}
		log.Printf("session %q spawn failed: %v", name, err)
		http.Error(w, "failed to create session", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(h.manager.ViewOf(s))
}

// renameSession serves API-RENAME-SESSION: PATCH /api/sessions/{id} {name}.
// Error precedence: body (400) → name (400) → unknown id (404) → name taken (409).
// A missing or null name decodes as "" and fails the name check.
func (h *handler) renameSession(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}
	name, ok := validSessionName(req.Name)
	if !ok {
		http.Error(w, "invalid session name", http.StatusBadRequest)
		return
	}

	view, _, err := h.manager.Rename(chi.URLParam(r, "id"), name)
	if err != nil {
		// Rename fails only with ErrNotFound or ErrNameTaken.
		if errors.Is(err, session.ErrNotFound) {
			http.Error(w, "session not found", http.StatusNotFound)
			return
		}
		http.Error(w, "session name already in use", http.StatusConflict)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(view)
}

func (h *handler) killSession(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := h.manager.Kill(id); err != nil {
		if errors.Is(err, session.ErrNotFound) {
			http.Error(w, "session not found", http.StatusNotFound)
			return
		}
		http.Error(w, "failed to kill session", http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
