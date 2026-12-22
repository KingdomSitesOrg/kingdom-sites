// The interface: decides which board is up, keeps the driving display and the
// touch controls in step with the game, and turns button presses into calls on
// ctx.game. Everything it shows can also be done from code without it.

import { icon } from './art.js';
import { el, $$ } from './dom.js';
import { createChart } from './chart.js';
import { createHud } from './hud.js';
import { createScreens } from './screens.js';
import { createTouch } from './touch.js';
import { createNav } from './nav.js';

export function create(ctx) {
  const root = document.getElementById('ui'), { game, events, params, rig, camera, input } = ctx; if (!game) { console.warn('ui needs the game module'); return {}; }
  // Let the picture reach under the notch; the boards keep clear of it with env().
  const vp = document.querySelector('meta[name=viewport]'); if (vp && !/viewport-fit/.test(vp.content)) vp.content += ', viewport-fit=cover';

  const force = params.get('touch'); let touching = force ? force !== '0' : ctx.mobile, stack = [], now = null, resumeAfter = false, shiftX = 0, shiftY = 0, lock = 0, resultT = 0, fromTitle = false, started = false;
  const ui = {
    get touch() { return touching; }, get top() { return now ? S[now].el : null; }, get screen() { return now; }, get fromTitle() { return fromTitle; },
    /** A short message at the top of the picture. */
    toast: (text, opts) => hud.toast(text, opts), openGarage: () => game.openGarage(), loading: false,
    open, back, tab: (d) => S[now]?.tab?.(d), update,
  };
  ctx.ui = ui;
  const chart = createChart(ctx), tools = el(`<div class="tools"><button type="button" data-tap="pause" aria-label="Pause">${icon('pause')}</button><button type="button" data-tap="camera" aria-label="Change camera">${icon('camera')}</button><button type="button" data-tap="recover" aria-label="Back on the road">${icon('recover')}</button></div>`);
  const touch = createTouch(ctx), hud = createHud(ctx, chart, tools), S = createScreens(ctx, ui, chart), nav = createNav(ctx, ui); ui.hud = hud;
  root.append(hud.el, touch.el, ...Object.values(S).map((s) => s.el)); root.classList.toggle('touch', touching);
  // A mouse on a hybrid laptop hides the pads again, a finger brings them back.
  if (!force) addEventListener('pointerdown', (e) => { const t = e.pointerType === 'touch'; if (t !== touching && (t || e.pointerType === 'mouse') && !(ctx.mobile && !t)) { touching = t; root.classList.toggle('touch', t); } }, true);

  // ------------------------------------------------------------------ which board is up
  function base() {
    const s = game.state; if (s === 'menu') return 'title'; if (s === 'garage') return 'garage'; if (s === 'photo') return 'photo'; if (s === 'wrecked') return game.wreck?.ready ? 'wreck' : null;
    if (s === 'race' && game.race.current?.over) return resultT > 1.5 || ctx.headless && resultT > 0 ? 'results' : null; return ctx.time.paused && game.playing ? 'pause' : null;
  }
  function refresh() {
    const want = game.busy ? null : stack[stack.length - 1] || base(); if (want === now) return;
    const old = now; now = want; if (old) { S[old].el.classList.remove('on'); S[old].close?.(); }
    input.enabled = !now; if (now) { S[now].el.classList.add('on'); S[now].open?.(); if (!touching || document.documentElement.classList.contains('keys')) nav.first(S[now].el); } else { if (root.contains(document.activeElement)) document.activeElement.blur(); lock = 0.3; ctx.canvas.focus({ preventScroll: true }); }
  }
  function open(name) { if (!S[name] || stack.includes(name)) return; if (!stack.length && game.playing && !ctx.time.paused) { game.pause(true); resumeAfter = true; } stack.push(name); refresh(); }
  function back() {
    if (now === 'photo') { if (S.photo.showing) return S.photo.drop(); if (S.photo.hidden) return S.photo.hide(false); return game.exitPhoto(); }
    if (stack.length) { stack.pop(); if (!stack.length && resumeAfter) { resumeAfter = false; game.pause(false); } return refresh(); }
    if (now === 'pause') game.pause(false); else if (now === 'garage') game.closeGarage(); else if (now === 'results') game.leaveRace(); refresh();
  }
  /** Straight back to the picture. */
  const clear = () => { stack.length = 0; resumeAfter = false; };

  const click = (gain = 0.5) => ctx.audio?.play?.('select', { gain });
  const ACT = {
    drive() { clear(); game.start('free'); full(); }, resume() { clear(); game.pause(false); }, back, garage() { game.openGarage(null); }, quit() { clear(); game.quit(); }, photo() { clear(); game.pause(false); game.enterPhoto(); },
    open, pick: (id) => S.races.pick(id), race(id) { clear(); resultT = 0; game.startRace(id); full(); }, restart() { clear(); resultT = 0; game.pause(false); game.restartRace(); }, leave() { clear(); game.pause(false); game.leaveRace(); },
    tab: (id) => S.garage.set(id), repair() { if (game.repair()) S.garage.draw(true); }, up(id) { if (game.buyUpgrade(id)) S.garage.draw(true); }, body: (v) => S.garage.look('body', v), trim: (v) => S.garage.look('trim', v), art: (v) => S.garage.look('art', v), buypaint: () => S.garage.buyPaint(), horn(id) { game.buyHorn(id); S.garage.draw(true); },
    go: (id) => S.map.go(id), zoom: (f) => S.map.zoom(Number(f)), here: () => S.map.here(), unmark() { game.setWaypoint(null); S.map.list(); }, mapdone: back,
    set(key, v) { if (key === 'quality') { if (v !== ctx.quality) { game.save.write(); ctx.setQuality(v); } return; } game.set(key, v); S.settings.draw(); },
    flip(key) { if (key === 'full') { const p = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.(); Promise.resolve(p).catch(() => ui.toast('This page may not fill the screen here')).then(() => S.settings.draw()); return; } if (key === 'autoScale') ctx.store.set('autoScale', !ctx.store.get('autoScale', true)); else game.set(key, !game.settings[key]); S.settings.draw(); },
    reset: () => S.settings.ask(true), keep: () => S.settings.ask(false), wipe() { game.resetProgress(); clear(); game.quit(); ui.toast('Everything is back to the start'); },
    patch: () => game.patch(), tow: () => game.tow(), snap: () => S.photo.snap(), photohide: () => S.photo.hide(true), photodone: () => game.exitPhoto(), photodrop: () => S.photo.drop(),
  };
  /** Phones get the whole screen when driving starts, where the page is allowed to ask. */
  function full() { if (touching && document.fullscreenEnabled && !document.fullscreenElement && !ctx.headless) document.documentElement.requestFullscreen?.()?.catch?.(() => {}); }
  root.addEventListener('click', (e) => {
    const tap = e.target.closest?.('[data-tap]'); if (tap) { input.tap(tap.dataset.tap); tap.blur(); return; }
    const b = e.target.closest?.('[data-act]'); if (!b || b.disabled) return; ctx.audio?.resume?.(); click(); const [act, ...rest] = b.dataset.act.split(':'); ACT[act]?.(...rest); refresh();
  });

  // ------------------------------------------------------------------ keys and events
  events.on('action:pause', () => { if (lock > 0 || game.busy) return; if (now) { if (now !== 'title' || stack.length) back(); } else if (game.playing) { game.pause(true); refresh(); } });
  events.on('action:map', () => { if (game.busy) return; if (now === 'map') return back(); if (now === 'title' || now === 'pause' || (!now && game.playing)) open('map'); });
  events.on('game:state', (e) => { if (e.state === 'garage' || e.state === 'photo') fromTitle = e.prev === 'menu'; else if (e.state === 'menu') fromTitle = true; else fromTitle = false; stack = stack.filter(() => game.playing || e.state === 'menu'); if (e.state !== 'race') resultT = 0; });
  events.on('race:finish', () => { resultT = 0.001; }); events.on('race:ready', () => { resultT = 0; });
  events.on('money', () => { if (now) for (const p of $$(S[now].el, '.purse')) p.textContent = `৳${game.money.toLocaleString('en-IN')}`; });
  events.on('setting', (e) => { if (e.key === 'autoThrottle') touch.auto(e.value); }); touch.auto(game.settings.autoThrottle);
  events.on('ready', () => { started = true; refresh(); });

  // ------------------------------------------------------------------ the picture moves over for a side board
  function shift(real) {
    let x = 0, y = 0; const p = now && S[now].el.querySelector('.panel'); if (p && !p.hidden && now !== 'photo' && now !== 'map') { const w = p.offsetWidth, h = p.offsetHeight; if (w < innerWidth * 0.8) x = w / 2 / innerWidth; else y = h / 2 / innerHeight; } else if (now === 'wreck') y = 0.17;
    const k = ctx.headless ? 1 : 1 - Math.exp(-real * 9); shiftX += (x - shiftX) * k; shiftY += (y - shiftY) * k;
    if (Math.abs(shiftX) + Math.abs(shiftY) < 0.002) { if (camera.view?.enabled) camera.clearViewOffset(); } else camera.setViewOffset(innerWidth, innerHeight, -shiftX * innerWidth, shiftY * innerHeight, innerWidth, innerHeight);
  }

  // Tall screens stand further back so the whole rickshaw fits beside the board.
  const frameIt = () => { const a = innerWidth / innerHeight; rig.orbitRadius = 5.6 * (a < 1 ? Math.min(1.75, 0.72 / a) : a < 1.5 ? 1.12 : 1); }; frameIt(); events.on('resize', frameIt);
  const fixed = params.has('view');
  function update(dt, real) {
    if (!started && !ctx.ready) return; lock -= real; if (resultT > 0) resultT += real;
    refresh(); nav.poll(real); if (now) S[now].update?.(real);
    const play = !now && !fixed && (game.playing || game.state === 'wrecked'); hud.visible = play; touch.on = play && touching && game.playing && !(game.race.current?.over);
    root.classList.toggle('inside', rig.inside); root.classList.toggle('fromtitle', game.state === 'menu'); hud.update(dt, real); shift(real);
  }
  return ui;
}
