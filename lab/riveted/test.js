// node test.js — machine rules hold together.
const R = require("./logic.js");
let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };
const b = R.blank();
ok(R.valid(b, 0), "a bare core is a valid machine");
ok(!R.canPlace(b, 0, 0, "armor", 99), "parts must touch the machine");
ok(R.canPlace(b, 4, 3, "gun", 99) && !R.canPlace(b, 4, 3, "laser", 4), "placement respects the budget");
const m = Object.assign(R.blank(), { "4,3": { p: "armor", d: 0 }, "4,2": { p: "gun", d: 0 }, "5,4": { p: "reactor", d: 0 }, "6,4": { p: "laser", d: 1 } });
ok(R.valid(m, 99), "a joined machine is valid");
const cut = R.remove(m, "4,3");
ok(!cut["4,2"] && cut["5,4"], "removing a part drops what hung off it, and only that");
ok(R.powered(m, "6,4") && !R.powered(Object.assign({}, m, { "6,4": undefined, "7,4": { p: "laser", d: 1 } }), "7,4"), "lasers need a reactor or the core next to them");
const noR = Object.assign({}, m); delete noR["5,4"]; noR["5,4"] = { p: "armor", d: 0 };
ok(R.stats(m).dps > R.stats(noR).dps, "a reactor raises firepower");
ok(R.stats(Object.assign(R.blank(), { "4,5": { p: "engine", d: 0 } })).speed > R.stats(Object.assign(R.blank(), { "4,5": { p: "armor", d: 0 }, "4,6": { p: "armor", d: 0 } })).speed, "engines make you faster, armor slower");
for (let i = 0; i < 300; i++) {
  const bud = 5 + (i % 60) * 2, e = R.enemy(bud, R.rng(i));
  ok(R.valid(e, bud), "enemy " + i + " is a valid machine within budget " + bud);
  if (bud >= 10) ok(Object.values(e).some(c => R.WEAPON[c.p] && c.p !== "core"), "enemy " + i + " has a weapon");
  ok(R.stats(e).speed >= 100, "enemy " + i + " can move (" + R.stats(e).speed + ")");
}
for (let w = 0; w < 6; w++) { const al = R.unlocked(w); for (let i = 0; i < 40; i++) { const e = R.enemy(R.enemiesFor(w).budget, R.rng(i * 7 + w), al); ok(Object.values(e).every(c => c.p === "core" || al.includes(c.p)), "enemies use only unlocked parts"); } }
ok(R.unlocked(0).length >= 3 && R.unlocked(9).length === Object.keys(R.PARTS).length - 1, "parts unlock as you win, all by round 10");
for (let w = 0; w < 30; w++) ok(R.budgetFor(w + 1) >= R.budgetFor(w), "budget never shrinks");
for (let r = 0; r < 30; r++) { const t = q => R.enemiesFor(q).count * R.enemiesFor(q).budget; ok(R.enemiesFor(r).count >= 1 && t(r + 1) >= t(r) - R.enemiesFor(r + 1).count, "rounds get harder (up to rounding)"); ok(t(r) < R.budgetFor(r), "enemies together cost less than you"); }
console.log(`${checks} checks, ${fails} failed`);
process.exit(fails ? 1 : 0);
