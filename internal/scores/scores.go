// Package scores keeps the persistent top-10 lists.
//
// There is one list per difficulty and an overall list ("all"). Everything
// lives in a single JSON file that is replaced atomically on every change
// (temporary file, fsync, rename, fsync of the directory), so a crash or power
// loss leaves either the old or the new table, never a torn one.
package scores

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"
)

// Limits and allowed values.
const (
	// TopN is the number of entries kept per list.
	TopN = 10
	// All is the name of the overall list.
	All = "all"
	// MaxLevel is the last campaign level.
	MaxLevel = 40
	// DefaultName replaces empty names.
	DefaultName = "Player"
	// FileName is the name of the table inside the data directory.
	FileName = "scores.json"
)

var (
	// Difficulties are the difficulty ids, easiest first.
	Difficulties = []string{"super_easy", "easy", "normal", "hard", "super_hard", "insane"}
	// Variants are the accepted game ids (stored in the "variant" field for
	// compatibility with the arcade hall of fame); "campaign" marks a campaign
	// run, which mixes games.
	Variants = []string{"hearts", "whist", "spader", "plump", "skitgubbe", "krig", "vandatta", "finnsisjon", "svartepetter", "sjuan", "blackjack", "rummy", "ginrummy", "femhundra", "kasino", "campaign"}
)

// MaxScore is the highest plausible score for a run that reached level:
// campaign scores are cumulative over the levels with difficulty
// multipliers of up to 3x.
func MaxScore(level int) int { return 120000*level + 50000 }

// MinDuration is the shortest plausible run (seconds) that reached level.
func MinDuration(level int) int { return 20 * level }

// maxDuration bounds durationSec (a week of play).
const maxDuration = 7 * 24 * 3600

// maxXP bounds the experience points of one run.
const maxXP = 10_000_000

// Entry is one row of a high score list.
type Entry struct {
	Name        string `json:"name"`
	Score       int    `json:"score"`
	Level       int    `json:"level"`
	Difficulty  string `json:"difficulty"`
	Variant     string `json:"variant"`
	XP          int    `json:"xp"`
	DurationSec int    `json:"durationSec"`
	Date        string `json:"date"` // RFC 3339, UTC
}

// ErrInvalid wraps every validation error.
var ErrInvalid = errors.New("invalid score")

// fileFormat is the on-disk layout.
type fileFormat struct {
	Version int                `json:"version"`
	Lists   map[string][]Entry `json:"lists"`
}

// Store is a concurrency-safe set of top-10 lists backed by a file.
type Store struct {
	mu      sync.Mutex
	path    string
	maxName int
	lists   map[string][]Entry
	now     func() time.Time
	log     *slog.Logger
}

// Open loads (or creates) the table in dir. A corrupt file is moved aside
// (scores.json.corrupt-<unix time>) and an empty table is started.
func Open(dir string, maxNameLength int, log *slog.Logger) (*Store, error) {
	if log == nil {
		log = slog.Default()
	}
	if maxNameLength < 1 {
		maxNameLength = 16
	}
	s := &Store{path: filepath.Join(dir, FileName), maxName: maxNameLength, lists: map[string][]Entry{}, now: time.Now, log: log}
	b, err := os.ReadFile(s.path)
	switch {
	case errors.Is(err, os.ErrNotExist):
		return s, nil
	case err != nil:
		return nil, fmt.Errorf("reading %s: %w", s.path, err)
	}
	var f fileFormat
	if err := json.Unmarshal(b, &f); err != nil {
		aside := fmt.Sprintf("%s.corrupt-%d", s.path, time.Now().Unix())
		log.Error("high score table is corrupt; starting a new one", "file", s.path, "moved_to", aside, "err", err)
		if err := os.Rename(s.path, aside); err != nil {
			return nil, fmt.Errorf("moving corrupt %s aside: %w", s.path, err)
		}
		return s, nil
	}
	// Re-validate what was loaded, so a hand-edited file cannot inject
	// anything the API would refuse.
	for list, entries := range f.Lists {
		if list != All && !contains(Difficulties, list) {
			continue
		}
		for _, e := range entries {
			if err := s.normalize(&e); err != nil {
				log.Warn("dropping invalid stored score", "list", list, "err", err)
				continue
			}
			if _, err := time.Parse(time.RFC3339, e.Date); err != nil {
				log.Warn("dropping stored score with invalid date", "list", list, "date", e.Date)
				continue
			}
			if list == All || list == e.Difficulty {
				s.lists[list] = insert(s.lists[list], e)
			}
		}
	}
	return s, nil
}

// Path returns the file backing the store.
func (s *Store) Path() string { return s.path }

// List returns a copy of the given list ("all" or a difficulty).
func (s *Store) List(list string) ([]Entry, error) {
	if list != All && !contains(Difficulties, list) {
		return nil, fmt.Errorf("%w: unknown list %q", ErrInvalid, list)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]Entry{}, s.lists[list]...), nil
}

// Result is the outcome of Submit.
type Result struct {
	// Entry is the stored (sanitized) entry.
	Entry Entry
	// Rank is the 1-based position in the difficulty's list, 0 when the
	// score did not make the top 10.
	Rank int
	// OverallRank is the position in the "all" list (0 = not listed).
	OverallRank int
	// Entries is the difficulty's list after the submission.
	Entries []Entry
}

// Submit validates e, inserts it and persists the table when it made any
// list. The returned error wraps ErrInvalid for rejected submissions.
func (s *Store) Submit(e Entry) (Result, error) {
	if err := s.normalize(&e); err != nil {
		return Result{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	e.Date = s.now().UTC().Format(time.RFC3339)

	byDiff := insert(append([]Entry{}, s.lists[e.Difficulty]...), e)
	all := insert(append([]Entry{}, s.lists[All]...), e)
	res := Result{Entry: e, Rank: rankOf(byDiff, e), OverallRank: rankOf(all, e)}
	if res.Rank > 0 || res.OverallRank > 0 {
		next := make(map[string][]Entry, len(s.lists)+2)
		for k, v := range s.lists {
			next[k] = v
		}
		next[e.Difficulty] = byDiff
		next[All] = all
		if err := s.save(next); err != nil {
			return Result{}, err
		}
		s.lists = next
	}
	res.Entries = append([]Entry{}, s.lists[e.Difficulty]...)
	return res, nil
}

// normalize sanitizes the name and checks plausibility.
func (s *Store) normalize(e *Entry) error {
	e.Name = SanitizeName(e.Name, s.maxName)
	switch {
	case !contains(Difficulties, e.Difficulty):
		return fmt.Errorf("%w: unknown difficulty %q", ErrInvalid, e.Difficulty)
	case !contains(Variants, e.Variant):
		return fmt.Errorf("%w: unknown variant %q", ErrInvalid, e.Variant)
	case e.Level < 1 || e.Level > MaxLevel:
		return fmt.Errorf("%w: level %d outside 1..%d", ErrInvalid, e.Level, MaxLevel)
	case e.Score < 0 || e.Score > MaxScore(e.Level):
		return fmt.Errorf("%w: score %d is not plausible for level %d (max %d)", ErrInvalid, e.Score, e.Level, MaxScore(e.Level))
	case e.DurationSec < MinDuration(e.Level) || e.DurationSec > maxDuration:
		return fmt.Errorf("%w: duration %ds is not plausible for level %d (min %ds)", ErrInvalid, e.DurationSec, e.Level, MinDuration(e.Level))
	case e.XP < 0 || e.XP > maxXP:
		return fmt.Errorf("%w: xp %d outside 0..%d", ErrInvalid, e.XP, maxXP)
	}
	return nil
}

// SanitizeName makes a display name safe: control and format characters
// (including bidi overrides) and the markup characters < > & " ' ` are
// removed, whitespace runs become one space, the result is trimmed and cut to
// maxLen characters. An empty result becomes DefaultName.
func SanitizeName(name string, maxLen int) string {
	if !utf8.ValidString(name) {
		name = strings.ToValidUTF8(name, "")
	}
	var b strings.Builder
	space := false
	for _, r := range name {
		switch {
		case unicode.IsSpace(r):
			space = true
			continue
		case unicode.IsControl(r), unicode.Is(unicode.Cf, r), strings.ContainsRune("<>&\"'`", r),
			r == utf8.RuneError, unicode.Is(unicode.Co, r):
			continue
		}
		if space && b.Len() > 0 {
			b.WriteByte(' ')
		}
		space = false
		b.WriteRune(r)
	}
	out := []rune(b.String())
	if len(out) > maxLen {
		out = []rune(strings.TrimSpace(string(out[:maxLen])))
	}
	if len(out) == 0 {
		return DefaultName
	}
	return string(out)
}

// insert adds e to a sorted list and keeps the best TopN. On equal scores
// the older entry stays ahead, then the higher level.
func insert(list []Entry, e Entry) []Entry {
	list = append(list, e)
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].Score != list[j].Score {
			return list[i].Score > list[j].Score
		}
		return list[i].Level > list[j].Level
	})
	if len(list) > TopN {
		list = list[:TopN]
	}
	return list
}

func rankOf(list []Entry, e Entry) int {
	for i := range list {
		if list[i] == e {
			return i + 1
		}
	}
	return 0
}

// save writes lists atomically. Caller holds s.mu.
func (s *Store) save(lists map[string][]Entry) error {
	b, err := json.MarshalIndent(fileFormat{Version: 1, Lists: lists}, "", " ")
	if err != nil {
		return err
	}
	dir := filepath.Dir(s.path)
	tmp, err := os.CreateTemp(dir, ".scores-*.tmp")
	if err != nil {
		return fmt.Errorf("saving scores: %w", err)
	}
	name := tmp.Name()
	ok := false
	defer func() {
		if !ok {
			_ = tmp.Close()
			_ = os.Remove(name)
		}
	}()
	if err := tmp.Chmod(0o600); err != nil {
		return fmt.Errorf("saving scores: %w", err)
	}
	if _, err := tmp.Write(append(b, '\n')); err != nil {
		return fmt.Errorf("saving scores: %w", err)
	}
	if err := tmp.Sync(); err != nil {
		return fmt.Errorf("saving scores: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return fmt.Errorf("saving scores: %w", err)
	}
	if err := os.Rename(name, s.path); err != nil {
		return fmt.Errorf("saving scores: %w", err)
	}
	ok = true
	if d, err := os.Open(dir); err == nil {
		_ = d.Sync()
		_ = d.Close()
	}
	return nil
}

func contains(list []string, v string) bool {
	for _, s := range list {
		if s == v {
			return true
		}
	}
	return false
}
