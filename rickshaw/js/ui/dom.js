// Small helpers: build markup, write to the page only when something changed.

/** First element of a piece of markup. */
export const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const $ = (root, q) => root.querySelector(q);
export const $$ = (root, q) => [...root.querySelectorAll(q)];
export const bn = (text, tag = 'span') => `<${tag} lang="bn">${text}</${tag}>`;

const texts = new WeakMap();
/** Sets text, skipping the page when it is already there. */
export function put(node, text) { text = String(text); if (texts.get(node) !== text) { texts.set(node, text); node.textContent = text; } }
const shown = new WeakMap();
export function show(node, on) { on = !!on; if (shown.get(node) !== on) { shown.set(node, on); node.hidden = !on; } }
const flags = new WeakMap();
export function flag(node, name, on) { on = !!on; let f = flags.get(node); if (!f) flags.set(node, (f = {})); if (f[name] !== on) { f[name] = on; node.classList.toggle(name, on); } }

export const taka = (n) => `৳${Math.round(n).toLocaleString('en-IN')}`;
export const signed = (n) => `${n < 0 ? '−' : '+'}৳${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
export const clock = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };
export const metres = (m) => (m >= 995 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(0, Math.round(m / 10) * 10)} m`);
