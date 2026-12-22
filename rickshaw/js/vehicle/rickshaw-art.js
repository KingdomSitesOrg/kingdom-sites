// The painted side of the rickshaw. One atlas holds every panel: a colour
// canvas (rickshaw art, lettering, vinyl, wear) and a height canvas (pressed
// swages, badges, stitching) that a small shader turns into a normal map.

import * as THREE from 'three';
import { makeRng, TAU } from '../core/util.js';

export const BANGLA = '"Noto Sans Bengali","Hind Siliguri","Kohinoor Bangla","Bangla Sangam MN","Nirmala UI","Shonar Bangla","Vrinda","FreeSans",sans-serif';

// name: [width m, height m, pixels per metre]
const REGIONS = {
  nose: [2.1, 0.52, 430], tubL: [0.74, 0.54, 660], tubR: [0.74, 0.54, 660], rear: [1.27, 0.54, 660], speed: [0.17, 0.1, 1100], hood: [1.06, 0.7, 620],
  canopy: [1.36, 2.3, 250], liner: [1.3, 2.2, 260], valance: [0.4, 0.075, 1000], brow: [0.84, 0.125, 980], lid: [0.40, 0.50, 1060], wall: [1.0, 0.46, 560],
  mat: [0.5, 0.5, 420], back: [1.0, 0.46, 520], cushion: [1.0, 0.44, 400], plate: [0.36, 0.115, 900], flap: [0.2, 0.22, 700], box: [0.5, 0.36, 460],
  white: [0.03, 0.03, 500], body: [0.05, 0.05, 500], dark: [0.05, 0.05, 500], trim: [0.05, 0.05, 500], vinyl: [0.05, 0.05, 500],
};
const S_REF = 500, H_RANGE = 0.018, GUTTER = 5; // heights are stored so that slopes come out right at any region scale

export function createArt(ctx, first) {
  const size = ctx.q.texScale >= 1 ? 2048 : 1024;
  // Shelf packing, shrinking everything a little until it fits.
  let k = size / 2048, rects;
  for (; ; k *= 0.96) {
    rects = {}; let x = 0, y = 0, row = 0, ok = true;
    for (const [n, [w, h, s]] of Object.entries(REGIONS).sort((a, b) => b[1][1] * b[1][2] - a[1][1] * a[1][2])) {
      const pw = Math.ceil(w * s * k), ph = Math.ceil(h * s * k);
      if (x + pw + GUTTER * 2 > size) { x = 0; y += row; row = 0; }
      if (y + ph + GUTTER * 2 > size) { ok = false; break; }
      rects[n] = { x: x + GUTTER, y: y + GUTTER, pw, ph, w, h, s: s * k }; x += pw + GUTTER * 2; row = Math.max(row, ph + GUTTER * 2);
    }
    if (ok) break;
  }
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const cc = make(), hc = make(), g = cc.getContext('2d'), r = hc.getContext('2d');
  const map = new THREE.CanvasTexture(cc);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = ctx.q.aniso; map.channel = 1;

  /** Runs draw(g, w, h) with g in metres, y down, clipped to the region plus its gutter. */
  const into = (c, name, draw) => {
    const R = rects[name];
    c.save(); c.beginPath(); c.rect(R.x - GUTTER + 1, R.y - GUTTER + 1, R.pw + GUTTER * 2 - 2, R.ph + GUTTER * 2 - 2); c.clip();
    c.translate(R.x, R.y); c.scale(R.pw / R.w, R.ph / R.h); draw(c, R.w, R.h, R); c.restore();
  };
  const flood = (c, col) => { c.fillStyle = col; c.fillRect(-1, -1, 6, 6); };

  const art = {
    map, normalMap: null, size,
    region: (name) => { const R = rects[name]; return { uv: (u, v) => [(R.x + u * R.pw) / size, 1 - (R.y + (1 - v) * R.ph) / size], w: R.w, h: R.h }; },
    solid: (name) => { const R = rects[name]; return [(R.x + R.pw / 2) / size, 1 - (R.y + R.ph / 2) / size]; },
    paint(style) { paintAll(style, into, flood, g); map.needsUpdate = true; },
  };
  g.fillStyle = '#0f6b48'; g.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(128,128,128)'; r.fillRect(0, 0, size, size);
  reliefAll(into, r, rects);
  art.paint(first);
  art.normalMap = heightToNormal(ctx, hc, size);
  art.normalMap.channel = 1;
  return art;
}

/** Blurs the height canvas slightly and stores normal.xy, cavity and height. */
function heightToNormal(ctx, canvas, size) {
  const src = new THREE.CanvasTexture(canvas); src.generateMipmaps = false; src.minFilter = THREE.LinearFilter;
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: ctx.q.aniso });
  const m = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tH: { value: src }, uT: { value: 1 / size }, uK: { value: H_RANGE * S_REF } },
    vertexShader: 'in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tH; uniform float uT, uK;
      float H(vec2 uv,float r){ float s=0.,w=0.; for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){ float k=exp(-float(x*x+y*y)*.32); s+=k*texture(tH,uv+vec2(x,y)*uT*r).r; w+=k; } return s/w; }
      void main(){ float e=1.; vec2 d=vec2(H(vUv+vec2(uT*e,0.),1.)-H(vUv-vec2(uT*e,0.),1.),H(vUv+vec2(0.,uT*e),1.)-H(vUv-vec2(0.,uT*e),1.));
        float h=H(vUv,1.), wide=H(vUv,3.2); vec3 n=normalize(vec3(-d*uK,1.)); o=vec4(n*.5+.5,clamp(.5+(wide-h)*7.,0.,1.)); }`,
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(geo, m), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), R = ctx.renderer, prev = R.getRenderTarget(), auto = R.autoClear;
  quad.frustumCulled = false; sc.add(quad); R.autoClear = false; R.setRenderTarget(rt); R.render(sc, cam); R.setRenderTarget(prev); R.autoClear = auto;
  m.dispose(); geo.dispose(); src.dispose(); canvas.width = canvas.height = 1; // the height canvas is not needed again
  return rt.texture;
}

// ------------------------------------------------------------------ pressed steel, stitching, ribs
function reliefAll(into, r, rects) {
  const draw = (name, fn) => into(r, name, (c, w, h, R) => {
    const val = (A) => { const v = Math.round(Math.max(0, Math.min(255, 128 + (A / H_RANGE) * 128 * (R.s / S_REF)))); return `rgb(${v},${v},${v})`; };
    c.lineCap = c.lineJoin = 'round';
    /** Rounded bead along the current path: several strokes, narrow ones higher. */
    const bead = (A, wd) => { for (let i = 0; i < 5; i++) { const t = (i + 1) / 5; c.strokeStyle = val(A * Math.sin((t * Math.PI) / 2)); c.lineWidth = wd * (1 - i * 0.19); c.stroke(); } };
    fn(c, w, h, val, bead);
  });
  const rr = (c, x, y, w, h, q) => { c.beginPath(); c.roundRect(x, y, w, h, q); };
  const arch = (c, x, y, w, h) => { c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h * 0.3); c.bezierCurveTo(x - w / 2, y - h, x + w / 2, y - h, x + w / 2, y - h * 0.3); c.lineTo(x + w / 2, y); c.closePath(); };

  draw('nose', (c, w, h, val, bead) => {
    // Two long pressed lines sweeping round the nose, a raised centre shield, rows of rivets.
    c.beginPath(); c.moveTo(-0.1, h * 0.17); c.bezierCurveTo(w * 0.25, h * 0.17, w * 0.38, h * 0.30, w * 0.5, h * 0.30); c.bezierCurveTo(w * 0.62, h * 0.30, w * 0.75, h * 0.17, w + 0.1, h * 0.17); bead(0.0055, 0.022);
    c.beginPath(); c.moveTo(-0.1, h * 0.78); c.lineTo(w * 0.34, h * 0.78); bead(0.0045, 0.018); c.beginPath(); c.moveTo(w + 0.1, h * 0.78); c.lineTo(w * 0.66, h * 0.78); bead(0.0045, 0.018);
    c.beginPath(); c.moveTo(-0.1, h * 0.985); c.lineTo(w + 0.1, h * 0.985); bead(0.004, 0.02);
    for (const s of [0, 1]) { rr(c, s ? w - 0.62 : 0.10, h * 0.30, 0.52, h * 0.38, 0.05); bead(0.004, 0.016); }
    for (let x = 0.03; x < w; x += 0.098) { c.beginPath(); c.arc(x, h * 0.05, 0.006, 0, TAU); c.fillStyle = val(0.0022); c.fill(); }
  });
  for (const n of ['tubL', 'tubR']) draw(n, (c, w, h, val, bead) => { rr(c, 0.06, 0.045, w - 0.12, 0.215, 0.05); bead(0.0045, 0.016); c.beginPath(); c.moveTo(-0.1, 0.01); c.lineTo(w + 0.1, 0.01); bead(0.004, 0.02); c.beginPath(); c.moveTo(-0.1, h - 0.012); c.lineTo(w + 0.1, h - 0.012); bead(0.004, 0.018); });
  draw('rear', (c, w, h, val, bead) => { rr(c, 0.225, 0.04, w - 0.45, h - 0.215, 0.03); bead(0.0045, 0.016); c.beginPath(); c.moveTo(-0.1, 0.012); c.lineTo(w + 0.1, 0.012); bead(0.004, 0.02); c.beginPath(); c.moveTo(-0.1, h - 0.02); c.lineTo(w + 0.1, h - 0.02); bead(0.004, 0.02); });
  draw('hood', (c, w, h, val, bead) => {
    // Vinyl over a frame: broad creases and double stitching.
    const rnd = makeRng(41);
    for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, a = rnd.gauss() * 0.5 + (x < w / 2 ? 1.2 : 1.9), l = rnd.range(0.05, 0.2); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 0.012, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); bead(rnd.range(-0.0018, 0.002), rnd.range(0.012, 0.03)); }
    rr(c, 0.03, 0.03, w - 0.06, h - 0.06, 0.05); bead(0.003, 0.012); c.setLineDash([0.006, 0.005]); c.strokeStyle = val(-0.0016); c.lineWidth = 0.0025; rr(c, 0.045, 0.045, w - 0.09, h - 0.09, 0.04); c.stroke(); c.setLineDash([]);
  });
  draw('canopy', (c, w, h, val, bead) => {
    const rnd = makeRng(17);
    for (let i = 0; i < 60; i++) { const x = rnd() * w, y = rnd() * h, l = rnd.range(0.1, 0.4); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * 0.5, y + rnd.range(-0.03, 0.03), x + l, y + rnd.range(-0.03, 0.03)); bead(rnd.range(-0.0045, 0.005), rnd.range(0.02, 0.05)); }
    for (const y of [0.04, h * 0.27, h * 0.56, h * 0.88]) { c.beginPath(); c.moveTo(-0.1, y); c.lineTo(w + 0.1, y); bead(0.0045, 0.02); }
  });
  draw('liner', (c, w, h, val, bead) => { for (let i = 0; i <= 5; i++) { c.beginPath(); c.moveTo((i * w) / 5, -0.1); c.lineTo((i * w) / 5, h + 0.1); bead(-0.003, 0.016); } });
  draw('valance', (c, w, h, val, bead) => { c.beginPath(); c.moveTo(-0.1, 0.008); c.lineTo(w + 0.1, 0.008); bead(0.002, 0.008); });
  draw('brow', (c, w, h, val, bead) => { rr(c, 0.012, 0.012, w - 0.024, h - 0.024, 0.02); bead(0.003, 0.01); });
  draw('lid', (c, w, h, val, bead) => {
    // Raised panel, oval badge with three leaning blades, the name, key lock pad.
    c.fillStyle = val(0.0028); c.beginPath(); c.moveTo(0.055, 0.035); c.lineTo(w - 0.075, 0.035); c.quadraticCurveTo(w - 0.05, 0.04, w - 0.045, 0.07); c.lineTo(w - 0.03, h - 0.09); c.quadraticCurveTo(w - 0.03, h - 0.045, w - 0.07, h - 0.045); c.lineTo(0.06, h - 0.045); c.quadraticCurveTo(0.03, h - 0.045, 0.03, h - 0.08); c.lineTo(0.03, 0.07); c.quadraticCurveTo(0.03, 0.035, 0.055, 0.035); c.closePath(); c.fill(); bead(0.0042, 0.011);
    c.save(); c.translate(w * 0.46, 0.13); c.beginPath(); c.ellipse(0, 0, 0.082, 0.045, 0, 0, TAU); bead(0.0068, 0.0085);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-0.045 + i * 0.012, -0.012 + i * 0.013); c.quadraticCurveTo(0.0, 0.006 + i * 0.011, 0.055 - i * 0.004, -0.006 + i * 0.014); bead(0.0062, 0.007); } c.restore();
    c.font = '700 0.0476px "Arial","Helvetica Neue","FreeSans",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.save(); c.translate(w * 0.47, 0.225); c.scale(1.02, 1); for (let i = 0; i < 4; i++) { c.lineWidth = 0.007 * (1 - i * 0.28); c.strokeStyle = val(0.0032 + i * 0.0011); c.strokeText('SONAPUR', 0, 0); } c.fillStyle = val(0.0066); c.fillText('SONAPUR', 0, 0); c.restore();
    c.beginPath(); c.moveTo(0.06, 0.41); c.bezierCurveTo(0.10, 0.33, 0.13, 0.37, 0.19, 0.372); c.bezierCurveTo(0.26, 0.37, 0.29, 0.33, 0.33, 0.41); bead(0.0055, 0.0075);
    for (const [x, y] of [[0.045, 0.02], [w - 0.06, 0.02]]) { c.beginPath(); c.arc(x, y, 0.004, 0, TAU); c.fillStyle = val(-0.002); c.fill(); }
  });
  draw('wall', (c, w, h, val, bead) => {
    c.beginPath(); c.moveTo(-0.1, 0.045); c.lineTo(w + 0.1, 0.045); bead(0.005, 0.02);
    for (let i = 0; i < 7; i++) { const x = 0.08 + i * 0.14; c.fillStyle = val(-0.0045); arch(c, x, 0.17, 0.095, 0.085); c.fill(); arch(c, x, 0.17, 0.095, 0.085); bead(0.0035, 0.008); }
    c.beginPath(); c.moveTo(-0.1, 0.235); c.lineTo(w + 0.1, 0.235); bead(0.005, 0.02); for (const x of [0.12, 0.88]) { rr(c, x - 0.08, 0.27, 0.16, 0.13, 0.02); bead(-0.004, 0.012); }
  });
  draw('mat', (c, w, h, val, bead) => { for (let i = 0; i < 25; i++) { c.beginPath(); c.moveTo(-0.1, 0.01 + i * 0.02); c.lineTo(w + 0.1, 0.01 + i * 0.02); bead(0.0036, 0.011); } });
  const buttons = (c, w, h, val, bead, nx, ny) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx - (j % 2); i++) {
      const x = ((i + 0.5 + (j % 2) * 0.5) * w) / nx, y = ((j + 0.5) * h) / ny;
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + (dx * w) / nx / 2, y + (dy * h) / ny); bead(-0.0042, 0.02); }
      c.beginPath(); c.arc(x, y, 0.017, 0, TAU); c.fillStyle = val(-0.0075); c.fill(); c.beginPath(); c.arc(x, y, 0.0085, 0, TAU); c.fillStyle = val(-0.002); c.fill();
    }
  };
  draw('back', (c, w, h, val, bead) => buttons(c, w, h, val, bead, 7, 4));
  draw('cushion', (c, w, h, val, bead) => { for (let i = 1; i < 10; i++) { c.beginPath(); c.moveTo((i * w) / 10, -0.05); c.lineTo((i * w) / 10, h + 0.05); bead(-0.0045, 0.02); } });
  draw('plate', (c, w, h, val, bead) => { rr(c, 0.006, 0.006, w - 0.012, h - 0.012, 0.012); bead(0.002, 0.005); });
  draw('flap', (c, w, h, val, bead) => { for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(0.02 + i * 0.032, 0.15); c.lineTo(0.02 + i * 0.032, h); bead(0.002, 0.01); } });
  draw('speed', (c, w, h, val) => { speedLetters(c, w, h, val(-0.004)); });
  draw('box', (c, w, h, val, bead) => { rr(c, 0.05, 0.05, w - 0.1, h - 0.1, 0.04); bead(0.0045, 0.016); });
  void rects;
}

/** SPEED cut through the shock cover, in square stencil letters. */
function speedLetters(c, w, h, col) {
  c.save(); c.translate(w * 0.5, h * 0.5); c.strokeStyle = col; c.lineWidth = 0.0075; c.lineJoin = 'round'; c.lineCap = 'butt'; c.transform(1, 0, -0.18, 1, 0, 0);
  const W = 0.021, H = 0.026, P = {
    S: [[[W, -H], [0, -H], [0, 0], [W, 0], [W, H], [0, H]]], P: [[[0, H], [0, -H], [W, -H], [W, 0.002], [0.006, 0.002]]],
    E: [[[W, -H], [0, -H]], [[0, 0], [W, 0]], [[W, H], [0, H]], [[0, -H], [0, H]]], D: [[[0, H], [0, -H], [W * 0.7, -H], [W, -H * 0.6], [W, H * 0.6], [W * 0.7, H], [0, H]]],
  };
  [...'SPEED'].forEach((ch, i) => { for (const line of P[ch]) { c.beginPath(); line.forEach(([x, y], k) => (k ? c.lineTo(x - 0.0735 + i * 0.0315, y) : c.moveTo(x - 0.0735 + i * 0.0315, y))); c.stroke(); } });
  c.restore();
}

// ------------------------------------------------------------------ colour
const shade = (hex, k) => { const c = new THREE.Color(hex), h = {}; c.getHSL(h, THREE.SRGBColorSpace); c.setHSL(h.h, h.s * (k > 1 ? 0.92 : 1.04), Math.max(0, Math.min(1, h.l * k)), THREE.SRGBColorSpace); return `#${c.getHexString()}`; };

function paintAll(style, into, flood, g) {
  const { body, trim, art } = style, rnd = makeRng(2743), dark = shade(body, 0.62), light = shade(body, 1.35), cream = '#e9dcb4', red = '#b3261c', gold = '#d9a127';
  const rr = (c, x, y, w, h, q) => { c.beginPath(); c.roundRect(x, y, w, h, q); };
  const text = (c, s, x, y, px, fill, line, weight = 700, max) => {
    c.save(); c.translate(x, y); c.scale(0.01, 0.01); c.font = `${weight} ${px * 100}px ${BANGLA}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const w = c.measureText(s).width / 100; if (max && w > max) c.scale(max / w, 1);
    if (line) { c.lineWidth = px * 24; c.strokeStyle = line; c.strokeText(s, 0, 0); } c.fillStyle = fill; c.fillText(s, 0, 0); c.restore();
  };
  /** Small chips, scuffs and runs of dirt, always the same ones. */
  const wear = (c, w, h, n, tone = [dark, '#7f8d80', '#3a2f22'], a = 0.3) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() ** 0.6 * h, l = rnd() ** 3 * 0.07 + 0.004, an = rnd() * TAU;
      c.globalAlpha = a * rnd.range(0.3, 1); c.strokeStyle = tone[Math.floor(rnd() * tone.length)]; c.lineWidth = rnd.range(0.0006, 0.002); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(an) * l * 0.6, y + Math.sin(an) * l * 0.4, x + Math.cos(an) * l, y + Math.sin(an) * l); c.stroke();
      if (i % 5 === 0) { c.fillStyle = c.strokeStyle; c.beginPath(); c.ellipse(x, y, rnd.range(0.001, 0.004), rnd.range(0.001, 0.003), an, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
  };
  const solid = (n, col) => into(g, n, (c) => flood(c, col));
  solid('white', '#ffffff'); solid('body', body); solid('dark', dark); solid('trim', trim); solid('vinyl', '#7c1717');

  // Flowers and scrolls used all over.
  const flower = (c, x, y, s, a = '#c8322b', b = '#f0b9a8', mid = gold, n = 6) => {
    c.save(); c.translate(x, y); c.rotate(rnd() * 1.2);
    for (let ringI = 0; ringI < 2; ringI++) for (let i = 0; i < n; i++) { c.save(); c.rotate(((i + ringI * 0.5) / n) * TAU); c.fillStyle = ringI ? b : a; c.strokeStyle = '#2a1210'; c.lineWidth = s * 0.05; c.beginPath(); const q = s * (ringI ? 0.62 : 1); c.moveTo(0, 0); c.bezierCurveTo(q * 0.55, -q * 0.3, q * 0.42, -q * 0.95, 0, -q); c.bezierCurveTo(-q * 0.42, -q * 0.95, -q * 0.55, -q * 0.3, 0, 0); c.fill(); if (!ringI) c.stroke(); c.restore(); }
    c.fillStyle = mid; c.beginPath(); c.arc(0, 0, s * 0.2, 0, TAU); c.fill(); c.restore();
  };
  const leaf = (c, x, y, a, s, col = '#2f7d3a') => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 0.5, -s * 0.38, s, 0); c.quadraticCurveTo(s * 0.5, s * 0.38, 0, 0); c.fill(); c.strokeStyle = 'rgba(255,240,170,.7)'; c.lineWidth = s * 0.05; c.beginPath(); c.moveTo(s * 0.08, 0); c.lineTo(s * 0.85, 0); c.stroke(); c.restore(); };
  const scroll = (c, x, y, s, dir, col) => { c.save(); c.translate(x, y); c.scale(dir * s, s); c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = 0.09; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(0.6, -0.7, 1.5, -0.6, 1.5, 0.05); c.bezierCurveTo(1.5, 0.5, 0.85, 0.5, 0.88, 0.1); c.stroke(); c.beginPath(); c.moveTo(0.55, -0.42); c.quadraticCurveTo(0.7, -0.95, 1.15, -0.95); c.stroke(); c.restore(); leaf(c, x + dir * s * 1.4, y - s * 0.35, dir > 0 ? -0.7 : Math.PI + 0.7, s * 0.7); };
  const lotus = (c, x, y, s) => { c.save(); c.translate(x, y); const P = [[1.25, '#d96a8c'], [0.85, '#e995ab'], [0.45, '#f4c3cb'], [0, '#fae3e0']]; for (const [a, col] of P) for (const d of a ? [-1, 1] : [1]) { c.save(); c.rotate(d * a * 0.95); c.fillStyle = col; c.strokeStyle = '#6d1b36'; c.lineWidth = s * 0.045; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 0.42, -s * 0.35, s * 0.26, -s * 0.9, 0, -s * 1.15); c.bezierCurveTo(-s * 0.26, -s * 0.9, -s * 0.42, -s * 0.35, 0, 0); c.fill(); c.stroke(); c.restore(); } for (const d of [-1, 1]) { c.fillStyle = '#2c7a45'; c.beginPath(); c.ellipse(d * s * 0.95, s * 0.12, s * 0.62, s * 0.16, 0, 0, TAU); c.fill(); } c.restore(); };
  const palm = (c, x, y, h, lean = 0.1) => {
    c.save(); c.translate(x, y); c.strokeStyle = '#3d2a1b'; c.lineWidth = h * 0.05; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(lean * h * 0.2, -h * 0.5, lean * h, -h); c.stroke(); c.translate(lean * h, -h);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU, l = h * (0.42 + 0.1 * Math.sin(i * 3)); c.strokeStyle = i % 3 ? '#1f5a2c' : '#3f8038'; c.lineWidth = h * 0.035; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a) * l * 0.6, Math.sin(a) * l * 0.35 - h * 0.12, Math.cos(a) * l, Math.sin(a) * l * 0.5 + h * 0.08); c.stroke(); }
    c.fillStyle = '#7a4a20'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc((i - 1.5) * h * 0.035, h * 0.03, h * 0.028, 0, TAU); c.fill(); } c.restore();
  };
  const hut = (c, x, y, s, roof = '#8a6a34') => { c.fillStyle = '#a07848'; c.fillRect(x - s * 0.5, y - s * 0.42, s, s * 0.42); c.fillStyle = '#4a2f1c'; c.fillRect(x - s * 0.1, y - s * 0.32, s * 0.18, s * 0.32); c.fillStyle = roof; c.strokeStyle = '#3a2814'; c.lineWidth = s * 0.03; c.beginPath(); c.moveTo(x - s * 0.7, y - s * 0.36); c.quadraticCurveTo(x - s * 0.25, y - s * 0.75, x, y - s * 0.92); c.quadraticCurveTo(x + s * 0.25, y - s * 0.75, x + s * 0.7, y - s * 0.36); c.closePath(); c.fill(); c.stroke(); };
  const river = (c, x, y, w, h) => {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y);
    const sky = c.createLinearGradient(0, 0, 0, h * 0.55); sky.addColorStop(0, '#3c6f9c'); sky.addColorStop(0.45, '#e0a45c'); sky.addColorStop(1, '#f3cf7c'); c.fillStyle = sky; c.fillRect(0, 0, w, h * 0.56);
    const sx = w * 0.62, sy = h * 0.40; const gl = c.createRadialGradient(sx, sy, 0, sx, sy, h * 0.42); gl.addColorStop(0, 'rgba(255,240,180,.95)'); gl.addColorStop(0.25, 'rgba(250,190,90,.55)'); gl.addColorStop(1, 'rgba(250,160,70,0)'); c.fillStyle = gl; c.fillRect(0, 0, w, h * 0.6); c.fillStyle = '#d2421f'; c.beginPath(); c.arc(sx, sy, h * 0.095, 0, TAU); c.fill();
    for (let i = 0; i < 7; i++) { c.strokeStyle = `rgba(255,${200 + i * 6},${150 + i * 8},.5)`; c.lineWidth = h * 0.018; c.beginPath(); const yy = h * (0.08 + 0.045 * i); c.moveTo(rnd() * w * 0.6, yy); c.quadraticCurveTo(w * 0.5, yy - h * 0.03, w * (0.6 + rnd() * 0.4), yy); c.stroke(); }
    c.fillStyle = '#2f5a3b'; c.beginPath(); c.moveTo(0, h * 0.56); for (let i = 0; i <= 26; i++) c.lineTo((i / 26) * w, h * (0.5 - 0.05 * Math.abs(Math.sin(i * 1.9)) - (i < 9 ? 0.05 : 0))); c.lineTo(w, h * 0.56); c.fill();
    const wat = c.createLinearGradient(0, h * 0.54, 0, h); wat.addColorStop(0, '#d58f4c'); wat.addColorStop(0.35, '#3f86a3'); wat.addColorStop(1, '#1d5474'); c.fillStyle = wat; c.fillRect(0, h * 0.54, w, h);
    for (let i = 0; i < 70; i++) { const yy = h * (0.56 + 0.42 * rnd()), near = Math.abs(rnd.gauss()) * w * 0.12; c.strokeStyle = i % 2 ? 'rgba(255,214,130,.6)' : 'rgba(210,235,240,.4)'; c.lineWidth = h * 0.007; const xx = i % 2 ? sx - near + rnd() * near * 2 : rnd() * w; c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + w * rnd.range(0.02, 0.07), yy); c.stroke(); }
    c.fillStyle = '#4d7a34'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.6); c.quadraticCurveTo(w * 0.22, h * 0.6, w * 0.34, h * 0.78); c.quadraticCurveTo(w * 0.36, h * 0.92, w * 0.22, h); c.fill(); c.strokeStyle = '#86a84a'; c.lineWidth = h * 0.012; c.stroke();
    hut(c, w * 0.12, h * 0.70, h * 0.32); hut(c, w * 0.235, h * 0.76, h * 0.24, '#a3834a'); palm(c, w * 0.045, h * 0.72, h * 0.52, 0.16); palm(c, w * 0.30, h * 0.80, h * 0.46, -0.12); palm(c, w * 0.93, h * 0.62, h * 0.30, -0.2);
    // Country boat with a patched sail.
    const bx = w * 0.60, by = h * 0.76, b = h * 0.30; c.fillStyle = '#b8402b'; c.strokeStyle = '#3a160c'; c.lineWidth = h * 0.012; c.beginPath(); c.moveTo(bx - b * 0.06, by - b * 0.06); c.lineTo(bx - b * 0.06, by - b * 1.5); c.quadraticCurveTo(bx + b * 0.95, by - b * 1.0, bx + b * 0.8, by - b * 0.12); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#e8b24a'; c.fillRect(bx + b * 0.12, by - b * 0.85, b * 0.26, b * 0.24); c.fillStyle = '#2f2013'; c.beginPath(); c.moveTo(bx - b * 1.35, by - b * 0.34); c.quadraticCurveTo(bx, by + b * 0.42, bx + b * 1.35, by - b * 0.42); c.quadraticCurveTo(bx, by + b * 0.12, bx - b * 1.35, by - b * 0.34); c.fill(); c.fillStyle = '#c39a55'; c.beginPath(); c.ellipse(bx - b * 0.45, by - b * 0.1, b * 0.36, b * 0.18, 0, Math.PI, 0); c.fill();
    c.strokeStyle = '#24160f'; c.lineWidth = h * 0.02; c.beginPath(); c.moveTo(bx - b * 0.95, by - b * 0.18); c.lineTo(bx - b * 0.95, by - b * 0.62); c.stroke(); c.fillStyle = '#24160f'; c.beginPath(); c.arc(bx - b * 0.95, by - b * 0.72, b * 0.09, 0, TAU); c.fill();
    c.strokeStyle = '#2a1c1a'; c.lineWidth = h * 0.01; for (let i = 0; i < 6; i++) { const X = w * (0.36 + 0.055 * i), Y = h * (0.14 + 0.03 * Math.sin(i * 2.2)); c.beginPath(); c.moveTo(X - h * 0.035, Y); c.quadraticCurveTo(X - h * 0.012, Y - h * 0.025, X, Y); c.quadraticCurveTo(X + h * 0.012, Y - h * 0.025, X + h * 0.035, Y); c.stroke(); }
    lotus(c, w * 0.44, h * 0.93, h * 0.09); lotus(c, w * 0.84, h * 0.94, h * 0.11); c.restore();
  };
  const peacock = (c, x, y, s, dir) => {
    c.save(); c.translate(x, y); c.scale(dir * s, s);
    // Tail sweeping back, eyes in rows.
    for (let i = 0; i < 22; i++) { const t = i / 21, a = 2.55 + t * 0.95, l = 1.15 + 0.25 * Math.sin(t * Math.PI); c.strokeStyle = i % 2 ? '#1c6b4c' : '#2f8d4f'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.12, 0.02); c.quadraticCurveTo(Math.cos(a) * l * 0.5, Math.sin(-a) * -l * 0.1 + 0.08, Math.cos(a) * l, -Math.sin(a) * l * 0.9 + 0.55); c.stroke(); }
    for (let row = 0; row < 3; row++) for (let i = 0; i < 8 - row; i++) { const t = (i + 0.5) / (8 - row), a = 2.55 + t * 0.95, l = (1.12 - row * 0.25) + 0.22 * Math.sin(t * Math.PI), X = Math.cos(a) * l, Y = -Math.sin(a) * l * 0.9 + 0.55; for (const [q, col] of [[0.085, '#c9952c'], [0.062, '#2a8a6c'], [0.038, '#1a3f8c']]) { c.fillStyle = col; c.beginPath(); c.ellipse(X, Y, q, q * 0.8, a, 0, TAU); c.fill(); } }
    c.fillStyle = '#1b4fa0'; c.strokeStyle = '#0b1f45'; c.lineWidth = 0.022; c.beginPath(); c.moveTo(-0.3, 0.02); c.bezierCurveTo(-0.1, 0.30, 0.28, 0.24, 0.27, -0.06); c.bezierCurveTo(0.26, -0.28, 0.16, -0.36, 0.25, -0.60); c.bezierCurveTo(0.28, -0.70, 0.42, -0.70, 0.43, -0.59); c.lineTo(0.52, -0.55); c.lineTo(0.42, -0.52); c.bezierCurveTo(0.38, -0.34, 0.50, -0.16, 0.42, 0.06); c.bezierCurveTo(0.34, 0.36, -0.10, 0.44, -0.3, 0.02); c.fill(); c.stroke();
    c.fillStyle = '#d38a2b'; c.beginPath(); c.ellipse(-0.05, 0.08, 0.2, 0.1, 0.3, 0, TAU); c.fill(); c.strokeStyle = '#6a3b12'; c.lineWidth = 0.012; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(-0.1 + i * 0.05, 0.06, 0.07, 0.4, 2); c.stroke(); }
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0.365, -0.60, 0.022, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(0.37, -0.60, 0.011, 0, TAU); c.fill();
    c.strokeStyle = '#1b4fa0'; c.lineWidth = 0.014; for (let i = 0; i < 4; i++) { const a = -1.9 + i * 0.28; c.beginPath(); c.moveTo(0.33, -0.68); c.lineTo(0.33 + Math.cos(a) * 0.15, -0.68 + Math.sin(a) * 0.15); c.stroke(); c.fillStyle = '#c9952c'; c.beginPath(); c.arc(0.33 + Math.cos(a) * 0.16, -0.68 + Math.sin(a) * 0.16, 0.018, 0, TAU); c.fill(); }
    c.strokeStyle = '#6a4a20'; c.lineWidth = 0.028; for (const X of [0.05, 0.16]) { c.beginPath(); c.moveTo(X, 0.28); c.lineTo(X + 0.02, 0.5); c.lineTo(X + 0.1, 0.52); c.stroke(); } c.restore();
  };
  const frame = (c, x, y, w, h, a, b) => { // painted frame with a dotted scallop
    rr(c, x, y, w, h, 0.022); c.strokeStyle = a; c.lineWidth = 0.018; c.stroke(); rr(c, x, y, w, h, 0.022); c.strokeStyle = b; c.lineWidth = 0.006; c.stroke();
    c.fillStyle = b; const dots = (n, f) => { for (let i = 0; i <= n; i++) { const [X, Y] = f(i / n); c.beginPath(); c.arc(X, Y, 0.0058, 0, TAU); c.fill(); } };
    const nx = Math.round(w / 0.03), ny = Math.round(h / 0.03), q = 0.016; dots(nx, (t) => [x + t * w, y - q]); dots(nx, (t) => [x + t * w, y + h + q]); dots(ny, (t) => [x - q, y + t * h]); dots(ny, (t) => [x + w + q, y + t * h]);
  };
  const theme = ['river', 'peacock', 'flowers', 'plain'].includes(art) ? art : 'river', plain = theme === 'plain';
  const bouquet = (c, x, y, w, h) => { rr(c, x, y, w, h, 0.02); c.fillStyle = '#132c4a'; c.fill(); for (let i = 0; i < 26; i++) leaf(c, x + rnd() * w, y + rnd() * h, rnd() * TAU, h * 0.22, i % 2 ? '#3a8a44' : '#235f35'); const n = 11; for (let i = 0; i < n; i++) flower(c, x + w * (0.08 + (0.84 * i) / (n - 1)), y + h * (0.5 + 0.26 * Math.sin(i * 2.1)), h * (0.15 + 0.05 * (i % 3)), ['#c8322b', '#dfa42c', '#d8d2c0', '#c65a86'][i % 4], ['#f0a898', '#f6dc8a', '#fff8e6', '#f1b6cb'][i % 4]); };
  const picture = (c, x, y, w, h, kind) => { if (kind === 'flowers') bouquet(c, x, y, w, h); else if (kind === 'peacock') { const s = c.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, '#e3b25c'); s.addColorStop(0.6, '#e9d49a'); s.addColorStop(1, '#5a8b3c'); c.fillStyle = s; c.fillRect(x, y, w, h); peacock(c, x + w * 0.36, y + h * 0.52, h * 0.55, -1); if (w > 0.6) peacock(c, x + w * 0.64, y + h * 0.52, h * 0.55, 1); lotus(c, x + w * 0.5, y + h * 0.92, h * 0.2); flower(c, x + w * 0.06, y + h * 0.82, h * 0.1); flower(c, x + w * 0.94, y + h * 0.82, h * 0.1); } else river(c, x, y, w, h); };

  into(g, 'nose', (c, w, h) => {
    flood(c, body); const y = h * 0.235;
    c.strokeStyle = trim; c.lineWidth = 0.007; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.25, y, w * 0.38, y + h * 0.13, w * 0.5, y + h * 0.13); c.bezierCurveTo(w * 0.62, y + h * 0.13, w * 0.75, y, w, y); c.stroke(); c.strokeStyle = red; c.lineWidth = 0.0035; c.translate(0, 0.012); c.stroke(); c.translate(0, -0.012);
    if (!plain) for (const d of [-1, 1]) { const x = w / 2 + d * 0.84; lotus(c, x, h * 0.58, 0.055); scroll(c, x + 0.08, h * 0.56, 0.055, 1, trim); scroll(c, x - 0.08, h * 0.56, 0.055, -1, trim); }
    wear(c, w, h, 420); const d = c.createLinearGradient(0, h * 0.55, 0, h); d.addColorStop(0, 'rgba(120,100,70,0)'); d.addColorStop(1, 'rgba(120,100,70,.35)'); c.fillStyle = d; c.fillRect(0, 0, w, h);
  });
  for (const [n, dir] of [['tubL', 1], ['tubR', -1]]) into(g, n, (c, w, h) => {
    flood(c, body); const x = 0.06, y = 0.045, W = w - 0.12, H = 0.215;
    if (!plain) { rr(c, x + 0.012, y + 0.012, W - 0.024, H - 0.024, 0.04); c.save(); c.clip(); const kind = theme === 'river' ? 'peacock' : theme === 'peacock' ? 'river' : 'flowers';
      if (kind === 'peacock') { const s = c.createLinearGradient(0, y, 0, y + H); s.addColorStop(0, '#c4532d'); s.addColorStop(0.5, '#e6b659'); s.addColorStop(1, '#4e7d35'); c.fillStyle = s; c.fillRect(x, y, W, H); peacock(c, x + W * (dir > 0 ? 0.42 : 0.58), y + H * 0.55, H * 0.55, dir); for (let i = 0; i < 4; i++) flower(c, x + W * (dir > 0 ? 0.66 + i * 0.09 : 0.34 - i * 0.09), y + H * (0.45 + 0.3 * (i % 2)), H * 0.17, ['#c8322b', '#d8d2c0', '#c65a86', '#dfa42c'][i], '#f6dfc0'); } else picture(c, x, y, W, H, kind);
      c.restore(); frame(c, x + 0.012, y + 0.012, W - 0.024, H - 0.024, red, trim); }
    wear(c, w, h, 260);
  });
  into(g, 'rear', (c, w, h) => {
    flood(c, body); const x = 0.245, y = 0.058, W = w - 0.49, H = h - 0.25;
    if (plain) { c.strokeStyle = trim; c.lineWidth = 0.008; rr(c, x, y, W, H, 0.02); c.stroke(); text(c, 'সোনাপুর এক্সপ্রেস', w / 2, y + H / 2, 0.085, trim, '#1a120c', 700, W * 0.85); } else { picture(c, x, y, W, H, theme); frame(c, x, y, W, H, red, trim); }
    text(c, 'ধীরে চলুন, নিরাপদে থাকুন', w / 2, h - 0.136, 0.046, cream, '#1a120c', 700, 0.52);
    for (const d of [-1, 1]) { flower(c, w / 2 + d * 0.32, h - 0.136, 0.026, red, '#f0c9a8'); leaf(c, w / 2 + d * 0.34, h - 0.136, d > 0 ? 0.2 : Math.PI - 0.2, 0.05); }
    wear(c, w, h, 260); const d = c.createLinearGradient(0, h * 0.5, 0, h); d.addColorStop(0, 'rgba(125,105,75,0)'); d.addColorStop(1, 'rgba(125,105,75,.42)'); c.fillStyle = d; c.fillRect(0, 0, w, h);
  });
  into(g, 'hood', (c, w, h) => {
    // Rexine back of the hood. The window sits in the upper half (see the body shape).
    flood(c, dark); rr(c, 0.03, 0.03, w - 0.06, h - 0.06, 0.05); c.fillStyle = shade(body, 0.8); c.fill();
    c.strokeStyle = trim; c.lineWidth = 0.007; rr(c, 0.055, 0.055, w - 0.11, h - 0.11, 0.035); c.stroke(); c.strokeStyle = red; c.lineWidth = 0.004; rr(c, 0.067, 0.067, w - 0.134, h - 0.134, 0.03); c.stroke();
    const ty = h * 0.735;
    rr(c, 0.14, ty - 0.068, w - 0.28, 0.136, 0.03); c.fillStyle = '#8f1d18'; c.fill(); c.strokeStyle = trim; c.lineWidth = 0.007; c.stroke();
    text(c, 'মা-বাবার দোয়া', w / 2, ty + 0.004, 0.105, '#f1dfae', '#2a0c08', 700, w * 0.62);
    if (!plain) { for (const d of [-1, 1]) { flower(c, w / 2 + d * 0.40, ty, 0.052, '#d9a127', '#f3e2a0', red); leaf(c, w / 2 + d * 0.355, ty + 0.02, d > 0 ? Math.PI - 0.5 : 0.5, 0.05); lotus(c, w / 2 + d * 0.405, h * 0.42, 0.055); scroll(c, w / 2 + d * 0.405, h * 0.21, 0.045, d, trim); scroll(c, w / 2 + d * 0.405, h * 0.56, 0.04, -d, trim); } scroll(c, w / 2 + 0.03, h - 0.105, 0.045, 1, trim); scroll(c, w / 2 - 0.03, h - 0.105, 0.045, -1, trim); flower(c, w / 2, h - 0.108, 0.026); }
    wear(c, w, h, 300, [shade(body, 0.45), '#8d9a86', '#574a36'], 0.32);
  });
  into(g, 'canopy', (c, w, h) => {
    flood(c, shade(body, 0.86)); const b = 0.1;
    c.fillStyle = shade(body, 0.7); c.fillRect(0, 0, b, h); c.fillRect(w - b, 0, b, h);
    c.strokeStyle = trim; c.lineWidth = 0.01; for (const x of [b, w - b]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let i = 0; i < 15; i++) for (const x of [b / 2, w - b / 2]) { const y = 0.08 + i * 0.153; if (i % 2) flower(c, x, y, 0.034, i % 4 === 1 ? red : '#d8d2c0', '#f0c9a8'); else { leaf(c, x, y, -Math.PI / 2, 0.05); leaf(c, x, y, Math.PI / 2, 0.05); } }
    if (!plain) { c.save(); c.translate(w / 2, h * 0.42); for (let i = 0; i < 16; i++) { c.save(); c.rotate((i / 16) * TAU); c.fillStyle = i % 2 ? trim : red; c.beginPath(); c.moveTo(-0.028, -0.10); c.lineTo(0, -0.30); c.lineTo(0.028, -0.10); c.fill(); c.restore(); } c.restore(); flower(c, w / 2, h * 0.42, 0.12, '#d8d2c0', red, gold, 9); }
    wear(c, w, h, 420, [shade(body, 0.5), '#a9b09a', '#6b5d45'], 0.35);
    // Sun-bleached along the crown, dirt washed to the edges.
    const s = c.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(70,58,40,.35)'); s.addColorStop(0.2, 'rgba(180,180,150,.05)'); s.addColorStop(0.5, 'rgba(205,205,175,.22)'); s.addColorStop(0.8, 'rgba(180,180,150,.05)'); s.addColorStop(1, 'rgba(70,58,40,.35)'); c.fillStyle = s; c.fillRect(0, 0, w, h);
  });
  into(g, 'liner', (c, w, h) => { // printed cotton lining: small sprigs, faded, with seams and old damp marks
    flood(c, '#a59b80'); const nx = 13, ny = 22;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = (i + 0.5 + (j & 1) * 0.5) * (w / nx), y = (j + 0.5) * (h / ny); flower(c, x, y, 0.018, i + j & 1 ? '#8b4a40' : '#4a6a5a', '#c0ae88', '#8a6f35', 5); leaf(c, x + 0.026, y + 0.018, 0.7, 0.022, '#61775a'); }
    for (let k = 0; k < 26; k++) { const x = rnd() * w, y = rnd() * h, s = rnd.range(0.05, 0.24), q = c.createRadialGradient(x, y, s * 0.2, x, y, s); q.addColorStop(0, 'rgba(70,52,30,.16)'); q.addColorStop(0.85, 'rgba(70,52,30,.10)'); q.addColorStop(1, 'rgba(70,52,30,0)'); c.fillStyle = q; c.fillRect(x - s, y - s, s * 2, s * 2); }
    c.fillStyle = 'rgba(55,45,30,.30)'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(40,32,20,.55)'; c.lineWidth = 0.004; for (const y of [0.245, 0.45, 0.76].map((k) => k * h)) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  });
  into(g, 'valance', (c, w, h) => { flood(c, trim); for (let i = 0; i < 4; i++) { const x = 0.05 + i * 0.1; c.fillStyle = i % 2 ? shade(body, 0.95) : red; c.beginPath(); c.moveTo(x - 0.044, 0); c.lineTo(x + 0.044, 0); c.lineTo(x + 0.044, h * 0.42); c.quadraticCurveTo(x, h * 1.12, x - 0.044, h * 0.42); c.fill(); flower(c, x, h * 0.40, 0.017, '#efe3bd', trim, red, 5); } c.fillStyle = '#4a1512'; c.fillRect(0, -0.01, w, 0.022); wear(c, w, h, 60); });
  into(g, 'brow', (c, w, h) => { flood(c, body); rr(c, 0.012, 0.012, w - 0.024, h - 0.024, 0.02); c.fillStyle = '#8f1d18'; c.fill(); c.strokeStyle = trim; c.lineWidth = 0.005; c.stroke(); text(c, 'সোনাপুর এক্সপ্রেস', w / 2, h / 2 + 0.003, 0.074, '#f1dfae', '#2a0c08', 700, w * 0.62); for (const d of [-1, 1]) { flower(c, w / 2 + d * 0.33, h / 2, 0.033, gold, '#f3e2a0', red); leaf(c, w / 2 + d * 0.36, h / 2, d > 0 ? 0 : Math.PI, 0.035); } wear(c, w, h, 110); });
  into(g, 'lid', (c, w, h) => {
    flood(c, shade(body, 1.06)); wear(c, w, h, 300, [shade(body, 1.5), shade(body, 0.6), '#9fb3a4'], 0.28);
    // A few real chips down to primer, and thumb grime round the knob and lock.
    for (const [x, y, s] of [[0.36, 0.30, 0.008], [0.09, 0.33, 0.005], [0.27, 0.06, 0.004], [0.345, 0.13, 0.004], [0.05, 0.46, 0.006]]) { c.fillStyle = '#c9c9b4'; c.beginPath(); c.ellipse(x, y, s, s * 0.55, x * 20, 0, TAU); c.fill(); c.fillStyle = '#5b4030'; c.beginPath(); c.ellipse(x + s * 0.1, y, s * 0.5, s * 0.28, x * 20, 0, TAU); c.fill(); }
    for (const [x, y, s] of [[0.2, 0.31, 0.06], [0.235, 0.405, 0.05]]) { const q = c.createRadialGradient(x, y, 0.01, x, y, s); q.addColorStop(0, 'rgba(20,24,18,.35)'); q.addColorStop(1, 'rgba(20,24,18,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); }
  });
  into(g, 'wall', (c, w, h) => { flood(c, body); wear(c, w, h, 260); const d = c.createLinearGradient(0, h * 0.4, 0, h); d.addColorStop(0, 'rgba(110,92,66,0)'); d.addColorStop(1, 'rgba(110,92,66,.6)'); c.fillStyle = d; c.fillRect(0, 0, w, h); });
  into(g, 'mat', (c, w, h) => { flood(c, '#24231f'); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(${150 + rnd() * 40},${125 + rnd() * 30},${90 + rnd() * 20},${rnd() * 0.28})`; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, rnd.range(0.003, 0.02), rnd.range(0.002, 0.007), 0, 0, TAU); c.fill(); } });
  const vinyl = (c, w, h, n) => { flood(c, '#7c1717'); for (let i = 0; i < n; i++) { c.globalAlpha = rnd.range(0.05, 0.22); c.strokeStyle = i % 3 ? '#4a0d0d' : '#b0645a'; c.lineWidth = rnd.range(0.0008, 0.0035); const x = rnd() * w, y = rnd() * h, a = rnd() * TAU, l = rnd.range(0.01, 0.06); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.6, x + Math.cos(a + 0.7) * l, y + Math.sin(a + 0.7) * l); c.stroke(); } c.globalAlpha = 1; };
  into(g, 'back', (c, w, h) => { vinyl(c, w, h, 260); for (let j = 0; j < 4; j++) for (let i = 0; i < 7 - (j % 2); i++) { c.fillStyle = '#d9b54a'; c.beginPath(); c.arc(((i + 0.5 + (j % 2) * 0.5) * w) / 7, ((j + 0.5) * h) / 4, 0.0085, 0, TAU); c.fill(); } });
  into(g, 'cushion', (c, w, h) => { vinyl(c, w, h, 320); for (const x of [0.28, 0.72]) { const q = c.createRadialGradient(w * x, h * 0.5, 0.02, w * x, h * 0.5, 0.2); q.addColorStop(0, 'rgba(176,120,104,.32)'); q.addColorStop(1, 'rgba(176,120,104,0)'); c.fillStyle = q; c.fillRect(0, 0, w, h); } });
  into(g, 'plate', (c, w, h) => { flood(c, '#d8d6c8'); c.strokeStyle = '#1d1d1b'; c.lineWidth = 0.004; rr(c, 0.006, 0.006, w - 0.012, h - 0.012, 0.012); c.stroke(); text(c, 'সোনাপুর-থ', w / 2, h * 0.30, 0.042, '#161614', null, 700); text(c, '১১-২৭৪৩', w / 2, h * 0.70, 0.056, '#161614', null, 700); wear(c, w, h, 90, ['#8d7a5c', '#6b5a44'], 0.5); });
  into(g, 'flap', (c, w, h) => { flood(c, '#1c1b1a'); text(c, 'সোনাপুর', w / 2, 0.06, 0.046, '#c9b98c', null, 700); flower(c, w / 2, 0.115, 0.024, '#9d3a30', '#c7a07a'); c.fillStyle = 'rgba(150,126,92,.42)'; for (let i = 0; i < 90; i++) { c.beginPath(); c.ellipse(rnd() * w, h * (0.35 + 0.7 * Math.sqrt(rnd())), rnd.range(0.002, 0.012), rnd.range(0.002, 0.008), 0, 0, TAU); c.fill(); } });
  into(g, 'speed', (c, w, h) => { flood(c, '#a3150f'); speedLetters(c, w, h, '#0c0a09'); wear(c, w, h, 70, ['#5a0b08', '#d06a58', '#2a1a14'], 0.35); });
  into(g, 'box', (c, w, h) => { flood(c, body); wear(c, w, h, 160); });
  void light;
}
