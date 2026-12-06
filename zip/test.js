const Z = require("./logic.js"), assert = require("assert");
for (let d = 1; d <= 30; d++) {
  const P = Z.daily(d), s = P.solution;
  assert.equal(new Set(s).size, P.n * P.n);
  for (let i = 1; i < s.length; i++) assert(Z.nbrs(s[i - 1], P.n).includes(s[i]));
  assert.equal(P.nums[s[0]], 1);
  // Replaying the intended solution step by step is accepted.
  const path = [s[0]]; for (const j of s.slice(1)) { assert(Z.canStep(path, j, P), "step ok day " + d); path.push(j); }
  assert(Z.solved(path, P));
}
const P = Z.daily(1); assert(!Z.canStep([P.solution[0]], P.solution[0], P), "no revisits");
console.log("ok");
