// node test.js — Cleave rules hold together.
const C = require("./logic.js");
const N = C.N;
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };
const blank = (seed, o) => { const S = C.create(seed || "t", o || { free: true }); S.s.fill(0); S.st.fill(0); S.cr.fill(0); return S; };
const put = (S, x0, y0, x1, y1, v) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) S.s[y * N + x] = v; };
const at = (S, x, y) => S.s[y * N + x];
const run = (S, sec) => { for (let i = 0; i < sec * 30; i++) C.tick(S); };
const dry = f => { const m = C.T.MELT_P; C.T.MELT_P = 0; try { f(); } finally { C.T.MELT_P = m; } };
const total = (S, v) => { let n = 0; for (let i = 0; i < N * N; i++) if (S.s[i] === v) n++; return n; };

// --- basics
let S = C.create("alpha");
const c0 = C.counts(S);
ok(c0.ice > 800 && c0.water === 0, "a new block is solid ice with no water");
ok(C.create("alpha").s.every((v, i) => v === S.s[i]) && C.create("alpha").target.every((v, i) => v === S.target[i]), "same seed gives the same block and target");
ok(C.genTarget("a").some((v, i) => v !== C.genTarget("b")[i]), "different seeds give different targets");
for (let k = 0; k < 20; k++) {
  const t = C.genTarget("seed" + k), bm = C.blockMask();
  ok(t.every((v, i) => !v || bm[i]) && C.components(t).length === 1, "target " + k + " is a single connected shape inside the block");
}
ok(C.dailySeed("2026-01-02") === "daily-2026-01-02", "daily seed is date-based");

// --- score
S = C.create("score"); S.s.fill(0); for (let i = 0; i < N * N; i++) if (S.target[i]) S.s[i] = 1;
ok(C.score(S) === 1, "score is 100% when ice equals target");
S.s.fill(0); ok(C.score(S) === 0, "score is 0 when the block is empty");
S = C.create("score"); const s0 = C.score(S); ok(s0 > 0.25 && s0 < 0.65, "the untouched block already scores partway (" + s0.toFixed(2) + ")");
ok(C.score(C.create("f", { free: true })) === null, "freeplay has no score");
ok(C.rating(0.97) === "Flawless" && C.rating(0.3) === "Chunky", "ratings span the range");

// --- chisel
S = C.create("chip", { free: true }); const before = C.counts(S).ice;
const r1 = C.chip(S, 24, 20, 1, 0);
ok(r1.n === 5 && C.counts(S).ice === before - 5, "a radius-1 chip removes a plus of 5 ice cells");
ok(C.chip(S, 24, 20, 1, 10) === null, "a second chip inside 40 ms is refused");
ok(C.chip(S, 24, 20, 1, 40) !== null, "a chip 40 ms later is allowed");
{ let n = 0; const T = C.create("rate", { free: true }); for (let ms = 0; ms < 1000; ms++) if (C.chip(T, 10 + (ms % 20), 10 + (ms % 15), 1, ms)) n++; ok(n <= 25, "no more than 25 chips per second however fast you click (" + n + ")"); }
{ const T = C.create("big", { free: true }); const r = C.chip(T, 24, 20, 2, 0); ok(r.n === 13, "a radius-2 chip removes 13 cells (" + r.n + ")"); }
S = C.create("stress", { free: true }); C.chip(S, 24, 20, 1, 0);
let near = 0; for (let i = 0; i < N * N; i++) near += S.st[i];
ok(near > 0.3, "chipping adds stress to nearby ice");
let sBefore = near; C.chip(S, 24, 24, 1, 100);
let near2 = 0; for (let i = 0; i < N * N; i++) near2 += S.st[i];
ok(near2 > sBefore, "more chips mean more stress");
// stress follows the grain
S = blank("grain"); put(S, 10, 10, 38, 38, 1);
for (let i = 0; i < N * N; i++) { S.gx[i] = 1; S.gy[i] = 0; }
C.chip(S, 24, 24, 1, 0);
ok(S.st[24 * N + 28] > S.st[28 * N + 24] * 1.5, "stress runs further along the grain than across it");
S = blank("decay"); put(S, 10, 10, 38, 38, 1); C.chip(S, 24, 24, 1, 0); const d0 = S.st[24 * N + 27]; run(S, 3);
ok(S.st[24 * N + 27] < d0 * 0.6, "stress relaxes over time");

// --- cracks
S = blank("crack"); put(S, 10, 10, 38, 38, 1); S.stressDirty = true;
for (let i = 0; i < N * N; i++) { S.gx[i] = 1; S.gy[i] = 0; }
S.st[24 * N + 24] = 1.2; C.fracture(S);
ok(at(S, 24, 24) === 0 && S.cr[24 * N + 24] === 1 && S.cr[24 * N + 28] === 1 && S.cr[24 * N + 20] === 1, "cracks start at over-stressed ice and run along the grain");
ok(S.cr[28 * N + 24] === 0, "...but not across it");
S = blank("careful"); put(S, 6, 6, 41, 41, 1); { let n = 0; for (let y = 10; y < 20; y += 3) for (let k = 0; k < 8; k++) { C.chip(S, 14 + k * 2, y, 1, n * 40); n++; run(S, 0.25); } ok(S.stats.cracks === 0, "a slow, careful carve does not crack the ice"); }

// --- falling pieces
S = blank("fall"); put(S, 10, 30, 38, 40, 1); put(S, 20, 20, 24, 28, 1); // body + small floating piece
C.settle(S);
ok(S.shards.length === 1 && S.shards[0].n === 45 && at(S, 22, 24) === 0, "a piece disconnected from the main body becomes a falling shard");
{ let landed = false; for (let i = 0; i < 90 && !landed; i++) { C.tick(S); landed = S.events.some(e => e.t === "land"); } ok(landed && S.shards.length === 0, "the shard lands and shatters"); }
dry(() => { S = blank("fall2"); put(S, 10, 30, 38, 40, 1); put(S, 20, 10, 22, 12, 1); S.dirty = true; const body = total(S, 1);
C.settle(S); run(S, 3); ok(total(S, 1) === body - 9, "a shattered shard leaves the grid and the body is untouched"); });
S = blank("impact"); put(S, 10, 30, 38, 40, 1); put(S, 20, 10, 25, 15, 1); S.dirty = true; C.settle(S); run(S, 3);
let imp = 0; for (let i = 0; i < N * N; i++) imp += S.st[i]; ok(imp > 0.2 || S.stats.cracks > 0, "a shard landing on ice adds stress");
S = blank("split"); put(S, 8, 8, 40, 40, 1); for (let y = 8; y <= 40; y++) { S.s[y * N + 24] = 0; S.cr[y * N + 24] = 1; } // a full crack
S.dirty = true; C.settle(S); ok(S.shards.length === 1, "a crack through the block splits it and one half falls");

// --- water
S = blank("flow"); put(S, 10, 40, 38, 42, 1); S.s[10 * N + 24] = 2;
run(S, 3); { let y = -1; for (let i = 0; i < N * N; i++) if (S.s[i] === 2) y = (i / N) | 0; ok(total(S, 2) === 1 && y === 39, "water falls and lands on ice"); }
S = blank("pool"); put(S, 5, 40, 40, 42, 1); put(S, 5, 30, 5, 39, 1); put(S, 14, 30, 14, 39, 1); for (let x = 7; x <= 12; x++) { S.s[38 * N + x] = 2; S.s[37 * N + x] = 2; }
dry(() => run(S, 4)); { let rows = new Set(); for (let i = 0; i < N * N; i++) if (S.s[i] === 2) rows.add((i / N) | 0); ok(total(S, 2) === 12 && rows.size <= 2, "water pools in a cavity (" + total(S, 2) + " cells in " + rows.size + " rows)"); }
S = blank("mass"); put(S, 8, 40, 40, 41, 1); put(S, 8, 15, 9, 39, 1); put(S, 39, 15, 40, 39, 1); for (let x = 12; x < 30; x++) for (let y = 20; y < 24; y++) S.s[y * N + x] = 2;
{ const w = total(S, 2) + total(S, 1); dry(() => run(S, 1.5)); ok(total(S, 2) + total(S, 1) === w, "flowing water conserves mass"); }
S = blank("drain"); S.s[20 * N + 20] = 2; run(S, 4); ok(total(S, 2) === 0 && S.stats.drained === 1, "water that reaches the floor drains away and is counted");

// --- melt
S = blank("melt"); put(S, 10, 30, 38, 40, 1); { const i0 = total(S, 1); run(S, 60); ok(total(S, 1) < i0, "exposed ice melts over time"); }
S = blank("melt2"); put(S, 10, 30, 38, 40, 1); S.coldT = 1e9; run(S, 20); const coldLoss = total(S, 1);
S = blank("melt3"); put(S, 10, 30, 38, 40, 1); run(S, 20); ok(coldLoss > total(S, 1), "melting is slower when cold");
S = blank("inner"); put(S, 10, 10, 38, 38, 1); const inner = at(S, 24, 24); run(S, 5); ok(inner === 1 && at(S, 24, 24) === 1, "buried ice does not melt");

// --- heat
S = blank("heat"); put(S, 10, 30, 38, 40, 1); const hi = total(S, 1); const hr = C.heat(S, 24, 30, 0);
ok(hr.n === 2 && total(S, 1) === hi - 2 && total(S, 2) === 2, "heat touch turns ice into water (mass kept)");
ok(C.heat(S, 24, 30, 20) === null, "heat is rate-capped too");
S = blank("heat2"); put(S, 10, 10, 38, 38, 1); S.st[24 * N + 24] = 0.8; C.heat(S, 24, 24, 0); ok(S.st[24 * N + 25] < 0.8, "warmth relaxes stress");

// --- cold snap
S = blank("cold"); ok(C.cold(S) && S.charge === C.T.COLD_START - 1 && S.coldT > 0, "cold snap spends a charge");
C.cold(S); ok(!C.cold(S), "cold snap is refused when out of charges");
{ const T = blank("regen"); T.charge = 0; run(T, C.T.COLD_REGEN + 1); ok(T.charge >= 1, "charges regenerate"); }
// refreeze repairs an over-cut
S = blank("repair"); put(S, 10, 30, 38, 40, 1); put(S, 18, 27, 30, 29, 1); // a ridge
for (let x = 22; x <= 26; x++) for (let y = 27; y <= 29; y++) S.s[y * N + x] = 0; // gouge it out
const gouge = total(S, 1);
for (let x = 22; x <= 26; x++) for (let y = 28; y <= 29; y++) S.s[y * N + x] = 2; // meltwater sits in the gouge
C.cold(S); run(S, 3);
ok(total(S, 1) === gouge + 10 && total(S, 2) === 0, "a cold snap freezes pooled water, refilling the cavity with carvable ice");
const rem = C.chip(S, 24, 28, 1, 0); ok(rem.n > 0, "refrozen ice can be carved again");
// frozen water has no free-floating droplets: water far from ice stays liquid
S = blank("air"); S.s[10 * N + 10] = 2; C.cold(S); C.tick(S); ok(at(S, 10, 11) === 2 || at(S, 10, 10) === 2, "water with no ice nearby does not freeze in mid-air");
// heal a crack
S = blank("heal"); put(S, 10, 20, 38, 40, 1); for (let y = 20; y <= 30; y++) { S.s[y * N + 24] = 2; S.cr[y * N + 24] = 1; }
C.cold(S); run(S, 3); ok(S.cr[25 * N + 24] === 0 && at(S, 24, 25) === 1, "water freezing in a crack heals it");

// --- wedging
S = blank("wedge"); put(S, 10, 20, 38, 40, 1); for (let y = 20; y <= 32; y++) { S.s[y * N + 24] = 2; S.cr[y * N + 24] = 1; }
let sum0 = 0; for (let i = 0; i < N * N; i++) sum0 += S.st[i];
C.cold(S); run(S, 3); let sum1 = 0; for (let i = 0; i < N * N; i++) sum1 += S.st[i];
ok(S.stats.wedges > 0 && sum1 > sum0 + 1, "water freezing in a narrow crack adds big stress (wedging)");
S = blank("nowedge"); put(S, 10, 30, 38, 40, 1); for (let x = 15; x <= 30; x++) for (let y = 27; y <= 29; y++) S.s[y * N + x] = 2;
C.cold(S); run(S, 3); ok(S.stats.wedges === 0, "an open pool freezing does not wedge");
S = blank("wedge2"); put(S, 10, 10, 38, 38, 1); for (let y = 10; y <= 30; y++) { S.s[y * N + 24] = 2; S.cr[y * N + 24] = 1; }
for (let i = 0; i < N * N; i++) if (S.s[i] === 1) S.st[i] = 0.75; S.stressDirty = true;
C.cold(S); run(S, 4); ok(S.stats.cracks > 0, "wedging stress on already-stressed ice cracks it");

{ let sp = 0; for (let k = 0; k < 10; k++) { const T = C.create("q" + k, { free: true }); for (let y = 5; y < 28; y++) { T.s[y * N + 24] = 2; T.cr[y * N + 24] = 1; } C.cold(T); run(T, 5); if (T.stats.shards > 0) sp++; }
  ok(sp >= 7, "a cold snap on a water-filled narrow slit usually splits the block (" + sp + "/10)"); }
// --- determinism
function playScript(seed) {
  const T = C.create(seed); const r = C.rng(5); let now = 0;
  for (let t = 0; t < 400; t++) { const a = r(); if (a < 0.6) C.chip(T, 6 + r() * 35, 5 + r() * 30, a < 0.3 ? 1 : 2, now); else if (a < 0.8) C.heat(T, 6 + r() * 35, 5 + r() * 30, now); else if (a < 0.82) C.cold(T); now += 40; C.step(T, 0.04); T.events.length = 0; }
  return C.hash(T);
}
ok(playScript("det") === playScript("det"), "the same seed and the same moves give the same block");
ok(playScript("det") !== playScript("det2"), "different seeds diverge");

console.log(checks + " checks, " + fails + " failed");
process.exit(fails ? 1 : 0);
