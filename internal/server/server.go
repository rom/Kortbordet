// Package server implements the HTTP side of Kortbordet: the static
// web client, the high score API, the client configuration endpoint and the
// health check, wrapped in security headers, request logging and per-IP
// rate limiting.
package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"mime"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/rom/Kortbordet/internal/config"
	"github.com/rom/Kortbordet/internal/hub"
	"github.com/rom/Kortbordet/internal/scores"
)

// maxScoreBody is the largest accepted POST /api/scores body.
const maxScoreBody = 4 << 10

// Server holds the dependencies of the HTTP handlers.
type Server struct {
	cfg     *config.Config
	store   *scores.Store
	hub     *hub.Hub
	static  *staticHandler
	limiter *rateLimiter
	ips     *clientIPResolver
	log     *slog.Logger
	version string
	csp     string
	now     func() time.Time
}

// New creates the server. web is the root of the client files (index.html at
// its top level).
func New(cfg *config.Config, store *scores.Store, web fs.FS, cacheAssets bool, version string, log *slog.Logger) (*Server, error) {
	return NewWithHub(cfg, store, nil, web, cacheAssets, version, log)
}

// NewWithHub is New with an explicit online hub (nil: one is created from cfg).
func NewWithHub(cfg *config.Config, store *scores.Store, h *hub.Hub, web fs.FS, cacheAssets bool, version string, log *slog.Logger) (*Server, error) {
	if h == nil {
		h = hub.New(HubLimits(cfg))
	}
	ips, err := newClientIPResolver(cfg.TrustedProxies, cfg.TrustProxyHeaders)
	if err != nil {
		return nil, err
	}
	s := &Server{
		cfg:     cfg,
		store:   store,
		hub:     h,
		static:  newStaticHandler(web, cacheAssets),
		limiter: newRateLimiter(cfg.ScoreRateLimit, time.Minute),
		ips:     ips,
		log:     log,
		version: version,
		now:     time.Now,
	}
	s.csp = ContentSecurityPolicy(cfg.FrameAncestors)
	return s, nil
}

// HubLimits derives the online limits from the configuration.
func HubLimits(c *config.Config) hub.Limits {
	return hub.Limits{
		MaxPlayers: c.MaxOnlinePlayers, MaxTables: c.MaxTables, ChatPerMinute: c.ChatPerMinute,
		ChatMaxLength: c.ChatMaxLength, ChatHistory: c.ChatHistory, RelayPerSecond: c.RelayPerSecond,
		SessionTTL: c.SessionTTL.Duration, MaxNameLength: c.MaxNameLength,
	}
}

// Hub returns the online hub (for periodic sweeping).
func (s *Server) Hub() *hub.Hub { return s.hub }

// ContentSecurityPolicy returns the policy sent with every response.
func ContentSecurityPolicy(frameAncestors string) string {
	return "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
		"img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; " +
		"worker-src 'self' blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; " +
		"frame-ancestors " + strings.Join(strings.Fields(frameAncestors), " ")
}

// Handler returns the complete HTTP handler.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.handleHealth)
	mux.HandleFunc("GET /api/scores", s.handleGetScores)
	mux.HandleFunc("POST /api/scores", s.handlePostScore)
	mux.HandleFunc("GET /api/config", s.handleConfig)
	s.onlineRoutes(mux)
	mux.HandleFunc("GET /api/", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
	})
	if s.cfg.ACMEWebroot != "" && !s.cfg.TLSEnabled() {
		// plain HTTP on the main port: answer Let's Encrypt here as well
		mux.Handle("GET /.well-known/acme-challenge/", ACMEHandler(s.cfg.ACMEWebroot))
	}
	mux.Handle("GET /", s.static)
	return s.recoverer(s.logRequests(s.securityHeaders(mux)))
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = io.WriteString(w, "ok\n")
}

// ScoresResponse is the body of GET /api/scores.
type ScoresResponse struct {
	Difficulty string         `json:"difficulty"`
	Entries    []scores.Entry `json:"entries"`
}

func (s *Server) handleGetScores(w http.ResponseWriter, r *http.Request) {
	list := r.URL.Query().Get("difficulty")
	if list == "" {
		list = scores.All
	}
	entries, err := s.store.List(list)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, ScoresResponse{Difficulty: list, Entries: nonNil(entries)})
}

// SubmitRequest is the body of POST /api/scores. Unknown fields are ignored;
// the date is always set by the server.
type SubmitRequest struct {
	Name        string `json:"name"`
	Score       int    `json:"score"`
	Level       int    `json:"level"`
	Difficulty  string `json:"difficulty"`
	Variant     string `json:"variant"`
	XP          int    `json:"xp"`
	DurationSec int    `json:"durationSec"`
}

// SubmitResponse is the body of a POST /api/scores answer.
type SubmitResponse struct {
	Accepted    bool           `json:"accepted"`
	Rank        int            `json:"rank"`
	OverallRank int            `json:"overallRank"`
	Difficulty  string         `json:"difficulty,omitempty"`
	Entry       *scores.Entry  `json:"entry,omitempty"`
	Entries     []scores.Entry `json:"entries"`
	Error       string         `json:"error,omitempty"`
}

func (s *Server) handlePostScore(w http.ResponseWriter, r *http.Request) {
	reject := func(status int, msg string) {
		writeJSON(w, status, SubmitResponse{Accepted: false, Entries: []scores.Entry{}, Error: msg})
	}
	if err := sameOrigin(r); err != nil {
		reject(http.StatusForbidden, err.Error())
		return
	}
	if !s.limiter.Allow(s.ips.ClientIP(r)) {
		w.Header().Set("Retry-After", "60")
		reject(http.StatusTooManyRequests, "too many score submissions, try again in a minute")
		return
	}
	mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mt != "application/json" {
		reject(http.StatusUnsupportedMediaType, "Content-Type must be application/json")
		return
	}
	var req SubmitRequest
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxScoreBody))
	if err := dec.Decode(&req); err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			reject(http.StatusRequestEntityTooLarge, "request body too large")
			return
		}
		reject(http.StatusBadRequest, "malformed JSON: "+err.Error())
		return
	}
	if dec.More() {
		reject(http.StatusBadRequest, "malformed JSON: trailing data")
		return
	}
	res, err := s.store.Submit(scores.Entry{
		Name: req.Name, Score: req.Score, Level: req.Level, Difficulty: req.Difficulty,
		Variant: req.Variant, XP: req.XP, DurationSec: req.DurationSec,
	})
	if errors.Is(err, scores.ErrInvalid) {
		reject(http.StatusBadRequest, err.Error())
		return
	}
	if err != nil {
		s.log.Error("storing score failed", "err", err)
		reject(http.StatusInternalServerError, "could not store the score")
		return
	}
	s.log.Info("score submitted", "name", res.Entry.Name, "score", res.Entry.Score, "level", res.Entry.Level,
		"difficulty", res.Entry.Difficulty, "variant", res.Entry.Variant, "rank", res.Rank, "overall_rank", res.OverallRank)
	writeJSON(w, http.StatusOK, SubmitResponse{
		Accepted: true, Rank: res.Rank, OverallRank: res.OverallRank,
		Difficulty: res.Entry.Difficulty, Entry: &res.Entry, Entries: nonNil(res.Entries),
	})
}

// sameOrigin rejects cross-site score submissions. Browsers send Origin on
// POST and Sec-Fetch-Site on all requests; non-browser clients send neither
// and are let through (they are rate limited and validated like everyone).
func sameOrigin(r *http.Request) error {
	if sfs := r.Header.Get("Sec-Fetch-Site"); sfs != "" && sfs != "same-origin" && sfs != "none" {
		return fmt.Errorf("cross-site request refused (Sec-Fetch-Site: %s)", sfs)
	}
	o := r.Header.Get("Origin")
	if o == "" {
		return nil
	}
	u, err := url.Parse(o)
	if err != nil || u.Host == "" || !strings.EqualFold(u.Host, r.Host) {
		return fmt.Errorf("cross-origin request refused (Origin: %s)", o)
	}
	return nil
}

// ClientConfig is the body of GET /api/config.
type ClientConfig struct {
	DefaultLanguage   string `json:"defaultLanguage"`
	DefaultDifficulty string `json:"defaultDifficulty"`
	DefaultGame       string `json:"defaultGame"`
	DefaultView       string `json:"defaultView"`
	DefaultTheme      string `json:"defaultTheme"`
	DefaultDeck       string `json:"defaultDeck"`
	DefaultBack       string `json:"defaultBack"`
	DefaultFelt       string `json:"defaultFelt"`
	DemoIdleSeconds   int    `json:"demoIdleSeconds"`
	MusicVolume       int    `json:"musicVolume"`
	SFXVolume         int    `json:"sfxVolume"`
	ArcadeMode        string `json:"arcadeMode"`
	MaxNameLength     int    `json:"maxNameLength"`
	Online            bool   `json:"online"`
	ChatMaxLength     int    `json:"chatMaxLength"`
	Version           string `json:"version"`
}

func (s *Server) handleConfig(w http.ResponseWriter, _ *http.Request) {
	c := s.cfg
	writeJSON(w, http.StatusOK, ClientConfig{
		DefaultLanguage: c.DefaultLanguage, DefaultDifficulty: c.DefaultDifficulty,
		DefaultGame: c.DefaultGame, DefaultView: c.DefaultView, DefaultTheme: c.DefaultTheme,
		DefaultDeck: c.DefaultDeck, DefaultBack: c.DefaultBack, DefaultFelt: c.DefaultFelt, DemoIdleSeconds: c.DemoIdleSeconds,
		MusicVolume: c.MusicVolume, SFXVolume: c.SFXVolume, ArcadeMode: c.ArcadeMode,
		MaxNameLength: c.MaxNameLength, Online: c.Online, ChatMaxLength: c.ChatMaxLength, Version: s.version,
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	b, err := json.Marshal(v)
	if err != nil {
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	h := w.Header()
	h.Set("Content-Type", "application/json; charset=utf-8")
	h.Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_, _ = w.Write(append(b, '\n'))
}

func nonNil(e []scores.Entry) []scores.Entry {
	if e == nil {
		return []scores.Entry{}
	}
	return e
}

// RedirectHandler answers plain HTTP: ACME http-01 challenges from webroot
// (when set) and a permanent redirect to HTTPS on httpsPort for everything
// else.
func RedirectHandler(webroot string, httpsPort int, log *slog.Logger) http.Handler {
	mux := http.NewServeMux()
	if webroot != "" {
		mux.Handle("GET /.well-known/acme-challenge/", ACMEHandler(webroot))
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		host := r.Host
		if h, _, err := splitHostPortLoose(host); err == nil {
			host = h
		}
		if !validHost(host) {
			http.Error(w, "bad host", http.StatusBadRequest)
			return
		}
		target := "https://" + joinHostPort(host, httpsPort) + r.URL.RequestURI()
		http.Redirect(w, r, target, http.StatusMovedPermanently)
	})
	return mux
}

// ACMEHandler serves the files of webroot/.well-known/acme-challenge.
func ACMEHandler(webroot string) http.Handler {
	dir := http.Dir(webroot)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token := strings.TrimPrefix(r.URL.Path, "/.well-known/acme-challenge/")
		// ACME tokens are base64url: anything else is not ours
		if token == "" || strings.Trim(token, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_") != "" {
			http.NotFound(w, r)
			return
		}
		f, err := dir.Open("/.well-known/acme-challenge/" + token)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()
		w.Header().Set("Content-Type", "text/plain")
		w.Header().Set("Cache-Control", "no-store")
		_, _ = io.Copy(w, io.LimitReader(f, 1<<16))
	})
}
