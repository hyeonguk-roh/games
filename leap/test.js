const P = require("./logic.js"), assert = require("assert");
function run(i, script) {
  const L = P.parse(P.LEVELS[i].rows), S = P.newRun(L);
  for (const [n, k] of script) for (let f = 0; f < n && !S.dead && !S.won; f++) P.tick(L, S, {right: k.includes("r"), left: k.includes("l"), jump: k.includes("j")});
  return S;
}
// A plain jump can't reach any exit: the arcs are needed.
for (let i = 0; i < P.LEVELS.length; i++) for (const s of [10, 25, 40, 55]) assert(!run(i, [[s, "r"], [1, "rj"], [200, "r"]]).won, `level ${i + 1} too easy`);
// Scripted solutions (frames, keys).
const SOL = [
  [[28, "r"], [1, "rj"], [50, "r"], [20, "l"], [1, "rj"], [60, "r"]],
  [[40, "r"], [1, "rj"], [44, "r"], [22, "l"], [1, "rj"], [70, "r"], [2, ""], [20, "l"], [1, "rj"], [60, "r"]],
  [[28, "r"], [1, "rj"], [50, "r"], [20, "l"], [1, "rj"], [60, "r"], [2, ""], [30, "l"], [1, "rj"], [50, "r"], [22, "l"], [1, "rj"], [60, "r"]],
  [[46, "r"], [1, "rj"], [44, "r"], [22, "l"], [1, "rj"], [80, "r"]],
];
SOL.forEach((s, i) => { const S = run(i, s); assert(S.won && !S.dead, `level ${i + 1} solvable`); });
assert(run(3, [[40, "r"], [1, "rj"], [44, "r"], [22, "l"], [1, "rj"], [80, "r"]]).dead, "level 4: arc too short lands on the spike");
// Arcs: landing a jump adds one; the oldest goes when over the limit.
const L = P.parse(P.LEVELS[0].rows, 1), S = P.newRun(L);
for (let k = 0; k < 2; k++) { for (let f = 0; f < 60; f++) P.tick(L, S, {jump: f === 0, right: k === 0, left: k === 1}); }
assert.equal(S.arcs.length, 1);
console.log("ok");
