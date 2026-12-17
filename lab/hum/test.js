const assert = require("assert");
const M = require("./logic.js");
const {U, CW, CH, SH, GS, F0, B, BLOCKS, idAt, setRun, link, sectorBiome, cell, edit, move, raycast, loose, HW, BIOMES} = M;

// runs
let col = setRun([], 0, 10, 1);
col = setRun(col, 3, 5, 2);
assert.deepStrictEqual(col, [0, 3, 1, 3, 5, 2, 5, 10, 1]);
assert.deepStrictEqual(setRun(col, 2, 6, 0), [0, 2, 1, 6, 10, 1]);
assert.strictEqual(idAt(col, 4), 2); assert.strictEqual(idAt(col, 10), 0);

// topology: every link walks back, in all six directions; some loops don't close, sideways and vertically
const back = [2, 3, 0, 1, 5, 4];
for (let i = 0; i < 4000; i++) {
  const x = (Math.random() * 400 | 0) - 200, s = (Math.random() * 40 | 0) - 20, z = (Math.random() * 400 | 0) - 200, d = Math.random() * 6 | 0;
  const [nx, ns, nz] = link(7, x, s, z, d);
  assert.deepStrictEqual(link(7, nx, ns, nz, back[d]), [x, s, z], `link ${d} from ${x},${s},${z}`);
}
let flat = 0, vert = 0;
const go = (p, ...ds) => ds.reduce((q, d) => link(7, ...q, d), p);
for (let i = -6; i < 6; i++) for (let g = -3; g < 3; g++) {
  const p = [i * CH + CH - 1, g * GS + GS - 1, i * CH + CH - 1];
  if (go(p, 0, 1).join() !== go(p, 1, 0).join()) flat++;
  if (go(p, 4, 0).join() !== go(p, 0, 4).join()) vert++;
}
assert(flat >= 6, "corners that don't commute: " + flat);
assert(vert >= 6, "up-then-east differs from east-then-up: " + vert);

// every biome turns up
const seen = new Set();
for (let g = -4; g < 4; g++) for (let a = -12; a < 12; a++) for (let b = -12; b < 12; b++) seen.add(sectorBiome(7, a, g, b));
assert.strictEqual(seen.size, BIOMES.length, "biomes seen: " + seen.size);

// Per biome, one storey of one sector: how much floor you can stand on, the longest clear view along a row, and how much of it
// is one connected space. This is what "claustrophobic" fails.
const W = {seed: 7, vox: {}};
const at = (x, y, z) => { const s = Math.floor(y / SH); return idAt(cell(W, Math.floor(x / CW), s, Math.floor(z / CW)).cols[(x % CW + CW) % CW + ((z % CW + CW) % CW) * CW], y - s * SH); };
const solid = (x, y, z) => { const id = at(x, y, z); return id && BLOCKS[id].solid; };
function measure(sx, g, sz, k) {
  const N = CW * CH, x0 = sx * N, z0 = sz * N, y = (g * GS + k) * SH + F0, free = new Uint8Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let ok = solid(x0 + x, y - 1, z0 + z);
    for (let h = 0; h < 17 && ok; h += 2) ok = !solid(x0 + x, y + h, z0 + z) || at(x0 + x, y + h, z0 + z) === B["hotel door"];   // doors open
    free[x + z * N] = ok;
  }
  let open = 0; for (const f of free) open += f;
  let longest = 0, rows = 0;
  for (let z = 0; z < N; z += 16) { let best = 0; for (let x = 0, r = 0; x <= N; x++) { if (x < N && free[x + z * N]) r++; else { best = Math.max(best, r); r = 0; } } longest += best; rows++; }
  const mark = new Uint8Array(N * N); let biggest = 0;
  for (let i = 0; i < N * N; i++) if (free[i] && !mark[i]) {
    let n = 0; const q = [i]; mark[i] = 1;
    while (q.length) { const j = q.pop(); n++; const x = j % N, z = (j / N) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + a, zz = z + b, jj = xx + zz * N; if (xx >= 0 && xx < N && zz >= 0 && zz < N && free[jj] && !mark[jj]) { mark[jj] = 1; q.push(jj); } } }
    biggest = Math.max(biggest, n);
  }
  return {open: open / N / N, view: longest / rows * U, connected: open ? biggest / open : 0};
}
const t0 = Date.now(), where = {};
for (let g = -4; g < 4; g++) for (let a = -12; a < 12; a++) for (let b = -12; b < 12; b++) { const i = sectorBiome(7, a, g, b); if (!(i in where)) where[i] = [a, g, b]; }
for (let i = 0; i < BIOMES.length; i++) {
  const [a, g, b] = where[i], m = measure(a, g, b, 0);
  console.log(BIOMES[i].name.padEnd(15), `open ${(m.open * 100).toFixed(0)}%`.padEnd(10), `longest view per row ${m.view.toFixed(1)} m`.padEnd(28), `connected ${(m.connected * 100).toFixed(0)}%`);
  assert(m.connected > .8, BIOMES[i].name + " is one space");
  if (i === 0) assert(m.open > .8 && m.view > 14, "the Lobby is wide open");
  if (i === 2) assert(m.open < .5, "Pipe Dreams is tight");
}
console.log(`measured ${BIOMES.length} sectors in ${Date.now() - t0} ms`);

// The stair core climbs: walk from the bottom landing of storey 0 to the floor of storey 1 on 20 cm steps.
{
  const x0 = 20, z0 = 120, start = [x0 + 10, F0, z0 + 8], key = p => p.join(), seen = new Set([key(start)]), q = [start];
  const stand = (x, y, z) => { if (!solid(x, y - 1, z)) return false; for (let h = 0; h < 17; h++) if (solid(x, y + h, z)) return false; return true; };
  let top = 0;
  while (q.length && top < SH + F0) {
    const [x, y, z] = q.shift();
    top = Math.max(top, y);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let dy = -3; dy <= 3; dy++) {
      const n = [x + a, y + dy, z + b];
      if (n[0] < x0 || n[0] >= x0 + 48 || n[2] < z0 - 10 || n[2] >= z0 + 70 || seen.has(key(n)) || !stand(...n)) continue;
      seen.add(key(n)); q.push(n);
    }
  }
  assert.strictEqual(top, SH + F0, "the stairs reach the next storey, got to " + top);
}

// edits replay after the cache is dropped
edit(W, 0, 0, 0, [4, 4, 6, 6, 10, 12, B.brick]);
assert.strictEqual(idAt(cell(W, 0, 0, 0).cols[4 + 4 * CW], 11), B.brick);

// a beam cut free falls; one still touching the slab stays
{
  const vox = new Map(), get = (x, y, z) => vox.get(x + "," + y + "," + z) || 0;
  for (let x = 0; x < 10; x++) for (let z = 0; z < 10; z++) for (let y = 0; y < F0; y++) vox.set(`${x},${y},${z}`, B.concrete);
  for (let y = F0; y < 20; y++) vox.set(`5,${y},5`, B.wallpaper);
  for (let x = 5; x < 9; x++) vox.set(`${x},20,5`, B.wallpaper);
  assert.strictEqual(loose(get, [[6, 20, 5]]).length, 0, "attached");
  vox.delete("5,12,5");
  const free = loose(get, [[5, 13, 5], [5, 11, 5]]);
  assert.strictEqual(free.length, 1); assert.strictEqual(free[0].length, 7 + 4);
}
{
  const vox = new Map(), get = (x, y, z) => vox.get(x + "," + y + "," + z) || 0;
  for (let x = 0; x < 20; x++) for (let z = 0; z < 6; z++) { vox.set(`${x},0,${z}`, B.concrete); vox.set(`${x},20,${z}`, B.ceiling); }
  for (let y = 1; y < 20; y++) { vox.set(`0,${y},0`, B.wallpaper); for (let x = 8; x < 14; x++) vox.set(`${x},${y},3`, B.wallpaper); }
  assert.strictEqual(loose(get, [[10, 19, 3]]).length, 0, "the wall stands on the floor");
  for (let x = 8; x < 14; x++) vox.delete(`${x},1,3`);
  const free = loose(get, [[10, 2, 3]]);
  assert.strictEqual(free.length, 1, "cut at its foot, the wall falls; the ceiling it touches doesn't hold it");
  assert.strictEqual(free[0].length, 6 * 18);
  assert.strictEqual(loose(get, [[10, 20, 1]]).length, 0, "the ceiling still hangs from the post");
}

// physics: fall onto a floor, step up 20 cm, stop at a wall
{
  const colAt = (vx, s, vz) => s !== 0 ? [] : vx >= 30 ? [0, 30, B.concrete] : vx >= 15 ? [0, 12, B.concrete] : [0, 10, B.concrete];
  const p = [1, 2, 1], v = [0, 0, 0];
  let g = false;
  for (let i = 0; i < 60; i++) { v[1] -= 20 / 60; g = move(colAt, p, v, 1 / 60, g); }
  assert(g && Math.abs(p[1] - 1) < 1e-6, "lands at 1 m: " + p[1]);
  for (let i = 0; i < 120; i++) { v[0] = 2; v[1] -= 20 / 60; g = move(colAt, p, v, 1 / 60, g); }
  assert(Math.abs(p[1] - 1.2) < 1e-6, "stepped up to 1.2 m: " + p[1]);
  assert(p[0] > 2.7 && p[0] < 3 - HW + 1e-6, "stopped at the wall: " + p[0]);
}
{
  const hit = raycast((x, y, z) => x === 4 && y === 7 && z === 4, [4.5, 10.5, 4.5], [0, -1, 0], 10);
  assert.deepStrictEqual(hit.hit, [4, 7, 4]); assert.deepStrictEqual(hit.prev, [4, 8, 4]);
}
// hunting: the flow field goes around a wall; rays hit boxes
{
  const n = 5, free = Uint8Array.from("11111" + "11011" + "11011" + "11011" + "11111", Number), d = M.flow(free, n, 2);
  assert.strictEqual(d[2 + 4 * n], 6, "around the wall, not through it");
  assert.strictEqual(d[2 + 2 * n], -1);
  assert.strictEqual(M.rayBox([0, 0, 0], [1, 0, 0], [2, -1, -1], [3, 1, 1]), 2);
  assert.strictEqual(M.rayBox([0, 0, 0], [-1, 0, 0], [2, -1, -1], [3, 1, 1]), -1);
}
{ // the view remembers: after a step east, every slot that was on screen still shows the same room
  const W2 = {seed: 7, vox: {}}, a = M.layout(W2, 0, 0, 0, 8, 1), e = a.get("1,0,0"), m = new Map();
  for (const s of a.values()) m.set((s.ox - 1) + "," + s.oy + "," + s.oz, [s.x, s.s, s.z]);
  const b = M.layout(W2, e.x, e.s, e.z, 8, 1, 8, m);
  for (const [k, s] of b) if (m.has(k)) assert.deepStrictEqual([s.x, s.s, s.z], m.get(k), "slot " + k + " changed");
}
{ // garages have cars: several paints, lights at both ends, wheels
  const gi = BIOMES.findIndex(b => b.name === "Parking Garage"), ids = new Set();
  for (let a = -12; a < 12 && ids.size < 4; a++) for (let b = -12; b < 12; b++) if (sectorBiome(7, a, 0, b) === gi) { for (const q of M.sectorPlan(7, a, 0, b).boxes) ids.add(q[6]); }
  const paints = ["car red", "car blue", "car white", "car black", "car silver", "car green", "car yellow", "car teal"].filter(n => ids.has(B[n]));
  assert(paints.length >= 3, "car paints " + paints); for (const n of ["headlight", "taillight", "tyre", "chrome", "seat"]) assert(ids.has(B[n]), n);
}
{ // compacting a long edit log leaves the cell exactly as it was, and shorter
  const W3 = {seed: 11, vox: {}}, rnd = (n) => Math.random() * n | 0;
  for (let i = 0; i < 600; i++) { const x = 10 + rnd(6), z = 10 + rnd(6), y = rnd(38); M.edit(W3, 0, 0, 0, [x, z, x + 1 + rnd(2), z + 1, y, y + 1 + rnd(2), rnd(3) ? 0 : B.rubble]); }
  const before = cell(W3, 0, 0, 0).cols.map(c => c.join("."));
  const n0 = W3.vox["0,0,0"].length, out = M.compact(W3, 0, 0, 0);
  assert(out && out.length < n0, "compact shrinks " + n0 + " -> " + (out && out.length));
  const W4 = {seed: 11, vox: {"0,0,0": out}};
  const after = M.cell(W4, 0, 0, 0).cols.map(c => c.join("."));
  assert.deepStrictEqual(after, before);
}
console.log("hum ok");
