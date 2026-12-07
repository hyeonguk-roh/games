const D = require("./logic.js"), assert = require("assert");
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // repeatable
const near = (a, b) => Math.abs(a - b) < 1e-9;
assert(near(D.ladd(2, 2), 2 + Math.log10(2))); assert(near(D.lsub(3, 2), Math.log10(900))); assert.equal(D.lsub(2, 2), D.NEG);
assert.equal(D.fmtL(Math.log10(1234)), "1.23K"); assert.equal(D.fmtL(45), "1.00e45"); assert.equal(D.fmtL(123456789), "e123,456,789"); assert.equal(D.fmtL(D.NEG), "0");
assert.deepEqual(D.world(5, 11), D.world(5, 11), "worlds are the same every load"); assert.equal(D.world(5, 11).quirks.length, 2, "boss worlds have two quirks");
let S = D.newState(3); D.enter(S); assert(D.buy(S, 0) && !D.buy(S, 2), "tier 3 needs tier 2 first");
const d = D.draft(S); assert.equal(new Set(d.map(x => x.id)).size, 3, "three different artifacts");
let n = 0; for (let k = 0; k < 1000; k++) { D.tick(S, .001); if (D.tap(S) !== null) n++; } assert(n <= 17, "autoclickers get ~16 taps a second");
// Play 60 worlds like an active player: 4 taps a second, buy everything, catch surges, take the rarest artifact.
S = D.newState(42); D.enter(S); let t = 0, wt = [], surgeAt = 60, slowEnter = 0;
while (S.world <= 60) {
  for (let k = 0; k < 4; k++) { D.tick(S, .25); D.tap(S); } t++;
  if (t >= surgeAt) { D.surge(S); surgeAt = t + 60 / D.effects(S).surgeRate; } D.buyAll(S);
  if (D.charged(S)) { wt.push(S.worldT); const ch = D.draft(S).sort((a, b) => b.r - a.r)[0]; const t0 = Date.now(); D.warp(S, ch); slowEnter = Math.max(slowEnter, Date.now() - t0); }
  assert(S.worldT < 400, `world ${S.world} is not a wall`);
}
wt.sort((a, b) => a - b);
console.log(`ok  60 worlds in ${(t / 60).toFixed(0)} min; per world median ${wt[30].toFixed(0)}s, slowest ${wt.at(-1).toFixed(0)}s; energy now ${D.fmtL(S.E)}; slowest world load ${slowEnter} ms`);
assert(wt.at(-1) < 240 && wt[30] > 10, "worlds take seconds to a few minutes"); assert(slowEnter < 1000, "loading a world is quick");
