const W = require("./logic.js"), assert = require("assert");
let F = W.newFuse(0, 0); W.extend(F, 1, 0);
assert.equal(W.burn(F, .25), .75); assert.deepEqual(W.pointAt(F, .5), [.5, 0]);
// A loop that crosses itself: (0,0)->(1,0)->(1,1)->(.5,1)->(.5,-1) crosses the first piece at (.5,0).
F = W.newFuse(0, 0); [[1, 0], [1, 1], [.5, 1]].forEach(p => assert(!W.extend(F, ...p)));
assert(W.extend(F, .5, -1), "crossing detected");
const before = W.total(F) - F.burn;
W.burn(F, .6);                                      // flame passes .5 on the first piece -> jumps to the crossing on the last
assert(W.total(F) - F.burn < before - 2, "shortcut skipped the loop");
// Crossing a part that already burned is harmless.
F = W.newFuse(0, 0); W.extend(F, 1, 0); W.extend(F, 1, 1); W.extend(F, .5, 1); W.burn(F, .9);
assert(!W.extend(F, .5, -1));
assert(W.speed(60) > 3 * W.speed(0) * .9);
assert.equal(W.rank(0).title, "Ember"); assert.deepEqual(W.rank(7), {title: "Flicker", next: 3, nextTitle: "Torch"}); assert.equal(W.rank(50).next, 0); assert.equal(W.rank(999).title, "Wildfire");
console.log("ok");
