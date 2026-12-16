// node test.js — checks the infinite class tree and the uncapped stats.
const L = require("./logic.js");
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };

// Determinism.
ok(JSON.stringify(L.node("0120")) === JSON.stringify(L.children(L.node("012"))[0]), "node() and children() agree and are deterministic");

// Every node offers a real choice: two abilities and one class change.
const r = L.rng(3);
for (let i = 0; i < 400; i++) {
  const n = L.node(L.randomPath(Math.floor(r() * 30), r)), k = L.children(n);
  ok(k[0].change.kind === "mod" && k[1].change.kind === "mod" && k[2].change.kind === "arch", "two abilities + one class at " + n.path);
  ok(k[2].arch !== n.arch, "class option is a different class at " + n.path);
  ok(k[0].change.key !== k[1].change.key, "two different abilities at " + n.path);
  ok(L.allowed(n.arch, k[0].change.key) && L.allowed(n.arch, k[1].change.key), "abilities fit the class at " + n.path);
}

// Deep paths work (no recursion limit) and stay sane.
const t0 = Date.now(), deep = L.node(L.randomPath(3000, L.rng(7)));
ok(deep.depth === 3000 && Date.now() - t0 < 4000, "depth 3000 reachable quickly");
ok(deep.layout.length >= 1 && deep.layout.length <= L.MAX_BARRELS, "barrel count within frame-rate cap");
ok(Object.values(deep.mods).some(v => v > 10), "abilities keep levelling with no cap");
ok(/^[A-Z][a-z]+( [A-Z][a-z]+)?$/.test(deep.name), "deep node has a readable name: " + deep.name);
ok(Number.isFinite(deep.power) && deep.power > 1e100, "power keeps rising");

// All classes are reachable.
const seen = new Set(); for (let i = 0; i < 300; i++) seen.add(L.node(L.randomPath(1 + Math.floor(r() * 12), r)).arch);
ok(seen.size === L.ARCHS.length, "all " + L.ARCHS.length + " classes reachable, saw " + seen.size);

// Barrel layouts are mirror-symmetric and never overlap side by side.
const sym = n => n.layout.every(e => n.layout.some(f => Math.abs(L.norm(f.a + e.a)) < 1e-6 && Math.abs(f.off + e.off) < 1e-6));
for (let i = 0; i < 300; i++) { const n = L.node(L.randomPath(1 + Math.floor(r() * 40), r)); ok(sym(n), "symmetric " + n.path); }

// Stats have no cap: more points always means more.
for (const [k] of L.STATS) for (const p of [0, 1, 10, 100, 1000, 100000]) { const a = L.mult(k, p), b = L.mult(k, p + 1); ok(k === "reload" ? b < a : b > a, `${k} improves at ${p}`); }
let prev = 0;
for (const p of [0, 5, 50, 500, 5000, 50000]) {
  const s = L.shot(L.node(""), { reload: p });
  ok(s.interval >= L.MIN_INTERVAL - 1e-12, "fire interval never below the cap at reload " + p);
  ok(s.dmg / s.interval > prev, "damage per second keeps rising at reload " + p); prev = s.dmg / s.interval;
}
for (let l = 1; l < 500; l++) if (!(L.xpToNext(l + 1) > L.xpToNext(l))) ok(false, "xp curve rises at " + l);
ok([5, 10, 500].every(L.evolvesAt) && ![1, 4, 6].some(L.evolvesAt), "evolve every 5 levels");

// An evolve that adds an ability or barrels is never a damage downgrade.
for (let i = 0; i < 300; i++) {
  const n = L.node(L.randomPath(Math.floor(r() * 20), r));
  for (const c of L.children(n).slice(0, 2)) ok(L.dps(c, {}) >= L.dps(n, {}) - 1e-9, "ability evolve is not a downgrade at " + c.path);
}
ok(L.xpToNext(1) + L.xpToNext(2) + L.xpToNext(3) + L.xpToNext(4) < 120, "first evolve comes quickly");

console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
