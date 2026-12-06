const S = require("./logic.js"), assert = require("assert");
assert.deepEqual(S.move([[0, 1, 1], []], 0, 1), [[0], [1, 1]], "moves the whole top run");
assert.equal(S.move([[0, 1], [0]], 0, 1), null, "colour must match");
assert(S.done([[1, 1, 1, 1], [], [2, 2, 2, 2]]));
let t = Date.now();
for (let L = 1; L <= 30; L++) { const ts = S.level(L); assert.equal(ts.flat().length, ts.length * 4 - 8); assert(!S.done(ts)); }
console.log("30 levels in", Date.now() - t, "ms");
console.log("ok");
