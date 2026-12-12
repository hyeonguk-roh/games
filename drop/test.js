globalThis.K = require("../kit/kit.js");
const D = require("./logic.js"), assert = require("assert");
const sw = [[1, 0, 0], [0, 0, 1]];                 // 3 columns, 2 rows
assert.deepEqual(D.drop(sw, 3, 0), [0, 1, 0]);     // row0 col0 right -> 1, row1 col1 left -> 0
assert.deepEqual(sw, [[0, 0, 0], [0, 1, 1]], "switches it passed flipped");
assert.deepEqual(D.drop(sw, 3, 0), [0, 0, 0], "pushed left at the edge: stays");
const t0 = Date.now(), rates = [];
for (let n = 1; n <= 25; n++) {
  const L = D.level(n), s = D.copy(L.sw);
  L.sol.forEach((c, i) => { const p = D.drop(s, L.cols, c); assert.equal(p[p.length - 1], L.seq[i], `level ${n} solvable`); });
  assert.deepEqual(D.level(n).seq, L.seq, "same level for everyone");
  rates.push(D.shortSighted(L, Math.random, 200));
}
assert(Date.now() - t0 < 8000, "levels build fast");
const avg = a => a.reduce((x, y) => x + y) / a.length;
assert(avg(rates.slice(15)) < avg(rates.slice(0, 5)), "later levels need more planning");
assert(D.shareText(4,0).includes("★★★ (0 misses)")); assert(D.shareText(4,1).includes("★★☆ (1 miss)")); assert(D.shareText(4,5).includes("★☆☆")); assert.equal(D.totalStars({1:3,2:1}),4);
console.log("ok", rates.map(x => x.toFixed(2)).join(" "));
