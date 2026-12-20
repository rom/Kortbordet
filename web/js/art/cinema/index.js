// Kortbordet cinematics: short skippable film sequences drawn on a canvas.
//
//   playCinematic(canvas, kind, data, { lang, onDone }) -> { skip(), done: Promise<{skipped}> }
//
// kinds: intro | level | boss | victory | defeat | levelup | finale
// Click / tap the canvas or press Escape, Enter or Space to skip.

import { createCharacter, ROSTER, BY_ID, BOSSES, quote, nameOf, portrait } from '../characters/index.js';
import { clamp, lerp, easeOut, easeIn, easeInOut, smooth, rgba, shade, mix, prng, rrect } from '../characters/util.js';
import * as F from './fx.js';
import { tr } from './text.js';

// characters in films keep speech bubbles clear of the letterbox
function castChar(id) { const ch = createCharacter(id); ch.bubbleTop = 0.13; return ch; }

export const KINDS = ['intro', 'level', 'boss', 'victory', 'defeat', 'levelup', 'finale'];
const TAU = Math.PI * 2;

let scenesP = null;
function loadScenes() {
  if (!scenesP) scenesP = import('../scenes/index.js').catch(() => null);
  return scenesP;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
const win = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const pulse = (t, a, b, fi = 0.4, fo = 0.4) => Math.min(win(t, a, a + fi), 1 - win(t, b - fo, b));

export function playCinematic(canvas, kind, data = {}, { lang = 'en', onDone } = {}) {
  const ctx = canvas.getContext('2d');
  let resolveDone;
  const done = new Promise((r) => { resolveDone = r; });
  let raf = 0, finished = false, skipping = -1, t = 0, last = 0, film = null;
  const detach = () => {
    window.removeEventListener('keydown', onKey, true);
    canvas.removeEventListener('pointerdown', onPtr);
  };
  const finish = (skipped) => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    detach();
    try { onDone && onDone({ skipped }); } catch (e) { console.error(e); }
    resolveDone({ skipped });
  };
  const skip = () => { if (!finished && skipping < 0) skipping = 0; };
  function onKey(e) {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); e.stopPropagation(); skip(); }
  }
  function onPtr() { skip(); }
  window.addEventListener('keydown', onKey, true);
  canvas.addEventListener('pointerdown', onPtr);

  const env = { lang: lang === 'sv' ? 'sv' : 'en', data: data || {} };
  withTimeout(loadScenes(), 1500).then((mod) => {
    if (finished) return;
    try {
      film = (FILMS[kind] || FILMS.intro)(env, mod);
    } catch (e) {
      console.error(e);
      finish(false);
      return;
    }
    raf = requestAnimationFrame(frame);
  });

  function frame(now) {
    if (finished) return;
    const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
    last = now;
    t += dt;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    let w = canvas.clientWidth, h = canvas.clientHeight, scale = dpr;
    if (!w || !h) { w = canvas.width; h = canvas.height; scale = 1; }
    const pw = Math.round(w * scale), ph = Math.round(h * scale);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    try {
      film.draw(ctx, w, h, Math.min(t, film.dur), dt);
    } catch (e) {
      console.error(e);
      finish(false);
      return;
    }
    // skip hint
    const ha = win(t, 0.8, 1.4) * (1 - win(t, film.dur - 0.8, film.dur)) * (skipping < 0 ? 1 : 0);
    if (ha > 0) {
      const fs = clamp(Math.min(w, h) * 0.024, 11, 30);
      ctx.save();
      ctx.globalAlpha = ha * 0.75;
      ctx.font = `600 ${fs}px ${F.SANS}`;
      const txt = tr(env.lang, 'skip');
      const tw = ctx.measureText(txt).width;
      rrect(ctx, w - tw - fs * 2.4, h - fs * 2.6, tw + fs * 1.6, fs * 1.8, fs * 0.9);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(txt, w - tw - fs * 1.6, h - fs * 1.7);
      ctx.restore();
    }
    if (skipping >= 0) {
      skipping += dt;
      F.fade(ctx, w, h, skipping / 0.35);
      if (skipping >= 0.35) { finish(true); return; }
    }
    if (t >= film.dur) { F.fade(ctx, w, h, 1); finish(false); return; }
    raf = requestAnimationFrame(frame);
  }

  return { skip, done };
}

// ───────────────────────────────────────────── shared stage
function makeStage(mod, sceneId, boss) {
  let scene = null;
  try { if (mod && mod.createScene) scene = mod.createScene(sceneId, { boss: !!boss, seed: 5 }); } catch (e) { scene = null; }
  const pal = (scene && scene.palette) || { felt: '#1f6a3a', rail: '#5a2e14', accent: '#f0c060', light: '#ffe0a0', text: '#fff' };
  const names = mod && mod.SCENE_NAMES;
  return {
    pal,
    name: (lang) => (names && names[sceneId] && names[sceneId][lang]) || sceneId || '',
    bg(c, w, h, t, cam, dt) {
      if (scene) {
        try { scene.update(dt); scene.draw(c, w, h, t, cam); return; } catch (e) { console.error(e); scene = null; }
      }
      c.save(); camT(c, w, h, cam, 0.4);
      F.fallbackRoom(c, w, h, t, { accent: pal.accent, wall: boss ? '#2a1a2a' : '#3a2e3a' });
      c.restore();
    },
    front(c, w, h, t, cam) { if (scene && scene.drawFront) { try { scene.drawFront(c, w, h, t, cam); } catch (e) { /* optional */ } } },
  };
}
function camT(c, w, h, cam, depth = 1) {
  c.translate(w / 2 - (cam.x || 0) * w * 0.03 * depth, h / 2 - (cam.y || 0) * h * 0.03 * depth);
  const z = 1 + ((cam.zoom || 1) - 1) * (0.35 + 0.65 * depth);
  c.scale(z, z);
  c.translate(-w / 2, -h / 2);
}
function layout(w, h) {
  const rx = Math.min(w * 0.42, h * 0.66);
  const ry = rx * 0.3;
  const tx = w / 2, ty = h * 0.74;
  return { rx, ry, tx, ty, charH: Math.min(rx * 0.44, h * 0.27) };
}
const SEATS = { 1: [0], 2: [-0.42, 0.42], 3: [-0.62, 0, 0.62], 4: [-0.7, -0.24, 0.24, 0.7], 5: [-0.76, -0.38, 0, 0.38, 0.76] };
const idOf = (o) => (typeof o === 'string' ? o : o && o.id);

/** A cast member who walks in from a side, sits at a seat and greets. */
function walker(id, i, n, start, lang, opts = {}) {
  const ch = castChar(id);
  const side = i % 2 === 0 ? -1 : 1;
  return {
    ch, id, side, seat: (SEATS[Math.min(5, n)] || SEATS[5])[i] ?? 0, start, walkDur: opts.walkDur || 2.1, greeted: false, cards: 0,
    lang, say: opts.say,
    draw(c, w, h, t, L) {
      const u = (L.charH / 100) * ch.L.scale;
      const seatX = L.tx + this.seat * L.rx * 0.85;
      const seatY = L.ty - L.ry * 0.62;
      const floor = seatY + 88 * u;
      const tt = t - this.start;
      if (tt < 0) return;
      const sitAt = this.walkDur, sitDur = 0.45;
      if (tt < sitAt) {
        const k = easeOut(tt / sitAt * 0.9 + 0.1 * (tt / sitAt));
        const fromX = side < 0 ? -L.charH * 0.6 : w + L.charH * 0.6;
        const x = lerp(fromX, seatX, k);
        ch.draw(c, x, floor - 10 * u, L.charH, { pose: 'walk', facing: side < 0 ? 1 : -1, t: tt * 0.9 });
      } else if (tt < sitAt + sitDur) {
        const k = easeInOut((tt - sitAt) / sitDur);
        ch.draw(c, seatX, floor - 10 * u * (1 - k), L.charH, { pose: 'standing' });
      } else {
        if (!this.greeted) {
          this.greeted = true;
          ch.gesture('wave');
          if (this.say) ch.say(quote(id, this.say, lang), 3.2);
        }
        ch.draw(c, seatX, seatY, L.charH, { pose: 'seated', cards: this.cards });
      }
    },
  };
}

function dealer(w, h) {
  // cards flying from the table centre to seats; returns arrivals via callback
  return {
    flights: [],
    add(t0, fromX, fromY, toX, toY, target, dur = 0.45) { this.flights.push({ t0, fromX, fromY, toX, toY, target, dur, done: false }); },
    draw(c, t, size, back) {
      for (const f of this.flights) {
        const k = (t - f.t0) / f.dur;
        if (k < 0) continue;
        if (k >= 1) { if (!f.done) { f.done = true; if (f.target) f.target.cards = Math.min(5, f.target.cards + 1); } continue; }
        const e = easeOut(k);
        const x = lerp(f.fromX, f.toX, e), y = lerp(f.fromY, f.toY, e) - Math.sin(k * Math.PI) * size * 0.8;
        F.drawCard(c, null, x, y, size * (1 - 0.2 * k), k * 6, Math.PI, back);
      }
    },
  };
}

function bossFor(data) {
  const pickId = (v) => (typeof v === 'string' && BY_ID[v] && BY_ID[v].boss ? v : null);
  let id = pickId(data.bossId) || pickId(data.id) || pickId(data.boss) || pickId(data.character);
  if (!id && Array.isArray(data.opponents)) id = data.opponents.map(idOf).find((o) => BY_ID[o] && BY_ID[o].boss);
  if (!id) {
    const n = typeof data.boss === 'number' && data.boss >= 1 && data.boss <= 4 ? data.boss : clamp(Math.ceil((data.level || 10) / 10), 1, 4);
    id = BOSSES[n - 1].id;
  }
  return BY_ID[id];
}

// ───────────────────────────────────────────── films
const FILMS = {
  // ─────────── intro: cards burst, title, friends gather at the table
  intro(env, mod) {
    const { lang } = env;
    const stage = makeStage(mod, 'club', false);
    const r = prng(42);
    const deck = [];
    const ranks = 'A K Q J T 9 8 7 6 5 4 3 2'.split(' ');
    const suits = 'SHDC';
    for (let i = 0; i < 44; i++) deck.push({ card: ranks[i % 13] + suits[Math.floor(r() * 4)], a: r() * TAU, d: 0.15 + i * 0.045, sp: 0.6 + r() * 0.8, spin: (r() - 0.5) * 6, flip: 2 + r() * 5, lift: (r() - 0.5) * 0.6 });
    const cast = ['greta', 'ove', 'lisa', 'kenji'];
    const walkers = cast.map((id, i) => walker(id, i, 4, 7.6 + i * 0.35, lang, { say: i === 0 ? 'greet' : null }));
    const parts = new F.Particles(3);
    const deal = dealer();
    let dealt = false;
    const back = F.cardBack('#8a1a2a', '#f0c050');
    return {
      dur: 14,
      draw(c, w, h, t, dt) {
        const L = layout(w, h);
        const S = Math.min(w, h);
        parts.update(dt);
        walkers.forEach((wk) => wk.ch.update(dt));
        // ── phase C background (scene) underneath
        const zoom = lerp(1.35, 1, easeInOut(win(t, 7, 11.5)));
        const cam = { x: lerp(0.5, 0, easeInOut(win(t, 7, 11.5))), y: 0, zoom };
        if (t > 6.5) {
          stage.bg(c, w, h, t, cam, dt);
          c.save(); camT(c, w, h, cam);
          walkers.forEach((wk) => wk.draw(c, w, h, t, L));
          F.drawTable(c, L.tx, L.ty, L.rx, L.ry, stage.pal.felt, stage.pal.rail, t);
          if (!dealt && t > 10.4) {
            dealt = true;
            walkers.forEach((wk, i) => { for (let k = 0; k < 5; k++) deal.add(10.4 + k * 0.32 + i * 0.07, L.tx, L.ty, L.tx + wk.seat * L.rx * 0.85, L.ty - L.ry * 0.7, wk); });
            for (let k = 0; k < 5; k++) deal.add(10.6 + k * 0.32, L.tx, L.ty, L.tx + (k - 2) * L.rx * 0.12, L.ty + L.ry * 0.55, null);
          }
          deal.draw(c, t, L.rx * 0.09, back);
          // landed cards in front of the viewer
          for (let k = 0; k < 5; k++) if (t > 10.6 + k * 0.32 + 0.45) F.drawCard(c, ['AH', 'KS', 'QD', 'JC', 'TH'][k], L.tx + (k - 2) * L.rx * 0.12, L.ty + L.ry * 0.55, L.rx * 0.1, (k - 2) * 0.08, 0);
          c.restore();
          stage.front(c, w, h, t, cam);
          F.vignette(c, w, h, 0.45);
          F.fade(c, w, h, 1 - win(t, 6.5, 8.2));
        }
        // ── phase A/B: dark stage with bursting cards and the title
        if (t < 8.2) {
          const a = 1 - win(t, 6.6, 8.2);
          c.save();
          c.globalAlpha = a;
          const g = c.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.hypot(w, h) * 0.6);
          g.addColorStop(0, '#1e3a2c'); g.addColorStop(0.5, '#0c1a14'); g.addColorStop(1, '#020504');
          c.fillStyle = g; c.fillRect(0, 0, w, h);
          F.rays(c, w / 2, h * 0.45, Math.hypot(w, h) * 0.7, 14, t * 0.08, '#f0c060', 0.06 * win(t, 0.5, 2));
          F.spotlight(c, w / 2, h * 0.45, S * 0.5, '#ffd890', 0.25 * win(t, 0, 1));
          c.globalAlpha = 1;
          c.restore();
          // flying cards
          for (const d of deck) {
            const k = (t - d.d) / (2.6 / d.sp);
            if (k <= 0) {
              if (t < 1.4) F.drawCard(c, null, w / 2, h * 0.45 - deck.indexOf(d) * 0.3, S * 0.09, 0, Math.PI, back);
              continue;
            }
            if (k >= 1) continue;
            const e = Math.pow(k, 0.85);
            const R = Math.hypot(w, h) * 0.62;
            const x = w / 2 + Math.cos(d.a) * R * e;
            const y = h * 0.45 + Math.sin(d.a) * R * e * 0.7 - Math.sin(k * Math.PI) * S * (0.2 + d.lift);
            const size = S * 0.09 * (1 + k * 2.4);
            c.globalAlpha = a * (1 - win(k, 0.75, 1));
            F.drawCard(c, d.card, x, y, size, d.spin * k, d.flip * k * Math.PI, back);
            c.globalAlpha = 1;
          }
          // title
          const tk = win(t, 2.7, 4.4);
          if (tk > 0) {
            const ty = lerp(h * 0.46, h * 0.16, easeInOut(win(t, 6.8, 8.2)));
            const size = F.fitSize(c, 'Kortbordet', S * 0.17, w * 0.85) * lerp(1, 0.55, easeInOut(win(t, 6.8, 8.2)));
            c.save(); c.globalAlpha = 1;
            F.spotlight(c, w / 2, ty - size * 0.3, size * 3, '#ffcc66', 0.18 * tk);
            F.title(c, tr(lang, 'title'), w / 2, ty, size, tk, { shine: win(t, 4.6, 6.2), glow: 'rgba(255,200,80,0.6)', spacing: 0.02 });
            const sa = win(t, 4.3, 5.2) * (1 - win(t, 6.6, 7.4));
            F.line(c, tr(lang, 'tagline'), w / 2, ty + size * 0.55, size * 0.2, sa, { font: F.SERIF, italic: true, color: '#f6e6c0', weight: 400 });
            // spinning suits
            const sy = ty + size * 0.95;
            ['♠', '♥', '♦', '♣'].forEach((s, i) => {
              const ka = win(t, 4.6 + i * 0.15, 5.3 + i * 0.15) * (1 - win(t, 6.6, 7.2));
              if (ka <= 0) return;
              c.save(); c.globalAlpha = ka;
              c.translate(w / 2 + (i - 1.5) * size * 0.5, sy);
              c.scale(Math.cos(t * 2 + i), 1);
              c.font = `${size * 0.3}px ${F.SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
              c.fillStyle = i === 1 || i === 2 ? '#ff4a5a' : '#f4f0e8';
              c.shadowColor = 'rgba(255,220,140,0.8)'; c.shadowBlur = size * 0.15;
              c.fillText(s, 0, 0);
              c.restore();
            });
            c.restore();
            if (t > 4.5 && t < 4.6) parts.sparkle(w / 2, ty - size * 0.3, size * 4, size, 40);
          }
        }
        // title remains on top of the scene, smaller
        if (t >= 8.2) {
          const size = F.fitSize(c, 'Kortbordet', S * 0.17, w * 0.85) * 0.55;
          const a = 1 - win(t, 12.6, 13.4);
          c.save(); c.globalAlpha = a;
          F.title(c, tr(lang, 'title'), w / 2, h * 0.16, size, 1, { shine: win(t, 11, 12.5), glow: 'rgba(255,200,80,0.6)', spacing: 0.02 });
          F.line(c, tr(lang, 'presents'), w / 2, h * 0.16 + size * 0.55, size * 0.22, win(t, 9, 10), { font: F.SERIF, italic: true, color: '#f6e6c0', weight: 400 });
          c.restore();
        }
        parts.draw(c);
        F.letterbox(c, w, h, win(t, 0, 0.8));
        F.fade(c, w, h, 1 - win(t, 0, 0.6));
        F.fade(c, w, h, win(t, 13.2, 14));
      },
    };
  },

  // ─────────── level: the opponents arrive, title card
  level(env, mod) {
    const { lang, data } = env;
    const sceneId = data.sceneId || 'club';
    const isBoss = !!data.boss;
    const stage = makeStage(mod, sceneId, isBoss);
    let ids = (data.opponents || []).map(idOf).filter((id) => BY_ID[id]).slice(0, 5);
    if (!ids.length) ids = ROSTER.filter((c) => c.scene === sceneId && !c.boss).slice(0, 3).map((c) => c.id);
    // no speech here: a bubble would cover the title card; they greet at the table
    const walkers = ids.map((id, i) => walker(id, i, ids.length, 0.5 + i * 0.45, lang, { say: null }));
    const deal = dealer();
    let dealt = false;
    const back = F.cardBack(walkers[0] ? walkers[0].ch.L.cardBack : '#8a1a2a', '#f0c050');
    const level = data.level ?? 1;
    const parts = new F.Particles(11);
    return {
      dur: 9.5,
      draw(c, w, h, t, dt) {
        const L = layout(w, h);
        const S = Math.min(w, h);
        walkers.forEach((wk) => wk.ch.update(dt));
        parts.update(dt);
        const k = easeInOut(win(t, 0, 5.5));
        const cam = { x: lerp(-0.7, 0, k), y: lerp(-0.2, 0, k), zoom: lerp(1.3, 1.02, k) };
        stage.bg(c, w, h, t, cam, dt);
        c.save(); camT(c, w, h, cam);
        walkers.forEach((wk) => wk.draw(c, w, h, t, L));
        F.drawTable(c, L.tx, L.ty, L.rx, L.ry, stage.pal.felt || '#1f6a3a', stage.pal.rail || '#5a2e14', t);
        const tDeal = 0.5 + ids.length * 0.45 + 2.8;
        if (!dealt && t > tDeal) {
          dealt = true;
          walkers.forEach((wk, i) => { for (let n = 0; n < 5; n++) deal.add(tDeal + n * 0.28 + i * 0.06, L.tx, L.ty, L.tx + wk.seat * L.rx * 0.85, L.ty - L.ry * 0.7, wk); });
          for (let n = 0; n < 5; n++) deal.add(tDeal + 0.15 + n * 0.28, L.tx, L.ty, L.tx + (n - 2) * L.rx * 0.11, L.ty + L.ry * 0.55, null);
        }
        deal.draw(c, t, L.rx * 0.09, back);
        for (let n = 0; n < 5; n++) if (t > tDeal + 0.15 + n * 0.28 + 0.45) F.drawCard(c, null, L.tx + (n - 2) * L.rx * 0.11, L.ty + L.ry * 0.55, L.rx * 0.1, (n - 2) * 0.08, Math.PI, back);
        c.restore();
        stage.front(c, w, h, t, cam);
        if (isBoss) { c.fillStyle = 'rgba(40,0,20,0.25)'; c.fillRect(0, 0, w, h); }
        F.vignette(c, w, h, 0.5);
        // ── title card
        const a = pulse(t, 1.3, 6.6, 0.6, 0.8);
        if (a > 0) {
          const rs = clamp(S * 0.04, 14, 64);
          const cy = h * 0.11 + rs * 1.0;
          const lvl = `${tr(lang, 'level')} ${level}`;
          c.save(); c.globalAlpha = a;
          const bandG = c.createLinearGradient(0, cy - rs, 0, cy + rs * 4);
          bandG.addColorStop(0, 'rgba(0,0,0,0.5)'); bandG.addColorStop(0.6, 'rgba(0,0,0,0.35)'); bandG.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = bandG; c.fillRect(0, cy - rs, w, rs * 5);
          c.font = `bold ${rs}px ${F.SERIF}`;
          const lw = c.measureText(lvl).width;
          F.ribbon(c, w / 2, cy, lw + rs * 2, rs * 1.5, isBoss ? '#a01020' : '#2a5aa0', win(t, 1.3, 1.8));
          F.line(c, lvl, w / 2, cy, rs * 0.95, win(t, 1.4, 1.9), { font: F.SERIF, weight: 'bold', color: '#fff8e0' });
          const venue = `${stage.name(lang)}${isBoss ? ' · ' + tr(lang, 'boss') : ''}`.toUpperCase();
          c.font = `bold ${rs * 0.95}px ${F.SERIF}`;
          F.line(c, venue, w / 2 + lw / 2 + rs * 2.2, cy, rs * 0.38, win(t, 2.2, 2.9), { color: isBoss ? '#ff9a9a' : '#f0e0b0', weight: 700, align: 'left', spacing: rs * 0.08 });
          const gname = data.gameName || '';
          if (gname) {
            const gs = F.fitSize(c, gname, rs * 1.5, w * 0.86);
            F.title(c, gname, w / 2, cy + rs * 0.95 + gs * 0.75, gs, win(t, 1.8, 2.8), { shine: win(t, 3, 4.2), glow: isBoss ? 'rgba(255,60,60,0.6)' : 'rgba(255,200,80,0.5)', drop: -0.4 });
            F.line(c, data.objective || '', w / 2, cy + rs * 1.5 + gs * 0.95, rs * 0.5, win(t, 2.6, 3.3), { color: '#f4ecd8', weight: 500 });
          } else F.line(c, data.objective || '', w / 2, cy + rs * 1.6, rs * 0.5, win(t, 2.6, 3.3), { color: '#f4ecd8', weight: 500 });
          c.restore();
          if (t > 2.8 && t < 2.83) parts.sparkle(w / 2, h * 0.11 + clamp(S * 0.05, 16, 80) * 2.5, S * 0.5, S * 0.1, 30);
        }
        parts.draw(c);
        F.letterbox(c, w, h, win(t, 0, 0.8) * (1 - win(t, 8.4, 9.3)));
        F.fade(c, w, h, 1 - win(t, 0, 0.6));
        F.fade(c, w, h, win(t, 8.9, 9.5));
      },
    };
  },

  // ─────────── boss: lights dim, aura, dramatic entrance
  boss(env, mod) {
    const { lang, data } = env;
    const def = bossFor(data);
    const sceneId = data.sceneId || def.scene;
    const stage = makeStage(mod, sceneId, true);
    const ch = castChar(def.id);
    const L0 = ch.L;
    const parts = new F.Particles(19);
    const gest = { 1: 'wave', 2: 'think', 3: 'slam', 4: 'cheer' }[def.boss] || 'wave';
    let said = false, gestured = false, flash = 0, flashes = [1.5, 3.05], fi = 0, embersOn = false;
    const mega = def.boss === 4;
    return {
      dur: 11,
      draw(c, w, h, t, dt) {
        const S = Math.min(w, h);
        ch.update(dt);
        parts.update(dt);
        if (fi < flashes.length && t >= flashes[fi]) { flash = 1; fi++; }
        flash = Math.max(0, flash - dt * 3);
        const [sx, sy] = F.shake(t, flash * S * 0.01);
        const cam = { x: 0, y: lerp(0, -0.12, win(t, 2, 10)), zoom: lerp(1.0, 1.06, easeInOut(win(t, 1.5, 10))) };
        c.save(); c.translate(sx, sy);
        stage.bg(c, w, h, t, cam, dt);
        const dark = 0.82 * easeInOut(win(t, 0.3, 1.8));
        F.fade(c, w, h, dark, '#05030a');
        // light cone and aura
        const bx = w / 2, by = h * 0.93;
        const charH = Math.min(h * 0.27, w * 0.3) / (L0.scale || 1);
        const appear = easeOut(win(t, 1.6, 3.2));
        F.lightCone(c, bx, -h * 0.05, by, charH * 0.08, charH * 0.75, L0.aura || '#ffffff', 0.16 * appear);
        F.spotlight(c, bx, by - charH * 1.1, charH * 1.8, L0.aura || '#ffffff', 0.35 * appear);
        if (!embersOn && t > 1.6) { embersOn = true; parts.embers(50, w, h, L0.aura || '#ff8040'); }
        if (t > 2 && Math.floor(t * 6) !== Math.floor((t - dt) * 6) && t < 10) parts.embers(3, w, h, L0.aura || '#ff8040');
        c.save(); camT(c, w, h, cam);
        if (!gestured && t > 3.3) { gestured = true; ch.gesture(gest); ch.setMood('smug', 6); }
        if (!said && t > 3.7) { said = true; ch.say(quote(def.id, 'boss_intro', lang), 4.6); }
        c.globalAlpha = appear;
        ch.draw(c, bx, by + (1 - appear) * charH * 0.25, charH, { pose: 'standing' });
        c.globalAlpha = 1;
        c.restore();
        parts.draw(c);
        stage.front(c, w, h, t, cam);
        F.vignette(c, w, h, 0.7);
        c.restore();
        // title
        const ta = win(t, 4.6, 5.6) * (1 - win(t, 10.2, 10.9));
        if (ta > 0) {
          const ty = h * 0.82;
          const band = c.createLinearGradient(0, ty - S * 0.16, 0, ty + S * 0.12);
          band.addColorStop(0, 'rgba(0,0,0,0)'); band.addColorStop(0.5, 'rgba(0,0,0,0.7)'); band.addColorStop(1, 'rgba(0,0,0,0.2)');
          c.save(); c.globalAlpha = ta;
          c.fillStyle = band; c.fillRect(0, ty - S * 0.16, w, S * 0.28);
          const nm = nameOf(def.id, lang);
          const size = F.fitSize(c, nm, S * 0.11, w * 0.9);
          F.line(c, tr(lang, mega ? 'megaboss' : 'boss'), w / 2, ty - size * 0.95, size * 0.32, win(t, 4.6, 5.0), { color: '#ff5a5a', weight: 800, spacing: size * 0.08, shadow: 'rgba(255,0,0,0.6)' });
          F.title(c, nm, w / 2, ty, size, win(t, 4.8, 6.0), { colors: ['#ffffff', shade(L0.aura || '#ff4040', 0.3), shade(L0.aura || '#ff4040', -0.4)], glow: rgba(L0.aura || '#ff4040', 0.9), depthColor: '#100008', shine: win(t, 6.2, 7.6), drop: -0.3 });
          F.line(c, def.title[lang] || def.title.en, w / 2, ty + size * 0.48, size * 0.26, win(t, 5.8, 6.6), { font: F.SERIF, italic: true, color: '#f0e0ff', weight: 400 });
          c.restore();
        }
        if (t < 3.5) F.line(c, tr(lang, 'challenger'), w / 2, h * 0.5, clamp(S * 0.035, 14, 48), pulse(t, 0.4, 2.2, 0.5, 0.6), { font: F.SERIF, italic: true, color: '#e8dcff', weight: 400 });
        F.fade(c, w, h, flash * 0.85, '#ffffff');
        F.letterbox(c, w, h, win(t, 0, 1.2) * (1 - win(t, 10.2, 11)) + 0.0001);
        F.fade(c, w, h, 1 - win(t, 0, 0.5));
        F.fade(c, w, h, win(t, 10.3, 11));
      },
    };
  },

  // ─────────── victory: rays, confetti, fireworks, trophy
  victory(env, mod) {
    const { lang, data } = env;
    const stage = makeStage(mod, data.sceneId || 'club', false);
    const ids = (data.opponents || []).map(idOf).filter((id) => BY_ID[id]).slice(0, 4);
    const chars = ids.map((id) => castChar(id));
    const parts = new F.Particles(23);
    let nextFw = 0.5, conf = false, reacted = false;
    const bossDef = ids.map((id) => BY_ID[id]).find((d) => d.boss);
    return {
      dur: 8,
      draw(c, w, h, t, dt) {
        const S = Math.min(w, h);
        chars.forEach((ch) => ch.update(dt));
        parts.update(dt);
        const cam = { x: 0, y: 0, zoom: lerp(1.08, 1, easeOut(win(t, 0, 3))) };
        stage.bg(c, w, h, t, cam, dt);
        F.fade(c, w, h, 0.45, '#140a00');
        F.rays(c, w / 2, h * 0.36, Math.hypot(w, h), 18, t * 0.15, '#ffd060', 0.16 * win(t, 0, 1));
        F.spotlight(c, w / 2, h * 0.36, S * 0.6, '#ffe0a0', 0.3);
        if (!conf && t > 0.4) { conf = true; parts.confetti(160, w, h); }
        if (t > nextFw && t < 6.8) {
          nextFw += 0.55 + (t % 0.3);
          const cols = ['#ff5a7a', '#ffd040', '#5ad0ff', '#8aff8a', '#d08aff'];
          parts.firework(w * (0.15 + ((t * 7.3) % 0.7)), h * (0.12 + ((t * 3.1) % 0.3)), cols[Math.floor(t * 10) % cols.length], 60, S * 0.35);
        }
        // opponents react at the bottom
        if (!reacted && t > 1.0) {
          reacted = true;
          chars.forEach((ch, i) => {
            if (i === 0) { ch.gesture('lose'); ch.setMood('sad', 6); ch.say(quote(ch.id, ch.def.boss ? 'boss_defeat' : 'lose', lang), 4.2); }
            else { ch.gesture('cheer'); ch.setMood('happy', 6); }
          });
        }
        const charH = Math.min(h * 0.3, w * 0.22);
        chars.forEach((ch, i) => {
          const n = chars.length;
          const slot = n === 1 ? [-0.3] : n === 2 ? [-0.3, 0.3] : [-0.24, 0.24, -0.4, 0.4];
          const x = w / 2 + slot[i] * w;
          const enter = easeOut(win(t, 0.3 + i * 0.2, 1.3 + i * 0.2));
          ch.draw(c, x, h * 1.02 + (1 - enter) * charH, charH, { pose: 'standing' });
        });
        // trophy
        const tk = easeOut(win(t, 0.8, 2.2));
        drawTrophy(c, w / 2, lerp(h * 1.1, h * 0.72, tk), S * 0.16, t);
        if (t > 2.2 && t < 2.24) parts.sparkle(w / 2, h * 0.64, S * 0.3, S * 0.3, 30);
        // title
        const size = F.fitSize(c, tr(lang, 'victory'), S * 0.17, w * 0.9);
        F.title(c, tr(lang, 'victory'), w / 2, h * 0.3, size, win(t, 0.3, 1.5), { shine: win(t, 1.8, 3.2), glow: 'rgba(255,210,90,0.8)' });
        const sub = bossDef ? tr(lang, 'victorySubBoss', { name: nameOf(bossDef.id, lang) }) : tr(lang, 'victorySub', { level: data.level ?? '' });
        F.line(c, sub, w / 2, h * 0.3 + size * 0.45, size * 0.2, win(t, 1.4, 2.2), { font: F.SERIF, italic: true, color: '#fff4d0', weight: 400 });
        parts.draw(c);
        F.letterbox(c, w, h, win(t, 0, 0.6) * (1 - win(t, 7.2, 8)));
        F.fade(c, w, h, 1 - win(t, 0, 0.4));
        F.fade(c, w, h, win(t, 7.4, 8));
      },
    };
  },

  // ─────────── defeat: rain, cold light, a smug opponent
  defeat(env, mod) {
    const { lang, data } = env;
    const stage = makeStage(mod, data.sceneId || 'club', !!data.boss);
    const ids = (data.opponents || []).map(idOf).filter((id) => BY_ID[id]);
    const bossDef = data.boss ? bossFor(data) : null;
    const id = (bossDef && bossDef.id) || ids[0] || 'sofia';
    const ch = castChar(id);
    const parts = new F.Particles(29);
    let rain = false, reacted = false;
    const back = F.cardBack(ch.L.cardBack, '#c8c8d8');
    return {
      dur: 7,
      draw(c, w, h, t, dt) {
        const S = Math.min(w, h);
        ch.update(dt);
        parts.update(dt);
        if (!rain) { rain = true; parts.rain(Math.round(w / 6), w, h); }
        const cam = { x: lerp(0.2, -0.1, win(t, 0, 7)), y: 0, zoom: lerp(1.0, 1.1, win(t, 0, 7)) };
        stage.bg(c, w, h, t, cam, dt);
        c.save();
        c.globalCompositeOperation = 'saturation';
        c.fillStyle = `rgba(128,128,128,${0.75 * win(t, 0, 1.5)})`;
        c.fillRect(0, 0, w, h);
        c.globalCompositeOperation = 'multiply';
        c.fillStyle = '#5a6a9a'; c.globalAlpha = 0.6 * win(t, 0, 1.5); c.fillRect(0, 0, w, h);
        c.restore();
        if (!reacted && t > 1.2) { reacted = true; ch.gesture(ch.def.boss ? 'cheer' : 'win'); ch.setMood('smug', 8); ch.say(quote(id, 'win', lang), 4); }
        const charH = Math.min(h * 0.3, w * 0.26);
        const x = w * 0.62;
        ch.draw(c, x, h * 1.02 + (1 - easeOut(win(t, 0.4, 1.4))) * charH * 0.3, charH, { pose: 'standing' });
        // a lone card drifting down
        const k = win(t, 1.0, 6.5);
        F.drawCard(c, '2C', w * 0.75 + Math.sin(t * 1.6) * S * 0.06, lerp(-S * 0.1, h * 0.85, k), S * 0.08, Math.sin(t * 2) * 0.6, t * 2.2, back);
        parts.draw(c);
        F.vignette(c, w, h, 0.75, '#000010');
        const size = F.fitSize(c, tr(lang, 'defeat'), S * 0.16, w * 0.9);
        F.title(c, tr(lang, 'defeat'), w / 2, h * 0.22, size, win(t, 0.5, 2.0), { colors: ['#f0f4ff', '#9aaed0', '#3a4a6a'], depthColor: '#0a0e1a', glow: 'rgba(120,150,255,0.5)', drop: -0.25, stagger: 0.9 });
        F.line(c, tr(lang, 'defeatSub'), w / 2, h * 0.22 + size * 0.45, size * 0.2, win(t, 2.0, 2.8), { font: F.SERIF, italic: true, color: '#d8e0f0', weight: 400 });
        F.letterbox(c, w, h, win(t, 0, 0.8) * (1 - win(t, 6.3, 7)));
        F.fade(c, w, h, 1 - win(t, 0, 0.5));
        F.fade(c, w, h, win(t, 6.4, 7));
      },
    };
  },

  // ─────────── levelup: stats counting up
  levelup(env) {
    const { lang, data } = env;
    const parts = new F.Particles(31);
    const level = data.level ?? 2;
    const keys = [['xp', '#ffd040', '★'], ['stamina', '#50e090', '♥'], ['strength', '#ff6050', '✊']];
    const stats = keys.map(([k, col, icon]) => {
      const v = Number(data[k] ?? 0);
      const gain = data.gain && data.gain[k] != null ? Number(data.gain[k]) : null;
      const prev = data.prev && data.prev[k] != null ? Number(data.prev[k]) : gain != null ? v - gain : Math.round(v * 0.8);
      let max = data.max && data.max[k] != null ? Number(data.max[k]) : 0;
      if (!max) { const m = Math.max(10, v * 1.25); const p = Math.pow(10, Math.floor(Math.log10(m))); max = Math.ceil(m / (p / 2)) * (p / 2); }
      return { k, col, icon, v, prev: Math.min(prev, v), max };
    });
    let burst = false;
    return {
      dur: 7,
      draw(c, w, h, t, dt) {
        const S = Math.min(w, h);
        parts.update(dt);
        const g = c.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.4, Math.hypot(w, h) * 0.7);
        g.addColorStop(0, '#3a2a7a'); g.addColorStop(0.5, '#160e36'); g.addColorStop(1, '#05040e');
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        F.rays(c, w / 2, h * 0.28, Math.hypot(w, h), 16, -t * 0.12, '#a080ff', 0.13);
        F.spotlight(c, w / 2, h * 0.28, S * 0.45, '#ffd080', 0.25 + 0.05 * Math.sin(t * 3));
        if (!burst && t > 0.6) { burst = true; parts.firework(w / 2, h * 0.26, '#ffe070', 90, S * 0.5); parts.sparkle(w / 2, h * 0.28, S * 0.6, S * 0.3, 40); }
        if (Math.floor(t * 8) !== Math.floor((t - dt) * 8)) parts.embers(2, w, h, '#b090ff');
        // level badge
        const bk = easeOut(win(t, 0.2, 1.0));
        const br = S * 0.09 * bk * (1 + 0.03 * Math.sin(t * 4));
        if (br > 1) drawBadge(c, w / 2, h * 0.27, br, level, t);
        const size = F.fitSize(c, tr(lang, 'levelup'), S * 0.11, w * 0.9);
        F.title(c, tr(lang, 'levelup'), w / 2, h * 0.27 + br + size * 0.95, size, win(t, 0.6, 1.6), { shine: win(t, 1.8, 3), glow: 'rgba(255,210,90,0.7)' });
        F.line(c, tr(lang, 'reached', { level }), w / 2, h * 0.27 + br + size * 1.45, size * 0.28, win(t, 1.3, 2.0), { font: F.SERIF, italic: true, color: '#efe4ff', weight: 400 });
        // bars
        const bw = Math.min(w * 0.7, S * 1.0), bh = clamp(S * 0.04, 12, 56);
        const x0 = w / 2 - bw / 2;
        const top = h * 0.27 + br + size * 1.85;
        const avail = h * 0.95 - top;
        const gap = Math.min(bh * 2.6, avail / 3);
        stats.forEach((st, i) => {
          const y = top + i * gap;
          const a = win(t, 1.8 + i * 0.35, 2.3 + i * 0.35);
          if (a <= 0) return;
          const k = easeInOut(win(t, 2.4 + i * 0.45, 3.9 + i * 0.45));
          const val = lerp(st.prev, st.v, k);
          c.save(); c.globalAlpha = a;
          c.font = `700 ${bh * 0.62}px ${F.SANS}`; c.textBaseline = 'middle';
          c.fillStyle = st.col; c.textAlign = 'left';
          c.fillText(`${st.icon}  ${tr(lang, st.k)}`, x0, y - bh * 0.25);
          c.textAlign = 'right'; c.fillStyle = '#fff';
          c.fillText(`${Math.round(val)}`, x0 + bw, y - bh * 0.25);
          rrect(c, x0, y + bh * 0.25, bw, bh * 0.7, bh * 0.35);
          c.fillStyle = 'rgba(255,255,255,0.1)'; c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1; c.stroke();
          const fw = Math.max(bh * 0.7, bw * clamp(val / st.max, 0, 1));
          rrect(c, x0, y + bh * 0.25, fw, bh * 0.7, bh * 0.35);
          const fg = c.createLinearGradient(0, y + bh * 0.25, 0, y + bh * 0.95);
          fg.addColorStop(0, shade(st.col, 0.4)); fg.addColorStop(0.5, st.col); fg.addColorStop(1, shade(st.col, -0.35));
          c.fillStyle = fg; c.fill();
          // previous value marker & shine
          c.save(); c.clip();
          const shx = x0 + ((t * 0.6 + i * 0.2) % 1.4 - 0.2) * fw;
          const sg = c.createLinearGradient(shx - bh, 0, shx + bh, 0);
          sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = sg; c.fillRect(x0, y, bw, bh * 2);
          c.restore();
          const gain = st.v - st.prev;
          if (gain > 0 && k > 0.2) {
            const pa = win(t, 3.9 + i * 0.45, 4.3 + i * 0.45);
            F.line(c, `+${Math.round(gain * Math.min(1, k * 1.2))}`, x0 + fw + bh * 0.9, y + bh * 0.6, bh * 0.55, 0.4 + pa * 0.6, { color: shade(st.col, 0.5), weight: 800, align: 'left' });
          }
          c.restore();
          if (Math.abs(t - (3.9 + i * 0.45)) < dt) parts.sparkle(x0 + fw, y + bh * 0.6, bh * 2, bh, 14, st.col);
        });
        parts.draw(c);
        F.fade(c, w, h, 1 - win(t, 0, 0.4));
        F.fade(c, w, h, win(t, 6.4, 7));
      },
    };
  },

  // ─────────── finale: the Card King falls, celebration, credits roll
  finale(env, mod) {
    const { lang } = env;
    const stage = makeStage(mod, 'lounge', false);
    const king = castChar('kortkungen');
    const crowdIds = ['greta', 'ove', 'lisa', 'kenji', 'tembo', 'viola', 'sven', 'zoe', 'johan', 'rosa'];
    const crowd = crowdIds.map((id, i) => ({ ch: castChar(id), i, side: i % 2 ? 1 : -1, start: 5.2 + i * 0.25 }));
    const parts = new F.Particles(37);
    const cast = ROSTER.map((d) => d.id);
    const pics = new Map();
    let kingSaid = false, kingClap = false, conf = false, nextFw = 6;
    const credits = buildCredits(lang);
    return {
      dur: 27,
      draw(c, w, h, t, dt) {
        const S = Math.min(w, h);
        king.update(dt); crowd.forEach((p) => p.ch.update(dt));
        parts.update(dt);
        const cam = { x: lerp(0, 0, t), y: 0, zoom: lerp(1.15, 1.0, easeInOut(win(t, 0, 9))) };
        stage.bg(c, w, h, t, cam, dt);
        F.fade(c, w, h, 0.75 * (1 - easeInOut(win(t, 1.5, 6))), '#050208');
        F.rays(c, w / 2, h * 0.35, Math.hypot(w, h), 20, t * 0.1, '#ffd060', 0.12 * win(t, 3, 6) * (1 - win(t, 12, 14)));
        const charH = Math.min(h * 0.34, w * 0.24);
        // crowd behind
        c.save(); camT(c, w, h, cam);
        crowd.forEach((p) => {
          const tt = t - p.start;
          if (tt < 0) return;
          const row = p.i % 2;
          const n = crowd.length;
          const slot = Math.floor(p.i / 2);
          const tx = w / 2 + p.side * (w * 0.12 + slot * Math.min(w * 0.085, charH * 0.5));
          const fy = h * (0.88 + row * 0.07);
          const fromX = p.side < 0 ? -charH : w + charH;
          const k = clamp(tt / 2.4, 0, 1);
          const hh = charH * (0.8 + row * 0.12);
          if (k < 1) p.ch.draw(c, lerp(fromX, tx, easeOut(k)), fy, hh, { pose: 'walk', facing: p.side < 0 ? 1 : -1, t: tt });
          else {
            if (!p.cheer || t > p.cheer) { p.cheer = t + 1.6 + (p.i % 3) * 0.3; p.ch.gesture(p.i % 3 ? 'cheer' : 'wave'); p.ch.setMood('happy', 3); }
            p.ch.draw(c, tx, fy, hh, { pose: 'standing' });
          }
        });
        // the king
        if (!kingSaid && t > 1.2) { kingSaid = true; king.gesture('lose'); king.setMood('sad', 7); king.say(quote('kortkungen', 'boss_defeat', lang), 4.5); }
        if (t > 3.2 && t < 7 && !king.gest) king.gesture('lose');
        if (!kingClap && t > 8) { kingClap = true; king.setMood('happy', 20); }
        if (kingClap && !king.gest && t < 13) king.gesture('cheer');
        const ka = 1 - win(t, 12.5, 14);
        if (ka > 0) { c.globalAlpha = ka; king.draw(c, w / 2, h * 0.97, charH * 0.86, { pose: 'standing' }); c.globalAlpha = 1; }
        c.restore();
        stage.front(c, w, h, t, cam);
        if (!conf && t > 6) { conf = true; parts.confetti(220, w, h); }
        if (t > nextFw && t < 13) { nextFw += 0.5; const cols = ['#ffd040', '#ff5a7a', '#5ad0ff', '#8aff8a']; parts.firework(w * (0.1 + ((t * 5.7) % 0.8)), h * (0.1 + ((t * 2.3) % 0.25)), cols[Math.floor(t * 9) % 4], 70, S * 0.4); }
        parts.draw(c);
        // title
        const ta = pulse(t, 5.6, 13.5, 0.8, 0.8);
        if (ta > 0) {
          const tt = tr(lang, 'finaleTitle');
          const size = F.fitSize(c, tt, S * 0.1, w * 0.9);
          c.save(); c.globalAlpha = ta;
          F.title(c, tt, w / 2, h * 0.2, size, win(t, 5.6, 7.2), { shine: win(t, 7.5, 9), glow: 'rgba(255,210,90,0.8)', drop: -0.5 });
          F.line(c, tr(lang, 'finaleSub'), w / 2, h * 0.2 + size * 0.62, size * 0.36, win(t, 7, 8), { font: F.SERIF, italic: true, color: '#fff4d0', weight: 400 });
          c.restore();
        }
        // credits
        if (t > 12.5) {
          F.fade(c, w, h, 0.82 * win(t, 12.5, 14.5), '#06040c');
          // lazily paint portraits (a few per frame)
          const ps = Math.round(clamp(S * 0.07, 36, 140) * (window.devicePixelRatio || 1));
          let budget = 3;
          for (const id of cast) { if (!pics.has(id) && budget-- > 0) pics.set(id, portrait(id, ps, 'happy')); }
          drawCredits(c, w, h, t - 13.2, 27 - 13.2 - 1.2, credits, pics, lang);
        } else if (t > 8) {
          let budget = 2;
          const ps = Math.round(clamp(S * 0.07, 36, 140) * (window.devicePixelRatio || 1));
          for (const id of cast) { if (!pics.has(id) && budget-- > 0) pics.set(id, portrait(id, ps, 'happy')); }
        }
        F.letterbox(c, w, h, win(t, 0, 1) * (1 - win(t, 12, 13.5)));
        F.fade(c, w, h, 1 - win(t, 0, 0.8));
        F.fade(c, w, h, win(t, 26.2, 27));
      },
    };
  },
};

// ───────────────────────────────────────────── props
function drawTrophy(c, x, y, s, t) {
  c.save();
  c.translate(x, y);
  F.spotlight(c, 0, -s * 0.6, s * 1.6, '#ffd060', 0.35);
  const gold = (y0, y1) => { const g = c.createLinearGradient(-s * 0.5, y0, s * 0.5, y1); g.addColorStop(0, '#fff2b0'); g.addColorStop(0.35, '#f0c040'); g.addColorStop(0.7, '#a87010'); g.addColorStop(1, '#f8d870'); return g; };
  // base
  c.fillStyle = '#3a2210'; rrect(c, -s * 0.42, -s * 0.12, s * 0.84, s * 0.2, s * 0.03); c.fill();
  c.fillStyle = gold(-s * 0.3, 0); rrect(c, -s * 0.3, -s * 0.3, s * 0.6, s * 0.2, s * 0.03); c.fill();
  c.fillRect(-s * 0.06, -s * 0.55, s * 0.12, s * 0.3);
  // cup
  c.beginPath();
  c.moveTo(-s * 0.45, -s * 1.25);
  c.lineTo(s * 0.45, -s * 1.25);
  c.bezierCurveTo(s * 0.45, -s * 0.8, s * 0.25, -s * 0.55, 0, -s * 0.55);
  c.bezierCurveTo(-s * 0.25, -s * 0.55, -s * 0.45, -s * 0.8, -s * 0.45, -s * 1.25);
  c.fillStyle = gold(-s * 1.2, -s * 0.5); c.fill();
  c.strokeStyle = '#7a5008'; c.lineWidth = s * 0.015; c.stroke();
  // handles
  c.strokeStyle = gold(-s, -s * 0.6); c.lineWidth = s * 0.07;
  for (const k of [-1, 1]) { c.beginPath(); c.arc(k * s * 0.48, -s * 1.0, s * 0.17, k > 0 ? -1.4 : Math.PI + 1.4, k > 0 ? 1.4 : Math.PI - 1.4, k < 0); c.stroke(); }
  c.beginPath(); c.ellipse(0, -s * 1.25, s * 0.45, s * 0.07, 0, 0, TAU); c.fillStyle = '#c89020'; c.fill();
  c.font = `${s * 0.36}px ${F.SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#8a1020'; c.fillText('♥', 0, -s * 0.95);
  // glints
  const gl = 0.5 + 0.5 * Math.sin(t * 5);
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = `rgba(255,255,230,${0.8 * gl})`;
  c.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, r = k % 2 ? s * 0.02 : s * 0.12; c.lineTo(-s * 0.25 + Math.cos(a) * r, -s * 1.1 + Math.sin(a) * r); } c.fill();
  c.restore();
}
function drawBadge(c, x, y, r, level, t) {
  c.save();
  c.translate(x, y);
  F.spotlight(c, 0, 0, r * 2.4, '#ffd060', 0.4);
  // star burst
  c.beginPath();
  for (let k = 0; k < 24; k++) { const a = k / 24 * TAU + t * 0.3, rr = k % 2 ? r * 1.05 : r * 1.3; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  c.closePath();
  const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.3);
  g.addColorStop(0, '#fff4c0'); g.addColorStop(0.6, '#f0b030'); g.addColorStop(1, '#a06010');
  c.fillStyle = g; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.92, 0, TAU);
  const g2 = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
  g2.addColorStop(0, '#6a4ad0'); g2.addColorStop(1, '#22105a');
  c.fillStyle = g2; c.fill();
  c.strokeStyle = '#ffe080'; c.lineWidth = r * 0.06; c.stroke();
  c.fillStyle = '#fff'; c.font = `bold ${r * (String(level).length > 1 ? 0.95 : 1.15)}px ${F.SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.shadowColor = 'rgba(255,220,120,0.9)'; c.shadowBlur = r * 0.3;
  c.fillText(String(level), 0, r * 0.06);
  c.restore();
}

function buildCredits(lang) {
  const items = [];
  items.push({ k: 'title', text: tr(lang, 'title') });
  items.push({ k: 'sub', text: tr(lang, 'tagline') });
  items.push({ k: 'gap' });
  items.push({ k: 'head', text: tr(lang, 'credits') });
  for (const r of tr(lang, 'roles')) items.push({ k: 'role', text: r, by: 'Kortbordet team' });
  items.push({ k: 'gap' });
  items.push({ k: 'head', text: tr(lang, 'cast') });
  for (const d of ROSTER) items.push({ k: 'cast', id: d.id, text: nameOf(d.id, lang), by: d.title[lang] || d.title.en, boss: d.boss });
  items.push({ k: 'gap' });
  items.push({ k: 'sub', text: tr(lang, 'madeWith') });
  items.push({ k: 'gap' });
  items.push({ k: 'end', text: tr(lang, 'thanks') });
  return items;
}
function drawCredits(c, w, h, t, dur, items, pics, lang) {
  if (t < 0) return;
  const S = Math.min(w, h);
  const fs = clamp(S * 0.032, 12, 44);
  const heights = { title: fs * 4, sub: fs * 1.8, gap: fs * 2.2, head: fs * 2.6, role: fs * 1.7, cast: fs * 2.6, end: fs * 4 };
  const total = items.reduce((a, it) => a + heights[it.k], 0);
  // scroll so that the last item ends centred
  const y0 = h - (h * 0.5 + total) * easeInOut(clamp(t / dur, 0, 1)) * 1 + h * 0.05;
  let y = y0 + h * 0.05;
  c.save();
  for (const it of items) {
    const ih = heights[it.k];
    const cy = y + ih / 2;
    y += ih;
    if (cy < -ih || cy > h + ih) continue;
    const edge = Math.min(win(cy, 0, h * 0.15), 1 - win(cy, h * 0.85, h));
    if (it.k === 'title') { c.globalAlpha = edge; F.title(c, it.text, w / 2, cy + fs, fs * 2.6, 1, { glow: 'rgba(255,200,80,0.6)' }); c.globalAlpha = 1; }
    else if (it.k === 'sub') F.line(c, it.text, w / 2, cy, fs * 0.9, edge, { font: F.SERIF, italic: true, color: '#e8dcc0', weight: 400 });
    else if (it.k === 'head') F.line(c, it.text.toUpperCase(), w / 2, cy, fs * 0.9, edge, { color: '#f0c050', weight: 800, spacing: fs * 0.25 });
    else if (it.k === 'role') {
      F.line(c, it.text, w / 2 - fs * 0.6, cy, fs * 0.75, edge, { align: 'right', color: '#b8b0c8', weight: 500 });
      F.line(c, it.by, w / 2 + fs * 0.6, cy, fs * 0.75, edge, { align: 'left', color: '#fff', weight: 600 });
    } else if (it.k === 'cast') {
      const pic = pics.get(it.id);
      const ps = fs * 2.1;
      c.save(); c.globalAlpha = edge;
      if (pic) {
        c.save(); rrect(c, w / 2 - fs * 0.6 - ps, cy - ps / 2, ps, ps, ps * 0.2); c.clip();
        c.drawImage(pic, w / 2 - fs * 0.6 - ps, cy - ps / 2, ps, ps); c.restore();
        rrect(c, w / 2 - fs * 0.6 - ps, cy - ps / 2, ps, ps, ps * 0.2); c.strokeStyle = it.boss ? '#ff6a6a' : 'rgba(255,230,180,0.6)'; c.lineWidth = 1.5; c.stroke();
      }
      c.restore();
      F.line(c, it.text, w / 2 + fs * 0.3, cy - fs * 0.38, fs * 0.85, edge, { align: 'left', color: it.boss ? '#ffb0b0' : '#fff', weight: 700 });
      F.line(c, it.by, w / 2 + fs * 0.3, cy + fs * 0.5, fs * 0.65, edge, { align: 'left', color: '#c8bcd8', weight: 400, italic: true, font: F.SERIF });
    } else if (it.k === 'end') {
      c.globalAlpha = edge; F.title(c, it.text, w / 2, cy + fs * 0.6, F.fitSize(c, it.text, fs * 1.8, w * 0.9), 1, { glow: 'rgba(255,200,80,0.6)' }); c.globalAlpha = 1;
    }
  }
  c.restore();
}
