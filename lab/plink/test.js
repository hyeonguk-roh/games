const P = require('./logic.js');
let n = 0, fail = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { fail++; console.error('FAIL', name, '-', e.message); } };
const ok = (v, m) => { if (!v) throw new Error(m || 'not true'); };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };

// Plays a whole game with an aim function; pick chooses perk ids. Returns the state and all events.
function play(seed, aim, pick, maxSteps = 4e6) {
  const s = P.newGame(seed), evs = []; let k = 0;
  while ((s.phase === 'play' || s.phase === 'perk') && k++ < maxSteps) {
    if (s.phase === 'perk') { P.choosePerk(s, pick ? pick(s) : s.offer[0]); continue; }
    if (s.ballsLeft > 0 && s.cool === 0) P.drop(s, aim(s));
    for (const e of P.step(s)) evs.push(e);
  }
  return {s, evs};
}
const sweep = s => 20 + (s.dropped * 97) % 360;

t('determinism: same seed, same aim gives identical run', () => {
  const a = play(5, sweep), b = play(5, sweep);
  eq(a.evs, b.evs); eq(a.s.score, b.s.score);
  ok(play(6, sweep).s.score !== a.s.score || JSON.stringify(play(6, sweep).evs) !== JSON.stringify(a.evs), 'different seed differs');
});
t('determinism: single ball trajectory is bit-identical', () => {
  const run = () => { const s = P.newGame(9); P.drop(s, 180); const tr = []; for (let i = 0; i < 400 && s.balls.length; i++) { P.step(s); if (s.balls[0]) tr.push(s.balls[0].x, s.balls[0].y); } return tr; };
  eq(run(), run());
});
t('balls stay in bounds and always bank', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = P.newGame(seed); let steps = 0;
    for (const x of [8, 200, 392, 100, 300]) { while (s.cool > 0) P.step(s); P.drop(s, x); }
    while (s.balls.length && steps++ < 120 * 40) {
      P.step(s);
      for (const b of s.balls) ok(b.x >= P.BALL_R - 1e-9 && b.x <= P.W - P.BALL_R + 1e-9 && b.y >= 0 && b.y <= P.H && isFinite(b.x + b.y), 'out of bounds ' + b.x + ',' + b.y);
    }
    eq(s.balls.length, 0, 'all banked, seed ' + seed);
  }
});
t('peg collision pushes ball out and loses energy', () => {
  const s = P.newGame(1); const p = s.pegs[0];
  s.balls.push({id: 99, x: p.x, y: p.y - 9, vx: 0, vy: 300, hits: 0, age: 0, stall: 0, lastPeg: -1, lastT: -1});
  const ev = P.step(s); const b = s.balls[0];
  ok(Math.hypot(b.x - p.x, b.y - p.y) >= P.BALL_R + p.r - 1e-6, 'no overlap');
  ok(b.vy < 0, 'bounced up'); ok(ev.some(e => e.t === 'peg'), 'peg event');
});
t('pitch ladder climbs pentatonic, caps at two octaves', () => {
  eq([0, 1, 2, 3, 4, 5].map(P.pitchSemis), [0, 2, 4, 7, 9, 12]);
  eq(P.pitchSemis(10), 24); eq(P.pitchSemis(99), 24);
  for (let i = 1; i <= 10; i++) ok(P.pitchFreq(i) > P.pitchFreq(i - 1));
  eq(P.stepOf(1), 0); eq(P.stepOf(50), P.MAX_STEP);
});
t('multiplier: hits add, bounce perk adds more', () => {
  const s = P.newGame(1); eq(P.multOf(s, 0), 1); eq(P.multOf(s, 5), 6);
  s.perks.bounce = 1; eq(P.multOf(s, 5), 11); s.perks.bounce = 2; eq(P.multOf(s, 5), 16);
});
t('each peg hit raises ball multiplier by one and steps pitch', () => {
  const { evs } = play(3, sweep); const byBall = {};
  for (const e of evs) if (e.t === 'peg') { const prev = byBall[e.ball] || 0; eq(e.hits, prev + 1); ok(e.mult >= 1 + e.hits); ok(e.step <= P.MAX_STEP); byBall[e.ball] = e.hits; }
  ok(Object.keys(byBall).length > 0);
});
t('banking scores slot value x multiplier and adds to score', () => {
  const s = P.newGame(1);
  s.balls.push({id: 1, x: (s.edges[3] + s.edges[4]) / 2, y: P.SLOT_TOP + 30, vx: 0, vy: 50, hits: 6, age: 1, stall: 0, lastPeg: -1, lastT: -1});
  const ev = P.step(s).find(e => e.t === 'bank');
  eq(ev.slot, 3); eq(ev.value, 10); eq(ev.mult, 7); eq(ev.payout, 70); eq(s.score, 70);
});
t('payout tiers are monotonic and span 0..4', () => {
  let prev = 0; for (const p of [1, 10, 30, 100, 200, 500, 3000]) { const k = P.payoutTier(p); ok(k >= prev); prev = k; }
  eq(P.payoutTier(5), 0); eq(P.payoutTier(1000), 4);
});
t('rate cap: only one drop per 250 ms no matter how often asked', () => {
  const s = P.newGame(1); ok(P.drop(s, 100)); let drops = 1;
  for (let i = 0; i < 120; i++) { if (P.drop(s, 100)) drops++; P.step(s); if (P.drop(s, 100)) drops++; } // 1 second spam, twice per tick
  ok(drops <= 5, 'drops in ~1s: ' + drops); ok(drops >= 4);
  const s2 = P.newGame(2); P.drop(s2, 100); eq(P.drop(s2, 100), null, 'immediate second drop refused'); eq(s2.ballsLeft, P.BALLS_PER_ROUND - 1);
  for (let i = 0; i < 29; i++) P.step(s2); eq(P.drop(s2, 100), null, 'still cooling at ~242ms');
  for (let i = 0; i < 3; i++) P.step(s2); ok(P.drop(s2, 100), 'allowed after 250ms');
});
t('drop is clamped to the board and refused with no balls', () => {
  const s = P.newGame(1); const b = P.drop(s, -50); ok(b.x >= P.BALL_R); s.cool = 0; const c = P.drop(s, 9999); ok(c.x <= P.W - P.BALL_R);
  s.ballsLeft = 0; s.cool = 0; eq(P.drop(s, 100), null);
});
t('round progression: 10 balls, goal met offers 3 perks, then round 2', () => {
  const s = P.newGame(1); eq(s.ballsLeft, 10); eq(s.round, 0); const g0 = P.target(s);
  let k = 0; while (s.phase === 'play' && k++ < 1e6) { if (s.ballsLeft > 0 && s.cool === 0) P.drop(s, 200); P.step(s); if (!s.ballsLeft) s.roundScore = Math.max(s.roundScore, g0); }
  eq(s.dropped, 10); eq(s.phase, 'perk'); eq(s.offer.length, 3); eq(new Set(s.offer).size, 3);
  eq(P.drop(s, 100), null, 'no drops during perk pick');
  eq(P.choosePerk(s, 'nonsense'), false); ok(P.choosePerk(s, s.offer[0]));
  eq(s.round, 1); eq(s.phase, 'play'); eq(s.ballsLeft, P.ballsPerRound(s)); ok(P.target(s) > g0, 'goal grows');
});
t('missing the goal ends the run; there is no last round', () => {
  const lose = P.newGame(1); let k = 0;
  while (lose.phase === 'play' && k++ < 1e6) { if (lose.ballsLeft > 0 && lose.cool === 0) P.drop(lose, 5); P.step(lose); lose.roundScore = 0; }
  eq(lose.phase, 'over');
  const s = P.newGame(2); k = 0;
  while ((s.phase === 'play' || s.phase === 'perk') && s.round < 25 && k++ < 2e7) {
    if (s.phase === 'perk') { P.choosePerk(s, s.offer[0]); continue; }
    if (s.ballsLeft > 0 && s.cool === 0) P.drop(s, 200); P.step(s); if (!s.ballsLeft) s.roundScore = Math.max(s.roundScore, P.target(s));
  }
  eq(s.round, 25, 'still going at round 25'); ok(isFinite(P.target(s)) && P.target(s) > P.target({round: 24}));
});
t('perk: gold pegs multiply, slots pay more, finale triples the last ball', () => {
  const s = P.newGame(3); eq(s.pegs.filter(p => p.g).length, 0);
  s.phase = 'perk'; s.offer = ['gold', 'slots', 'finale']; s.carry = 0; P.choosePerk(s, 'gold'); eq(s.pegs.filter(p => p.g).length, 3);
  eq(P.multOf(s, 4, 2), 5 * 2.25); s.perks.slots = 1; eq(P.slotValue(s, 3), 14);
  s.perks.finale = 1; s.ballsLeft = 1; s.cool = 0; const b = P.drop(s, 200); ok(b.finale, 'last ball is the finale');
});
t('perk: splitter splits only the dropped ball, on every 3rd peg; stacks add balls', () => {
  for (const n of [1, 2, 3]) {
    const s = P.newGame(4); s.perks.split = n; const b = P.drop(s, 200); let k = 0, first = null, hitsAt = null, gen2 = false; const ids = new Set([b.id]);
    while ((s.balls.length || s.ballsLeft) && k++ < 120 * 60) {
      for (const e of P.step(s)) {
        if (e.t === 'peg' && e.ball === b.id && !first) hitsAt = e.hits;
        if (e.t === 'split') { if (!first) { first = e; eq(hitsAt, 3, 'first split on the 3rd peg'); } if (e.ball !== b.id) gen2 = true; }
      }
      s.balls.forEach(x => { if (!first) ids.add(x.id); });
      if (s.ballsLeft) s.ballsLeft = 0;
    }
    ok(first, 'split happened'); eq(first.into, n + 1, n + ' stacks split into ' + (n + 1));
    ok(!gen2, 'balls made by a split never split');
  }
});
t('perk: overflow carries surplus into the next round', () => {
  const s = P.newGame(5); s.perks.overflow = 1; s.roundScore = P.target(s) + 123; s.ballsLeft = 0;
  P.step(s); eq(s.phase, 'perk'); P.choosePerk(s, s.offer[0]); eq(s.roundScore, 123);
});
t('perk: bounce multiplier raises payouts', () => {
  const base = play(4, () => 200, s => s.offer[0]).s; // sanity only
  const a = P.newGame(4), b = P.newGame(4); b.perks.bounce = 1;
  eq(P.multOf(b, 8) - P.multOf(a, 8), 8);
  ok(base.score > 0);
});
t('perk: bumper row adds bumpers that kick balls', () => {
  const s = P.newGame(1), before = s.pegs.length; s.phase = 'perk'; s.offer = ['bumpers', 'wide', 'extra'];
  ok(P.choosePerk(s, 'bumpers')); eq(s.pegs.length - before, 7); ok(s.pegs.filter(p => p.b).length === 7);
  const bp = s.pegs.find(p => p.b); s.balls.push({id: 5, x: bp.x, y: bp.y - 12, vx: 0, vy: 150, hits: 0, age: 0, stall: 0, lastPeg: -1, lastT: -1});
  for (let i = 0; i < 6; i++) P.step(s);
  ok(s.balls.length === 0 || s.balls[0].vy < -100, 'bumper kicked ball upward');
});
t('perk: wide centre slot is wider and still tiles the board', () => {
  const s = P.newGame(1), w0 = s.edges[4] - s.edges[3]; s.phase = 'perk'; s.offer = ['wide', 'extra', 'bounce'];
  ok(P.choosePerk(s, 'wide')); const w1 = s.edges[4] - s.edges[3];
  ok(w1 > w0 * 1.3, 'wider'); eq(s.edges[0], 0); eq(s.edges[7], P.W); eq(P.slotAt(s.edges, P.W / 2), 3);
});
t('perk: extra balls grows the supply, one-time perks are not re-offered', () => {
  const s = P.newGame(1); s.phase = 'perk'; s.offer = ['extra', 'bounce', 'gold']; P.choosePerk(s, 'extra'); eq(s.ballsLeft, 12);
  const u = P.newGame(2); u.perks.bumpers = 1; u.perks.wide = 1;
  for (let i = 0; i < 20; i++) { const o = P.newGame(i + 1); o.perks.bumpers = 1; o.perks.wide = 1; o.phase = 'perk'; o.score = 999; const off = (() => { o.round = 0; return null; })(); }
  const q = P.newGame(3); q.perks.bumpers = 1; q.perks.wide = 1; q.roundScore = P.target(q); q.ballsLeft = 0;
  const ev = P.step(q); ok(ev.some(e => e.t === 'round')); ok(q.offer.every(id => id !== 'bumpers' && id !== 'wide'));
});
t('invalid perk choices are rejected', () => {
  const s = P.newGame(1); eq(P.choosePerk(s, 'bounce'), false, 'not in perk phase');
  s.phase = 'perk'; s.offer = ['bounce', 'extra']; eq(P.choosePerk(s, 'wide'), false); eq(s.phase, 'perk');
});
t('runs last: sensible aim reaches several rounds, edge-hugging fails early, every run ends', () => {
  let sum = 0, early = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const r = play(seed, () => 200); ok(r.s.phase === 'over', 'run ended'); sum += r.s.round + 1;
    if (play(seed, () => 6).s.round <= 1) early++;
  }
  ok(sum / 8 >= 4, 'avg rounds ' + sum / 8); ok(early >= 4, 'edge-hugging fails early');
});
t('meta: stars buy upgrades, costs rise, maxed upgrades stop', () => {
  let m = {}, st = 3; const r1 = P.buy(m, st, 'balls'); ok(r1); eq(r1.stars, 0); eq(P.metaLevel(r1.meta, 'balls'), 1);
  eq(P.buy(r1.meta, 6, 'balls'), null, 'too poor'); let r = {meta: r1.meta, stars: 100};
  r = P.buy(r.meta, r.stars, 'balls'); r = P.buy(r.meta, r.stars, 'balls'); eq(P.metaLevel(r.meta, 'balls'), 3); eq(P.buy(r.meta, r.stars, 'balls'), null, 'maxed');
  eq(Object.keys(m).length, 0, 'buy is pure');
});
t('meta: upgrades change the run', () => {
  const s = P.newGame(7, {balls: 2, start: 2, reroll: 1}); eq(s.ballsLeft, 12 + 2 * s.perks.extra); eq(s.startPerks.length, 2);
  eq(Object.values(s.perks).reduce((a, b) => a + b, 0), 2); eq(s.rerolls, 1);
  s.phase = 'perk'; s.offer = ['bounce', 'gold', 'slots']; ok(P.reroll(s)); eq(s.rerolls, 0); eq(P.reroll(s), false);
});
t('meta: locked perks never appear until unlocked', () => {
  for (let i = 1; i < 60; i++) { const s = P.newGame(i); s.roundScore = P.target(s); s.ballsLeft = 0; P.step(s); ok(s.offer.every(id => !P.LOCKED.includes(id)), 'locked ' + s.offer); }
  let seen = false; for (let i = 1; i < 80 && !seen; i++) { const s = P.newGame(i, {u_split: 1}); s.roundScore = P.target(s); s.ballsLeft = 0; P.step(s); seen = s.offer.includes('split'); }
  ok(seen, 'unlocked perk shows up');
});
t('meta: second chance saves a near miss once', () => {
  const s = P.newGame(3, {second: 1}); s.roundScore = Math.ceil(P.target(s) * 0.8); s.ballsLeft = 0;
  const ev = P.step(s).find(e => e.t === 'round'); ok(ev && ev.saved, 'saved'); P.choosePerk(s, s.offer[0]);
  s.roundScore = Math.ceil(P.target(s) * 0.8); s.ballsLeft = 0; ok(P.step(s).some(e => e.t === 'end'), 'only once');
  const f = P.newGame(3, {second: 1}); f.roundScore = Math.floor(P.target(f) * 0.5); f.ballsLeft = 0; ok(P.step(f).some(e => e.t === 'end'), 'a big miss is not saved');
});
t('meta: stars reward deeper runs, total shop takes many runs', () => {
  ok(P.starsFor({round: 0}) === 0 && P.starsFor({round: 5}) === 7 && P.starsFor({round: 10}) > P.starsFor({round: 9}));
  const total = P.META_IDS.reduce((a, k) => a + P.META[k].costs.reduce((x, y) => x + y, 0), 0); ok(total > 200 && total < 400, 'shop total ' + total);
});
t('perk values are exact and every stack shows a change', () => {
  const s = P.newGame(1); s.perks.finale = 2; eq(P.perkNowNext(s, 'finale'), ['last ball x6', 'last ball x9']);
  s.perks.split = 1; eq(P.perkNowNext(s, 'split'), ['dropped ball, every 3rd peg: +1 ball', 'dropped ball, every 3rd peg: +2 balls']);
  for (const id of Object.keys(P.PERKS)) if (P.PERKS[id].stack) { const [a, b] = P.perkNowNext(s, id); ok(a !== b, id + ' shows its next stack'); }
});
t('the finale ball shows its real multiplier while falling', () => {
  const s = P.newGame(2); s.perks.finale = 2; s.ballsLeft = 1; const b = P.drop(s, 200); ok(b.finale); let pegMult = 0, k = 0, bank;
  while (s.balls.length && k++ < 120 * 40) for (const e of P.step(s)) { if (e.t === 'peg') pegMult = e.mult; if (e.t === 'bank') bank = e; }
  eq(pegMult, bank.mult, 'tag matches payout multiplier'); ok(bank.mult >= 9);
});
const ALL = Object.fromEntries(P.META_IDS.map(k => [k, P.META[k].costs.length]));
const fall = (s, x, n = 120 * 40) => { const ev = []; P.drop(s, x); let k = 0; while (s.balls.length && k++ < n) ev.push(...P.step(s)); return ev; };
t('new perks each do something', () => {
  const runWith = (perks, opts, x = 200) => { let pay = 0, evs = []; for (let i = 1; i <= 12; i++) { const s = P.newGame(i, ALL, opts); Object.assign(s.perks, perks); s.pegs = P.buildPegs(s); s.ballsLeft = 99; const e = fall(s, x); evs.push(...e); pay += s.roundScore; } return {pay, evs}; };
  const base = runWith({gold: 4});
  ok(runWith({gold: 4, goldrush: 1}).evs.some(e => e.t === 'spawn' && e.why === 'gold'), 'gold rush spawns');
  ok(runWith({hole: 3}).evs.some(e => e.t === 'peg' && e.hole), 'black hole is touched');
  ok(runWith({rebound: 1}, {}, 15).evs.some(e => e.t === 'peg' && e.wall), 'rebound counts walls');
  ok(runWith({encore: 5}).evs.some(e => e.why === 'encore'), 'encore re-drops');
  ok(runWith({bumpers: 1, charge: 2}).pay > runWith({bumpers: 1}).pay, 'bumper charge pays more');
  ok(base.pay > 0);
});
t('combo pays more for streaks in the same slot', () => {
  const s = P.newGame(3); s.perks.combo = 1; s.ballsLeft = 99; s.lastSlot = 3; s.streak = 2;
  s.balls.push({id: 99, x: 200, y: P.SLOT_TOP + 30, vx: 0, vy: 50, r: 6, hits: 0, gold: 0, since: 0, age: 0, stall: 0, lastPeg: -1, lastT: -1});
  const e = P.step(s).find(x => x.t === 'bank'); eq(e.streak, 3); eq(e.mult, 2.5);
});
t('balls and boards need buying; each one plays differently', () => {
  eq(P.newGame(1, {}, {ball: 'heavy', board: 'dense'}).ballType, 'standard');
  eq(P.newGame(1, {}, {ball: 'heavy', board: 'dense'}).board, 'classic');
  const h = P.newGame(1, ALL, {ball: 'heavy'}); eq(h.ballType, 'heavy'); eq(P.ballsPerRound(h), P.ballsPerRound(P.newGame(1, ALL)) - 3);
  eq(P.newGame(1, ALL, {ball: 'magnetic'}).perks.gold, 1, 'magnetic starts with gold');
  const scores = {};
  for (const board of Object.keys(P.BOARDS)) { const s = P.newGame(5, ALL, {board}); s.ballsLeft = 99; const ev = fall(s, 120); scores[board] = s.roundScore; if (board === 'portals') { const q = P.newGame(5, ALL, {board}); q.ballsLeft = 99; let port = false; for (let x = 20; x < 120 && !port; x += 7) port = fall(q, x).some(e => e.t === 'portal'); ok(port, 'portals teleport'); } }
  ok(new Set(Object.values(scores)).size > 2, 'boards differ ' + JSON.stringify(scores));
  const sp = P.newGame(5, ALL, {board: 'spinner'}), p0 = sp.pegs.find(p => p.spin), x0 = p0.x; for (let i = 0; i < 30; i++) P.step(sp); ok(p0.x !== x0, 'spinner pegs move');
});
t('ascension: unlocked at round 20, adds twists, pays more stars', () => {
  eq(P.newGame(1, ALL, {asc: 3}).asc, 0, 'locked levels are ignored');
  const m = Object.assign({}, ALL, {ascMax: 8});
  const a0 = P.newGame(1, m), a8 = P.newGame(1, m, {asc: 8});
  ok(P.target(a8) > P.target(a0)); ok(P.ballsPerRound(a8) < P.ballsPerRound(a0)); eq(a8.rerolls, 0); eq(a8.second, 0);
  eq(a8.pegs.filter(p => p.c).length, 8); eq(a0.pegs.filter(p => p.c).length, 0);
  a8.phase = 'perk'; a8.round = 1; a8.offer = null; eq((function () { a8.phase = 'play'; a8.ballsLeft = 0; a8.balls = []; a8.roundScore = 1e12; const e = P.step(a8).find(x => x.t === 'round'); return e.offer.length; })(), 2);
  const s = P.newGame(1, Object.assign({}, m, {ascMax: 2}), {asc: 2}); s.round = 19; s.ballsLeft = 0; s.roundScore = 0; const end = P.step(s).find(x => x.t === 'end'); eq(end.ascUnlocked, 3);
  const s2 = P.newGame(1, m, {asc: 2}); s2.round = 19; eq(P.starsFor(s2), 50);
  eq(P.ascTwists(9).length, 9);
});
t('grand finale adds x3 per stack (no runaway)', () => { eq(P.finaleMult(1), 3); eq(P.finaleMult(21), 63); });
console.log(n + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
