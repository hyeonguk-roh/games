const T = require("./logic.js"), assert = require("assert");
assert(T.WORDS.length > 200);
assert.deepEqual(T.score(["hello", "world"], ["hello", "world"], 60), {wpm: 2, acc: 100});
assert.equal(T.score(["abcde"], ["abxde"], 60).acc, 67);
assert.equal(T.score(["the"], [], 30).wpm, 0);
console.log("ok");
