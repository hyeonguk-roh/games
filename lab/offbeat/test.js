const O = require('./logic.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ')');

// chart determinism and counts
for (const d of ['chill', 'steady']) {
  const a = O.generateChart(d), b = O.generateChart(d);
  eq(a, b, d + ' deterministic');
  ok(a.notes.length >= 40 && a.notes.length <= 140, d + ' note count sane: ' + a.notes.length);
  ok(a.notes.every((n, i) => i === 0 || n.t > a.notes[i - 1].t), d + ' strictly time-ordered (no simultaneous notes)');
  ok(a.notes.every(n => n.lane >= 0 && n.lane <= 2 && n.lane === n.pitch >> 1), d + ' lane matches pitch');
  ok(a.notes.every(n => n.t >= 0 && n.t < O.BARS * O.BAR), d + ' within 16 bars');
  ok(a.notes.every((n, i) => n.id === i), d + ' ids sequential');
  ok(new Set(a.notes.map(n => n.lane)).size === 3, d + ' uses all lanes');
  ok(a.notes.every(n => O.SCALE[n.pitch] !== undefined), d + ' pitches on scale');
}
ok(O.generateChart('steady').notes.length > O.generateChart('chill').notes.length, 'steady denser than chill');
ok(JSON.stringify(O.generateChart('chill', 1)) !== JSON.stringify(O.generateChart('chill', 2)), 'seed changes chart');
eq(O.generateChart('nope').diff, 'chill', 'unknown difficulty falls back');
eq(O.PROG.length, 16, '16 bar progression');
ok(Math.abs(O.BAR - 2.4) < 1e-9, 'bar is 2.4s at 100 BPM');

// judgement windows
const W = O.DIFFS.chill;
eq(O.judge(0, 'chill'), 'perfect', 'zero is perfect');
eq(O.judge(-W.perfect, 'chill'), 'perfect', 'perfect edge, early');
eq(O.judge(W.perfect + .001, 'chill'), 'good', 'just outside perfect');
eq(O.judge(W.good, 'chill'), 'good', 'good edge');
eq(O.judge(W.good + .001, 'chill'), null, 'outside good');
ok(O.DIFFS.steady.perfect < W.perfect && O.DIFFS.steady.good < W.good, 'steady windows tighter');

// multiplier
eq([0, 9, 10, 24, 25, 49, 50, 500].map(O.multiplier), [1, 1, 2, 2, 3, 3, 4, 4], 'multiplier steps');

// press/score/combo
const mk = () => O.newState({diff: 'chill', notes: [0, 1, 2, 3].map(i => ({id: i, t: 1 + i, lane: 0, pitch: 0}))});
let st = mk();
let r = O.press(st, 0, 1.01);
eq([r.kind, r.points, r.combo, r.mult], ['perfect', 100, 1, 1], 'perfect hit');
r = O.press(st, 0, 2 + W.perfect + .02);
eq([r.kind, r.points], ['good', 60], 'good hit');
ok(st.score === 160 && st.combo === 2, 'score and combo accumulate');
r = O.press(st, 0, 3.3);
eq(r.kind, 'stray', 'press outside any window is a stray');
ok(st.combo === 0 && st.strays === 1 && st.maxCombo === 2, 'stray breaks combo, keeps max');

// double-hit prevention
st = mk();
r = O.press(st, 0, 1);
const r2 = O.press(st, 0, 1.02);
eq(r2.kind, 'ignored', 'rapid second press ignored (key repeat / autoclick)');
ok(st.strays === 0 && st.perfect === 1, 'ignored press has no side effects');
const r3 = O.press(st, 0, 1.2);
eq(r3.kind, 'stray', 'same note cannot be hit twice');
ok(st.perfect === 1 && st.notes[0].res === 'perfect', 'note consumed once');
// spamming a lane early costs strays
st = mk();
for (let t = 0; t < .8; t += .1) O.press(st, 0, t);
ok(st.strays >= 7 && st.combo === 0 && st.perfect === 0, 'early spam yields strays only: ' + st.strays);
// spam across the window cannot hit more than one note per note
st = mk();
for (let t = .5; t < 1.6; t += .1) O.press(st, 0, t);
ok(st.perfect + st.good === 1, 'spam hits note 1 only once');
// other lane does not hit
st = mk();
eq(O.press(st, 1, 1).kind, 'stray', 'wrong lane is a stray');
// chooses closest note in lane
st = O.newState({diff: 'chill', notes: [{id: 0, t: 1, lane: 0, pitch: 0}, {id: 1, t: 1.1, lane: 0, pitch: 0}]});
r = O.press(st, 0, 1.09);
eq(r.note.id, 1, 'closest note chosen');

// miss handling
st = mk();
O.press(st, 0, 1);
eq(O.update(st, 2 + W.good).length, 0, 'not missed inside window');
const ms = O.update(st, 2 + W.good + O.GRACE + .01);
eq(ms.map(n => n.id), [1], 'missed after window');
ok(st.miss === 1 && st.combo === 0, 'miss breaks combo, no other penalty');
eq(O.update(st, 2 + W.good + O.GRACE + .02).length, 0, 'miss counted once');
eq(O.press(st, 0, 2.0).kind, 'stray', 'missed note cannot be hit later');

// milestones
const ch = O.generateChart('steady');
st = O.newState(ch);
const mls = [];
let score = 0;
for (const n of ch.notes) { const q = O.press(st, n.lane, n.t); if (q.milestone) mls.push([q.milestone, q.combo]); score += q.points || 0; }
eq(mls, [[10, 10], [25, 25], [50, 50]], 'milestones fire exactly at 10/25/50');
ok(score === st.score, 'score sum matches');
ok(st.perfect === ch.notes.length && st.miss === 0, 'perfect play hits every note');
let s = O.summary(st);
eq([s.accuracy, s.grade, s.maxCombo], [100, 'S', ch.notes.length], 'perfect run summary');
// exact score math for a perfect run
let exp = 0; for (let c = 1; c <= ch.notes.length; c++) exp += 100 * O.multiplier(c);
eq(st.score, exp, 'perfect run score math');

// accuracy and grade thresholds
eq([100, 95, 94.9, 85, 84.9, 70, 69.9, 50, 49.9, 0].map(O.grade), ['S', 'S', 'A', 'A', 'B', 'B', 'C', 'C', 'D', 'D'], 'grade thresholds');
st = O.newState({diff: 'chill', notes: [0, 1, 2, 3].map(i => ({id: i, t: i + 1, lane: 0, pitch: 0}))});
O.press(st, 0, 1); O.press(st, 0, 2 + W.perfect + .01); O.update(st, 99);
s = O.summary(st);
eq([s.perfect, s.good, s.miss, s.accuracy], [1, 1, 2, 40], 'accuracy = (p + .6g) / total');
O.press(st, 0, 100);
eq(O.summary(st).accuracy, 32, 'strays count against accuracy');

if (fails) { console.log(fails + ' failure(s)'); process.exit(1); }
console.log('offbeat: all tests passed');
