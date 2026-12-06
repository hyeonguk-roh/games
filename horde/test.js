const H = require("./logic.js"), assert = require("assert");
const p = H.player();
for (let i = 0; i < 5; i++) H.take(p, H.UPGRADES.find(u => u.id === "multi"));
assert.equal(p.shots, 6); assert(!H.choices(p).some(u => u.id === "multi"), "maxed upgrade not offered");
assert.equal(H.choices(p).length, 3); assert.equal(new Set(H.choices(p).map(u => u.id)).size, 3);
assert(H.xpNeed(2) > H.xpNeed(1)); assert(H.spawnRate(300) > H.spawnRate(0) * 5);
console.log("ok");
