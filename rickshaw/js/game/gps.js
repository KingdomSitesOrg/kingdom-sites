// The way to wherever the player is going: route along the roads, distance
// left, and a fresh route when they wander off it.

export function createGps(ctx) {
  const L = ctx.layout, P = ctx.player, here = {};
  let target = null, wait = 0, i = 0;
  const gps = {
    /** [{ x, z }] from the player's position to the target, or empty. */
    points: [], cum: [], length: 0, left: 0, version: 0,
    get index() { return i; },
    set(t) { target = t; wait = 0; i = 0; gps.points = []; gps.cum = []; gps.left = t ? Math.hypot(t.x - P.pos.x, t.z - P.pos.z) : 0; gps.version++; if (t) plan(); },
    /** Road distance between two places given as { road, s }. */
    distance: (a, b) => L.route(a.road, a.s, b.road, b.s).length,
    update(dt) {
      if (!target) return;
      wait -= dt;
      const p = gps.points, x = P.pos.x, z = P.pos.z;
      if (p.length < 2) { gps.left = Math.hypot(target.x - x, target.z - z); if (wait <= 0) plan(); return; }
      let best = 1e18, bi = i;
      for (let k = Math.max(0, i - 6), e = Math.min(p.length - 1, i + 30); k <= e; k++) { const d = (p[k].x - x) ** 2 + (p[k].z - z) ** 2; if (d < best) { best = d; bi = k; } }
      i = bi; const off = Math.sqrt(best), end = p[p.length - 1];
      gps.left = Math.max(gps.length - gps.cum[i], 0) + (off > 12 ? off : 0) + Math.hypot(end.x - target.x, end.z - target.z);
      if (gps.length - gps.cum[i] < 12) gps.left = Math.min(gps.left, Math.hypot(target.x - x, target.z - z));
      if (off > 45 && wait <= 0) plan();
    },
  };
  function plan() {
    wait = 2; i = 0;
    const r = L.roadAt(P.pos.x, P.pos.z, here), from = r ? { road: r.road, s: r.s } : L.nearestRoad(P.pos.x, P.pos.z), to = target.road ? target : L.nearestRoad(target.x, target.z);
    if (!from || !to) return;
    const way = L.route(from.road, from.s, to.road, to.s); gps.points = way.points; gps.cum = [0];
    for (let k = 1; k < way.points.length; k++) gps.cum.push(gps.cum[k - 1] + Math.hypot(way.points[k].x - way.points[k - 1].x, way.points[k].z - way.points[k - 1].z));
    gps.length = gps.cum[gps.cum.length - 1] || 0; gps.version++;
  }
  ctx.events.on('teleport', () => { if (target) { gps.points = []; wait = 0; } });
  return gps;
}
