// The 40-level campaign: which game, variant, scene and opponents every
// level has, bosses every ten levels and the Card King at 40, and the
// player's progress (XP, stamina, strength, score, retries).

import { DIFFICULTIES } from './core/cards.js';

export const LEVELS = 40;
export const DIFF_MULT = { super_easy: 0.5, easy: 0.75, normal: 1, hard: 1.5, super_hard: 2, insane: 3 };
const KEY = 'kortbordet.campaign.v1';

// level: [game, variant, players, scene]
const PLAN = [
  ['krig', 'classic', 2, 'garden'],
  ['finnsisjon', 'pairs', 3, 'livingroom'],
  ['svartepetter', 'svartepetter', 3, 'cafe'],
  ['vandatta', 'swedish', 3, 'garden'],
  ['finnsisjon', 'quartets', 4, 'beach'],
  ['sjuan', 'classic', 4, 'livingroom'],
  ['blackjack', 'simple', 3, 'lounge'],
  ['hearts', 'swedish', 4, 'cafe'],
  ['kasino', 'classic', 2, 'beach'],
  ['vandatta', 'action', 4, 'club'], // boss 1
  ['rummy', 'basic', 3, 'woods'],
  ['krig', 'peace', 3, 'gameroom'],
  ['blackjack', 'vegas', 4, 'lounge'],
  ['hearts', 'classic', 4, 'club'],
  ['plump', null, 4, 'garden'],
  ['skitgubbe', 'simple', 3, 'woods'],
  ['ginrummy', 'standard', 2, 'cafe'],
  ['whist', 'swedish', 4, 'livingroom'],
  ['kasino', 'swedish', 2, 'jungle'],
  ['hearts', 'blackmaria', 4, 'jungle'], // boss 2
  ['femhundra', 'classic', 3, 'gameroom'],
  ['svartepetter', 'oldmaid', 5, 'beach'],
  ['spader', null, 4, 'club'],
  ['vandatta', 'crazy8', 4, 'gameroom'],
  ['whist', 'english', 4, 'lounge'],
  ['skitgubbe', 'classic', 4, 'woods'],
  ['sjuan', '*2', 5, 'cafe'],
  ['ginrummy', 'oklahoma', 2, 'jungle'],
  ['blackjack', 'european', 5, 'beach'],
  ['skitgubbe', 'classic', 4, 'lounge'], // boss 3
  ['plump', '*2', 5, 'livingroom'],
  ['rummy', '*2', 4, 'garden'],
  ['hearts', 'omnibus', 4, 'jungle'],
  ['kasino', 'swedish', 4, 'club'],
  ['whist', 'german', 2, 'woods'],
  ['femhundra', 'partnership', 4, 'lounge'],
  ['spader', null, 4, 'gameroom'],
  ['ginrummy', 'straight', 2, 'club'],
  ['blackjack', 'atlantic', 5, 'beach'],
  ['hearts', 'classic', 4, 'lounge'], // the Card King
];

export const isBoss = (level) => level % 10 === 0;
export const bossNumber = (level) => (isBoss(level) ? level / 10 : 0);

/**
 * Resolve a level against the loaded engines and character roster.
 * @returns {level, game, variant, players, scene, boss, opponents:[charIds], short:true}
 */
export function levelInfo(level, games, roster = []) {
  const [gid, vid, players, scene] = PLAN[level - 1];
  const game = games[gid];
  let variant = vid;
  if (game) {
    if (!vid) variant = game.variants[0].id;
    else if (vid.startsWith('*')) variant = (game.variants[Number(vid.slice(1)) - 1] || game.variants[0]).id;
    else if (!game.variants.some((v) => v.id === vid)) variant = game.variants[0].id;
  }
  let n = players;
  if (game) n = Math.max(game.players.min, Math.min(game.players.max, n));
  const boss = bossNumber(level);
  const opponents = pickOpponents(level, scene, n - 1, roster, boss);
  return { level, gameId: gid, game, variant, players: n, scene, boss, opponents };
}

function pickOpponents(level, scene, count, roster, boss) {
  const tier = Math.min(4, 1 + Math.floor((level - 1) / 10));
  const regular = roster.filter((c) => !c.boss);
  const out = [];
  if (boss) {
    const b = roster.find((c) => c.boss === boss);
    if (b) out.push(b.id);
    if (boss === 4) {
      // the Card King brings his generals
      for (const k of [3, 2]) { const x = roster.find((c) => c.boss === k); if (x && out.length < count) out.push(x.id); }
    }
  }
  const score = (c) => (c.scene === scene ? 0 : 10) + Math.abs((c.tier || 1) - tier) * 3 + ((hash(c.id) + level * 7) % 5);
  const pool = [...regular].sort((a, b) => score(a) - score(b));
  for (const c of pool) {
    if (out.length >= count) break;
    if (!out.includes(c.id)) out.push(c.id);
  }
  // seat order: boss at the head of the table (the middle seat)
  if (boss && out.length > 1) {
    const b = out.shift();
    out.splice(Math.floor(out.length / 2), 0, b);
  }
  while (out.length < count) out.push(null);
  return out;
}

function hash(s) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); }

/** Computer skill 0..5 for a level and difficulty. */
export function aiSkill(level, difficulty, boss = 0) {
  const base = Math.max(0, DIFFICULTIES.indexOf(difficulty));
  return Math.min(5, base + Math.floor((level - 1) / 15) + (boss ? 1 : 0));
}

/** Pick the shortest match length for campaign play. */
export function shortOpts(game, variant) {
  const out = {};
  const v = game.variants.find((x) => x.id === variant);
  for (const o of game.options || []) {
    if (o.type === 'select' && /target|rounds|hands|games|max|length|goal/i.test(o.id) && Array.isArray(o.values) && o.values.every((x) => typeof x === 'number')) {
      out[o.id] = Math.min(...o.values);
      if (v?.opts && o.id in v.opts && typeof v.opts[o.id] === 'number') out[o.id] = Math.min(out[o.id], v.opts[o.id]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// progress

export function newRun(difficulty) {
  return { level: 1, maxLevel: 1, xp: 0, stamina: 3, strength: 3, score: 0, retries: 3, difficulty, started: Date.now(), playSec: 0, won: [], finished: false };
}

export function loadRun() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function saveRun(run) {
  try { if (run) localStorage.setItem(KEY, JSON.stringify(run)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export const hintsFor = (run) => (run.difficulty === 'super_easy' ? 99 : 1 + Math.floor(run.stamina / 4));
export const strengthBonus = (run) => Math.min(0.5, run.strength * 0.01);

/** Score for winning a level. */
export function levelScore(run, level) {
  const mult = DIFF_MULT[run.difficulty] || 1;
  return Math.round(1000 * level * mult * (1 + strengthBonus(run)) * (isBoss(level) ? 2 : 1));
}

/** Apply a win: returns the gains for the level-up screen. */
export function winLevel(run, level, seconds) {
  const gain = {
    xp: Math.round(100 * level * (DIFF_MULT[run.difficulty] || 1) * (isBoss(level) ? 3 : 1)),
    stamina: 1 + (isBoss(level) ? 2 : 0),
    strength: 1 + (level % 5 === 0 ? 1 : 0) + (isBoss(level) ? 2 : 0),
    score: levelScore(run, level),
  };
  run.xp += gain.xp;
  run.stamina += gain.stamina;
  run.strength += gain.strength;
  run.score += gain.score;
  run.playSec += Math.round(seconds);
  if (!run.won.includes(level)) run.won.push(level);
  if (level >= LEVELS) run.finished = true;
  else run.level = level + 1;
  run.maxLevel = Math.max(run.maxLevel, run.level);
  if (isBoss(level)) run.retries += 1;
  return gain;
}

/** Apply a loss; returns false when the run is over. */
export function loseLevel(run, seconds) {
  run.playSec += Math.round(seconds);
  run.retries -= 1;
  return run.retries >= 0;
}

/** XP needed for the next rank (shown as a bar). */
export function rankOf(xp) {
  let rank = 1, need = 300;
  let left = xp;
  while (left >= need) { left -= need; rank++; need = Math.round(need * 1.25); }
  return { rank, into: left, need };
}
