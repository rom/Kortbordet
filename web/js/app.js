// Screens and flow: title, quick play, campaign, online lobby, top 10,
// settings, help, pause, results and the demo.

import { h, $, $$, clear, toast } from './ui/dom.js';
import { t, tx, gameText, getLang, translateDom, setContext } from './i18n.js';
import { settings, saveSettings } from './settings.js';
import { startPlay, stopPlay, currentPlay } from './ui/play.js';
import { createStage } from './render/stage.js';
import { GAME_IDS, GAME_ICONS } from './games/index.js';
import * as campaign from './campaign.js';
import { DIFFICULTIES } from './core/cards.js';
import { renderSettings } from './ui/settings.js';
import { renderHelp } from './ui/help.js';
import { renderLobby } from './ui/lobby.js';
import { api } from './api.js';

const SCENE_IDS = ['club', 'garden', 'cafe', 'gameroom', 'livingroom', 'beach', 'woods', 'jungle', 'lounge'];
const FALLBACK_NAMES = ['Greta', 'Ove', 'Lisa', 'Ahmed', 'Kenji', 'Maja', 'Sven', 'Amira'];

export const app = {
  d: null,
  screen: null,
  overlayName: null,
  idleTimer: null,
  run: null,
  levelStart: 0,

  init(deps) {
    this.d = deps;
    deps.stage = createStage($('#bg'), $('#fg'), { scenes: deps.art.scenes });
    this.titleScene = SCENE_IDS[Math.floor(Math.random() * SCENE_IDS.length)];
    deps.stage.setScene(this.titleScene, {});
    deps.stage.setVisible({ scene: true, characters: false });
    deps.stage.start();
    this.run = campaign.loadRun();
    for (const el of $$('[data-close]')) el.addEventListener('click', () => this.closeOverlay());
    ['pointerdown', 'keydown', 'pointermove'].forEach((ev) => window.addEventListener(ev, () => this.resetIdle(), { passive: true }));
  },

  get roster() { return this.d.art.characters?.ROSTER || []; },

  onFirstGesture() {
    if (this.screen === 'title' && !this.musicStarted) { this.musicStarted = true; this.d.audio?.music({ kind: 'menu', seed: 7 }); }
  },

  refresh() {
    if (this.overlayName === 'pause') this.pause();
    else if (this.overlayName === 'rules') renderHelp(clear($('#overlay-body')), this, this.helpTopic);
    else if (this.overlayName) this.overlay(this.overlayName, true);
    if (!$('#result').hidden) this.fillResult();
    if (this.screen && this.screen !== 'play') this.show(this.screen, this.screenArg);
    const p = currentPlay();
    if (p) { setContext({ game: p.o.game }); p.buildHud(); p.render(p.lastSnap); if (!$('#round').hidden) p.fillRound(); }
  },

  resetIdle() {
    clearTimeout(this.idleTimer);
    const secs = this.d?.cfg?.demoIdleSeconds ?? 60;
    if (this.screen === 'title' && secs > 0) this.idleTimer = setTimeout(() => this.demo(), secs * 1000);
  },

  // ---- screens -------------------------------------------------------------
  show(name, arg) {
    if (name !== 'play') stopPlay();
    this.screen = name;
    this.screenArg = arg;
    $$('.screen').forEach((s) => { s.hidden = s.id !== 'screen-' + name; });
    document.body.dataset.screen = name;
    const fn = this['render_' + name];
    if (fn) fn.call(this, $('#screen-' + name), arg);
    translateDom($('#screen-' + name) || document);
    this.resetIdle();
    if (name !== 'play' && this.d.stage) {
      if (this.d.stage.sceneId !== this.titleScene) this.d.stage.setScene(this.titleScene, {});
      this.d.stage.setVisible({ scene: true, characters: false });
      this.d.stage.pan(0, 0);
    }
    if (['title', 'quick', 'campaign', 'online', 'top10'].includes(name) && this.musicStarted && this.lastMusic !== 'menu') {
      this.lastMusic = 'menu';
      this.d.audio?.music({ kind: 'menu', seed: 7 });
    }
  },

  overlay(name, refresh) {
    const box = $('#overlay');
    const body = clear($('#overlay-body'));
    this.overlayName = name;
    box.hidden = false;
    box.dataset.kind = name;
    if (name === 'settings') renderSettings(body, this);
    else if (name === 'help') renderHelp(body, this, refresh ? this.helpTopic : undefined);
    else if (name === 'top10') this.render_top10(body);
    translateDom(body);
    if (!refresh) body.querySelector('button, select, input')?.focus({ preventScroll: true });
  },

  closeOverlay() {
    $('#overlay').hidden = true;
    this.overlayName = null;
    if (this.screen === 'title') this.render_title($('#screen-title'));
  },

  render_title(el) {
    const run = this.run;
    const menu = clear($('#title-menu', el));
    const add = (key, fn, cls = '') => menu.append(h('button.btn.big' + cls, { on: { click: () => { this.d.audio?.sfx('click'); fn(); } } }, t(key)));
    add(run && !run.finished ? 'menu.continue' : 'menu.campaign', () => this.show('campaign'), '.primary');
    add('menu.quick', () => this.show('quick'));
    if (this.d.cfg.online !== false) add('menu.online', () => this.show('online'));
    add('menu.top10', () => this.show('top10'));
    add('menu.settings', () => this.overlay('settings'));
    add('menu.help', () => this.overlay('help'));
    add('menu.demo', () => this.demo());
    if (this.d.arcade) add('menu.exitArcade', () => $('#btn-exit-arcade').click(), '.ghost');
    $('#title-version', el).textContent = this.d.cfg.version ? 'v' + this.d.cfg.version : '';
    // portraits of a few characters on the title
    const strip = clear($('#title-chars', el));
    const ch = this.d.art.characters;
    if (ch?.portrait) {
      const ids = this.roster.filter((c) => !c.boss).slice(0, 40).sort(() => Math.random() - 0.5).slice(0, 7);
      if (this.roster.some((c) => c.boss === 4)) ids.splice(3, 0, this.roster.find((c) => c.boss === 4));
      for (const c of ids) {
        try {
          const cv = ch.portrait(c.id, 220, Math.random() < 0.5 ? 'happy' : 'smug');
          cv.className = 'title-portrait' + (c.boss ? ' boss' : '');
          cv.title = c.name;
          strip.append(cv);
        } catch { /* ignore */ }
      }
    }
    if (!this.introShown && settings.cinematics && this.d.art.cinema?.playCinematic && !new URLSearchParams(location.search).has('nointro')) {
      this.introShown = true;
      this.cinematic('intro', {});
    }
  },

  render_quick(el) {
    const games = this.d.games;
    const q = { game: settings.lastGame in games ? settings.lastGame : Object.keys(games)[0], ...settings.quick };
    const list = clear($('#quick-games', el));
    const panel = clear($('#quick-panel', el));
    const draw = () => {
      list.querySelectorAll('.game-tile').forEach((b) => b.classList.toggle('on', b.dataset.id === q.game));
      clear(panel);
      const g = games[q.game];
      if (!g) return;
      const gt = gameText(g);
      if (!g.variants.some((v) => v.id === q.variant)) q.variant = g.variants[0].id;
      const vdef = g.variants.find((v) => v.id === q.variant);
      const pr = { ...g.players, ...(vdef?.players || {}) };
      q.players = Math.max(pr.min, Math.min(pr.max, q.players || g.players.def));
      q.opts = q.opts && q.optsGame === q.game ? q.opts : {};
      q.optsGame = q.game;
      const vt = gt.variants?.[q.variant] || {};
      panel.append(
        h('h2', GAME_ICONS[q.game] + ' ' + (gt.name || q.game)),
        h('p.lead', gt.short || ''),
        field('quick.variant', select(g.variants.map((v) => [v.id, gt.variants?.[v.id]?.name || v.id]), q.variant, (v) => { q.variant = v; q.opts = {}; draw(); })),
        h('p.variant-desc', vt.desc || ''),
        pr.min !== pr.max ? field('quick.players', select(range(pr.min, pr.max).filter((n) => vdef?.players || !g.teams || n % 2 === 0).map((n) => [n, String(n)]), q.players, (v) => { q.players = Number(v); })) : null,
        field('quick.difficulty', select(DIFFICULTIES.map((d) => [d, t('diff.' + d)]), settings.difficulty, (v) => saveSettings({ difficulty: v }))),
        field('quick.scene', select([['random', t('quick.randomScene')], ...SCENE_IDS.map((s) => [s, sceneName(this.d.art.scenes, s)])], q.scene || 'random', (v) => { q.scene = v; })),
      );
      if (g.options?.length) {
        const box = h('details.rules-box', h('summary', t('quick.customRules')));
        const vopts = g.variants.find((v) => v.id === q.variant)?.opts || {};
        for (const op of g.options) {
          const ot = gt.options?.[op.id] || {};
          const cur = q.opts[op.id] ?? vopts[op.id] ?? op.def;
          let input;
          if (op.type === 'bool') input = h('input', { type: 'checkbox', checked: !!cur, on: { change: (e) => { q.opts[op.id] = e.target.checked; } } });
          else input = select((op.values || []).map((v) => [String(v), ot.values?.[v] ?? String(v)]), String(cur), (v) => { const n = Number(v); q.opts[op.id] = Number.isNaN(n) || v === '' ? v : n; });
          box.append(field(null, input, ot.name || op.id));
        }
        panel.append(box);
      }
      panel.append(h('div.row',
        h('button.btn.primary.big', { on: { click: () => { saveSettings({ lastGame: q.game, quick: { variant: q.variant, players: q.players, scene: q.scene } }); this.quickStart(q.game, q.variant, q.players, q.opts, q.scene); } } }, t('quick.start')),
        h('button.btn', { on: { click: () => this.overlay('help') || renderHelp(clear($('#overlay-body')), this, 'game:' + q.game) } }, t('quick.rules')),
        h('button.btn.ghost', { on: { click: () => this.show('title') } }, t('ui.back'))));
      translateDom(panel);
    };
    for (const id of GAME_IDS) {
      const g = games[id];
      if (!g) continue;
      const gt = gameText(g);
      list.append(h('button.game-tile', { dataset: { id }, on: { click: () => { q.game = id; q.variant = null; this.d.audio?.sfx('click'); draw(); } } },
        h('span.gi', GAME_ICONS[id] || '🂠'), h('b', gt.name || id), h('small', `${g.players.min === g.players.max ? g.players.min : g.players.min + '–' + g.players.max} ${t('quick.playersShort')}`)));
    }
    draw();
  },

  /** Start a quick game against computer players. */
  quickStart(gameId, variant, players, opts = {}, scene) {
    const g = this.d.games[gameId];
    if (!g) { toast(t('ui.noGame')); return; }
    const n = players || g.players.def;
    const sc = !scene || scene === 'random' ? SCENE_IDS[Math.floor(Math.random() * SCENE_IDS.length)] : scene;
    const opp = this.pickRandomOpponents(n - 1, sc);
    const skill = DIFFICULTIES.indexOf(settings.difficulty);
    const playersList = [{ type: 'human', name: settings.name || t('ui.you') }, ...opp.map((c, i) => ({ type: 'ai', name: c?.name || FALLBACK_NAMES[i], characterId: c?.id, skill }))];
    this.play({ game: g, variant: variant || g.variants[0].id, opts, players: playersList, viewer: 0, scene: sc, mode: 'quick', level: 1 });
  },

  pickRandomOpponents(count, scene) {
    const pool = this.roster.filter((c) => !c.boss).sort(() => Math.random() - 0.5).sort((a, b) => (a.scene === scene ? 0 : 1) - (b.scene === scene ? 0 : 1) + (Math.random() - 0.5) * 0.6);
    const out = pool.slice(0, count);
    while (out.length < count) out.push(null);
    return out;
  },

  async play(o) {
    this.show('play');
    this.d.stage.setVisible({ scene: true, characters: true });
    this.lastMusic = 'game';
    this.levelStart = performance.now();
    const ret = o.mode === 'campaign' ? 'campaign' : o.mode === 'host' || o.mode === 'guest' ? 'online' : 'quick';
    await startPlay({
      ...o,
      hints: o.hints ?? (settings.hints ? 99 : 0),
      onOver: (st, info) => this.gameOver(o, st, info),
      onExit: () => { if (o.mode === 'demo') { this.show('title'); } else this.show(ret); },
      onPause: () => this.pause(),
    }, this.d);
  },

  pause() {
    const p = currentPlay();
    if (!p) { this.overlay('settings'); return; }
    const box = $('#overlay');
    const body = clear($('#overlay-body'));
    this.overlayName = 'pause';
    box.hidden = false;
    box.dataset.kind = 'pause';
    const btn = (key, fn, cls = '') => h('button.btn.big' + cls, { on: { click: fn } }, t(key));
    body.append(h('h2', t('pause.title')),
      h('div.menu-col',
        btn('pause.resume', () => this.closeOverlay(), '.primary'),
        btn('pause.rules', () => { this.overlayName = 'rules'; renderHelp(clear(body), this, 'game:' + p.o.game.id); }),
        btn('menu.settings', () => this.overlay('settings')),
        btn(p.view3d ? 'ui.view2d' : 'ui.view3d', () => { this.closeOverlay(); p.toggleView(); }),
        btn('pause.quit', () => {
          this.closeOverlay();
          if (p.o.mode === 'campaign') { this.d.audio?.sfx('lose'); }
          if (p.o.mode === 'host' || p.o.mode === 'guest') this.d.net.leave();
          this.show(p.o.mode === 'campaign' ? 'campaign' : p.o.mode === 'host' || p.o.mode === 'guest' ? 'online' : 'title');
        }, '.ghost'),
        this.d.arcade ? btn('menu.exitArcade', () => $('#btn-exit-arcade').click(), '.ghost') : null));
  },

  // ---- campaign -------------------------------------------------------------
  render_campaign(el) {
    const body = clear($('#campaign-body', el));
    const run = this.run;
    if (!run) {
      let diff = settings.difficulty;
      body.append(h('h2', t('camp.newTitle')), h('p.lead', t('camp.newLead')),
        field('quick.difficulty', select(DIFFICULTIES.map((d) => [d, t('diff.' + d)]), diff, (v) => { diff = v; })),
        h('div.row', h('button.btn.primary.big', { on: { click: () => { this.run = campaign.newRun(diff); saveSettings({ difficulty: diff }); campaign.saveRun(this.run); this.show('campaign'); } } }, t('camp.begin')),
          h('button.btn.ghost', { on: { click: () => this.show('title') } }, t('ui.back'))));
      return;
    }
    const rk = campaign.rankOf(run.xp);
    body.append(h('div.camp-stats',
      stat('⭐', t('stat.xp'), run.xp, `${t('stat.rank')} ${rk.rank}`, rk.into / rk.need),
      stat('💪', t('stat.strength'), run.strength, `+${Math.round(campaign.strengthBonus(run) * 100)}% ${t('stat.score')}`),
      stat('🫀', t('stat.stamina'), run.stamina, `${campaign.hintsFor(run) >= 99 ? '∞' : campaign.hintsFor(run)} ${t('stat.hints')}`),
      stat('🏆', t('stat.score'), run.score.toLocaleString(getLang())),
      stat('🔁', t('stat.retries'), Math.max(0, run.retries)),
      stat('🎚', t('quick.difficulty'), t('diff.' + run.difficulty))));
    const map = h('div.camp-map');
    for (let ch = 0; ch < 4; ch++) {
      const row = h('div.camp-chapter', h('div.camp-chapter-title', t('camp.chapter' + (ch + 1))));
      const nodes = h('div.camp-nodes');
      for (let i = 1; i <= 10; i++) {
        const lv = ch * 10 + i;
        const info = campaign.levelInfo(lv, this.d.games, this.roster);
        const done = run.won.includes(lv);
        const open = lv <= run.maxLevel && !run.finished ? true : done;
        const gt = gameText(info.game);
        const node = h('button.camp-node' + (done ? '.done' : '') + (lv === run.level && !run.finished ? '.current' : '') + (info.boss ? '.boss' : '') + (info.boss === 4 ? '.mega' : '') + (!open ? '.locked' : ''),
          { disabled: !open, dataset: { scene: info.scene }, title: `${gt.name || info.gameId} — ${sceneName(this.d.art.scenes, info.scene)}`, on: { click: () => this.levelDetails(lv) } },
          h('span.lv', lv), h('span.gi', info.boss ? (info.boss === 4 ? '👑' : '💀') : GAME_ICONS[info.gameId] || '🂠'));
        nodes.append(node);
      }
      row.append(nodes);
      map.append(row);
    }
    body.append(map);
    body.append(h('div.row',
      run.finished ? h('b.finished', t('camp.finished')) : h('button.btn.primary.big', { on: { click: () => this.levelDetails(run.level) } }, t('camp.playLevel', { n: run.level })),
      h('button.btn', { on: { click: () => { if (confirm(t('camp.confirmNew'))) { this.endRun(false); } } } }, t('camp.newRun')),
      h('button.btn.ghost', { on: { click: () => this.show('title') } }, t('ui.back'))));
    this.levelDetails(run.finished ? 40 : run.level, true);
  },

  levelDetails(lv, passive) {
    const info = campaign.levelInfo(lv, this.d.games, this.roster);
    const gt = gameText(info.game);
    const box = clear($('#camp-level'));
    const run = this.run;
    const playable = run && !run.finished && lv <= run.maxLevel;
    const opps = info.opponents.map((id) => this.roster.find((c) => c.id === id)).filter(Boolean);
    const ch = this.d.art.characters;
    box.append(
      h('h3', `${t('camp.level')} ${lv}${info.boss ? ' · ' + t(info.boss === 4 ? 'camp.megaboss' : 'camp.boss') : ''}`),
      h('div.lvl-game', h('span.gi', GAME_ICONS[info.gameId]), h('b', gt.name || info.gameId), ' — ', gt.variants?.[info.variant]?.name || ''),
      h('div.lvl-scene', '📍 ' + sceneName(this.d.art.scenes, info.scene)),
      h('div.lvl-opps', opps.map((c) => {
        let img = null;
        try { img = ch?.portrait?.(c.id, 96, 'neutral'); } catch { /* ignore */ }
        return h('div.opp' + (c.boss ? '.boss' : ''), img, h('span', c.name), h('small', c.title?.[getLang()] || c.title?.en || ''));
      })),
      h('p.lvl-goal', t('camp.goal')),
      playable && !passive ? h('button.btn.primary.big', { on: { click: () => this.startLevel(lv) } }, t('camp.play')) : playable ? h('button.btn.primary', { on: { click: () => this.startLevel(lv) } }, t('camp.play')) : null);
  },

  async startLevel(lv) {
    const run = this.run;
    const info = campaign.levelInfo(lv, this.d.games, this.roster);
    if (!info.game) { toast(t('ui.noGame')); return; }
    const skill = campaign.aiSkill(lv, run.difficulty, info.boss);
    const players = [{ type: 'human', name: settings.name || t('ui.you') }, ...info.opponents.map((id, i) => {
      const c = this.roster.find((r) => r.id === id);
      return { type: 'ai', name: c?.name || FALLBACK_NAMES[i], characterId: id, skill: c?.boss ? Math.min(5, skill + 1) : skill, think: c?.boss ? 1.3 : 1 };
    })];
    const gt = gameText(info.game);
    if (settings.cinematics) {
      await this.cinematic('level', { level: lv, sceneId: info.scene, opponents: info.opponents.filter(Boolean), boss: info.boss, gameName: gt.name, objective: t('camp.goal') });
      if (info.boss) await this.cinematic('boss', { level: lv, sceneId: info.scene, boss: info.opponents.find((id) => this.roster.find((c) => c.id === id)?.boss === info.boss), bossNumber: info.boss });
    }
    this.play({ game: info.game, variant: info.variant, opts: campaign.shortOpts(info.game, info.variant), players, viewer: 0, scene: info.scene, boss: info.boss, mode: 'campaign', level: lv, hints: settings.hints ? campaign.hintsFor(run) : 0, title: `${t('camp.level')} ${lv}` });
  },

  cinematic(kind, data) {
    const cin = this.d.art.cinema;
    if (!cin?.playCinematic) return Promise.resolve();
    const cv = $('#cine');
    cv.hidden = false;
    document.body.classList.add('cine');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(cv.clientWidth * dpr);
    cv.height = Math.round(cv.clientHeight * dpr);
    let ctl;
    const done = new Promise((resolve) => {
      try {
        ctl = cin.playCinematic(cv, kind, data, { lang: getLang(), onDone: resolve });
        ctl?.done?.then?.(resolve);
      } catch (e) { console.error(e); resolve(); }
    });
    const skip = (e) => { if (e.type === 'keydown' && e.repeat) return; ctl?.skip?.(); };
    setTimeout(() => { cv.addEventListener('pointerdown', skip); window.addEventListener('keydown', skip); }, 400);
    if (kind === 'boss') this.d.audio?.sfx('boss');
    return done.then(() => {
      cv.removeEventListener('pointerdown', skip);
      window.removeEventListener('keydown', skip);
      cv.hidden = true;
      document.body.classList.remove('cine');
    });
  },

  async gameOver(o, status, info) {
    const box = clear($('#result'));
    let fill; // builds the texts in the current language
    this.fillResult = () => { clear(box).append(...fill()); translateDom(box); };
    const won = info.won;
    if (o.mode === 'demo') {
      setTimeout(() => { if (this.screen === 'play') this.demo(this.demoOnly); }, 3000);
      return;
    }
    this.lastMusic = null;
    if (won) this.d.audio?.music({ kind: 'victory', seed: o.level || 1 });
    const rows = () => h('ol.result-list', (status.ranking?.length ? status.ranking : info.names.map((_, i) => i)).map((s) =>
      h('li' + (status.winners?.includes(s) ? '.winner' : '') + (s === info.me ? '.me' : ''), h('span', info.names[s]), h('b', status.scores?.[s] ?? ''))));
    if (o.mode === 'campaign') {
      const run = this.run;
      if (won) {
        const gain = campaign.winLevel(run, o.level, info.seconds);
        campaign.saveRun(run);
        if (settings.cinematics) await this.cinematic(o.level === 40 ? 'finale' : 'victory', { level: o.level, sceneId: o.scene });
        if (settings.cinematics && o.level < 40) await this.cinematic('levelup', { level: o.level, xp: run.xp, stamina: run.stamina, strength: run.strength, gain });
        fill = () => [h('h2.win', t(o.level === 40 ? 'res.champion' : 'res.levelWon', { n: o.level })), rows(),
          h('div.gains', h('span', `⭐ +${gain.xp} XP`), h('span', `🫀 +${gain.stamina}`), h('span', `💪 +${gain.strength}`), h('span', `🏆 +${gain.score.toLocaleString(getLang())}`)),
          h('div.row', o.level < 40 ? h('button.btn.primary.big', { on: { click: () => { box.hidden = true; this.startLevel(run.level); } } }, t('res.next')) : null,
            h('button.btn', { on: { click: () => { box.hidden = true; this.show('campaign'); } } }, t('res.map')))];
        if (o.level === 40) await this.endRun(true);
      } else {
        const alive = campaign.loseLevel(run, info.seconds);
        campaign.saveRun(run);
        if (settings.cinematics) await this.cinematic('defeat', { level: o.level, sceneId: o.scene });
        const { retries } = run;
        fill = () => [h('h2.lose', t('res.levelLost', { n: o.level })), rows(),
          alive ? h('p', t('res.retriesLeft', { n: retries })) : h('p', t('res.runOver')),
          h('div.row', alive ? h('button.btn.primary.big', { on: { click: () => { box.hidden = true; this.startLevel(o.level); } } }, t('res.retry')) : null,
            h('button.btn', { on: { click: () => { box.hidden = true; this.show('campaign'); } } }, t('res.map')))];
        if (!alive) await this.endRun(false);
      }
    } else {
      fill = () => [h('h2' + (won ? '.win' : '.lose'), t(won ? 'res.youWin' : 'res.youLose')), rows(),
        h('div.row',
          o.mode === 'quick' ? h('button.btn.primary.big', { on: { click: () => { box.hidden = true; this.play({ ...o, seed: undefined }); } } }, t('res.again')) : null,
          h('button.btn', { on: { click: () => { box.hidden = true; this.show(o.mode === 'quick' ? 'quick' : 'online'); } } }, t('res.menu')))];
      if (o.mode === 'quick' && won) this.submitScore({ score: quickScore(o, status, info), level: 1, variant: o.game.id, seconds: info.seconds });
    }
    this.fillResult();
    box.hidden = false;
  },

  /** Finish a campaign run: submit the score and clear it. */
  async endRun(victory) {
    const run = this.run;
    if (run && run.score > 0) {
      await this.submitScore({ score: run.score, level: Math.min(40, run.finished ? 40 : run.maxLevel), variant: 'campaign', seconds: run.playSec, xp: run.xp, difficulty: run.difficulty });
    }
    this.run = null;
    campaign.saveRun(null);
    if (!victory) this.show('campaign');
  },

  async submitScore({ score, level, variant, seconds, xp = 0, difficulty = settings.difficulty }) {
    let name = settings.name;
    if (!name) {
      name = (prompt(t('res.enterName'), '') || '').trim().slice(0, this.d.cfg.maxNameLength || 16);
      if (name) saveSettings({ name });
    }
    if (!name) return;
    try {
      const r = await api.submit({ name, score, level, difficulty, variant, xp, durationSec: Math.max(Math.round(seconds), 20 * level) });
      if (r.rank) toast(t('res.ranked', { n: r.rank }), 4000);
    } catch (e) { console.warn('score not submitted', e.message); }
  },

  // ---- top 10 -----------------------------------------------------------
  async render_top10(el) {
    const body = el.id === 'overlay-body' ? el : clear($('#top10-body', el));
    let diff = this.top10Diff || 'all';
    const tabs = h('div.tabs', ['all', ...DIFFICULTIES].map((d) => h('button.tab' + (d === diff ? '.on' : ''), { on: { click: () => { this.top10Diff = d; this.render_top10(el); } } }, d === 'all' ? t('top.all') : t('diff.' + d))));
    const table = h('table.top10', h('thead', h('tr', ['#', t('top.name'), t('top.score'), t('top.level'), t('top.game'), t('top.difficulty'), t('top.date')].map((x) => h('th', x)))));
    const tb = h('tbody', h('tr', h('td', { colSpan: 7 }, t('ui.loading'))));
    table.append(tb);
    clear(body).append(h('h2', t('menu.top10')), tabs, table, el.id === 'overlay-body' ? null : h('button.btn.ghost', { on: { click: () => this.show('title') } }, t('ui.back')));
    try {
      const r = await api.scores(diff);
      clear(tb);
      if (!r.entries.length) tb.append(h('tr', h('td', { colSpan: 7 }, t('top.empty'))));
      r.entries.forEach((e, i) => {
        const g = this.d.games[e.variant];
        tb.append(h('tr' + (e.name === settings.name ? '.me' : ''), h('td', i + 1), h('td', e.name), h('td', e.score.toLocaleString(getLang())), h('td', e.level),
          h('td', e.variant === 'campaign' ? t('top.campaign') : gameText(g).name || e.variant), h('td', t('diff.' + e.difficulty)), h('td', new Date(e.date).toLocaleDateString(getLang()))));
      });
    } catch {
      clear(tb).append(h('tr', h('td', { colSpan: 7 }, t('top.offline'))));
    }
  },

  // ---- online ---------------------------------------------------------------
  render_online(el) { renderLobby(clear($('#online-body', el)), this); },

  // ---- demo -----------------------------------------------------------------
  demo(only) {
    const ids = Object.keys(this.d.games);
    if (!ids.length) return;
    const gid = only && this.d.games[only] ? only : ids[Math.floor(Math.random() * ids.length)];
    this.demoOnly = only;
    const g = this.d.games[gid];
    const v = g.variants[Math.floor(Math.random() * g.variants.length)];
    const n = Math.min(g.players.max, Math.max(g.players.min, g.players.def));
    const sc = SCENE_IDS[Math.floor(Math.random() * SCENE_IDS.length)];
    const opp = this.pickRandomOpponents(n, sc);
    const players = opp.map((c, i) => ({ type: 'ai', name: c?.name || FALLBACK_NAMES[i], characterId: i === 0 ? null : c?.id, skill: 3 + (i % 3) }));
    players[0].name = t('ui.demoPlayer');
    this.play({ game: g, variant: v.id, opts: campaign.shortOpts(g, v.id), players, viewer: -1, scene: sc, mode: 'demo', level: 1 + Math.floor(Math.random() * 40) });
    toast(t('ui.demoStarted'), 3000);
  },
};

// ---- small UI helpers --------------------------------------------------------
function field(key, input, label) {
  return h('label.field', h('span', label || t(key)), input);
}
function select(options, value, onChange) {
  const s = h('select', { on: { change: (e) => onChange(e.target.value) } }, options.map(([v, l]) => h('option', { value: String(v), selected: String(v) === String(value) }, l)));
  return s;
}
function range(a, b) { const out = []; for (let i = a; i <= b; i++) out.push(i); return out; }
function stat(icon, label, value, sub, frac) {
  return h('div.stat', h('span.icon', icon), h('div', h('small', label), h('b', value), sub ? h('em', sub) : null, frac != null ? h('div.bar', h('i', { style: { width: Math.round(frac * 100) + '%' } })) : null));
}
export function sceneName(scenes, id) {
  return scenes?.SCENE_NAMES?.[id]?.[getLang()] || t('scene.' + id);
}
function quickScore(o, status, info) {
  const mult = campaign.DIFF_MULT[settings.difficulty] || 1;
  return Math.round(500 * o.players.length * mult);
}
export { field, select };
