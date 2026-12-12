globalThis.K = require("../kit/kit.js");
const T = require("./logic.js"), assert = require("assert");
// Mirroring and walls: 3x1 strip, blue at 0, orange at 2. Pressing right: blue -> 1, orange tries left -> 1.
const L = {w: 3, h: 1, wall: [false, false, false], s: [0, 2], g: [1, 1]};
assert.deepEqual(T.move(L, [0, 2], "right"), [1, 1]);
assert.deepEqual(T.move(L, [0, 2], "left"), [0, 2], "both blocked by edges");
assert.deepEqual(T.move({...L, wall: [false, true, false]}, [0, 2], "right"), [0, 2], "wall blocks");
const t0 = Date.now();
for (let n = 1; n <= 25; n++) {
  const A = T.level(n); assert(A.par >= 4 && T.solve(A) === A.par);
  assert.deepEqual(T.level(n).s, A.s, "same level for everyone");
}
assert(Date.now() - t0 < 5000, "levels build fast");
assert.equal(T.stars(10, 10), 3); assert.equal(T.stars(14, 10), 2); assert.equal(T.stars(15, 10), 1);
assert(T.shareText(2,5,5).includes("★★★ (5 moves, best 5)")); assert(T.shareText(2,12,5).includes("★☆☆")); assert.equal(T.totalStars({1:3,4:2}),5);
console.log("ok");
