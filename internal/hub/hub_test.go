package hub

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"
)

func newTestHub() *Hub {
	return New(Limits{MaxPlayers: 10, MaxTables: 3, ChatPerMinute: 5, ChatMaxLength: 20, ChatHistory: 3, RelayPerSecond: 100, SessionTTL: time.Hour, MaxNameLength: 16})
}

func login(t *testing.T, h *Hub, name string) string {
	t.Helper()
	tok, _, _, err := h.Login("", name)
	if err != nil {
		t.Fatalf("login %s: %v", name, err)
	}
	return tok
}

func next(t *testing.T, ch <-chan Event, typ string) Event {
	t.Helper()
	for {
		select {
		case ev := <-ch:
			if ev.Type == typ {
				return ev
			}
		case <-time.After(time.Second):
			t.Fatalf("no %s event", typ)
		}
	}
}

func TestNames(t *testing.T) {
	for _, bad := range []string{"", "a", " ", "<script>", "x\u202ey", strings.Repeat("a", 17), "-lead"} {
		if _, err := CleanName(bad, 16); err == nil {
			t.Errorf("%q accepted", bad)
		}
	}
	for _, good := range []string{"Ana", "Åsa Öberg", "bob_99", "Kalle-Anka"} {
		if _, err := CleanName(good, 16); err != nil {
			t.Errorf("%q refused: %v", good, err)
		}
	}
	h := newTestHub()
	login(t, h, "Ana")
	if _, _, _, err := h.Login("", "ANA"); !errors.Is(err, ErrNameTaken) {
		t.Errorf("duplicate name (case) accepted: %v", err)
	}
}

func TestCleanText(t *testing.T) {
	if got := CleanText("  hi\u200b  there\u202e\n\tyou ", 100); got != "hi there you" {
		t.Errorf("got %q", got)
	}
	if got := CleanText(strings.Repeat("x", 50), 10); len(got) != 10 {
		t.Errorf("not cut: %q", got)
	}
}

func TestChatAndRate(t *testing.T) {
	h := newTestHub()
	a := login(t, h, "Ana")
	ch, cancel, err := h.Subscribe(a)
	if err != nil {
		t.Fatal(err)
	}
	defer cancel()
	next(t, ch, "hello")
	for i := 0; i < 5; i++ {
		if _, err := h.Chat(a, "lobby", "hej"); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := h.Chat(a, "lobby", "hej"); !errors.Is(err, ErrRate) {
		t.Errorf("rate limit not applied: %v", err)
	}
	ev := next(t, ch, "chat")
	if ev.Data.(ChatLine).From != "Ana" {
		t.Errorf("bad chat event %+v", ev)
	}
	if len(h.lobby) != 3 {
		t.Errorf("history not capped: %d", len(h.lobby))
	}
	if _, err := h.Chat("nope", "lobby", "x"); !errors.Is(err, ErrNoSession) {
		t.Errorf("chat without session: %v", err)
	}
}

func TestTableRelay(t *testing.T) {
	h := newTestHub()
	host, guest, other := login(t, h, "Host"), login(t, h, "Guest"), login(t, h, "Other")
	hch, hc, _ := h.Subscribe(host)
	defer hc()
	gch, gc, _ := h.Subscribe(guest)
	defer gc()
	och, oc, _ := h.Subscribe(other)
	defer oc()

	tb, err := h.CreateTable(host, "", "hearts", "classic", 4, json.RawMessage(`{"target":100}`))
	if err != nil {
		t.Fatal(err)
	}
	if _, seat, err := h.Join(guest, tb.ID, -1); err != nil || seat != 1 {
		t.Fatalf("join: seat %d err %v", seat, err)
	}
	next(t, hch, "seat")

	// guest -> host only
	if err := h.Send(guest, 0, json.RawMessage(`{"a":1}`)); err != nil {
		t.Fatal(err)
	}
	r := next(t, hch, "relay").Data.(Relay)
	if r.From != 1 || string(r.Data) != `{"a":1}` {
		t.Errorf("relay %+v", r)
	}
	if err := h.Send(guest, -1, json.RawMessage(`{}`)); !errors.Is(err, ErrForbidden) {
		t.Errorf("guest broadcast allowed: %v", err)
	}
	// host -> seat
	if err := h.Send(host, 1, json.RawMessage(`{"view":1}`)); err != nil {
		t.Fatal(err)
	}
	if r := next(t, gch, "relay").Data.(Relay); r.From != 0 {
		t.Errorf("relay from %d", r.From)
	}
	// outsider cannot send or chat at the table
	if err := h.Send(other, 0, json.RawMessage(`{}`)); !errors.Is(err, ErrNoTable) {
		t.Errorf("outsider send: %v", err)
	}
	if _, err := h.Chat(other, tb.ID, "hi"); !errors.Is(err, ErrForbidden) {
		t.Errorf("outsider table chat: %v", err)
	}
	if err := h.Send(host, 1, json.RawMessage(`not json`)); !errors.Is(err, ErrBadRequest) {
		t.Errorf("invalid json relayed: %v", err)
	}
	_ = och
	// host leaves: table closes, guest is told
	if err := h.Leave(host); err != nil {
		t.Fatal(err)
	}
	next(t, gch, "closed")
	if tables, _ := h.Lobby(); len(tables) != 0 {
		t.Errorf("table not closed: %v", tables)
	}
}

func TestDisconnectClosesTable(t *testing.T) {
	h := newTestHub()
	host := login(t, h, "Host")
	_, cancel, _ := h.Subscribe(host)
	if _, err := h.CreateTable(host, "x", "whist", "", 4, nil); err != nil {
		t.Fatal(err)
	}
	cancel()
	if tables, _ := h.Lobby(); len(tables) != 0 {
		t.Errorf("table survived host disconnect")
	}
}

func TestLimits(t *testing.T) {
	h := newTestHub()
	a := login(t, h, "Ana")
	if _, err := h.CreateTable(a, "", "Bad Game", "", 4, nil); !errors.Is(err, ErrBadRequest) {
		t.Errorf("bad game id accepted")
	}
	if _, err := h.CreateTable(a, "", "hearts", "", 9, nil); !errors.Is(err, ErrBadRequest) {
		t.Errorf("9 seats accepted")
	}
	for i, n := range []string{"B1", "B2", "B3"} {
		tok := login(t, h, n)
		if _, err := h.CreateTable(tok, "", "krig", "", 2, nil); err != nil {
			t.Fatalf("table %d: %v", i, err)
		}
	}
	if _, err := h.CreateTable(a, "", "krig", "", 2, nil); !errors.Is(err, ErrFull) {
		t.Errorf("table limit not applied: %v", err)
	}
	big := json.RawMessage(`"` + strings.Repeat("x", 70<<10) + `"`)
	if err := h.Send(a, 0, big); !errors.Is(err, ErrTooLarge) {
		t.Errorf("large relay: %v", err)
	}
}

func TestExpire(t *testing.T) {
	h := newTestHub()
	now := time.Now()
	h.now = func() time.Time { return now }
	login(t, h, "Ana")
	now = now.Add(2 * time.Hour)
	h.Sweep()
	if _, _, _, err := h.Login("", "Ana"); err != nil {
		t.Errorf("name not released after TTL: %v", err)
	}
}
