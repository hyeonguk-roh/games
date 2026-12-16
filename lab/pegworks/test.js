// node lab/pegworks/test.js
const G = require('./logic.js');
let n = 0, f = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { f++; console.log('FAIL ' + name + ' - ' + e.message); } };
const ok = (c, m = 'not ok') => { if (!c) throw new Error(m); };
const eq = (a, b, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(m + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const run = (s, secs, hand = true) => { const ev = []; for (let i = 0; i < secs * 120; i++) { if (hand) G.drop(s, 200); ev.push(...G.step(s)); } return ev; };

t('hand drops are rate-capped (hold == tap)', () => {
  const s = G.newGame(1); let made = 0; for (let i = 0; i < 120; i++) { if (G.drop(s, 200)) made++; G.step(s); }
  ok(made <= 5, 'made ' + made);
});
t('a dropped ball lands and pays', () => {
  const s = G.newGame(2); G.drop(s, 200); const ev = run(s, 4, false); const b = ev.find(e => e.t === 'bank');
  ok(b && b.payout > 0 && s.coins === b.payout && s.run === b.payout);
});
t('costs are geometric and bulk cost is the sum', () => {
  const s = G.newGame(3);
  eq(G.cost(s, 'slot'), 80); ok(Math.abs(G.cost(s, 'slot', 3) - (80 + 120 + 180)) <= 1);
  s.coins = 1e6; const n = G.maxAfford(s, 'slot'); ok(G.cost(s, 'slot', n) <= s.coins && G.cost(s, 'slot', n + 1) > s.coins, 'max buy');
  ok(G.buy(s, 'slot', n).level === n);
  ok(G.buy(G.newGame(1), 'slot') === null, 'cannot buy without coins');
});
t('capped upgrades stop at their max; prerequisites hold', () => {
  const s = G.newGame(4); s.coins = 1e30;
  ok(G.buy(s, 'speed') === null, 'speed needs a dropper');
  G.buy(s, 'rows', 100); eq(G.rows(s), 12); eq(G.cost(s, 'rows'), Infinity); ok(G.maxed(s, 'rows'));
  ok(G.buy(s, 'encore') === null, 'encore needs its star unlock');
});
t('every 25 levels doubles the effect (milestone event)', () => {
  const s = G.newGame(5); s.coins = 1e30; const r = G.buy(s, 'slot', 25); eq(r.milestone, 2); eq(G.slotMult(s), (1 + 0.25 * 25) * 2);
});
t('rows and specials change the board; specials never move', () => {
  const s = G.newGame(6); s.coins = 1e30; const p0 = s.pegs.filter(p => !p.div).length;
  G.buy(s, 'rows'); ok(s.pegs.filter(p => !p.div).length > p0);
  G.buy(s, 'gold'); const g1 = s.pegs.filter(p => p.g).map(p => p.key); eq(g1.length, 2);
  G.buy(s, 'gold'); const g2 = s.pegs.filter(p => p.g).map(p => p.key); ok(g1.every(k => g2.includes(k)), 'old gold pegs stay');
  G.buy(s, 'bump'); eq(s.pegs.filter(p => p.b).length, 2); G.buy(s, 'rows', 3); G.buy(s, 'hole'); eq(s.pegs.filter(p => p.h).length, 1);
});
t('droppers drop on their own, at their interval', () => {
  const s = G.newGame(7); s.coins = 1e9; G.buy(s, 'drop', 3); s.nextFrenzy = 1e9;
  const before = s.nextId; run(s, 8.1, false); const made = s.nextId - before;
  ok(made >= 3 * 2 - 1 && made <= 3 * 3, 'auto balls ' + made); ok(s.coins > 1e9 - G.cost(G.newGame(7), 'drop', 3) || s.coins > 0);
});
t('hand balls pay more than dropper balls on the same path', () => {
  const s = G.newGame(8), b = {hits: 4, gold: 0, bump: 0};
  ok(G.handMult(s) === 3 && G.autoMult(s) === 1);
});
t('splitter splits hand balls only; new balls start fresh', () => {
  const s = G.newGame(9); s.coins = 1e30; G.buy(s, 'rows', 6); G.buy(s, 'split'); s.nextFrenzy = 1e9;
  G.drop(s, 200); const ev = run(s, 6, false); const sp = ev.filter(e => e.t === 'split'); ok(sp.length >= 1, 'split happened');
  ok(ev.filter(e => e.t === 'bank' && e.kind === 'free').length >= 1, 'free balls bank');
});
t('frenzy ball arrives on its own and multiplies income for a while', () => {
  const s = G.newGame(10); s.nextFrenzy = 0.01; const ev = run(s, 6, false);
  ok(ev.some(e => e.t === 'frenzyBall')); ok(ev.some(e => e.t === 'frenzy')); ok(s.frenzy > 0 && s.frenzy <= G.FRENZY_TIME);
  ok(s.nextFrenzy > 100, 'next one is minutes away');
});
t('away earnings use the dropper rate, capped, never negative', () => {
  const s = G.newGame(11); s.rate = 100; const a = G.away(s, 1e9); eq(a.secs, 7200); eq(a.coins, 100 * 7200 * 0.5);
  eq(G.away(G.newGame(1), 3600).coins, 0); eq(G.away(s, -5).coins, 0);
  s.sk.nap = 2; eq(G.napCap(s), 3 * 7200);
});
t('the dropper rate is measured from real income', () => {
  const s = G.newGame(12); s.coins = 1e9; G.buy(s, 'drop', 6); s.nextFrenzy = 1e9; run(s, 30, false); ok(s.rate > 0, 'rate ' + s.rate);
});
t('rebuild: needs the threshold, pays stars, resets the run, keeps stars and +10% each', () => {
  const s = G.newGame(13); s.coins = 1e30; s.run = 1e7; eq(G.rebuildGame(s), 0, 'too early');
  s.run = 8 * G.REBUILD_AT; G.buy(s, "slot", 30); const got = G.rebuildGame(s); eq(got, 20); eq(s.coins, 0); eq(s.lv, {}); eq(s.stars, 20); eq(G.globalMult(s), 3);
  eq(G.starsFor(G.REBUILD_AT), 10); ok(G.starsFor(8 * G.REBUILD_AT) === 20, '8x earnings doubles stars');
});
t('star shop: costs, unlocks and head start', () => {
  const s = G.newGame(14); s.stars = 100;
  ok(G.buyStar(s, 'u_encore')); ok(G.unlockedUp(s, 'encore')); ok(!G.buyStar(s, 'u_encore'), 'one-time');
  ok(G.buyStar(s, 'head')); eq(G.rows(s), 4); eq(s.pegs.filter(p => !p.div).length, 9 + 8 + 9 + 8);
  ok(G.buyStar(s, 'hand')); eq(G.handMult(s), 4);
  s.stars = 0; ok(!G.buyStar(s, 'luck'));
});
t('autobuy buys slot value and bounce on its own', () => {
  const s = G.newGame(15); s.sk.auto = 1; s.coins = 1e6; const ev = run(s, 1, false); ok(ev.some(e => e.t === 'auto')); ok(G.lv(s, 'slot') > 0 && G.lv(s, 'bounce') > 0);
});
t('save and load round-trip', () => {
  const s = G.newGame(16); s.coins = 1e9; G.buy(s, 'rows', 2); G.buy(s, 'drop', 4); s.stars = 7; s.sk.hand = 1;
  const t2 = G.load(JSON.parse(JSON.stringify(G.save(s)))); eq(t2.lv, s.lv); eq(t2.coins, s.coins); eq(t2.droppers.length, 4); eq(t2.pegs.length, s.pegs.length); eq(G.handMult(t2), 4);
  eq(G.load(null).coins, 0); eq(G.load('junk').coins, 0);
});
t('upgrade text shows exact values that change with each level', () => {
  const s = G.newGame(17);
  for (const id of G.UP_IDS) { const a = G.upText(s, id, 1), b = G.upText(s, id, 2); ok(a !== b, id); }
  eq(G.upText(s, 'rows', 1), '4 rows'); eq(G.upText(s, 'gold', 3), '6 gold pegs');
});
t('pacing: a steady player buys often early and reaches Rebuild in 10-30 minutes', () => {
  const s = G.newGame(7); let buys1 = 0, at = null;
  for (let i = 0; i < 30 * 60 * 120 && at === null; i++) {
    if (s.cool === 0) G.drop(s, 200 + Math.sin(i / 170) * 30); G.step(s);
    if (i % 30 === 0) { let best = null; for (const id of G.UP_IDS) { if (!G.visible(s, id) || G.maxed(s, id)) continue; const c = G.cost(s, id); if (c <= s.coins && (!best || c < best.c)) best = {id, c}; } if (best) { G.buy(s, best.id); if (i < 60 * 120) buys1++; } }
    if (s.run >= G.REBUILD_AT) at = i / 120 / 60;
  }
  ok(buys1 >= 6 && buys1 <= 60, 'buys in minute one: ' + buys1); ok(at !== null && at >= 10 && at <= 30, 'rebuild at ' + at + ' min');
});
t('drop bar: hand drops spend charge, it refills, frenzy makes drops free', () => {
  const s = G.newGame(20); eq(s.charge, 30); let made = 0;
  for (let i = 0; i < 120 * 30; i++) { if (G.drop(s, 200)) made++; G.step(s); }
  ok(made < 120, 'bar limits hand drops: ' + made); ok(made > 30 + 2 * 30 * 0.8, 'refills while you drop: ' + made);
  const f = G.newGame(21); f.charge = 0; ok(!G.drop(f, 200), 'empty bar'); f.frenzy = 5; ok(G.drop(f, 200), 'free in frenzy'); G.step(f); eq(f.charge, G.barCap(f));
  const a = G.newGame(22); a.charge = 0; G.away(a, 600); eq(a.charge, 30, 'refills while away');
  a.coins = 1e30; G.buy(a, 'cap', 3); eq(G.barCap(a), 60); G.buy(a, 'rech', 4); ok(Math.abs(G.barRate(a) - 2 * 1.2 ** 4) < 1e-9);
});
t('living pegs: hits heat pegs, your balls 5x faster, hotter pegs count for more', () => {
  eq(G.pegLevel(0), 0); eq(G.pegLevel(G.pegXpFor(3)), 3); eq(G.pegLevel(G.pegXpFor(3) - 1), 2); eq(G.pegLevel(1e12), G.PEG_MAX);
  const s = G.newGame(23); s.nextFrenzy = 1e9; G.drop(s, 200); const ev = run(s, 4, false);
  const keys = Object.keys(s.pegXp); ok(keys.length > 0); ok(Object.values(s.pegXp).every(v => v % 5 === 0), 'hand hits give 5 xp');
  const s2 = G.newGame(23); s2.nextFrenzy = 1e9; for (const p of s2.pegs) if (!p.div) { s2.pegXp[p.key] = G.pegXpFor(6); } const L = G.load(G.save(s2));
  ok(L.pegs.filter(p => !p.div).every(p => p.lv === 6), 'levels load from xp');
  G.drop(L, 200); const ev2 = run(L, 4, false); const b1 = ev.find(e => e.t === 'bank'), b2 = ev2.find(e => e.t === 'bank');
  ok(b2.mult / (1 + b2.hits * G.perPeg(L)) > 1.5, 'hot pegs raise the multiplier');
  const s3 = G.newGame(24); for (const p of s3.pegs) if (!p.div) s3.pegXp[p.key] = G.pegXpFor(1) - 1; G.load; s3.pegs.forEach(p => { if (!p.div) p.lv = 0; }); G.drop(s3, 200); ok(run(s3, 4, false).some(e => e.t === 'pegUp'), 'level-up event');
  s3.run = 1e9; G.rebuildGame(s3); eq(s3.pegXp, {}, 'rebuild cools the board');
});
t('missions: three at a time, progress, pay coins, refill after a wait, golden balls', () => {
  const s = G.newGame(25); eq(s.missions.length, 3); eq(new Set(s.missions.map(m => m.id)).size, 3);
  s.missions[0] = {id: 'hand', need: 3, have: 0, text: 'Drop 3 balls by hand', secs: 20, stars: 0}; s.inc = 50;
  const c0 = s.coins; for (let i = 0; i < 4 * 30; i++) { G.drop(s, 200); G.step(s); }
  eq(s.mDone, 1); eq(s.missions[0].id, 'wait'); ok(s.coins >= c0 + 1000 - 1, 'paid');
  for (let i = 0; i < 120 * (G.MISSION_WAIT + 1); i++) G.step(s); ok(s.missions[0].id !== 'wait', 'refilled');
  const t2 = G.newGame(26); t2.mDone = 7; t2.missions[1] = {id: 'slot10', need: 1, have: 0, text: '', secs: 20, gb: 5}; G.track(t2, 'slot10', 1); eq(t2.gb, 5); eq(t2.stars, 0, 'missions no longer pay stars');
  const t3 = G.newGame(27); t3.missions[0] = {id: 'hits', need: 5, have: 0, text: '', secs: 20, stars: 0}; G.track(t3, 'hits', 3, true); G.track(t3, 'hits', 4, true); eq(t3.missions[0].have, 4, 'peak, not sum');
  ok(!G.newGame(28).missions.some(m => m.id === 'gold'), 'gold missions need gold pegs');
  const L = G.load(JSON.parse(JSON.stringify(G.save(s)))); eq(L.missions.length, 3);
});
t('golden balls: frenzy, missions and lucky hand balls pay them', () => {
  const s = G.newGame(30); s.nextFrenzy = 0.01; run(s, 6, false); eq(s.gb, 3, 'frenzy ball');
  let lucky = 0, gb = 0; const r = G.newGame(31); r.nextFrenzy = 1e9;
  for (let i = 0; i < 120 * 200; i++) { const b = G.drop(r, 200); if (b && b.lucky) lucky++; for (const e of G.step(r)) if (e.t === 'gb' && e.why === 'lucky') gb++; r.charge = 30; }
  ok(lucky > 2 && lucky < 30, 'about 1% of hand balls are lucky: ' + lucky); ok(gb >= lucky - 2, 'lucky balls pay when they land');
});
t('boosts: cost golden balls, multiply income, extend, and never inflate away pay', () => {
  const s = G.newGame(32); ok(!G.buyBoost(s, 'double'), 'needs golden balls'); s.gb = 100;
  ok(G.buyBoost(s, 'double')); eq(G.boostMult(s), 2); ok(G.buyBoost(s, 'double')); eq(s.boosts.double, 1200, 'extends'); ok(G.buyBoost(s, 'over')); eq(G.boostMult(s), 20); eq(s.gb, 100 - 80);
  for (let i = 0; i < 120 * 61; i++) G.step(s); eq(G.boostMult(s), 2, 'overdrive ran out');
  const a = G.newGame(33), b = G.newGame(33); a.coins = b.coins = 1e9; G.buy(a, 'drop', 8); G.buy(b, 'drop', 8); a.nextFrenzy = b.nextFrenzy = 1e9; b.gb = 100; G.buyBoost(b, 'over');
  const a0 = a.coins, b0 = b.coins; run(a, 30, false); run(b, 30, false); ok(Math.abs(a.rate - b.rate) / a.rate < 0.05, 'rate ignores boosts ' + a.rate + ' ' + b.rate); ok(b.coins - b0 > (a.coins - a0) * 3, 'overdrive pays');
  const f = G.newGame(34); f.gb = 100; f.charge = 0; G.buyBoost(f, 'refill'); let made = 0; for (let i = 0; i < 120 * 10; i++) { if (G.drop(f, 200)) made++; G.step(f); } ok(made >= 39, 'free drops ' + made);
  const st = G.newGame(35); st.gb = 12; G.buyBoost(st, 'storm'); const id0 = st.nextId; run(st, 5, false); ok(st.nextId - id0 >= 40, 'storm');
  const h = G.newGame(36); h.gb = 20; G.buyBoost(h, 'heat'); ok(h.pegs.filter(p => !p.div).every(p => p.lv === 2), 'heat wave');
});
t('epic upgrades: permanent, survive rebuild, warm start heats the new board', () => {
  const s = G.newGame(37); s.gb = 1e4;
  eq(G.epicCost(s, 'ghand'), 10); ok(G.buyEpic(s, 'ghand')); eq(G.epicCost(s, 'ghand'), 17);
  G.buyEpic(s, 'gbar'); eq(G.barCap(s), 50); G.buyEpic(s, 'long'); eq(G.frenzyTime(s), 25); G.buyEpic(s, 'luck'); eq(G.luckChance(s), 0.015);
  G.buyEpic(s, 'warm'); G.buyEpic(s, 'warm'); s.run = 1e10; const gb = s.gb; G.rebuildGame(s);
  eq(s.gb, gb, 'golden balls stay'); eq(s.ek.ghand, 1); ok(s.pegs.filter(p => !p.div).every(p => p.lv === 2), 'warm start');
  for (let i = 0; i < 20; i++) G.buyEpic(s, 'gbar'); eq(G.ek(s, 'gbar'), 5); eq(G.epicCost(s, 'gbar'), undefined);
  const L = G.load(JSON.parse(JSON.stringify(G.save(s)))); eq(L.ek, s.ek); eq(L.gb, s.gb);
});
console.log(n + ' passed, ' + f + ' failed');
if (f) process.exit(1);
