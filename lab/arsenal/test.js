// node test.js — the tank tree is complete, readable and fair.
const L = require("./logic.js");
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };

const all = [...L.NODES.values()], ids = Object.values(L.BY_ID), T = L.TIER_LEVELS.length;
ok(new Set(all.map(n => n.id)).size === L.DEFS.length, "every tank is reachable from the Cadet");
ok(ids.length >= 40, "at least 40 tanks: " + ids.length);
ok(new Set(ids.map(n => n.name)).size === ids.length, "tank names are unique");
ok(all.every(n => n.depth <= T), T + " upgrade tiers");
ok(L.children(L.node("")).length >= 4, "several starting choices");
ok(ids.some(n => Array.isArray(n.parent)), "branches meet again (some tanks have two parents)");
// a tank sits at one tier, whichever parent it comes from
const depthOf = {}; for (const n of all) { ok(depthOf[n.id] === undefined || depthOf[n.id] === n.depth, n.name + " has one tier"); depthOf[n.id] = n.depth; }
for (const n of all) {
  const k = L.children(n).length;
  ok(n.depth === T ? k === 0 : k >= 1 && k <= 6, n.name + " offers a real choice (" + k + ")");
  ok(L.children(n).every(c => c.path.startsWith(n.path) && c.depth === n.depth + 1), n.name + " children have paths under it");
  const sym = n.barrels.every(e => n.barrels.some(f => Math.abs(L.norm(f.a + e.a)) < 1e-6 && Math.abs(f.off + e.off) < 1e-6));
  ok(sym, n.name + " is symmetric");
  ok(L.ARCH[n.arch] && L.ARCH[n.arch].kind && L.ARCH[n.arch].kind !== "dash", n.name + " has a weapon (no rammers)");
  ok(n.props.every(p => L.PROP[p]) && n.sys.every(s => L.SYS[s]), n.name + " uses known parts");
}
ok(ids.filter(n => n.id !== "cadet" && depthOf[n.id] < T).every(n => L.KIDS[n.id].length >= 1), "every tank below the last tier has an upgrade");
// Every upgrade changes something you can see, and siblings look different.
const look = n => [L.ARCH[n.arch].kind, n.bodyKey, n.barrels.map(b => [b.a.toFixed(2), b.off, b.w, b.len].join()).join(";"), n.sys.slice().sort().join(), n.props.slice().sort().join()].join("|");
const looks = new Map(); for (const n of ids) { const k = look(n); ok(!looks.has(k), n.name + " looks like " + (looks.get(k) || "")); looks.set(k, n.name); }
for (const n of all) for (const c of L.children(n)) ok(look(c) !== look(n), c.name + " looks different from " + n.name);
// Past tier 1, every upgrade is a new verb: a new weapon kind or a new trick (shot properties alone don't count, except a few).
const kindOf = n => L.ARCH[n.arch].kind; let propOnly = new Set();
for (const n of all) if (n.depth >= 1) for (const c of L.children(n)) {
  const newKind = kindOf(c) !== kindOf(n), newTrick = c.sys.some(k => !n.sys.includes(k)), newProp = c.props.some(k => !n.props.includes(k));
  ok(newKind || newTrick || newProp, c.name + " adds a verb over " + n.name);
  if (!newKind && !newTrick) propOnly.add(c.id);
}
ok(propOnly.size <= 3, "at most 3 upgrades add only a shot property: " + [...propOnly]);
ok(Object.keys(L.SYS).every(k => ids.some(n => n.sys.includes(k))), "every trick is used");
// Upgrades grow: fewer barrels only for a bigger gun, a new add-on or a new weapon.
for (const n of all) for (const c of L.children(n)) {
  const widest = t => Math.max(0, ...t.barrels.map(b => b.w));
  if (L.ARCH[c.arch].kind === L.ARCH[n.arch].kind && c.barrels.length < n.barrels.length && widest(c) <= widest(n) && c.sys.length <= n.sys.length) ok(false, c.name + " has fewer barrels than " + n.name + " without a bigger gun or a new add-on");
}
// Stat caps follow the weapon role.
for (const n of all) ok(L.STATS.every(([k]) => L.cap(n, k) >= 1 && L.cap(n, k) <= L.STAT_MAX), n.name + " caps in range");
ok(new Set(Object.values(L.CAPS).map(c => L.STATS.map(s => c[s[0]]).join())).size === Object.keys(L.CAPS).length, "every role has different caps");
ok(L.tierAt(7) === 0 && L.tierAt(8) === 1 && L.tierAt(18) === 2 && L.tierAt(30) === 3 && L.tierAt(45) === 3, "tiers at 8, 18, 30");
for (let i = 0; i < 300; i++) { const r = L.rng(i), d = Math.floor(r() * (T + 1)), p = L.randomPath(d, r); ok(L.node(p).depth === d, "random path is valid"); }
const c = L.node("");
ok(L.tank(c, {}, L.MAX_LEVEL).maxHp === L.tank(c, {}, 400).maxHp, "power stops at the level cap");
ok(L.mult("power", L.STAT_MAX) === L.mult("power", 99), "stats cap at " + L.STAT_MAX);
for (let l = 1; l < 60; l++) if (!(L.xpToNext(l + 1) > L.xpToNext(l))) ok(false, "xp curve rises at " + l);
let toCap = 0; for (let l = 1; l < L.MAX_LEVEL; l++) toCap += L.xpToNext(l);
ok(toCap > 5000 && toCap < 25000, "reaching the cap takes a while but not forever: " + toCap + " xp");
for (const n of all) ok(L.dps(n, {}, 30) > 0, n.name + " deals damage");

console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
