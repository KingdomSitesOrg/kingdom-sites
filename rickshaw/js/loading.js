// The picture behind the loading bar: a misty tree line over the embankment
// road, painted on a canvas before the 3D engine has even downloaded. The small
// rickshaw drives along the road as loading advances (--p, set by main.js).
(() => {
  const cv = document.getElementById('load-art');
  if (!cv) return;
  let s = 7;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
  const HAZE = [214, 217, 214], NEAR = [38, 58, 34];
  function paint() {
    s = 7;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, g = cv.getContext('2d');
    cv.width = W * dpr; cv.height = H * dpr; g.scale(dpr, dpr);
    const U = Math.max(Math.min(H, W * 1.1), 420) / 900, road = H * 0.80, hz = road - 66 * U;
    let sky = g.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#aebdc6'); sky.addColorStop(0.55, '#d3d7d4'); sky.addColorStop(1, '#ecdfca');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const sx = W * 0.70, sy = hz - 210 * U; // a soft sun in the haze
    for (const [r, a] of [[420, 0.20], [210, 0.24], [92, 0.30], [44, 0.75]]) { const q = g.createRadialGradient(sx, sy, 0, sx, sy, r * U); q.addColorStop(0, `rgba(255,240,208,${a})`); q.addColorStop(r < 50 ? 0.9 : 0.4, `rgba(255,238,205,${a * (r < 50 ? 0.9 : 0.5)})`); q.addColorStop(1, 'rgba(255,238,205,0)'); g.fillStyle = q; g.fillRect(0, 0, W, hz); }

    const crown = (x, y, r) => { for (let i = 0; i < 16; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r * 0.75, q = r * (0.22 + R() * 0.26); g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.72, q, q * 0.82, R() * 3, 0, 6.3); g.fill(); } };
    const tree = (x, y, h) => { g.lineWidth = h * 0.045; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * h * 0.1, y - h * 0.4, x + (R() - 0.5) * h * 0.12, y - h * 0.62); g.stroke(); crown(x, y - h * 0.72, h * 0.34); if (R() < 0.6) crown(x + (R() - 0.5) * h * 0.4, y - h * 0.52, h * 0.22); };
    const palm = (x, y, h) => {
      const lean = (R() - 0.5) * h * 0.22, tx = x + lean, ty = y - h; g.lineWidth = Math.max(1.2, h * 0.026); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.2, y - h * 0.55, tx, ty); g.stroke();
      for (let i = 0; i < 15; i++) { // fronds with hanging leaflets
        const a = -3.5 + (i / 14) * 3.85 + R() * 0.12, L = h * (0.30 + R() * 0.08), ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.72 + L * 0.30, cx = tx + Math.cos(a) * L * 0.62, cy = ty + Math.sin(a) * L * 0.92;
        g.lineWidth = Math.max(0.7, h * 0.006); g.beginPath();
        for (let t = 0.12; t <= 1; t += 0.055) { const u = 1 - t, px = u * u * tx + 2 * u * t * cx + t * t * ex, py = u * u * ty + 2 * u * t * cy + t * t * ey, l = L * 0.24 * Math.sin(Math.min(1, t * 1.15) * 2.7 + 0.25); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l * 0.5, py + l * 0.75); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l * 0.9, py + l * 0.28); }
        g.stroke();
      }
    };
    const bamboo = (x, y, h) => {
      for (let i = 0; i < 34; i++) {
        const b = x + (R() - 0.5) * h * 0.30, k = (b - x) / h * 2.2 + (R() - 0.5) * 0.5, hh = h * (0.62 + R() * 0.42), tx = b + k * h * 0.55, ty = y - hh; g.lineWidth = Math.max(0.8, h * 0.008);
        g.beginPath(); g.moveTo(b, y); g.quadraticCurveTo(b + k * h * 0.08, y - hh * 0.98, tx, ty + Math.abs(k) * h * 0.26); g.stroke();
        for (let j = 0; j < 15; j++) { const t = 0.42 + R() * 0.58, u = 1 - t, px = u * u * b + 2 * u * t * (b + k * h * 0.08) + t * t * tx, py = u * u * y + 2 * u * t * (y - hh * 0.98) + t * t * (ty + Math.abs(k) * h * 0.26), l = h * (0.035 + R() * 0.05), a = 1.1 + (R() - 0.5) * 1.5 + k * 0.5; g.beginPath(); g.ellipse(px + Math.cos(a) * l * 0.5, py + Math.sin(a) * l * 0.5, l * 0.6, l * 0.11, a, 0, 6.3); g.fill(); }
      }
    };
    const hut = (x, y, w) => { const h = w * 0.42; g.fillRect(x, y - h, w, h); g.beginPath(); g.moveTo(x - w * 0.09, y - h); g.lineTo(x + w * 0.16, y - h * 1.75); g.lineTo(x + w * 0.84, y - h * 1.75); g.lineTo(x + w * 1.09, y - h); g.fill(); };

    for (let k = 0; k < 5; k++) { // five depths of village, far to near
      const t = k / 4, col = mix(HAZE, NEAR, 0.13 + 0.62 * t * t + 0.1 * t), y = hz + 8 * U * k, z = (0.32 + 0.80 * t) * U;
      g.fillStyle = g.strokeStyle = css(col); g.lineCap = 'round';
      const open = k === 4; // the nearest row leaves the middle clear
      for (let x = -80 * z; x < W + 80 * z; x += (54 + R() * 78) * z * (k < 2 ? 0.75 : 1.25)) {
        if (open && x > W * 0.24 && x < W * 0.80) continue;
        const r = R();
        if (r < 0.52) tree(x, y, (150 + R() * 120) * z); else if (r < 0.74 && !(H < 520 && k > 2 && x < W * 0.45)) palm(x, y, (220 + R() * 130) * z); else if (r < 0.90) bamboo(x, y, (210 + R() * 110) * z); else if (k > 1) hut(x, y, (110 + R() * 60) * z); else tree(x, y, (120 + R() * 90) * z);
      }
      g.fillRect(0, y - 2, W, H);
      const mist = g.createLinearGradient(0, y - 130 * z, 0, y + 6); mist.addColorStop(0, 'rgba(226,224,213,0)'); mist.addColorStop(1, `rgba(226,224,213,${0.60 - 0.42 * t})`); g.fillStyle = mist; g.fillRect(0, y - 130 * z, W, 130 * z + 8);
    }
    const f = g.createLinearGradient(0, hz + 30 * U, 0, road); f.addColorStop(0, '#a9a877'); f.addColorStop(0.35, '#c3ab45'); f.addColorStop(0.7, '#8c9a55'); f.addColorStop(1, '#6d7f45');
    g.fillStyle = f; g.fillRect(0, hz + 34 * U, W, road - hz); // mustard, then paddy, up to the road
    for (let i = 0; i < 1500; i++) { const v = R(), y = hz + 36 * U + v * (road - hz - 38 * U); g.fillStyle = R() < 0.5 ? 'rgba(236,206,70,.55)' : 'rgba(70,92,46,.45)'; g.fillRect(R() * W, y, 1 + v * 2.4, 1 + v * 2.6); }
    g.fillStyle = '#cfc3a8'; g.fillRect(0, road - 6 * U, W, 40 * U); g.fillStyle = '#b4b0a5'; g.fillRect(0, road + 3 * U, W, 22 * U);
    for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.6 ? 'rgba(222,188,108,.8)' : 'rgba(150,118,62,.55)'; const x = (Math.floor(R() * 5) + R() * 0.5) * W / 5; g.save(); g.translate(x, road + (R() - 0.2) * 16 * U); g.rotate((R() - 0.5) * 1.2); g.fillRect(0, 0, 9 + R() * 12, 1.2); g.restore(); } // straw left out to dry
    for (let x = 30 * U; x < W; x += 128 * U) { g.fillStyle = '#e9e6dc'; g.fillRect(x, road - 34 * U, 9 * U, 38 * U); g.fillStyle = 'rgba(90,80,60,.30)'; g.fillRect(x + 6 * U, road - 34 * U, 3 * U, 38 * U); }
    const e = g.createLinearGradient(0, road + 25 * U, 0, H); e.addColorStop(0, '#1d5136'); e.addColorStop(0.06, '#0d4630'); e.addColorStop(1, '#062a1d'); g.fillStyle = e; g.fillRect(0, road + 25 * U, W, H);
    cv.parentNode.style.setProperty('--road', `${road + 15 * U}px`); cv.parentNode.style.setProperty('--u', U.toFixed(3));
  }
  paint();
  const again = () => { if (!document.body.classList.contains('ready')) paint(); };
  addEventListener('resize', again);
})();
