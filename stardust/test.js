const D = require("./logic.js"), assert = require("assert");
let seed = +(process.env.SEED || 1); Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // repeatable runs
let S = D.newState();
assert.equal(D.click(S), 1); assert.equal(S.dust, 1);
S.dust = 1000; const c3 = D.cost(S, 0, 3); assert(Math.abs(c3 - (10 + 11.5 + 13.225)) < 1e-9); assert(D.buy(S, 0, 3)); assert.equal(S.owned[0], 3);
S.dust = D.cost(S, 0, 7) + .5; assert.equal(D.maxAfford(S, 0), 7);
S.owned[0] = 10; assert.equal(D.effects(S).gen[0], 2, "milestone at 10 doubles");
assert.equal(D.fmt(1234), "1.23K"); assert.equal(D.fmt(5.5e9), "5.50B"); assert.equal(D.fmt(7), "7");
assert(!D.buy(Object.assign(D.newState(), {dust: 1e20}), 8), "pulsar locked until its constellation");
// supernova keeps the sky, constellations cost novas, trials go supernova first and set a rule
S = D.newState(); S.total = 1e12; S.ach = ["x"]; const got = D.supernova(S); assert(got > 0 && S.novas === got && S.dust === 0); assert.deepEqual(S.ach, ["x"]);
assert(D.buyNode(S, "o1") && !D.buyNode(S, "o1") && !D.buyNode(S, "o3"), "nodes need the one above");
D.supernova(Object.assign(S, {total: 1e12})); assert.deepEqual(S.owned.slice(0, 4), [10, 10, 10, 0], "head start");
S.tree.push("trials"); S.total = 1e12; assert(D.startTrial(S, "dark")); assert.equal(S.trial, "dark"); assert.equal(D.click(S), 0, "dark sky: taps do nothing");
S.total = 1e11; assert.equal(D.trialCheck(S), "won"); assert(S.done.includes("dark") && D.growth(S) === 1.14);
S = D.newState(); let n = 0; for (let k = 0; k < 1000; k++) { D.tick(S, .001); if (D.click(S) !== null) n++; } assert(n <= 17, "an autoclicker gets at most ~16 taps a second");
// Play the whole game like an engaged player (4 taps a second, greedy buys, supernova when it doubles your novas).
function play(TAPS) {
  let S = D.newState(), t = 0, last = 0, gap = 0, star = 45, runStart = 0, best = 0, events = [0];
  const ev = () => events.push(t);
  function bestBuy() { const E = D.effects(S), r0 = D.rate(S, E) + D.clickValue(S, E) * TAPS; let b = null, bv = 0;
    for (const o of [...D.GENS.map((g, i) => ({i, c: D.cost(S, i)})).filter(o => D.unlocked(S, o.i)), ...D.available(S).map(u => ({u: u.id, c: D.upCost(S, u)}))].filter(o => o.c <= S.dust * 4)) {
      const T = Object.assign({}, S, {owned: [...S.owned], ups: [...S.ups], dust: 1e300}); o.u ? D.buyUp(T, o.u) : D.buy(T, o.i); const E2 = D.effects(T), v = (D.rate(T, E2) + D.clickValue(T, E2) * TAPS - r0) / o.c; if (v > bv) { bv = v; b = o; } } return b; }
  const seen = new Set();
  while (t < 8 * 3600 && !S.ended) {
    for (let k = 0; k < TAPS; k++) { D.tick(S, 1 / TAPS); D.click(S); } t++;
    if (t >= star) { const E = D.effects(S); for (let k = E.shower && Math.random() < .25 ? 3 : 1; k--;) D.catchStar(S, Math.random, E.golden && Math.random() < 1 / 8); star = t + 70 / E.starRate; }
    for (let k = 0; k < 50; k++) { const b = bestBuy(); if (!b || b.c > S.dust) break; b.u ? D.buyUp(S, b.u) : D.buy(S, b.i); gap = Math.max(gap, t - last); last = t; }
    S.owned.forEach((n, i) => { if (n && !seen.has(i)) { seen.add(i); ev(); } });
    if (D.trialCheck(S)) ev();
    if (S.total >= D.END) { S.ended = true; break; }
    const pend = D.novasFor(S.total), runT = t - runStart, giveUp = S.trial && runT > 1200;
    if ((!S.trial && (pend >= Math.max(2, S.novasEver) || (pend >= S.novasEver * .25 && runT > 1500))) || giveUp) {
      if (giveUp) { S.trial = null; best = 0; }
      best = Math.max(best, S.trial ? 0 : S.total); D.supernova(S); runStart = t; last = t; ev();
      for (;;) { const n = D.TREE.filter(n => !S.tree.includes(n.id) && (!n.req || S.tree.includes(n.req)) && n.cost <= S.novas * .5).sort((a, b) => a.cost - b.cost)[0]; if (!n) break; D.buyNode(S, n.id); ev(); }
      const nx = D.TRIALS.find(x => !S.done.includes(x.id)); if (S.tree.includes("trials") && nx && best >= nx.goal * (nx.id === "cold" ? 300 : 3)) D.startTrial(S, nx.id);
    }
  }
  const quiet = Math.max(...events.map((e, i) => (events[i + 1] ?? t) - e));
  return {t, gap, quiet, ended: S.ended, trials: S.done.length, tree: S.tree.length};
}
for (const taps of [4, 1]) { const r = play(taps);
  console.log(`ok  ${taps} taps/s: ending at ${(r.t / 3600).toFixed(1)}h, longest wait to buy ${r.gap}s, longest stretch with nothing new ${(r.quiet / 60).toFixed(0)}m, trials ${r.trials}/6, constellations ${r.tree}/${D.TREE.length}`);
  assert(r.ended && r.t > 2 * 3600 && r.t < 5 * 3600, "the ending takes 2–5 hours"); assert(r.gap <= 240, "never a long wait to buy"); assert(r.quiet <= 30 * 60, "something new at least every 30 minutes"); assert.equal(r.trials, 6); }
