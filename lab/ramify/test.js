// node test.js — checks the infinite tree and the uncapped stats.
const L = require("./logic.js");
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };

// Determinism: same path, same tank.
const a = JSON.stringify(L.node("0120")), b = JSON.stringify(L.children(L.node("012"))[0]);
ok(a === b, "node() and children() agree and are deterministic");

// Siblings differ.
for (const p of ["", "1", "22", "0101"]) {
  const k = L.children(L.node(p)).map(c => JSON.stringify({ e: c.emitters, s: c.sides, sp: c.spikes, m: c.move, h: c.hp }));
  ok(new Set(k).size === 3, "three distinct children at " + JSON.stringify(p));
}

// Deep paths work (no recursion limit) and stay sane.
const r = L.rng(7), t0 = Date.now();
const deep = L.node(L.randomPath(3000, r));
ok(deep.depth === 3000, "depth 3000 reachable");
ok(Date.now() - t0 < 3000, "depth 3000 generated quickly");
ok(deep.emitters.length >= 1 && deep.emitters.length <= L.MAX_EMITTERS, "emitter count within frame-rate cap");
ok(/^[A-Z][a-z]+$/.test(deep.name), "deep node has a name");
ok(deep.emitters.every(e => Object.values(e).every(v => typeof v === "string" || Number.isFinite(v))), "deep emitters finite");

// Power keeps rising with depth.
for (let d = 1; d < 200; d++) ok(L.node("0".repeat(d)).power > L.node("0".repeat(d - 1)).power, "power rises at depth " + d) || 0;

// Lineage.
const lin = L.lineage("201");
ok(lin.length === 4 && lin[0].name === "Seed" && lin[3].path === "201", "lineage walks root to node");

// Stats have no cap: more points always means more.
const n = L.node("");
for (const [k] of L.STATS) {
  for (const p of [0, 1, 10, 100, 1000, 100000]) {
    const m0 = L.mult(k, p), m1 = L.mult(k, p + 1);
    ok(k === "reload" ? m1 < m0 : m1 > m0, `${k} improves at ${p} points`);
  }
}
let prevDps = 0;
for (const p of [0, 5, 50, 500, 5000, 50000]) {
  const s = L.shot(n.emitters[0], n, { reload: p });
  ok(s.interval >= L.MIN_INTERVAL - 1e-12, "fire interval never below the cap at reload " + p);
  const dps = s.dmg / s.interval;
  ok(dps > prevDps, "damage per second keeps rising at reload " + p);
  prevDps = dps;
}
ok(L.shot(n.emitters[0], n, { pierce: 9 }).hits === 5, "pierce adds hits");

// Levels never end.
for (let l = 1; l < 500; l++) ok(L.xpToNext(l + 1) > L.xpToNext(l), "xp curve rises at " + l) || 0;
ok([5, 10, 15, 500].every(L.evolvesAt) && ![1, 4, 6].some(L.evolvesAt), "evolve every 5 levels");

console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
