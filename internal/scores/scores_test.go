package scores

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func quiet() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func valid(name string, score int) Entry {
	return Entry{Name: name, Score: score, Level: 5, Difficulty: "normal", Variant: "hearts", XP: 100, DurationSec: 600}
}

func TestSanitizeName(t *testing.T) {
	cases := map[string]string{
		"  Ana  María ":                  "Ana María",
		"<script>alert(1)</script>":      "scriptalert(1)/s",
		"Tab\tand\nnewline":              "Tab and newline",
		"\u202eevil\u202c":               "evil",
		"":                               DefaultName,
		"   ":                            DefaultName,
		"<>&\"'":                         DefaultName,
		"abcdefghijklmnopqrstuvwxyz":     "abcdefghijklmnop",
		"Åsa Öberg":                      "Åsa Öberg",
		"fifteen chars x yz":             "fifteen chars x",
		"bad\xffutf8":                    "badutf8",
		"zero\u200bwidth":                "zerowidth",
		"\x00\x01ctl\x7f":                "ctl",
		"Jalapeño 🌶":                     "Jalapeño 🌶",
		"a                            b": "a b",
	}
	for in, want := range cases {
		if got := SanitizeName(in, 16); got != want {
			t.Errorf("SanitizeName(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestValidation(t *testing.T) {
	s, err := Open(t.TempDir(), 16, quiet())
	if err != nil {
		t.Fatal(err)
	}
	bad := []func(e *Entry){
		func(e *Entry) { e.Difficulty = "medium" },
		func(e *Entry) { e.Difficulty = "all" },
		func(e *Entry) { e.Variant = "poker" },
		func(e *Entry) { e.Level = 0 },
		func(e *Entry) { e.Level = 41 },
		func(e *Entry) { e.Score = -1 },
		func(e *Entry) { e.Score = MaxScore(e.Level) + 1 },
		func(e *Entry) { e.DurationSec = MinDuration(e.Level) - 1 },
		func(e *Entry) { e.DurationSec = maxDuration + 1 },
		func(e *Entry) { e.XP = -5 },
	}
	for i, mod := range bad {
		e := valid("x", 100)
		mod(&e)
		if _, err := s.Submit(e); !errors.Is(err, ErrInvalid) {
			t.Errorf("case %d: expected ErrInvalid, got %v", i, err)
		}
	}
	e := valid("x", MaxScore(5))
	e.Variant = "campaign"
	e.DurationSec = MinDuration(5)
	if _, err := s.Submit(e); err != nil {
		t.Fatalf("boundary values must be accepted: %v", err)
	}
}

func TestTopTenAndPersistence(t *testing.T) {
	dir := t.TempDir()
	s, err := Open(dir, 16, quiet())
	if err != nil {
		t.Fatal(err)
	}
	clock := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s.now = func() time.Time { clock = clock.Add(time.Second); return clock }

	for i := 1; i <= 12; i++ {
		e := valid(fmt.Sprintf("p%d", i), i*100)
		if i%2 == 0 {
			e.Difficulty = "hard"
		}
		r, err := s.Submit(e)
		if err != nil {
			t.Fatal(err)
		}
		if r.OverallRank != 1 {
			t.Errorf("score %d should lead the overall list, rank %d", e.Score, r.OverallRank)
		}
	}
	all, _ := s.List(All)
	if len(all) != TopN || all[0].Score != 1200 || all[9].Score != 300 {
		t.Fatalf("overall list wrong: %+v", all)
	}
	hard, _ := s.List("hard")
	if len(hard) != 6 || hard[0].Name != "p12" {
		t.Fatalf("hard list wrong: %+v", hard)
	}
	if all[0].Date != "2026-01-02T03:04:17Z" {
		t.Errorf("date: %s", all[0].Date)
	}

	// low scores are accepted; they rank only where a list has room
	r, err := s.Submit(valid("low", 1))
	if err != nil || r.Rank != 7 {
		// "normal" has only 6 entries, so it still ranks there
		t.Fatalf("rank %d err %v", r.Rank, err)
	}
	r, err = s.Submit(func() Entry { e := valid("low", 0); e.Difficulty = "hard"; return e }())
	if err != nil {
		t.Fatal(err)
	}
	if r.Rank != 7 || r.OverallRank != 0 {
		t.Fatalf("rank %d overall %d", r.Rank, r.OverallRank)
	}

	st, err := os.Stat(s.Path())
	if err != nil {
		t.Fatal(err)
	}
	if st.Mode().Perm() != 0o600 {
		t.Errorf("mode %v", st.Mode())
	}
	left, _ := filepath.Glob(filepath.Join(dir, ".scores-*"))
	if len(left) != 0 {
		t.Errorf("temporary files left: %v", left)
	}

	s2, err := Open(dir, 16, quiet())
	if err != nil {
		t.Fatal(err)
	}
	all2, _ := s2.List(All)
	if fmt.Sprint(all2) != fmt.Sprint(all) {
		t.Fatalf("reloaded list differs:\n%v\n%v", all2, all)
	}
	if _, err := s2.List("bogus"); err == nil {
		t.Fatal("unknown list must fail")
	}
}

func TestCorruptFileMovedAside(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, FileName), []byte("{not json"), 0o600); err != nil {
		t.Fatal(err)
	}
	s, err := Open(dir, 16, quiet())
	if err != nil {
		t.Fatal(err)
	}
	if l, _ := s.List(All); len(l) != 0 {
		t.Fatal("expected empty table")
	}
	aside, _ := filepath.Glob(filepath.Join(dir, FileName+".corrupt-*"))
	if len(aside) != 1 {
		t.Fatalf("corrupt file not moved aside: %v", aside)
	}
}

func TestInvalidStoredEntriesDropped(t *testing.T) {
	dir := t.TempDir()
	content := `{"version":1,"lists":{"all":[
	 {"name":"<b>ok</b>","score":10,"level":1,"difficulty":"easy","variant":"sjuan","xp":1,"durationSec":30,"date":"2026-01-01T00:00:00Z"},
	 {"name":"cheat","score":99999999,"level":1,"difficulty":"easy","variant":"sjuan","xp":1,"durationSec":30,"date":"2026-01-01T00:00:00Z"},
	 {"name":"nodate","score":5,"level":1,"difficulty":"easy","variant":"sjuan","xp":1,"durationSec":30,"date":"yesterday"}],
	 "bogus":[{"name":"x"}]}}`
	if err := os.WriteFile(filepath.Join(dir, FileName), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	s, err := Open(dir, 16, quiet())
	if err != nil {
		t.Fatal(err)
	}
	all, _ := s.List(All)
	if len(all) != 1 || all[0].Name != "bok/b" {
		t.Fatalf("%+v", all)
	}
}

func TestConcurrentSubmit(t *testing.T) {
	s, err := Open(t.TempDir(), 16, quiet())
	if err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			e := valid(fmt.Sprintf("g%d", i), i*10)
			e.Difficulty = Difficulties[i%len(Difficulties)]
			if _, err := s.Submit(e); err != nil {
				t.Error(err)
			}
			_, _ = s.List(All)
		}(i)
	}
	wg.Wait()
	all, _ := s.List(All)
	if len(all) != TopN || all[0].Score != 490 {
		t.Fatalf("%+v", all)
	}
	for _, e := range all {
		if strings.TrimSpace(e.Date) == "" {
			t.Fatal("missing date")
		}
	}
}
