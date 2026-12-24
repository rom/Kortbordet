// Package config loads and validates the server configuration.
//
// Precedence, lowest first:
//
//	built-in defaults < JSON config file (-config) < KORTBORDET_* environment
//	variables < command-line flags
//
// Every option has one canonical name that is used everywhere: as the flag
// (-data-dir), as the key in the JSON file ("data-dir") and, upper-cased with
// dashes turned into underscores, as the environment variable
// (KORTBORDET_DATA_DIR). Unknown keys in the file and unknown KORTBORDET_*
// variables are rejected, so typos never pass silently.
package config

import (
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"net/netip"
	"os"
	"regexp"
	"sort"
	"strings"
	"time"
)

// EnvPrefix is the prefix of all environment variables read by Load.
const EnvPrefix = "KORTBORDET_"

// Allowed values of the enumerated options.
var (
	Languages    = []string{"en", "sv"}
	Difficulties = []string{"super_easy", "easy", "normal", "hard", "super_hard", "insane"}
	Games        = []string{"hearts", "whist", "spader", "plump", "skitgubbe", "krig", "vandatta", "finnsisjon", "svartepetter", "sjuan", "blackjack", "rummy", "ginrummy", "femhundra", "kasino"}
	Views        = []string{"2d", "3d"}
	ArcadeModes  = []string{"auto", "on", "off"}
	LogLevels    = []string{"debug", "info", "warn", "error"}
	LogFormats   = []string{"text", "json"}
	SeccompModes = []string{"errno", "kill", "log"}
)

// Config is the effective server configuration. The JSON names are the
// option names; -print-config output is a valid config file.
type Config struct {
	// ConfigFile is the file the configuration was read from ("" = none).
	ConfigFile string `json:"-"`

	// network
	Listen            string   `json:"listen"`
	Port              int      `json:"port"`
	TLSCert           string   `json:"tls-cert"`
	TLSKey            string   `json:"tls-key"`
	HTTPRedirectPort  int      `json:"http-redirect-port"`
	ACMEWebroot       string   `json:"acme-webroot"`
	TrustedProxies    CIDRList `json:"trusted-proxies"`
	TrustProxyHeaders bool     `json:"trust-proxy-headers"`
	ReadTimeout       Duration `json:"read-timeout"`
	WriteTimeout      Duration `json:"write-timeout"`
	IdleTimeout       Duration `json:"idle-timeout"`
	MaxHeaderBytes    int      `json:"max-header-bytes"`
	FrameAncestors    string   `json:"frame-ancestors"`

	// files and logging
	DataDir   string `json:"data-dir"`
	WebDir    string `json:"web-dir"`
	LogLevel  string `json:"log-level"`
	LogFormat string `json:"log-format"`

	// high scores
	MaxNameLength  int `json:"max-name-length"`
	ScoreRateLimit int `json:"score-rate-limit"`

	// online play and chat
	Online           bool     `json:"online"`
	MaxOnlinePlayers int      `json:"max-online-players"`
	MaxTables        int      `json:"max-tables"`
	ChatPerMinute    int      `json:"chat-per-minute"`
	ChatMaxLength    int      `json:"chat-max-length"`
	ChatHistory      int      `json:"chat-history"`
	RelayPerSecond   int      `json:"relay-per-second"`
	SessionTTL       Duration `json:"session-ttl"`

	// defaults handed to the browser client (GET /api/config)
	DefaultLanguage   string `json:"default-language"`
	DefaultDifficulty string `json:"default-difficulty"`
	DefaultGame       string `json:"default-game"`
	DefaultView       string `json:"default-view"`
	DefaultTheme      string `json:"default-theme"`
	DefaultDeck       string `json:"default-deck"`
	DefaultBack       string `json:"default-back"`
	DefaultFelt       string `json:"default-felt"`
	DemoIdleSeconds   int    `json:"demo-idle-seconds"`
	MusicVolume       int    `json:"music-volume"`
	SFXVolume         int    `json:"sfx-volume"`
	ArcadeMode        string `json:"arcade-mode"`

	// self-sandboxing (Linux)
	Sandbox          bool   `json:"sandbox"`
	Landlock         bool   `json:"landlock"`
	Seccomp          bool   `json:"seccomp"`
	SeccompAction    string `json:"seccomp-action"`
	DropCapabilities bool   `json:"drop-capabilities"`
	NoNewPrivs       bool   `json:"no-new-privs"`
	SandboxStrict    bool   `json:"sandbox-strict"`
	User             string `json:"user"`
	Group            string `json:"group"`
}

// Command holds the flags that select an action instead of configuring the
// server. They are accepted on the command line only.
type Command struct {
	Version     bool
	PrintConfig bool
	CheckConfig bool
}

// Defaults returns the built-in configuration.
func Defaults() *Config {
	return &Config{
		Listen:            "127.0.0.1",
		Port:              8080,
		DataDir:           "data",
		ReadTimeout:       Duration{15 * time.Second},
		WriteTimeout:      Duration{30 * time.Second},
		IdleTimeout:       Duration{120 * time.Second},
		MaxHeaderBytes:    32 << 10,
		FrameAncestors:    "'self'",
		LogLevel:          "info",
		LogFormat:         "text",
		MaxNameLength:     16,
		ScoreRateLimit:    20,
		Online:            true,
		MaxOnlinePlayers:  200,
		MaxTables:         50,
		ChatPerMinute:     20,
		ChatMaxLength:     240,
		ChatHistory:       60,
		RelayPerSecond:    30,
		SessionTTL:        Duration{12 * time.Hour},
		DefaultLanguage:   "en",
		DefaultDifficulty: "normal",
		DefaultGame:       "hearts",
		DefaultView:       "2d",
		DefaultTheme:      "classic",
		DefaultDeck:       "classic",
		DefaultBack:       "royal",
		DefaultFelt:       "auto",
		DemoIdleSeconds:   60,
		MusicVolume:       70,
		SFXVolume:         80,
		ArcadeMode:        "auto",
		Sandbox:           true,
		Landlock:          true,
		Seccomp:           true,
		SeccompAction:     "errno",
		DropCapabilities:  true,
		NoNewPrivs:        true,
	}
}

// bind registers every configuration option on fs, writing into c. The
// current values of c become the flag defaults.
func bind(fs *flag.FlagSet, c *Config) {
	fs.StringVar(&c.Listen, "listen", c.Listen, "address to listen on (IP or host name; empty = all interfaces)")
	fs.IntVar(&c.Port, "port", c.Port, "TCP port of the game server")
	fs.StringVar(&c.TLSCert, "tls-cert", c.TLSCert, "TLS certificate chain (PEM); enables HTTPS together with -tls-key")
	fs.StringVar(&c.TLSKey, "tls-key", c.TLSKey, "TLS private key (PEM)")
	fs.IntVar(&c.HTTPRedirectPort, "http-redirect-port", c.HTTPRedirectPort, "with TLS: plain HTTP port that redirects to HTTPS and answers ACME challenges (0 = off)")
	fs.StringVar(&c.ACMEWebroot, "acme-webroot", c.ACMEWebroot, "directory served at /.well-known/acme-challenge/ on plain HTTP (Let's Encrypt webroot mode)")
	fs.Var(&c.TrustedProxies, "trusted-proxies", "comma separated CIDRs of reverse proxies whose X-Forwarded-For is trusted")
	fs.BoolVar(&c.TrustProxyHeaders, "trust-proxy-headers", c.TrustProxyHeaders, "trust X-Forwarded-For from every peer (only behind a proxy that sets it)")
	fs.Var(&c.ReadTimeout, "read-timeout", "maximum time to read a request")
	fs.Var(&c.WriteTimeout, "write-timeout", "maximum time to write a response")
	fs.Var(&c.IdleTimeout, "idle-timeout", "keep-alive idle timeout")
	fs.IntVar(&c.MaxHeaderBytes, "max-header-bytes", c.MaxHeaderBytes, "maximum size of request headers in bytes")
	fs.StringVar(&c.FrameAncestors, "frame-ancestors", c.FrameAncestors, "CSP frame-ancestors sources (who may embed the game in a frame)")
	fs.StringVar(&c.DataDir, "data-dir", c.DataDir, "directory for persistent data (high scores)")
	fs.StringVar(&c.WebDir, "web-dir", c.WebDir, "serve the web client from this directory instead of the embedded copy (development)")
	fs.StringVar(&c.LogLevel, "log-level", c.LogLevel, "log level: "+strings.Join(LogLevels, ", "))
	fs.StringVar(&c.LogFormat, "log-format", c.LogFormat, "log format: "+strings.Join(LogFormats, ", "))
	fs.IntVar(&c.MaxNameLength, "max-name-length", c.MaxNameLength, "maximum length of a high score name (characters)")
	fs.IntVar(&c.ScoreRateLimit, "score-rate-limit", c.ScoreRateLimit, "score submissions allowed per client IP and minute (0 = unlimited)")
	fs.BoolVar(&c.Online, "online", c.Online, "enable online tables, the lobby and chat")
	fs.IntVar(&c.MaxOnlinePlayers, "max-online-players", c.MaxOnlinePlayers, "players online at the same time")
	fs.IntVar(&c.MaxTables, "max-tables", c.MaxTables, "open online tables at the same time")
	fs.IntVar(&c.ChatPerMinute, "chat-per-minute", c.ChatPerMinute, "chat lines per player and minute (0 = unlimited)")
	fs.IntVar(&c.ChatMaxLength, "chat-max-length", c.ChatMaxLength, "maximum characters in a chat line")
	fs.IntVar(&c.ChatHistory, "chat-history", c.ChatHistory, "lobby chat lines kept for players who arrive later (0 = none)")
	fs.IntVar(&c.RelayPerSecond, "relay-per-second", c.RelayPerSecond, "game messages per player and second at online tables")
	fs.Var(&c.SessionTTL, "session-ttl", "an online player name is released after this long without a connection")
	fs.StringVar(&c.DefaultLanguage, "default-language", c.DefaultLanguage, "language for browsers that prefer none of these: "+strings.Join(Languages, ", "))
	fs.StringVar(&c.DefaultDifficulty, "default-difficulty", c.DefaultDifficulty, "client default difficulty: "+strings.Join(Difficulties, ", "))
	fs.StringVar(&c.DefaultGame, "default-game", c.DefaultGame, "client default game for quick play: "+strings.Join(Games, ", "))
	fs.StringVar(&c.DefaultView, "default-view", c.DefaultView, "client default board view: "+strings.Join(Views, ", "))
	fs.StringVar(&c.DefaultTheme, "default-theme", c.DefaultTheme, "client default colour theme")
	fs.StringVar(&c.DefaultDeck, "default-deck", c.DefaultDeck, "client default card face design (classic, fourcolor, large, nordic, modern)")
	fs.StringVar(&c.DefaultBack, "default-back", c.DefaultBack, "client default card back design")
	fs.StringVar(&c.DefaultFelt, "default-felt", c.DefaultFelt, "client default table cloth (auto = matches the scene, green, blue, red, burgundy, teal, purple, black, sand)")
	fs.IntVar(&c.DemoIdleSeconds, "demo-idle-seconds", c.DemoIdleSeconds, "start the demo after this many idle seconds in the menu (0 = off)")
	fs.IntVar(&c.MusicVolume, "music-volume", c.MusicVolume, "client default music volume (0-100)")
	fs.IntVar(&c.SFXVolume, "sfx-volume", c.SFXVolume, "client default sound effect volume (0-100)")
	fs.StringVar(&c.ArcadeMode, "arcade-mode", c.ArcadeMode, "arcade launcher integration: "+strings.Join(ArcadeModes, ", "))
	fs.BoolVar(&c.Sandbox, "sandbox", c.Sandbox, "confine the process (Linux): master switch for the options below")
	fs.BoolVar(&c.Landlock, "landlock", c.Landlock, "restrict file system and TCP access with Landlock")
	fs.BoolVar(&c.Seccomp, "seccomp", c.Seccomp, "install a seccomp-bpf system call allowlist")
	fs.StringVar(&c.SeccompAction, "seccomp-action", c.SeccompAction, "what a disallowed system call does: errno (fail with EPERM), kill (kill the process), log (allow and log; for debugging)")
	fs.BoolVar(&c.DropCapabilities, "drop-capabilities", c.DropCapabilities, "drop all Linux capabilities after binding")
	fs.BoolVar(&c.NoNewPrivs, "no-new-privs", c.NoNewPrivs, "set PR_SET_NO_NEW_PRIVS")
	fs.BoolVar(&c.SandboxStrict, "sandbox-strict", c.SandboxStrict, "refuse to start when a sandbox mechanism is unavailable")
	fs.StringVar(&c.User, "user", c.User, "when started as root: switch to this user after binding (e.g. kortbordet)")
	fs.StringVar(&c.Group, "group", c.Group, "group for -user (default: the user's primary group)")
}

// commandFlags are accepted only on the command line.
var commandFlags = map[string]bool{"config": true, "version": true, "print-config": true, "check-config": true, "help": true, "h": true}

func newFlagSet(c *Config, cmd *Command, cfgFile *string, out io.Writer) *flag.FlagSet {
	fs := flag.NewFlagSet("kortbordet", flag.ContinueOnError)
	fs.SetOutput(out)
	fs.StringVar(cfgFile, "config", *cfgFile, "JSON configuration file (env "+EnvPrefix+"CONFIG)")
	fs.BoolVar(&cmd.Version, "version", false, "print the version and exit")
	fs.BoolVar(&cmd.PrintConfig, "print-config", false, "print the effective configuration as JSON and exit")
	fs.BoolVar(&cmd.CheckConfig, "check-config", false, "validate the configuration and exit")
	bind(fs, c)
	fs.Usage = func() {
		fmt.Fprintf(fs.Output(), "Usage: kortbordet [options]\n\n"+
			"Kortbordet game server. Options may also be set in a JSON file (-config)\n"+
			"using the option name as key, or as environment variables %s<NAME>\n"+
			"(e.g. %sDATA_DIR). Precedence: defaults < file < environment < flags.\n\nOptions:\n", EnvPrefix, EnvPrefix)
		fs.PrintDefaults()
	}
	return fs
}

// EnvName returns the environment variable for an option name.
func EnvName(option string) string {
	return EnvPrefix + strings.ToUpper(strings.ReplaceAll(option, "-", "_"))
}

// Load builds the configuration from args (without the program name), the
// environment (os.Environ format) and the config file named by -config or
// KORTBORDET_CONFIG. Usage and flag errors are written to out.
func Load(args, environ []string, out io.Writer) (*Config, Command, error) {
	env := map[string]string{}
	for _, kv := range environ {
		if k, v, ok := strings.Cut(kv, "="); ok && strings.HasPrefix(k, EnvPrefix) {
			env[k] = v
		}
	}

	// Pass 1: find -config (and report flag syntax errors early).
	var cmd Command
	cfgFile := env[EnvPrefix+"CONFIG"]
	scratch := Defaults()
	if err := newFlagSet(scratch, &cmd, &cfgFile, out).Parse(args); err != nil {
		return nil, cmd, err
	}

	// Pass 2: defaults < file < env < flags.
	c := Defaults()
	if cfgFile != "" {
		if err := loadFile(c, cfgFile); err != nil {
			return nil, cmd, err
		}
	}
	cmd = Command{}
	fs := newFlagSet(c, &cmd, &cfgFile, out)
	known := map[string]bool{EnvPrefix + "CONFIG": true}
	var envErr []error
	fs.VisitAll(func(f *flag.Flag) {
		if commandFlags[f.Name] {
			return
		}
		name := EnvName(f.Name)
		known[name] = true
		if v, ok := env[name]; ok {
			if err := fs.Set(f.Name, v); err != nil {
				envErr = append(envErr, fmt.Errorf("environment %s: %w", name, err))
			}
		}
	})
	for _, k := range sortedKeys(env) {
		if !known[k] {
			envErr = append(envErr, fmt.Errorf("unknown environment variable %s", k))
		}
	}
	if len(envErr) > 0 {
		return nil, cmd, errors.Join(envErr...)
	}
	if err := fs.Parse(args); err != nil {
		return nil, cmd, err
	}
	if fs.NArg() > 0 {
		return nil, cmd, fmt.Errorf("unexpected arguments: %q", fs.Args())
	}
	c.ConfigFile = cfgFile
	if err := c.Validate(); err != nil {
		return nil, cmd, err
	}
	return c, cmd, nil
}

func loadFile(c *Config, path string) error {
	b, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("config file: %w", err)
	}
	dec := json.NewDecoder(bytes.NewReader(b))
	dec.DisallowUnknownFields()
	if err := dec.Decode(c); err != nil {
		return fmt.Errorf("config file %s: %w", path, err)
	}
	if dec.More() {
		return fmt.Errorf("config file %s: trailing data after the JSON object", path)
	}
	return nil
}

var (
	nameRe = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,31}$`)
	// a CSP source expression: keyword, scheme, or host source
	cspSourceRe = regexp.MustCompile(`^('self'|'none'|[a-z][a-z0-9+.-]*:|([a-z][a-z0-9+.-]*://)?(\*\.)?[A-Za-z0-9.-]+(:(\d{1,5}|\*))?(/[A-Za-z0-9._~/-]*)?|\*)$`)
)

// Validate checks every option and returns all problems at once.
func (c *Config) Validate() error {
	var errs []error
	bad := func(format string, a ...any) { errs = append(errs, fmt.Errorf(format, a...)) }
	oneOf := func(opt, v string, allowed []string) {
		for _, a := range allowed {
			if v == a {
				return
			}
		}
		bad("%s: %q is not one of %s", opt, v, strings.Join(allowed, ", "))
	}
	port := func(opt string, v int, zeroOK bool) {
		if (v == 0 && !zeroOK) || v < 0 || v > 65535 {
			bad("%s: %d is not a valid port", opt, v)
		}
	}
	rng := func(opt string, v, lo, hi int) {
		if v < lo || v > hi {
			bad("%s: %d is outside %d..%d", opt, v, lo, hi)
		}
	}
	dur := func(opt string, d Duration, lo, hi time.Duration) {
		if d.Duration < lo || d.Duration > hi {
			bad("%s: %s is outside %s..%s", opt, d, lo, hi)
		}
	}

	if c.Listen != "" && net.ParseIP(strings.Trim(c.Listen, "[]")) == nil && !hostnameRe.MatchString(c.Listen) {
		bad("listen: %q is neither an IP address nor a host name", c.Listen)
	}
	port("port", c.Port, false)
	port("http-redirect-port", c.HTTPRedirectPort, true)
	if (c.TLSCert == "") != (c.TLSKey == "") {
		bad("tls-cert and tls-key must be set together")
	}
	if c.TLSEnabled() {
		for _, f := range []struct{ opt, path string }{{"tls-cert", c.TLSCert}, {"tls-key", c.TLSKey}} {
			if st, err := os.Stat(f.path); err != nil {
				bad("%s: %v", f.opt, err)
			} else if st.IsDir() {
				bad("%s: %s is a directory", f.opt, f.path)
			}
		}
	} else if c.HTTPRedirectPort != 0 {
		bad("http-redirect-port needs TLS (tls-cert and tls-key)")
	}
	if c.HTTPRedirectPort != 0 && c.HTTPRedirectPort == c.Port {
		bad("http-redirect-port must differ from port")
	}
	if c.ACMEWebroot != "" {
		if st, err := os.Stat(c.ACMEWebroot); err != nil || !st.IsDir() {
			bad("acme-webroot: %q is not a directory", c.ACMEWebroot)
		}
		if c.TLSEnabled() && c.HTTPRedirectPort == 0 {
			bad("acme-webroot with TLS needs http-redirect-port (challenges are answered over plain HTTP)")
		}
	}
	if _, err := c.TrustedProxies.Prefixes(); err != nil {
		bad("trusted-proxies: %v", err)
	}
	dur("read-timeout", c.ReadTimeout, time.Second, time.Hour)
	dur("write-timeout", c.WriteTimeout, time.Second, time.Hour)
	dur("idle-timeout", c.IdleTimeout, time.Second, 24*time.Hour)
	rng("max-header-bytes", c.MaxHeaderBytes, 4<<10, 1<<20)
	if strings.TrimSpace(c.FrameAncestors) == "" {
		bad("frame-ancestors: must not be empty (use 'none' to forbid framing)")
	}
	for _, src := range strings.Fields(c.FrameAncestors) {
		if !cspSourceRe.MatchString(src) {
			bad("frame-ancestors: invalid source %q", src)
		}
	}

	if strings.TrimSpace(c.DataDir) == "" {
		bad("data-dir: must not be empty")
	}
	if c.WebDir != "" {
		if st, err := os.Stat(c.WebDir); err != nil || !st.IsDir() {
			bad("web-dir: %q is not a directory", c.WebDir)
		} else if _, err := os.Stat(c.WebDir + "/index.html"); err != nil {
			bad("web-dir: %q has no index.html", c.WebDir)
		}
	}
	oneOf("log-level", c.LogLevel, LogLevels)
	oneOf("log-format", c.LogFormat, LogFormats)

	rng("max-name-length", c.MaxNameLength, 1, 64)
	rng("score-rate-limit", c.ScoreRateLimit, 0, 10000)

	rng("max-online-players", c.MaxOnlinePlayers, 1, 100000)
	rng("max-tables", c.MaxTables, 1, 10000)
	rng("chat-per-minute", c.ChatPerMinute, 0, 600)
	rng("chat-max-length", c.ChatMaxLength, 1, 2000)
	rng("chat-history", c.ChatHistory, 0, 1000)
	rng("relay-per-second", c.RelayPerSecond, 1, 1000)
	dur("session-ttl", c.SessionTTL, time.Minute, 30*24*time.Hour)
	oneOf("default-language", c.DefaultLanguage, Languages)
	oneOf("default-difficulty", c.DefaultDifficulty, Difficulties)
	oneOf("default-game", c.DefaultGame, Games)
	oneOf("default-view", c.DefaultView, Views)
	if !nameRe.MatchString(c.DefaultTheme) {
		bad("default-theme: %q must match %s", c.DefaultTheme, nameRe)
	}
	for k, v := range map[string]string{"default-deck": c.DefaultDeck, "default-back": c.DefaultBack, "default-felt": c.DefaultFelt} {
		if !nameRe.MatchString(v) {
			bad("%s: %q must match %s", k, v, nameRe)
		}
	}
	rng("demo-idle-seconds", c.DemoIdleSeconds, 0, 3600)
	rng("music-volume", c.MusicVolume, 0, 100)
	rng("sfx-volume", c.SFXVolume, 0, 100)
	oneOf("arcade-mode", c.ArcadeMode, ArcadeModes)

	oneOf("seccomp-action", c.SeccompAction, SeccompModes)
	if c.Group != "" && c.User == "" {
		bad("group needs user")
	}
	for _, u := range []struct{ opt, v string }{{"user", c.User}, {"group", c.Group}} {
		if u.v != "" && !accountRe.MatchString(u.v) {
			bad("%s: %q is not a valid account name", u.opt, u.v)
		}
	}
	return errors.Join(errs...)
}

var (
	hostnameRe = regexp.MustCompile(`^([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$`)
	accountRe  = regexp.MustCompile(`^[a-z_][a-z0-9_-]{0,31}\$?$`)
)

// TLSEnabled reports whether HTTPS is configured.
func (c *Config) TLSEnabled() bool { return c.TLSCert != "" && c.TLSKey != "" }

// Addr returns the listen address of the main server.
func (c *Config) Addr() string {
	return net.JoinHostPort(strings.Trim(c.Listen, "[]"), fmt.Sprint(c.Port))
}

// RedirectAddr returns the listen address of the HTTP redirect server.
func (c *Config) RedirectAddr() string {
	return net.JoinHostPort(strings.Trim(c.Listen, "[]"), fmt.Sprint(c.HTTPRedirectPort))
}

// JSON returns the configuration as indented JSON (a valid config file).
func (c *Config) JSON() []byte {
	b, _ := json.MarshalIndent(c, "", "  ")
	return append(b, '\n')
}

// ---------------------------------------------------------------------------
// option types

// Duration is a time.Duration that reads and writes Go duration strings
// ("15s", "2m") in JSON; plain JSON numbers are seconds.
type Duration struct{ time.Duration }

func (d Duration) String() string { return d.Duration.String() }

// Set implements flag.Value.
func (d *Duration) Set(s string) error {
	v, err := time.ParseDuration(strings.TrimSpace(s))
	if err != nil {
		return err
	}
	d.Duration = v
	return nil
}

// MarshalJSON implements json.Marshaler.
func (d Duration) MarshalJSON() ([]byte, error) { return json.Marshal(d.String()) }

// UnmarshalJSON implements json.Unmarshaler.
func (d *Duration) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		return d.Set(s)
	}
	var n float64
	if err := json.Unmarshal(b, &n); err != nil {
		return fmt.Errorf("duration must be a string like \"15s\" or a number of seconds")
	}
	d.Duration = time.Duration(n * float64(time.Second))
	return nil
}

// CIDRList is a list of IP prefixes. On the command line and in the
// environment it is a comma separated string; in JSON an array of strings
// (a single comma separated string is accepted too). A bare IP address means
// a single host.
type CIDRList []string

func (l *CIDRList) String() string {
	if l == nil {
		return ""
	}
	return strings.Join(*l, ",")
}

// Set implements flag.Value; it replaces the whole list.
func (l *CIDRList) Set(s string) error {
	var out []string
	for _, p := range strings.Split(s, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	tmp := CIDRList(out)
	if _, err := tmp.Prefixes(); err != nil {
		return err
	}
	*l = tmp
	return nil
}

// UnmarshalJSON implements json.Unmarshaler.
func (l *CIDRList) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		return l.Set(s)
	}
	var a []string
	if err := json.Unmarshal(b, &a); err != nil {
		return fmt.Errorf("trusted-proxies must be an array of CIDR strings")
	}
	return l.Set(strings.Join(a, ","))
}

// MarshalJSON implements json.Marshaler (always an array).
func (l CIDRList) MarshalJSON() ([]byte, error) {
	if l == nil {
		return []byte("[]"), nil
	}
	return json.Marshal([]string(l))
}

// Prefixes parses the list.
func (l CIDRList) Prefixes() ([]netip.Prefix, error) {
	var out []netip.Prefix
	for _, s := range l {
		if a, err := netip.ParseAddr(s); err == nil {
			out = append(out, netip.PrefixFrom(a.Unmap(), a.Unmap().BitLen()))
			continue
		}
		p, err := netip.ParsePrefix(s)
		if err != nil {
			return nil, fmt.Errorf("%q is not an IP address or CIDR prefix", s)
		}
		if p.Addr().Is4In6() {
			if p.Bits() < 96 {
				return nil, fmt.Errorf("%q mixes IPv4-mapped addresses with a prefix shorter than /96", s)
			}
			p = netip.PrefixFrom(p.Addr().Unmap(), p.Bits()-96)
		}
		out = append(out, p.Masked())
	}
	return out, nil
}

func sortedKeys(m map[string]string) []string {
	k := make([]string, 0, len(m))
	for s := range m {
		k = append(k, s)
	}
	sort.Strings(k)
	return k
}
