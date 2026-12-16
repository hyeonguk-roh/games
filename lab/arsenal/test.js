// node test.js — the fixed tank tree is complete, distinct and fair.
const L = require("./logic.js");
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };

const all = [...L.NODES.values()];
ok(all.length === L.DEFS.length, "every tank is reachable from the Cadet (" + all.length + "/" + L.DEFS.length + ")");
ok(new Set(all.map(n => n.name)).size === all.length, "tank names are unique");
ok(all.every(n => n.depth <= 3), "three upgrade tiers");
ok(L.children(L.node("")).length === 6, "six starting lines");
ok(all.length >= 79, "at least 79 tanks: " + all.length);
ok(all.every(n => L.ARCH[n.arch].kind !== "dash"), "no rammers, no dashing");
// Lines share nothing: no weapon, shot property or add-on appears in two lines.
const owner = {};
for (const n of all) if (n.depth) { const line = L.lineOf(n); for (const part of ["w:" + n.base, ...n.props.map(p => "p:" + p), ...n.sys.map(x => "s:" + x)]) { ok(!owner[part] || owner[part] === line, part + " is used by both " + owner[part] + " and " + line); owner[part] = line; } }
// Stat caps: every line has its own shape, within the absolute max.
const capSig = new Set();
for (const top of L.children(L.node(""))) { const c = L.CAPS[top.id], v = L.STATS.map(s => c[s[0]]); ok(v.every(x => x >= 1 && x <= L.STAT_MAX), top.name + " caps in range"); const sum = v.reduce((a, b) => a + b); ok(sum >= 45 && sum <= 64, top.name + " cap total " + sum); capSig.add(v.join()); }
ok(capSig.size === 6, "every line has different caps");
ok(L.cap(L.node("000"), "reload") === 10 && L.cap(L.node("2"), "move") === 4, "caps follow the line");
for (const n of all) {
  const k = L.children(n).length;
  ok(n.depth === 3 ? k === 0 : n.depth === 0 ? k === 6 : k === 3, n.name + " offers a real choice (" + k + ")");
  const sym = n.barrels.every(e => n.barrels.some(f => Math.abs(L.norm(f.a + e.a)) < 1e-6 && Math.abs(f.off + e.off) < 1e-6));
  ok(sym, n.name + " is symmetric");
  ok(L.ARCH[n.arch] && L.ARCH[n.arch].kind, n.name + " has a weapon");
  ok(n.props.every(p => L.PROP[p]) && n.sys.every(s => L.SYS[s]), n.name + " uses known parts");
}
// Every tank differs from its siblings and its parent in something you can see or feel.
const sig = n => [L.ARCH[n.arch].kind, n.bodyKey, n.barrels.map(b => [b.a.toFixed(2), b.off, b.w, b.len].join()).join(";"), n.sys.join(), n.props.join(), JSON.stringify(L.ARCH[n.arch])].join("|");
for (const n of all) {
  const kids = L.children(n);
  ok(new Set(kids.map(sig)).size === kids.length, n.name + "'s upgrades are all different");
  for (const c of kids) ok(sig(c) !== sig(n), c.name + " changes something from " + n.name);
}
// Each line keeps one body shape, so you can tell lines apart at a glance.
for (const top of L.children(L.node(""))) for (const n of all) if (n.path.startsWith(top.path)) ok(n.bodyKey === top.bodyKey, n.name + " keeps the " + top.name + " body");
ok(new Set(L.children(L.node("")).map(n => n.bodyKey)).size === 6, "six lines, six body shapes");

// What you see: weapon kind, body, barrels, add-ons and property marks. No two tanks may look the same.
const look = n => [L.ARCH[n.arch].kind, n.bodyKey, n.barrels.map(b => [b.a.toFixed(2), b.off, b.w, b.len].join()).join(";"), n.sys.slice().sort().join(), n.props.slice().sort().join()].join("|");
const looks = new Map(); for (const n of all) { const k = look(n); ok(!looks.has(k), n.name + " looks like " + (looks.get(k) || "")); looks.set(k, n.name); }
// Siblings must differ in shape, not just in marks.
const shape = n => [L.ARCH[n.arch].kind, n.barrels.map(b => [b.a.toFixed(2), b.off, b.w, b.len].join()).join(";"), n.sys.slice().sort().join()].join("|");
for (const n of all) { const k = L.children(n); ok(new Set(k.map(shape)).size === k.length, n.name + "'s upgrades have different shapes"); }
ok(L.tierAt(4) === 0 && L.tierAt(5) === 1 && L.tierAt(19) === 2 && L.tierAt(40) === 3, "tiers at 5, 12, 20");
for (let i = 0; i < 200; i++) { const r = L.rng(i), d = Math.floor(r() * 4), p = L.randomPath(d, r); ok(L.node(p).depth === d, "random path is valid"); }
const c = L.node("");
ok(L.tank(c, {}, 40).maxHp === L.tank(c, {}, 400).maxHp, "power stops at the level cap");
ok(L.mult("power", L.STAT_MAX) === L.mult("power", 99), "stats cap at " + L.STAT_MAX);
for (let l = 1; l < 60; l++) if (!(L.xpToNext(l + 1) > L.xpToNext(l))) ok(false, "xp curve rises at " + l);
let toCap = 0; for (let l = 1; l < L.MAX_LEVEL; l++) toCap += L.xpToNext(l);
ok(toCap > 5000 && toCap < 20000, "reaching the cap takes a while but not forever: " + toCap + " xp");

console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
