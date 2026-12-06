const {cut} = require("./logic.js"), assert = require("assert");
assert.deepEqual(cut(100, 200, 103, 200), {x: 100, w: 200, perfect: true, off: null});
assert.deepEqual(cut(100, 200, 150, 200), {x: 150, w: 150, perfect: false, off: {x: 300, w: 50}});
assert.deepEqual(cut(100, 200, 40, 200), {x: 100, w: 140, perfect: false, off: {x: 40, w: 60}});
assert.equal(cut(100, 200, 301, 200), null);
console.log("ok");
