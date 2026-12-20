package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/rom/Kortbordet/internal/hub"
)

// Online play: player sessions, lobby, tables, chat and the server-sent
// event stream. See internal/hub for the model.

const (
	cookiePlain  = "kb_session"
	cookieSecure = "__Host-kb_session"
	maxAPIBody   = 96 << 10
)

func (s *Server) cookieName(r *http.Request) string {
	if r.TLS != nil {
		return cookieSecure
	}
	return cookiePlain
}

func (s *Server) token(r *http.Request) string {
	if c, err := r.Cookie(s.cookieName(r)); err == nil {
		return c.Value
	}
	return ""
}

func (s *Server) onlineRoutes(mux *http.ServeMux) {
	if !s.cfg.Online {
		off := func(w http.ResponseWriter, _ *http.Request) {
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "online play is disabled"})
		}
		for _, p := range []string{"GET /api/session", "POST /api/session", "GET /api/events", "GET /api/lobby", "POST /api/chat", "POST /api/tables",
			"POST /api/tables/{id}/join", "POST /api/tables/leave", "POST /api/tables/start", "POST /api/tables/send"} {
			mux.HandleFunc(p, off)
		}
		return
	}
	mux.HandleFunc("GET /api/session", s.handleWho)
	mux.HandleFunc("POST /api/session", s.handleLogin)
	mux.HandleFunc("GET /api/events", s.handleEvents)
	mux.HandleFunc("GET /api/lobby", s.handleLobby)
	mux.HandleFunc("POST /api/chat", s.handleChat)
	mux.HandleFunc("POST /api/tables", s.handleCreateTable)
	mux.HandleFunc("POST /api/tables/{id}/join", s.handleJoin)
	mux.HandleFunc("POST /api/tables/leave", s.handleLeave)
	mux.HandleFunc("POST /api/tables/start", s.handleStart)
	mux.HandleFunc("POST /api/tables/send", s.handleSend)
}

// decodeBody checks origin and content type and decodes a JSON body.
func decodeBody(w http.ResponseWriter, r *http.Request, v any) error {
	if err := sameOrigin(r); err != nil {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": err.Error()})
		return err
	}
	if ct := r.Header.Get("Content-Type"); len(ct) < 16 || ct[:16] != "application/json" {
		writeJSON(w, http.StatusUnsupportedMediaType, map[string]string{"error": "Content-Type must be application/json"})
		return errors.New("content type")
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxAPIBody))
	if err := dec.Decode(v); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "malformed JSON"})
		return err
	}
	return nil
}

func hubError(w http.ResponseWriter, err error) {
	status := http.StatusBadRequest
	switch {
	case errors.Is(err, hub.ErrNoSession):
		status = http.StatusUnauthorized
	case errors.Is(err, hub.ErrForbidden):
		status = http.StatusForbidden
	case errors.Is(err, hub.ErrNoTable):
		status = http.StatusNotFound
	case errors.Is(err, hub.ErrNameTaken), errors.Is(err, hub.ErrTableFull):
		status = http.StatusConflict
	case errors.Is(err, hub.ErrRate):
		status = http.StatusTooManyRequests
	case errors.Is(err, hub.ErrFull):
		status = http.StatusServiceUnavailable
	case errors.Is(err, hub.ErrTooLarge):
		status = http.StatusRequestEntityTooLarge
	}
	writeJSON(w, status, map[string]string{"error": err.Error()})
}

func (s *Server) handleWho(w http.ResponseWriter, r *http.Request) {
	name, id, ok := s.hub.Who(s.token(r))
	if !ok {
		writeJSON(w, http.StatusOK, map[string]any{"loggedIn": false})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"loggedIn": true, "name": name, "id": id})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name string `json:"name"`
	}
	if decodeBody(w, r, &req) != nil {
		return
	}
	if !s.limiter.Allow("login:" + s.ips.ClientIP(r)) {
		hubError(w, hub.ErrRate)
		return
	}
	tok, id, name, err := s.hub.Login(s.token(r), req.Name)
	if err != nil {
		hubError(w, err)
		return
	}
	http.SetCookie(w, &http.Cookie{
		Name: s.cookieName(r), Value: tok, Path: "/", HttpOnly: true, Secure: r.TLS != nil,
		SameSite: http.SameSiteStrictMode, MaxAge: int(s.cfg.SessionTTL.Duration / time.Second),
	})
	writeJSON(w, http.StatusOK, map[string]any{"loggedIn": true, "name": name, "id": id})
}

func (s *Server) handleLobby(w http.ResponseWriter, _ *http.Request) {
	tables, online := s.hub.Lobby()
	writeJSON(w, http.StatusOK, map[string]any{"tables": tables, "online": online})
}

func (s *Server) handleChat(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Room string `json:"room"`
		Text string `json:"text"`
	}
	if decodeBody(w, r, &req) != nil {
		return
	}
	line, err := s.hub.Chat(s.token(r), req.Room, req.Text)
	if err != nil {
		hubError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, line)
}

func (s *Server) handleCreateTable(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name    string          `json:"name"`
		Game    string          `json:"game"`
		Variant string          `json:"variant"`
		Seats   int             `json:"seats"`
		Opts    json.RawMessage `json:"opts"`
	}
	if decodeBody(w, r, &req) != nil {
		return
	}
	t, err := s.hub.CreateTable(s.token(r), req.Name, req.Game, req.Variant, req.Seats, req.Opts)
	if err != nil {
		hubError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}

func (s *Server) handleJoin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Seat *int `json:"seat"`
	}
	if decodeBody(w, r, &req) != nil {
		return
	}
	seat := -1
	if req.Seat != nil {
		seat = *req.Seat
	}
	t, got, err := s.hub.Join(s.token(r), r.PathValue("id"), seat)
	if err != nil {
		hubError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"table": t, "seat": got})
}

func (s *Server) handleLeave(w http.ResponseWriter, r *http.Request) {
	var req struct{}
	if decodeBody(w, r, &req) != nil {
		return
	}
	if err := s.hub.Leave(s.token(r)); err != nil {
		hubError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleStart(w http.ResponseWriter, r *http.Request) {
	var req struct{}
	if decodeBody(w, r, &req) != nil {
		return
	}
	if err := s.hub.Start(s.token(r)); err != nil {
		hubError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func (s *Server) handleSend(w http.ResponseWriter, r *http.Request) {
	var req struct {
		To   int             `json:"to"`
		Data json.RawMessage `json:"data"`
	}
	if decodeBody(w, r, &req) != nil {
		return
	}
	if err := s.hub.Send(s.token(r), req.To, req.Data); err != nil {
		hubError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleEvents streams hub events as server-sent events until the client
// goes away. A comment line is sent every 20 s so proxies keep it open.
func (s *Server) handleEvents(w http.ResponseWriter, r *http.Request) {
	ch, cancel, err := s.hub.Subscribe(s.token(r))
	if err != nil {
		hubError(w, err)
		return
	}
	defer cancel()
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{}) // the stream outlives write-timeout
	h := w.Header()
	h.Set("Content-Type", "text/event-stream")
	h.Set("Cache-Control", "no-store")
	h.Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	_ = rc.Flush()
	ping := time.NewTicker(20 * time.Second)
	defer ping.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case <-ping.C:
			_ = rc.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if _, err := io.WriteString(w, ": ping\n\n"); err != nil {
				return
			}
			_ = rc.Flush()
		case ev, ok := <-ch:
			if !ok {
				return
			}
			b, err := json.Marshal(ev.Data)
			if err != nil {
				continue
			}
			_ = rc.SetWriteDeadline(time.Now().Add(10 * time.Second))
			if _, err := fmt.Fprintf(w, "event: %s\ndata: %s\n\n", ev.Type, b); err != nil {
				return
			}
			_ = rc.Flush()
		}
	}
}
