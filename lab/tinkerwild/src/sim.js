'use strict';
// Machines. A body is one rigid grid of parts; breaking a part splits it into connected pieces that live on their own.
const G = { bodies: [], shots: [], picks: [], fx: [], beams: [], t: 0, me: null, shake: 0 };
const SND = { play() { } }; // main.js replaces play
const key = (x, y) => x * 1000 + y;

function makeBody(bp, x, y, o = {}) {
  const b = { x: 0, y: 0, vx: 0, vy: 0, a: o.a || 0, w: 0, cx: 0, cy: 0, team: o.team ?? 0, ai: o.ai || null, kind: o.kind || null, fixed: !!o.fixed,
    ctrl: { x: 0, y: 0, r: 0, fire: false, drill: false, hook: false, tx: 0, ty: 0, keys: {} }, level: true, e: 60, cap: 60, eff: 1, loose: !!o.loose, age: 0, hitT: 9, ground: 9, wet: 0, grace: 0 };
  b.parts = bp.map(norm).map(p => ({ ...p, hp: p.hp ?? ps(p).hp, aim: 0, cd: Math.random() * .5, spin: 0, on: false, sq: 0 }));
  rebuild(b);
  b.e = b.cap;
  const c = Math.cos(b.a), s = Math.sin(b.a); // x, y is where cell (0,0) goes
  b.x = x + c * b.cx - s * b.cy; b.y = y + s * b.cx + c * b.cy;
  return b;
}
function rebuild(b) { // recompute everything derived from the part list
  const ox = b.cx, oy = b.cy; let m = 0, cx = 0, cy = 0;
  b.map = new Map(); b.core = null; b.cap = 30; b.gen = 0;
  for (const p of b.parts) {
    const P = ps(p), o = ((p.s || 1) - 1) / 2; b.map.set(key(p.x, p.y), p); m += P.m; cx += (p.x + o) * P.m; cy += (p.y + o) * P.m;
    if (p.id === 'core') { b.core = p; b.cap += 30; b.gen += 10; }
    b.cap += P.cap || 0; if (p.id !== 'solar') b.gen += P.gen || 0;
  }
  for (const p of b.parts) { p.mods = null; const s = p.s; if (s > 1) for (const [x, y] of foot(p.x, p.y, s).slice(1)) { const q = b.map.get(key(x, y)); if (q?.id === 'mount') q.of = p; } }
  for (const p of b.parts) if (PARTS[p.id].mod) { const fed = new Set(); for (const [fx, fy] of foot(p.x, p.y, p.s || 1)) for (const [dx, dy] of DIRS) { const q = b.map.get(key(fx + dx, fy + dy)), w = q && (q.of || q); if (w && w !== p && !fed.has(w) && PARTS[w.id].aim && PARTS[w.id].dmg) { fed.add(w); w.mods ||= {}; w.mods[p.id] = (w.mods[p.id] || 0) + (p.s || 1) ** 2; } } } // a big mod counts as size² small ones
  b.m = m; b.cx = cx / m; b.cy = cy / m; b.I = 0; b.r = 0;
  const pts = new Map(); b.edge = [];
  for (const p of b.parts) {
    const P = ps(p), z = p.s || 1, dx = p.x + (z - 1) / 2 - b.cx, dy = p.y + (z - 1) / 2 - b.cy, q = dx * dx + dy * dy;
    b.I += P.m * (q + .3 * z * z); b.r = Math.max(b.r, Math.sqrt(q) + .5 + z / 2);
    p.out = !b.map.has(key(p.x + 1, p.y)) || !b.map.has(key(p.x - 1, p.y)) || !b.map.has(key(p.x, p.y + 1)) || !b.map.has(key(p.x, p.y - 1));
    if (!p.out) continue; b.edge.push(p);
    if (P.r || p.of && PARTS[p.of.id].r) continue;
    const s = p.id === 'balloon' ? .62 : .48;
    for (let i = 0; i < 4; i++) {
      if (p.id === 'wedge' && i === (p.rot + 2) % 4) continue; // the cut corner
      const sx = i === 2 || i === 3 ? 1 : -1, sy = i === 0 || i === 3 ? 1 : -1; // BL TL TR BR
      pts.set(Math.round(p.x * 2 + sx) * 999 + Math.round(p.y * 2 + sy), { x: p.x + sx * s, y: p.y + sy * s, p });
    }
  }
  b.pts = [...pts.values()];
  b.wheels = b.parts.filter(p => PARTS[p.id].r);
  // Air inside a hull floats too. ponytail: "hull" = solid below and on both sides in the machine's own frame, even when capsized.
  b.hull = [];
  const xs = b.parts.map(p => p.x), ys = b.parts.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys), y0 = Math.min(...ys);
  const span = {}; for (const p of b.parts) { const r = span[p.y] ||= [1e9, -1e9]; r[0] = Math.min(r[0], p.x); r[1] = Math.max(r[1], p.x); }
  for (let x = x0 + 1; x < x1; x++) { let floor = false; for (let y = y1; y >= y0; y--) { if (b.map.has(key(x, y))) floor = true; else if (floor && span[y] && span[y][0] < x && span[y][1] > x) b.hull.push({ x, y }); } }
  // Keep cell positions where they were when the centre of mass moves.
  const dx = b.cx - ox, dy = b.cy - oy, c = Math.cos(b.a), s = Math.sin(b.a), rx = c * dx - s * dy, ry = s * dx + c * dy;
  b.x += rx; b.y += ry; b.vx -= b.w * ry; b.vy += b.w * rx;
}
function toWorld(b, lx, ly) { const c = Math.cos(b.a), s = Math.sin(b.a), x = lx - b.cx, y = ly - b.cy; return [b.x + c * x - s * y, b.y + s * x + c * y]; }
function toLocal(b, x, y) { const c = Math.cos(b.a), s = Math.sin(b.a); x -= b.x; y -= b.y; return [c * x + s * y + b.cx, -s * x + c * y + b.cy]; }
const partAt = (b, x, y) => { const [lx, ly] = toLocal(b, x, y); return b.map.get(key(Math.round(lx), Math.round(ly))); };
function velAt(b, x, y) { return [b.vx - b.w * (y - b.y), b.vy + b.w * (x - b.x)]; }
function push(b, x, y, fx, fy, dt) { if (b.fixed) return; b.vx += fx / b.m * dt; b.vy += fy / b.m * dt; b.w += ((x - b.x) * fy - (y - b.y) * fx) / b.I * dt; }

// Flood fill into connected pieces. The piece with the cockpit (or the biggest) stays in b, the rest become new bodies.
function split(b) {
  const left = new Set(b.parts), groups = [];
  const cut = (p, dx, dy) => p.id === 'decoupler' && p.cut && DIRS[p.rot][0] === dx && DIRS[p.rot][1] === dy;
  while (left.size) {
    const g = [], st = [left.values().next().value]; left.delete(st[0]);
    while (st.length) {
      const p = st.pop(); g.push(p);
      for (const [dx, dy] of DIRS) { const q = b.map.get(key(p.x + dx, p.y + dy)); if (q && left.has(q) && !cut(p, dx, dy) && !cut(q, -dx, -dy)) { left.delete(q); st.push(q); } }
    }
    groups.push(g);
  }
  if (groups.length < 2) return;
  groups.sort((p, q) => q.includes(b.core) - p.includes(b.core) || q.length - p.length);
  const frac = b.e / b.cap;
  for (const g of groups.slice(1)) {
    const n = Object.assign({}, b, { ctrl: b.ctrl === G.me?.ctrl ? b.ctrl : { x: 0, y: 0, r: 0, keys: {} }, ai: null, loose: true, age: 0, grace: .35, parts: g, hook: null });
    rebuild(n); n.e = n.cap * frac;
    if (g.some(p => p.id === 'anchor')) { n.fixed = true; n.vx = n.vy = n.w = 0; }
    b.grace = .35; G.bodies.push(n);
  }
  b.parts = groups[0]; rebuild(b);
}
function boom(x, y, r, dmg, team) { // team null hurts everyone
  G.fx.push({ k: 'boom', x, y, r, t: 0, life: .45 }); SND.play('boom', x, y, r); shake(x, y, r * .12);
  for (let i = 0; i < r * 4; i++) spark(x, y, 14, i % 2 ? '#ffd23f' : '#5a5266', .7, .35);
  dig(x, y, r * .75, 0, mined);
  for (const b of [...G.bodies]) {
    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy); if (d > b.r + r) continue;
    const dir = d || 1, f = dmg * 1.1 * clamp(1 - (d - b.r) / r, 0, 1);
    if (!b.fixed) { b.vx += dx / dir * f / (b.m + 4); b.vy += dy / dir * f / (b.m + 4); }
    if (team !== null && b.team === team) continue;
    const seen = new Set(); for (const p of [...b.parts]) { const [px, py] = toWorld(b, p.x, p.y), q = Math.hypot(px - x, py - y), w = p.of || p; if (q < r && !seen.has(w)) { seen.add(w); hurt(b, p, dmg * (1 - q / r * .7)); } }
  }
}
const spark = (x, y, v, col, life = .5, s = .15) => { if (G.fx.length < 500) { const a = Math.random() * 6.3, q = Math.random() * v; G.fx.push({ k: 'p', x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 2, col, s, t: 0, life: life * (.5 + Math.random()) }); } };
function shake(x, y, v) { if (G.me) G.shake = Math.min(1.2, G.shake + v * clamp(1 - Math.hypot(x - G.me.x, y - G.me.y) / 60, 0, 1)); }
function mined(ix, iy, ore) {
  if (Math.random() < .3) spark(ix, iy, 6, '#8a6a55', .6, .2);
  if (ore >= 0) G.picks.push({ x: ix, y: iy, vx: (Math.random() - .5) * 5, vy: -3, v: ORES[ore][1], col: ORES[ore][2], ore: true, t: 0 });
}
function hurt(b, p, dmg) {
  if (p.of && !p.of.dead) p = p.of; // a big part takes the hits on all its cells
  if (p.dead || dmg <= 0) return;
  if (b === G.me && G.god) return;
  p.hp -= dmg * (p.id === 'core' ? .6 : 1); p.flash = .08; if (dmg > .5) b.hitT = 0;
  if (p.hp > 0) return;
  p.dead = true; b.broken = true;
  if (p.s > 1) for (const q of b.parts) if (q.of === p) q.dead = true;
}
function breakParts(b) {
  b.broken = false;
  const dead = b.parts.filter(p => p.dead); if (!dead.length) return;
  const pos = dead.map(p => toWorld(b, p.x, p.y)), hadCore = b.core && b.core.dead;
  b.parts = b.parts.filter(p => !p.dead);
  dead.forEach((p, i) => { for (let k = 0; k < 4; k++) spark(...pos[i], 9, '#c9b8a0', .7, .25); SND.play('crack', ...pos[i]); });
  if (b.parts.length) { rebuild(b); split(b); } else { b.gone = true; b.core = null; }
  if (hadCore) { b.ai = null; b.loose = true; b.age = 0; game.coreLost(b, pos[dead.findIndex(p => p.id === 'core')]); }
  dead.forEach((p, i) => { const z = p.s || 1, c = (z - 1) / 2; if (p.id === 'reactor') boom(pos[i][0] + c, pos[i][1] + c, 6 * (1 + .5 * (z - 1)), 150 * z * z, null); if (p.id === 'tnt') boom(pos[i][0] + c, pos[i][1] + c, ps(p).blast, ps(p).dmg, null); });
}

function nearestFoe(b, x, y, range) {
  let best = null, bd = range;
  for (const o of G.bodies) if (o.team !== b.team && o.core && !o.gone) { const d = Math.hypot(o.x - x, o.y - y) - o.r * .5; if (d < bd) { bd = d; best = o; } }
  return best;
}
function active(b, p, P, foe) { // how hard the part should run, 0..1
  const c = b.ctrl, [ux, uy] = DIRS[p.rot];
  switch (p.trig) {
    case 'always': return 1;
    case 'k1': case 'k2': case 'k3': case 'k4': case 'k5': return c.keys[p.trig] ? 1 : 0;
    case 'near': return foe ? 1 : 0;
    case 'ground': return b.alt < 8 ? 1 : 0;
    case 'fall': return b.vy > 7 ? 1 : 0;
    case 'tiltl': return Math.sin(b.a) < -.12 ? 1 : 0;
    case 'tiltr': return Math.sin(b.a) > .12 ? 1 : 0;
    case 'hurt': return b.core && b.core.hp < PARTS.core.hp / 2 ? 1 : 0;
    case 'loose': return b.loose ? 1 : 0;
    case 'blink': return G.t % 2 < 1 ? 1 : 0;
  }
  if (b.loose && !b.fixed) return 0; // default controls only reach parts still attached to a cockpit
  if (P.thrust) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a); if ((ca * ux - sa * uy) * c.x + (sa * ux + ca * uy) * c.y > .3) return 1; // the way it points on screen, so W is up even when you are upside down
    const tq = ((p.x - b.cx) * uy - (p.y - b.cy) * ux); // would firing turn us the way Q / E asks?
    return c.r && tq * c.r > 1.2 && Math.abs(c.x) + Math.abs(c.y) < .3 ? .5 : 0;
  }
  if (p.id === 'balloon') return 1;
  if (p.id === 'spring') return c.y < -.3 ? 1 : 0;
  if (p.id === 'grapple') return c.hook ? 1 : 0;
  if (p.id === 'drill') return c.drill ? 1 : 0;
  if (p.id === 'saw') return b.foe ? 1 : 0;
  if (p.id === 'warp') return 0;
  if (P.r) return 1;
  if (p.id === 'lamp') return 1;
  if (P.aim && b.fixed) return foe ? 1 : 0; // turrets on bases defend themselves
  return c.fire ? 1 : 0;
}

function runParts(b, dt) {
  const c = Math.cos(b.a), s = Math.sin(b.a), air = airAt(b.y), [gx, gy] = b.g;
  let need = 0; const free = b.team === 1 && !b.mirror; // grunts get free energy; a copy of you runs on its own reactors
  const inSun = surfaceY(b.x) > b.y - 3;
  const gen = b.gen + (b.fixed ? 10 : 0) + (inSun ? b.parts.reduce((n, p) => n + (p.id === 'solar' ? 4 * (p.s || 1) ** 2 : 0), 0) : 0);
  b.foe = nearestFoe(b, b.x, b.y, 45);
  let gt = b.core ? 80 : 0, hooked = false; // turning torque
  b.shield = 0; if (b.e < 4) b.down = true; else if (b.e > b.cap * .4) b.down = false; // a drained shield stays off for a while
  for (const p of b.parts) {
    const P = ps(p), z = p.s || 1, A = z * z; if (p.flash > 0) p.flash -= dt;
    if (p.id === 'gyro') { gt += P.torque * b.eff; need += P.use; continue; }
    if (!P.use && !P.jump && p.id !== 'balloon' && p.id !== 'wing' && p.id !== 'decoupler' && p.id !== 'tnt' && p.id !== 'spring') continue;
    const on = p.id === 'wing' ? 1 : active(b, p, P, b.foe); p.on = on > 0; if (p.cd > 0) p.cd -= dt; if (p.sq > 0) p.sq -= dt * 4;
    if (!on) continue;
    const o = (z - 1) / 2, [x, y] = toWorld(b, p.x + o, p.y + o), [ux, uy] = DIRS[p.rot], dx = c * ux - s * uy, dy = s * ux + c * uy, e = b.eff;
    if (P.thrust) {
      const wet = isWater(x, y), v = velAt(b, x, y), along = v[0] * dx + v[1] * dy;
      let f = P.thrust * on * e; if (p.id === 'prop') f *= (wet ? 1.1 : air) * clamp(1.15 - along / 45, 0, 1.15);
      push(b, x, y, dx * f, dy * f, dt); need += P.use * on; p.spin += dt * 25 * e;
      if (p.id === 'thruster' && Math.random() < .4) G.fx.push({ k: 'p', x: x - dx * (.9 + o), y: y - dy * (.9 + o), vx: b.vx - dx * 14 + Math.random() * 3 - 1.5, vy: b.vy - dy * 14 + Math.random() * 3 - 1.5, col: air > .1 ? '#e9e4f0' : '#ffb35c', s: .3, t: 0, life: .5, puff: 1 });
      if (wet && Math.random() < .2) spark(x - dx, y - dy, 3, '#dff8ff', .5, .15);
    } else if (p.id === 'wing') {
      const v = velAt(b, x, y), sp = Math.hypot(v[0], v[1]); let nx = s, ny = -c; // machine-up
      if (p.rot % 2) { nx = c; ny = s; }
      const vn = v[0] * nx + v[1] * ny, vt = v[0] * -ny + v[1] * nx, wet = isWater(x, y) ? 4 : 1;
      let f = -.5 * sp * vn * Math.max(air, wet > 1 ? 1 : 0) * wet; if (!(p.rot % 2)) f += .05 * vt * vt * air;
      const cap = b.m * 60; f = clamp(f * A, -cap, cap); push(b, x, y, nx * f, ny * f, dt);
    } else if (p.id === 'balloon') {
      let f = P.lift * air * air * Math.max(0, gy / 10);
      if (p.trig === 'auto' && !b.loose && b.ctrl.y > -.2) f = Math.min(f, b.m * Math.max(0, b.ctrl.y > .2 ? gy * .4 : gy + b.vy * 2.5) * A / b.parts.reduce((n, q) => n + (q.id === 'balloon') * (q.s || 1) ** 2, 0)); // hold height, or sink; big balloons take a bigger share
      push(b, x, y, 0, -f, dt);
    } else if (p.id === 'hover') {
      const R = 5 + o * 2; let h = o; for (; h < R; h += .5) if (density(x - dx * h, y - dy * h) > 0 || isWater(x - dx * h, y - dy * h)) break;
      if (h < R) { const v = velAt(b, x, y), vn = v[0] * dx + v[1] * dy, f = clamp((R - h) * 22 - vn * 12, 0, 110) * e * A; push(b, x, y, dx * f, dy * f, dt); }
      need += P.use;
    } else if (p.id === 'spring') {
      if (p.cd <= 0 && (density(x - dx * (.9 + o), y - dy * (.9 + o)) > 0 || density(x - dx * (1.5 + o), y - dy * (1.5 + o)) > 0)) { push(b, x, y, dx * 48 * A, dy * 48 * A, 1); p.cd = .8; p.sq = 1; SND.play('spring', x, y); }
    } else if (p.id === 'drill') {
      need += P.use; p.spin += dt * 30; const hx = x + dx * (.9 + o), hy = y + dy * (.9 + o);
      p.grind = (p.grind || 0) + dt * 7 * e / (1 + Math.max(0, hy - surfaceY(hx)) / 160); // density is stored in coarse steps, so bite in lumps
      if (p.grind > .2) { p.bite = dig(hx, hy, 1.5 * z, p.grind, mined); p.grind = 0; }
      if (p.bite) {
        const v = velAt(b, x, y), al = v[0] * dx + v[1] * dy; if (al < 5) push(b, x, y, dx * 45 * e * A, dy * 45 * e * A, dt); // a biting drill drags you along
        if (Math.random() < .15) { spark(hx, hy, 7, biomeColor(hx), .5, .2); SND.play('drill', x, y); }
      }
      for (const o of G.bodies) if (o !== b && o.team !== b.team && Math.hypot(o.x - hx, o.y - hy) < o.r + 1) { const q = partAt(o, hx, hy); if (q) hurt(o, q, 90 * A * dt); }
    } else if (p.id === 'saw') { // the blade's front edge, as wide as the saw
      const n = z; need += P.use; p.spin += dt * 30;
      for (const t of [n / 2 + .3, n / 2 + .8]) for (let l = -(n - 1) / 2; l <= (n - 1) / 2; l++) { const hx = x + dx * t - dy * l, hy = y + dy * t + dx * l; for (const o of G.bodies) if (o !== b && o.team !== b.team && Math.hypot(o.x - hx, o.y - hy) < o.r + 1) { const q = partAt(o, hx, hy); if (q) { hurt(o, q, P.dmg * dt * e / n); if (Math.random() < .25) spark(hx, hy, 5, '#ffe28a', .4, .15); } } }
    } else if (p.id === 'warp') {
      if (p.cd <= 0 && b.e >= P.jump) {
        const j = 14 * (1 + .25 * (z - 1)), clear = b.parts.every(q => { const [qx, qy] = toWorld(b, q.x, q.y); return density(qx + dx * j, qy + dy * j) < -.2; });
        if (clear) { spark(b.x, b.y, 16, '#c79bff', 1.2, .35); b.x += dx * j; b.y += dy * j; b.hook = null; b.e -= P.jump; spark(b.x, b.y, 16, '#c79bff', 1.2, .35); SND.play('warp', b.x, b.y); } else SND.play('no');
        p.cd = clear ? 1.5 : .5;
      }
    } else if (p.id === 'repair') {
      const q = b.parts.find(q => q.hp < ps(q).hp); if (q) { q.hp = Math.min(ps(q).hp, q.hp + 14 * A * dt * e); need += 5; p.spin += dt * 4; }
    } else if (p.id === 'decoupler') {
      if (!p.cut) { p.cut = true; b.resplit = true; push(b, x, y, -dx * 12, -dy * 12, 1); SND.play('pop', x, y); }
    } else if (p.id === 'tnt') { if (!p.dead) { p.hp = 0; p.dead = true; b.broken = true; } }
    else if (p.id === 'shield') { if (p.down > 0) { if ((p.down -= dt) <= 0) p.sp = P.pool * .5; } else { p.sp = Math.min(P.pool, (p.sp ?? P.pool) + P.regen * dt * e); if (!b.down) b.shield = 1; } need += P.use; }
    else if (p.id === 'grapple') { need += P.use; hooked = true; grapple(b, p, x, y, dt); }
    else if (P.aim) need += weapon(b, p, P, x, y, dt) || 0;
  }
  if (!hooked) b.hook = null;
  // Wheels: a spring along the ground normal plus a motor along the tangent.
  for (const p of b.wheels) {
    const P = ps(p), o = ((p.s || 1) - 1) / 2, on = active(b, p, P, b.foe), [x, y] = toWorld(b, p.x + o, p.y + o), pen = density(x, y) + P.r + .12;
    p.spin += (p.vs || 0) * dt; if (pen <= 0) { p.vs = lerp(p.vs || 0, b.ctrl.x * 20, dt * 3); continue; }
    const [nx, ny] = normalAt(x, y), v = velAt(b, x - nx * P.r, y - ny * P.r), vn = v[0] * nx + v[1] * ny, tx = -ny, ty = nx, vt = v[0] * tx + v[1] * ty;
    const share = b.m / b.wheels.length, N = clamp(Math.min(pen, .7) * share * 90 - vn * share * 13, 0, share * 250);
    push(b, x, y, nx * N, ny * N, dt); b.ground = 0;
    const drive = p.trig === 'auto' ? b.ctrl.x : on, want = b.loose && !on ? 0 : drive * 27, mot = P.motor * (drive ? e1(b) : .6);
    let f = clamp((want - vt) * share * 6, -mot, mot); const grip = N * 1.4 + 2; f = clamp(f, -grip, grip);
    push(b, x - nx * P.r, y - ny * P.r, tx * f, ty * f, dt); p.vs = vt / P.r; if (drive) need += P.use;
    if (drive && Math.abs(want - vt) > 12 && Math.random() < .12) spark(x - nx * P.r, y - ny * P.r, 4, biomeColor(x), .5, .2);
  }
  // Balance: hold level unless turning. Space has no level.
  if (gt && !b.fixed) {
    const max = gt * (b.ai ? 30 : 1) / b.I, flat = b.level && Math.hypot(gx, gy) > 1.5 ? Math.atan2(gx, gy) * -1 : null;
    let want = b.ctrl.r ? (b.ctrl.r * 3.2 - b.w) * 8 : -b.w * 3;
    if (!b.ctrl.r && flat !== null) { let d = (b.a - flat) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; want = -d * 14 - b.w * 6; }
    b.w += clamp(want, -max, max) * dt;
  }
  b.need = need; b.gens = gen;
  if (free) { b.eff = 1; b.e = Math.min(b.cap, b.e + 7 * dt); }
  else { b.e = clamp(b.e + (gen - need) * dt, 0, b.cap); b.eff = b.e > .5 || gen >= need ? 1 : clamp(gen / (need || 1), .15, 1); }
}
const e1 = b => b.eff;
const biomeColor = x => BIOMES[biomeAt(x)].earth;

function aimAt(b, x, y, P) { // where to shoot: the cursor for the player, a led target for everyone else
  if (b === G.me && !b.auto) return [b.ctrl.tx, b.ctrl.ty];
  const o = b.foe; if (!o) return null;
  const t = P.speed ? Math.hypot(o.x - x, o.y - y) / P.speed : 0;
  return [o.x + (o.vx - b.vx) * t * .7, o.y + (o.vy - b.vy) * t * .7 - (P.arc ? 5 * t * t : 0)];
}
function weapon(b, p, P, x, y, dt) {
  const t = aimAt(b, x, y, P); if (!t) return 0;
  const ang = Math.atan2(t[1] - y, t[0] - x); p.aim = ang - b.a;
  const M = p.mods || {}, kb = modK(M.barrel), kl = modK(M.loader), ke = modK(M.boom), ka = modK(M.accel), kd = 1 + .35 * modK(M.heavy), kc = 1 + .4 * modK(M.charge), foe = b.team === 1 && !b.mirror, use = P.use * (1 + .5 * kl), kind = baseOf(p.id), big = P.size || 1;
  if (kind === 'laser') {
    if (!b.eff || (b.team !== 1 && b.e < 1)) return use;
    if (b.team === 1 && !b.mirror && (G.t + p.x * .3) % 2.5 > .7) return 0; // enemies pulse
    const ux = Math.cos(ang), uy = Math.sin(ang), range = 45 * (1 + .4 * kb); let d = 1, hit = null;
    const near = G.bodies.filter(o => o.team !== b.team && !o.gone && Math.hypot(o.x - x, o.y - y) < o.r + range);
    for (; d < range && !hit; d += .4) { const qx = x + ux * d, qy = y + uy * d; if (density(qx, qy) > 0) break; for (const o of near) { if (Math.hypot(o.x - qx, o.y - qy) > o.r) continue; const q = partAt(o, qx, qy); if (q) { hit = q; hurt(o, q, P.dmg * dt * (1 + .4 * kl) * kd * (foe ? .4 : 1) * (b.hot || 1)); break; } } }
    G.beams.push({ x, y, x2: x + ux * d, y2: y + uy * d, team: b.team, w: big }); if (Math.random() < .3) spark(x + ux * d, y + uy * d, 5, '#ff9ad5', .3);
    return use;
  }
  if (p.cd > 0) return use * .5;
  p.cd = 1 / (P.rate * (1 + .4 * kl)) * (foe ? 2.2 : 1) * (.9 + Math.random() * .2) / Math.max(.3, b.eff); p.sq = 1;
  if (kind === 'coil') { // instant, pierces parts, ignores shields
    const ux = Math.cos(ang), uy = Math.sin(ang), range = P.range * (1 + .4 * kb), hit = new Set(); let d = 1, n = P.pierce + Math.min(3, M.pierce || 0);
    const near = G.bodies.filter(o => o.team !== b.team && !o.gone && Math.hypot(o.x - x, o.y - y) < o.r + range);
    for (; d < range && n > 0; d += .4) { const qx = x + ux * d, qy = y + uy * d; if (density(qx, qy) > 0) break; for (const o of near) { if (Math.hypot(o.x - qx, o.y - qy) > o.r) continue; const q = partAt(o, qx, qy); if (q && !hit.has(q.of || q)) { hit.add(q.of || q); hurt(o, q, P.dmg * kd * (foe ? .5 : 1) * (b.hot || 1)); n--; } } }
    for (let k = 1.5; k < d; k += 1.1 / big) spark(x + ux * k, y + uy * k, 1.5, k % 2 < 1.1 ? '#bfe6ff' : '#fff', .35, .1 + .1 * big);
    push(b, x, y, -ux * 30 * big * big, -uy * 30 * big * big, 1); shake(x, y, .15 * big); SND.play(p.id, x, y); return use;
  }
  let ux, uy; for (let i = 0; i < (P.pellets || 1); i++) {
    const a = ang + (Math.random() - .5) * ((foe ? .16 : .03) + (P.spread || 0)) * (1 - .35 * kb), sp = P.speed * (foe ? .75 : 1) * (1 + .5 * ka) * (P.pellets ? .85 + Math.random() * .3 : 1); ux = Math.cos(a); uy = Math.sin(a);
    G.shots.push({ x: x + ux * .9, y: y + uy * .9, vx: b.vx + ux * sp, vy: b.vy + uy * sp, team: b.team, dmg: P.dmg * kd * (foe ? .5 : 1) * (b.hot || 1) * (1 - .15 * ke), blast: ((P.blast || 0) + 1.5 * ke) * kc, arc: P.arc, pierce: Math.min(3, M.pierce || 0), k: kind, size: big, t: (P.life || (kind === 'missile' ? 3.5 : 2.2)) * (1 + .4 * kb), from: b });
  }
  push(b, x, y, -ux * (P.dmg || 5) * .15 * (P.pellets || 1), -uy * (P.dmg || 5) * .15 * (P.pellets || 1), 1); SND.play(p.id, x, y);
  return use;
}
function grapple(b, p, x, y, dt) {
  let h = b.hook;
  if (!h) {
    const a = Math.atan2(b.ctrl.ty - y, b.ctrl.tx - x), ux = Math.cos(a), uy = Math.sin(a);
    for (let d = 1.2; d < 45; d += .4) {
      const qx = x + ux * d, qy = y + uy * d; if (density(qx, qy) > 0) { h = { x: qx, y: qy }; break; }
      for (const o of G.bodies) if (o !== b && Math.hypot(o.x - qx, o.y - qy) < o.r && partAt(o, qx, qy)) { const [lx, ly] = toLocal(o, qx, qy); h = { o, lx, ly }; break; }
      if (h) break;
    }
    if (!h) return; b.hook = h; SND.play('pop', x, y);
  }
  if (h.o) { if (h.o.gone || !h.o.map.has(key(Math.round(h.lx), Math.round(h.ly)))) return b.hook = null; [h.x, h.y] = toWorld(h.o, h.lx, h.ly); }
  h.p = p; const dx = h.x - x, dy = h.y - y, d = Math.hypot(dx, dy) || 1; if (d < 1.6) return;
  const v = velAt(b, x, y), vr = (v[0] * dx + v[1] * dy) / d, f = clamp((16 - vr) * b.m * 3, 0, b.m * 32);
  push(b, x, y, dx / d * f, dy / d * f, dt); if (h.o) push(h.o, h.x, h.y, -dx / d * f, -dy / d * f, dt);
}

// --- contacts: sequential impulses ---
const cs = [];
function addContact(a, b, x, y, nx, ny, pen, pa, pb) {
  const rax = x - a.x, ray = y - a.y, rbx = b ? x - b.x : 0, rby = b ? y - b.y : 0, ima = a.fixed ? 0 : 1 / a.m, iia = a.fixed ? 0 : 1 / a.I, imb = b && !b.fixed ? 1 / b.m : 0, iib = b && !b.fixed ? 1 / b.I : 0;
  if (!ima && !imb) return;
  const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx, rat = rax * nx + ray * ny, rbt = rbx * nx + rby * ny;
  const c = { a, b, nx, ny, rax, ray, rbx, rby, ima, iia, imb, iib, mn: 1 / (ima + imb + ran * ran * iia + rbn * rbn * iib), mt: 1 / (ima + imb + rat * rat * iia + rbt * rbt * iib), jn: 0, jt: 0, bias: Math.min(4, Math.max(0, pen - .03) * 14) };
  const vn = relN(c), hit = -vn - 11;
  if (hit > 0) { const dm = hit ** 1.3 * 5; if (pa) hurt(a, pa, dm); if (pb) hurt(b, pb, dm); shake(x, y, .15); if (hit > 3) SND.play('thud', x, y); }
  cs.push(c); if (!b) a.ground = 0;
}
const relN = c => (c.a.vx - c.a.w * c.ray - (c.b ? c.b.vx - c.b.w * c.rby : 0)) * c.nx + (c.a.vy + c.a.w * c.rax - (c.b ? c.b.vy + c.b.w * c.rbx : 0)) * c.ny;
function imp(c, px, py) {
  const { a, b } = c; a.vx += px * c.ima; a.vy += py * c.ima; a.w += (c.rax * py - c.ray * px) * c.iia;
  if (b) { b.vx -= px * c.imb; b.vy -= py * c.imb; b.w -= (c.rbx * py - c.rby * px) * c.iib; }
}
function solve() {
  for (let it = 0; it < 8; it++) for (const c of cs) {
    const j = Math.max(0, c.jn + (c.bias - relN(c)) * c.mn), d = j - c.jn; c.jn = j; imp(c, c.nx * d, c.ny * d);
    const tx = -c.ny, ty = c.nx, { a, b } = c, vt = (a.vx - a.w * c.ray - (b ? b.vx - b.w * c.rby : 0)) * tx + (a.vy + a.w * c.rax - (b ? b.vy + b.w * c.rbx : 0)) * ty;
    const m = c.jn * .55, t = clamp(c.jt - vt * c.mt, -m, m), e = t - c.jt; c.jt = t; imp(c, tx * e, ty * e);
  }
}
function collide(list) {
  cs.length = 0;
  for (const b of list) if (!b.fixed) {
    for (const q of b.pts) { const [x, y] = toWorld(b, q.x, q.y); const d = density(x, y); if (d > 0) { const [nx, ny, g] = normalAt(x, y); addContact(b, null, x, y, nx, ny, Math.min(d / Math.max(g, .4), 1.5), q.p, null); } }
    for (const p of b.wheels) { const o = ((p.s || 1) - 1) / 2, [x, y] = toWorld(b, p.x + o, p.y + o), d = density(x, y) + ps(p).r * .55; if (d > 0) { const [nx, ny] = normalAt(x, y); addContact(b, null, x, y, nx, ny, d, velAt(b, x, y)[1] > 17 ? p : null, null); } }
  }
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    let a = list[i], b = list[j]; if (a.grace > 0 && b.grace > 0 || a.fixed && b.fixed) continue;
    if (Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r) continue;
    if (a.edge.length > b.edge.length) [a, b] = [b, a];
    for (const p of a.edge) {
      const [x, y] = toWorld(a, p.x, p.y); if (Math.hypot(x - b.x, y - b.y) > b.r + 1) continue;
      const [lx, ly] = toLocal(b, x, y), ix = Math.round(lx), iy = Math.round(ly);
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        const q = b.map.get(key(ix + u, iy + v)); if (!q) continue;
        const [qx, qy] = toWorld(b, q.x, q.y), dx = x - qx, dy = y - qy, d = Math.hypot(dx, dy); if (d > .96) continue;
        addContact(a, b, (x + qx) / 2, (y + qy) / 2, d ? dx / d : 0, d ? dy / d : -1, .96 - d, p, q);
      }
    }
  }
}

function forces(b, dt) {
  b.g = gravityAt(b.x, b.y); b.age += dt; b.hitT += dt; b.ground += dt; if (b.grace > 0) b.grace -= dt;
  if (!b.fixed) { b.vx += b.g[0] * dt; b.vy += b.g[1] * dt; }
  b.alt = 99; for (let h = 0; h < 20; h += 1) if (density(b.x, b.y + h) > 0 || isWater(b.x, b.y + h)) { b.alt = h; break; }
  runParts(b, dt); if (b.fixed) { b.vx = b.vy = b.w = 0; return; }
  const air = airAt(b.y), sp = Math.hypot(b.vx, b.vy), drag = Math.min(.5, (.02 + .0045 * b.edge.length * sp) * air / b.m * dt);
  if (b.core && b.level && air < .1 && !b.ctrl.x && !b.ctrl.y) { b.vx *= 1 - .5 * dt; b.vy *= 1 - .5 * dt; } // steady mode coasts to a stop in space
  b.vx -= b.vx * drag; b.vy -= b.vy * drag; b.w *= 1 - .5 * air * dt;
  b.wet = 0;
  if (b.y + b.r > 0 && surfaceY(b.x) > -5) {
    const wetCell = (x, y, lift, part) => {
      const [wx, wy] = toWorld(b, x, y), sub = clamp(wy + .5, 0, 1); if (!sub || surfaceY(wx) <= 0) return;
      const v = velAt(b, wx, wy), k = part ? 1 : .3; b.wet++;
      push(b, wx, wy, -v[0] * .3 * k * sub, -lift * 10 * sub - v[1] * 1.3 * k * sub, dt);
      if (part && sub < 1 && sp > 5 && Math.random() < .02) spark(wx, 0, 5, '#e6fbff', .6, .2);
    };
    for (const p of b.parts) wetCell(p.x, p.y, p.id === 'foam' ? 3 : p.id === 'pontoon' ? 2.5 : p.id === 'balloon' ? 2 : p.id !== 'mount' && PARTS[p.id].m > .8 && p.id !== 'core' ? .8 : 1, true);
    for (const h of b.hull) wetCell(h.x, h.y, 1, false);
    if (b.wet) b.w *= Math.max(0, 1 - 1.2 * dt);
  }
}

function stepWorld(dt) { // one frame, split into two physics steps
  const me = G.me, list = G.bodies.filter(b => !b.gone && Math.hypot(b.x - me.x, b.y - me.y) < 220);
  G.t += dt; G.beams.length = 0;
  for (let i = 0; i < 2; i++) {
    const h = dt / 2; if (i) G.beams.length = 0;
    for (const b of list) forces(b, h);
    collide(list); solve();
    for (const b of list) if (!b.fixed) {
      const v = Math.hypot(b.vx, b.vy), k = v > 110 ? 110 / v : 1; b.vx *= k; b.vy *= k; b.w = clamp(b.w, -14, 14);
      b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
    }
    for (const b of list) { if (b.broken) breakParts(b); if (b.resplit) { b.resplit = false; split(b); } }
  }
  stepShots(dt); stepPicks(dt);
  for (const f of G.fx) { f.t += dt; if (f.k === 'p') { f.x += f.vx * dt; f.y += f.vy * dt; if (f.puff) { f.s += dt * 1.2; f.vx *= .95; f.vy *= .95; } else f.vy += 14 * dt; } }
  G.fx = G.fx.filter(f => f.t < f.life);
  for (const b of list) if (b.broken) breakParts(b);
  // Loose wreckage fades, except the player's working pieces and anything anchored.
  for (const b of G.bodies) if (!b.core && !b.fixed && b.age > (b.team === 0 ? 40 : 14)) b.gone = true;
  G.bodies = G.bodies.filter(b => !b.gone);
}
function stepShots(dt) {
  for (const s of G.shots) {
    s.t -= dt; const g = gravityAt(s.x, s.y);
    if (s.arc || s.k === 'dirt') { s.vx += g[0] * dt; s.vy += g[1] * dt; }
    if (s.k === 'missile') {
      const o = nearestFoe(s, s.x, s.y, 70), sp = Math.min(48, Math.hypot(s.vx, s.vy) + 30 * dt), a = Math.atan2(s.vy, s.vx);
      let d = o ? Math.atan2(o.y - s.y, o.x - s.x) - a : 0; d = Math.atan2(Math.sin(d), Math.cos(d));
      const na = a + clamp(d, -(s.team ? 1.4 : 4) * dt, (s.team ? 1.4 : 4) * dt); s.vx = Math.cos(na) * sp; s.vy = Math.sin(na) * sp;
      G.fx.push({ k: 'p', x: s.x, y: s.y, vx: 0, vy: 0, col: '#f4f1ff', s: .2, t: 0, life: .5, puff: 1 });
    }
    const n = Math.ceil(Math.hypot(s.vx, s.vy) * dt / .45), near = G.bodies.filter(o => o.team !== s.team && Math.hypot(o.x - s.x, o.y - s.y) < o.r + 8);
    for (let i = 0; i < n && !s.dead; i++) {
      s.x += s.vx * dt / n; s.y += s.vy * dt / n;
      if (density(s.x, s.y) > 0) { s.dead = true; if (s.k === 'dirt') fill(s.x, s.y, 1.7 * (1 + .5 * ((s.size || 1) - 1))); else if (!s.blast) spark(s.x, s.y, 4, biomeColor(s.x), .3); break; }
      for (const o of near) {
        const sh = o.shield && s.k !== 'dirt' && o.parts.find(p => { if (p.id !== 'shield' || !p.on || p.down > 0) return false; const c = ((p.s || 1) - 1) / 2, [px, py] = toWorld(o, p.x + c, p.y + c); return Math.hypot(px - s.x, py - s.y) < ps(p).rad; });
        if (sh) { s.dead = true; s.blast = 0; o.e -= s.dmg * .35; o.bub = .2; spark(s.x, s.y, 5, '#8fe9ff', .3); if ((sh.sp = (sh.sp ?? ps(sh).pool) - s.dmg) <= 0) { sh.down = 5; SND.play('crack', s.x, s.y); spark(s.x, s.y, 14, '#8fe9ff', 1, .3); } break; }
        if (Math.hypot(o.x - s.x, o.y - s.y) > o.r) continue;
        const q = partAt(o, s.x, s.y); if (q && s.hit?.has(q.of || q)) continue;
        if (q && s.pierce > 0 && !s.blast) { s.pierce--; (s.hit ||= new Set()).add(q.of || q); hurt(o, q, s.dmg); spark(s.x, s.y, 6, '#ffe28a', .3); continue; }
        if (q) { s.dead = true; if (s.k !== 'dirt' && !s.blast) { hurt(o, q, s.dmg); spark(s.x, s.y, 6, '#ffe28a', .3); SND.play('tick', s.x, s.y); } break; }
      }
    }
    if (s.t <= 0) s.dead = true;
    if (s.dead && s.blast) boom(s.x, s.y, s.blast, s.dmg, s.team);
  }
  G.shots = G.shots.filter(s => !s.dead);
}
function stepPicks(dt) {
  const me = G.me, reach = me.core ? (me.parts.some(p => p.id === 'magnet') ? 42 : 11) + me.r * .5 : 0;
  for (const p of G.picks) {
    p.t += dt; const dx = me.x - p.x, dy = me.y - p.y, d = Math.hypot(dx, dy);
    if (d < reach && p.t > .35) { const v = 12 + p.t * 16; p.vx = lerp(p.vx, me.vx + dx / d * v, .2); p.vy = lerp(p.vy, me.vy + dy / d * v, .2); }
    else { const g = gravityAt(p.x, p.y); p.vx = (p.vx + g[0] * dt) * .99; p.vy = (p.vy + g[1] * dt) * .99; if (density(p.x, p.y + .2) > 0) { p.vy = Math.min(0, p.vy) * .5; p.vx *= .8; if (density(p.x, p.y) > 0) p.vy = -1.5; } }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (me.core && p.t > .2 && d < me.r * .6 + 1) { p.got = true; game.collect(p); }
  }
  G.picks = G.picks.filter(p => !p.got && p.t < 60);
  if (G.picks.length > 250) G.picks.splice(0, G.picks.length - 250);
}
