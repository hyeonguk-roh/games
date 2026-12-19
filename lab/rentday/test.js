"use strict";
// node lab/rentday/test.js : no dependencies, exits non-zero on failure.
const R = require("./logic.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.error("FAIL: " + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + " (got " + JSON.stringify(a) + ", want " + JSON.stringify(b) + ")");

// Build a board of Pebbles with overrides {index: "glyph" | ["glyph", age]} and resolve it.
function B(over) {
  const b = []; for (let i = 0; i < R.N; i++) b.push(R.mk("pebble"));
  for (const k in over) { const v = over[k], g = Array.isArray(v) ? v[0] : v; b[k] = R.mk(g); if (Array.isArray(v)) b[k].age = v[1]; }
  const r = R.resolve(b); return { b, sc: r.sc, ev: r.events, txt: r.events.map(e => e.txt) };
}
const has = (r, re) => r.txt.some(t => re.test(t));
const glyphs = b => b.map(t => t.g);

// ---- layout facts
eq([R.COLS, R.ROWS, R.N], [5, 4, 20], "board is 5x4");
ok(R.IDS.length >= 8, "at least 8 glyphs");
eq(R.PERIOD, 6, "rent every 6 spins");

// ---- Pebble
{ const r = B({}); eq(r.sc.reduce((a, b) => a + b, 0), 20, "20 pebbles score 20"); }

// ---- Seed
{ const r = B({ 0: ["seed", 3] }); eq(r.sc[0], 1, "unripe seed scores 1"); eq(r.b[0].age, 3, "unripe seed keeps growing"); }
eq([1, 2, 3].map(R.seedVal), [4, 12, 24], "seed growth ladder");
{ const r = B({ 0: ["seed", 2], 1: "lantern" });
  eq(r.sc[0], 1 + R.seedVal(2), "seed ripens beside Lantern"); eq(r.b[0].age, 0, "ripe seed replants");
  eq(r.sc[1], 2 + 2, "Lantern lit by ripened Seed"); ok(has(r, /Seed ripened by Lantern/), "log says Seed ripened"); }
{ const r = B({ 0: ["seed", 1], 1: "bell" }); eq(r.sc[0], (1 + R.seedVal(1)) * 2, "Bell ripens then doubles Seed"); }
{ const r = B({ 0: ["seed", 0], 1: "lantern" }); eq(r.sc[0], 1, "age-0 seed does not ripen"); }

// ---- Bell
{ const r = B({ 6: "bell" }); eq(r.sc[6], 2, "Bell scores 2"); eq([1, 5, 7, 11].map(i => r.sc[i]), [2, 2, 2, 2], "Bell doubles all 4 neighbours"); eq(r.sc[0], 1, "Bell leaves non-neighbours"); ok(has(r, /Bell doubled Pebble \+1/), "log reads 'Bell doubled Pebble +1'"); }
{ const r = B({ 5: "bell", 6: "ember", 7: "bell" }); eq(r.sc[6], 7 * 4, "two Bells quadruple the Ember between them"); }

// ---- Ember
{ const r = B({ 6: ["ember", 0], 5: ["seed", 2], 7: ["seed", 1] });
  eq(r.sc[6], 7 + R.seedVal(2) + R.seedVal(1), "Ember takes burnt Seeds' growth"); eq([r.b[5].g, r.b[7].g], ["ash", "ash"], "Seeds burn to Ash"); eq(r.b[6].g, "ember", "young Ember survives"); }
{ const r = B({ 6: ["ember", 1] }); eq(r.sc[6], 7, "old Ember still scores"); eq(r.b[6].g, "ash", "Ember burns itself after 2 spins"); }

// ---- Ash + Root
{ const r = B({ 0: "ash" }); eq(r.sc[0], 0, "Ash alone scores nothing"); }
{ const r = B({ 6: "root", 7: "ash", 5: "ash" }); eq(r.sc[6], 1 + 12, "Root +6 per Ash"); eq([r.b[5].g, r.b[7].g], ["seed", "seed"], "Root turns Ash into Seed"); }
{ const r = B({ 6: "root" }); eq(r.sc[6], 1, "Root alone is plain"); }

// ---- Moth
{ const r = B({ 6: "moth", 7: "bell" }); eq(r.sc[7], 0, "Moth eats the best neighbour's score"); eq(r.b[7].g, "ash", "Moth converts it to Ash"); ok(r.sc[6] >= 4, "Moth gains the score +2"); ok(has(r, /Moth ate Bell/), "log names the meal"); }
{ const r = B({ 6: "moth", 7: "ember" }); eq(r.sc[6], 7 + 2, "Moth takes Ember's 7"); }
{ const r = B({ 6: "moth", 7: "ember", 5: "bell" }); ok(r.sc[6] > 9, "Bell doubles Moth's loot after the meal"); }

// ---- Magnet
{ const r = B({ 6: "magnet", 7: "bell", 18: "bell" });
  const near = R.NB[6].filter(i => r.b[i].g === "bell").length; eq(near, 2, "Magnet pulled a matching Bell next to its pair");
  ok(r.sc[6] >= 1 + 2, "Magnet scores +2 for the Bell pair"); ok(has(r, /Magnet pulled Bell/), "log shows the pull"); }
{ const r = B({ 6: "magnet" }); eq(r.sc[6], 1, "Magnet alone scores 1"); }

// ---- Mirror
{ const r = B({ 6: "mirror", 7: "ember" }); eq(r.sc[6], 7, "Mirror copies Ember's score"); ok(has(r, /Mirror copied Ember/), "log shows copy"); }
{ const r = B({ 6: "mirror", 7: "bell" }); eq(r.sc[5], 2, "Mirror-as-Bell doubles its neighbours"); }
{ const r = B({ 6: "mirror" }); eq(r.sc[6], 1, "Mirror with nothing to copy scores as Pebble"); }
{ const r = B({ 6: "mirror", 7: "ember", 5: ["seed", 2] }); eq(r.b[5].g, "ash", "Mirror-as-Ember burns Seeds too"); }

// ---- emergent chains the rules allow
{ const r = B({ 5: ["seed", 2], 6: ["ember", 0], 0: "root" });
  ok(has(r, /Ember burned Seed/) && has(r, /Root drank Ash/), "Ember->Ash->Root chain fires"); eq(r.b[5].g, "seed", "chain leaves a fresh Seed behind"); }
{ const r = B({ 6: "moth", 7: "bell", 8: "root" });
  ok(has(r, /Moth ate Bell/) && has(r, /Root drank Ash/), "Moth->Ash->Root chain fires"); }

// ---- Frost + holds
{ const s = R.create({ seed: "f" });
  s.board[6] = R.mk("frost"); s.board[7] = R.mk("seed"); s.board[5] = R.mk("bell"); s.board[1] = R.mk("lantern");
  ok(R.toggleHold(s, 6), "hold Frost"); const fp = R.freezePlan(s);
  eq(fp.plan.length, 2, "Frost freezes 2 neighbours"); ok(fp.kept[1] && fp.kept[5] && !fp.kept[7], "Frost picks the 2 best (Lantern, Bell)");
  eq(s.held.filter(Boolean).length, 1, "free holds don't use the player's holds");
  R.toggleHold(s, 7); ok(R.toggleHold(s, 11) === false, "still capped at 2 player holds");
  R.spin(s, 1000); eq(s.board[1].g, "lantern", "frozen tile stays"); eq(s.board[1].age, 1, "frozen tile aged, not redrawn"); eq(s.board[5].g, "bell", "second frozen tile stays");
  ok(R.spin(s, 1001).ok === false, "cap holds after frost test"); }
{ const s = R.create({ seed: "ff" }); s.board.forEach((_, i) => s.board[i] = R.mk("frost"));
  R.toggleHold(s, 0); eq(R.freezePlan(s).plan.length, 3, "Frost chain is capped at 3 free holds"); }

// ---- hold limit
{ const s = R.create({ seed: "h" });
  ok(R.toggleHold(s, 0) && R.toggleHold(s, 1), "two holds ok"); eq(R.toggleHold(s, 2), false, "third hold refused"); eq(s.held.filter(Boolean).length, 2, "exactly 2 held");
  ok(R.toggleHold(s, 0), "release works"); ok(R.toggleHold(s, 2), "then hold elsewhere");
  const keep = s.board[1], keep2 = s.board[2]; R.spin(s, 5000);
  ok(s.board[1] === keep && s.board[2] === keep2, "held tiles are not redrawn"); eq(keep.age, 1, "held tile ages");
  eq(s.held.filter(Boolean).length, 0, "holds clear after a spin"); eq(R.HOLDS, 2, "run holds = 2");
  const sb = R.create({ seed: "h", mode: "sandbox" }); for (let i = 0; i < 6; i++) R.toggleHold(sb, i); ok(sb.held.filter(Boolean).length === 6, "sandbox allows more holds"); }

// ---- spin rate cap
{ const s = R.create({ seed: "c" });
  ok(R.spin(s, 1000).ok, "first spin ok"); const rs = s.rs, sp = s.spins, bd = JSON.stringify(s.board);
  const r = R.spin(s, 1100); eq(r.ok, false, "spin 100ms later refused"); ok(s.rs === rs && s.spins === sp && JSON.stringify(s.board) === bd, "refused spin changes nothing (no free redraw)");
  eq(R.canSpin(s, 1349), false, "349ms still capped"); ok(R.canSpin(s, 1350), "350ms allowed"); ok(R.spin(s, 1350).ok, "spin after 350ms");
  const t = R.create({ seed: "c", mode: "sandbox" }); let okc = 0; for (let ms = 0; ms < 3000; ms += 10) if (R.spin(t, 10000 + ms).ok) okc++;
  ok(okc <= 9, "mashing every 10ms for 3s gives at most 9 spins, got " + okc); }

// ---- determinism by seed
{ const run = seed => { const s = R.create({ seed }); const out = []; for (let i = 0; i < 12; i++) { if (s.phase === "offer") R.pick(s, { add: s.offers[0] }); if (s.phase !== "play") break; s.held[i % 20] = true; const r = R.spin(s, i * 400); out.push(r.score, glyphs(s.board).join(""), r.events.map(e => e.txt).join("|")); } return JSON.stringify([out, s.pool, s.offers]); };
  eq(run("same"), run("same"), "same seed, same run"); ok(run("same") !== run("other"), "different seed differs");
  const a = R.create({ seed: "d1" }), b = R.create({ seed: "d1" }); eq(glyphs(a.board), glyphs(b.board), "starting boards match"); }

// ---- rent logic
{ eq(R.rentFor(1) < R.rentFor(2) && R.rentFor(2) < R.rentFor(3), true, "rent climbs");
  const r2 = R.rentFor(2) / R.rentFor(1), r6 = R.rentFor(7) / R.rentFor(6); ok(Math.abs(r2 - r6) < 0.05 && r2 > 1.1, "rent is geometric");
  ok(R.rentFor(1) < 20 * R.PERIOD, "rent 1 beatable with 10 plain glyphs");
  const s = R.create({ seed: "r" }); eq(s.pool.length, 10, "start pool 10"); ok(s.pool.every(g => g === "pebble"), "start pool is plain");
  eq(s.rent, R.rentFor(1), "rent 1 set"); let t = 0;
  for (let i = 0; i < 5; i++) { eq(R.spin(s, t += 400).rent, null, "no rent before spin 6"); }
  const last = R.spin(s, t += 400); eq(last.rent, "paid", "20 pebbles x6 pays rent 1"); eq(s.phase, "offer", "offer phase"); eq(s.offers.length, 3, "three offers"); eq(new Set(s.offers).size, 3, "offers distinct");
  ok(R.spin(s, t += 400).ok === false, "no spinning during offer");
  ok(!R.pick(s, { add: "ash2" }) && !R.pick(s, { add: R.IDS.find(g => !s.offers.includes(g)) }), "can't pick a glyph not offered");
  const surplus = s.periodScore - s.rent; const g = s.offers[0]; ok(R.pick(s, { add: g }), "pick adds"); eq(s.pool.length, 11, "pool grew"); eq(s.rentIdx, 2, "rent index advanced"); eq(s.rent, R.rentFor(2), "rent 2"); eq(s.period, 0, "period reset"); eq(s.periodScore, Math.floor(surplus * 0.25), "25% of surplus carries"); eq(s.phase, "play", "back to play");
  const s2 = R.create({ seed: "r" }); t = 0; for (let i = 0; i < 6; i++) R.spin(s2, t += 400);
  ok(R.pick(s2, { remove: "pebble" }), "thinning removes a glyph"); eq(s2.pool.length, 9, "pool thinned");
  const s3 = R.create({ seed: "r" }); s3.rent = 1e9; t = 0; for (let i = 0; i < 6; i++) R.spin(s3, t += 400);
  eq(s3.phase, "over", "failing rent ends the run"); ok(s3.best.score >= 20 && s3.bestChain.board.length === 20, "best spin recorded"); eq(s3.paid, 0, "no rents paid"); ok(R.spin(s3, t + 999).ok === false, "no spinning after the run ends");
  const s4 = R.create({ seed: "r" }); s4.pool = ["pebble", "pebble", "pebble", "pebble"]; s4.phase = "offer"; s4.offers = ["bell", "seed", "ash"]; ok(!R.pick(s4, { remove: "pebble" }) && s4.pool.length === 4, "pool never thinned below 4"); }

// ---- sandbox
{ const s = R.create({ seed: "z", mode: "sandbox" }); eq(s.mode, "sandbox", "sandbox mode"); ok(R.IDS.every(g => s.pool.includes(g)), "all glyphs in sandbox pool");
  let t = 0; for (let i = 0; i < 30; i++) R.spin(s, t += 400); eq(s.phase, "play", "sandbox never ends"); eq(s.rent, 0, "no rent in sandbox");
  ok(R.place(s, 3, "moth") && s.board[3].g === "moth", "paint a tile"); ok(R.tweak(s, "bell", 1), "add to pool"); ok(R.poolCounts(s).bell === 3, "pool count updates");
  const run = R.create({ seed: "z" }); ok(!R.place(run, 3, "moth"), "no painting in a run"); }

// ---- juice tier + daily seed
ok(R.tier(10, 10) === 1 && R.tier(40, 10) === 3 && R.tier(2, 10) === 0, "juice tiers scale with score");
eq(R.dailySeed(5), "daily-5", "daily seed from day");

// ---- balance smoke: a no-thought bot (no holds, first offer) pays rent 1 nearly always
{ let paid1 = 0; const T = 60; for (let k = 0; k < T; k++) { const s = R.create({ seed: "bot" + k }); let t = 0; while (s.phase !== "over" && s.rentIdx <= 30) { if (s.phase === "offer") R.pick(s, { add: s.offers[0] }); else R.spin(s, t += 400); } if (s.paid >= 1) paid1++; }
  ok(paid1 >= T * 0.95, "no-thought bot pays rent 1 (" + paid1 + "/" + T + ")"); }

console.log((fails ? "FAILED " + fails : "ok") + " (" + n + " checks)");
process.exit(fails ? 1 : 0);
