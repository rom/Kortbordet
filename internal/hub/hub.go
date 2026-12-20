// Package hub keeps the online part of Kortbordet in memory: who is online,
// the lobby chat, the open tables and the messages relayed between a table's
// host and its guests.
//
// The server is deliberately a relay, not a referee. The host's browser runs
// the rules engine for its table (exactly as in single player) and sends
// every guest only that guest's own view of the game; guests send their
// chosen actions back to the host. The hub routes those messages, enforces
// who may talk to whom, sizes and rates, and never inspects game content.
// Nothing here is persisted: a restart closes all tables.
package hub

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// Limits holds the configurable bounds.
type Limits struct {
	MaxPlayers     int           // players online at the same time
	MaxTables      int           // open tables
	ChatPerMinute  int           // chat lines per player and minute
	ChatMaxLength  int           // characters per chat line
	ChatHistory    int           // lobby lines kept for newcomers
	RelayPerSecond int           // relay messages per player and second (burst 4x)
	MaxRelayBytes  int           // size of one relayed message
	SessionTTL     time.Duration // a session without any stream expires after this
	MaxNameLength  int
}

// Errors returned to the HTTP layer (mapped to status codes there).
var (
	ErrFull       = errors.New("server is full")
	ErrNameTaken  = errors.New("name is taken")
	ErrBadName    = errors.New("invalid name")
	ErrNoSession  = errors.New("no session")
	ErrNoTable    = errors.New("no such table")
	ErrTableFull  = errors.New("table is full")
	ErrForbidden  = errors.New("not allowed")
	ErrRate       = errors.New("slow down")
	ErrTooLarge   = errors.New("message too large")
	ErrBadRequest = errors.New("bad request")
)

// Event is one server-sent event.
type Event struct {
	Type string `json:"type"`
	Data any    `json:"data"`
}

// ChatLine is a chat message. System lines have no From.
type ChatLine struct {
	Room   string `json:"room"`
	From   string `json:"from,omitempty"`
	Text   string `json:"text"`
	TS     int64  `json:"ts"`
	System bool   `json:"system,omitempty"`
	Key    string `json:"key,omitempty"` // i18n key for system lines
}

// TableInfo is the public description of a table in the lobby.
type TableInfo struct {
	ID      string          `json:"id"`
	Name    string          `json:"name"`
	Game    string          `json:"game"`
	Variant string          `json:"variant"`
	Seats   int             `json:"seats"`
	Players []SeatInfo      `json:"players"`
	Started bool            `json:"started"`
	Opts    json.RawMessage `json:"opts,omitempty"`
	Created int64           `json:"created"`
}

// SeatInfo names who sits where; AI seats are not listed.
type SeatInfo struct {
	Seat int    `json:"seat"`
	Name string `json:"name"`
	Host bool   `json:"host,omitempty"`
}

// Relay is a message between host and guests.
type Relay struct {
	Table string          `json:"table"`
	From  int             `json:"from"` // seat of the sender
	Data  json.RawMessage `json:"data"`
}

type session struct {
	id       string // public id
	hash     [32]byte
	name     string
	streams  map[int]chan Event
	nextSub  int
	lastSeen time.Time
	table    string
	seat     int
	chat     tokens
	relay    tokens
}

type tokens struct {
	n    float64
	last time.Time
}

func (t *tokens) take(rate, burst float64, now time.Time) bool {
	if t.last.IsZero() {
		t.n = burst
	} else {
		t.n += now.Sub(t.last).Seconds() * rate
		if t.n > burst {
			t.n = burst
		}
	}
	t.last = now
	if t.n < 1 {
		return false
	}
	t.n--
	return true
}

type table struct {
	info  TableInfo
	seats map[int]*session // human seats; seat 0 is the host
	chat  []ChatLine
}

// Hub is safe for concurrent use.
type Hub struct {
	mu       sync.Mutex
	lim      Limits
	sessions map[[32]byte]*session
	byName   map[string]*session
	tables   map[string]*table
	lobby    []ChatLine
	now      func() time.Time
}

// New creates a hub.
func New(lim Limits) *Hub {
	if lim.MaxNameLength <= 0 {
		lim.MaxNameLength = 16
	}
	if lim.MaxRelayBytes <= 0 {
		lim.MaxRelayBytes = 64 << 10
	}
	return &Hub{lim: lim, sessions: map[[32]byte]*session{}, byName: map[string]*session{}, tables: map[string]*table{}, now: time.Now}
}

var nameRe = regexp.MustCompile(`^[\p{L}\p{N}][\p{L}\p{N} _.-]*$`)

// CleanName validates a player name: 2..max letters, digits, space, _ . -
func CleanName(s string, max int) (string, error) {
	s = strings.Join(strings.Fields(s), " ")
	n := utf8.RuneCountInString(s)
	if n < 2 || n > max || !nameRe.MatchString(s) {
		return "", ErrBadName
	}
	return s, nil
}

// CleanText removes control and format characters (bidi overrides, zero
// width), collapses whitespace and cuts the text to max characters.
func CleanText(s string, max int) string {
	if !utf8.ValidString(s) {
		s = strings.ToValidUTF8(s, "")
	}
	var b strings.Builder
	space := false
	count := 0
	for _, r := range s {
		if unicode.IsSpace(r) {
			space = true
			continue
		}
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || unicode.Is(unicode.Co, r) || r == utf8.RuneError {
			continue
		}
		if space && b.Len() > 0 {
			b.WriteByte(' ')
			count++
		}
		space = false
		if count >= max {
			break
		}
		b.WriteRune(r)
		count++
	}
	return strings.TrimSpace(b.String())
}

func randomHex(n int) string {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

// Login creates a session for name (or renames the session of token) and
// returns the secret token for the cookie and the public player id.
func (h *Hub) Login(token, name string) (newToken, id, clean string, err error) {
	clean, err = CleanName(name, h.lim.MaxNameLength)
	if err != nil {
		return "", "", "", err
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	h.expireLocked()
	key := strings.ToLower(clean)
	if s := h.lookupLocked(token); s != nil {
		if other := h.byName[key]; other != nil && other != s {
			return "", "", "", ErrNameTaken
		}
		delete(h.byName, strings.ToLower(s.name))
		s.name = clean
		h.byName[key] = s
		s.lastSeen = h.now()
		h.broadcastLobbyLocked()
		return token, s.id, clean, nil
	}
	if h.byName[key] != nil {
		return "", "", "", ErrNameTaken
	}
	if h.lim.MaxPlayers > 0 && len(h.sessions) >= h.lim.MaxPlayers {
		return "", "", "", ErrFull
	}
	tok := randomHex(32)
	s := &session{id: randomHex(8), hash: sha256.Sum256([]byte(tok)), name: clean, streams: map[int]chan Event{}, lastSeen: h.now(), seat: -1}
	h.sessions[s.hash] = s
	h.byName[key] = s
	return tok, s.id, clean, nil
}

func (h *Hub) lookupLocked(token string) *session {
	if token == "" {
		return nil
	}
	return h.sessions[sha256.Sum256([]byte(token))]
}

// Who returns the name and id of a session token.
func (h *Hub) Who(token string) (name, id string, ok bool) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if s := h.lookupLocked(token); s != nil {
		return s.name, s.id, true
	}
	return "", "", false
}

// Subscribe opens an event stream for the session. The returned cancel
// function must be called when the client disconnects.
func (h *Hub) Subscribe(token string) (<-chan Event, func(), error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return nil, nil, ErrNoSession
	}
	if len(s.streams) >= 4 {
		return nil, nil, ErrRate
	}
	ch := make(chan Event, 256)
	id := s.nextSub
	s.nextSub++
	first := len(s.streams) == 0
	s.streams[id] = ch
	s.lastSeen = h.now()
	ch <- Event{Type: "hello", Data: map[string]any{
		"id": s.id, "name": s.name, "chat": append([]ChatLine{}, h.lobby...),
		"tables": h.tablesLocked(), "online": h.onlineLocked(),
	}}
	if first {
		h.broadcastLobbyLocked()
	}
	cancel := func() {
		h.mu.Lock()
		defer h.mu.Unlock()
		if _, ok := s.streams[id]; !ok {
			return
		}
		delete(s.streams, id)
		close(ch)
		s.lastSeen = h.now()
		if len(s.streams) == 0 {
			h.leaveLocked(s, "disconnect")
			h.broadcastLobbyLocked()
		}
	}
	return ch, cancel, nil
}

func (h *Hub) sendLocked(s *session, ev Event) {
	for id, ch := range s.streams {
		select {
		case ch <- ev:
		default:
			// a client that cannot keep up loses this stream; it reconnects
			delete(s.streams, id)
			close(ch)
		}
	}
}

func (h *Hub) broadcastLocked(ev Event) {
	for _, s := range h.sessions {
		h.sendLocked(s, ev)
	}
}

func (h *Hub) onlineLocked() []map[string]any {
	out := []map[string]any{}
	for _, s := range h.sessions {
		if len(s.streams) == 0 {
			continue
		}
		e := map[string]any{"id": s.id, "name": s.name}
		if s.table != "" {
			if t := h.tables[s.table]; t != nil {
				e["game"] = t.info.Game
				e["table"] = t.info.ID
			}
		}
		out = append(out, e)
	}
	sort.Slice(out, func(i, j int) bool { return out[i]["name"].(string) < out[j]["name"].(string) })
	return out
}

func (h *Hub) tablesLocked() []TableInfo {
	out := make([]TableInfo, 0, len(h.tables))
	for _, t := range h.tables {
		out = append(out, h.infoLocked(t))
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Created < out[j].Created })
	return out
}

func (h *Hub) infoLocked(t *table) TableInfo {
	inf := t.info
	inf.Players = []SeatInfo{}
	for seat, s := range t.seats {
		inf.Players = append(inf.Players, SeatInfo{Seat: seat, Name: s.name, Host: seat == 0})
	}
	sort.Slice(inf.Players, func(i, j int) bool { return inf.Players[i].Seat < inf.Players[j].Seat })
	return inf
}

func (h *Hub) broadcastLobbyLocked() {
	h.broadcastLocked(Event{Type: "lobby", Data: map[string]any{"tables": h.tablesLocked(), "online": h.onlineLocked()}})
}

// Lobby returns the open tables and who is online.
func (h *Hub) Lobby() (tables []TableInfo, online []map[string]any) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.expireLocked()
	return h.tablesLocked(), h.onlineLocked()
}

// Chat posts a line to the lobby ("lobby") or to a table the player sits at.
func (h *Hub) Chat(token, room, text string) (ChatLine, error) {
	text = CleanText(text, h.lim.ChatMaxLength)
	if text == "" {
		return ChatLine{}, ErrBadRequest
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return ChatLine{}, ErrNoSession
	}
	now := h.now()
	s.lastSeen = now
	if h.lim.ChatPerMinute > 0 && !s.chat.take(float64(h.lim.ChatPerMinute)/60, float64(h.lim.ChatPerMinute), now) {
		return ChatLine{}, ErrRate
	}
	line := ChatLine{Room: room, From: s.name, Text: text, TS: now.UnixMilli()}
	if room == "lobby" {
		h.lobby = appendCapped(h.lobby, line, h.lim.ChatHistory)
		h.broadcastLocked(Event{Type: "chat", Data: line})
		return line, nil
	}
	t := h.tables[room]
	if t == nil || s.table != room {
		return ChatLine{}, ErrForbidden
	}
	t.chat = appendCapped(t.chat, line, h.lim.ChatHistory)
	for _, m := range t.seats {
		h.sendLocked(m, Event{Type: "chat", Data: line})
	}
	return line, nil
}

func appendCapped(l []ChatLine, c ChatLine, max int) []ChatLine {
	if max <= 0 {
		return l[:0]
	}
	l = append(l, c)
	if len(l) > max {
		l = append([]ChatLine{}, l[len(l)-max:]...)
	}
	return l
}

func (h *Hub) systemLocked(room, key, who string) {
	line := ChatLine{Room: room, Text: who, TS: h.now().UnixMilli(), System: true, Key: key}
	if room == "lobby" {
		h.lobby = appendCapped(h.lobby, line, h.lim.ChatHistory)
		h.broadcastLocked(Event{Type: "chat", Data: line})
		return
	}
	if t := h.tables[room]; t != nil {
		for _, m := range t.seats {
			h.sendLocked(m, Event{Type: "chat", Data: line})
		}
	}
}

var idRe = regexp.MustCompile(`^[a-z][a-z0-9_]{1,31}$`)

// CreateTable opens a table hosted by the session (seat 0).
func (h *Hub) CreateTable(token, name, game, variant string, seats int, opts json.RawMessage) (TableInfo, error) {
	if !idRe.MatchString(game) || (variant != "" && !idRe.MatchString(variant)) || seats < 1 || seats > 8 || len(opts) > 2048 {
		return TableInfo{}, ErrBadRequest
	}
	if len(opts) > 0 && !json.Valid(opts) {
		return TableInfo{}, ErrBadRequest
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return TableInfo{}, ErrNoSession
	}
	if h.lim.MaxTables > 0 && len(h.tables) >= h.lim.MaxTables {
		return TableInfo{}, ErrFull
	}
	h.leaveLocked(s, "leave")
	name = CleanText(name, 40)
	if name == "" {
		name = s.name
	}
	t := &table{info: TableInfo{ID: randomHex(6), Name: name, Game: game, Variant: variant, Seats: seats, Opts: opts, Created: h.now().UnixMilli()}, seats: map[int]*session{0: s}}
	h.tables[t.info.ID] = t
	s.table, s.seat = t.info.ID, 0
	h.systemLocked("lobby", "chat.sys.opened", s.name)
	h.broadcastLobbyLocked()
	return h.infoLocked(t), nil
}

// Join seats the session at a table (seat < 0: first free seat).
func (h *Hub) Join(token, id string, seat int) (TableInfo, int, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return TableInfo{}, 0, ErrNoSession
	}
	t := h.tables[id]
	if t == nil {
		return TableInfo{}, 0, ErrNoTable
	}
	if s.table == id {
		return h.infoLocked(t), s.seat, nil
	}
	if t.info.Started {
		return TableInfo{}, 0, ErrForbidden
	}
	if seat < 0 {
		for i := 1; i < t.info.Seats; i++ {
			if t.seats[i] == nil {
				seat = i
				break
			}
		}
	}
	if seat <= 0 || seat >= t.info.Seats || t.seats[seat] != nil {
		return TableInfo{}, 0, ErrTableFull
	}
	h.leaveLocked(s, "leave")
	t.seats[seat] = s
	s.table, s.seat = id, seat
	h.systemLocked(id, "chat.sys.joined", s.name)
	host := t.seats[0]
	h.sendLocked(host, Event{Type: "seat", Data: map[string]any{"table": id, "seat": seat, "name": s.name, "joined": true}})
	h.broadcastLobbyLocked()
	return h.infoLocked(t), seat, nil
}

// Leave removes the session from its table. A leaving host closes it.
func (h *Hub) Leave(token string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return ErrNoSession
	}
	h.leaveLocked(s, "leave")
	h.broadcastLobbyLocked()
	return nil
}

func (h *Hub) leaveLocked(s *session, why string) {
	t := h.tables[s.table]
	s.table, s.seat = "", -1
	if t == nil {
		return
	}
	for seat, m := range t.seats {
		if m != s {
			continue
		}
		delete(t.seats, seat)
		if seat == 0 {
			// the host runs the game: without it the table is gone
			for _, g := range t.seats {
				g.table, g.seat = "", -1
				h.sendLocked(g, Event{Type: "closed", Data: map[string]any{"table": t.info.ID, "reason": why}})
			}
			delete(h.tables, t.info.ID)
			return
		}
		h.systemLocked(t.info.ID, "chat.sys.left", s.name)
		if host := t.seats[0]; host != nil {
			h.sendLocked(host, Event{Type: "seat", Data: map[string]any{"table": t.info.ID, "seat": seat, "name": s.name, "joined": false}})
		}
	}
}

// Start marks the table as started (no more joins). Host only.
func (h *Hub) Start(token string) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return ErrNoSession
	}
	t := h.tables[s.table]
	if t == nil || s.seat != 0 {
		return ErrForbidden
	}
	t.info.Started = true
	h.broadcastLobbyLocked()
	return nil
}

// Send relays data from the session's seat. Guests may only send to the
// host (to = 0); the host may send to one seat (to >= 1) or to every guest
// (to = -1).
func (h *Hub) Send(token string, to int, data json.RawMessage) error {
	if len(data) > h.lim.MaxRelayBytes {
		return ErrTooLarge
	}
	if !json.Valid(data) {
		return ErrBadRequest
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	s := h.lookupLocked(token)
	if s == nil {
		return ErrNoSession
	}
	now := h.now()
	s.lastSeen = now
	if h.lim.RelayPerSecond > 0 && !s.relay.take(float64(h.lim.RelayPerSecond), float64(4*h.lim.RelayPerSecond), now) {
		return ErrRate
	}
	t := h.tables[s.table]
	if t == nil {
		return ErrNoTable
	}
	msg := Event{Type: "relay", Data: Relay{Table: t.info.ID, From: s.seat, Data: data}}
	switch {
	case s.seat != 0 && to == 0:
		h.sendLocked(t.seats[0], msg)
	case s.seat == 0 && to == -1:
		for seat, g := range t.seats {
			if seat != 0 {
				h.sendLocked(g, msg)
			}
		}
	case s.seat == 0 && to > 0:
		g := t.seats[to]
		if g == nil {
			return ErrNoTable
		}
		h.sendLocked(g, msg)
	default:
		return ErrForbidden
	}
	return nil
}

// expireLocked drops sessions that have had no stream for SessionTTL.
func (h *Hub) expireLocked() {
	if h.lim.SessionTTL <= 0 {
		return
	}
	cut := h.now().Add(-h.lim.SessionTTL)
	for k, s := range h.sessions {
		if len(s.streams) == 0 && s.lastSeen.Before(cut) {
			h.leaveLocked(s, "expired")
			delete(h.sessions, k)
			delete(h.byName, strings.ToLower(s.name))
		}
	}
}

// Sweep expires idle sessions; call it periodically.
func (h *Hub) Sweep() {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.expireLocked()
}

// Stats is for logs and tests.
func (h *Hub) Stats() string {
	h.mu.Lock()
	defer h.mu.Unlock()
	return fmt.Sprintf("sessions=%d tables=%d", len(h.sessions), len(h.tables))
}
