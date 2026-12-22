// Keyboard, mouse look, gamepad and touch, folded into one set of values.

import { clamp, damp } from './util.js';

const KEYS = {
  throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  hand: ['Space'], boost: ['ShiftLeft', 'ShiftRight', 'KeyN'], horn: ['KeyH', 'KeyQ'], lookBack: ['KeyB'],
};
const TAPS = { KeyC: 'camera', KeyR: 'recover', KeyM: 'map', Escape: 'pause', KeyP: 'pause', KeyL: 'lights', KeyG: 'garage', KeyE: 'action', Enter: 'action', KeyT: 'time', KeyJ: 'radio', KeyF: 'photo', KeyX: 'look' };

export function createInput(ctx) {
  const down = new Set();
  const input = {
    /** Live control values. steer: +1 = left, -1 = right (vehicle space, +X is left). */
    throttle: 0, brake: 0, steer: 0, hand: false, boost: false, horn: false, lookBack: false, lookX: 0, lookY: 0,
    /** Set by on-screen controls (ui): { throttle, brake, steer, hand, boost, horn }, or null. */
    touch: null,
    /** Set by tests: overrides everything when not null. */
    override: null,
    device: 'keyboard', enabled: true,
    /** Fires a named action: camera, recover, map, pause, lights, action, time, radio, photo. */
    tap(name) { ctx.events.emit('action', name); ctx.events.emit(`action:${name}`); },
    update(dt) {
      if (input.override) { Object.assign(input, { hand: false, boost: false, horn: false, brake: 0, throttle: 0, steer: 0 }, input.override); return; }
      const on = (k) => KEYS[k].some((c) => down.has(c));
      let thr = 0, brk = 0, st = 0, analog = false;
      const o = { hand: false, boost: false, horn: false, lookBack: false };
      if (input.enabled) {
        thr = on('throttle') ? 1 : 0; brk = on('brake') ? 1 : 0; st = (on('left') ? 1 : 0) - (on('right') ? 1 : 0);
        for (const k in o) o[k] = on(k);
        const pad = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected);
        if (pad) {
          const dz = (v) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), ax = dz(pad.axes[0] || 0), b = pad.buttons;
          if (ax) { st = -Math.sign(ax) * Math.abs(ax) ** 1.5; analog = true; input.device = 'gamepad'; }
          thr = Math.max(thr, b[7]?.value || 0); brk = Math.max(brk, b[6]?.value || 0);
          o.hand ||= !!b[0]?.pressed; o.boost ||= !!b[1]?.pressed || !!b[5]?.pressed; o.horn ||= !!b[10]?.pressed || !!b[2]?.pressed; o.lookBack ||= !!b[4]?.pressed;
          input.lookX = dz(pad.axes[2] || 0) || input.lookX * 0.9; input.lookY = dz(pad.axes[3] || 0) || input.lookY * 0.9;
          const edge = (i, name) => { const p = !!b[i]?.pressed; if (p && !pads[i]) input.tap(name); pads[i] = p; };
          edge(3, 'camera'); edge(8, 'recover'); edge(9, 'pause'); edge(12, 'action'); edge(13, 'lights'); edge(14, 'radio');
        }
        const t = input.touch;
        if (t) { thr = Math.max(thr, t.throttle || 0); brk = Math.max(brk, t.brake || 0); if (t.steer) { st = t.steer; analog = true; } o.hand ||= !!t.hand; o.boost ||= !!t.boost; o.horn ||= !!t.horn; }
      }
      input.throttle = thr; input.brake = brk; Object.assign(input, o);
      // Keys ramp towards full lock, quicker to centre than to turn.
      const rate = analog ? 18 : st === 0 ? 11 : Math.sign(st) !== Math.sign(input.steer) && input.steer ? 14 : 6.5;
      input.steer = clamp(damp(input.steer, st, rate, dt), -1, 1);
      if (Math.abs(input.steer) < 0.002) input.steer = 0;
    },
  };
  const pads = {};
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && e.target.type !== 'range';
  addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    input.device = 'keyboard';
    if (!e.repeat && TAPS[e.code]) input.tap(TAPS[e.code]);
    down.add(e.code);
    if (/^(Arrow|Space)/.test(e.code) && input.enabled && !/^BUTTON$/.test(e.target?.tagName)) e.preventDefault();
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => down.clear());
  document.addEventListener('visibilitychange', () => down.clear());
  // Drag on the picture to look around.
  const cv = ctx.canvas;
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button <= 2) { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; input.lookX = clamp((e.clientX - drag.x) / 260, -1.2, 1.2); input.lookY = clamp((e.clientY - drag.y) / 260, -1, 1); });
  const end = () => { drag = null; input.lookX = input.lookY = 0; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
