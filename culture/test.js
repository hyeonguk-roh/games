const D = require("./logic.js"), assert = require("assert");
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // repeatable
const near = (a, b) => Math.abs(a - b) < 1e-9;
assert(near(D.ladd(2, 2), 2 + Math.log10(2))); assert(near(D.lsub(3, 2), Math.log10(900))); assert.equal(D.fmtL(45), "1.00e45"); assert.equal(D.fmtL(D.NEG), "0");
assert.deepEqual(D.dish(7, 11, 1), D.dish(7, 11, 1), "dishes are the same every load"); assert.equal(D.dish(5, 11).conds.length, 2, "boss dishes have two conditions");
assert.equal(D.setBonus(1), 0); assert(D.setBonus(4) > D.setBonus(2) * 3, "set bonuses step up steeply");
let S = D.newState(3); D.enter(S); assert(D.buy(S, 0) && !D.buy(S, 2), "tier 3 needs tier 2 first");
assert.equal(new Set(D.draft(S).map(x => x.s + x.kind)).size, 3, "three different mutations");
let n = 0; for (let k = 0; k < 1000; k++) { D.tick(S, .001); if (D.tap(S) !== null) n++; } assert(n <= 17, "autoclickers get ~16 taps a second");
// light cycle: dark phase is cheaper and slower
S = D.newState(1); S.dish = 4; for (let v = 0; v < 400 && !D.cur(S).conds.includes("light"); v++) S.seed++; D.enter(S); S.b[0] = 5; S.L[0] = 1;
const Q = D.effects(S); S.dishT = 1; const pl = D.price(S, Q, 0), ml = D.mult(S, Q, 0); S.dishT = 16; assert(D.price(S, Q, 0) === pl - 3 && D.mult(S, Q, 0) === ml - 4, "dark: prices ÷1000, growth ÷10,000 vs light");
// Play 40 minutes two ways. Committing to a strain and picking dishes that suit it must clearly beat random picks, and no dish is a wall.
function play(build, sd) { seed = sd; const S = D.newState(sd); D.enter(S); let t = 0, bloomAt = 60, slow = 0;
  while (t < 2400) { for (let k = 0; k < 4; k++) { D.tick(S, .25); D.tap(S); } t++; D.popRival(S); if (t >= bloomAt) { D.bloom(S); bloomAt = t + 60; } D.buyAll(S);
    slow = Math.max(slow, S.dishT);
    if (D.full(S)) { const c = D.counts(S.muts), sc = x => build ? x.r * 2 + (c[x.s] + (x.s2 ? c[x.s2] : 0)) * 1.5 : Math.random(); D.choose(S, D.draft(S).sort((a, b) => sc(b) - sc(a))[0]);
      const c2 = D.counts(S.muts), fit = d => build ? d.conds.reduce((s, id) => s + (D.STRAINS.some(st => st.cond === id && c2[st.id] > 0) ? 2 : 0) - (D.CONDS.find(x => x.id === id).hard ? 1 : 0), 0) + (d.reward ? 1 : 0) : Math.random();
      D.go(S, D.routes(S).map(v => D.dish(S.dish + 1, S.seed, v)).sort((a, b) => fit(b) - fit(a))[0].v); } }
  return {dish: S.dish, slow}; }
const B = [1, 2, 3].map(s => play(true, s)), R = [1, 2, 3].map(s => play(false, s)), avg = a => a.reduce((s, r) => s + r.dish, 0) / a.length;
console.log(`ok  40 minutes: committed builds reach dish ${B.map(r => r.dish).join("/")}, random picks ${R.map(r => r.dish).join("/")}; longest dish ${Math.round(Math.max(...B.map(r => r.slow), ...R.map(r => r.slow)))}s`);
assert(avg(B) > avg(R) * 1.1, "good builds go clearly further"); assert(Math.max(...B.map(r => r.slow), ...R.map(r => r.slow)) < 240, "no dish is a wall");
