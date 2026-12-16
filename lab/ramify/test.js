// node test.js — the tree is infinite and every evolve is a new machine; power and stats are capped.
const L = require("./logic.js");
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };

ok(JSON.stringify(L.node("0120")) === JSON.stringify(L.children(L.node("012"))[0]), "node() and children() agree and are deterministic");

const r = L.rng(3);
for (let i = 0; i < 600; i++) {
  const n = L.node(L.randomPath(Math.floor(r() * 60), r)), k = L.children(n);
  ok(["arch", "layout"].includes(k[0].change.kind) && k[1].change.kind === "sys" && k[2].change.kind === "prop", "one weapon/layout, one system, one property at " + n.path);
  for (const c of k) {
    ok(L.key(c) !== L.key(n), "every evolve changes the tank at " + c.path);
    ok(new Set(c.props).size === c.props.length && new Set(c.sys).size === c.sys.length, "nothing stacks at " + c.path);
    ok(c.sys.length <= L.MAX_SYS && c.props.length <= L.MAX_PROPS, "slots capped at " + c.path);
    ok(c.props.every(p => L.propOk(c.arch, p)), "properties fit the weapon at " + c.path);
    ok(/^[A-Z][A-Za-z]*( [A-Z][A-Za-z-]*)*$/.test(c.name), "readable name: " + c.name);
  }
  ok(new Set(k.map(L.key)).size === 3, "three different choices at " + n.path);
}

const t0 = Date.now(), deep = L.node(L.randomPath(3000, L.rng(7)));
ok(deep.depth === 3000 && Date.now() - t0 < 4000, "depth 3000 reachable quickly");

const seen = new Set(), lays = new Set(), sys = new Set();
for (let i = 0; i < 500; i++) { const n = L.node(L.randomPath(1 + Math.floor(r() * 15), r)); seen.add(n.arch); lays.add(n.layout); n.sys.forEach(s => sys.add(s)); }
ok(seen.size === L.ARCHS.length && lays.size === L.LAYOUTS.length && sys.size === L.SYSS.length, `all weapons/layouts/systems reachable (${seen.size}/${lays.size}/${sys.size})`);

// Walking down one branch keeps meeting new machines, not the same few again.
for (let i = 0; i < 100; i++) { const lin = L.lineage(L.randomPath(12, r)); ok(new Set(lin.map(L.key)).size >= lin.length - 1, "at most one repeat along a branch " + lin[12].path); }

// Many distinct tanks: a random walk keeps meeting tanks it has not seen.
const keys = new Set(); for (let i = 0; i < 2000; i++) keys.add(L.key(L.node(L.randomPath(1 + Math.floor(r() * 30), r))));
ok(keys.size > 1500, "lots of distinct tanks: " + keys.size + " of 2000");

const sym = n => n.barrels.every(e => n.barrels.some(f => Math.abs(L.norm(f.a + e.a)) < 1e-6 && Math.abs(f.off + e.off) < 1e-6));
for (const l of L.LAYOUTS) ok(sym({ barrels: L.LAYOUT[l].b.map(([a, off]) => ({ a, off })) }), "layout symmetric: " + l);

// Power stops growing: time played can't buy an endless edge.
const g = L.node("");
ok(L.tank(g, {}, 30).maxHp === L.tank(g, {}, 5000).maxHp && L.shot(g, {}, 30).dmg === L.shot(g, {}, 5000).dmg, "power capped at level " + L.POWER_LEVEL_CAP);
ok(L.mult("power", L.STAT_MAX) === L.mult("power", 999), "stats capped at " + L.STAT_MAX);
ok(L.power(30) / L.power(1) < 2.5, "max level is at most 2.5x a new tank");
for (let l = 1; l < 500; l++) if (!(L.xpToNext(l + 1) > L.xpToNext(l))) ok(false, "xp curve rises at " + l);
ok(L.xpToNext(1) + L.xpToNext(2) + L.xpToNext(3) + L.xpToNext(4) < 120, "first evolve comes quickly");

console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
