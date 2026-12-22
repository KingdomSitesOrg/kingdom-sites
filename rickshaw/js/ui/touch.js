// On-screen controls for phones and tablets. Each finger is followed on its
// own: the left thumb steers from wherever it lands, the right thumb can slide
// between pedals and buttons without lifting.

import { clamp } from '../core/util.js';
import { icon } from './art.js';
import { el, $, $$ } from './dom.js';

const SLACK = 13; // pixels a button reaches beyond its edge

export function createTouch(ctx) {
  const root = el(`<div id="touch">
    <div class="zone steer" aria-label="Steering"><div class="pad"><div class="grip"></div></div></div>
    <div class="zone acts" aria-label="Pedals"></div>
    <div class="tb stop t-stop" data-b="brake"><b>Brake</b></div><div class="tb go t-go" data-b="throttle"><b>Go</b></div>
    <div class="tb t-hand" data-b="hand">${icon('drift')}Drift</div><div class="tb t-boost" data-b="boost">${icon('boost')}Boost</div><div class="tb t-horn" data-b="horn">${icon('horn')}</div></div>`);
  const steerZone = $(root, '.steer'), acts = $(root, '.acts'), pad = $(root, '.pad'), grip = $(root, '.grip'), buttons = $$(root, '.tb').map((node) => ({ node, id: node.dataset.b, box: null, n: 0 }));
  const T = { throttle: 0, brake: 0, steer: 0, hand: false, boost: false, horn: false }, fingers = new Map(); let wheel = null, on = false, reach = 60;

  const measure = () => { for (const b of buttons) { const r = b.node.getBoundingClientRect(); b.box = r.width ? r : null; } reach = (pad.offsetWidth - grip.offsetWidth) / 2 || 60; };
  const hit = (x, y) => { let best = null, bd = SLACK; for (const b of buttons) { if (!b.box) continue; const dx = Math.max(b.box.left - x, 0, x - b.box.right), dy = Math.max(b.box.top - y, 0, y - b.box.bottom), d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = b; } } return best; };
  function apply() {
    for (const b of buttons) b.n = 0; let gas = false;
    for (const f of fingers.values()) if (f.b) { f.b.n++; if (f.gas) gas = true; }
    for (const b of buttons) { const d = b.n > 0; if (b.down !== d) { b.down = d; b.node.classList.toggle('down', d); if (d) navigator.vibrate?.(8); } }
    const is = (id) => buttons.some((b) => b.id === id && b.n > 0);
    // A thumb that slid from the pedal up to drift or boost keeps its foot down.
    T.brake = is('brake') ? 1 : 0; T.hand = is('hand'); T.boost = is('boost'); T.horn = is('horn'); T.throttle = is('throttle') || T.boost || gas ? 1 : 0;
  }
  const hold = (f, x, y) => { const b = hit(x, y); if (b === f.b) return; if (b && b.id === 'throttle') f.gas = true; else if (!b || b.id === 'brake' || b.id === 'horn') f.gas = false; f.b = b; apply(); };
  acts.addEventListener('pointerdown', (e) => { e.preventDefault(); acts.setPointerCapture(e.pointerId); const f = { b: null, gas: false }; fingers.set(e.pointerId, f); ctx.input.device = 'touch'; ctx.audio?.resume?.(); hold(f, e.clientX, e.clientY); });
  acts.addEventListener('pointermove', (e) => { const f = fingers.get(e.pointerId); if (f) hold(f, e.clientX, e.clientY); });
  const lift = (e) => { if (fingers.delete(e.pointerId)) apply(); }; acts.addEventListener('pointerup', lift); acts.addEventListener('pointercancel', lift); acts.addEventListener('lostpointercapture', lift);

  steerZone.addEventListener('pointerdown', (e) => {
    if (wheel) return; e.preventDefault(); steerZone.setPointerCapture(e.pointerId); ctx.audio?.resume?.();
    // The pad comes to the thumb, as far as the edge of the screen allows.
    pad.style.transform = ''; const r = pad.getBoundingClientRect(), z = steerZone.getBoundingClientRect(), cx = clamp(e.clientX, z.left + r.width / 2 + 4, Math.max(z.right - r.width / 2, z.left + r.width / 2 + 5)), cy = clamp(e.clientY, z.top + r.height / 2, z.bottom - r.height / 2 - 4);
    wheel = { id: e.pointerId, x: Math.abs(e.clientX - cx) > 10 ? cx : e.clientX }; pad.style.transform = `translate(${cx - (r.left + r.width / 2)}px, ${cy - (r.top + r.height / 2)}px)`; turn(e.clientX);
  });
  function turn(x) { const d = clamp((x - wheel.x) / reach, -1, 1); grip.style.transform = `translateX(${(d * reach).toFixed(1)}px) rotate(${(d * 70).toFixed(0)}deg)`; const a = Math.abs(d); T.steer = a < 0.05 ? 0 : -Math.sign(d) * ((a - 0.05) / 0.95) ** 1.35; }
  steerZone.addEventListener('pointermove', (e) => { if (wheel?.id === e.pointerId) turn(e.clientX); });
  const drop = (e) => { if (e && wheel?.id !== e.pointerId) return; wheel = null; T.steer = 0; grip.style.transform = ''; pad.style.transform = ''; }; steerZone.addEventListener('pointerup', drop); steerZone.addEventListener('pointercancel', drop); steerZone.addEventListener('lostpointercapture', drop);
  // A finger on the picture itself looks around.
  const cv = ctx.canvas; let look = null;
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' || look) return; look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointermove', (e) => { if (look?.id !== e.pointerId) return; ctx.input.lookX = clamp((e.clientX - look.x) / 170, -1.2, 1.2); ctx.input.lookY = clamp((e.clientY - look.y) / 170, -1, 1); });
  const back = (e) => { if (look?.id === e.pointerId) { look = null; ctx.input.lookX = ctx.input.lookY = 0; } }; cv.addEventListener('pointerup', back); cv.addEventListener('pointercancel', back);
  // iOS still starts gestures and double-tap zoom on anything it is allowed to.
  for (const n of [steerZone, acts]) for (const t of ['touchstart', 'touchmove', 'touchend']) n.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  ctx.events.on('resize', () => requestAnimationFrame(measure));

  return {
    el: root, state: T, measure,
    /** Shows or hides the controls; hiding lets go of everything. */
    set on(v) { if (v === on) return; on = v; root.classList.toggle('on', v); if (v) measure(); else { fingers.clear(); drop(); apply(); } ctx.input.touch = v ? T : null; },
    get on() { return on; },
    auto(v) { root.classList.toggle('auto', v); if (on) measure(); },
  };
}
