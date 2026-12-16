// Behind: a dark house, five lamps, and something that walks when you walk. No DOM, so test.js can run it in node.
//
// The house is an N×N grid of 4 m rooms. A maze plus a few extra doorways, so there are loops it can cut you off on.
// Cell index c = x + z * N. Room centres are at ((x + .5) * C, (z + .5) * C). Doorways sit at the middle of each open edge,
// so straight lines between neighbouring room centres always pass through the doorway: that is how it walks.
const N = 8, C = 4, DOOR = 1.2, WALL = .2;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // 0 east, 1 south, 2 west, 3 north
const WALK = 2, RUN = 4.4, STAM = 5, REGEN = .45;   // m/s, seconds of sprint, refill per second

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const centre = c => [(c % N + .5) * C, ((c / N | 0) + .5) * C];
const cellAt = (x, z) => Math.max(0, Math.min(N - 1, Math.floor(x / C))) + Math.max(0, Math.min(N - 1, Math.floor(z / C))) * N;

function neighbours(H, c) {
  const out = [], x = c % N, z = c / N | 0;
  for (let d = 0; d < 4; d++) if (H.open[c][d]) out.push(x + DIRS[d][0] + (z + DIRS[d][1]) * N);
  return out;
}

// Breadth-first distances (in rooms) from `from`, never entering a blocked room.
function bfs(H, from, blocked = new Set()) {
  const dist = new Array(N * N).fill(-1), prev = new Array(N * N).fill(-1), q = [from];
  dist[from] = 0;
  for (let i = 0; i < q.length; i++) for (const n of neighbours(H, q[i])) {
    if (dist[n] >= 0 || blocked.has(n)) continue;
    dist[n] = dist[q[i]] + 1; prev[n] = q[i]; q.push(n);
  }
  return {dist, prev};
}
function path(H, from, to, blocked) {
  const {dist, prev} = bfs(H, from, blocked);
  if (dist[to] < 0) return null;
  const p = [to];
  while (p[0] !== from) p.unshift(prev[p[0]]);
  return p;
}

function house(seed) {
  const r = rng(seed), open = Array.from({length: N * N}, () => [false, false, false, false]);
  const inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  const link = (c, d) => { const n = c % N + DIRS[d][0] + ((c / N | 0) + DIRS[d][1]) * N; open[c][d] = open[n][(d + 2) % 4] = true; };
  const seen = new Uint8Array(N * N), stack = [0];
  seen[0] = 1;
  while (stack.length) {
    const c = stack[stack.length - 1], x = c % N, z = c / N | 0;
    const opts = [0, 1, 2, 3].filter(d => inside(x + DIRS[d][0], z + DIRS[d][1]) && !seen[x + DIRS[d][0] + (z + DIRS[d][1]) * N]);
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[r() * opts.length | 0];
    link(c, d); seen[x + DIRS[d][0] + (z + DIRS[d][1]) * N] = 1; stack.push(x + DIRS[d][0] + (z + DIRS[d][1]) * N);
  }
  for (let i = 0; i < N * N / 4; i++) {   // loops
    const c = r() * N * N | 0, d = r() * 4 | 0;
    if (inside(c % N + DIRS[d][0], (c / N | 0) + DIRS[d][1])) link(c, d);
  }
  const H = {seed, open, start: (N - 1) * N + (N >> 1)};   // front door: south wall of the bottom-middle room
  // Lamps: farthest-point picks, so they spread across the house. Never within 3 rooms of the door.
  const fromStart = bfs(H, H.start).dist;
  H.lamps = [];
  const far = new Array(N * N).fill(1e9);
  for (let k = 0; k < 5; k++) {
    let best = -1, score = -1;
    for (let c = 0; c < N * N; c++) {
      if (fromStart[c] < 3 || H.lamps.includes(c)) continue;
      const s = Math.min(far[c], k ? 1e9 : fromStart[c]) + r() * .5;
      if (s > score) { score = s; best = c; }
    }
    H.lamps.push(best);
    const d = bfs(H, best).dist;
    for (let c = 0; c < N * N; c++) far[c] = Math.min(far[c], d[c]);
  }
  const free = [...Array(N * N).keys()].filter(c => c !== H.start && !H.lamps.includes(c));
  for (let i = free.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [free[i], free[j]] = [free[j], free[i]]; }
  H.batteries = free.slice(0, 4);
  // Furniture: one or two pieces tucked into room corners, clear of the centre lines it walks on.
  H.furniture = [];
  for (const c of free.slice(4)) if (r() < .6) {
    const [cx, cz] = centre(c), sx = r() < .5 ? -1 : 1, sz = r() < .5 ? -1 : 1;
    H.furniture.push({x: cx + sx * 1.45, z: cz + sz * 1.45, w: .7, d: .7, h: .8 + r() * 1.3, kind: r() * 3 | 0});
  }
  H.rects = walls(H);
  return H;
}

// Wall pieces as axis-aligned rectangles {x0, z0, x1, z1, h}. An open edge becomes two door jambs and a lintel.
function walls(H) {
  const out = [], t = WALL / 2, j = (C - DOOR) / 2;
  const edge = (x0, z0, x1, z1, opened) => {   // a horizontal (z0 === z1) or vertical edge
    const hor = z0 === z1, len = hor ? x1 - x0 : z1 - z0;
    const piece = (a, b, lintel) => out.push(hor ? {x0: x0 + a, z0: z0 - t, x1: x0 + b, z1: z0 + t, lintel} : {x0: x0 - t, z0: z0 + a, x1: x0 + t, z1: z0 + b, lintel});
    if (!opened) return piece(0, len);
    piece(0, j); piece(len - j, len); piece(j, len - j, true);
  };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const c = x + z * N, X = x * C, Z = z * C;
    if (z === 0) edge(X, Z, X + C, Z, false);
    if (x === 0) edge(X, Z, X, Z + C, false);
    edge(X, Z + C, X + C, Z + C, H.open[c][1]);
    edge(X + C, Z, X + C, Z + C, H.open[c][0]);
  }
  for (const f of H.furniture) out.push({x0: f.x - f.w / 2, z0: f.z - f.d / 2, x1: f.x + f.w / 2, z1: f.z + f.d / 2, furniture: f});
  return out;
}

// Push a circle out of every solid rectangle (lintels are overhead, so they don't block).
function collide(rects, x, z, r) {
  for (let pass = 0; pass < 2; pass++) for (const w of rects) {
    if (w.lintel || x < w.x0 - r || x > w.x1 + r || z < w.z0 - r || z > w.z1 + r) continue;
    const px = Math.max(w.x0, Math.min(x, w.x1)), pz = Math.max(w.z0, Math.min(z, w.z1));
    let dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d < 1e-6) {   // centre inside the box: leave by the nearest side
      const m = [x - w.x0, w.x1 - x, z - w.z0, w.z1 - z], k = m.indexOf(Math.min(...m));
      [dx, dz, d] = [[-1, 0], [1, 0], [0, -1], [0, 1]][k].concat(1);
      if (k < 2) x = (k ? w.x1 : w.x0) + dx * r; else z = (k === 3 ? w.z1 : w.z0) + dz * r;
      continue;
    }
    x = px + dx / d * r; z = pz + dz / d * r;
  }
  return [x, z];
}

// Can a line at eye height get from a to b without passing through a wall or tall furniture?
function clear(rects, ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .2);
  for (let i = 1; i < n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    for (const w of rects) if (!w.lintel && (!w.furniture || w.furniture.h > 1.5) && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1) return false;
  }
  return true;
}

// Where it should walk next: the far end of the line it's on, or its own room's centre, or straight at you.
function waypoint(H, cx, cz, px, pz, blocked) {
  const here = cellAt(cx, cz), you = cellAt(px, pz);
  if (here === you) return [px, pz];
  const p = path(H, here, you, blocked);
  if (!p) return null;
  const [ax, az] = centre(here), [bx, bz] = centre(p[1]);
  const onLine = ax === bx ? Math.abs(cx - ax) < .05 : Math.abs(cz - az) < .05;
  return onLine || Math.hypot(cx - ax, cz - az) < .05 ? [bx, bz] : [ax, az];
}

// How far it may move this frame. While it stalks, it borrows your steps: walk and it walks a little slower,
// run and it hears you. Later in the night it stops waiting for you. In the chase it simply runs.
function budget({moved, running, lit, dt, chaseT, stillT}) {
  if (chaseT >= 0) return dt * chaseSpeed(chaseT);
  let b = moved * (running ? 1.3 : .78 + .05 * lit);
  if (lit >= 3) b += dt * (.25 + .08 * (lit - 3));
  else if (stillT > 15) b += dt * .2;
  return b;
}
const chaseSpeed = t => Math.min(3.2, 2.6 + .05 * t);

// Sprint stamina. Empty it and you're winded until it's back over 1.5 s.
function stamina(s, wantRun, dt) {
  const running = wantRun && s.v > 0 && !s.winded;
  s.v = running ? Math.max(0, s.v - dt) : Math.min(STAM, s.v + dt * REGEN);
  if (s.v === 0) s.winded = true;
  if (s.winded && s.v > 1.5) s.winded = false;
  return running;
}

// The race to the door. In the chase it runs along your trail, so it is always behind you. Given the length of your
// route and its head start along the trail, returns the closest it gets (metres); zero means it caught you.
function race(L, gap, sprint = true) {
  const s = {v: STAM, winded: false}, dt = 1 / 30;
  let you = 0, it = -gap, t = 0, closest = gap;
  while (you < L) {
    you += (stamina(s, sprint, dt) ? RUN : WALK) * dt; it += chaseSpeed(t) * dt; t += dt;
    closest = Math.min(closest, you - it);
    if (closest <= 0) return 0;
  }
  return closest;
}
// Its head start when the lights go: the smallest that still leaves 2.5 m at the closest point if you sprint.
function chaseGap(L) {
  let g = 2;
  while (race(L, g) < 2.5) g++;
  return g;
}
// Metres from a lamp in room `lamp` to the front door.
const doorRun = (H, lamp) => 1.5 + (path(H, lamp, H.start).length - 1) * C + C / 2;

if (typeof module !== "undefined") module.exports = {N, C, DOOR, WALL, DIRS, WALK, RUN, STAM, rng, centre, cellAt, neighbours, bfs, path, house, walls, collide, clear, waypoint, budget, chaseSpeed, stamina, race, chaseGap, doorRun};
