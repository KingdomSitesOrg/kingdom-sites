// Everything on the glass while driving. The dial and the round map move every
// frame or so; words change a dozen times a second at most, and only when they
// differ from what is already there.

import { clamp01, lerp } from '../core/util.js';
import { dial, condition, face, mood, DIAL } from './art.js';
import { arrow } from './chart.js';
import { el, $, $$, put, show, flag, taka, signed, clock, metres, bn } from './dom.js';
import { bnNum } from '../game/data.js';

const MIX = [[233, 226, 200], [243, 171, 34], [205, 38, 24], [70, 14, 10]];
const heat = (d) => { const f = clamp01(d) * 3, i = Math.min(2, Math.floor(f)), k = f - i, a = MIX[i], b = MIX[i + 1]; return `rgb(${a.map((v, n) => Math.round(lerp(v, b[n], k))).join()})`; };
const ZONES = ['front', 'rear', 'left', 'right', 'roof', 'w0', 'w1', 'w2'];
const ORD = (n) => (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function createHud(ctx, chart, tools) {
  const game = ctx.game, P = ctx.player, events = ctx.events, H = el(`<div id="hud" class="off" aria-label="Driving display">
    <div class="tl"><section class="plate fare" hidden></section><p class="say" aria-live="polite" hidden></p><section class="plate racing" hidden><div class="pos num"><span></span><small></small></div><div><div class="clock num"></div><div class="gatec num"></div></div><ol class="standing"></ol></section></div>
    <div class="tr"><div class="plate cash num"><span></span><em hidden></em></div></div>
    <div class="combo mid" aria-hidden="true"><div class="x num"></div><div class="pts num"></div><div class="lab"></div><div class="bar"><i></i></div></div>
    <div class="mini" aria-hidden="true"><canvas></canvas></div>
    <div class="br">${condition()}<div class="dial" aria-hidden="true">${dial()}<div class="kmh num"><span>0</span><small>km/h</small></div></div></div>
    <div class="mid banner" aria-live="polite"><b lang="bn"></b><span></span></div>
    <div class="mid count num" aria-live="assertive" hidden></div>
    <div class="mid hint plate" role="status"></div>
    <div class="mid paid plate" aria-live="polite"></div>
    <div class="toasts" aria-live="polite"></div>
    <div class="fps num" hidden></div></div>`);
  if (tools) $(H, '.tr').append(tools);
  const q = (s) => $(H, s), fare = q('.fare'), say = q('.say'), racing = q('.racing'), cash = q('.cash span'), gain = q('.cash em'), combo = q('.combo'), mini = q('.mini canvas'), cond = q('.cond'), needle = q('.dial-needle'), boost = q('.boost-arc'), kmh = q('.kmh span'), dialBox = q('.dial'), banner = q('.banner'), count = q('.count'), hint = q('.hint'), paid = q('.paid'), toasts = q('.toasts'), fps = q('.fps'), standing = q('.standing'), blen = Number(boost.dataset.len);
  const zone = ZONES.map((z) => $(cond, `[data-z="${z}"]`)), zoneWas = new Array(8).fill(-1);
  let slow = 0, mapT = 0, angle = -1e3, boostWas = -1, money = game.money, cashShown = money, gainT = 0, gainSum = 0, sayT = 0, bannerT = 0, countT = 0, paidT = 0, comboT = 0, hitT = 0, fareFor = null, hintKey = '', lesson = null, lessonT = 0, spun = 0;

  // ------------------------------------------------------------------ messages
  /** opts: { bn, big, head } */
  function toast(text, opts = {}) {
    const t = el(`<div class="toast plate${opts.big ? ' big' : ''}"><div></div></div>`), d = t.firstElementChild; if (opts.head) { const b = document.createElement('b'); b.textContent = opts.head; d.append(b); } d.append(text); if (opts.bn) { const s = document.createElement('span'); s.lang = 'bn'; s.textContent = ` ${opts.bn}`; d.append(s); }
    if (opts.kind) { t.dataset.kind = opts.kind; $$(toasts, `[data-kind="${opts.kind}"]`).forEach((o) => o.remove()); }
    toasts.append(t); while (toasts.children.length > 3) toasts.firstElementChild.remove(); t.until = opts.big ? 3.4 : 2.8;
  }
  const speak = (text) => { say.textContent = text; show(say, false); void say.offsetWidth; show(say, true); sayT = 3.6; };
  events.on('toast', (e) => toast(e.text, { bn: e.bn, kind: e.kind || 'note' }));
  events.on('fare:say', (e) => speak(e.text));
  events.on('settlement', (e) => { banner.children[0].textContent = e.bn; banner.children[1].textContent = e.en; flag(banner, 'on', true); bannerT = 3.2; });
  // Big notices come one at a time, after the settlement's name and the payment have gone.
  const later = [];
  const notice = (text, opts) => { later.push([text, opts]); if (later.length > 5) later.shift(); };
  events.on('place:found', (e) => notice(`${e.en}, ${e.n} of ${e.of}`, { bn: e.bn, big: true, head: e.kind === 'ramp' ? 'Ramp jumped' : 'New place' }));
  events.on('feat', (e) => notice(`${e.feat.note}. ${signed(e.feat.pay)}`, { big: true, head: e.feat.en }));
  events.on('money', (e) => { money = e.total; if (e.amount) { gainSum = gainT > 0 ? gainSum + e.amount : e.amount; gainT = 2.6; put(gain, signed(gainSum)); flag(gain, 'neg', gainSum < 0); show(gain, true); } else cashShown = money; });
  events.on('damage', () => { hitT = 0.7; flag(cond, 'hit', true); });
  events.on('combo', (e) => { if (e.score < 60) return; const [x, p, l] = combo.children; put(x, `x${e.mult}`); put(p, e.score.toLocaleString('en-IN')); put(l, e.label); flag(combo, 'lost', false); flag(combo, 'on', true); comboT = 3.4; });
  events.on('combo:end', (e) => { if (e.total < 60) { flag(combo, 'on', false); return; } const [x, p, l] = combo.children; put(x, e.lost ? 'Lost' : `+${e.total.toLocaleString('en-IN')}`); put(p, ''); put(l, e.lost ? 'Combo broken' : 'Combo'); flag(combo, 'lost', e.lost); flag(combo, 'on', true); comboT = 1.3; });
  events.on('race:count', (e) => { count.textContent = e.n ? bnNum(e.n) : 'চলো!'; count.lang = 'bn'; count.classList.toggle('go', !e.n); count.classList.remove('tick'); show(count, true); void count.offsetWidth; count.classList.add('tick'); countT = e.n ? 1.1 : 0.9; });
  events.on('race:lap', (e) => toast(e.lap === e.laps ? 'Last lap' : `Lap ${e.lap}`, { bn: e.lap === e.laps ? 'শেষ চক্কর' : `চক্কর ${bnNum(e.lap)}`, kind: 'lap' }));
  events.on('fare:pickup', () => flag(paid, 'on', false));
  events.on('fare:dropoff', (e) => {
    const line = (k, v) => (v ? `<li>${k} <b class="num${v < 0 ? ' neg' : ''}">${signed(v)}</b></li>` : '');
    paid.innerHTML = `<div class="big num">${taka(e.total)}</div><div class="d"></div><div class="dim"></div><ul>${line('Fare', e.base)}${line('On time', e.speed)}${line('Thrills', e.thrill)}${line('Knocks', e.knocks)}</ul>`;
    paid.children[1].textContent = `${e.name} paid`; paid.children[2].textContent = e.to.en; flag(paid, 'on', true); paidT = 5.2;
  });
  events.on('fare:fail', (e) => { if (e.why !== 'left') toast(e.why === 'late' ? `${e.name} ran out of time and is getting out` : `${e.name} is walking from here`, { bn: 'ভাড়া গেল', kind: 'fare' }); });
  events.on('fare:boarding', (e) => toast(`${e.name} is getting in`, { kind: 'fare' }));

  // ------------------------------------------------------------------ the fare card and race panel
  function fareCard(m) {
    if (m !== fareFor) {
      fareFor = m; if (!m) { show(fare, false); return; }
      fare.innerHTML = `${face(m.fare.female)}<div class="to"><b lang="bn"></b><span></span></div><div class="t num"></div><div class="who"></div><div class="dist num"></div><div class="bar"><i></i></div>`;
      $(fare, '.to b').textContent = m.to.bn; $(fare, '.to span').textContent = m.to.en; $(fare, '.who').textContent = `${m.name[0]}. ${m.note}`; fare.setAttribute('aria-label', `Passenger ${m.name[0]} to ${m.to.en}`); show(fare, true);
    }
    if (!m) return;
    put($(fare, '.t'), Math.ceil(m.time)); put($(fare, '.dist'), metres(game.gps.left)); $(fare, '.bar i').style.transform = `scaleX(${clamp01(m.time / m.total).toFixed(3)})`; flag(fare, 'late', m.time < 12); mood($(fare, '.face'), m.mood);
  }
  function racePanel(R) {
    const on = !!R && !R.over; show(racing, on); if (!on) return; const [n, of] = $(racing, '.pos').children, solo = R.field < 2;
    put(n, solo ? R.gate : R.place); put(of, solo ? `/${R.gates.length}` : `${ORD(R.place)}/${R.field}`); put($(racing, '.clock'), R.go ? clock(R.t) : '0:00.0');
    const left = R.gates.length - R.gate, best = game.save.data.best[R.id]; put($(racing, '.gatec'), solo ? `Gold ${clock(R.par[0])}` : `${R.laps > 1 ? `Lap ${R.lap + 1} of ${R.laps}, ` : ''}${left === 1 ? (R.lap === R.laps - 1 ? 'finish ahead' : 'last gate') : `${left} gates left`}${best && R.laps < 2 ? `, best ${clock(best)}` : ''}`);
    if (solo) { show(standing, false); return; } show(standing, true);
    const B = game.race.board; while (standing.children.length < B.length) standing.append(el('<li><b class="num"></b><i></i><span></span><em></em></li>')); while (standing.children.length > B.length) standing.lastElementChild.remove();
    for (let i = 0; i < B.length; i++) { const li = standing.children[i], b = B[i]; put(li.children[0], i + 1); const c = b.me ? game.save.data.paint.body : b.color; if (li.colour !== c) { li.colour = c; li.children[1].style.background = c; } put(li.children[2], b.name); flag(li, 'me', b.me); }
  }

  // ------------------------------------------------------------------ hints, most pressing first
  const key = (k, touchText) => (ctx.ui.touch ? touchText : `<kbd>${k}</kbd>`);
  const LESSONS = [
    { id: 'go', text: () => (ctx.ui.touch ? 'Right thumb to go, left thumb to steer' : `${key('W')} to go, ${key('A')} ${key('D')} to steer`), done: () => P.kmh > 60 },
    { id: 'drift', text: () => (ctx.ui.touch ? 'Hold Drift in a bend, Boost on the straight' : `${key('Space')} to drift, ${key('Shift')} for boost`), done: () => P.boosting || P.drifting },
    { id: 'fare', text: () => 'Stop beside anyone under a marigold light.', done: () => game.state === 'fare' },
  ];
  events.on('game:state', (e) => { if (e.state === 'free' && !game.save.data.seen.lessons && !lesson) { lesson = 0; lessonT = 0; } if (e.state !== 'race') { show(count, false); countT = 0; } });
  function hints() {
    const s = game.state, R = game.race.current; let id = '', text = '', warn = false;
    if (!game.playing || ctx.time.paused || game.busy) id = '';
    else if (P.flipped > 0.6) { id = 'flip'; warn = true; text = ctx.ui.touch ? 'Upside down. Press recover to get back on the road' : `Press ${key('R')} to get back on the road`; }
    else if (P.submerged > 0.4) { id = 'wet'; warn = true; text = 'That is the river, not the road'; }
    else if (s === 'race' && R && !R.over && R.missed) { id = 'gate'; warn = true; text = `You missed a gate. ${ctx.ui.touch ? 'Go back' : `Go back, or press ${key('R')}`}`; }
    else if (s === 'race' && R && !R.over && R.wrong > 0.8) { id = 'wrong'; warn = true; text = `Wrong way ${bn('উল্টো পথ')}`; }
    else if (s === 'free' && game.nearGarage) { id = 'garage'; text = ctx.ui.touch ? `Stop here for the garage ${bn('গ্যারেজ')}` : `Stop here, or press ${key('E')}, for the garage`; }
    else if (s === 'free' && game.fares.near && P.kmh > 8) { id = `near${game.fares.near.seed}`; text = `Stop beside ${game.fares.near.name[0]}`; }
    else if (s === 'fare' && game.mission?.close) { id = 'close'; text = 'Stop here to let them out'; }
    else if (lesson !== null && s !== 'race') {
      const l = LESSONS[lesson]; if (!l) { lesson = null; game.save.data.seen.lessons = 1; game.save.touch(); } else { id = `lesson${lesson}`; text = l.text(); if (l.done() || lessonT > 14) { lesson++; lessonT = 0; } }
    }
    if (paidT > 0) id = ''; // the payment stands in the same place
    if (id !== hintKey) { hintKey = id; if (id) { hint.innerHTML = `<div>${text}</div>`; flag(hint, 'warn', warn); } flag(hint, 'on', !!id); }
  }

  // ------------------------------------------------------------------ the round map: up is ahead
  let size = 0; const resize = () => { const c = mini.clientWidth; if (!c) return; const d = Math.min(2, Math.max(1.5, devicePixelRatio || 1)); size = c; mini.width = mini.height = Math.round(c * d); };
  ctx.events.on('resize', () => { size = 0; });
  const view = { x0: 0, x1: 0, z0: 0, z1: 0 };
  function drawMini() {
    if (size !== mini.clientWidth) resize(); if (!size) return;
    const g = mini.getContext('2d'), d = mini.width / size, R = size / 2, x = P.pos.x, z = P.pos.z, range = lerp(130, 290, clamp01(P.kmh / 200)) * (size < 120 ? 0.85 : 1), px = R / range, a = spun;
    // The player sits a little below the middle, so more road ahead is shown.
    const oy = R * 0.24, reach = range * 1.3, ca = Math.cos(a), sa = Math.sin(a); view.x0 = x - reach; view.x1 = x + reach; view.z0 = z - reach; view.z1 = z + reach;
    g.setTransform(1, 0, 0, 1, 0, 0); g.setTransform(d * px * ca, d * px * sa, -d * px * sa, d * px * ca, d * (R - (x * ca - z * sa) * px), d * (R + oy - (x * sa + z * ca) * px));
    chart.draw(g, view, px, 'dark');
    const gp = game.gps, T = game.target, Rc = game.race.current;
    if (gp.points.length > 1) chart.trail(g, gp.points, Math.min(gp.points.length - 1, gp.index), px, 5, '#ff5a3c', '#fff3d8', x, z);
    else if (Rc && !Rc.over) { const c = Rc.course; g.beginPath(); for (let s = 0; s <= 340; s += 10) { const p = c.at(Rc.s + s, 0, tmp); if (s) g.lineTo(p.x, p.z); else g.moveTo(p.x, p.z); } g.lineCap = 'round'; g.strokeStyle = '#fff3d8'; g.lineWidth = 8 / px; g.stroke(); g.strokeStyle = '#ff5a3c'; g.lineWidth = 5 / px; g.stroke(); }
    g.setTransform(d, 0, 0, d, 0, 0);
    const at = (wx, wz) => { const dx = (wx - x) * px, dz = (wz - z) * px; tmp2.x = R + dx * ca - dz * sa; tmp2.y = R + oy + dx * sa + dz * ca; return tmp2; };
    const dot = (wx, wz, r, fill, edge) => { const p = at(wx, wz), ex = p.x - R, ey = p.y - R; if (ex * ex + ey * ey > (R - 3) ** 2) return; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.8; g.strokeStyle = edge; g.stroke(); };
    for (const p of game.places) if (p.garage) { const s = at(p.x, p.z), ex = s.x - R, ey = s.y - R; if (ex * ex + ey * ey < (R - 6) ** 2) { g.beginPath(); g.roundRect(s.x - 6, s.y - 6, 12, 12, 3); g.fillStyle = '#1a7391'; g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#fff3d8'; g.stroke(); } }
    if (game.state === 'free') for (const f of game.waiting) dot(f.x, f.z, 5, '#f3ab22', '#3a2203');
    for (const r of game.rivals) dot(r.pos.x, r.pos.z, 4.5, r.paint.body, '#fff3d8');
    if (T) { const p = at(T.x, T.z); let ex = p.x - R, ey = p.y - R; const m = Math.hypot(ex, ey), k = m > R - 9 ? (R - 9) / m : 1; g.beginPath(); g.arc(R + ex * k, R + ey * k, 6.5, 0, 7); g.fillStyle = '#c2261a'; g.fill(); g.lineWidth = 2.4; g.strokeStyle = '#fff'; g.stroke(); }
    // North on the rim.
    const nx = R + Math.sin(a) * (R - 11), ny = R - Math.cos(a) * (R - 11); g.beginPath(); g.arc(nx, ny, 8.5, 0, 7); g.fillStyle = '#052a1f'; g.fill(); g.fillStyle = '#f7edd3'; g.font = '700 13px "Baloo Da 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx, ny + 1);
    arrow(g, R, R + oy, 0, size < 120 ? 7.5 : 9.5);
  }
  const tmp = {}, tmp2 = { x: 0, y: 0 };

  return {
    el: H, toast,
    /** Hides everything at once (menus, photo mode). */
    set visible(on) { flag(H, 'off', !on); }, get visible() { return !H.classList.contains('off'); },
    update(dt, real) {
      // Messages keep their own time so they still go away when the game is held.
      for (const t of [...toasts.children]) { t.until -= real; if (t.until < 0) t.remove(); else if (t.until < 0.3) t.classList.add('out'); }
      if (bannerT > 0 && (bannerT -= real) <= 0) flag(banner, 'on', false); if (sayT > 0 && (sayT -= real) <= 0) show(say, false); if (paidT > 0 && (paidT -= real) <= 0) flag(paid, 'on', false); if (countT > 0 && (countT -= real) <= 0) show(count, false); if (hitT > 0 && (hitT -= real) <= 0) flag(cond, 'hit', false);
      if (later.length && bannerT <= 0 && paidT <= 0 && this.visible && !$(toasts, '.big')) toast(...later.shift());
      if (gainT > 0 && (gainT -= real) <= 0) show(gain, false);
      if (cashShown !== money) { const d = money - cashShown; cashShown = Math.abs(d) < 2 ? money : cashShown + d * Math.min(1, real * 7); } put(cash, taka(cashShown));
      if (comboT > 0) { comboT -= dt; combo.lastElementChild.firstElementChild.style.transform = `scaleX(${clamp01(game.combo.t / 3.2).toFixed(2)})`; if (comboT <= 0) flag(combo, 'on', false); }
      if (lesson !== null && game.state === 'free' && !ctx.time.paused) lessonT += dt;
      if (!this.visible) return;
      const v = Math.min(DIAL.max, P.kmh), want = DIAL.from + ((DIAL.to - DIAL.from) * v) / DIAL.max + (v > 140 ? Math.sin(ctx.time.t * 53) * 0.5 : 0); if (Math.abs(want - angle) > 0.15) { angle = want; needle.style.transform = `rotate(${want.toFixed(1)}deg)`; }
      if (Math.abs(P.boost - boostWas) > 0.006) { boostWas = P.boost; boost.setAttribute('stroke-dashoffset', (blen * (1 - boostWas)).toFixed(1)); } flag(dialBox, 'boosting', P.boosting);
      const turn = P.heading - Math.PI; // heading 0 looks south (+z), which the map draws downwards
      spun = turn; if ((mapT -= real) <= 0) { mapT = ctx.mobile || ctx.q.mobile ? 0.05 : 0.033; drawMini(); }
      if ((slow -= real) > 0) return; slow = 0.08;
      put(kmh, Math.round(P.kmh)); fareCard(game.state === 'fare' ? game.mission : null); racePanel(game.state === 'race' || game.state === 'wrecked' ? game.race.current : null); hints();
      const D = P.damage; for (let i = 0; i < 8; i++) { const d = Math.round((i < 5 ? D[ZONES[i]] : D.wheels[i - 5]) * 24) / 24; if (d !== zoneWas[i]) { zoneWas[i] = d; zone[i].style.fill = heat(d); } } flag(cond, 'ok', D.total < 0.03);
      show(fps, game.settings.fps); if (game.settings.fps) put(fps, `${Math.round(ctx.fps || 0)} fps, ${Math.round((ctx.post.scale || 1) * 100)}%`);
    },
  };
}
