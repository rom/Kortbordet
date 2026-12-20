// Registry of the rules engines. Every engine is a separate module so a
// broken one cannot take the others down.

export const GAME_IDS = ['hearts', 'whist', 'spader', 'plump', 'skitgubbe', 'krig', 'vandatta', 'finnsisjon',
  'svartepetter', 'sjuan', 'blackjack', 'rummy', 'ginrummy', 'femhundra', 'kasino'];

export const GAME_ICONS = {
  hearts: '♥', whist: '♣', spader: '♠', plump: '🎯', skitgubbe: '🧓', krig: '⚔', vandatta: '8', finnsisjon: '🐟',
  svartepetter: '🃏', sjuan: '7', blackjack: '21', rummy: '🂡', ginrummy: '🍸', femhundra: '500', kasino: '🎰',
};

/** Load all engines; returns {id: engine}. Failures are logged and skipped. */
export async function loadGames(base = './') {
  const out = {};
  await Promise.all(GAME_IDS.map(async (id) => {
    try {
      const m = await import(base + id + '.js');
      out[id] = m.default;
    } catch (e) {
      console.warn('game not available:', id, e.message);
    }
  }));
  return out;
}
