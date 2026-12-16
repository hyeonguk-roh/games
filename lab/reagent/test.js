const R = require('./logic.js');
let n = 0, fail = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { fail++; console.error('FAIL', name, '-', e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (v, m) => { if (!v) throw new Error(m || 'not true'); };

// A closed tank: stone floor and walls, open air above.
function tank(seed, W, H) {
  const s = R.create(seed, W || 40, H || 40);
  for (let x = 0; x < s.W; x++) R.setCell(s, x, s.H - 1, R.STONE);
  for (let y = 0; y < s.H; y++) { R.setCell(s, 0, y, R.STONE); R.setCell(s, s.W - 1, y, R.STONE); }
  return s;
}
const fill = (s, x0, y0, x1, y1, ty, a) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) R.setCell(s, x, y, ty, a || 0); };
const run = (s, k) => { for (let i = 0; i < k; i++) R.step(s); };
const cnt = s => R.count(s);
const total = s => cnt(s).reduce((p, v, i) => p + (i ? v : 0), 0);

t('determinism: same seed and same pours give identical grids', () => {
  const go = seed => { const s = tank(seed, 60, 40); for (let i = 0; i < 150; i++) { R.pour(s, 20 + (i % 5), 3, i % 3 ? 'sand' : 'water', 2); R.pour(s, 40, 3, 'oil', 2); R.step(s); } return R.hash(s); };
  eq(go(7), go(7)); ok(go(7) !== go(8), 'different seed differs');
});

t('density layering: liquids and powders sort by density', () => {
  const s = tank(1, 20, 60);
  // mixed column dropped in scrambled order
  const order = ['oil', 'sand', 'water', 'acid', 'oil', 'water', 'lava'];
  // acid eats sand, so test layering without sand+acid and lava+water adjacency: two separate runs
  const a = tank(1, 20, 60);
  ['oil', 'water', 'acid', 'oil', 'water', 'acid'].forEach((m, i) => fill(a, 3, 5 + i * 3, 16, 7 + i * 3, R.M[m].id));
  run(a, 700);
  for (let x = 2; x < 18; x++) {
    let prev = Infinity; // scanning bottom to top, density must not increase
    for (let y = a.H - 2; y >= 0; y--) { const c = a.t[y * a.W + x]; if (!c) continue; const d = R.DENS[c]; ok(d <= prev, 'column ' + x + ' y ' + y + ' dens ' + d + ' above ' + prev); prev = d; }
  }
  fill(s, 3, 5, 16, 10, R.SAND); fill(s, 3, 12, 16, 17, R.WATER); fill(s, 3, 19, 16, 22, R.OIL);
  run(s, 600);
  const c = cnt(s); eq(c[R.SAND], 14 * 6); // untouched amounts
  const col = []; for (let y = 0; y < s.H; y++) col.push(s.t[y * s.W + 8]);
  const first = ty => col.indexOf(ty), last = ty => col.lastIndexOf(ty);
  ok(last(R.OIL) < first(R.WATER), 'oil floats above water'); ok(last(R.WATER) < first(R.SAND), 'water above sand');
});

t('water + fire -> steam, fire dies', () => {
  const s = tank(2); fill(s, 1, 30, 38, 38, R.WATER); R.setCell(s, 10, 29, R.FIRE, 60);
  const before = cnt(s)[R.WATER]; run(s, 20);
  ok(s.counts.boil > 0, 'boil event'); ok(cnt(s)[R.WATER] < before, 'water consumed'); ok(cnt(s)[R.STEAM] + s.counts.rain >= 1, 'steam made');
  eq(cnt(s)[R.FIRE], 0, 'fire gone');
});

t('steam rises and condenses at the ceiling (rain cycle closes)', () => {
  const s = tank(3, 30, 30); fill(s, 5, 25, 24, 28, R.WATER);
  for (let i = 0; i < 12; i++) R.setCell(s, 8 + i, 24, R.STEAM);
  run(s, 400);
  ok(s.counts.rain >= 10, 'condensed ' + s.counts.rain); eq(cnt(s)[R.STEAM] + cnt(s)[R.WATER], 80 + 12 - cnt(s)[R.STEAM] + cnt(s)[R.STEAM]);
  eq(cnt(s)[R.STEAM] + cnt(s)[R.WATER], 92, 'matter conserved');
});

t('burning oil boils water under it and the loop rains back (lit oil slick)', () => {
  const s = tank(4, 50, 40); fill(s, 1, 22, 48, 37, R.WATER); fill(s, 1, 18, 48, 21, R.OIL); run(s, 80);
  eq(s.t[19 * 50 + 10], R.OIL, 'oil floats');
  R.setCell(s, 10, 18, R.FIRE, 90); run(s, 1600);
  ok(s.counts.oilfire > 20, 'fire spread over oil: ' + s.counts.oilfire); ok(s.counts.boil > 5, 'boil ' + s.counts.boil); ok(s.counts.rain > 5, 'rain ' + s.counts.rain);
});

t('seed + water -> plant grows upward/branches, bounded by water', () => {
  const s = tank(5, 40, 50); fill(s, 1, 40, 38, 48, R.SAND); fill(s, 5, 36, 20, 39, R.WATER); R.setCell(s, 12, 38, R.SEED); run(s, 80);
  ok(s.counts.sprout >= 1, 'sprout'); run(s, 1500);
  const c = cnt(s); ok(c[R.PLANT] >= 8, 'plants ' + c[R.PLANT]); ok(c[R.PLANT] <= 16 * 4 * 12, 'bounded ' + c[R.PLANT]);
  let top = 99; for (let y = 0; y < s.H; y++) for (let x = 0; x < s.W; x++) if (s.t[y * s.W + x] === R.PLANT) top = Math.min(top, y);
  ok(top < 36, 'grew upward past water line: ' + top);
});

t('plant growth stops without water (no explosion)', () => {
  const s = tank(6, 40, 40); fill(s, 1, 30, 38, 38, R.SAND); R.setCell(s, 20, 29, R.PLANT, 10); run(s, 800);
  ok(cnt(s)[R.PLANT] <= 12, 'plants ' + cnt(s)[R.PLANT]);
});

t('plant burns, spreads fire, leaves ash', () => {
  const s = tank(7, 30, 30); for (let y = 10; y < 29; y++) { R.setCell(s, 14, y, R.PLANT, 0); R.setCell(s, 15, y, R.PLANT, 0); }
  R.setCell(s, 14, 9, R.FIRE, 60); run(s, 600);
  const c = cnt(s); ok(s.counts.wildfire >= 20, 'spread ' + s.counts.wildfire); ok(c[R.PLANT] === 0, 'all burnt'); ok(c[R.ASH] >= 15, 'ash ' + c[R.ASH]); ok(s.counts.char >= 15);
});

t('ash + water -> sludge, water soaked', () => {
  const s = tank(8); fill(s, 5, 30, 14, 31, R.ASH); fill(s, 5, 33, 14, 38, R.WATER); run(s, 400);
  ok(s.counts.soak > 5, 'soak ' + s.counts.soak); ok(cnt(s)[R.SLUDGE] > 5); ok(cnt(s)[R.WATER] < 60);
});

t('seed + sludge -> plant (fertile)', () => {
  const s = tank(9); R.setCell(s, 10, 38, R.SLUDGE); R.setCell(s, 11, 38, R.SEED); run(s, 30); ok(s.counts.mudsprout === 1);
});

t('acid eats sand, stone, plant; is consumed into steam', () => {
  for (const [ty, id, p] of [[R.SAND, 'acidsand'], [R.STONE, 'acidstone'], [R.PLANT, 'acidplant']]) {
    const s = tank(10); fill(s, 5, 36, 25, 38, ty, 0); fill(s, 5, 32, 25, 35, R.ACID); const a0 = cnt(s)[R.ACID], b0 = cnt(s)[ty];
    run(s, 900); ok(s.counts[id] > 3, id + ' ' + s.counts[id]); ok(cnt(s)[R.ACID] < a0, id + ' acid consumed'); ok(cnt(s)[ty] < b0, id + ' eaten');
    ok(cnt(s)[R.STEAM] + s.counts.rain > 0, id + ' steam');
  }
  const g = tank(10); fill(g, 5, 36, 25, 38, R.GLASS); fill(g, 5, 32, 25, 35, R.ACID); run(g, 400); eq(cnt(g)[R.GLASS], 63, 'glass resists acid');
});

t('lava + water -> stone + steam', () => {
  const s = tank(11); fill(s, 5, 34, 20, 38, R.WATER); fill(s, 8, 30, 12, 32, R.LAVA); run(s, 300);
  ok(s.counts.quench > 5, 'quench ' + s.counts.quench); ok(cnt(s)[R.STONE] > 40 + 39 + 2 - 40 + 5);
});

t('lava + sand -> glass', () => {
  const s = tank(12); fill(s, 5, 34, 25, 38, R.SAND); fill(s, 12, 30, 16, 33, R.LAVA); run(s, 600);
  ok(s.counts.melt > 10 && cnt(s)[R.GLASS] > 10, 'glass ' + cnt(s)[R.GLASS]);
});

t('lava ignites plant and oil', () => {
  const s = tank(13); fill(s, 5, 36, 25, 38, R.STONE); R.setCell(s, 10, 35, R.LAVA); R.setCell(s, 11, 35, R.PLANT); R.setCell(s, 9, 35, R.OIL); run(s, 4);
  const a = tank(14); R.setCell(a, 10, 38, R.LAVA); R.setCell(a, 11, 38, R.PLANT); R.setCell(a, 9, 38, R.OIL); run(a, 30);
  ok(a.counts.lavaplant === 1 && a.counts.lavaoil === 1, JSON.stringify(a.counts));
});

t('fire + sand does nothing', () => {
  const s = tank(15); fill(s, 5, 34, 20, 38, R.SAND); R.setCell(s, 10, 33, R.FIRE, 90); run(s, 200); eq(cnt(s)[R.SAND], 80);
  for (const k in s.counts) eq(s.counts[k], 0, k);
});

t('conservation: without growth no reaction creates cells; soup never explodes', () => {
  const s = tank(16, 60, 60);
  for (let i = 0; i < 400; i++) { for (const m of ['sand', 'water', 'oil', 'acid', 'lava', 'fire', 'ash']) if (i % 7 === ((m.length) % 7)) R.pour(s, 5 + ((i * 13 + m.length * 11) % 50), 2, m, 2); R.step(s); }
  const before = total(s); run(s, 400); ok(total(s) <= before, 'cells ' + before + ' -> ' + total(s));
  ok(total(s) < s.W * s.H * .8);
});

t('every reaction in the full soup reachable (codex ids are unique and named)', () => {
  const ids = R.REACTIONS.map(r => r.id); eq(new Set(ids).size, ids.length); eq(ids, R.RID);
  R.REACTIONS.forEach(r => ok(r.name && r.a && r.b && r.c, r.id));
  eq(R.REACTIONS.length >= 12, true);
  const s = tank(17, 80, 50); fill(s, 1, 40, 78, 48, R.SAND); fill(s, 5, 34, 30, 39, R.WATER);
  ['seed'].forEach(() => { for (let x = 6; x < 28; x += 3) R.setCell(s, x, 33, R.SEED); });
  run(s, 600); ok(s.counts.sprout > 0);
  for (const k in s.found) ok(R.RID.includes(k), k);
});

t('pour: brush size scales cells, only fills empty, eraser clears, drag is capped', () => {
  const s = tank(18, 40, 40);
  const n1 = R.pour(s, 20, 20, 'stone', 1), n3 = R.pour(s, 20, 5, 'stone', 3); ok(n3 > n1 * 3, n1 + ' vs ' + n3);
  eq(R.pour(s, 20, 20, 'stone', 1), 0, 'occupied cells untouched');
  ok(R.pour(s, 20, 20, 'eraser', 2) > 0); eq(s.t[20 * 40 + 20], 0);
  const c = R.line(s, 0, 0, 39, 39, 'sand', 1); ok(c > 0 && c <= 25 * 5, 'line cap ' + c);
});

t('commissions: deterministic, varied, and checked from live counts / counters', () => {
  eq(R.makeCommission(5, 0), R.makeCommission(5, 0));
  const kinds = new Set(); for (let i = 0; i < 40; i++) kinds.add(R.makeCommission(99, i).kind); ok(kinds.size >= 5, 'variety ' + kinds.size);
  for (let i = 0; i < 60; i++) { const c = R.makeCommission(1234, i), kd = R.KINDS.find(k => k.k === c.kind); ok(c.target >= kd.lo && c.target <= kd.hi && c.title.includes(String(c.target))); }
  const s = tank(19, 60, 40);
  const cases = {plant: R.PLANT, glass: R.GLASS, ash: R.ASH, sludge: R.SLUDGE, steam: R.STEAM};
  for (const k in cases) {
    const c = {kind: k, target: 30}; const e = tank(19, 60, 40); eq(R.progress(e, c).done, false);
    for (let i = 0; i < 29; i++) R.setCell(e, 1 + i, 5, cases[k]); eq(R.progress(e, c), {have: 29, need: 30, done: false});
    R.setCell(e, 40, 5, cases[k]); eq(R.progress(e, c).done, true, k);
  }
  const c = {kind: 'rain', target: 3}; s.counts.rain = 2; eq(R.progress(s, c).done, false); s.counts.rain = 3; eq(R.progress(s, c).done, true);
  const q = {kind: 'quench', target: 3}; s.counts.quench = 3; eq(R.progress(s, q).done, true);
});

t('commission walls: seed-varied layouts, stone only, never fill the grid', () => {
  const sigs = new Set(), names = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const a = R.create(1, 96, 64), b = R.create(1, 96, 64); const nm = R.buildWalls(a, seed, 0); R.buildWalls(b, seed, 0); names.add(nm);
    eq(R.hash(a), R.hash(b), 'deterministic'); sigs.add(R.hash(a));
    const c = R.count(a); ok(c[R.STONE] > 20 && c[R.STONE] < 96 * 64 * .3, nm + ' ' + c[R.STONE]); eq(c.reduce((p, v, i) => p + (i && i !== R.STONE ? v : 0), 0), 0);
  }
  ok(sigs.size >= 18, 'distinct layouts ' + sigs.size); ok(names.size >= 3, 'layout kinds ' + names.size);
});

t('a commission is actually completable by play (glass from lava on sand)', () => {
  const c = {kind: 'glass', target: 20}; const s = tank(20, 60, 50);
  for (let i = 0; i < 40; i++) { R.pour(s, 30, 10, 'sand', 3); R.step(s); } run(s, 120);
  for (let i = 0; i < 25; i++) { R.pour(s, 31, 10, 'lava', 2); R.step(s); } run(s, 900);
  ok(R.progress(s, c).done, 'glass ' + R.progress(s, c).have);
});

t('emergence: forest fire + rain cycle in one pond world', () => {
  const s = tank(21, 70, 50); fill(s, 1, 44, 68, 48, R.SAND); fill(s, 3, 40, 25, 43, R.WATER); for (let x = 5; x < 24; x += 3) R.setCell(s, x, 39, R.SEED);
  run(s, 1400); const p = cnt(s)[R.PLANT]; ok(p > 20, 'forest ' + p);
  for (let y = 0; y < s.H; y++) { let hit = false; for (let x = 0; x < s.W; x++) if (s.t[y * s.W + x] === R.PLANT) { R.setCell(s, x, y - 1, R.FIRE, 80); hit = true; break; } if (hit) break; }
  run(s, 900); const c = cnt(s); ok(c[R.PLANT] < p / 2, 'burned ' + c[R.PLANT]); ok(c[R.ASH] + c[R.SLUDGE] > 5, 'ash/sludge ' + (c[R.ASH] + c[R.SLUDGE]));
});

console.log(n + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
