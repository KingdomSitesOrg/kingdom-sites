// Moving about the menus without a mouse: arrow keys, or the pad's stick and
// cross, go to the nearest control in that direction.

const FOCUS = 'button:not([disabled]), input, [tabindex="0"]';

export function createNav(ctx, ui) {
  const list = (root) => [...root.querySelectorAll(FOCUS)].filter((n) => n.offsetParent !== null && !n.closest('[hidden]'));
  function first(root) { const n = root.querySelector('[data-first]:not([disabled])') || list(root)[0]; n?.focus({ preventScroll: true }); }
  function move(dx, dy) {
    const root = ui.top; if (!root) return; const now = document.activeElement, all = list(root); if (!all.includes(now)) return first(root);
    const a = now.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bd = 1e9;
    for (const n of all) {
      if (n === now) continue; const b = n.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      // Distance between edges along the way, and how far off to the side it lies.
      const along = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom), fwd = dx ? (bx - ax) * dx : (by - ay) * dy; if (fwd <= 4 || along < -Math.min(dx ? a.width : a.height, dx ? b.width : b.height) * 0.6) continue;
      const off = dx ? Math.max(0, b.top - a.bottom + 4, a.top - b.bottom + 4) : Math.max(0, b.left - a.right + 4, a.left - b.right + 4), mid = dx ? Math.abs(by - ay) : Math.abs(bx - ax), d = Math.max(0, along) + off * 3 + mid * 0.25; if (d < bd) { bd = d; best = n; }
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); ctx.audio?.play?.('select', { gain: 0.25 }); }
  }
  addEventListener('keydown', (e) => {
    if (!ui.top) return; const k = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!k) return;
    if (k[0] && e.target.type === 'range') return; e.preventDefault(); document.documentElement.classList.add('keys'); move(...k);
  }, true);
  // Keep Tab inside the open board.
  addEventListener('keydown', (e) => { if (e.key !== 'Tab' || !ui.top) return; const all = list(ui.top); if (!all.length) return; const i = all.indexOf(document.activeElement), n = e.shiftKey ? (i <= 0 ? all.length - 1 : i - 1) : i < 0 || i === all.length - 1 ? 0 : i + 1; e.preventDefault(); all[n].focus(); }, true);

  const was = {}; let wait = 0, lock = 0;
  return {
    first, move,
    /** Reads the pad while a board is open; driving controls are off then. */
    poll(real) {
      lock -= real; if (!ui.top) { lock = 0.3; return; } const pad = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected); if (!pad) return;
      const b = (i) => !!pad.buttons[i]?.pressed, edge = (i) => { const p = b(i), r = p && !was[i] && lock <= 0; was[i] = p; return r; }, x = pad.axes[0] || 0, y = pad.axes[1] || 0, dx = b(15) || x > 0.6 ? 1 : b(14) || x < -0.6 ? -1 : 0, dy = b(13) || y > 0.6 ? 1 : b(12) || y < -0.6 ? -1 : 0;
      wait -= real; if (!dx && !dy) wait = 0; else if (wait <= 0) { wait = wait === 0 ? 0.34 : 0.13; const f = document.activeElement; if (dx && f?.type === 'range') { f.stepUp(dx * 4); f.dispatchEvent(new Event('input', { bubbles: true })); } else move(dx, dx ? 0 : dy); }
      if (edge(0)) document.activeElement?.click?.(); if (edge(1) || edge(9)) ui.back(); if (edge(4)) ui.tab(-1); if (edge(5)) ui.tab(1);
    },
  };
}
