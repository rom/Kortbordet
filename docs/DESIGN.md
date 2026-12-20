# Design and architecture

This document explains how Kortbordet is built: the server, the browser
client, the rules engines, the renderers, the art and sound, and how they fit
together. [INTERFACES.md](INTERFACES.md) has the exact module contracts;
[INSTALL.md](INSTALL.md) the operating side; [SECURITY.md](SECURITY.md) the
hardening.

## Goals and principles

- **One binary, no dependencies at run time.** The Go server embeds the whole
  client with `go:embed`; it needs no database, no CDN and no network access.
- **Everything visual and audible is generated.** Cards, table cloths, the nine
  scenes, the characters, the film sequences, the music and the sound effects
  are drawn or synthesised in the browser at run time from code. There are no
  bitmap or audio assets to license, the download stays small (well under a
  megabyte of JavaScript besides three.js), and every image is sharp at any
  resolution from a phone to a 4K TV.
- **Rules are pure data transformations.** Each card game is a module of pure
  functions over JSON state with a seeded random generator. The same code runs
  single-player, in the demo, in the campaign, as the online host and in the
  Node tests.
- **The server is not trusted with game logic, and does not need to be.** For
  online play it only relays messages between the browsers at a table.
- **No build step.** The client is plain ES modules; `web/` is what the
  browser loads.

## Overview

```
 ┌──────────────────────────── browser ───────────────────────────────┐
 │  main.js ─ boot, top bar, flags, keys                               │
 │  app.js  ─ screens: title, quick play, campaign, online, top 10,    │
 │            help, settings, demo, film sequences                     │
 │     │                                                               │
 │  ui/play.js ─ one game on screen: HUD, chat, hints, pick mode       │
 │     │            │                 │                  │             │
 │  session.js   render/layout.js  render/table2d.js  render/stage.js  │
 │  (rules loop,  View → positions   DOM cards         scene+characters│
 │   AI, relay)                      render/table3d.js (three.js)      │
 │     │                                                               │
 │  games/*.js  (15 rules engines)   art/ scenes, characters, cinema   │
 │  core/cards.js                    render/cardart  audio/            │
 │     │                                                               │
 │  net.js (SSE + JSON) ─ api.js (scores, config) ─ arcade.js          │
 └─────┼───────────────────────────────────────────────────────────────┘
       │ HTTPS: static files, /api/config, /api/scores,
       │        /api/session, /api/events (SSE), /api/tables, /api/chat
 ┌─────┴──────────────── kortbordet (Go) ─────────────────────────────┐
 │ cmd/kortbordet       flags, config, signals, sandbox, listeners     │
 │ internal/config      defaults < JSON file < KORTBORDET_* < flags    │
 │ internal/server      routing, headers, static files, TLS, proxies   │
 │ internal/hub         lobby, tables, chat, relay (in memory)         │
 │ internal/scores      top 10 per difficulty, atomic JSON file        │
 │ internal/sandbox     Landlock, seccomp-bpf, capabilities, setuid    │
 └─────────────────────────────────────────────────────────────────────┘
```

## Server

`cmd/kortbordet` parses the configuration, opens the data directory and
listening sockets, drops privileges and applies the sandbox, then serves.
`SIGHUP` reloads the TLS certificate, `SIGINT`/`SIGTERM` shut down gracefully
(the arcade launcher relies on that). A minute ticker expires idle online
sessions.

- **`internal/config`**: one struct, one flag per field, the same names in the
  JSON file (`-config`) and as `KORTBORDET_<NAME>` variables. Unknown keys are
  errors. `-print-config` prints the effective configuration as JSON.
- **`internal/server`**: a `ServeMux` with security headers on every
  response, static files from the embedded `web/` (or `-web-dir`), the JSON
  API, `/healthz`, ACME challenges and an optional HTTP→HTTPS redirector.
  `GET /api/config` hands the client its defaults.
- **`internal/scores`**: the top 10 for each difficulty and an overall list,
  validated (plausibility limits per level), persisted atomically.
- **`internal/hub`**: online play. Players sign in with a name and get a
  session cookie. The hub keeps players, tables (game id, seats, options,
  host) and chat history, and fans events out to each player's SSE streams.
  It never interprets game messages: it checks only that they are JSON, small
  enough, within the rate and addressed correctly (guest → host, host → one
  seat or everyone). See [SECURITY.md](SECURITY.md).

## Client

### Boot and screens

`main.js` loads `/api/config`, the settings (localStorage), the two
dictionaries and the game modules, then optional modules (scenes,
characters, film sequences, audio, card art) with dynamic `import()` so a
failure in one never blocks the game. It wires the top bar: language flags,
mute, full screen, help, settings, menu, 2D/3D, hint, score sheet and, inside
the arcade launcher, exit. `app.js` owns the screens and the flow between them:
title (with its own living scene), quick play (game, variant, options,
players, scene, opponents), campaign map, online lobby, top 10, pause menu,
results and film sequences, and the idle demo.

### Rules engines (`web/js/games/`)

Every game is one module with the same contract (details in
[INTERFACES.md](INTERFACES.md)):

```
setup(opts, seed) → state         turn(state) → seat | -1
actions(state, seat) → [Action]   check(state, seat, action) → error | null
apply(state, action) → events     view(state, viewer) → View
ai(state, seat, skill) → Action   status(state) → {over, scores, winner…}
nextRound(state)                  text: { en, sv }   variants, options
```

State is plain JSON (cloneable, sendable), random numbers come from
`state.rng` (mulberry32), so a seed reproduces a game exactly. `view()` hides
what a seat may not see; it is the only thing renderers and online guests
ever receive. Shared helpers: `core/cards.js` (cards, decks, shuffling,
sorting), `games/lib/trick.js` (trick-taking: following suit, trumps,
winners, bidding helpers), `games/lib/rummy.js` (melds, runs, laying off,
deadwood) and `games/lib/shedlib.js` (shedding games). The AIs are heuristic
players with a `skill` from 0 (super easy) to 5 (insane); weaker levels make
deliberate mistakes through `blunder()` and stronger ones count cards, track
voids and plan ahead.

| Game | Family | Variants |
|------|--------|----------|
| Hjärter / Hearts | trick-taking | classic, omnibus (J♦ −10), Black Maria, Swedish |
| Whist | trick-taking | classic, Swedish, bid whist … |
| Spader / Spades | trick-taking, bidding | partnership, solo … |
| Plump (Oh Hell) | trick-taking, bidding | up and down … |
| Skitgubbe | trick-taking + shedding | classic … |
| Krig / War | luck | classic … |
| Vändåtta / Crazy Eights | shedding | classic, action … |
| Finns i sjön / Go Fish | collecting sets | … |
| Svarte Petter / Old Maid | pairs | … |
| Sjuan / Sevens | layout building | … |
| Blackjack | casino | … |
| Rummy, Gin Rummy, Fem hundra | melding | … |
| Kasino | fishing | … |

Every game lists its variants and options in the in-game help and in Quick
play; the Node tests (`node --test web/js/games/*.test.mjs`) play thousands
of complete random and AI games per variant and check invariants (no card
lost or duplicated, scores add up, games end).

### Session (`session.js`)

`Session` runs one game: it calls `setup`, asks whose turn it is, waits for
the human (through the UI) or schedules the AI with a think delay scaled by
the speed setting, applies actions, holds a finished trick on screen briefly,
and handles rounds and game over. As **online host** it also sends each
remote seat its own `view` and legal actions after every change, and applies
actions that guests send. `GuestSession` is the guest side: it only displays
the views it receives and sends its chosen action to the host.

### Rendering

`render/layout.js` turns a `View` into positions on a logical table of
1600×1000 units: hands fanned around an ellipse, the viewer's hand at the
bottom, piles, tricks, melds, groups, plus seat anchors and clickable zones.
Both renderers draw that same layout, so 2D and 3D always agree and can be
switched during a game (key V).

- **2D** (`render/table2d.js`): DOM elements per card with CSS transforms and
  transitions (deal, flip, play, collect), scaled to fit any screen.
  `render/stage.js` draws the scene and the seated characters on canvases
  behind the table, with adaptive quality.
- **3D** (`render/table3d.js`, three.js): a wooden oval table with felt,
  cards as thin meshes with face/back textures that move in arcs and flip,
  shadows, lights tinted by the scene, the scene as a living curved backdrop
  and the characters as billboards behind the rail. The camera adapts to the
  aspect ratio and can be orbited. Without WebGL the game falls back to 2D.
- **Card art** (`render/cardart.js` + `cardart/`): five decks (classic,
  four-colour, large index, Nordic folk art, modern), each with twelve
  individually illustrated court cards, ornate aces and Swedish or English
  indices; seven backs; eight cloths. Images are drawn once per size and
  cached.

### Scenes, characters and film sequences (`web/js/art/`)

- **Scenes**: club, garden, café, game room, living room, beach, woods,
  jungle and lounge. Each is a parallax painting with day-time lighting and
  ambient animation (smoke, fireflies, waves, leaves, candles, passers-by)
  and a palette that also tints the 3D room and the default table cloth.
- **Characters**: a roster of opponents with personalities, each drawn as a
  detailed vector figure (head with hair, eyes, eyebrows, mouth shapes,
  clothes, accessories) with skeletal poses and animations: idle breathing,
  blinking, thinking, playing a card, celebrating, sulking, talking (for chat
  and quotes) and moods that follow the game. Bosses have their own look and
  entrance.
- **Film sequences** (`art/cinema`): short animated scenes with camera
  moves, characters and subtitles for the intro, level start, boss
  appearances, level up, defeat, victory and the finale.

### Sound (`web/js/audio/`)

A small Web Audio engine with synthesised instruments (piano, bass, pads,
plucks, drums, brass) and an algorithmic composer: every level gets its own
piece from a seed, key, tempo and style that fit its scene (lounge jazz in the
club, bossa nova at the beach, marimba in the jungle…); bosses and the
megaboss get dramatic themes. Sound effects (shuffle, deal, flip, play,
collect, chips, win, lose, chat, UI) are synthesised too. Music and effects
have separate volumes and stop when the tab is hidden.

### Campaign (`campaign.js`)

Forty levels across the nine scenes, each a game, variant and set of
opponents with a target. Winning gives XP, stamina (more hints) and strength
(a score bonus); every tenth level is a boss, level 40 the megaboss. A run
has retries; losing too often ends it. Progress is kept in localStorage and
the final score goes to the top 10.

### Internationalisation

`web/i18n/en.json` and `sv.json` hold the UI texts; each game module carries
its own texts (`text.en` / `text.sv`) for rules, variants, options and event
messages. `i18n.t()` resolves keys and formats card, suit and player
parameters (Swedish uses the traditional Kn/D/K/E). The language is switched
instantly from the flags in the top bar or in Settings.

### Online play

```
 host browser                         server (hub)                guest browser
 Session (rules, AI) ──relay to seat──► queue per stream ──SSE──► GuestSession
         ◄────────── relay to host ───── checks: member, rate ◄── {t:'act', action}
```

The host's browser runs the game and sends every guest only its own view.
The lobby and table chats go through the hub, rate limited and cleaned. When
the host leaves, the hub closes the table for everyone.

### Arcade launcher

`arcade.js` detects the launcher (query parameter or frame), shows "exit to
launcher" in the top bar and pause menu, and posts `{source:'arcade-bridge',
type:'exit'}` to the parent. The launcher's bridge maps gamepads to the keys
listed in `deploy/arcade/arcade-entry.json` and reads the top 10 from
`/api/scores`.

### Responsive layout

The table is laid out in logical units and scaled to the window; the HUD,
menus and dialogs use `clamp()`-based sizes and media queries for phone
portrait, phone landscape, tablets and screens of 2560 px and more (a 4K TV
gets larger type and thicker focus rings for use from the sofa). Everything
can be played with mouse, touch, keyboard or gamepad.

## Testing

| What | How |
|------|-----|
| Go server, config, hub, scores, sandbox | `go test ./...` |
| Rules engines | `node --test web/js/games/*.test.mjs` |
| Music composer | `node --test web/js/audio/*.test.mjs` |
| Everything | `make test` |
| Visual checks | the pages in `web/dev/` (cards, 3D table, scenes, characters, film sequences, audio) served with `-web-dir web` |
