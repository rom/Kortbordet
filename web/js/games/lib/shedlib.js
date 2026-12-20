// Small helpers shared by the shedding / fishing / matching / banking engines
// (vandatta, finnsisjon, svartepetter, sjuan, blackjack). Pure, no deps.

/**
 * Effective rule values: option defaults < variant opts < caller overrides.
 * Callers should pass only the options the player changed; undefined values
 * are ignored so a partially filled object is fine.
 */
export function mergeOpts(engine, variantId, opts = {}) {
  const variant = engine.variants.find((v) => v.id === variantId) || engine.variants[0];
  const out = {};
  for (const o of engine.options || []) out[o.id] = o.def;
  Object.assign(out, variant.opts);
  for (const [k, v] of Object.entries(opts || {})) if (v !== undefined && v !== null && v !== '') out[k] = v;
  // Values may arrive as strings from forms / URLs: coerce by option type.
  for (const o of engine.options || []) {
    const v = out[o.id];
    if (o.type === 'bool') out[o.id] = v === true || v === 'true' || v === 1 || v === '1';
    else if (o.type === 'select' && typeof o.values[0] === 'number') out[o.id] = Number(v);
    else if (o.type === 'select' && !isNaN(Number(v)) && o.values.some((x) => typeof x === 'number')) out[o.id] = Number(v);
  }
  return { variant: variant.id, o: out };
}

const SAME = ['type', 'card', 'value', 'target'];
/** Find the legal action matching a requested one (by type, card, value, target). */
export function findAction(legal, act) {
  if (!act || typeof act !== 'object') return null;
  // A field missing from the request is a wildcard, except the card of a play.
  return legal.find((a) => SAME.every((k) => a[k] === undefined || (act[k] === undefined ? !(k === 'card' && a.type === 'play') : String(a[k]) === String(act[k])))) || null;
}

/** Throwing variant of findAction used by apply(). */
export function requireAction(legal, act, seat) {
  const a = findAction(legal, act);
  if (!a) throw new Error(`illegal action for seat ${seat}: ${JSON.stringify(act)}`);
  return a;
}

/** Seats with the best score (min if low is good). */
export function bestSeats(scores, lowWins, among) {
  const seats = among || scores.map((_, i) => i);
  if (!seats.length) return [];
  const best = lowWins ? Math.min(...seats.map((i) => scores[i])) : Math.max(...seats.map((i) => scores[i]));
  return seats.filter((i) => scores[i] === best);
}

/** Ranking best first (stable by seat). */
export function rankSeats(scores, lowWins) {
  return scores.map((_, i) => i).sort((a, b) => (lowWins ? scores[a] - scores[b] : scores[b] - scores[a]) || a - b);
}

/**
 * Score sheet used by the views (same shape as the trick games): one column
 * per seat (g.colSeat, params.seat), one row per round (the last `keep`
 * rounds of `history`, each an array of per-seat values) and a Σ row.
 */
export function scoreTable(scores, history = [], keep = 6) {
  const start = Math.max(0, history.length - keep);
  const rows = [];
  for (let i = start; i < history.length; i++) rows.push([i + 1, ...history[i]]);
  rows.push(['Σ', ...scores]);
  return { cols: [{ key: 'g.colRound' }, ...scores.map((_, seat) => ({ key: 'g.colSeat', params: { seat } }))], rows };
}

export const msg = (key, params = {}) => ({ type: 'msg', key, params });
export const mood = (seat, m) => ({ type: 'mood', seat, mood: m });
