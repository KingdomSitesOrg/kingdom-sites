// Every board that opens over the picture: title, pause, races, garage, map,
// logbook, settings, results, after a wreck, and photo mode.
// Each returns { el, open?(), update?(real), tab?(dir) }.

import { clamp } from '../core/util.js';
import { icon, crest, medal, sprig, condition } from './art.js';
import { el, $, $$, bn, taka, clock, metres } from './dom.js';
import { pin, arrow } from './chart.js';
import { bnNum } from '../game/data.js';

const btn = (act, text, cls = '', extra = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${extra}>${text}</button>`;
const row = (act, ic, en, b, extra = '') => `<button type="button" class="row" data-act="${act}" ${extra}>${icon(ic)}${en}${bn(b)}</button>`;
const head = (en, b, purse) => `<div class="head"><button type="button" class="round" data-act="back" aria-label="Back">${icon('back')}</button><h2>${en}${bn(b)}</h2>${purse ? '<div class="purse num" aria-label="Money"></div>' : ''}</div>`;
const board = (id, inner, label) => el(`<section class="screen" id="${id}" role="dialog" aria-label="${label}">${inner}</section>`);

export function createScreens(ctx, ui, chart) {
  const game = ctx.game, S = {}, save = () => game.save.data, purse = (root) => { for (const p of $$(root, '.purse')) p.textContent = taka(game.money); };

  // ------------------------------------------------------------------ title
  S.title = { el: board('title', `<div class="panel">${crest()}<h1>Sonapur Rickshaw${bn('সোনাপুর রিকশা')}</h1>${sprig()}<div class="fill"></div>${btn('drive', `Drive ${bn('চালাও')}`, 'red', 'data-first')}
    <div class="rows">${row('open:races', 'races', 'Races', 'রেস')}${row('garage', 'garage', 'Garage', 'গ্যারেজ')}${row('open:map', 'map', 'Map', 'মানচিত্র')}${row('open:log', 'log', 'Logbook', 'খাতা')}${row('open:settings', 'settings', 'Settings', 'সেটিংস')}</div>
    <div class="stat num"><span><b class="m"></b> in hand</span><span><b class="f"></b></span><span><b class="p"></b> places</span></div></div>`, 'Title'),
  open() { const d = save(), r = this.el; $(r, '.m').textContent = taka(d.money); $(r, '.f').textContent = `${d.count.fares} ${d.count.fares === 1 ? 'fare' : 'fares'}`; $(r, '.p').textContent = `${d.places.length}/${game.places.length}`; } };

  // ------------------------------------------------------------------ pause
  S.pause = { el: board('pause', `<div class="shade"></div><div class="panel"><div class="head"><h2>Paused${bn('বিরতি')}</h2><div class="purse num"></div></div><div class="body"><div class="rows">${row('resume', 'play', 'Drive on', 'চলো', 'data-first')}<span class="here" style="display:contents"></span></div><p class="dim now" style="margin-top:16px"></p></div></div>`, 'Paused'),
  open() {
    const race = game.race.current, r = this.el; purse(r);
    $(r, '.here').innerHTML = (race ? row('restart', 'restart', 'Start again', 'আবার') + row('leave', 'close', 'Leave', 'বাদ দাও') : row('open:map', 'map', 'Map', 'মানচিত্র') + row('open:races', 'races', 'Races', 'রেস')) + row('photo', 'camera', 'Photo', 'ছবি') + row('open:log', 'log', 'Logbook', 'খাতা') + row('open:settings', 'settings', 'Settings', 'সেটিংস') + row('quit', 'exit', 'Title', 'শুরুতে');
    const m = game.mission, st = ctx.audio?.station; $(r, '.now').textContent = [race ? race.def.en : m ? `Taking ${m.name[0]} to ${m.to.en}` : 'Free driving', st?.name && !/off/i.test(st.name) ? `Radio: ${st.name}` : ''].filter(Boolean).join('. ');
  } };

  // ------------------------------------------------------------------ races
  let picked = null;
  S.races = { el: board('races', `<div class="shade"></div><div class="panel">${head('Races', 'রেস', true)}<div class="body"></div></div>`, 'Races'),
  open() {
    purse(this.el); const d = save(), body = $(this.el, '.body'); picked ??= [...game.races].reverse().find((r) => game.race.open(r.id) && !d.medal[r.id])?.id || game.races[0].id;
    body.innerHTML = game.races.map((r, i) => {
      const open = game.race.open(r.id), sel = open && r.id === picked, before = game.races[i - 1];
      return `<div class="race${sel ? ' sel' : ''}${open ? '' : ' locked'}" style="--c:${r.color}"><button type="button" data-act="pick:${r.id}" aria-expanded="${sel}" ${open ? '' : 'aria-disabled="true"'} ><span class="no" lang="bn">${open ? bnNum(i + 1) : icon('lock')}</span><span><span class="d">${r.en}${bn(r.bn)}</span><br><span class="meta num">${open ? `${r.kind}${d.best[r.id] ? `, best ${clock(d.best[r.id])}` : ''}` : `Win a medal in ${before.en}`}</span></span>${medal(d.medal[r.id] || 0)}</button>${sel ? `<div class="more"><canvas aria-hidden="true"></canvas><div><p>${r.note}</p><ul class="pars num"></ul></div>${btn(`race:${r.id}`, `Start ${bn('শুরু')}`, 'red', 'data-first')}</div>` : ''}</div>`;
    }).join('');
    const c = $(body, 'canvas'), r = game.races.find((q) => q.id === picked); if (!c) return; const k = game.race.courseOf(picked); chart.sketch(c, k.course, k.start, k.finish, r.color);
    $(body, '.pars').innerHTML = k.par.map((t, i) => `<li>${medal(i + 1)}${clock(t)}<i>${taka(r.prize[i])}</i></li>`).join('') + `<li class="dim">${metres(k.length)}, ${r.rivals ? `${r.rivals} rivals` : 'on your own'}</li>`;
  },
  pick(id) { if (!game.race.open(id)) return ctx.audio?.play?.('fail', { gain: 0.4 }); if (picked === id && $(this.el, '.more')) return; picked = id; this.open(); const s = $(this.el, '.sel'); s?.scrollIntoView({ block: 'nearest' }); $(s, '.btn')?.focus({ preventScroll: true }); },
  };

  // ------------------------------------------------------------------ garage
  let tab = 'up', trial = null, turn = null, spinT = 0;
  const TABS = [['up', 'Upgrades'], ['paint', 'Paint'], ['horn', 'Horn']];
  S.garage = { el: board('garage', `<div class="drag" aria-hidden="true"></div><div class="panel">${head('Garage', 'গ্যারেজ', true)}<div class="fix"></div><div class="tabs" role="tablist">${TABS.map(([id, t]) => `<button type="button" class="chip" role="tab" data-act="tab:${id}"${id === 'up' ? ' data-first' : ''}>${t}</button>`).join('')}</div><div class="body"></div><div class="foot"></div></div>`, 'Garage'),
  open() { tab = 'up'; trial = { ...save().paint }; this.draw(); },
  draw(keep) {
    const r = this.el, body = $(r, '.body'), d = save(), top = keep ? body.scrollTop : 0, act = keep && document.activeElement?.dataset?.act; purse(r);
    const cost = game.repairCost(), dmg = Math.round(ctx.player.damage.total * 100), fix = $(r, '.fix'); fix.classList.toggle('ok', !cost); fix.innerHTML = `${condition()}<div><div class="d">${cost ? `${dmg}% damaged` : 'In good order'}</div><div class="dim">${cost ? (game.garage ? 'Half price here' : 'Half this at a real garage') : 'Nothing to mend'}</div></div>${btn('repair', cost ? `Repair ${taka(cost)}` : icon('check'), '', cost && game.afford(cost) ? '' : `disabled aria-label="${cost ? 'Repair, not enough money' : 'No repair needed'}"`)}`;
    const D = ctx.player.damage; for (const z of ['front', 'rear', 'left', 'right', 'roof', 'w0', 'w1', 'w2']) $(fix, `[data-z="${z}"]`).style.fill = mix(z[0] === 'w' ? D.wheels[Number(z[1])] : D[z]);
    for (const b of $$(r, '.tabs .chip')) b.setAttribute('aria-selected', b.dataset.act === `tab:${tab}`);
    let foot = btn('back', `Drive on ${bn('চলো')}`, 'red'); if (ctx.game.state === 'garage' && ui.fromTitle) foot = btn('back', 'Done', 'red');
    if (tab === 'up') body.innerHTML = game.upgrades.map((u) => { const n = d.up[u.id], c = game.upgradePrice(u.id); return `<div class="up"><div class="d">${u.en}${bn(u.bn)}</div><div class="dim">${u.note}</div><div class="pips" role="img" aria-label="Level ${n} of 5">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}</div>${btn(`up:${u.id}`, c ? taka(c) : 'Full', '', c && game.afford(c) ? `aria-label="Buy ${u.en}, ${taka(c)}"` : `disabled aria-label="${u.en}, ${c ? 'not enough money' : 'fully upgraded'}"`)}</div>`; }).join('');
    else if (tab === 'paint') {
      const own = d.owned, sw = (act, sel, c, name, price) => `<button type="button" class="sw" role="radio" aria-checked="${sel}" data-act="${act}" style="--c:${c}"><i></i><span>${name}${price ? `<br><em class="num">${taka(price)}</em>` : ''}</span></button>`;
      body.innerHTML = `<h3 class="sub">Body ${bn('রং')}</h3><div class="swatches" role="radiogroup" aria-label="Body colour">${game.paints.map((p) => sw(`body:${p.hex}`, trial.body === p.hex, p.hex, p.en, own.paint.includes(p.id) ? 0 : 150)).join('')}</div><h3 class="sub">Trim ${bn('পাড়')}</h3><div class="swatches six" role="radiogroup" aria-label="Trim colour">${game.trims.map((p) => sw(`trim:${p.hex}`, trial.trim === p.hex, p.hex, p.en, 0)).join('')}</div><h3 class="sub">Painting on the back ${bn('নকশা')}</h3><div class="chips" role="radiogroup" aria-label="Painting">${game.arts.map((a) => `<button type="button" class="chip" role="radio" aria-checked="${trial.art === a.id}" data-act="art:${a.id}">${a.en}${own.art.includes(a.id) ? '' : ` <span class="dim num">${taka(250)}</span>`}</button>`).join('')}</div>`;
      const c = game.paintCost(trial), same = ['body', 'trim', 'art'].every((k) => trial[k] === d.paint[k]); if (!same) foot = btn('buypaint', c ? `Paint it for ${taka(c)}` : 'Paint it', '', game.afford(c) ? '' : 'disabled') + foot;
    } else {
      const now = ctx.audio?.horn || 'beeper', list = ctx.audio?.horns || [{ id: 'beeper', name: 'Beeper', bn: 'পিঁপ পিঁপ' }];
      body.innerHTML = `<div class="rows" role="radiogroup" aria-label="Horn">${list.map((h) => { const c = game.hornCost(h.id); return `<button type="button" class="chip" style="width:100%;min-height:58px" role="radio" aria-checked="${now === h.id}" data-act="horn:${h.id}" ${game.afford(c) ? '' : 'disabled'}>${icon('horn')}${h.name}${h.bn ? bn(h.bn) : ''}<span class="dim num" style="margin-left:auto">${now === h.id ? 'Fitted' : c ? taka(c) : 'Yours'}</span></button>`; }).join('')}</div><p class="dim" style="margin-top:12px">Choosing a horn fits it and sounds it once.</p>`;
    }
    $(r, '.foot').innerHTML = foot; $(r, '.foot').classList.toggle('solo', !foot.includes('buypaint')); body.scrollTop = top; if (act) ($(r, `[data-act="${CSS.escape(act)}"]:not([disabled])`) || $(r, '.tabs [aria-selected=true]'))?.focus({ preventScroll: true });
  },
  set(id) { if (tab === 'paint' && id !== 'paint') { trial = { ...save().paint }; game.tryPaint(trial); } tab = id; this.draw(true); $(this.el, '.body').scrollTop = 0; },
  tab(dir) { const i = TABS.findIndex((t) => t[0] === tab); this.set(TABS[(i + dir + 3) % 3][0]); },
  look(k, v) { trial[k] = v; game.tryPaint(trial); this.draw(true); },
  buyPaint() { if (game.buyPaint(trial)) { ctx.audio?.play?.('switch', { gain: 0.6 }); this.draw(true); } },
  /** Lets the turntable be dragged, then coast back to its slow turn. */
  update(real) {
    if (turn) { ctx.rig.orbitSpeed = turn.v / Math.max(real, 0.001); turn.v = 0; } else if (spinT > 0) { spinT -= real; ctx.rig.orbitSpeed = spinT > 0 ? 0.02 : 0.12; }
  },
  close() { ctx.rig.orbitSpeed = 0.12; turn = null; },
  };
  const mix = (d) => { const a = [[233, 226, 200], [243, 171, 34], [205, 38, 24]], f = clamp(d, 0, 1) * 2, i = Math.min(1, Math.floor(f)), k = f - i; return `rgb(${a[i].map((v, n) => Math.round(v + (a[i + 1][n] - v) * k)).join()})`; };
  { const g = $(S.garage.el, '.drag'); g.addEventListener('pointerdown', (e) => { g.setPointerCapture(e.pointerId); turn = { x: e.clientX, v: 0 }; }); g.addEventListener('pointermove', (e) => { if (!turn) return; turn.v -= (e.clientX - turn.x) * 0.0085; turn.x = e.clientX; }); const end = () => { if (turn) { turn = null; spinT = 5; ctx.rig.orbitSpeed = 0.02; } }; g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end); }

  // ------------------------------------------------------------------ map
  const M = { x: 0, z: 0, k: 0.2, dirty: true, w: 0, h: 0 }, hands = new Map();
  S.map = { el: board('map', `<div class="view"><canvas aria-label="Map of Sonapur. Choose a place from the list, or tap the map to mark a spot."></canvas></div><div class="panel">${head('Map', 'মানচিত্র')}<p class="dim" style="margin:-4px 0 8px">Pick a place, or tap the map, and follow the red line.</p><div class="body"></div><div class="foot"></div></div><div class="mapkeys"><button type="button" class="round" data-act="zoom:1.5" aria-label="Zoom in">${icon('plus')}</button><button type="button" class="round" data-act="zoom:0.667" aria-label="Zoom out">${icon('minus')}</button><button type="button" class="round" data-act="here" aria-label="Go to my rickshaw">${icon('here')}</button></div>`, 'Map'),
  open() { M.k = 0; this.list(); this.fit(); M.k = clamp(M.w < 700 ? 0.42 : 0.34, this.least(), 3); this.here(); },
  list() {
    const P = ctx.player.pos, d = save(), t = game.target, body = $(this.el, '.body'), top = body.scrollTop, busy = game.state !== 'free' && game.state !== 'menu';
    const all = game.places.map((p) => ({ p, d: Math.hypot(p.x - P.x, p.z - P.z) })).sort((a, b) => a.d - b.d);
    body.innerHTML = all.map(({ p, d: far }) => `<button type="button" class="place${d.places.includes(p.id) ? '' : ' new'}" data-act="go:${p.id}" aria-pressed="${!!t && t.id === p.id}" ${busy ? 'disabled' : ''}>${icon(p.garage ? 'garage' : 'pin')}<span><span class="d">${p.en}</span>${bn(p.bn)}</span><span class="dim num">${metres(far)}</span></button>`).join('');
    body.scrollTop = top; $(this.el, '.foot').classList.toggle('solo', !t || busy); $(this.el, '.foot').innerHTML = `${t && !busy ? btn('unmark', 'Clear', 'plain') : ''}${btn('mapdone', ctx.time.paused || ui.fromTitle ? 'Done' : 'Drive on', 'red')}`; M.dirty = true;
  },
  fit() { const v = $(this.el, '.view'), c = $(v, 'canvas'), w = v.clientWidth, h = v.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!w || (w === M.w && h === M.h && c.width === Math.round(w * d))) return; M.w = w; M.h = h; c.width = Math.round(w * d); c.height = Math.round(h * d); M.dirty = true; },
  least: () => Math.max(M.w / 4400, M.h / 4400) * 0.86,
  /** Middle of the part of the map that the board does not cover. */
  mid() { const p = $(this.el, '.panel'), w = p.offsetWidth; return w < M.w * 0.8 ? { x: (w + 20 + M.w) / 2, y: M.h / 2 } : { x: M.w / 2, y: (M.h - p.offsetHeight - 20) / 2 }; },
  at(x, z) { const m = this.mid(); M.x = x - (m.x - M.w / 2) / M.k; M.z = z - (m.y - M.h / 2) / M.k; M.dirty = true; },
  here() { this.at(ctx.player.pos.x, ctx.player.pos.z); },
  zoom(f, sx, sy) { const m = this.mid(); sx ??= m.x; sy ??= m.y; const wx = M.x + (sx - M.w / 2) / M.k, wz = M.z + (sy - M.h / 2) / M.k; M.k = clamp(M.k * f, this.least(), 3); M.x = wx - (sx - M.w / 2) / M.k; M.z = wz - (sy - M.h / 2) / M.k; M.dirty = true; },
  go(id) { const p = game.places.find((q) => q.id === id); if (!p) return; const same = game.target?.id === id; game.setWaypoint(same ? null : p); this.list(); if (!same) this.at(p.x, p.z); $(this.el, `[data-act="go:${id}"]`)?.focus({ preventScroll: true }); },
  tap(sx, sy) {
    if (game.state !== 'free' && game.state !== 'menu') return; const x = M.x + (sx - M.w / 2) / M.k, z = M.z + (sy - M.h / 2) / M.k; let best = null, bd = 26 / M.k; for (const p of game.places) { const d = Math.hypot(p.x - x, p.z - z - 8 / M.k); if (d < bd) { bd = d; best = p; } } if (best) return this.go(best.id);
    const r = ctx.layout.nearestRoad(x, z); if (!r) return; const a = ctx.layout.along(r.road, r.s, 0, {}); game.setWaypoint({ x: a.x, z: a.z, road: r.road, s: r.s }); ctx.audio?.play?.('select', { gain: 0.5 }); this.list();
  },
  update() {
    this.fit(); M.x = clamp(M.x, -2300, 2300); M.z = clamp(M.z, -2300, 2300); if (!M.dirty) return; M.dirty = false;
    const c = $(this.el, 'canvas'), g = c.getContext('2d'), d = c.width / M.w, k = M.k, view = { x0: M.x - M.w / 2 / k, x1: M.x + M.w / 2 / k, z0: M.z - M.h / 2 / k, z1: M.z + M.h / 2 / k };
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#d8cba2'; g.fillRect(0, 0, c.width, c.height); g.setTransform(d * k, 0, 0, d * k, (M.w / 2 - M.x * k) * d, (M.h / 2 - M.z * k) * d);
    g.save(); g.beginPath(); g.rect(-2048, -2048, 4096, 4096); g.clip(); chart.draw(g, view, k, 'paper'); g.restore(); g.lineWidth = 5 / k; g.strokeStyle = '#c2261a'; g.strokeRect(-2048, -2048, 4096, 4096); g.lineWidth = 2 / k; g.strokeStyle = '#f3ab22'; g.strokeRect(-2048 - 6 / k, -2048 - 6 / k, 4096 + 12 / k, 4096 + 12 / k);
    const gp = game.gps, race = game.race.current; if (race) { const pts = []; for (let i = 0; i < race.course.n; i += 3) pts.push({ x: race.course.X[i], z: race.course.Z[i] }); chart.trail(g, pts, 0, k, 5, '#d5382b', '#fff'); } else if (gp.points.length > 1) chart.trail(g, gp.points, Math.min(gp.points.length - 1, gp.index), k, 5, '#d5382b', '#fff', ctx.player.pos.x, ctx.player.pos.z);
    g.setTransform(d, 0, 0, d, 0, 0); const X = (x) => M.w / 2 + (x - M.x) * k, Y = (z) => M.h / 2 + (z - M.z) * k, taken = [];
    // Names are placed in order of worth and skipped where they would collide.
    const label = (b, en, x, y, size, strong) => { g.font = `800 ${size}px "Baloo Da 2", "Hind Siliguri", sans-serif`; const w1 = g.measureText(b).width; g.font = `600 ${Math.max(13, size * 0.72)}px "Hind Siliguri", sans-serif`; const w = Math.max(w1, g.measureText(en).width) + 8, h = size * 1.95; if (x + w / 2 < 0 || x - w / 2 > M.w || y > M.h + 20 || y + h < 0) return; if (taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 && y < t.y + t.h && y + h > t.y)) return; taken.push({ x, y, w, h }); g.textAlign = 'center'; g.textBaseline = 'top'; g.lineJoin = 'round'; g.strokeStyle = '#f6eed6'; g.lineWidth = 4; g.font = `800 ${size}px "Baloo Da 2", "Hind Siliguri", sans-serif`; g.strokeText(b, x, y); g.fillStyle = strong ? '#a11d13' : '#123b2a'; g.fillText(b, x, y); g.font = `600 ${Math.max(13, size * 0.72)}px "Hind Siliguri", sans-serif`; g.strokeText(en, x, y + size * 1.12); g.fillStyle = '#2c3a2c'; g.fillText(en, x, y + size * 1.12); };
    const t = game.target, P = ctx.player; taken.push({ x: X(P.pos.x), y: Y(P.pos.z) - 14, w: 30, h: 28 });
    for (const p of game.places) { const x = X(p.x), y = Y(p.z), got = save().places.includes(p.id); if (x < -20 || x > M.w + 20 || y < 0 || y > M.h + 30 || p.id === t?.id) continue; if (p.garage) { g.beginPath(); g.roundRect(x - 9, y - 9, 18, 18, 4); g.fillStyle = '#1a7391'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = '800 14px "Baloo Da 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('G', x, y + 1.5); } else pin(g, x, y, 7.5, got ? '#0f6a45' : '#a99c78'); }
    if (t) { const p = game.places.find((q) => q.id === t.id); pin(g, X(t.x), Y(t.z), 12, '#c2261a'); if (p) label(p.bn, p.en, X(p.x), Y(p.z) + 5, 21, true); }
    for (const f of game.state === 'free' ? game.waiting : []) { g.beginPath(); g.arc(X(f.x), Y(f.z), 5.5, 0, 7); g.fillStyle = '#f3ab22'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#3a2203'; g.stroke(); }
    for (const p of game.places) if (p.id !== t?.id && (!p.garage || k > 0.5) && (!p.extra || k > 0.3)) label(p.bn, p.en, X(p.x), Y(p.z) + (p.garage ? 11 : 4), p.extra || p.garage ? 16 : 19);
    arrow(g, X(P.pos.x), Y(P.pos.z), Math.PI - P.heading, 11);
  } };
  {
    const v = $(S.map.el, '.view'); let moved = 0, gap = 0;
    v.addEventListener('pointerdown', (e) => { v.setPointerCapture(e.pointerId); hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (hands.size === 1) moved = 0; else { moved = 99; const [a, b] = [...hands.values()]; gap = Math.hypot(a.x - b.x, a.y - b.y); } });
    v.addEventListener('pointermove', (e) => { const h = hands.get(e.pointerId); if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y; h.x = e.clientX; h.y = e.clientY; moved += Math.hypot(dx, dy); if (hands.size === 1) { if (moved > 6) { M.x -= dx / M.k; M.z -= dy / M.k; M.dirty = true; } } else if (hands.size === 2) { const [a, b] = [...hands.values()], n = Math.hypot(a.x - b.x, a.y - b.y); M.x -= dx / 2 / M.k; M.z -= dy / 2 / M.k; if (gap > 10) S.map.zoom(n / gap, (a.x + b.x) / 2, (a.y + b.y) / 2); gap = n; } });
    const up = (e) => { if (!hands.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved <= 6 && !hands.size) { const r = v.getBoundingClientRect(); S.map.tap(e.clientX - r.left, e.clientY - r.top); } }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    v.addEventListener('wheel', (e) => { e.preventDefault(); const r = v.getBoundingClientRect(); S.map.zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }

  // ------------------------------------------------------------------ logbook
  S.log = { el: board('log', `<div class="shade"></div><div class="panel">${head('Logbook', 'খাতা', true)}<div class="body"></div></div>`, 'Logbook'),
  open() {
    purse(this.el); const d = save(), got = game.feats.filter((f) => d.feats[f.id] === true).length, n = (v) => Math.round(v).toLocaleString('en-IN');
    $(this.el, '.body').innerHTML = `<div class="statgrid num">${[['Fares', d.count.fares], ['Races won', d.count.wins], ['Top speed', `${n(d.topKmh)} km/h`], ['Driven', `${d.km.toFixed(1)} km`], ['Best combo', n(d.bestCombo)], ['Wrecks', d.count.wrecks], ['Places', `${d.places.length}/${game.places.length}`], ['Ramps', `${d.ramps.length}/${ctx.layout.ramps.length}`], ['Medals', `${Object.keys(d.medal).length}/${game.races.length}`]].map(([k, v]) => `<div><b>${v}</b>${k}</div>`).join('')}</div><h3 class="sub">Feats, ${got} of ${game.feats.length} ${bn('কীর্তি')}</h3>` + game.feats.map((f) => { const v = d.feats[f.id], done = v === true, goal = game.goal(f); return `<div class="feat${done ? ' done' : ''}"><div class="stamp">${done ? icon('check') : ''}</div><div class="d">${f.en}${bn(f.bn)}</div><div class="dim">${f.note}</div><b class="num">${taka(f.pay)}</b>${!done && goal > 1 ? `<div class="bar" role="img" aria-label="${v || 0} of ${goal}"><i style="transform:scaleX(${clamp((v || 0) / goal, 0, 1)})"></i></div>` : ''}</div>`; }).join('');
  } };

  // ------------------------------------------------------------------ settings
  const chips = (key, list, now) => `<div class="chips" role="radiogroup">${list.map(([v, t]) => `<button type="button" class="chip" role="radio" aria-checked="${v === now}" data-act="set:${key}:${v}">${t}</button>`).join('')}</div>`;
  const slide = (key, name, v, min = 0, max = 1, fmt = (x) => `${Math.round(x * 100)}%`) => `<div class="set"><label for="s-${key}">${name}</label><div class="slide"><input id="s-${key}" type="range" min="${min}" max="${max}" step="0.05" value="${v}" data-slide="${key}" style="--v:${((v - min) / (max - min)) * 100}%"><output class="num">${fmt(v)}</output></div></div>`;
  const toggle = (key, name, on, note = '') => `<div class="set"><div>${name}${note ? `<small>${note}</small>` : ''}</div><button type="button" class="tog" role="switch" aria-checked="${!!on}" aria-label="${name}" data-act="flip:${key}"></button></div>`;
  const KEYS = [['W S', 'Go, brake and reverse'], ['A D', 'Steer (or the arrow keys)'], ['Space', 'Handbrake, to drift'], ['Shift', 'Boost'], ['H', 'Horn'], ['C', 'Change camera'], ['B', 'Look behind'], ['R', 'Back on the road'], ['M', 'Map'], ['E', 'Garage, when beside one'], ['G', 'Way to the nearest garage'], ['L', 'Lights'], ['J', 'Radio'], ['T', 'Time of day'], ['F', 'Photo mode'], ['P', 'Pause, or Escape']];
  let sure = false;
  S.settings = { el: board('settings', `<div class="shade"></div><div class="panel">${head('Settings', 'সেটিংস')}<div class="body"></div></div>`, 'Settings'),
  open() { sure = false; this.draw(); $(this.el, '.body').scrollTop = 0; },
  draw() {
    const s = game.settings, v = ctx.audio?.getVolume?.() || { master: 0.8, sfx: 0.8, music: 0.6 }, body = $(this.el, '.body'), top = body.scrollTop, act = document.activeElement?.dataset?.act, full = document.fullscreenEnabled;
    body.innerHTML = `<h3 class="sub">Time of day ${bn('সময়')}</h3>${chips('time', game.times.map((t) => [t.id, t.en]), s.time)}
      <h3 class="sub">Driving ${bn('চালানো')}</h3><div class="set wide"><div>Camera</div>${chips('camera', ctx.rig.list.map((c) => [c.id, c.label]), ctx.rig.mode)}</div>${slide('steer', 'Steering', s.steer, 0.5, 1.5)}${ui.touch ? toggle('autoThrottle', 'Go by itself', s.autoThrottle, 'You steer and brake') : ''}
      <h3 class="sub">Sound ${bn('শব্দ')}</h3>${slide('master', 'Everything', v.master)}${slide('sfx', 'Motor and road', v.sfx)}${slide('music', 'Radio and race music', v.music)}
      <h3 class="sub">Picture ${bn('ছবি')}</h3><div class="set wide"><div>Detail<small>Changing this loads the game again. Progress is kept.</small></div>${chips('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], ctx.quality)}</div>${toggle('autoScale', 'Smooth first', ctx.store.get('autoScale', true), 'Softens the picture when it gets slow')}${toggle('fps', 'Show frame rate', s.fps)}${full ? toggle('full', 'Full screen', !!document.fullscreenElement) : ''}
      ${ui.touch ? '' : `<h3 class="sub">Keys</h3><dl class="keys">${KEYS.map(([k, t]) => `<dt>${(k === 'Space' || k === 'Shift' ? [k] : k.split(' ')).map((c) => `<kbd>${c}</kbd>`).join('')}</dt><dd>${t}</dd>`).join('')}</dl><p class="dim" style="margin-top:10px">Gamepad: triggers for go and brake, A drifts, B boosts, Y changes camera.</p>`}
      <h3 class="sub">Progress</h3>${sure ? `<p>This wipes money, upgrades, medals and feats for good.</p><div class="foot">${btn('wipe', 'Wipe it all', 'red')}${btn('keep', 'Keep it', 'plain')}</div>` : btn('reset', 'Start from nothing', 'plain')}`;
    body.scrollTop = top; if (act && !this.el.contains(document.activeElement)) $(this.el, `[data-act="${CSS.escape(act)}"]`)?.focus({ preventScroll: true });
  },
  ask(on) { sure = on; this.draw(); $(this.el, on ? '[data-act=keep]' : '[data-act=reset]').focus({ preventScroll: true }); $(this.el, '.body').scrollTop = 1e5; },
  };
  S.settings.el.addEventListener('input', (e) => { const n = e.target, k = n.dataset?.slide; if (!k) return; const v = Number(n.value); n.style.setProperty('--v', `${((v - n.min) / (n.max - n.min)) * 100}%`); n.nextElementSibling.textContent = `${Math.round(v * 100)}%`; if (k === 'steer') game.set('steer', v); else ctx.audio?.volume?.({ [k]: v }); });

  // ------------------------------------------------------------------ results
  S.results = { el: board('results', '<div class="shade"></div><div class="board"></div>', 'Race result'),
  open() {
    const o = game.race.current?.over; if (!o) return; const d = game.races.find((r) => r.id === o.id), i = game.races.indexOf(d), next = game.races[i + 1], ord = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'][o.place], b = ['', 'প্রথম', 'দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম', 'ষষ্ঠ'][o.place], solo = o.field < 2, name = ['No medal', 'Gold', 'Silver', 'Bronze'][o.medal], nb = ['পদক নেই', 'সোনা', 'রুপা', 'ব্রোঞ্জ'][o.medal], up = o.medal !== 1 ? (o.par.findLast ? o.par.findLast((t) => t < o.time) : [...o.par].reverse().find((t) => t < o.time)) : 0;
    $(this.el, '.board').innerHTML = `<div class="top">${medal(o.medal)}<div><h2>${solo ? name : ord}${bn(solo ? nb : b)}</h2><p class="dim">${d.en}${solo ? '' : `, ${name.toLowerCase()}${o.medal && o.medal !== o.place ? ' on time' : ''}`}</p></div></div><div class="tally num"><span>Time</span><b>${clock(o.time)}</b><span>${o.record ? 'New best' : 'Best'}</span><b>${clock(o.best)}</b>${solo ? '' : `<span>Place</span><b>${o.place} of ${o.field}</b>`}<span>Prize</span><b>${taka(o.pay)}</b></div>${o.unlocked ? `<p class="notice">${next.en} ${bn(next.bn)} is open now.</p>` : up ? `<p class="dim" style="margin-top:12px">${['Gold', 'Silver', 'Bronze'][o.par.indexOf(up)]} takes ${clock(up)}.</p>` : ''}<div class="foot">${btn('restart', `Again ${bn('আবার')}`, o.medal ? 'plain' : 'red', o.medal ? '' : 'data-first')}${next && game.race.open(next.id) ? btn(`race:${next.id}`, next.en, o.medal ? 'red' : 'plain', o.medal ? 'data-first' : '') : ''}${btn('leave', 'Drive on', next && game.race.open(next.id) ? 'plain' : 'red')}</div>`;
  } };

  // ------------------------------------------------------------------ after a wreck
  S.wreck = { el: board('wreck', '<div class="board"></div>', 'Wrecked'),
  open() { const w = game.wreck; if (!w) return; $(this.el, '.board').innerHTML = `<h2>${w.race ? 'Out of shape' : 'That is a write-off'}${bn('গাড়ি শেষ')}</h2><p style="margin-top:8px">${w.race ? 'Straighten the fork and get back in the race, or have it towed.' : `The nearest garage is ${metres(w.dist)} away. They will have it like new.`}</p><div class="foot">${btn('patch', 'Hammer it straight', w.race ? 'red' : 'plain', w.race ? 'data-first' : '')}${btn('tow', `${icon('tow')}Tow, ${taka(Math.min(w.bill, game.money))}`, w.race ? 'plain' : 'red', w.race ? '' : 'data-first')}</div>`; } };

  // ------------------------------------------------------------------ photo mode
  const label = (k, name, min, max, step, v) => `<label>${name}<input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-photo="${k}" style="--v:${((v - min) / (max - min)) * 100}%"></label>`; let shot = null;
  S.photo = { el: board('photo', `<div class="drag"></div><div class="panel"><div class="sliders"></div><div class="foot">${btn('snap', `${icon('camera')}Take picture`, 'red', 'data-first')}${btn('photohide', 'Hide this', 'plain')}${btn('photodone', 'Done', 'plain')}</div></div><div class="print" hidden></div>`, 'Photo mode'),
  open() { const E = ctx.post.params.exposure; $(this.el, '.sliders').innerHTML = label('exposure', 'Light', Math.max(0.2, E * 0.4), E * 2, 0.01, E) + label('hour', 'Time of day', 5, 22, 0.1, clamp(ctx.atm.hour, 5, 22)) + label('fov', 'Lens', 14, 90, 1, game.photo.view.fov); this.hide(false); this.drop(); },
  hide(on) { $(this.el, '.panel').hidden = on; }, get hidden() { return $(this.el, '.panel').hidden; },
  /** The picture is shown on the page so it can be saved with a long press where downloads are refused. */
  snap() { ctx.debug.frame(); const url = ctx.canvas.toDataURL('image/jpeg', 0.93), p = $(this.el, '.print'); p.innerHTML = `<img alt="Your picture"><div>${ui.touch ? 'Hold the picture to save it' : 'Right-click the picture to save it'}</div><div class="foot"><a class="btn" download="sonapur-rickshaw.jpg">${icon('save')}Save</a>${btn('photodrop', 'Back', 'plain')}</div>`; $(p, 'img').src = url; $(p, 'a').href = url; p.hidden = false; $(p, 'button').focus({ preventScroll: true }); shot = url; ctx.audio?.play?.('switch', { gain: 0.7 }); },
  drop() { $(this.el, '.print').hidden = true; $(this.el, '.print').textContent = ''; shot = null; }, get showing() { return !!shot; },
  };
  S.photo.el.addEventListener('input', (e) => { const n = e.target, k = n.dataset?.photo; if (!k) return; const v = Number(n.value); n.style.setProperty('--v', `${((v - n.min) / (n.max - n.min)) * 100}%`); if (k === 'exposure') ctx.post.params.exposure = v; else if (k === 'hour') ctx.atm.setTime(v); else game.photo.set(k, v); });
  {
    const g = $(S.photo.el, '.drag'), F = new Map(); let gap = 0, still = 0;
    g.addEventListener('pointerdown', (e) => { g.setPointerCapture(e.pointerId); if (!F.size) still = 0; F.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }); gap = 0; });
    g.addEventListener('pointermove', (e) => { const f = F.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; still += Math.abs(dx) + Math.abs(dy); if (F.size === 2) { const [a, b] = [...F.values()], n = Math.hypot(a.x - b.x, a.y - b.y); if (gap) game.photo.zoom(gap / n); gap = n; game.photo.pan(-dx / 1400, dy / 1400); } else if (f.pan) game.photo.pan(-dx / 900, dy / 900); else game.photo.turn(dx * 0.006, dy * 0.005); });
    const up = (e) => { F.delete(e.pointerId); gap = 0; if (still < 6 && S.photo.hidden) S.photo.hide(false); }; g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up); g.addEventListener('contextmenu', (e) => e.preventDefault()); g.addEventListener('wheel', (e) => { e.preventDefault(); game.photo.zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  }
  return S;
}
