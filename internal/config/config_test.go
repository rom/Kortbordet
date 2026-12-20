package config

import (
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func load(t *testing.T, args, env []string) (*Config, Command, error) {
	t.Helper()
	return Load(args, env, io.Discard)
}

func TestDefaultsValid(t *testing.T) {
	c, cmd, err := load(t, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	if cmd.Version || cmd.PrintConfig || cmd.CheckConfig {
		t.Fatal("no command expected")
	}
	if c.Listen != "127.0.0.1" || c.Port != 8080 || c.DataDir != "data" || c.DefaultView != "2d" ||
		c.DefaultGame != "hearts" || c.DefaultDifficulty != "normal" || !c.Sandbox || c.MaxNameLength != 16 {
		t.Fatalf("unexpected defaults: %+v", c)
	}
	if c.Addr() != "127.0.0.1:8080" {
		t.Fatal(c.Addr())
	}
}

func writeFile(t *testing.T, content string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "kortbordet.json")
	if err := os.WriteFile(p, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return p
}

func TestPrecedence(t *testing.T) {
	file := writeFile(t, `{"port": 9000, "log-level": "debug", "music-volume": 10, "default-language": "sv",
		"trusted-proxies": ["10.0.0.0/8"], "read-timeout": "5s"}`)
	env := []string{"KORTBORDET_PORT=9100", "KORTBORDET_MUSIC_VOLUME=20", "PATH=/bin"}
	c, _, err := load(t, []string{"-config", file, "-port", "9200"}, env)
	if err != nil {
		t.Fatal(err)
	}
	if c.Port != 9200 {
		t.Errorf("flag must win: port %d", c.Port)
	}
	if c.MusicVolume != 20 {
		t.Errorf("env must beat file: music %d", c.MusicVolume)
	}
	if c.LogLevel != "debug" || c.DefaultLanguage != "sv" {
		t.Errorf("file values lost: %+v", c)
	}
	if c.ReadTimeout.Duration != 5*time.Second || len(c.TrustedProxies) != 1 {
		t.Errorf("typed file values: %v %v", c.ReadTimeout, c.TrustedProxies)
	}
	if c.ConfigFile != file {
		t.Errorf("config file %q", c.ConfigFile)
	}
}

func TestConfigFromEnv(t *testing.T) {
	file := writeFile(t, `{"port": 9300}`)
	c, _, err := load(t, nil, []string{"KORTBORDET_CONFIG=" + file})
	if err != nil {
		t.Fatal(err)
	}
	if c.Port != 9300 {
		t.Fatal(c.Port)
	}
}

func TestRejects(t *testing.T) {
	cases := map[string]struct {
		file string
		args []string
		env  []string
	}{
		"unknown file key":   {file: `{"prot": 1}`},
		"trailing data":      {file: `{"port": 1} {}`},
		"wrong type":         {file: `{"port": "x"}`},
		"unknown env":        {env: []string{"KORTBORDET_PROT=1"}},
		"bad env value":      {env: []string{"KORTBORDET_SANDBOX=maybe"}},
		"bad port":           {args: []string{"-port", "70000"}},
		"zero port":          {args: []string{"-port", "0"}},
		"bad difficulty":     {args: []string{"-default-difficulty", "medium"}},
		"bad game":           {args: []string{"-default-game", "poker"}},
		"bad view":           {args: []string{"-default-view", "4d"}},
		"bad language":       {args: []string{"-default-language", "de"}},
		"bad volume":         {args: []string{"-music-volume", "101"}},
		"bad theme":          {args: []string{"-default-theme", "../x"}},
		"bad log level":      {args: []string{"-log-level", "verbose"}},
		"bad cidr":           {args: []string{"-trusted-proxies", "10.0.0.0/33"}},
		"half tls":           {args: []string{"-tls-cert", "/nonexistent"}},
		"redirect sans tls":  {args: []string{"-http-redirect-port", "80"}},
		"bad frame ancestor": {args: []string{"-frame-ancestors", "'self'; script-src *"}},
		"empty data dir":     {args: []string{"-data-dir", " "}},
		"missing web dir":    {args: []string{"-web-dir", "/nonexistent/web"}},
		"bad listen":         {args: []string{"-listen", "not a host!"}},
		"extra args":         {args: []string{"stray"}},
		"bad duration":       {args: []string{"-read-timeout", "1ms"}},
		"group sans user":    {args: []string{"-group", "kortbordet"}},
		"bad arcade mode":    {args: []string{"-arcade-mode", "maybe"}},
		"bad seccomp action": {args: []string{"-seccomp-action", "allow"}},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			args := tc.args
			if tc.file != "" {
				args = append([]string{"-config", writeFile(t, tc.file)}, args...)
			}
			if _, _, err := load(t, args, tc.env); err == nil {
				t.Fatal("expected an error")
			}
		})
	}
}

func TestCommands(t *testing.T) {
	_, cmd, err := load(t, []string{"-version", "-print-config", "-check-config"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if !cmd.Version || !cmd.PrintConfig || !cmd.CheckConfig {
		t.Fatalf("%+v", cmd)
	}
	// command flags are not configuration
	if _, _, err := load(t, nil, []string{"KORTBORDET_VERSION=1"}); err == nil {
		t.Fatal("KORTBORDET_VERSION must be rejected")
	}
	if _, _, err := load(t, []string{"-config", writeFile(t, `{"print-config": true}`)}, nil); err == nil {
		t.Fatal("print-config in the file must be rejected")
	}
}

// -print-config output must be a valid config file that reproduces the
// same configuration.
func TestPrintConfigRoundTrip(t *testing.T) {
	c, _, err := load(t, []string{"-port", "8123", "-trusted-proxies", "127.0.0.1/32,::1/128", "-idle-timeout", "3m"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	file := writeFile(t, string(c.JSON()))
	c2, _, err := load(t, []string{"-config", file}, nil)
	if err != nil {
		t.Fatal(err)
	}
	c2.ConfigFile = ""
	a, _ := json.Marshal(c)
	b, _ := json.Marshal(c2)
	if string(a) != string(b) {
		t.Fatalf("round trip differs:\n%s\n%s", a, b)
	}
}

// configs/kortbordet.json must list every option and load cleanly.
func TestExampleConfig(t *testing.T) {
	path := filepath.Join("..", "..", "configs", "kortbordet.json")
	b, err := os.ReadFile(path)
	if err != nil {
		t.Skip("example config not found")
	}
	var keys map[string]any
	if err := json.Unmarshal(b, &keys); err != nil {
		t.Fatal(err)
	}
	var all map[string]any
	_ = json.Unmarshal(Defaults().JSON(), &all)
	for k := range all {
		if _, ok := keys[k]; !ok {
			t.Errorf("configs/kortbordet.json lacks %q", k)
		}
	}
	if _, _, err := load(t, []string{"-config", path}, nil); err != nil {
		t.Fatal(err)
	}
}

func TestCIDRList(t *testing.T) {
	var l CIDRList
	if err := l.Set(" 127.0.0.1 , ::1/128,10.0.0.0/8 "); err != nil {
		t.Fatal(err)
	}
	p, err := l.Prefixes()
	if err != nil || len(p) != 3 || p[0].Bits() != 32 {
		t.Fatalf("%v %v", p, err)
	}
	if err := json.Unmarshal([]byte(`"192.168.0.0/16"`), &l); err != nil || len(l) != 1 {
		t.Fatal(l, err)
	}
	if !strings.Contains(EnvName("data-dir"), "KORTBORDET_DATA_DIR") {
		t.Fatal(EnvName("data-dir"))
	}
}

func TestDurationJSON(t *testing.T) {
	var d Duration
	if err := json.Unmarshal([]byte(`90`), &d); err != nil || d.Duration != 90*time.Second {
		t.Fatal(d, err)
	}
	if err := json.Unmarshal([]byte(`"2m"`), &d); err != nil || d.Duration != 2*time.Minute {
		t.Fatal(d, err)
	}
	if err := json.Unmarshal([]byte(`true`), &d); err == nil {
		t.Fatal("bool must be rejected")
	}
}
