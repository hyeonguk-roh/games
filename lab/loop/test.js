const M = require("./logic.js"), assert = require("assert");

// The core tension: chance alone drains you, timing well climbs.
assert.ok(M.ev() > .6 && M.ev() < .8, "base return " + M.ev());
assert.ok(M.ev({}, 1.25, 6) > 1, "skilled return " + M.ev({}, 1.25, 6));

// Simulated rolls match the analytic odds, and reels always show the outcome.
const rand = M.rng(7), n = 200000, count = {jackpot: 0, triple: 0, pair: 0, none: 0};
let paid = 0, near = 0;
for (let i = 0; i < n; i++) {
  const r = M.roll(rand); count[r.kind]++; paid += r.mult; near += r.near;
  const L = r.reels.map(c => c[1]);
  assert.deepEqual(L, r.line);
  if (r.kind === "jackpot") assert.deepEqual(L, [4, 4, 4]);
  if (r.kind === "triple") assert.ok(L[0] === L[1] && L[1] === L[2] && L[0] !== 4);
  if (r.kind === "pair") assert.ok(L[0] === L[1] && L[2] !== L[0]);
  if (r.kind === "none") assert.equal(new Set(L).size, 3, "none has no pair on the line");
  if (r.near && r.kind === "pair") assert.ok(r.reels[2][0] === 4 || r.reels[2][2] === 4, "third star just off the line");
}
assert.ok(Math.abs(paid / n - M.ev()) < .02, "simulated EV " + paid / n);
assert.ok(near / n > .3, "near-misses are common: " + near / n);

// Skill grades and dynamic difficulty.
assert.equal(M.skill(.5, .3).grade, "perfect");
assert.equal(M.skill(.6, .3).grade, "hit");
assert.equal(M.skill(.9, .3).grade, "miss");
assert.ok(M.nextZone(.3, "hit") < .3 && M.nextZone(.3, "miss") > .3);
let w = .3; for (let i = 0; i < 100; i++) w = M.nextZone(w, "perfect"); assert.ok(w >= .06);

console.log("loop ok", count);
