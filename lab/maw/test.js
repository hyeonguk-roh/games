"use strict";
// node lab/maw/test.js : no dependencies, exits non-zero on failure.
const M = require("./logic.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.error("FAIL: " + m); } };
function arena(o) { const s = M.create(Object.assign({ seed: 3 }, o)); s.bodies = []; s.noSpawn = true; s.me.x = 480; s.me.y = 300; return s; }
const run = (s, secs, inp) => { for (let i = 0; i < secs * 60; i++) M.step(s, inp || {}, 1 / 60); };
const ev = (s, k) => s.events.filter((e) => e.k === k);
const anyEv = (s, secs, k, inp) => { let c = 0; for (let i = 0; i < secs * 60; i++) { M.step(s, inp || {}, 1 / 60); c += ev(s, k).length; } return c; };

// edibility threshold: 0.8x
{
  const a = arena(); M.spawnAt(a, "rock", 480, 300, 15.9); ok(M.edible(a, a.bodies[0]), "15.9 < 0.8*20 edible");
  const b = arena(); M.spawnAt(b, "rock", 480, 300, 16.1); ok(!M.edible(b, b.bodies[0]), "16.1 not edible");
  const e = arena(); M.spawnAt(e, "rock", 480, 300, 10); run(e, 0.1); ok(e.bodies.length === 0 && e.me.m > 29, "eaten adds mass: " + e.me.m);
  const g = arena({ appetites: ["gorge"] }); M.spawnAt(g, "rock", 480, 300, 18); ok(M.edible(g, g.bodies[0]), "gorge edible 0.95");
}
// bigger bodies hurt and push
{
  const s = arena(); const b = M.spawnAt(s, "rock", 500, 300, 40); run(s, 0.2);
  ok(s.me.m < 20 && s.me.m > 15 && ev(s, "hurt").length + s.stats.hurts > 0, "hurt on contact: " + s.me.m);
  ok(s.me.vx < 0, "pushed away");
}
// pull accelerates bodies toward me
{
  const s = arena(); const b = M.spawnAt(s, "rock", 480 + 90, 300, 3); run(s, 0.3); ok(b.vx < -5, "pull accelerates inward: " + b.vx);
  const far = arena(); const f = M.spawnAt(far, "rock", 480 + 400, 300, 3); run(far, 0.3); ok(Math.abs(f.vx) < 1, "no pull outside radius");
  const big = arena(); big.me.m = 100; ok(M.pullR(big) > M.pullR(arena()), "pull scales with mass");
}
// merge
{
  const s = arena(); const a = M.spawnAt(s, "rock", 100, 100, 8), b = M.spawnAt(s, "rock", 106, 100, 6);
  run(s, 0.1); ok(s.bodies.length === 1 && Math.abs(s.bodies[0].m - 14) < 1e-9, "rocks merge mass add");
  const t = arena(); M.spawnAt(t, "rock", 100, 100, 8); M.spawnAt(t, "ember", 106, 100, 6); run(t, 0.1);
  ok(t.bodies.length === 1 && t.bodies[0].type === "ember", "rock+ember = ember");
  const u = arena(); M.spawnAt(u, "ice", 100, 100, 8); M.spawnAt(u, "ice", 106, 100, 6); run(u, 0.1);
  ok(u.bodies[0].type === "ice" && u.bodies[0].frozen, "ice+ice = frozen");
  // pulled crowd makes body too big to eat
  const c = arena(); for (let i = 0; i < 6; i++) M.spawnAt(c, "rock", 480 + 70 + i * 4, 300 + (i % 2) * 8 - 30, 4);
  run(c, 1.5); const big = c.bodies.filter((b) => b.m > 0.8 * c.me.m);
  ok(c.stats.merges >= 2, "crowd merges: " + c.stats.merges);
}
// heat, shed, flare
{
  const s = arena(); s.heat = 50; const m0 = s.me.m; run(s, 1); ok(s.me.m < m0, "heat sheds mass"); 
  const p0 = M.pullR(arena()); ok(M.pullR(s) > p0, "heat widens pull");
  const f = arena(); M.spawnAt(f, "ember", 480, 300, 30); f.me.m = 100; f.heat = 90; const far = M.spawnAt(f, "rock", 560, 300, 60);
  M.step(f, {}, 0.05);
  ok(f.stats.flares === 1 && f.heat === 0, "full heat flares and resets: " + f.stats.flares);
  ok(far.vx > 50, "flare blasts outward: " + far.vx);
  const h = arena(); h.me.m = 100; const hu = M.spawnAt(h, "rock", 540, 300, 120); hu.hunter = true; h.heat = 99.5; run(h, 0.05);
  ok(hu.m < 80, "flare shrinks hunter: " + hu.m);
  const i = arena(); i.heat = 60; M.spawnAt(i, "ice", 480, 300, 5); run(i, 0.05); ok(i.heat < 45, "ice cools: " + i.heat);
  const j = arena({ appetites: ["thickice"] }); j.heat = 60; M.spawnAt(j, "ice", 480, 300, 5); run(j, 0.05); ok(j.heat > 55 && j.me.m > 27, "thick ice feeds not chills");
}
// ember + ice steam
{
  const s = arena(); s.heat = 50; M.spawnAt(s, "ember", 600, 100, 8); M.spawnAt(s, "ice", 606, 100, 8);
  s.me.x = 560; s.me.y = 120; run(s, 0.1);
  ok(s.bodies.length === 0 && s.stats.steams === 1 && s.heat < 50, "steam removes both and cools: " + s.heat);
}
// frozen shatters when hit fast
{
  const s = arena(); const ic = M.spawnAt(s, "frozen", 100, 100, 12); const r = M.spawnAt(s, "rock", 150, 100, 6); r.vx = -300; ic.vx = 0;
  run(s, 0.3); ok(s.stats.shatters === 1 && s.bodies.length >= 3 && s.bodies.every((b) => b.type === "rock"), "frozen shatters to shards: " + s.bodies.length);
  const slow = arena(); const i2 = M.spawnAt(slow, "frozen", 100, 100, 12); const r2 = M.spawnAt(slow, "rock", 120, 100, 6); r2.vx = -40; run(slow, 0.3);
  ok(slow.stats.shatters === 0, "slow touch does not shatter");
}
// volatile: bursts when eaten; chain
{
  const s = arena(); M.spawnAt(s, "volt", 480, 300, 8); const v2 = M.spawnAt(s, "volt", 520, 300, 8), r = M.spawnAt(s, "rock", 540, 340, 6);
  const fz = M.spawnAt(s, "frozen", 470, 360, 6);
  run(s, 0.6);
  ok(s.stats.bursts >= 2, "eat-burst chains to neighbour volt: " + s.stats.bursts);
  ok(s.stats.maxChain >= 2, "chain depth " + s.stats.maxChain);
  const f = arena(); M.spawnAt(f, "volt", 480, 300, 8); M.spawnAt(f, "frozen", 500, 330, 4); run(f, 0.5); ok(f.stats.shatters === 1, "burst shatters ice");
  const q = arena(); const v = M.spawnAt(q, "volt", 100, 100, 8), rk = M.spawnAt(q, "rock", 140, 100, 8); rk.vx = -300; run(q, 0.3); ok(q.stats.bursts === 1, "fast hit bursts volt");
  const fe = arena({ appetites: ["feast"] }); M.spawnAt(fe, "volt", 480, 300, 8); run(fe, 0.1); ok(fe.me.m > 20 + 8 + 3, "feast burst feeds: " + fe.me.m);
}
// exhale: cooldown, hold = tap
{
  const s = arena(); const b = M.spawnAt(s, "rock", 560, 300, 40); b.vx = 0;
  const c = anyEv(s, 1.0, "exhale", { exhale: true }); ok(c === 1 && b.vx > 30, "hold fires once: " + c);
  const mash = arena(); let k = 0; for (let i = 0; i < 360; i++) { M.step(mash, { exhale: i % 2 === 0 }, 1 / 60); k += ev(mash, "exhale").length; }
  ok(k === 5 || k === 4, "mashing 6s capped by cooldown (1.2s): " + k);
  const hold = arena(); let k2 = 0; for (let i = 0; i < 360; i++) { M.step(hold, { exhale: true }, 1 / 60); k2 += ev(hold, "exhale").length; }
  ok(k2 === 1, "holding does not repeat: " + k2);
  const gap = arena(); let times = []; for (let i = 0; i < 600; i++) { M.step(gap, { exhale: i % 6 < 3 }, 1 / 60); if (ev(gap, "exhale").length) times.push(gap.t); }
  ok(times.every((t, i) => i === 0 || t - times[i - 1] >= 1.19), "min gap >= 1.2s: " + times.map((t) => t.toFixed(2)));
  ok(M.exCd(arena({ appetites: ["lungs"] })) < 1, "lungs shorten cooldown");
}
// spawn bias + hunter
{
  const s = arena(); s.eaten.rock = 50; const w = M.typeWeights(s); ok(w.ember > M.typeWeights(arena()).ember && w.rock < M.typeWeights(arena()).rock, "spawn weights shift to least eaten");
  const cnt = { rock: 0, ember: 0, ice: 0, volt: 0 }, f = arena(); f.eaten.volt = 0; f.eaten.rock = 80; f.eaten.ember = 80; f.eaten.ice = 80; f.noSpawn = false;
  for (let i = 0; i < 200; i++) { f.bodies = []; f.spawnAcc = 1; M.step(f, {}, 0.02); f.bodies.forEach((b) => cnt[b.type]++); }
  ok(cnt.volt > cnt.rock, "volt spawns dominate after eating others: " + JSON.stringify(cnt));
  const h = arena(); h.me.m = 80; h.noSpawn = false; h.hunterCd = 0; run(h, 1); const hu = h.bodies.find((b) => b.hunter);
  ok(hu && hu.m > 0.8 * h.me.m, "hunter appears, too big to eat: " + (hu && hu.m));
  const l = arena(); l.me.m = 30; l.noSpawn = false; l.hunterCd = 0; run(l, 1); ok(!l.bodies.some((b) => b.hunter), "no hunter at low mass");
  const p = arena(); p.me.m = 200; const hh = M.spawnAt(p, "rock", 640, 300, 100); hh.hunter = true; ok(M.edible(p, hh), "hunter edible when smaller"); run(p, 1.5); ok(p.stats.hunterEats === 1, "hunter eaten (prize)");
}
// run end
{
  const t = arena(); run(t, 91); ok(t.over && t.reason === "time" && t.score === 20, "run ends at timer, score=peak: " + t.score);
  const d = arena(); d.me.m = 2.5; d.heat = 80; run(d, 3); ok(d.over && d.reason === "starved", "run ends at 0 mass");
  const sb = arena({ mode: "sandbox" }); sb.me.m = 7; sb.heat = 90; run(sb, 100); ok(!sb.over && sb.me.m >= 6, "sandbox never ends");
  ok(M.offer(5, ["wide"]).length === 3 && !M.offer(5, ["wide"]).some((a) => a.id === "wide"), "appetite offer 3 unowned");
}
// determinism + real-field sanity
{
  const sim = (seed) => { const s = M.create({ seed }); for (let i = 0; i < 1800; i++) M.step(s, { tx: 300 + 200 * Math.sin(i / 90), ty: 300 + 150 * Math.cos(i / 70), exhale: i % 200 < 5 }, 1 / 60); return JSON.stringify([s.me, s.bodies.length, s.stats, s.heat]); };
  ok(sim(9) === sim(9), "deterministic"); ok(sim(9) !== sim(10), "seed matters");
  const s = M.create({ seed: 4 }); for (let i = 0; i < 3000; i++) M.step(s, { ax: Math.sin(i / 50), ay: Math.cos(i / 31) }, 1 / 60);
  ok(s.bodies.every((b) => isFinite(b.x + b.y + b.m + b.vx + b.vy)) && isFinite(s.me.m), "finite state");
  const a = M.create({ seed: 4 }), b = M.create({ seed: 4 }); for (let i = 0; i < 300; i++) { M.step(a, { ax: 1 }, 1 / 60); for (let j = 0; j < 3; j++) M.step(b, { ax: 1 }, 1 / 180); }
  ok(Math.abs(a.me.x - b.me.x) < 1e-6, "fixed timestep independent of frame dt");
}
// bot tuning: random vs greedy
{
  const B = require("./bot.js"); const med = (k) => { const a = []; for (let i = 1; i <= 25; i++) a.push(B.play(i, k).s.peak); a.sort((x, y) => x - y); return a[a.length >> 1]; };
  const r = med("random"), g = med("greedy");
  ok(g > r * 2.5, `greedy (${g.toFixed(0)}) clearly beats random (${r.toFixed(0)})`); ok(g < 3000, "greedy not absurd: " + g); ok(r < 400, "random not trivial: " + r);
}
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
