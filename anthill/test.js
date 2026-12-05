// A greedy bot plays; checks the pacing stays in a sane range.
const g = require("./game.js"), assert = require("assert");
let s = g.fresh(), t = 0, first = {};
const mark = k => first[k] ??= t;
while (t < 6 * 3600 && !g.swarm(s)) {
  if (s.worker < 1 && s.food < 10) s.food += 1, s.total += 1;   // clicking at the start
  for (const u of g.UPGRADES) if (s.total >= u.unlock) g.buyUp(s, u.id);
  for (const u of ["queen", "nurse", "worker"]) if (s.total >= g.UNITS[u].unlock) while (g.buy(s, u)) mark(u);
  g.step(s, 1); t++;
}
const m = x => (x / 60).toFixed(1) + "m";
console.log("first nurse", m(first.nurse), "first queen", m(first.queen), "swarm", m(t));
assert(first.queen < 30 * 60 && t > 20 * 60 && t < 4 * 3600, "pacing");
console.log("ok");
