// The map, drawn once as pieces of vector path and then stroked wherever it is
// needed: the round map in the corner, the full map, and the race sketches.

const HALF = 2048, PIECE = 48; // samples in one piece of road
const RANK = { dirt: 0, bandh: 1, rural: 1, cityst: 2, bazar: 3, city: 3, highway: 4 };

/** Colours: `dark` for the small map on enamel, `paper` for the big one. */
const LOOK = {
  dark: { ground: '#0f5239', town: '#1d6a4c', pond: '#3f93a6', river: '#3a8aa3', bank: '#0a3a2a', lot: '#2b7c5b', rail: '#e9dcc0', edge: '#07291e', road: { highway: '#f7cf6b', city: '#f3ead2', cityst: '#dcd6c0', bazar: '#f3ead2', bandh: '#efe5ca', rural: '#efe5ca', dirt: '#c49a68' }, wide: 1.5 },
  paper: { ground: '#e9dfbf', town: '#dccfa4', pond: '#8fbcc4', river: '#86b6c2', bank: '#c9bd8c', lot: '#c7a77b', rail: '#4a4238', edge: '#6d5a35', road: { highway: '#f0a92a', city: '#fffaf0', cityst: '#fffaf0', bazar: '#fffaf0', bandh: '#fff3d2', rural: '#fff3d2', dirt: '#d9b888' }, wide: 1.25 },
};

export function createChart(ctx) {
  const L = ctx.layout, pieces = [], river = new Path2D(), box = (p) => { p.x0 = 1e9; p.z0 = 1e9; p.x1 = -1e9; p.z1 = -1e9; };
  for (const road of [...L.roads].sort((a, b) => RANK[a.type] - RANK[b.type])) {
    const S = road.samples;
    for (let i = 0; i < S.length - 1; i += PIECE) {
      const p = { path: new Path2D(), type: road.type, w: L.ROAD[road.type].hw * 2 }; box(p);
      for (let k = i; k <= Math.min(S.length - 1, i + PIECE); k++) { const q = S[k]; if (k === i) p.path.moveTo(q.x, q.z); else p.path.lineTo(q.x, q.z); p.x0 = Math.min(p.x0, q.x); p.x1 = Math.max(p.x1, q.x); p.z0 = Math.min(p.z0, q.z); p.z1 = Math.max(p.z1, q.z); }
      pieces.push(p);
    }
  }
  L.river.samples.forEach((q, i) => (i ? river.lineTo(q.x, q.z) : river.moveTo(q.x, q.z)));
  const seen = (p, v) => p.x1 > v.x0 - 10 && p.x0 < v.x1 + 10 && p.z1 > v.z0 - 10 && p.z0 < v.z1 + 10;

  /** Draws the ground, water and roads into g, which is already in world metres. view = visible box, px = pixels per metre. */
  function draw(g, view, px, look = 'dark') {
    const C = LOOK[look], w = (m, least) => Math.max(m, least / px);
    g.fillStyle = C.ground; g.fillRect(view.x0, view.z0, view.x1 - view.x0, view.z1 - view.z0);
    g.fillStyle = C.town;
    for (const p of L.pads) { if (p.x + p.rx < view.x0 || p.x - p.rx > view.x1 || p.z + p.rz < view.z0 || p.z - p.rz > view.z1) continue; g.beginPath(); if (p.box) g.roundRect(p.x - p.rx, p.z - p.rz, p.rx * 2, p.rz * 2, 26); else g.ellipse(p.x, p.z, p.rx, p.rz, p.rot || 0, 0, 7); g.fill(); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = C.bank; g.lineWidth = 82; g.stroke(river); g.strokeStyle = C.river; g.lineWidth = 68; g.stroke(river);
    g.fillStyle = C.pond; for (const p of L.ponds) { g.beginPath(); g.ellipse(p.x, p.z, p.rx, p.rz, p.rot || 0, 0, 7); g.fill(); }
    if (px > 0.42) { g.fillStyle = C.lot; for (const l of L.lotsIn(view.x0, view.z0, view.x1, view.z1)) { g.save(); g.translate(l.x, l.z); g.rotate(-l.rot); g.fillRect(-l.w * 0.4, -l.d * 0.4, l.w * 0.8, l.d * 0.8); g.restore(); } }
    if (view.x0 < L.RAIL_X + 20 && view.x1 > L.RAIL_X - 20) { g.lineCap = 'butt'; g.strokeStyle = C.rail; g.lineWidth = w(2.4, 1.6); g.beginPath(); g.moveTo(L.RAIL_X, Math.max(-HALF, view.z0)); g.lineTo(L.RAIL_X, Math.min(HALF, view.z1)); g.stroke(); g.lineWidth = w(9, 5); g.setLineDash([w(1.6, 1.4), w(8, 6)]); g.lineDashOffset = Math.max(-HALF, view.z0); g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
    g.strokeStyle = C.edge; for (const p of pieces) if (seen(p, view)) { g.lineWidth = w(p.w * C.wide, p.type === 'highway' ? 4 : 2.4) + 2.4 / px; g.stroke(p.path); }
    for (const p of pieces) if (seen(p, view)) { g.strokeStyle = C.road[p.type]; g.lineWidth = w(p.w * C.wide, p.type === 'highway' ? 4 : 2.4); g.stroke(p.path); }
  }

  /** A line through points [{x,z}], from index i on. */
  function trail(g, pts, from, px, width, colour, edge, x, z) {
    if (pts.length < 2) return; g.beginPath(); if (x !== undefined) g.moveTo(x, z); else g.moveTo(pts[from].x, pts[from].z);
    for (let i = from + 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].z);
    g.lineCap = g.lineJoin = 'round'; if (edge) { g.strokeStyle = edge; g.lineWidth = (width + 3) / px; g.stroke(); } g.strokeStyle = colour; g.lineWidth = width / px; g.stroke();
  }

  /** Fits a race course into a canvas. */
  function sketch(canvas, course, start, finish, colour) {
    const d = Math.min(2, devicePixelRatio || 1), W = canvas.clientWidth || 150, H = canvas.clientHeight || 150; canvas.width = W * d; canvas.height = H * d;
    const g = canvas.getContext('2d'); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < course.n; i++) { x0 = Math.min(x0, course.X[i]); x1 = Math.max(x1, course.X[i]); z0 = Math.min(z0, course.Z[i]); z1 = Math.max(z1, course.Z[i]); }
    const px = Math.min(W, H) * 0.78 / Math.max(x1 - x0, z1 - z0, 80), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = W / 2 / px, hh = H / 2 / px;
    g.setTransform(d * px, 0, 0, d * px, (W / 2 - cx * px) * d, (H / 2 - cz * px) * d); draw(g, { x0: cx - hw, x1: cx + hw, z0: cz - hh, z1: cz + hh }, px, 'paper');
    const pts = []; for (let i = 0; i < course.n; i += 3) pts.push({ x: course.X[i], z: course.Z[i] }); if (course.loop) pts.push(pts[0]);
    trail(g, pts, 0, px, 4, colour, '#fff');
    const dot = (s, c) => { const p = course.at(s, 0, {}); g.beginPath(); g.arc(p.x, p.z, 6 / px, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(p.x, p.z, 4 / px, 0, 7); g.fillStyle = c; g.fill(); };
    dot(Math.min(finish, course.length - 1), '#c2261a'); if (!course.loop) dot(start, '#0f6a45');
  }
  return { draw, trail, sketch };
}

/** Map pin in screen pixels. */
export function pin(g, x, y, r, fill, ring = '#fff7e2') {
  g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - r * 1.25, y - r * 1.3, x - r * 1.1, y - r * 2.7, x, y - r * 2.7); g.bezierCurveTo(x + r * 1.1, y - r * 2.7, x + r * 1.25, y - r * 1.3, x, y); g.fillStyle = fill; g.fill(); g.lineWidth = 2; g.strokeStyle = ring; g.stroke(); g.beginPath(); g.arc(x, y - r * 1.7, r * 0.36, 0, 7); g.fillStyle = ring; g.fill();
}
/** The player: a painted arrowhead. rot 0 points up. */
export function arrow(g, x, y, rot, r) {
  g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r * 0.86, r * 0.9); g.lineTo(0, r * 0.45); g.lineTo(-r * 0.86, r * 0.9); g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * 0.5; g.strokeStyle = '#fff7e2'; g.stroke(); g.fillStyle = '#c2261a'; g.fill(); g.restore();
}
