package server

import (
	"bufio"
	"context"
	"encoding/json"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/rom/Kortbordet/internal/config"
)

type client struct {
	t    *testing.T
	base string
	c    *http.Client
}

func newClient(t *testing.T, base string) *client {
	jar, _ := cookiejar.New(nil)
	return &client{t: t, base: base, c: &http.Client{Jar: jar, Timeout: 5 * time.Second}}
}

func (c *client) post(path, body string) (int, map[string]any) {
	c.t.Helper()
	req, _ := http.NewRequest("POST", c.base+path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := c.c.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

// events opens the SSE stream and returns a channel of "type data" lines.
func (c *client) events(ctx context.Context) <-chan string {
	req, _ := http.NewRequestWithContext(ctx, "GET", c.base+"/api/events", nil)
	res, err := (&http.Client{Jar: c.c.Jar}).Do(req)
	if err != nil || res.StatusCode != 200 {
		c.t.Fatalf("events: %v %v", err, res)
	}
	ch := make(chan string, 64)
	go func() {
		defer res.Body.Close()
		sc := bufio.NewScanner(res.Body)
		sc.Buffer(make([]byte, 1<<20), 1<<20)
		typ := ""
		for sc.Scan() {
			l := sc.Text()
			if strings.HasPrefix(l, "event: ") {
				typ = l[7:]
			} else if strings.HasPrefix(l, "data: ") {
				ch <- typ + " " + l[6:]
			}
		}
		close(ch)
	}()
	return ch
}

func waitFor(t *testing.T, ch <-chan string, prefix string) string {
	t.Helper()
	timeout := time.After(3 * time.Second)
	for {
		select {
		case s, ok := <-ch:
			if !ok {
				t.Fatalf("stream closed waiting for %s", prefix)
			}
			if strings.HasPrefix(s, prefix) {
				return s
			}
		case <-timeout:
			t.Fatalf("timeout waiting for %s", prefix)
		}
	}
}

func TestOnlineFlow(t *testing.T) {
	_, h := newTestServer(t, nil)
	ts := httptest.NewServer(h)
	defer ts.Close()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	host, guest := newClient(t, ts.URL), newClient(t, ts.URL)
	if st, _ := host.post("/api/chat", `{"room":"lobby","text":"hi"}`); st != http.StatusUnauthorized {
		t.Errorf("chat without session: %d", st)
	}
	if st, out := host.post("/api/session", `{"name":"Ana"}`); st != 200 || out["name"] != "Ana" {
		t.Fatalf("login: %d %v", st, out)
	}
	if st, _ := guest.post("/api/session", `{"name":"ana"}`); st != http.StatusConflict {
		t.Errorf("duplicate name: %d", st)
	}
	if st, _ := guest.post("/api/session", `{"name":"Bo"}`); st != 200 {
		t.Fatal("guest login")
	}
	he, ge := host.events(ctx), guest.events(ctx)
	waitFor(t, he, "hello")
	waitFor(t, ge, "hello")

	if st, _ := guest.post("/api/chat", `{"room":"lobby","text":"hej <b>alla</b>"}`); st != 200 {
		t.Fatal("chat")
	}
	if l := waitFor(t, he, "chat"); !strings.Contains(l, `"from":"Bo"`) {
		t.Errorf("chat line %s", l)
	}
	st, tb := host.post("/api/tables", `{"game":"hearts","variant":"classic","seats":4}`)
	if st != 200 {
		t.Fatalf("create table: %d %v", st, tb)
	}
	id := tb["id"].(string)
	if st, out := guest.post("/api/tables/"+id+"/join", `{}`); st != 200 || out["seat"].(float64) != 1 {
		t.Fatalf("join: %d %v", st, out)
	}
	waitFor(t, he, "seat")
	if st, _ := guest.post("/api/tables/send", `{"to":0,"data":{"t":"act"}}`); st != http.StatusNoContent {
		t.Fatalf("send: %d", st)
	}
	if l := waitFor(t, he, "relay"); !strings.Contains(l, `"from":1`) {
		t.Errorf("relay %s", l)
	}
	if st, _ := guest.post("/api/tables/send", `{"to":-1,"data":{}}`); st != http.StatusForbidden {
		t.Errorf("guest broadcast: %d", st)
	}
	if st, _ := host.post("/api/tables/leave", `{}`); st != 200 {
		t.Fatal("leave")
	}
	waitFor(t, ge, "closed")
}

func TestOnlineCrossSite(t *testing.T) {
	_, h := newTestServer(t, nil)
	w := do(h, "POST", "/api/session", `{"name":"Ana"}`, map[string]string{"Content-Type": "application/json", "Sec-Fetch-Site": "cross-site"})
	if w.Code != http.StatusForbidden {
		t.Errorf("cross-site login: %d", w.Code)
	}
}

func TestOnlineDisabled(t *testing.T) {
	_, h := newTestServer(t, func(c *config.Config) { c.Online = false })
	if w := do(h, "GET", "/api/lobby", "", nil); w.Code != http.StatusNotFound {
		t.Errorf("lobby with online off: %d", w.Code)
	}
}
