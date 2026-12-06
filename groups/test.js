const P = require("./puzzles.js"), assert = require("assert");
P.forEach((p, i) => {
  assert.equal(p.length, 4, "puzzle " + i);
  const words = p.flatMap(g => g.slice(1)); assert.equal(words.length, 16); assert.equal(new Set(words).size, 16, "duplicate word in puzzle " + i);
  p.forEach(g => assert.equal(g.length, 5));
});
console.log(P.length, "puzzles ok");
