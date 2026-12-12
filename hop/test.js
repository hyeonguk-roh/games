const K = require("../kit/kit.js"); globalThis.K = K;
const H = require("./logic.js"), assert = require("assert");
for (let level = 1; level <= 30; level++) {
  const B = H.board(level), N = B.n * B.n, seen = new Uint8Array(N);
  assert.equal(B.route.length, N); assert.equal(new Set(B.route).size, N); assert.equal(B.route[0], B.start);
  seen[B.start] = 1;                                // the hidden route is a legal full tour
  for (let i = 1; i < N; i++) { assert(H.jumps(B, seen, B.route[i - 1]).includes(B.route[i]), `level ${level} step ${i}`); seen[B.route[i]] = 1; }
  assert.deepEqual(H.board(level).v, B.v, "same board for everyone");
}
assert.equal(H.stars(25, 25), 3); assert.equal(H.stars(23, 25), 2); assert.equal(H.stars(18, 25), 1); assert.equal(H.stars(17, 25), 0);
assert(H.shareText(3,16,16).startsWith("Hop level 3 ★★★ (16/16 squares)")); assert(H.shareText(2,12,16).includes("★☆☆")); assert.equal(H.totalStars({1:3,2:1}),4); assert.equal(H.totalStars(null),0);
console.log("ok");
