const C = require("./logic.js"), assert = require("assert");
const k = (v, c) => ({v, c});
// [r3 b2 r4] -> r3·r4 same colour = 12, b2 middle stays -> [r12, b2] -> different colours: 14
assert.equal(C.score([k(3, "r"), k(2, "b"), k(4, "r")]), 14);
assert.equal(C.score([k(2, "g"), k(3, "g"), k(4, "g"), k(5, "g")]), 120, "all same colour: product");
assert.equal(C.score([k(2, "r"), k(3, "b")]), 5);
assert.equal(C.score([k(2, "r"), k(3, "b")], {plus: true}), 8);
assert.equal(C.score([k(5, "r"), k(5, "b")], {pairs: true}), 15);
assert.equal(C.score([k(2, "g"), k(3, "b")], {wild: true}), 6);
assert.equal(C.score([k(3, "r"), k(2, "b"), k(4, "r")], {middle: true}), 16);
assert.equal(C.score([k(1, "r"), k(1, "r")], {ones: true}), 16);
// Order matters: the best order of a hand beats a random order by a lot (the thinking part).
const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
let bestSum = 0, randSum = 0;
for (let t = 0; t < 200; t++) {
  const d = C.deck().sort(() => Math.random() - .5), hand = d.slice(0, 6);
  bestSum += Math.max(...perms(hand).map(p => C.score(p)));
  randSum += C.score(hand);
}
assert(bestSum > 3 * randSum, `best ${bestSum} vs random ${randSum}`);
console.log("ok", "best/random order:", (bestSum / randSum).toFixed(1));
