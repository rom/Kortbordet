// Small DOM helpers.

/** h('div.cls#id', {attrs, on:{click}}, children...) */
export function h(sel, props, ...kids) {
  if (props == null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { kids.unshift(props); props = {}; }
  const m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m?.[1] || 'div');
  for (const part of (m?.[2] || '').match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function clear(el) { while (el.firstChild) el.firstChild.remove(); return el; }

let toastTimer;
export function toast(text, ms = 2600) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

/** Escape text for the few places that build HTML strings. */
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Tiny markdown for help pages: ## headings, **bold**, - lists, paragraphs. */
export function md(lines) {
  const out = [];
  let list = null;
  for (const raw of Array.isArray(lines) ? lines : String(lines).split('\n')) {
    for (const line of String(raw).split('\n')) {
      const l = line.trimEnd();
      const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')
        .replace(/([2-9TJQKA]|10)([♠♥♦♣])/g, (m0, r, s) => `<span class="suit-${'♠♥♦♣'.indexOf(s)}">${r === 'T' ? '10' : r}${s}</span>`);
      if (/^\s*[-*] /.test(l)) {
        if (!list) { list = []; }
        list.push(`<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`);
        continue;
      }
      if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
      if (!l.trim()) continue;
      const hm = l.match(/^(#{1,4})\s+(.*)$/);
      if (hm) out.push(`<h${hm[1].length + 1}>${inline(hm[2])}</h${hm[1].length + 1}>`);
      else out.push(`<p>${inline(l)}</p>`);
    }
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('');
}
