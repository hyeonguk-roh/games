const L = require('./logic.js'); const C = L.C;
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.error('FAIL', m); } };
const eq = (a, b, m) => ok(a === b, `${m} (got ${a}, want ${b})`);

// run a policy; policy(state, tick) -> bool flip. returns {s, events}
function run(seed, policy, maxTicks, stopTurns = Infinity) {
  const s = L.newGame(seed), events = [];
  for (let i = 0; i < maxTicks && s.alive && s.turns < stopTurns; i++) events.push(...L.step(s, policy(s, i)));
  return { s, events };
}

// --- generator ---
{
  const a = L.makeTrack(7), b = L.makeTrack(7), c = L.makeTrack(8);
  L.extend(a, 50000); L.extend(b, 50000);
  ok(a.corners.length === b.corners.length && a.corners.every((p, i) => p.y === b.corners[i].y && p.x === b.corners[i].x), 'same seed same track');
  ok(a.corners[3].y !== c.corners[3].y || a.corners[3].x !== c.corners[3].x || a.corners[4].y !== c.corners[4].y, 'different seed differs');
  for (let i = 1; i < a.corners.length; i++) {
    const len = a.corners[i].y - a.corners[i - 1].y;
    ok(a.corners[i].dir === -a.corners[i - 1].dir, 'directions alternate');
    ok(len >= C.SEG_MIN && (i === 1 ? len === C.FIRST_SEG : len <= C.SEG_MAX), 'segment length bounds');
  }
  ok(Math.abs(L.centerX(a, a.corners[2].y) - a.corners[2].x) < 1e-9, 'centerline hits corners');
  ok(Math.abs(L.centerX(a, (a.corners[2].y + a.corners[3].y) / 2) - (a.corners[2].x + a.corners[3].x) / 2) < 1e-9, 'centerline linear');
  // lazy extension: querying far ahead works
  ok(Number.isFinite(L.centerX(L.makeTrack(3), 123456)), 'centerX far ahead');
}
// --- width / speed ---
{
  eq(L.halfWidth(0), C.HW0, 'starts wide');
  ok(L.halfWidth(5000) < L.halfWidth(1000), 'narrows');
  eq(L.halfWidth(1e7), C.HW_MIN, 'floor');
  let prev = Infinity; for (let y = 0; y < 30000; y += 500) { const w = L.halfWidth(y); ok(w <= prev && w >= C.HW_MIN, 'monotone width'); prev = w; }
  ok(L.speedAt(0) === C.SPEED0 && L.speedAt(1e7) === C.SPEED_MAX && L.speedAt(5000) > L.speedAt(0), 'speed ramps then caps');
  // passability margin: at the narrowest, 100ms of lag drift must still fit
  const drift = 2 * C.SLOPE * C.SPEED_MAX * 0.1;
  ok(drift < C.HW_MIN - C.DOT_R, 'floor width tolerates 100ms of lag');
}
// --- motion & collision ---
{
  const s = L.newGame(1); const h0 = s.heading;
  L.step(s, false);
  ok(Math.abs(s.y - C.SPEED0 * C.DT) < 1e-9, 'forward step');
  ok(Math.abs(s.x - h0 * C.SLOPE * C.SPEED0 * C.DT) < 1e-9, 'diagonal step');
  eq(s.tick, 1, 'tick counts');
  // never flipping dies eventually (first corner then drift out)
  const r = run(1, () => false, 5000);
  ok(!r.s.alive, 'doing nothing leaves the track');
  ok(r.events.some(e => e.type === 'die'), 'die event emitted');
  const before = L.hash(r.s); L.step(r.s, true); eq(L.hash(r.s), before, 'dead state frozen');
  // collision threshold exact
  const t = L.newGame(2); t.x = t.track.corners[0].x + L.halfWidth(0) - C.DOT_R - 0.001 - t.heading * C.SLOPE * C.SPEED0 * C.DT * -1;
  ok(L.edgeGap({ ...t, x: L.centerX(t.track, 0) + L.halfWidth(0) - C.DOT_R - 1 }) > 0, 'inside edge gap positive');
  ok(L.edgeGap({ ...t, x: L.centerX(t.track, 0) + L.halfWidth(0) - C.DOT_R + 1 }) < 0, 'outside edge gap negative');
}
// --- input cap / hold == tap ---
{
  const s = L.newGame(3); const h0 = s.heading;
  L.step(s, true); eq(s.heading, -h0, 'first flip accepted');
  let flips = 1; for (let i = 0; i < C.GAP_TICKS - 1; i++) { L.step(s, true); }
  eq(s.heading, -h0, 'flips inside 80ms dropped');
  L.step(s, true); eq(s.heading, h0, 'flip accepted once 80ms elapsed');
  // holding for 2s flips at most every 80ms
  const g = L.newGame(3); let n2 = 0; for (let i = 0; i < 240 && g.alive; i++) { const h = g.heading; L.step(g, true); if (g.heading !== h) n2++; }
  ok(n2 <= Math.ceil(2 / C.INPUT_GAP) + 1, 'held input capped');
}
// --- determinism ---
{
  const mk = () => { const b = L.makeBot(0); return (s, i) => b(s); };
  const a = run(99, mk(), 4000).s, b = run(99, mk(), 4000).s;
  eq(L.hash(a), L.hash(b), 'replay identical');
  ok(L.hash(run(100, mk(), 4000).s) !== L.hash(a), 'seed matters');
}
// --- passability: perfect policy survives many segments, many seeds ---
for (let seed = 1; seed <= 40; seed++) {
  const r = run(seed, L.makeBot(0), 1e7, 400);
  ok(r.s.alive && r.s.turns >= 400, `perfect policy survives 400 turns (seed ${seed}, turns ${r.s.turns})`);
}
// reaction-lag tolerance (up to 90ms late, 3 ticks early) also survives deep into the narrow part
for (const lagMs of [30, 60, 90]) for (let seed = 1; seed <= 15; seed++) {
  const r = run(seed, L.makeBot(Math.round(lagMs / 1000 / C.DT)), 1e7, 300);
  ok(r.s.alive && r.s.turns >= 300, `lag ${lagMs}ms survives (seed ${seed}, turns ${r.s.turns})`);
}
for (let seed = 1; seed <= 10; seed++) { const r = run(seed, L.makeBot(-3), 1e7, 300); ok(r.s.alive, `early flips survive (seed ${seed})`); }
// the track really does get to its narrowest within the tested range
{ const r = run(5, L.makeBot(0), 1e7, 400); ok(L.halfWidth(r.s.y) === C.HW_MIN, 'tested run reaches floor width'); }
// a mashing player (flip every 80ms regardless) fails: game is not trivially passable
{ const r = run(5, (s, i) => i % C.GAP_TICKS === 0, 1e6); ok(!r.s.alive, 'blind mashing dies'); }

// --- near-miss & streak ---
// flip when drifting at a controlled gap: construct state directly
function setup(frac) { // place dot misaligned, offset so gap = frac*hw, drifting toward that edge
  const s = L.newGame(11); const seg = s.track.corners[0];
  s.y = 50; const hw = L.halfWidth(50), gap = frac * hw, o = hw - C.DOT_R - gap;
  s.heading = -seg.dir; // misaligned: relative drift = (heading-dir)*SLOPE sign
  const sign = Math.sign(s.heading - seg.dir);
  s.x = L.centerX(s.track, 50) + sign * o;
  return s;
}
{
  const s = setup(0.05); const ev = L.step(s, true);
  const c = ev.find(e => e.type === 'close');
  ok(c && c.streak === 1, 'tight flip is a close');
  ok(c && c.tightness > 0.7, 'tight flip has high tightness');
  const s2 = setup(0.2); const c2 = L.step(s2, true).find(e => e.type === 'close');
  ok(c2 && c2.tightness < c.tightness, 'looser near-miss has lower tightness');
  ok(!L.step(setup(0.3), true).some(e => e.type === 'close'), 'mid gap is not a close');
  // wide flip resets streak
  const w = setup(0.8); w.streak = 4; const ew = L.step(w, true);
  ok(ew.some(e => e.type === 'streakReset') && w.streak === 0, 'wide flip resets streak');
  // mid gap keeps the streak
  const m = setup(0.35); m.streak = 3; L.step(m, true); eq(m.streak, 3, 'mid flip keeps streak');
  // consecutive closes build streak and bestStreak
  const k = setup(0.05); k.streak = 2; const ek = L.step(k, true).find(e => e.type === 'close'); eq(ek.streak, 3, 'streak increments'); eq(k.bestStreak, 3, 'bestStreak tracked');
  // aligned flip (not drifting toward an edge) is not a near-miss even when beside the edge
  const a = setup(0.05); a.heading = a.track.corners[0].dir; // aligned, offset stays
  ok(!L.step(a, true).some(e => e.type === 'close'), 'aligned flip is not a close');
}
// a real play-through: late-by-design bot earns closes; the perfect bot earns none and streak stays 0
{
  const r = run(4, L.makeBot(0), 1e7, 60); ok(r.events.filter(e => e.type === 'close').length === 0 && r.s.streak === 0, 'perfect flips are wide, no streak');
}
// --- turns, milestones, score ---
{
  const r = run(6, L.makeBot(0), 1e7, 60);
  const ms = r.events.filter(e => e.type === 'milestone').map(e => e.turns);
  ok(ms.length >= 2 && ms[0] === 25 && ms[1] === 50 && ms.every(t => t % 25 === 0), 'milestones every 25 turns');
  eq(r.events.filter(e => e.type === 'turn').length, r.s.turns, 'turn events match count');
  eq(L.distance(r.s), Math.floor(r.s.y / C.UNIT), 'distance = y / unit');
  const d1 = run(6, L.makeBot(0), 600).s, d2 = run(6, L.makeBot(0), 1200).s;
  ok(L.distance(d2) > L.distance(d1), 'distance grows over time');
  // speed ramp visible in distance per tick
  const a = run(6, L.makeBot(0), 1e7, 5).s, b = run(6, L.makeBot(0), 1e7, 200).s; ok(L.speedAt(b.y) > L.speedAt(a.y), 'speed increases with distance');
}
console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
