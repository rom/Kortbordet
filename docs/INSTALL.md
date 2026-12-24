# Installing and running Kortbordet

Kortbordet is one static Linux binary, `kortbordet`. It contains the
whole browser client (HTML, CSS, JavaScript, three.js, translations and
images) and serves it together with a small JSON API for high scores and an online
lobby (tables and chat, relayed with Server-Sent Events). Players
only need a modern browser: phone, tablet, desktop or a 4K TV.

- [Building](#building)
- [Running](#running)
- [Configuration](#configuration): file, environment, flags, [all options](#all-options)
- [Changing the port](#changing-the-port)
- [Installing as a systemd service](#installing-as-a-systemd-service)
- [HTTPS](#https): [self-signed](#self-signed-certificate), [Let's Encrypt](#lets-encrypt)
- [Online play](#online-play)
- [Behind a reverse proxy](#behind-a-reverse-proxy)
- [SELinux and AppArmor](#selinux-and-apparmor)
- [Arcade launcher integration](#arcade-launcher-integration)
- [HTTP API](#http-api)
- [Troubleshooting](#troubleshooting)

See [SECURITY.md](SECURITY.md) for the threat model and the hardening layers.

## Building

Requirements: Go 1.24 or newer, `make`, `git`. For the certificate scripts:
`openssl`; for Let's Encrypt: `certbot` or `lego`.

```sh
git clone https://github.com/rom/Kortbordet
cd Kortbordet
make build          # -> bin/kortbordet (static, CGO_ENABLED=0, -trimpath, stripped)
make test           # go test -race ./... plus the sandbox tests without cgo
make lint           # go vet (linux/amd64, linux/arm64, darwin), gofmt, shellcheck
bin/kortbordet -version
```

The binary must be built with `CGO_ENABLED=0` (the Makefile does this): the
sandbox applies security attributes to every OS thread with
`syscall.AllThreadsSyscall`, which Go only supports in cgo-free programs. A
cgo build still runs, but refuses the sandbox with a clear message (disable
it with `-sandbox=false` for such builds).

Cross compiling works as usual, e.g. for a Raspberry Pi 4:
`GOARCH=arm64 make build`. The seccomp filter supports amd64 and arm64; on
other architectures it is skipped with a warning.

## Running

```sh
bin/kortbordet                         # http://127.0.0.1:8080, scores in ./data
bin/kortbordet -listen 0.0.0.0         # reachable from the local network
make run                             # development: client from ./web, debug log
```

Useful command flags (command line only):

| Flag | Effect |
|------|--------|
| `-version` | print the version and exit |
| `-print-config` | print the effective configuration as JSON and exit; the output is a valid config file |
| `-check-config` | validate the configuration (including that TLS files and directories exist) and exit with 0, or print every problem and exit with 2 |
| `-config FILE` | read a JSON configuration file (also `KORTBORDET_CONFIG`) |
| `-h` | list all options |

Signals: `SIGTERM`/`SIGINT` shut down gracefully (open requests get up to 10
seconds), `SIGHUP` reloads the TLS certificate and key without dropping
connections (a broken new certificate is logged and the old one kept).

## Configuration

Every option has one name used in all three places:

| Place | Form | Example |
|-------|------|---------|
| JSON file (`-config`) | key | `"data-dir": "/var/lib/kortbordet"` |
| Environment | `KORTBORDET_` + upper case, `-` → `_` | `KORTBORDET_DATA_DIR=/var/lib/kortbordet` |
| Command line | flag | `-data-dir /var/lib/kortbordet` |

Precedence, lowest first: **built-in defaults < config file < environment <
command line**. Configuration is validated strictly: unknown keys in the file,
unknown `KORTBORDET_*` variables, values of the wrong type and out-of-range
values are all errors, reported together, and the server does not start.

[configs/kortbordet.json](../configs/kortbordet.json) lists every key with its
default value; copy it and delete what you do not change. Booleans in the
environment are `true`/`false`/`1`/`0`; lists (`trusted-proxies`) are comma
separated on the command line and in the environment, and a JSON array (or a
comma separated string) in the file; durations are Go durations (`15s`,
`2m`) or, in the file, a number of seconds.

```sh
bin/kortbordet -config configs/kortbordet.json -print-config   # what will be used
KORTBORDET_PORT=9000 bin/kortbordet -config my.json -log-level debug
```

### All options

**Network**

| Option | Default | Description |
|--------|---------|-------------|
| `listen` | `127.0.0.1` | address to listen on: an IP, a host name, or empty for all interfaces |
| `port` | `8080` | TCP port (1–65535) |
| `tls-cert` | | PEM certificate chain; together with `tls-key` enables HTTPS (TLS 1.2+, HTTP/2) |
| `tls-key` | | PEM private key |
| `http-redirect-port` | `0` (off) | with TLS: an extra plain HTTP port that redirects to HTTPS (301) and answers ACME challenges; must differ from `port` |
| `acme-webroot` | | directory whose `.well-known/acme-challenge/` files are served on plain HTTP (the redirect port, or the main port when TLS is off) |
| `trusted-proxies` | none | CIDRs (or single IPs) of reverse proxies whose `X-Forwarded-For` is believed, e.g. `127.0.0.1/32,::1/128` |
| `trust-proxy-headers` | `false` | believe `X-Forwarded-For` from every peer (only when the port is reachable exclusively through a proxy that sets the header) |
| `read-timeout` | `15s` | maximum time to read a request (1s–1h) |
| `write-timeout` | `30s` | maximum time to write a response (1s–1h) |
| `idle-timeout` | `2m` | keep-alive idle timeout (1s–24h) |
| `max-header-bytes` | `32768` | maximum request header size (4 KiB–1 MiB) |
| `frame-ancestors` | `'self'` | CSP `frame-ancestors` sources: who may show the game in a frame, e.g. `'self' https://arcade.example.com`; `'none'` forbids framing |

**Files and logging**

| Option | Default | Description |
|--------|---------|-------------|
| `data-dir` | `data` | persistent data (the high score table `scores.json`); created with mode 0700 |
| `web-dir` | | serve the client from this directory instead of the embedded copy (development; files are re-read on every request) |
| `log-level` | `info` | `debug` (adds static file requests), `info`, `warn`, `error` |
| `log-format` | `text` | `text` or `json` (to stderr; under systemd it goes to the journal) |

**High scores**

| Option | Default | Description |
|--------|---------|-------------|
| `max-name-length` | `16` | maximum characters of a player name (1–64) |
| `score-rate-limit` | `20` | score submissions per client IP and minute (token bucket; 0 = unlimited) |

**Online play and chat** (see [Online play](#online-play))

| Option | Default | Description |
|--------|---------|-------------|
| `online` | `true` | enable the lobby, tables and chat (`false` = local play only; all `/api/session`, `/api/events`, `/api/lobby`, `/api/chat` and `/api/tables` routes answer 404) |
| `max-online-players` | `200` | signed-in players at the same time (1–10000) |
| `max-tables` | `50` | open tables at the same time (1–5000) |
| `chat-per-minute` | `20` | chat lines per player and minute (token bucket, 1–600) |
| `chat-max-length` | `240` | maximum characters of a chat line (10–1000) |
| `chat-history` | `60` | lines of lobby/table history kept in memory and sent to new arrivals (0–1000) |
| `relay-per-second` | `30` | game messages per player and second relayed between table members (1–1000) |
| `session-ttl` | `12h` | idle time after which a sign-in expires (1m–720h) |

**Client defaults** (sent to the browser by `GET /api/config`; players can
change them in the in-game settings, which are stored in the browser)

| Option | Default | Allowed values |
|--------|---------|----------------|
| `default-language` | `en` | for browsers that prefer neither: `en`, `sv` |
| `default-difficulty` | `normal` | `super_easy`, `easy`, `normal`, `hard`, `super_hard`, `insane` |
| `default-game` | `hearts` | `hearts`, `whist`, `spader`, `plump`, `skitgubbe`, `krig`, `vandatta`, `finnsisjon`, `svartepetter`, `sjuan`, `blackjack`, `rummy`, `ginrummy`, `femhundra`, `kasino` (preselected in Quick play) |
| `default-view` | `2d` | `2d`, `3d` |
| `default-theme` | `classic` | `classic`, `midnight`, `sunset`, `forest`, `royal`, `contrast` |
| `default-deck` | `classic` | `classic`, `fourcolor`, `large`, `nordic`, `modern` |
| `default-back` | `royal` | `royal`, `blue`, `nordic`, `ocean`, `forest`, `gold`, `kortbordet` |
| `default-felt` | `auto` | `auto` (the scene's own cloth), `green`, `blue`, `red`, `burgundy`, `teal`, `purple`, `black`, `sand` |
| `demo-idle-seconds` | `60` | idle seconds in the menu before the demo starts (0 = never, max 3600) |
| `music-volume` | `70` | 0–100 |
| `sfx-volume` | `80` | 0–100 |
| `arcade-mode` | `auto` | `auto` (detect the arcade launcher), `on`, `off` |

**Sandbox** (Linux; see [SECURITY.md](SECURITY.md))

| Option | Default | Description |
|--------|---------|-------------|
| `sandbox` | `true` | master switch; `false` disables everything below |
| `landlock` | `true` | file system and TCP restrictions with Landlock |
| `seccomp` | `true` | seccomp-bpf system call allowlist |
| `seccomp-action` | `errno` | for calls outside the allowlist: `errno` (fail with EPERM), `kill` (kill the process), `log` (allow, log to the audit log; for finding missing calls) |
| `drop-capabilities` | `true` | drop all capabilities after binding |
| `no-new-privs` | `true` | set `PR_SET_NO_NEW_PRIVS` (implied by Landlock and seccomp) |
| `sandbox-strict` | `false` | refuse to start when a mechanism is not available, instead of logging a warning |
| `user` | | when started as root: switch to this user after binding (e.g. `kortbordet`); the data directory is handed over to it |
| `group` | | group for `user` (default: its primary group) |

## Changing the port

Any of these works (highest precedence last):

```sh
# config file
echo '{"port": 9000}' > my.json && bin/kortbordet -config my.json
# environment
KORTBORDET_PORT=9000 bin/kortbordet
# flag
bin/kortbordet -port 9000
```

For the systemd service, edit `/etc/kortbordet/kortbordet.json` (or add
`Environment=KORTBORDET_PORT=9000` with `systemctl edit kortbordet`), then also:

1. allow the port in the unit: `systemctl edit kortbordet` and add
   `[Service]` / `SocketBindAllow=tcp:9000`;
2. with SELinux: `deploy/selinux/build.sh 9000` (labels it `kortbordet_port_t`);
3. `systemctl restart kortbordet`.

Ports below 1024 (80, 443) need `CAP_NET_BIND_SERVICE`: uncomment
`CapabilityBoundingSet=CAP_NET_BIND_SERVICE` and
`AmbientCapabilities=CAP_NET_BIND_SERVICE` in the unit and set
`PrivateUsers=no`. The server binds first and drops the capability
immediately afterwards. When started as root by hand, use `-user kortbordet`:
it binds as root, then switches user and drops all capabilities.

## Installing as a systemd service

```sh
make build
sudo scripts/install.sh            # options: -p PORT, -n (no start), -S/-A (skip SELinux/AppArmor)
```

`scripts/install.sh` creates the system user `kortbordet`, installs
`/usr/local/bin/kortbordet`, creates `/etc/kortbordet/kortbordet.json` from the
example (listening on 127.0.0.1, data in `/var/lib/kortbordet`) unless it
exists, `/etc/kortbordet/tls` (root:kortbordet 0750) and `/var/lib/kortbordet`
(kortbordet 0700), validates the configuration as the service user, installs
`deploy/systemd/*`, loads the SELinux module or the AppArmor profile when
those are active, and starts the service. `sudo scripts/install.sh
--uninstall` removes everything except configuration and data.

| Path | Purpose |
|------|---------|
| `/usr/local/bin/kortbordet` | the server (root:root 0755) |
| `/etc/kortbordet/kortbordet.json` | configuration (root:kortbordet 0640) |
| `/etc/kortbordet/tls/` | `fullchain.pem` (0644), `privkey.pem` (root:kortbordet 0640) |
| `/var/lib/kortbordet/scores.json` | high scores (kortbordet 0600) |

```sh
systemctl status kortbordet
journalctl -u kortbordet -f
systemctl reload kortbordet          # re-read the TLS certificate (SIGHUP)
systemd-analyze security kortbordet.service
```

The unit (`deploy/systemd/kortbordet.service`) uses a fixed `User=kortbordet`. To
use `DynamicUser=yes` instead, drop `User=`/`Group=`, keep
`StateDirectory=kortbordet` (systemd then uses `/var/lib/private/kortbordet`) and
pass the key with `LoadCredential=privkey.pem:/etc/kortbordet/tls/privkey.pem`
and `-tls-key ${CREDENTIALS_DIRECTORY}/privkey.pem`.

## HTTPS

Set `tls-cert` and `tls-key`. The server speaks TLS 1.2 and 1.3 with
forward-secret AEAD cipher suites only, offers HTTP/2 and sends HSTS
(`max-age=31536000`). Optionally `http-redirect-port` (typically 80) answers
plain HTTP with a redirect to HTTPS.

### Self-signed certificate

```sh
scripts/gen-selfsigned-cert.sh -o tls                     # localhost, 127.0.0.1, ::1
scripts/gen-selfsigned-cert.sh -o tls -n game.lan -i 192.168.1.20   # extra names
bin/kortbordet -tls-cert tls/fullchain.pem -tls-key tls/privkey.pem -port 8443
# or: make certs
```

The script creates a small private CA (`ca.pem`, reused on later runs) and a
server certificate signed by it (397 days, the maximum browsers accept).
Import `ca.pem` into the browser or operating system trust store to avoid
warnings; on phones and TVs this is usually under security settings. The key
is written with mode 0600; for the service use
`sudo scripts/gen-selfsigned-cert.sh -o /etc/kortbordet/tls -g kortbordet`
(root:kortbordet 0640) and set in `/etc/kortbordet/kortbordet.json`:

```json
"tls-cert": "/etc/kortbordet/tls/fullchain.pem",
"tls-key": "/etc/kortbordet/tls/privkey.pem"
```

Then `systemctl enable --now kortbordet-certs-reload.path`: it reloads the
server whenever the certificate files change.

### Let's Encrypt

The host must be reachable from the internet on port 80 under its DNS name.

**Webroot mode (no downtime)**: the running game answers the challenges.

```sh
sudo install -d -m 0755 /var/lib/kortbordet-acme
# /etc/kortbordet/kortbordet.json: "port": 443, "http-redirect-port": 80,
#   "acme-webroot": "/var/lib/kortbordet-acme", "listen": "",
#   and the tls-cert/tls-key paths above
# unit: enable CAP_NET_BIND_SERVICE (see "Changing the port") and uncomment
#   ReadOnlyPaths=-/var/lib/kortbordet-acme
sudo scripts/letsencrypt.sh -d game.example.com -m admin@example.com -w /var/lib/kortbordet-acme
```

For the very first certificate the game has no certificate yet: either start
with a self-signed one (above), or run it temporarily without TLS on port 80
with `-acme-webroot` (the main port then answers the challenges as well).

**Standalone mode**: omit `-w`; certbot/lego listen on port 80 themselves,
which must be free during issue and every renewal.

`scripts/letsencrypt.sh` uses certbot if installed, otherwise lego (`-c` to
choose; `-s` for the staging environment). It installs a deploy step
(`/usr/local/sbin/kortbordet-cert-deploy`) that copies the renewed certificate
atomically to `/etc/kortbordet/tls` (key root:kortbordet 0640), restores SELinux
labels and runs `systemctl reload kortbordet`. certbot calls it through its
renewal hook; for lego a `kortbordet-lego-renew.timer` is installed.

## Behind a reverse proxy

Run the game on loopback without TLS and let the proxy terminate TLS. The
example `deploy/nginx/kortbordet.conf` shows the essentials:

- keep the public `Host` header (the score API compares `Origin` with `Host`);
- set `X-Forwarded-For` to the client address and start the game with
  `-trusted-proxies 127.0.0.1/32,::1/128`, so rate limiting sees real clients;
- add HSTS in the proxy (the game only sees plain HTTP);
- to embed the game in a page on another origin, set `frame-ancestors`;
- **do not buffer `/api/events`**: the example has a `location = /api/events`
  block with `proxy_buffering off` and a one-hour `proxy_read_timeout`, without
  which lobby and table updates arrive late or not at all.

## Online play

The server holds the lobby, tables and chat in memory; nothing about online
games is written to disk. A player signs in with a name only (no password):
the server sets a random session cookie (`__Host-kb_session` over HTTPS,
`kb_session` over HTTP; HttpOnly, SameSite=Strict) and keeps only its
SHA-256. Names must be unique among the players online.

The browser that opens a table is its **host**: it runs the rules engine and
the computer players, and sends every guest only that guest's own view of the
game (its hand, never the others'). The server relays these messages between
table members and checks only their size, rate and addressing: a guest can
only send to the host. When the host leaves, the table closes. This keeps the
server small and game-agnostic, at the price that the host could cheat; play
online with people you trust, or use it on a home or club network.

Updates reach the browsers over one Server-Sent Events connection per tab
(`GET /api/events`, a ping every 20 s). Each player may hold up to 4 streams;
a client that cannot keep up is disconnected and reconnects by itself.
Disable everything with `online false`.

## SELinux and AppArmor

**SELinux** (Fedora, RHEL, …): `sudo deploy/selinux/build.sh [PORT]` builds
and loads the `kortbordet` module (needs `selinux-policy-devel`), labels the
port and the installed files. The server runs as `kortbordet_t`: it may bind
its port (and the http ports 80/443), read `/etc/kortbordet` and the ACME
webroot, manage `/var/lib/kortbordet`, and nothing else; no program execution,
no outgoing connections.

```sh
ps -eZ | grep kortbordet_t
ausearch -m AVC -ts recent | grep kortbordet
```

**AppArmor** (Debian, Ubuntu, SUSE):

```sh
sudo cp deploy/apparmor/usr.local.bin.kortbordet /etc/apparmor.d/
sudo apparmor_parser -r /etc/apparmor.d/usr.local.bin.kortbordet
sudo aa-status | grep kortbordet
```

`scripts/install.sh` does either automatically when the framework is active.

## Arcade launcher integration

Kortbordet plugs into the [Arcade launcher](https://github.com/rom/arcadelauncher):

1. Add the entry from [`deploy/arcade/arcade-entry.json`](../deploy/arcade/arcade-entry.json)
   to the `games` array of the launcher's `configs/arcade.json` (and put a
   cover image `kortbordet.jpg` into the launcher's covers).
2. Build and install it with the launcher's tooling (`make games`), which
   clones this repository, runs `make build` and copies `bin/kortbordet` to
   `<gamesDir>/kortbordet/kortbordet`.
3. Restart the launcher.

The launcher then starts the game on demand as

```
kortbordet -listen {address} -port {port} -data-dir {data} -trusted-proxies 127.0.0.1/32,::1/128
```

waits for `GET /healthz`, proxies it into an iframe (rewriting
`frame-ancestors` to the launcher's origin, which is why the game never sends
`X-Frame-Options`), reads the top 10 for its hall of fame from
`GET /api/scores?difficulty=all` (`entries[].name/score/date/difficulty`),
and treats a `POST /api/scores` as "round over". The game's own sandbox stacks
on top of the launcher's: Landlock domains and seccomp filters nest, so the
game ends up with the stricter of both. Gamepad buttons are mapped to keys by
the `keys` object (A = Space play / confirm, B = H hint, X = V 2D/3D view, Y = S sort hand,
Start = Enter, Select = Escape); `arcade-mode auto` lets the client detect the
launcher and offer "exit to launcher".

## HTTP API

| Method & path | Answer |
|---------------|--------|
| `GET /healthz` | `ok` (text/plain) |
| `GET /api/config` | client defaults: `{"defaultLanguage","defaultDifficulty","defaultGame","defaultView","defaultTheme","defaultDeck","defaultBack","defaultFelt","demoIdleSeconds","musicVolume","sfxVolume","arcadeMode","maxNameLength","online","chatMaxLength","version"}` |
| `GET /api/scores?difficulty=all\|<difficulty>` | `{"difficulty":"all","entries":[…]}`, best first, at most 10; no parameter = `all` |
| `POST /api/scores` | submit a finished run (see below) |
| `GET /api/session`, `POST /api/session` | who am I / sign in with a name for online play (sets the `kb_session` cookie) |
| `GET /api/events` | Server-Sent Events stream: `hello`, `lobby`, `chat`, `relay`, `seat`, `closed` |
| `GET /api/lobby` | open tables and players online |
| `POST /api/chat` | `{"room":"lobby"\|"table","text":…}` |
| `POST /api/tables` | open a table `{"game","seats","opts"}` |
| `POST /api/tables/{id}/join`, `/api/tables/leave`, `/api/tables/start`, `/api/tables/send` | join, leave, start, relay a game message |
| `GET /…` | the client files |

A score entry is `{"name","score","level","difficulty","variant","xp","durationSec","date"}`
(`date` is RFC 3339 UTC and set by the server). `POST /api/scores` takes
`Content-Type: application/json`, at most 4 KiB:

```json
{"name": "Ana", "score": 18250, "level": 3, "difficulty": "hard",
 "variant": "campaign", "xp": 1200, "durationSec": 900}
```

- `name` is cleaned: control/format characters and `< > & " ' \`` removed,
  whitespace collapsed, cut to `max-name-length`; empty becomes `Player`.
- `difficulty` one of the six ids; `variant` one of the 15 game ids
  (`hearts` … `kasino`) or `campaign`; `level` 1–40; `score` 0 … 120000·level + 50000; `durationSec`
  at least 20·level (and at most a week); `xp` ≥ 0.
- Browser requests must be same-origin (`Origin` host = `Host`;
  `Sec-Fetch-Site` same-origin or none). Requests without these headers
  (scripts, the launcher) are accepted.
- Rate limit: `score-rate-limit` per client IP and minute (429 with
  `Retry-After`).

Answer: `{"accepted":true,"rank":3,"overallRank":0,"difficulty":"hard","entry":{…},"entries":[…]}`
where `rank` is the 1-based place in that difficulty's top 10 (0 = not
listed), `overallRank` the place in the `all` list and `entries` the
difficulty's list. Rejections have `"accepted":false` and an `"error"`
message with status 400, 403, 413, 415, 429 or 500.

## Troubleshooting

| Symptom | Cause / fix |
|---------|-------------|
| `configuration error: … unknown field` | a typo in the JSON file; keys are the flag names (`data-dir`, not `dataDir`) |
| `unknown environment variable KORTBORDET_…` | remove or rename the variable |
| `data directory … is not writable` | wrong owner of `data-dir` (must be the service user) or a parent directory it cannot enter |
| `sandbox: this binary was built with cgo` | rebuild with `make build`, or run with `-sandbox=false` |
| `sandbox: mechanism not applied mechanism=landlock` | old kernel or Landlock not enabled (`lsm=` boot parameter); the rest still applies; `-sandbox-strict` turns this into an error |
| `listen …: permission denied` | port < 1024 without `CAP_NET_BIND_SERVICE` (see [Changing the port](#changing-the-port)), or SELinux port label missing |
| scores missing in the launcher's hall of fame | `curl http://127.0.0.1:<game port>/api/scores?difficulty=all` on the launcher host |
| a feature fails only with seccomp | run once with `-seccomp-action log` and check `journalctl -k` / `ausearch -m SECCOMP` for the missing call, then report it |
