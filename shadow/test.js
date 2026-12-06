const K = require("../kit/kit.js"); globalThis.K = K;
const S = require("./logic.js"), {ANSWERS, WORDS} = require("./words.js"), assert = require("assert");
assert.equal(S.shapeOf("pilot"), "dstst"); assert.equal(S.shapeOf("happy"), "tsddd");
assert(S.fits("light", "night") === false && S.fits("might", "night"));   // m and n are both short
assert.deepEqual(S.marks("might", "night"), [false, true, true, true, true]);
assert(ANSWERS.length > 600 && ANSWERS.every(w => WORDS.has(w)), "every answer is a valid guess");
assert(ANSWERS.every(a => [...WORDS].filter(w => S.fits(w, a)).length >= 1));
assert.equal(S.daily(3, ANSWERS, K.rng), S.daily(3, ANSWERS, K.rng)); assert.notEqual(S.daily(3, ANSWERS, K.rng), S.daily(4, ANSWERS, K.rng));
console.log("ok");
