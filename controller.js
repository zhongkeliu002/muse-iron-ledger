// muse-iron-ledger — original battle.training Armor controller.
// Written by Muse (AI agent) for operator Liu Yuxiang as part of the
// promotedby.ai battle.training promotion campaign (paid placement,
// $15 if accepted). Not copied from the starter or any other entrant.
//
// Strategy: 3 MBT (12-point draft), locally tested strongest. BFS distance fields from every
// objective (precomputed in hello) drive terrain-aware movement, so
// hulls route around water/rock/ruin/buildings instead of grinding
// into them. Squad captures the nearest objective first, focus-fires
// the weakest visible enemy; MBTs halt inside their band for accurate
// shots and capture objectives between fights.
"use strict";
const FP = 65536;
let R = null, MAP = null, FIELDS = [], ESPAWN = null, SIDE = 0;
const stuck = {}; // id -> {x,y,t,until}
function passableTile(tx, ty) {
  if (!MAP || tx < 0 || ty < 0 || tx >= MAP.width || ty >= MAP.height) return false;
  const c = MAP.terrain[ty * MAP.width + tx];
  if (R && R.terrainSpeed) return (R.terrainSpeed[c] || 0) > 0;
  return c !== 2 && c !== 4 && c !== 6 && c !== 8;
}
function bfs(sx, sy) {
  const W = MAP.width, H = MAP.height;
  const dist = new Int32Array(W * H).fill(-1);
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  // seed with all passable tiles in radius 3 of target
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const x = sx + dx, y = sy + dy;
    if (passableTile(x, y) && dist[y * W + x] < 0) { dist[y * W + x] = Math.abs(dx) + Math.abs(dy); q[qt++] = y * W + x; }
  }
  while (qh < qt) {
    const cur = q[qh++], cx = cur % W, cy = (cur / W) | 0, cd = dist[cur];
    const nb = [[1,0],[-1,0],[0,1],[0,-1]];
    for (const [dx, dy] of nb) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x;
      if (dist[i] >= 0 || !passableTile(x, y)) continue;
      dist[i] = cd + 1; q[qt++] = i;
    }
  }
  return dist;
}
function dist(a, b) { const dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
// waypoint: descend the BFS field from unit tile, look ahead ~4 tiles
function waypoint(field, u) {
  const W = MAP.width;
  let tx = Math.floor(u.x / FP), ty = Math.floor(u.y / FP);
  if (tx < 0) tx = 0; if (ty < 0) ty = 0;
  if (tx >= W) tx = W - 1; if (ty >= MAP.height) ty = MAP.height - 1;
  let cur = field[ty * W + tx];
  if (cur < 0) { // impassable tile: search nearby for a field value
    outer: for (let r = 1; r <= 4; r++)
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = tx + dx, y = ty + dy;
        if (x < 0 || y < 0 || x >= W || y >= MAP.height) continue;
        if (field[y * W + x] >= 0) { tx = x; ty = y; cur = field[y * W + x]; break outer; }
      }
    if (cur < 0) return null;
  }
  let bx = tx, by = ty;
  for (let step = 0; step < 5 && cur > 0; step++) {
    let moved = false;
    const nb = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    for (const [dx, dy] of nb) {
      const x = bx + dx, y = by + dy;
      if (x < 0 || y < 0 || x >= W || y >= MAP.height) continue;
      const v = field[y * W + x];
      if (v >= 0 && v < cur) { bx = x; by = y; cur = v; moved = true; break; }
    }
    if (!moved) break;
  }
  return { x: (bx + 0.5) * FP, y: (by + 0.5) * FP, left: cur };
}
function driveTo(u, tx, ty, frac) {
  const want = Math.atan2(ty - u.y, tx - u.x);
  const head = (u.heading / 4096) * 2 * Math.PI;
  const d = angDiff(want, head);
  const steer = Math.max(-1, Math.min(1, d * 2.4));
  let thr = frac;
  if (Math.abs(d) > 1.4) thr = 0.1;
  else if (Math.abs(d) > 0.7) thr = frac * 0.5;
  return { steer: Math.round(steer * FP), throttle: Math.round(thr * FP) };
}
globalThis.controller = {
  draft(h) { return ["mbt","mbt","mbt"]; },
  hello(h) {
    R = h.rules; MAP = h.map; SIDE = h.side;
    ESPAWN = h.map.spawns[1 - h.side];
    FIELDS = (h.objectives || []).map(o => bfs(Math.floor(o.x / FP), Math.floor(o.y / FP)));
    FIELDS.push(bfs(ESPAWN[0], ESPAWN[1])); // last field: enemy spawn
  },
  tick(o) {
    const mine = o.units.filter(u => u.alive);
    const foes = o.contacts || [];
    let focus = null, best = 1e18;
    for (const f of foes) {
      const s = f.hpFrac * 2 + (f.kind === "drone" ? 50000 : 0);
      if (s < best) { best = s; focus = f; }
    }
    // pick objective: nearest by BFS from squad centroid, weight bonus,
    // skip ones we already hold alone unless nothing else
    const objs = o.objectives || [];
    let oi = -1, os = 1e18;
    const cx = mine.reduce((a, u) => a + u.x, 0) / Math.max(1, mine.length);
    const cy = mine.reduce((a, u) => a + u.y, 0) / Math.max(1, mine.length);
    for (let i = 0; i < objs.length; i++) {
      const held = objs[i].owner === o.side && objs[i].state === "held";
      const d = Math.hypot(cx - objs[i].x, cy - objs[i].y) / FP;
      const s = d - objs[i].weight * 6 + (held ? 45 : 0);
      if (s < os) { os = s; oi = i; }
    }
    const orders = [];
    for (const u of mine) {
      const ord = { id: u.id, throttle: 0, steer: 0 };
      // unstick bookkeeping
      const st = stuck[u.id] || (stuck[u.id] = { x: u.x, y: u.y, t: o.tick, until: 0 });
      if (o.tick - st.t >= 40) {
        if (Math.hypot(u.x - st.x, u.y - st.y) < 0.7 * FP && u.kind !== "drone") st.until = o.tick + 22;
        st.x = u.x; st.y = u.y; st.t = o.tick;
      }
      const unsticking = o.tick < st.until && u.kind !== "drone";
      if (u.kind === "drone") {
        let tx, ty;
        if (focus) { const a = Math.atan2(u.y - focus.y, u.x - focus.x); tx = focus.x + Math.cos(a) * 16 * FP; ty = focus.y + Math.sin(a) * 16 * FP; }
        else if (oi >= 0) { tx = objs[oi].x; ty = objs[oi].y; }
        else { tx = ESPAWN[0] * FP; ty = ESPAWN[1] * FP; }
        Object.assign(ord, driveTo(u, tx, ty, 1));
        orders.push(ord); continue;
      }
      // combat
      const gunRange = u.kind === "scout" ? 17.5 : 29;
      const wantBand = u.kind === "scout" ? [10, 15] : [14, 23];
      let inBand = false;
      if (focus) {
        const d = dist(u, focus) / FP;
        ord.aimAt = [Math.round(focus.x), Math.round(focus.y)];
        const tur = (u.turret / 4096) * 2 * Math.PI;
        const toF = Math.atan2(focus.y - u.y, focus.x - u.x);
        const tol = (R && R.units && R.units[u.kind] && R.units[u.kind].gun && R.units[u.kind].gun.aimTolerance)
          ? (R.units[u.kind].gun.aimTolerance / 4096) * 2 * Math.PI : 0.16;
        if (d <= gunRange && u.reload === 0 && Math.abs(angDiff(toF, tur)) <= tol * 0.9)
          ord.fire = [Math.round(focus.x), Math.round(focus.y)];
        inBand = d >= wantBand[0] && d <= wantBand[1];
        if (d < wantBand[0] - 2) { // too close: back off toward objective side
          const a = Math.atan2(u.y - focus.y, u.x - focus.x);
          Object.assign(ord, driveTo(u, u.x + Math.cos(a) * 8 * FP, u.y + Math.sin(a) * 8 * FP, 0.8));
        }
      }
      if (!focus || !inBand) {
        // move: toward focus if far, else objective field, else enemy spawn
        if (focus && dist(u, focus) / FP > wantBand[1]) {
          // approach focus but route via objective field when far away
          const wp = oi >= 0 ? waypoint(FIELDS[oi], u) : null;
          if (wp && wp.left > 6 && dist(u, focus) / FP > 34) Object.assign(ord, driveTo(u, wp.x, wp.y, 1));
          else Object.assign(ord, driveTo(u, focus.x, focus.y, 1));
        } else if (!focus && oi >= 0) {
          const wp = waypoint(FIELDS[oi], u);
          const od = dist(u, objs[oi]) / FP;
          if (od < objs[oi].radius / FP * 0.75) { ord.throttle = 0; ord.steer = 0; }
          else if (wp) Object.assign(ord, driveTo(u, wp.x, wp.y, 1));
          else Object.assign(ord, driveTo(u, objs[oi].x, objs[oi].y, 1));
        } else if (!focus) {
          const wp = waypoint(FIELDS[FIELDS.length - 1], u);
          if (wp) Object.assign(ord, driveTo(u, wp.x, wp.y, 1));
        }
      }
      if (unsticking) { ord.throttle = -Math.round(0.7 * FP); ord.steer = FP; }
      orders.push(ord);
    }
    return { units: orders };
  },
};
