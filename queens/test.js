const Q = require("./logic.js"), assert = require("assert");
let t = Date.now();
for (let d = 1; d <= 21; d++) {
  const p = Q.daily(d); assert(p, "day " + d + " generated");
  assert.equal(Q.solve(p.reg, p.n).count, 1, "unique on day " + d);
  assert.equal(new Set(p.reg).size, p.n);
  for (let g = 0; g < p.n; g++) assert(Q.connected(p.reg, p.n, g), "region " + g + " connected on day " + d);
  const qs = p.queens.map((c, r) => r * p.n + c); assert.equal(Q.conflicts(p.reg, p.n, qs).size, 0);
}
console.log("21 days unique in", Date.now() - t, "ms");
console.log("ok");
