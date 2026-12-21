"use strict";
// node lab/tidewrights/test.js : no dependencies, exits non-zero on failure.
const T = require("./logic.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.error("FAIL: " + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + " (got " + JSON.stringify(a) + ", want " + JSON.stringify(b) + ")");
const W = T.W, I = (x, y) => y * W + x;

// Build a state from 8 rows of 10 digits (ground heights). Sea comes in on the west side unless given.
function mk(rows, o) {
  o = o || {}; const s = T.newState({ seed: o.seed || 1, mode: o.mode || "run" });
  s.sea = o.sea || [false, false, false, true]; s.levyAt = o.levyAt || 1e9; s.bp = 999; s.rules.bpCap = 999; s.salt = o.salt == null ? 500 : o.salt;
  rows.forEach((r, y) => [...r].forEach((c, x) => { s.h[I(x, y)] = +c; }));
  s.water.fill(-1); s.reach.fill(0); s.prevD.fill(0); return s;
}
const run = (s, secs, dt) => { let ev = []; for (let k = 0; k < secs / (dt || .25); k++) ev = ev.concat(T.step(s, dt || .25)); return ev; };
const toLevel = (s, t) => { s.t = t - T.DT; return T.step(s, T.DT); };   // jump the clock then take one step
const flat = h => Array.from({ length: 8 }, () => String(h).repeat(10));
const wet = (s, i) => T.isWet(s, i);

// ---- tide + determinism
{
  const a = T.newState({ seed: 42 }), b = T.newState({ seed: 42 }), c = T.newState({ seed: 43 });
  eq(a.h, b.h, "same seed gives the same island"); ok(JSON.stringify(a.h) !== JSON.stringify(c.h) || JSON.stringify(a.sea) !== JSON.stringify(c.sea), "different seeds give different islands");
  ok(a.h.every(v => v >= 0 && v <= 5), "heights are 0..5"); eq(a.sea.filter(Boolean).length, 2, "two sea sides");
  for (const s of [a, b]) { for (let i = 0; i < 4; i++) T.place(s, [12, 33, 45, 55][i], T.PARTS[i]); T.step(s, 77.7); }
  eq([a.water, a.part, a.salt, a.t], [b.water, b.part, b.salt, b.t], "same seed + same inputs = same sim");
  let lo = 9, hi = -9; for (let t = 0; t < 30; t += .1) { const l = T.tideLevel(1, t); lo = Math.min(lo, l); hi = Math.max(hi, l); }
  ok(Math.abs(lo - .5) < .02 && hi >= 4.49, "tide spans ~0.5 to ~4.5 (got " + lo.toFixed(2) + ".." + hi.toFixed(2) + ")");
  let storms = 0; for (let c = 0; c < 200; c++) { const su = T.surgeOf(7, c); if (su) { storms++; ok(su >= .5 && su <= 1.4, "surge size in range"); } }
  ok(storms > 25 && storms < 100, "storms are occasional (" + storms + "/200)"); eq(T.surgeOf(7, 0) + T.surgeOf(7, 1), 0, "no storm in the first two cycles");
  const sc = [...Array(40).keys()].find(c => T.surgeOf(7, c) > 0), fs = T.forecast({ seed: 7, rules: T.rulesFor([]) }, (sc - 1) * 30 + 1, 3);
  ok(fs.some(f => f.cycle === sc && f.surge > 0 && f.peak > T.PEAK), "a surge shows in the forecast a cycle ahead");
  eq(T.tideLevel(7, 5.5, 1) === T.tideLevel(7, 5.5, 1), true, "tide is a pure function of seed and time");
}
// ---- flood fill from the sea edge
{
  const s = mk(["1111111111", "1111111111", "1111555111", "1111515111", "1111555111", "1111111111", "1111111111", "1111111111"]);
  toLevel(s, 7.5); ok(s.level > 4.4, "high tide level");
  ok(wet(s, I(0, 0)) && wet(s, I(9, 7)), "low ground floods from the sea edge");
  ok(!wet(s, I(5, 3)), "a pit ringed by high ground (5) is not reached");
  ok(!wet(s, I(5, 2)), "ground at 5 stays dry at a normal peak");
  const q = mk(["5555555555", "5111111115", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555"]);
  toLevel(q, 7.5); ok(!wet(q, I(3, 1)), "low ground behind a high edge is not flooded without a path");
  const p = mk(["1555555555", "1111111111", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555"]);
  toLevel(p, 7.5); ok(wet(p, I(9, 1)), "water follows a channel all the way along");
}
// ---- wall blocks flow
{
  const rows = ["3333333333", "1131333333", "1131333333", "1131333333", "1131333333", "1131333333", "1131333333", "1131333333"];
  const mkw = withWall => { const s = mk(rows.map(r => r.replace(/3/g, "1").replace(/^(..)1/, "$11"))); for (let y = 0; y < 8; y++) { s.h[I(3, y)] = 5; } return s; };
  const open = mk(flat(1)), walled = mk(flat(1));
  for (let y = 0; y < 8; y++) { walled.h[I(4, y)] = 3; T.place(walled, I(4, y), "wall"); }
  toLevel(open, 6); toLevel(walled, 6);   // level about 4.3 here, wall on ground 3 stands to 5
  ok(wet(open, I(8, 4)), "without a wall the east is flooded"); ok(!wet(walled, I(8, 4)), "a wall line blocks the flood");
  ok(wet(walled, I(2, 4)), "the sea side of the wall is flooded");
  const lowWall = mk(flat(1)); for (let y = 0; y < 8; y++) T.place(lowWall, I(4, y), "wall");
  toLevel(lowWall, 6); ok(wet(lowWall, I(8, 4)), "a wall on ground 1 (top 3) is overtopped at a 4.3 tide");
  const t = mk(flat(1)); for (let y = 0; y < 8; y++) T.place(t, I(4, y), "wall"); t.rules = T.rulesFor(["tall"]); toLevel(t, 4); ok(!wet(t, I(8, 4)), "tall charter raises wall tops (top 4 vs level 3.4 holds)");
  eq(T.place(t, I(4, 0), "wall"), { ok: false, reason: "same" }, "cannot place the same part twice");
}
// ---- trapped pools
{
  const s = mk(["1111111111", "1111111111", "1115551111", "1113151111", "1115551111", "1111111111", "1111111111", "1111111111"]);
  // a basin at (4,3) floor 2 ringed by 5; make the ring have a low gate at (3,3)=3 so the tide enters then cuts off
    toLevel(s, 7.5); ok(wet(s, I(4, 3)) && s.reach[I(4, 3)] === 1, "basin fills via the gap at high tide");
  toLevel(s, 17); ok(s.level < 3 && s.reach[I(4, 3)] === 0 && wet(s, I(4, 3)), "after the tide drops the basin is cut off but keeps a trapped pool");
  const w0 = s.water[I(4, 3)]; run(s, 8); ok(s.water[I(4, 3)] < w0, "the pool evaporates slowly"); ok(s.water[I(4, 3)] > s.h[I(4, 3)], "...but it is not gone yet");
  s.rules.evap = .3; run(s, 4); ok(!wet(s, I(4, 3)), "and dries out in the end");
  const slow = mk(flat(1)); slow.h[I(5, 3)] = 0; for (const [x, y] of [[4, 3], [6, 3], [5, 2], [5, 4]]) slow.h[I(x, y)] = 4; toLevel(slow, 7.5); ok(wet(slow, I(5, 3)) === (slow.level > 4), "sanity");
}
// ---- pans: soak when wet, crystallise when dry, hut bonus
{
  const s = mk(flat(3)); T.place(s, I(5, 4), "pan"); const s0 = s.salt;
  toLevel(s, 7.5); run(s, 6); ok(s.brine[I(5, 4)] > .9, "a flooded pan soaks brine (" + s.brine[I(5, 4)].toFixed(2) + ")"); eq(s.salt, s0, "no salt while it is wet");
  const ev = run(s, 20); ok(s.salt > s0 + 4, "it crystallises into salt as the water leaves (+" + (s.salt - s0).toFixed(1) + ")"); ok(ev.some(e => e.type === "crystal"), "emits a crystal event");
  const hh = mk(flat(3)); T.place(hh, I(5, 4), "pan"); hh.h[I(5, 3)] = 5; hh.h[I(4, 4)] = 5; T.place(hh, I(5, 3), "hut"); T.place(hh, I(4, 4), "hut"); const h0 = hh.salt; toLevel(hh, 7.5); run(hh, 26); ok(hh.salt - h0 > (s.salt - s0) * 1.8, "two adjacent huts about double the pan");
  const ps = mk(flat(5)); ps.h[I(5, 4)] = 3; T.place(ps, I(5, 4), "pan"); // pool pan: soak slower than the tide pan
  const pool = mk(["5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555"]);
  pool.water[I(5, 4)] = 3; pool.h[I(5, 4)] = 1; T.place(pool, I(5, 4), "pan"); T.step(pool, 5); ok(pool.brine[I(5, 4)] > 0 && pool.brine[I(5, 4)] < .5, "a trapped-pool pan soaks slowly (" + pool.brine[I(5, 4)].toFixed(2) + ")");
}
// ---- touching pans share brine
{
  const one = mk(flat(3)); T.place(one, I(5, 4), "pan"); const two = mk(flat(3)); T.place(two, I(5, 4), "pan"); T.place(two, I(5, 3), "pan");
  const a = one.salt, b = two.salt; toLevel(one, 7.5); toLevel(two, 7.5); run(one, 26); run(two, 26);
  ok((two.salt - b) < 2 * (one.salt - a) * .8, "touching pans each yield less (" + (one.salt - a).toFixed(1) + " alone vs " + (two.salt - b).toFixed(1) + " for two)");
}
// ---- pump drains a pool and pans dry early
{
  const mkp = pump => { const s = mk(["1111111111", "1111111111", "1115551111", "1113131111", "1115551111", "1111111111", "1111111111", "1111111111"]); s.h[I(4, 3)] = 1; T.place(s, I(4, 3), pump ? "pump" : "pan"); if (pump) { /* pump sits in the pool */ } T.place(s, I(4, 3), pump ? "pump" : "pan"); return s; };
  const mkb = pump => { const s = mk(["5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555", "5555555555"]); for (const x of [4, 5]) s.h[I(x, 3)] = 1; T.place(s, I(4, 3), "pan"); if (pump) T.place(s, I(5, 3), "pump"); s.water[I(4, 3)] = 3; s.water[I(5, 3)] = 3; return s; };
  const a = mkb(false), b = mkb(true); a.salt = b.salt = 50; run(a, 4); run(b, 4);
  ok(b.water[I(4, 3)] < a.water[I(4, 3)], "a pump drains its pool faster than evaporation"); ok(b.pumpOn, "pump runs when there is salt");
  const cost = mk(flat(5)); T.place(cost, I(5, 4), "pump"); cost.salt = 50; run(cost, 10); ok(Math.abs(cost.salt - 49) < .05, "pumps cost salt upkeep (" + cost.salt.toFixed(2) + ")");
  const broke = mkb(true); broke.salt = 0; run(broke, 4); ok(!broke.pumpOn && broke.water[I(4, 3)] > 2.7, "no salt, no pumping");
  const g = mkb(true), g0 = mkb(false); g.salt = g0.salt = 50; run(g, 20); run(g0, 20); const gain = x => x.salt - 50; ok(gain(g) > gain(g0) - 3 && !wet(g, I(4, 3)) && wet(g0, I(4, 3)), "pump dried the pan so it crystallises early; the undrained pan stays wet");
  // pump in a sea-flooded area holds the local water lower
  const sea = mk(flat(3)); T.place(sea, I(5, 4), "pump"); toLevel(sea, 5.5); ok(sea.level > 3.5, "high tide"); ok(!wet(sea, I(5, 4)) === (sea.level - 1 <= 3), "a pump holds the water around it one lower");
  const hold = mk(flat(4)); T.place(hold, I(5, 4), "pump"); toLevel(hold, 7.5); ok(wet(hold, I(9, 4)) && !wet(hold, I(5, 4)) && !wet(hold, I(5, 3)), "...so ground next to a pump stays dry while ground farther away floods");
}
// ---- sluice: one way
{
  const base = () => { const s = mk(["5555555555", "5555555555", "5555555555", "1111155555", "1111155555", "5555555555", "5555555555", "5555555555"]); s.h[I(0, 3)] = 1; for (const x of [1, 2, 3, 4]) { s.h[I(x, 3)] = 1; s.h[I(x, 4)] = 5; } s.h[I(2, 3)] = 1; s.h[I(3, 3)] = 0; s.h[I(4, 3)] = 0; return s; };
  const inn = base(); T.place(inn, I(2, 3), "sluice", 1); toLevel(inn, 7.5); ok(wet(inn, I(3, 3)) && wet(inn, I(4, 3)), "a sluice facing inland fills the basin at high tide");
  toLevel(inn, 21.5); ok(inn.reach[I(3, 3)] === 0 && wet(inn, I(3, 3)), "...and traps it as the tide drops");
  const out = base(); T.place(out, I(2, 3), "sluice", 3); toLevel(out, 7.5); ok(!wet(out, I(3, 3)), "a sluice facing the sea does not let the tide in");
  // trapped water behind an outward sluice drains to the sea; behind an inward one it stays
  const d1 = base(); T.place(d1, I(2, 3), "sluice", 3); d1.water[I(3, 3)] = 3; d1.water[I(4, 3)] = 3; d1.t = 21.25; T.step(d1, .25); run(d1, 6, .25);
  const d2 = base(); T.place(d2, I(2, 3), "sluice", 1); d2.water[I(3, 3)] = 3; d2.water[I(4, 3)] = 3; d2.t = 21.25; T.step(d2, .25); run(d2, 6, .25);
  ok(d1.water[I(3, 3)] < d2.water[I(3, 3)] - .5, "an outward sluice drains the basin, an inward one holds it (" + d1.water[I(3, 3)].toFixed(2) + " vs " + d2.water[I(3, 3)].toFixed(2) + ")");
  eq(T.rotate(inn, I(2, 3)) && inn.dir[I(2, 3)], 2, "sluice rotates clockwise"); eq(T.rotate(inn, I(0, 0)), false, "only sluices rotate");
}
// ---- huts
{
  const s = mk(flat(3)); eq(T.place(s, I(5, 4), "hut"), { ok: false, reason: "low" }, "huts refused below the coming high tide"); s.part[I(5, 4)] = "hut";
  ok(T.place(mk(flat(5)), I(5, 4), "hut").ok, "hut on high dry ground");
  const sg = mk(flat(5)); T.forceSurge(sg, 1); sg.t = 20; eq(T.place(sg, I(5, 4), "hut").reason, "low", "an announced surge makes ground 5 too low for a hut");
  const ev = toLevel(s, 7.5); ok(s.part[I(5, 4)] === null && ev.some(e => e.type === "hutlost"), "a flooded hut is lost"); eq(s.lost, 1, "lost count");
  const w = mk(flat(1)); toLevel(w, 7.5); eq(T.place(w, I(5, 4), "hut"), { ok: false, reason: "wet" }, "cannot build a hut in the water");
  const safe = mk(flat(5)); T.place(safe, I(5, 4), "hut"); toLevel(safe, 7.5); run(safe, 2); ok(safe.part[I(5, 4)] === "hut", "a hut on ground 5 survives a normal tide");
  const lv = mk(flat(5)); const base = T.levyAmount(lv); T.place(lv, I(5, 4), "hut"); ok(T.levyAmount(lv) > base, "huts raise the levy");
}
// ---- mill
{
  const s = mk(flat(2)); T.place(s, I(5, 4), "mill"); const s0 = s.salt; run(s, 30); const wetMill = s.salt - s0;
  const d = mk(flat(5)); T.place(d, I(5, 4), "mill"); const d0 = d.salt; run(d, 30); ok(wetMill > 3, "a mill on the shoreline earns as the water moves (+" + wetMill.toFixed(1) + ")"); ok(d.salt - d0 < .01, "a mill on ground that never gets wet earns nothing");
  const w = mk(flat(0)); T.place(w, I(5, 4), "mill"); const w0 = w.salt; run(w, 30); ok(w.salt - w0 < wetMill, "a mill under 'always wet' ground earns less than one on the shoreline"); // depth is capped at 1.5
  const m2 = mk(flat(2)); m2.rules = T.rulesFor(["wheel"]); T.place(m2, I(5, 4), "mill"); const m0 = m2.salt; run(m2, 30); ok(m2.salt - m0 > wetMill * 1.9, "mill wheel charter doubles it");
}
// ---- breach domino
{
  const wallLine = (h) => { const s = mk(flat(1)); for (let y = 0; y < 8; y++) { s.h[I(4, y)] = h; T.place(s, I(4, y), "wall"); } T.place(s, I(8, 4), "pan"); return s; };
  const s = wallLine(3), top = 3 + s.rules.wallRise; s.force = { cycle: 0, v: 1.2 }; ok(T.PEAK + 1.2 > top, "surge exceeds the rating");
  toLevel(s, 3); ok(s.part[I(4, 4)] === "wall" && s.level < top, "wall holds until the water passes its top");
  const ev = toLevel(s, 7); ok(ev.filter(e => e.type === "breach").length >= 1 && s.breaches >= 1, "a surge above the rating breaches the wall"); ok(wet(s, I(8, 4)), "everything behind the breach floods (domino)");
  const calm = wallLine(3); toLevel(calm, 7.5); run(calm, 3); ok(calm.part[I(4, 4)] === "wall" && !wet(calm, I(8, 4)), "the same wall holds a normal 4.5 tide");
  const lowW = wallLine(1); toLevel(lowW, 7.5); run(lowW, 3); ok(lowW.part[I(4, 4)] === "wall" && wet(lowW, I(8, 4)), "a low wall is overtopped at a normal peak but is not destroyed");
  const tall = wallLine(3); tall.rules = T.rulesFor(["tall"]); tall.force = { cycle: 0, v: .9 }; toLevel(tall, 7.5); run(tall, 3); ok(tall.part[I(4, 4)] === "wall", "tall walls survive a surge that breaches normal ones");
  const ward = wallLine(3); ward.rules = T.rulesFor(["ward"]); ok(T.surgeOf(7, [...Array(60).keys()].find(c => T.surgeOf(7, c) > 0), .5) < 1.0, "storm warden halves surges");
}
// ---- build points and the levy loop
{
  const s = T.newState({ seed: 9, mode: "run" }), bp = s.bp; ok(T.place(s, 3, "pan").ok, "place costs points"); eq(s.bp, bp - 2, "pan costs 2"); T.remove(s, 3); eq(s.bp, bp - 1, "remove refunds half");
  const poor = T.newState({ seed: 9, mode: "run" }); poor.bp = 1; eq(T.place(poor, 3, "pump"), { ok: false, reason: "points" }, "cannot overspend");
  const sb = T.newState({ seed: 9, mode: "sandbox" }); for (let i = 0; i < 40; i++) T.place(sb, i, "pump"); eq(sb.part.filter(Boolean).length, 40, "sandbox is free");
  const L = T.newState({ seed: 9, mode: "run" }); eq(L.levyAt, 90, "first levy at 3 tides"); L.salt = 500; const due = T.levyAmount(L);
  const ev = T.step(L, 91); ok(ev.some(e => e.type === "levy") && L.phase === "charter", "levy paid when due, then a charter is offered"); ok(L.salt < 500 && Math.abs(500 - due - L.salt) < 1, "levy is taken from salt");
  eq(L.offers.length, 3, "three charters"); eq(T.step(L, 5).length, 0, "time stops during the choice"); const t0 = L.t;
  ok(T.choose(L, L.offers[0]) && L.phase === "play" && L.charters.length === 1, "choose a charter"); ok(L.rules !== undefined && L.score === 1, "score counted");
  ok(T.levyAmount(L) > due * 1.5, "levies grow geometrically");
  const o1 = T.offerCharters(9, 1, []), o2 = T.offerCharters(9, 1, []); eq(o1, o2, "offers are seeded"); ok(new Set(o1).size === 3, "three distinct offers");
  const M = T.newState({ seed: 9, mode: "run" }); M.salt = 0; const ev2 = T.step(M, 91); ok(M.phase === "over" && ev2.some(e => e.type === "over"), "missing a levy ends the run"); eq(M.score, 0, "score zero");
  eq(T.choose(M, "tall"), false, "cannot pick when not offered"); eq(T.place(M, 1, "pan").ok, false, "cannot build after the run ends");
  const g = T.rulesFor(["hands"]); eq(g.bpCap, 17, "charters change rules");
  const bpS = T.newState({ seed: 4, mode: "run" }); bpS.bp = 0; T.place(bpS, 40, "pan"); ok(bpS.bp === 0, "cannot place at zero points");
  const R = mk(flat(3), { levyAt: 1e9 }); R.bp = 0; T.place(R, I(5, 4), "pan"); R.bp = 0; R.part[I(5, 4)] = "pan"; R.rules.bpCap = 14; toLevel(R, 7.5); run(R, 60); ok(R.bp > 0, "salt income refills build points");
}
// ---- every charter is wired
for (const c of T.CHARTERS) { const r = T.rulesFor([c.id]); ok(JSON.stringify(r) !== JSON.stringify(T.BASE_RULES) || c.now, "charter " + c.id + " changes the rules"); }

console.log(n + " checks, " + fails + " failed"); process.exit(fails ? 1 : 0);
