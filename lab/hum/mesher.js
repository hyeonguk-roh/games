// Hum's mesher: turns one cell (a 4 m storey of one room) into vertex buffers, light and shadows baked in.
// Runs in worker threads (see the bottom) so the game never stalls building rooms; the page also loads it for falling debris.
if (typeof window === "undefined" && typeof importScripts === "function") importScripts("logic.js");

let BL = [];                                                   // per block: {layer}, sent by the page
const OPQ = Uint8Array.from(BLOCKS, b => b && !b.water && !b.clear ? 1 : 0), opaque = id => id > 0 && OPQ[id] === 1;
const hides = (id, nid) => nid === id || opaque(nid);
function nbhd(W, x, s, z) {                                    // the 27 cells around, through the links. index dx + dz*3 + dy*9 (each +1)
  const g = [];
  for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    let c = [x, s, z];
    if (dy) c = link(W.seed, ...c, dy > 0 ? 4 : 5);
    if (dx) c = link(W.seed, ...c, dx > 0 ? 0 : 2);
    if (dz) c = link(W.seed, ...c, dz > 0 ? 1 : 3);
    g.push(cell(W, ...c));
  }
  return g;
}
const gi = (l, n) => l < 0 ? 0 : l >= n ? 2 : 1;
// Every column of the 3×3×3 block, laid out flat, so a lookup is an index and a short run scan.
const CN = 3 * CW;
function columns(g) {
  const t = new Array(CN * CN * 3);
  for (let gy = 0; gy < 3; gy++) for (let gz = 0; gz < 3; gz++) for (let gx = 0; gx < 3; gx++) {
    const cols = g[gx + gz * 3 + gy * 9].cols;
    for (let z = 0; z < CW; z++) for (let x = 0; x < CW; x++) t[(gy * CN + gz * CW + z) * CN + gx * CW + x] = cols[x + z * CW];
  }
  return t;
}
function at(g, lx, ly, lz) {                                  // block at voxel (lx,ly,lz) of the middle cell, reaching into neighbours
  const gy = ly < 0 ? 0 : ly >= SH ? 2 : 1, col = g.t[(gy * CN + lz + CW) * CN + lx + CW], y = ly - (gy - 1) * SH;
  for (let i = 0; i < col.length; i += 3) { if (y < col[i]) return 0; if (y < col[i + 1]) return col[i + 2]; }
  return 0;
}
const colG = (g, lx, lz) => { const gx = gi(lx, CW), gz = gi(lz, CW); return g[gx + gz * 3 + 9].cols[(lx - (gx - 1) * CW) + (lz - (gz - 1) * CW) * CW]; };
const SIDE = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]];
function buffers() { return {pos: [], nrm: [], layer: [], lit: [], flags: [], ind: []}; }
// Compact vertices, 14 bytes each: position in whole voxels, normal as bytes, light halved into a byte.
function pack(o) {
  if (!o.ind.length) return null;
  const n = o.pos.length / 3, lit = new Uint8Array(o.lit.length);
  for (let i = 0; i < lit.length; i++) lit[i] = Math.min(255, o.lit[i] * 127.5 + .5);
  return {pos: new Int16Array(o.pos), nrm: new Int8Array(o.nrm), lit, layer: new Uint8Array(o.layer), flags: new Uint8Array(o.flags),
    ind: n > 65535 ? new Uint32Array(o.ind) : new Uint16Array(o.ind)};
}
// One quad. cs: 4 corners in voxels, any winding; litAt(corner, X, Y, Z metres, n) gives [r, g, b, flags].
function quad(o, cs, n, id, litAt) {
  const [a, b, c] = cs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  if ((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] < 0) cs = [cs[0], cs[3], cs[2], cs[1]];
  const blk = BLOCKS[id], base = o.pos.length / 3, layer = BL[id].layer;
  for (const q of cs) {
    o.pos.push(q[0], q[1], q[2]); o.nrm.push(n[0], n[1], n[2]); o.layer.push(layer);
    if (blk.glow) { o.lit.push(1, 1, 1); o.flags.push(blk.glow); }
    else { const L = litAt(q, q[0] * U, q[1] * U, q[2] * U, n); o.lit.push(L[0], L[1], L[2]); o.flags.push(L[3] || 0); }
  }
  o.ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
// quality 1: shadows from every light. quality 0 (far away, in the haze): lights without shadows, much cheaper.
function meshCell(W, x, s, z, quality = 1) {
  const g = nbhd(W, x, s, z); g.t = columns(g);
  const me = g[13], cols = me.cols, bio = BIOMES[me.biome], pool = bio.name === "Poolrooms";
  let lights = [];                                             // the 18 nearest lights within 8 m, in this cell's metres
  g.forEach((c, i) => {
    const ox = (i % 3 - 1) * CW, oz = ((i / 3 | 0) % 3 - 1) * CW, oy = ((i / 9 | 0) - 1) * SH;
    for (const l of c.lights) {
      const L = [(l[0] + ox + .5) * U, (l[1] + oy + .5) * U, (l[2] + oz + .5) * U, l[3], l[4], l[5], l[6]], d = Math.hypot(L[0] - 2, L[1] - 2, L[2] - 2);
      if (d < 8) lights.push([d, L]);
    }
  });
  lights = lights.sort((a, b) => a[0] - b[0]).slice(0, 18).map(l => l[1]);
  // Shadows: from points on a 1 m grid through the cell, can each light be seen? March through the voxels to find out.
  const NL = lights.length, vis = new Uint8Array(125 * NL).fill(quality ? 0 : 1), valid = new Uint8Array(125);
  for (let k = 0; k < 5; k++) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
    const pi = i + j * 5 + k * 25, px = i * 10 + .01, py = k * 10 + .01, pz = j * 10 + .01;
    if (opaque(at(g, Math.floor(px), Math.floor(py), Math.floor(pz)))) continue;
    valid[pi] = 1;
    if (quality) for (let li = 0; li < NL; li++) {
      const L = lights[li], dx = L[0] / U - px, dy = L[1] / U - py, dz = L[2] / U - pz, n = Math.ceil(Math.hypot(dx, dy, dz));
      let seen = 1;
      for (let t = 1; t < n - 2; t++) if (opaque(at(g, Math.floor(px + dx * t / n), Math.floor(py + dy * t / n), Math.floor(pz + dz * t / n)))) { seen = 0; break; }
      vis[pi * NL + li] = seen;
    }
  }
  const occ = (x, y, z) => opaque(at(g, Math.floor(x), Math.floor(y), Math.floor(z)));
  function litAt(q, X, Y, Z, n) {
    let s = 0;                                                  // ambient occlusion from what sits just outside this corner
    const t1 = n[1] ? [1, 0, 0] : [0, 1, 0], t2 = n[0] ? [0, 0, 1] : n[2] ? [1, 0, 0] : [0, 0, 1];
    for (const r of [.5, 2.5]) for (const [p1, p2] of [[-r, -r], [-r, r], [r, -r], [r, r]])
      s += occ(q[0] + n[0] * .5 + t1[0] * p1 + t2[0] * p2, q[1] + n[1] * .5 + t1[1] * p1 + t2[1] * p2, q[2] + n[2] * .5 + t1[2] * p1 + t2[2] * p2) ? (r < 1 ? .6 : .4) : 0;
    const k = (1 - .42 * s / 4) * (n[1] > 0 ? 1 : n[1] < 0 ? .86 : n[0] ? .9 : .82);
    const sx = Math.min(4, Math.max(0, X + n[0] * .3)), sy = Math.min(4, Math.max(0, Y + n[1] * .3)), sz = Math.min(4, Math.max(0, Z + n[2] * .3));
    const i0 = Math.min(3, sx | 0), k0 = Math.min(3, sy | 0), j0 = Math.min(3, sz | 0), fx = sx - i0, fy = sy - k0, fz = sz - j0, ci = [], cw = [];
    let ws = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = c >> 1 & 1, d = c >> 2, pi = i0 + a + (j0 + b) * 5 + (k0 + d) * 25;
      if (!valid[pi]) continue;
      const w = (a ? fx : 1 - fx) * (b ? fz : 1 - fz) * (d ? fy : 1 - fy) + 1e-3; ci.push(pi); cw.push(w); ws += w;
    }
    let lr = bio.amb, lg = bio.amb, lb = bio.amb;
    for (let li = 0; li < NL; li++) {
      let v = 0; for (let c = 0; c < ci.length; c++) v += vis[ci[c] * NL + li] * cw[c];
      if (!ws || (v /= ws) < .02) continue;
      const L = lights[li], dx = L[0] - X, dy = L[1] - Y, dz = L[2] - Z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1e-3;
      const f = v * L[6] * (.15 + .85 * Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d)) / (1 + d2 / 6);
      lr += L[3] * f; lg += L[4] * f; lb += L[5] * f;
    }
    return [Math.min(lr, 1.7) * k, Math.min(lg, 1.7) * k, Math.min(lb, 1.7) * k, pool && Y < 2.4 ? 4 : 0];
  }
  // Visible faces, grouped for merging. Keys are numbers: top/bottom (y, id, 0.8 m tile); side (dir, plane, band, id, row).
  const tops = new Map(), bots = new Map(), sides = new Map();
  const add = (m, k, v) => { const a = m.get(k); a ? a.push(v) : m.set(k, [v]); };
  for (let lz = 0; lz < CW; lz++) for (let lx = 0; lx < CW; lx++) {
    const col = cols[lx + lz * CW], tile = (lx >> 3) * 8 + (lz >> 3);
    for (let i = 0; i < col.length; i += 3) {
      const a = col[i], b = col[i + 1], id = col[i + 2];
      if (!hides(id, b < SH ? idAt(col, b) : at(g, lx, SH, lz))) add(tops, (b * 128 + id) * 64 + tile, [lx, lz]);
      if (!hides(id, a > 0 ? idAt(col, a - 1) : at(g, lx, -1, lz))) add(bots, (a * 128 + id) * 64 + tile, [lx, lz]);
      for (let d = 0; d < 4; d++) {
        const nc = colG(g, lx + SIDE[d][0], lz + SIDE[d][2]), plane = d === 0 ? lx + 1 : d === 2 ? lx : d === 1 ? lz + 1 : lz, t = d % 2 ? lx : lz;
        let y = a;
        const emit = (s, e) => { for (let q = s; q < e;) { const q2 = Math.min(e, (Math.floor(q / 8) + 1) * 8); add(sides, (((((d * 41 + plane) * 41 + q) * 41 + q2) * 128 + id) * 8) + (t >> 3), t); q = q2; } };
        for (let j = 0; j < nc.length && y < b; j += 3) {
          const na = nc[j], nb = nc[j + 1];
          if (!hides(id, nc[j + 2]) || nb <= y) continue;
          if (na >= b) break;
          if (na > y) emit(y, na);
          y = Math.max(y, nb);
        }
        if (y < b) emit(y, b);
      }
    }
  }
  const out = [buffers(), buffers()];                         // solid, see-through
  const pick = id => out[BLOCKS[id].water || BLOCKS[id].clear ? 1 : 0];
  for (const [m, n] of [[tops, [0, 1, 0]], [bots, [0, -1, 0]]]) for (const [k, list] of m) {
    const y = Math.floor(k / 8192), id = Math.floor(k / 64) % 128;
    if (list.length === 64) { const x0 = list[0][0] & ~7, z0 = list[0][1] & ~7; quad(pick(id), [[x0, y, z0], [x0 + 8, y, z0], [x0 + 8, y, z0 + 8], [x0, y, z0 + 8]], n, id, litAt); continue; }
    list.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    for (let i = 0; i < list.length;) {
      let j = i; while (j + 1 < list.length && list[j + 1][1] === list[i][1] && list[j + 1][0] === list[j][0] + 1) j++;
      const x0 = list[i][0], x1 = list[j][0] + 1, z = list[i][1];
      quad(pick(id), [[x0, y, z], [x1, y, z], [x1, y, z + 1], [x0, y, z + 1]], n, id, litAt); i = j + 1;
    }
  }
  for (const [k, ts] of sides) {
    let r = Math.floor(k / 8);
    const id = r % 128; r = Math.floor(r / 128);
    const y1 = r % 41; r = Math.floor(r / 41);
    const y0 = r % 41; r = Math.floor(r / 41);
    const plane = r % 41, d = Math.floor(r / 41), n = SIDE[d];
    ts.sort((a, b) => a - b);
    for (let i = 0; i < ts.length;) {
      let j = i; while (j + 1 < ts.length && ts[j + 1] === ts[j] + 1) j++;
      const t0 = ts[i], t1 = ts[j] + 1;
      quad(pick(id), d % 2 ? [[t0, y0, plane], [t1, y0, plane], [t1, y1, plane], [t0, y1, plane]] : [[plane, y0, t0], [plane, y0, t1], [plane, y1, t1], [plane, y1, t0]], n, id, litAt);
      i = j + 1;
    }
  }
  return out.map(pack);
}

// Which of the cell's six sides (D6 order) you could see through: some voxel on that boundary layer is air, glass, water or
// leaves. The page draws only rooms it can reach from yours through sides open on both cells, so rooms behind solid walls,
// floors and ceilings cost nothing. One bit per side.
function faces(W, x, s, z) {
  const c = cell(W, x, s, z).cols, see = (col, y) => { const id = idAt(col, y); return !id || !BLOCKS[id].solid || BLOCKS[id].clear; };
  let bits = 0;
  const side = (d, at) => { for (let t = 0; t < CW && !(bits >> d & 1); t++) { const col = c[at(t)]; for (let y = 0; y < SH; y++) if (see(col, y)) { bits |= 1 << d; break; } } };
  side(0, t => CW - 1 + t * CW); side(1, t => t + (CW - 1) * CW); side(2, t => t * CW); side(3, t => t);
  for (let i = 0; i < CW * CW && (~bits & 48); i++) { if (see(c[i], SH - 1)) bits |= 16; if (see(c[i], 0)) bits |= 32; }
  return bits;
}

// ---- as a worker: keep a copy of the world (seed + every edit) and mesh cells on request ----
if (typeof window === "undefined" && typeof importScripts === "function") {
  let W;
  onmessage = ({data: m}) => {
    if (m.t === "init") { W = {seed: m.seed, vox: m.vox}; BL = m.BL; }
    else if (m.t === "edit") edit(W, m.x, m.s, m.z, m.box);
    else if (m.t === "vox") W.vox[m.k] = m.list;               // the page compacted a cell's edits: same cell, shorter list
    else if (m.t === "mesh") {
      const out = meshCell(W, m.x, m.s, m.z, m.q), bufs = [];
      for (const o of out) if (o) for (const a of Object.values(o)) bufs.push(a.buffer);
      postMessage({k: m.k, v: m.v, out, open: faces(W, m.x, m.s, m.z)}, bufs);
    }
  };
}
function setBL(b) { BL = b; }                                  // the page hands over block → texture layer
if (typeof module !== "undefined") module.exports = {meshCell, faces, setBL, quad, buffers, pack, nbhd};
