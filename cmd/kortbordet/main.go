// Command kortbordet is the Kortbordet game server: a single static
// binary that serves the embedded browser client, the high score API and the
// client configuration, optionally over HTTPS, and confines itself with the
// Linux sandbox once its sockets are open.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/rom/Kortbordet/internal/config"
	"github.com/rom/Kortbordet/internal/sandbox"
	"github.com/rom/Kortbordet/internal/scores"
	"github.com/rom/Kortbordet/internal/server"
	"github.com/rom/Kortbordet/web"
)

// version is set at build time: -ldflags "-X main.version=..."
var version = "dev"

func main() {
	os.Exit(run(os.Args[1:]))
}

func run(args []string) int {
	cfg, cmd, err := config.Load(args, os.Environ(), os.Stderr)
	if errors.Is(err, flag.ErrHelp) {
		return 0
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, "kortbordet: configuration error:\n"+indent(err.Error()))
		return 2
	}
	switch {
	case cmd.Version:
		fmt.Println("kortbordet", version)
		return 0
	case cmd.PrintConfig:
		_, _ = os.Stdout.Write(cfg.JSON())
		return 0
	case cmd.CheckConfig:
		fmt.Println("configuration OK")
		return 0
	}

	log := newLogger(cfg)
	slog.SetDefault(log)
	if err := serve(cfg, log); err != nil {
		log.Error("fatal", "err", err)
		return 1
	}
	return 0
}

func serve(cfg *config.Config, log *slog.Logger) error {
	log.Info("starting Kortbordet", "version", version, "config", cfg.ConfigFile)

	// --- everything that needs files or privileges happens first --------
	if err := os.MkdirAll(cfg.DataDir, 0o700); err != nil {
		return fmt.Errorf("creating data directory: %w", err)
	}
	store, err := scores.Open(cfg.DataDir, cfg.MaxNameLength, log)
	if err != nil {
		return err
	}

	var webFS fs.FS
	cacheAssets := true
	if cfg.WebDir != "" {
		webFS = os.DirFS(cfg.WebDir)
		cacheAssets = false
		log.Info("serving the web client from disk", "dir", cfg.WebDir)
	} else {
		webFS = web.FS
	}
	srv, err := server.New(cfg, store, webFS, cacheAssets, version, log)
	if err != nil {
		return err
	}

	var certs *server.CertReloader
	var tlsCfg *tls.Config
	if cfg.TLSEnabled() {
		if certs, err = server.NewCertReloader(cfg.TLSCert, cfg.TLSKey); err != nil {
			return err
		}
		tlsCfg = certs.TLSConfig()
		log.Info("TLS enabled", "cert", cfg.TLSCert, "expires", certs.NotAfter().Format(time.RFC3339))
	}

	ln, err := net.Listen("tcp", cfg.Addr())
	if err != nil {
		return fmt.Errorf("listen %s: %w", cfg.Addr(), err)
	}
	ports := []int{cfg.Port}
	var redirectLn net.Listener
	if cfg.HTTPRedirectPort != 0 {
		if redirectLn, err = net.Listen("tcp", cfg.RedirectAddr()); err != nil {
			return fmt.Errorf("listen %s: %w", cfg.RedirectAddr(), err)
		}
		ports = append(ports, cfg.HTTPRedirectPort)
	}

	// --- confine the process ---------------------------------------------
	if err := applySandbox(cfg, ports, log); err != nil {
		return err
	}
	if err := checkWritable(cfg.DataDir); err != nil {
		return fmt.Errorf("data directory %s is not writable (high scores could not be saved): %w", cfg.DataDir, err)
	}

	// --- serve -----------------------------------------------------------
	errLog := slog.NewLogLogger(log.Handler(), slog.LevelDebug)
	app := &http.Server{
		Handler:           srv.Handler(),
		TLSConfig:         tlsCfg,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       cfg.ReadTimeout.Duration,
		WriteTimeout:      cfg.WriteTimeout.Duration,
		IdleTimeout:       cfg.IdleTimeout.Duration,
		MaxHeaderBytes:    cfg.MaxHeaderBytes,
		ErrorLog:          errLog,
	}
	servers := []*http.Server{app}
	errc := make(chan error, 2)
	scheme := "http"
	if tlsCfg != nil {
		scheme = "https"
		go func() { errc <- app.ServeTLS(ln, "", "") }()
	} else {
		go func() { errc <- app.Serve(ln) }()
	}
	log.Info("listening", "url", scheme+"://"+displayAddr(ln.Addr()))
	if redirectLn != nil {
		redirect := &http.Server{
			Handler:           server.RedirectHandler(cfg.ACMEWebroot, cfg.Port, log),
			ReadHeaderTimeout: 10 * time.Second,
			ReadTimeout:       10 * time.Second,
			WriteTimeout:      10 * time.Second,
			IdleTimeout:       30 * time.Second,
			MaxHeaderBytes:    cfg.MaxHeaderBytes,
			ErrorLog:          errLog,
		}
		servers = append(servers, redirect)
		go func() { errc <- redirect.Serve(redirectLn) }()
		log.Info("redirecting plain HTTP to HTTPS", "addr", displayAddr(redirectLn.Addr()), "acme_webroot", cfg.ACMEWebroot)
	}

	// release the names of players who left long ago
	go func() {
		t := time.NewTicker(time.Minute)
		defer t.Stop()
		for range t.C {
			srv.Hub().Sweep()
		}
	}()

	sigs := make(chan os.Signal, 4)
	signal.Notify(sigs, syscall.SIGINT, syscall.SIGTERM, syscall.SIGHUP)
	for {
		select {
		case err := <-errc:
			if !errors.Is(err, http.ErrServerClosed) {
				shutdown(servers, log)
				return err
			}
		case sig := <-sigs:
			if sig == syscall.SIGHUP {
				reload(certs, log)
				continue
			}
			log.Info("shutting down", "signal", sig.String())
			shutdown(servers, log)
			return nil
		}
	}
}

// applySandbox confines the process according to the configuration.
func applySandbox(cfg *config.Config, ports []int, log *slog.Logger) error {
	if !cfg.Sandbox {
		log.Warn("sandbox disabled by configuration")
		return nil
	}
	var ro []string
	if cfg.WebDir != "" {
		ro = append(ro, cfg.WebDir)
	}
	if cfg.ConfigFile != "" {
		ro = append(ro, cfg.ConfigFile)
	}
	if cfg.ACMEWebroot != "" {
		ro = append(ro, cfg.ACMEWebroot)
	}
	if cfg.TLSEnabled() {
		// whole directories: renewals replace the files (rename, symlink
		// switch), which must stay readable for the SIGHUP reload
		for _, f := range []string{cfg.TLSCert, cfg.TLSKey} {
			ro = append(ro, filepath.Dir(f))
			if real, err := filepath.EvalSymlinks(f); err == nil {
				ro = append(ro, filepath.Dir(real))
			}
		}
	}
	chown := []string{cfg.DataDir}
	if matches, err := filepath.Glob(filepath.Join(cfg.DataDir, "*")); err == nil {
		chown = append(chown, matches...)
	}
	rep, err := sandbox.Apply(sandbox.Options{
		User:          cfg.User,
		Group:         cfg.Group,
		Chown:         chown,
		NoNewPrivs:    cfg.NoNewPrivs,
		Landlock:      cfg.Landlock,
		Seccomp:       cfg.Seccomp,
		SeccompAction: sandbox.SeccompAction(cfg.SeccompAction),
		DropCaps:      cfg.DropCapabilities,
		ReadOnly:      ro,
		ReadWrite:     []string{cfg.DataDir},
		BindPorts:     ports,
		Strict:        cfg.SandboxStrict,
		Log:           log,
	})
	if err != nil {
		return fmt.Errorf("sandbox: %w", err)
	}
	log.Info("sandbox applied", rep.Attrs()...)
	return nil
}

// checkWritable creates and removes a file in dir, as the score store will.
func checkWritable(dir string) error {
	f, err := os.CreateTemp(dir, ".write-test-*")
	if err != nil {
		return err
	}
	name := f.Name()
	_ = f.Close()
	return os.Remove(name)
}

func reload(certs *server.CertReloader, log *slog.Logger) {
	if certs == nil {
		log.Info("SIGHUP received; TLS is off, nothing to reload")
		return
	}
	if err := certs.Reload(); err != nil {
		log.Error("TLS certificate reload failed; keeping the previous certificate", "err", err)
		return
	}
	log.Info("TLS certificate reloaded", "expires", certs.NotAfter().Format(time.RFC3339))
}

func shutdown(servers []*http.Server, log *slog.Logger) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	for _, s := range servers {
		if err := s.Shutdown(ctx); err != nil {
			log.Warn("graceful shutdown incomplete", "err", err)
		}
	}
	log.Info("stopped")
}

func newLogger(cfg *config.Config) *slog.Logger {
	var level slog.Level
	_ = level.UnmarshalText([]byte(cfg.LogLevel))
	opts := &slog.HandlerOptions{Level: level}
	if cfg.LogFormat == "json" {
		return slog.New(slog.NewJSONHandler(os.Stderr, opts))
	}
	return slog.New(slog.NewTextHandler(os.Stderr, opts))
}

func displayAddr(a net.Addr) string {
	s := a.String()
	if strings.HasPrefix(s, "0.0.0.0:") || strings.HasPrefix(s, "[::]:") {
		_, port, _ := net.SplitHostPort(s)
		return "localhost:" + port
	}
	return s
}

func indent(s string) string {
	return "  " + strings.ReplaceAll(s, "\n", "\n  ")
}
