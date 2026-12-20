# Playing Kortbordet

Open the game in a browser (for example `http://127.0.0.1:8080/`). The same
text, in English and Swedish, is in the game under **Help** (the **?** button
or F1), together with the full rules of every game and variant.

## The top bar

| Button | What it does |
|--------|--------------|
| 🇬🇧 / 🇸🇪 flags | switch the language at once (also in Settings) |
| ☰ | pause menu: resume, rules, settings, give up, back to the menu |
| ? | help: getting started, controls, campaign, online play, all games |
| ⚙ | settings |
| 🎲 | switch between the 2D and 3D table during a game |
| 🔊 | mute / unmute |
| ⛶ | full screen |
| ⏏ | only inside the arcade launcher: exit to the launcher |

Beside the table: **💡** asks for a hint (limited in the campaign), **Score
sheet** shows the scores so far, **Log** lists what happened.

## Ways to play

- **Quick play**: choose one of the 15 games, its variant, the number of
  players, your difficulty and a scene, and optionally change individual rules
  under *Custom rules*. Computer opponents are picked to suit the scene.
- **Campaign**: 40 levels through all nine scenes: the club, the garden, the
  café, the game room, the living room, the beach, the woods, the jungle and
  the lounge. Each level is a game against characters with their own style of
  play. Every tenth level is a boss; level 40 is the megaboss, the Card King.
  Winning gives XP, **stamina** (more hints per level) and **strength** (a
  score bonus); bosses give an extra retry. Lose all your retries and the run
  ends, and its score goes to the top 10.
- **Online**: sign in with a name, chat in the lobby, open a table for any game
  or join one. Empty seats are filled with computer players. See
  [Online](#online).
- **Demo**: choose *Demo* in the menu, or leave the menu alone for a minute,
  and the computer plays against itself. Any key or click ends it.
- **Top 10**: the best campaign runs and quick-play wins, per difficulty.

## Difficulty

| Level | Computer players | Help for you |
|-------|------------------|--------------|
| Super easy | make many mistakes | unlimited hints in the campaign |
| Easy | often careless | |
| Normal | play sensibly | |
| Hard | count cards | |
| Super hard | count cards, track who is void, plan ahead | |
| Insane | simulate many possible deals of the unseen cards before every move | |

The difficulty also multiplies your score (×0.5 for super easy up to ×3 for
insane).

## Controls

| Action | Mouse / touch | Keyboard (default) | Gamepad (arcade) |
|--------|---------------|--------------------|------------------|
| choose a card | tap or click it | ← → (↑ ↓ between hand and table) | d-pad |
| play / confirm | tap again or the button | Space or Enter | A |
| hint | 💡 | H | B |
| 2D / 3D | 🎲 | V | X |
| sort hand | | S | Y |
| chat | the chat box | T | |
| mute | 🔊 | M | |
| full screen | ⛶ | F | |
| help | ? | F1 | |
| menu / back | ☰ | Escape | Start / Select |

Every key can be changed in **Settings → Keys**. In 3D you can drag to turn
the camera, pinch or scroll to zoom and double-click to reset it.

## Settings

- **General**: language, difficulty, your name, speed of the computer players
  (slow, normal, fast, turbo), hints, dim unplayable cards (on by
  default), sort hand automatically, chat bubbles, film sequences.
- **Look**: view (2D/3D), colour theme (classic, midnight, sunset, forest,
  royal, high contrast), card deck (classic, four-colour, large index,
  Nordic, modern), card back, table cloth (or the scene's own), reduced
  motion.
- **Sound**: music and effects volume, mute.
- **Keys**: click an action, press the new key. *Reset* at the bottom of
  Settings restores all
  defaults.

Settings and campaign progress are stored in the browser (localStorage).

## The games

| Game | Players | Variants |
|------|---------|----------|
| Hjärter (Hearts) | 3–6 | classic, omnibus, Black Maria, Swedish |
| Whist | 2–4 | English, Swedish, German (two players) |
| Spader (Spades) | 4 | classic, blind nil, short |
| Plump | 3–7 | Swedish plump, no trumps, Oh Hell |
| Skitgubbe | 2–6 | classic (two phases), simple |
| Krig (War) | 2–4 | classic, peace |
| Vändåtta | 2–6 | Swedish, Crazy Eights, action |
| Finns i sjön (Go Fish) | 2–6 | quartets, pairs |
| Svarte Petter | 2–6 | Svarte Petter, Old Maid |
| Sjuan (Sevens) | 3–6 | classic, points |
| Blackjack | 1–6 | Vegas, European, Atlantic City, simple |
| Rummy | 2–6 | basic, knock |
| Gin rummy | 2 | standard, Oklahoma, straight |
| Fem hundra (500 rummy) | 2–6 | classic, partnership, short |
| Kasino | 2–4 | Swedish, classic |

## Chat

At a table the chat box sits beside the cards; computer players answer when
you greet, tease or praise them, and comment on the game themselves. Online,
the lobby and every table have their own chat. Lines are limited in length
and rate, and are shown as plain text.

## Online

1. Choose **Online**, enter a name and sign in.
2. Open a table (game, variant, seats) or join an open one.
3. The host starts when ready; empty seats are played by the computer.

The browser that opened the table runs the game. If the host leaves, the table
closes. Scores of online games do not go to the top 10.

## Links you can open directly

| URL | Starts |
|-----|--------|
| `/?demo` | the demo, cycling through all games |
| `/?demo=sjuan` | the demo of one game |
| `/?play=hearts&variant=blackmaria` | a quick game |
| `/?nointro` | the menu without the opening film |

## In the arcade launcher

Kortbordet starts directly in its menu. **Hold Escape** (or Select) to return
to the launcher, or use ⏏. Gamepads work through the launcher's key mapping.
