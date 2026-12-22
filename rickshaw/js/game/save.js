// What the player keeps between visits: money, upgrades, paint, best times,
// places found and feats done. One versioned record, checked on the way in.

import { clamp } from '../core/util.js';
import { UPGRADES, LEVELS, PAINTS, TRIMS, ARTS, RACES, FEATS } from './data.js';

const VERSION = 1;

const blank = () => ({
  v: VERSION, money: 250, score: 0, bestCombo: 0, topKmh: 0, km: 0,
  up: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
  paint: { body: PAINTS[0].hex, trim: TRIMS[0].hex, art: 'river' },
  owned: { paint: PAINTS.filter((p) => p.free).map((p) => p.id), art: ARTS.filter((a) => a.free).map((a) => a.id), horn: ['beeper'] },
  best: {}, medal: {}, places: [], ramps: [], feats: {}, count: { fares: 0, races: 0, wins: 0, wrecks: 0, hay: 0, smashed: 0 }, seen: {},
});

const num = (v, d, lo = 0, hi = 1e9) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

/** Takes whatever was stored and returns a complete, sane record. */
function clean(raw) {
  const s = blank();
  if (!raw || typeof raw !== 'object' || raw.v > VERSION) return s;
  s.money = num(raw.money, s.money); s.score = num(raw.score, 0); s.bestCombo = num(raw.bestCombo, 0); s.topKmh = num(raw.topKmh, 0, 0, 900); s.km = num(raw.km, 0);
  for (const u of UPGRADES) s.up[u.id] = Math.floor(num(raw.up?.[u.id], 0, 0, LEVELS));
  const hex = /^#[0-9a-f]{6}$/i; if (hex.test(raw.paint?.body)) s.paint.body = raw.paint.body; if (hex.test(raw.paint?.trim)) s.paint.trim = raw.paint.trim; if (ARTS.some((a) => a.id === raw.paint?.art)) s.paint.art = raw.paint.art;
  for (const k in s.owned) s.owned[k] = [...new Set([...s.owned[k], ...strings(raw.owned?.[k])])];
  for (const r of RACES) { const b = raw.best?.[r.id], m = raw.medal?.[r.id]; if (Number.isFinite(b) && b > 5) s.best[r.id] = b; if (m >= 1 && m <= 3) s.medal[r.id] = Math.floor(m); }
  s.places = strings(raw.places); s.ramps = Array.isArray(raw.ramps) ? [...new Set(raw.ramps.filter((n) => Number.isInteger(n) && n >= 0))] : [];
  for (const f of FEATS) { const v = raw.feats?.[f.id]; if (v === true || Number.isFinite(v)) s.feats[f.id] = v; }
  for (const k in s.count) s.count[k] = num(raw.count?.[k], 0);
  if (raw.seen && typeof raw.seen === 'object') for (const k in raw.seen) s.seen[k] = !!raw.seen[k];
  return s;
}

export function createSave(ctx) {
  let data = clean(ctx.store.get('save', null)), dirty = false, wait = 0;
  const write = () => { if (dirty) { dirty = false; ctx.store.set('save', data); } };
  addEventListener('pagehide', write);
  document.addEventListener('visibilitychange', () => { if (document.hidden) write(); });
  return {
    get data() { return data; },
    /** Marks the record as changed; it is written within a second. */
    touch() { dirty = true; },
    write,
    reset() { data = blank(); dirty = true; write(); return data; },
    reload() { data = clean(ctx.store.get('save', null)); return data; },
    update(dt) { if (dirty && (wait -= dt) <= 0) { wait = 1; write(); } },
  };
}
