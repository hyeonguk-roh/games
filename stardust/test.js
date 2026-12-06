const D = require("./logic.js"), assert = require("assert");
let S = D.newState();
assert.equal(D.click(S), 1); assert.equal(S.dust, 1);
S.dust = 1000; const c3 = D.cost(S, 0, 3); assert(Math.abs(c3 - (10 + 11.5 + 13.225)) < 1e-9); assert(D.buy(S, 0, 3)); assert.equal(S.owned[0], 3);
S.dust = D.cost(S, 0, 7) + .5; assert.equal(D.maxAfford(S, 0), 7);
S.owned[0] = 10; assert.equal(D.effects(S).gen[0], 2, "milestone at 10 doubles");
assert.equal(D.fmt(1234), "1.23K"); assert.equal(D.fmt(5.5e9), "5.50B"); assert.equal(D.fmt(7), "7");
assert.equal(D.novasFor(1e9), 2); assert.equal(D.novasFor(1e8), 0);
S = D.newState(); S.total = 4e9; S.ach = ["x"]; assert.equal(D.supernova(S), 4); assert.equal(S.novas, 4); assert.equal(S.dust, 0); assert.deepEqual(S.ach, ["x"]);
// Pacing: a player who clicks 4 times a second and buys the best payback never waits long, and reaches a Supernova in under an hour (bot saves for best value, so its gaps are an upper bound).
S = D.newState(); let t = 0, lastBuy = 0, maxGap = 0, buys = 0, firstNova = null;
const nextStar = () => 60 / D.effects(S).starRate;
let star = 45;
while (t < 3600) {
  for (let k = 0; k < 4; k++) D.click(S);
  D.tick(S, 1); t++;
  if (t >= star) { D.catchStar(S, () => .5); star = t + nextStar(); }
  for (;;) {
    const E = D.effects(S), r0 = D.rate(S, E) + D.clickValue(S, E) * 4;
    const opts = [...D.GENS.map((g, i) => ({i, c: D.cost(S, i)})), ...D.available(S).map(u => ({u: u.id, c: u.cost}))].filter(o => o.c <= S.dust * 3);
    let best = null, bv = 0;
    for (const o of opts) { const T = JSON.parse(JSON.stringify(S)); T.dust = 1e300; o.u ? D.buyUp(T, o.u) : D.buy(T, o.i); const E2 = D.effects(T), gainRate = D.rate(T, E2) + D.clickValue(T, E2) * 4 - r0, v = gainRate / o.c; if (v > bv) { bv = v; best = o; } }
    if (!best || best.c > S.dust) break;
    best.u ? D.buyUp(S, best.u) : D.buy(S, best.i); maxGap = Math.max(maxGap, t - lastBuy); lastBuy = t; buys++;
  }
  if (!firstNova && D.novasFor(S.total) >= 1) firstNova = t;
}
console.log(`ok  buys in first hour: ${buys}, longest wait between buys: ${maxGap}s, first Supernova at ${firstNova}s, rate ${D.fmt(D.rate(S))}/s`);
assert(maxGap <= 120, "never a long wait"); assert(firstNova && firstNova < 3600, "Supernova within the hour");
