// Server API helpers (same origin, JSON).

async function req(method, path, body) {
  const r = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data = null;
  try { data = r.status === 204 ? {} : await r.json(); } catch { data = {}; }
  if (!r.ok) {
    const e = new Error(data?.error || r.statusText);
    e.status = r.status;
    e.data = data;
    throw e;
  }
  return data;
}

export const api = {
  config: () => req('GET', '/api/config'),
  scores: (difficulty = 'all') => req('GET', '/api/scores?difficulty=' + encodeURIComponent(difficulty)),
  submit: (entry) => req('POST', '/api/scores', entry),
  who: () => req('GET', '/api/session'),
  login: (name) => req('POST', '/api/session', { name }),
  lobby: () => req('GET', '/api/lobby'),
  chat: (room, text) => req('POST', '/api/chat', { room, text }),
  createTable: (t) => req('POST', '/api/tables', t),
  join: (id, seat) => req('POST', `/api/tables/${encodeURIComponent(id)}/join`, seat == null ? {} : { seat }),
  leave: () => req('POST', '/api/tables/leave', {}),
  start: () => req('POST', '/api/tables/start', {}),
  send: (to, data) => req('POST', '/api/tables/send', { to, data }),
};
