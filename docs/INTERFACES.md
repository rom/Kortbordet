# Kortbordet – module interfaces

The browser client is plain ES modules (no build step) under `web/js`,
embedded into the Go binary. Modules talk to each other only through the
contracts below. Every module is written so that it can be loaded in a
browser *and* (for the pure logic parts) in Node 18+ for `node --test`.

```
web/js/core/cards.js         card strings, seeded RNG, helpers (shared)
web/js/games/<id>.js         one rules engine per game (pure, JSON state)
web/js/games/index.js        registry: GAMES list
web/js/render/cardart.js     card faces, backs, table cloths (canvas)
web/js/render/layout.js      view -> positioned card list (shared by 2D/3D)
web/js/render/table2d.js     DOM renderer of a layout
web/js/render/table3d.js     three.js renderer of a layout
web/js/art/scenes/…          animated backgrounds (9 scenes)
web/js/art/characters/…      opponents, bosses, animation rigs, quotes
web/js/art/cinema/…          film sequences (intro, level, boss, finale…)
web/js/audio/…               procedural music and sound effects
web/js/net.js                online tables and chat (server relay)
web/js/app.js, ui/…          screens, settings, campaign, help, demo
```

## 1. Cards (`core/cards.js`)

A card is `rank + suit`: ranks `2-9 T J Q K A`, suits `S H D C`
(`"TH"` = ten of hearts). `null` is a face-down card in a view. Engine state
is plain JSON; randomness is `state.rng` (an int) advanced by
`rand(state)`/`shuffle(arr, state)`.

## 2. Rules engines (`games/<id>.js`)

Default export:

```js
export default {
  id: 'hearts',
  family: 'trick',            // trick | shedding | rummy | banking | fishing | matching | war | capture
  players: { min: 3, max: 6, def: 4 },
  teams: false,               // true for fixed partnerships (seat 0+2 vs 1+3)
  variants: [{ id: 'classic', opts: { /* rule values */ } }, …],
  options: [                  // custom rule overrides shown in "Rules"
    { id: 'target', type: 'select', values: [50, 100], def: 100 },
    { id: 'jackOfDiamonds', type: 'bool', def: false },
  ],
  text: { en: {…}, sv: {…} },  // see 2.4
  setup({ players, variant, opts, seed, dealer }) → state,
  turn(state)              → seat | seat[] (simultaneous) | null (nothing to do / over),
  actions(state, seat)     → Action[]   (legal actions; [] if not this seat's turn),
  check?(state, seat, act) → boolean    (validate a picked selection, see Action.pick),
  apply(state, seat, act)  → { state, events }  (pure: never mutates the input; throws Error on illegal),
  view(state, seat)        → View       (what `seat` may see; seat -1 = spectator: no hands visible),
  ai(state, seat, skill)   → Action     (skill 0..5 = super_easy..insane; receives a private clone and may call rand() on it;
                                         must only use information `seat` could know, except that skill 5 may "count cards" perfectly),
  status(state)            → { over, roundOver, winners: seat[], scores: number[], ranking: seat[] },
  nextRound?(state)        → state      (called by the app after a roundOver pause when !over),
}
```

`state` must contain `players` (count), `rng`, and whatever the game needs.
The app keeps the state and is the only caller of `apply`. Every `apply`
must eventually make progress so that an all-AI game always ends (tests run
full AI games for every variant and player count).

### 2.1 Action

```js
{ type: 'play', card: 'QS' }                       // click a card in your hand
{ type: 'draw', zone: 'stock' }                    // click a zone (also shown as a button)
{ type: 'stand', key: 'act.stand' }                // a button
{ type: 'bid', value: 3, key: 'g.bid', params: { n: 3 } }
{ type: 'pass', pick: { min: 3, max: 3 }, key: 'g.passCards' }  // template: the user picks cards,
                                                   // the app sends { type:'pass', cards:[…] } (check() validates)
{ type: 'capture', card: '5H', cards: ['2C','3D'], key: 'g.captureSum', params: { cards: ['2C','3D'] } }
```

* `card` makes that card in the actor's hand clickable. Several actions with
  the same card open a small chooser listing their labels.
* `zone` makes a zone clickable (its id, see View).
* Actions without `card`/`zone` (or with `key`) are shown as buttons.
* `key` is an i18n key. Keys starting with `g.` are looked up in the
  game's own `text[lang]` (without `g.`), others in the main dictionaries
  (`act.draw`, `act.pass`, `act.stand`, `act.hit`, `act.double`,
  `act.split`, `act.knock`, `act.done`, `act.ok`, `act.take`, `act.discard`,
  `act.meld`, `act.layoff`, `act.sort`, `act.suit.S|H|D|C`).
* Params are interpolated into `{name}` placeholders. Special param names
  are formatted: `card` (one card), `cards` (list), `suit`, `seat` /
  `player` (seat → player name), `rank`.

### 2.2 Event (returned by `apply`)

Used for animations, sound, the table log and character reactions:

```js
{ type: 'deal',  seat, count }            { type: 'shuffle' }
{ type: 'play',  seat, card, to: 'trick' }{ type: 'draw', seat, from: 'stock'|'discard', card? }
{ type: 'discard', seat, card }           { type: 'take', seat, cards, from }      // trick won / pile taken
{ type: 'trick', winner, cards }          { type: 'meld', seat, cards }
{ type: 'flip', card, zone }              { type: 'suit', seat, suit }              // suit chosen
{ type: 'bid', seat, value }              { type: 'pass', seat }
{ type: 'score', seat, delta }            { type: 'round', scores }                 // round over
{ type: 'win', seats }                    { type: 'out', seat }                     // player finished / eliminated
{ type: 'mood', seat, mood: 'happy'|'sad'|'angry'|'smug'|'surprised'|'thinking' }
{ type: 'msg', key, params }              // a line for the table log (i18n)
```

### 2.3 View

```js
{
  seats: [ { score, label?: {key,params}, active, out?, team?, dealer?, badge?: {key,params} } ],  // one per player
  zones: [ Zone ],
  trump?: 'H' | null,
  info: [ { key, params } ],            // lines for the info panel (target score, trump, bids…)
  prompt?: { key, params },             // what the viewer should do now
  table?: { cols: [{key}], rows: [[…]] }  // optional score sheet
}

Zone =
  { id, kind: 'hand',   seat, cards: (card|null)[] }               // a player's hand (null = hidden)
| { id, kind: 'pile',   at?, count, top?: card|null, label? }       // stock / discard / shoe
| { id, kind: 'trick',  played: [ { seat, card } ] }                // cards in the middle
| { id, kind: 'groups', seat?, at?, groups: [ { cards: (card|null)[], label?: {key,params}, fan?: 'row'|'stack' } ] }
                                                                     // melds, books, won tricks, blackjack hands,
                                                                     // sjuan rows, kasino table, skitgubbe battle…
```

`seat` places a zone in front of that player; zones without `seat` go to the
middle at `at`: `center` (default), `left`, `right`, `top`, `bottom`.
Zone ids are stable strings (`hand0`, `stock`, `discard`, `trick`,
`melds1`, `table`, `dealer`).

### 2.4 Game text

```js
text: {
  en: {
    name: 'Hearts', short: 'Avoid hearts and the queen of spades',
    rules: [ '## Goal', 'paragraph…', '## Play', '…' ],     // help page (## headings, **bold**, - lists)
    variants: { classic: { name, desc }, … },
    options:  { target: { name, values: { 50: '50 points', … } }, … },
    // any other keys referenced as g.<key> from actions/events/views
  },
  sv: { … same keys … },
}
```

Swedish uses Swedish card terms (hjärter, ruter, klöver, spader, knekt, dam,
kung, ess, stick, trumf, giv, given, talong, skräphög).

## 3. Layout (`render/layout.js`)

`layout(view, opts) → Layout` turns a View into positioned cards in a
logical table space of 1600 × 1000 units, viewer at the bottom:

```js
{
  w: 1600, h: 1000,
  cards: [ { key, card, faceUp, x, y, rot, z, w, h, zone, index, seat?,
             playable, selected, dim, highlight } ],  // x,y = centre
  seats: [ { seat, x, y, angle, viewer, characterId, name, active, score, label } ],
  zones: [ { id, x, y, w, h, clickable, label } ],   // hit areas for zone actions
}
```

`key` is stable for the same physical card between layouts (renderers tween
from old to new positions by key). Both renderers implement:

```js
const r = createTable2D(el, deps) | createTable3D(el, deps);
r.update(layout)          // new target layout (animated)
r.onPick(fn)              // fn({ kind:'card'|'zone', key, zone, index })
r.setScene(sceneId, opts)
r.setCharacters(list)     // [{ seat, character }]
r.resize(); r.destroy()
```

## 4. Art

### Scenes (`art/scenes/index.js`)

```js
export const SCENES = ['club','garden','cafe','gameroom','livingroom','beach','woods','jungle','lounge'];
createScene(id, { boss: false, seed }) → {
  id, palette: { felt, rail, accent, light, text },  // colours for table and UI accents
  update(dt),
  draw(ctx, w, h, t, cam = { x: 0, y: 0, zoom: 1 }),  // full background, parallax by cam
  drawFront?(ctx, w, h, t, cam),                      // foreground layer (leaves, steam…)
}
sceneTexture(id, w, h, opts) → HTMLCanvasElement     // still for 3D backdrops / thumbnails
```

### Characters (`art/characters/index.js`)

```js
export const ROSTER = [ { id, name, name_sv?, title:{en,sv}, scene, boss?: 1..4 } … ];   // ~30 + 4 bosses
createCharacter(id) → {
  id, def,
  update(dt),
  draw(ctx, x, y, h, opts),   // x,y = centre of the seat line (table edge), h = head-to-table height in px
                              // opts: { pose:'seated'|'standing'|'walk', facing:-1|1, t, alpha, highlight }
  setMood(mood, seconds?),    // neutral happy sad angry smug surprised thinking
  gesture(name),              // play draw win lose wave shuffle think cheer slam
  say(text, seconds?),        // lip sync + speech bubble drawn by draw()
  lookAt(x, y),
}
quote(id, situation, lang, rng?) → string   // greet win_trick lose_trick good_hand bad_hand win_round lose_round
                                            // win lose taunt think boss_intro boss_defeat chat_reply
portrait(id, size, mood) → HTMLCanvasElement
```

### Cinematics (`art/cinema/index.js`)

```js
playCinematic(canvas, kind, data, { lang, onDone }) → { skip(), done: Promise }
// kind: 'intro' | 'level' (data: {level, sceneId, opponents, boss, gameName}) | 'boss' | 'victory' | 'defeat' | 'finale' | 'levelup'
```

## 5. Audio (`audio/index.js`)

```js
audio.unlock()                          // after a user gesture
audio.setVolume({ music, sfx })         // 0..1
audio.music({ kind: 'menu'|'level'|'boss'|'mega'|'victory'|'demo', scene, level, seed })
audio.stopMusic(fadeSeconds)
audio.sfx(name)    // deal flip play draw shuffle trick chip coin win lose levelup boss click hover error
                   // knock meld bust blackjack chat applause whoosh tick
```

## 6. Server API

| Method | Path | |
|---|---|---|
| GET | `/healthz` | `ok` |
| GET | `/api/config` | client defaults |
| GET/POST | `/api/scores` | top-10 lists (`?difficulty=all|normal…`) |
| GET | `/api/lobby` | open tables |
| POST | `/api/tables` | create a table (host) |
| POST | `/api/tables/{id}/join` | take a seat |
| POST | `/api/tables/{id}/send` | relay a message (host ↔ seat) |
| POST | `/api/chat` | chat line to the lobby or a table |
| GET | `/api/events` | server-sent events: chat, lobby, table messages |

See docs/DESIGN.md for the online model.
