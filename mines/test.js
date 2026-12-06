const M = require("./logic.js"), assert = require("assert");
for (let t = 0; t < 50; t++) {
  const safe = Math.floor(Math.random() * 81), B = M.lay(9, 9, 10, safe);
  assert.equal(B.mine.filter(Boolean).length, 10);
  assert(!B.mine[safe] && M.around(safe, 9, 9).every(j => !B.mine[j]), "first click area safe");
  const shown = Array(81).fill(false); M.open(B, shown, safe); assert(shown.filter(Boolean).length > 1, "first click opens an area");
}
assert.equal(M.around(0, 9, 9).length, 3); assert.equal(M.around(40, 9, 9).length, 8);
console.log("ok");
