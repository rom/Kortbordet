# Kortbordet

**Kortbordet** ("the card table") is a collection of fifteen classic card
games in one browser game: Hjärter, Whist, Spader, Plump, Skitgubbe, Krig,
Vändåtta, Finns i sjön, Svarte Petter, Sjuan, Blackjack, Rummy, Gin rummy,
Fem hundra and Kasino. Play them against a cast of thirty animated characters
in nine places (a gentlemen's club, a garden, a café, a game room, a living
room, a beach, the woods, the jungle and a lounge) in 2D or 3D, alone, in a
40-level campaign with bosses, or online with friends, with chat.

It is one small Go binary that serves everything; the players only need a
browser, on a phone, a tablet, a desktop or a 4K TV. All graphics, film
sequences, music and sound are generated in the browser, so there are no
asset files. In English and Swedish, switched with the flags in the top right corner.

![A game of Hearts in 2D](docs/images/hearts-2d.jpg)

| | |
|---|---|
| ![Title screen](docs/images/title.jpg) | ![Swedish whist in 3D](docs/images/whist-3d.jpg) |
| ![Choosing a game, variant and rules](docs/images/quick-play.jpg) | ![The 40-level campaign](docs/images/campaign.jpg) |
| ![Vändåtta in Swedish](docs/images/vandatta-sv.jpg) | ![Kasino](docs/images/kasino.jpg) |
| ![Film sequence before level 10](docs/images/level-film.jpg) | ![The first boss, the Baron of Bluff](docs/images/boss-film.jpg) |
| ![The boss table: the club in boss mode](docs/images/boss-table.jpg) | ![Gin rummy](docs/images/ginrummy.jpg) |
| ![Built-in help with every rule and variant](docs/images/help.jpg) | ![Settings: decks, backs, themes, keys](docs/images/settings.jpg) |

<p align="center"><img src="docs/images/phone.jpg" alt="Blackjack on a phone" width="300"></p>


## Features

- **15 games, 40 variants**: from Hearts (classic, Omnibus, Black Maria,
  Swedish) and Plump to Kasino with Swedish scoring. Choose the variant and
  change individual rules before you start; the built-in help explains every
  game, variant and option.
- **Computer opponents at six levels**: super easy, easy, normal, hard, super
  hard and insane. The strongest count cards, track voids and simulate the
  unseen hands before they play.
- **Characters**: about thirty opponents with their own faces, clothes,
  personalities and lines, animated while they think, play, win, lose and
  chat; they answer when you talk to them.
- **Campaign**: 40 levels across the nine scenes. Winning gives XP, stamina
  (more hints) and strength (score bonus); a boss waits every tenth level and
  the Card King at level 40. Film sequences introduce bosses, level-ups and
  the finale.
- **2D and 3D**: a crisp DOM table and a three.js table with a wooden rail,
  lights and shadows, switchable at any time.
- **Card art**: five decks (classic, four-colour, large index, Nordic, modern)
  with illustrated court cards, seven backs, eight cloths and six colour
  themes; English or Swedish (Kn/D/K/E) indices.
- **Music and sound**: a generated piece for every level and scene, boss
  themes and synthesised sound effects.
- **Online**: a lobby with chat, tables for every game, empty seats filled by
  the computer.
- **Demo mode**, **top 10** per difficulty, **rebindable keys**, gamepad,
  touch and mouse, reduced motion, high-contrast theme.
- **Arcade launcher** integration: starts and exits cleanly from
  [arcadelauncher](https://github.com/rom/arcadelauncher).
- **Hardened server**: Landlock, seccomp-bpf, dropped capabilities,
  no_new_privs, a strict systemd unit, SELinux and AppArmor policies, a strict
  Content Security Policy; scripts for self-signed and Let's Encrypt
  certificates.

## Quick start

Needs Go 1.24 or newer.

```bash
make build
```

```bash
bin/kortbordet -port 8080
```

Then open <http://127.0.0.1:8080/>. Every option works on the command line,
in a JSON file (`-config`) or as a `KORTBORDET_*` variable; `-help` lists
them and `-print-config` prints the current configuration:

```bash
bin/kortbordet -listen 0.0.0.0 -port 9000 -default-language sv -default-difficulty hard
```

Install as a hardened systemd service with `sudo scripts/install.sh`, and
add HTTPS with `scripts/gen-selfsigned-cert.sh` or `scripts/letsencrypt.sh`.

## Documentation

- [docs/USAGE.md](docs/USAGE.md): how to play, controls, settings, the games
- [docs/INSTALL.md](docs/INSTALL.md): building, all options, systemd, HTTPS,
  reverse proxy, arcade launcher, HTTP API
- [docs/DESIGN.md](docs/DESIGN.md): architecture and design
- [docs/INTERFACES.md](docs/INTERFACES.md): module contracts (rules engines,
  views, renderers, art and audio)
- [docs/SECURITY.md](docs/SECURITY.md): threat model and hardening layers

## Development

```bash
make run
```

serves the client from `web/` so edits show without rebuilding. `make test`
runs the Go tests (with the race detector) and the Node tests of the rules
engines and the composer; `make screenshots` renews the pictures above.
`web/dev/` has preview pages for the card art, scenes, characters, film
sequences, the 3D table and the music.

## License

GPL-3.0, see [LICENSE](LICENSE). three.js (MIT) is included in
`web/vendor/`.
