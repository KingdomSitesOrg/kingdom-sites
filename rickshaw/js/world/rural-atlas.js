// Everything in the countryside that carries writing, patterns or fine
// see-through detail, painted once on a single canvas: place names, shop
// boards, posters, sack prints, cloth patterns, wheel spokes, snack packets.
// All names of businesses are made up.

import { canvasTexture } from '../render/texbaker.js';

const FONT = '"Hind Siliguri","Noto Sans Bengali","Kohinoor Bangla","Bangla Sangam MN","Nirmala UI","FreeSans",sans-serif';
const W = 2048, H = 1024;

export function paintAtlas(ctx, rng) {
  const rects = {}, scale = Math.max(0.5, ctx.q.texScale), jobs = [];
  const patch = (name, w, h, draw) => jobs.push({ name, w, h, draw });
  /** Shelf packing, tallest first, 6 px apart so mipmaps do not bleed. */
  const pack = () => {
    let px = 4, py = 4, row = 0;
    for (const j of jobs.sort((a, b) => b.h - a.h || b.w - a.w)) {
      if (px + j.w + 6 > W) { px = 4; py += row + 6; row = 0; }
      j.x = px; j.y = py; if (py + j.h > H) throw new Error(`rural atlas full at ${j.name}`);
      // u0,v0,u1,v1 with v up; pulled in half a pixel.
      rects[j.name] = [(px + 0.7) / W, 1 - (py + j.h - 0.7) / H, (px + j.w - 0.7) / W, 1 - (py + 0.7) / H];
      px += j.w + 6; row = Math.max(row, j.h);
    }
  };
  const text = (g, s, x, y, size, color, { weight = 700, align = 'center', max } = {}) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y, max); };
  /** Dust, rust runs and scratches over a painted patch. */
  const age = (g, w, h, k = 1, rust = true) => {
    for (let i = 0; i < 26 * k; i++) { g.fillStyle = `rgba(${rng.pick(['120,100,70', '150,130,95', '90,80,60'])},${0.05 + rng() * 0.09})`; g.beginPath(); g.ellipse(rng() * w, rng() * h, rng() * w * 0.16, rng() * h * 0.24, rng() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 22 * k; i++) { g.fillStyle = `rgba(110,90,65,${0.05 + rng() * 0.1})`; const x = rng() * w; g.fillRect(x, 0, 1 + rng() * 3, h * (0.3 + rng() * 0.7)); }
    if (rust) for (let i = 0; i < 12 * k; i++) { const x = rng() < 0.5 ? rng() * w * 0.06 : w - rng() * w * 0.06, y = rng() * h; g.fillStyle = `rgba(105,62,38,${0.25 + rng() * 0.4})`; g.beginPath(); g.ellipse(x, y, 1 + rng() * 5, 1 + rng() * 7, 0, 0, 7); g.fill(); }
    const gr = g.createLinearGradient(0, h * 0.6, 0, h); gr.addColorStop(0, 'rgba(120,100,70,0)'); gr.addColorStop(1, 'rgba(120,100,70,.28)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  };

  // ---- place names at settlement entrances: green board, white Bangla, small English
  for (const p of ctx.layout.pois) {
    if (p.garage || ['shapla', 'newmarket', 'college', 'hospital', 'busstand'].includes(p.id)) continue;
    patch(`place:${p.id}`, 252, 100, (g, w, h) => {
      g.fillStyle = '#1d5b3c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8e6da'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
      text(g, p.bn, w / 2, h * 0.40, 42, '#f0efe6', { max: w - 26 }); text(g, p.en.replace(/ \(.*/, ''), w / 2, h * 0.76, 19, '#e3e2d6', { weight: 600, max: w - 30 }); age(g, w, h, 0.8);
    });
  }
  patch('place:city', 252, 100, (g, w, h) => { g.fillStyle = '#1d5b3c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8e6da'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); text(g, 'শহর ৩ কি.মি.', w / 2, h * 0.40, 38, '#f0efe6', { max: w - 26 }); text(g, 'Town 3 km', w / 2, h * 0.76, 19, '#e3e2d6', { weight: 600 }); age(g, w, h, 0.8); });
  // Warning boards.
  const warn = (id, bn) => patch(`warn:${id}`, 150, 100, (g, w, h) => { g.fillStyle = '#e6e2d2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#a92a20'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); bn.split('|').forEach((s, i, a) => text(g, s, w / 2, h * (a.length > 1 ? 0.34 + 0.34 * i : 0.52), 29, '#20201e', { max: w - 26 })); age(g, w, h, 0.8); });
  warn('school', 'সামনে|বিদ্যালয়'); warn('slow', 'ধীরে|চলুন'); warn('bridge', 'সামনে|সেতু'); warn('bump', 'গতিরোধক');

  // ---- boards on buildings
  const board = (name, w, h, bg, lines, frame) => patch(name, w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); if (frame) { g.strokeStyle = frame; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); } for (const [s, y, size, col, weight] of lines) text(g, s, w / 2, h * y, size, col, { weight: weight || 700, max: w - 28 }); age(g, w, h, 1); });
  board('garage', 440, 128, '#c9a227', [['ভাই ভাই গ্যারেজ', 0.36, 58, '#8c1c16', 800], ['এখানে অটোরিকশা ও সাইকেল মেরামত করা হয়', 0.78, 23, '#1d2a4a', 600]], '#8c1c16');
  board('school', 470, 90, '#e9e4d0', [['বাঁধপাড়া সরকারি প্রাথমিক বিদ্যালয়', 0.38, 35, '#143c6b', 800], ['স্থাপিত: ১৯৭৩ ইং', 0.78, 20, '#7a1f1a', 600]], '#143c6b');
  board('mosque:village2', 360, 74, '#0f5a3a', [['বাঁশবাগান জামে মসজিদ', 0.52, 36, '#f2f0e0', 700]], '#d9cf9a');
  board('mosque:south2', 360, 74, '#0f5a3a', [['দক্ষিণপাড়া জামে মসজিদ', 0.52, 36, '#f2f0e0', 700]], '#d9cf9a');
  board('mosque:north2', 360, 74, '#0f5a3a', [['উত্তরপাড়া জামে মসজিদ', 0.52, 36, '#f2f0e0', 700]], '#d9cf9a');
  board('kiln', 360, 96, '#d9d5c4', [['মেসার্স সোনাপুর ব্রিকস', 0.36, 36, '#9c2a1c', 800], ['এখানে ১নং ইট পাওয়া যায়', 0.76, 23, '#26313f', 600]], '#9c2a1c');
  [['নদীর পাড় চা ঘর', '#1c5f7a', '#f4e9c0'], ['মায়ের দোয়া চা স্টল', '#a3271d', '#f7ecc4'], ['বন্ধু চা স্টল', '#d3b03a', '#1f3f2a'], ['বটতলা টি স্টল', '#2a6a42', '#f3ead0']].forEach(([s, bg, fg], i) => board(`tea${i}`, 290, 64, bg, [[s, 0.54, 34, fg, 800]], fg));
  board('bridge', 200, 128, '#b9b3a2', [['লাল সেতু', 0.26, 34, '#33302a', 800], ['দৈর্ঘ্য: ৯৬ মিটার', 0.56, 21, '#3a362e', 600], ['ধারণক্ষমতা: ১০ টন', 0.80, 21, '#3a362e', 600]], '#6a6456');

  // ---- posters, torn at random; see-through where the paper has gone
  const poster = (name, bg, lines, extra) => patch(name, 118, 168, (g, w, h) => {
    g.save(); g.beginPath(); // ragged outline
    const pts = []; for (let i = 0; i < 40; i++) { const t = i / 40, e = t * 4, k = e % 1, j = () => (rng() < 0.18 ? rng() * 20 : rng() * 3.5); pts.push(e < 1 ? [k * w, j()] : e < 2 ? [w - j(), k * h] : e < 3 ? [w - k * w, h - j()] : [j(), h - k * h]); }
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip();
    g.fillStyle = bg; g.fillRect(0, 0, w, h); extra?.(g, w, h);
    for (const [s, y, size, col, weight] of lines) text(g, s, w / 2, h * y, size, col, { weight: weight || 700, max: w - 12 });
    age(g, w, h, 1.6, false); g.restore();
    g.globalCompositeOperation = 'destination-out'; // torn holes
    for (let i = 0; i < 5; i++) if (rng() < 0.7) { const x = rng() * w, y = rng() * h, r = 4 + rng() * 17; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, q = r * (0.4 + rng()); k ? g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 1.6) : g.moveTo(x + q, y); } g.fill(); }
    g.globalCompositeOperation = 'source-over';
  });
  const band = (col, y0, y1) => (g, w, h) => { g.fillStyle = col; g.fillRect(0, h * y0, w, h * (y1 - y0)); };
  poster('post0', '#e9e2c8', [['ভর্তি চলছে', 0.18, 27, '#fff', 800], ['আলোর দিশা', 0.46, 23, '#1b3a78'], ['কোচিং সেন্টার', 0.6, 19, '#1b3a78'], ['৬ষ্ঠ - ১০ম শ্রেণি', 0.8, 15, '#30302c', 600]], band('#b32a20', 0.06, 0.3));
  poster('post1', '#d7e3d0', [['কৃষি মেলা', 0.2, 28, '#17502f', 800], ['সোনাপুর মাঠ', 0.44, 21, '#7c2a18'], ['১২, ১৩ ও ১৪ পৌষ', 0.62, 15, '#30302c', 600], ['সকলে আমন্ত্রিত', 0.82, 17, '#17502f']], band('#e6c94a', 0.32, 0.36));
  poster('post2', '#cfdcec', [['ফুটবল', 0.17, 32, '#a3231a', 800], ['টুর্নামেন্ট', 0.33, 24, '#a3231a'], ['ফাইনাল খেলা', 0.58, 20, '#1b2f5c'], ['শুক্রবার বিকাল ৩টা', 0.8, 14, '#30302c', 600]], (g, w, h) => { g.strokeStyle = 'rgba(27,47,92,.4)'; g.lineWidth = 4; g.beginPath(); g.arc(w / 2, h * 0.45, 20, 0, 7); g.stroke(); });
  poster('post3', '#e8e4da', [['উন্নত জাতের', 0.2, 19, '#254a1c'], ['ধানের বীজ', 0.38, 25, '#254a1c', 800], ['পাওয়া যায়', 0.55, 18, '#30302c'], ['সোনাপুর বাজার', 0.82, 15, '#fff', 600]], band('#2f6b33', 0.72, 0.92));
  poster('post4', '#e6d9a8', [['টিউশনি', 0.2, 28, '#7a1f1a', 800], ['গণিত ও ইংরেজি', 0.45, 18, '#30302c'], ['যত্ন সহকারে', 0.62, 16, '#30302c', 600], ['পড়ানো হয়', 0.76, 16, '#30302c', 600]], null);
  poster('post5', '#dfe6ea', [['শিশুকে টিকা দিন', 0.22, 18, '#0d4f77', 800], ['সুস্থ রাখুন', 0.4, 21, '#0d4f77', 800], ['বিনামূল্যে', 0.82, 19, '#fff', 700]], band('#c33b2c', 0.72, 0.93));

  // ---- sack prints: faded print on white woven plastic
  const sack = (name, fg, a, b, c) => patch(name, 188, 118, (g, w, h) => { g.fillStyle = '#e4e2da'; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.fillRect(0, h * 0.1, w * 0.13, h * 0.8); g.fillRect(w * 0.87, h * 0.1, w * 0.13, h * 0.8); text(g, a, w / 2, h * 0.27, 28, fg, { weight: 800, max: w * 0.7 }); text(g, b, w / 2, h * 0.55, 22, fg, { max: w * 0.7 }); text(g, c, w / 2, h * 0.8, 18, '#3a3a38', { weight: 600 }); g.globalAlpha = 0.3; g.fillStyle = '#e4e2da'; for (let i = 0; i < 60; i++) g.fillRect(rng() * w, rng() * h, rng() * 26, 1 + rng() * 2); g.globalAlpha = 1; age(g, w, h, 1.2, false); });
  sack('sack0', '#b8261f', 'সবুজ মাঠ', 'ইউরিয়া সার', '৫০ কেজি'); sack('sack1', '#b8261f', 'নদীমাতা', 'সিমেন্ট', '৫০ কেজি'); sack('sack2', '#1f5d3a', 'সোনালী ধান', 'চাল', '৫০ কেজি');

  patch('flag', 150, 90, (g, w, h) => { g.fillStyle = '#0a5f42'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8202f'; g.beginPath(); g.arc(w * 0.45, h / 2, w * 0.2, 0, 7); g.fill(); });

  // ---- cloth: lungi checks, sari borders, gamcha, printed cotton
  const weave = (g, w, h) => { g.globalAlpha = 0.12; g.fillStyle = '#000'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); g.globalAlpha = 1; };
  const check = (name, bg, cols, step) => patch(name, 120, 120, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); cols.forEach((c, i) => { g.globalAlpha = 0.55; g.fillStyle = c; for (let k = i * step * 0.31; k < w; k += step) { g.fillRect(k, 0, step * (0.12 + i * 0.07), h); g.fillRect(0, k, w, step * (0.12 + i * 0.07)); } }); g.globalAlpha = 1; weave(g, w, h); });
  check('lungi0', '#5d6f8f', ['#1f2c4a', '#c9c4a4', '#7c2a2a'], 26); check('lungi1', '#7f8f6c', ['#2c4630', '#d6cf9f', '#36506e'], 22); check('gamcha', '#b8432f', ['#e2d6b2', '#d9a23a'], 18);
  const sari = (name, bg, bd, dot) => patch(name, 120, 120, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = dot; for (let y = 8; y < h - 26; y += 13) for (let x = (y % 26 ? 6 : 0) + 6; x < w; x += 13) { g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } g.fillStyle = bd; g.fillRect(0, h - 22, w, 16); g.fillStyle = dot; for (let x = 0; x < w; x += 8) { g.beginPath(); g.moveTo(x, h - 8); g.lineTo(x + 4, h - 20); g.lineTo(x + 8, h - 8); g.fill(); } weave(g, w, h); });
  sari('sari0', '#a3283a', '#c79a35', '#e4c56a'); sari('sari1', '#2f6f6a', '#8c2540', '#dfe3c4'); sari('sari2', '#7c4a8a', '#d0b04a', '#e8d7ef');

  // ---- bicycle wheel: rim, tyre and crossed spokes
  patch('wheel', 252, 252, (g, w) => {
    const c = w / 2, R = w * 0.485; g.translate(c, c);
    g.strokeStyle = '#8d8d8a'; g.lineWidth = 2.3;
    for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283, s = (i % 2 ? 1 : -1) * 0.55; g.beginPath(); g.moveTo(Math.cos(a + s) * R * 0.09, Math.sin(a + s) * R * 0.09); g.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); g.stroke(); }
    g.strokeStyle = '#a5a49e'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, R * 0.9, 0, 7); g.stroke(); g.strokeStyle = '#23211e'; g.lineWidth = 11; g.beginPath(); g.arc(0, 0, R * 0.955, 0, 7); g.stroke();
    g.fillStyle = '#4a4643'; g.beginPath(); g.arc(0, 0, R * 0.1, 0, 7); g.fill();
  });
  // Faded arrow and stripes painted on the timber ramps.
  patch('arrow', 188, 252, (g, w, h) => {
    g.fillStyle = '#d9d2b8'; g.beginPath(); g.moveTo(w / 2, h * 0.05); g.lineTo(w * 0.94, h * 0.45); g.lineTo(w * 0.67, h * 0.45); g.lineTo(w * 0.67, h * 0.95); g.lineTo(w * 0.33, h * 0.95); g.lineTo(w * 0.33, h * 0.45); g.lineTo(w * 0.06, h * 0.45); g.fill();
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) g.fillRect(rng() * w, rng() * h, 1 + rng() * 5, 4 + rng() * 34); g.globalCompositeOperation = 'source-over';
  });
  patch('hazard', 252, 40, (g, w, h) => { g.fillStyle = '#c9b45a'; g.fillRect(0, 0, w, h); g.fillStyle = '#29261f'; for (let x = -h; x < w; x += 42) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 21, h); g.lineTo(x + 21 + h, 0); g.lineTo(x + h, 0); g.fill(); } age(g, w, h, 2); });
  // Strips of snack packets, soap and chips hanging in a shop front.
  patch('snacks', 252, 200, (g, w, h) => {
    const cols = ['#c42b22', '#e0b422', '#1f7a4a', '#2a55a8', '#d86a1f', '#8c2f7c', '#d9d6cc', '#16808c'];
    for (let s = 0; s < 7; s++) { const x = 6 + s * 35, n = 4 + Math.floor(rng() * 4), c = rng.pick(cols), c2 = rng.pick(cols); for (let i = 0; i < n; i++) { const y = 4 + i * 24, k = (rng() - 0.5) * 4; g.fillStyle = c; g.fillRect(x + k, y, 28, 22); g.fillStyle = c2; g.fillRect(x + k + 4, y + 6, 20, 9); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + k + 2, y + 1, 3, 20); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + k, y + 20, 28, 2); } }
  });
  // Shelves behind the counter: jars, tins, packets.
  patch('shelf', 300, 200, (g, w, h) => {
    g.fillStyle = '#2b2118'; g.fillRect(0, 0, w, h);
    const cols = ['#a83428', '#c9a43c', '#2c6f49', '#33558f', '#c87434', '#d8d2be', '#7a3a68', '#8c5a34'];
    for (let r = 0; r < 4; r++) { const y = 6 + r * 49; for (let x = 6; x < w - 12;) { const bw = 9 + rng() * 18, bh = 20 + rng() * 19; g.fillStyle = rng.pick(cols); g.globalAlpha = 0.85; g.fillRect(x, y + 41 - bh, bw, bh); g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 1.5, y + 41 - bh, 2, bh); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + bw - 2, y + 41 - bh, 2, bh); g.fillStyle = rng.pick(cols); g.fillRect(x, y + 41 - bh * 0.62, bw, bh * 0.22); g.globalAlpha = 1; x += bw + 2 + rng() * 5; } g.fillStyle = '#7a5d3e'; g.fillRect(0, y + 41, w, 5); }
  });
  // Spanners, chains and spare parts on a board.
  patch('tools', 252, 160, (g, w, h) => {
    g.fillStyle = '#4a3d2e'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const x = 14 + (i % 13) * 18, y = 16 + Math.floor(i / 13) * 74, l = 26 + rng() * 34; g.strokeStyle = rng.pick(['#8f9190', '#6b6864', '#a33a2a', '#b7b3a4', '#30302e']); g.lineWidth = 4 + rng() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng() * 4 - 2, y + l); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, 7); g.stroke(); }
    for (let i = 0; i < 3; i++) { g.strokeStyle = '#1f1e1c'; g.lineWidth = 7; g.beginPath(); g.arc(40 + i * 82, 128, 20, 0, 7); g.stroke(); } age(g, w, h, 1.5);
  });
  // Long strip of the flower and star painting on a van's side boards.
  patch('vanart', 300, 44, (g, w, h) => { const cols = ['#b5302a', '#2f7fa3', '#d9b43a', '#3a7f4f', '#c96a8a']; for (let i = 0; i < 10; i++) { g.fillStyle = cols[i % 5]; g.fillRect(i * w / 10, 0, w / 10 + 1, h); g.fillStyle = cols[(i + 2) % 5]; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, r = k % 2 ? 6 : 14; g.lineTo(i * w / 10 + w / 20 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } g.fill(); } age(g, w, h, 2); });
  patch('solar', 120, 120, (g, w, h) => { g.fillStyle = '#101c38'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8fa0b4'; g.lineWidth = 1.4; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); } age(g, w, h, 1, false); });
  const mile = (name, a, b) => patch(name, 92, 120, (g, w, h) => { g.fillStyle = '#e2dfd2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9a72a'; g.fillRect(0, 0, w, h * 0.3); text(g, a, w / 2, h * 0.5, 23, '#23221e', { max: w - 8 }); text(g, b, w / 2, h * 0.76, 24, '#23221e', { max: w - 8 }); age(g, w, h, 1.4); });
  mile('mile0', 'সোনাপুর', '১ কি.মি.'); mile('mile1', 'শহর', '৪ কি.মি.'); mile('mile2', 'খেয়া ঘাট', '২ কি.মি.');
  // Letters running down the kiln chimney.
  patch('chimney', 70, 330, (g, w, h) => { g.fillStyle = '#d8d2c2'; g.fillRect(0, 0, w, h); ['সো', 'না', 'পু', 'র'].forEach((s, i) => text(g, s, w / 2, 44 + i * 80, 58, '#a32c1e', { weight: 800 })); age(g, w, h, 2.4); });

  pack();
  const texture = canvasTexture(Math.round(W * scale), Math.round(H * scale), (g) => {
    g.scale(scale, scale);
    for (const { x, y, w, h, draw } of jobs) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); }
  }, { aniso: ctx.q.aniso });
  return { texture, rects, r: (name) => rects[name] || rects['place:bazar'] };
}
