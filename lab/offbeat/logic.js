// Offbeat: pure rules. Works in the browser (global Offbeat) and in node (module.exports).
const Offbeat = (() => {
  const BPM = 100, BEAT = 60 / BPM, STEP = BEAT / 4, BAR = BEAT * 4, BARS = 16, STEPS_PER_BAR = 16;
  const LEAD_STEPS = 16; // one count-in bar before the chart starts
  // A minor pentatonic, semitones from A4: A4 C5 D5 E5 G5 A5. Lane = pitch index >> 1.
  const SCALE = [0, 3, 5, 7, 10, 12];
  const freq = n => 440 * Math.pow(2, n / 12);
  const CH = {
    A: {bass: -24, arp: [0, 3, 7]}, C: {bass: -21, arp: [3, 7, 10]}, D: {bass: -19, arp: [5, 0, 7]},
    G: {bass: -26, arp: [10, 5, 12]}, E: {bass: -17, arp: [7, 3, 0]},
  };
  const PROG = 'AACCDDAAAACCGGEE'.split('').map(c => CH[c]);
  const DIFFS = {
    chill:  {fall: 1.9,  perfect: .060, good: .130, seed: 1701},
    steady: {fall: 1.55, perfect: .045, good: .105, seed: 4242},
  };
  const MIN_GAP = .09;          // same-lane presses closer than this are ignored (no autoclick gain)
  const GRACE = .04;            // extra time past the good window before a note counts as missed
  const BASE = {perfect: 100, good: 60};
  const MILESTONES = [10, 25, 50];

  const BASE_PATTERNS = {
    chill: [[0, 8], [0, 6, 8], [2, 6, 10, 14], [0, 4, 8, 12], [0, 3, 6, 8], [4, 8, 12], [0, 6, 10], [2, 8, 10], [0, 4, 6, 8, 12], [3, 6, 11]],
    steady: [[0, 3, 6, 8, 10, 12, 14], [0, 2, 4, 8, 10, 14], [0, 4, 6, 8, 12, 14], [0, 2, 3, 6, 8, 11, 14], [2, 4, 6, 8, 10, 12], [0, 3, 6, 9, 12, 15], [0, 4, 6, 8, 10, 14], [0, 2, 6, 8, 10, 12, 14]],
  };
  const FILLS = {
    chill: [[0, 4, 8, 10, 12, 14], [0, 6, 8, 12, 14]],
    steady: [[0, 4, 8, 10, 11, 12, 13, 14, 15], [0, 2, 4, 6, 8, 10, 12, 13, 14, 15]],
  };

  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Deterministic chart. Note time t is seconds from the start of the chart (after the count-in bar).
  function generateChart(diff, seed) {
    const D = DIFFS[diff] || DIFFS.chill, name = DIFFS[diff] ? diff : 'chill';
    const r = rng(seed == null ? D.seed : seed), notes = [];
    let idx = 2, prevPat = -1;
    for (let b = 0; b < BARS; b++) {
      let pat;
      if (b === 0) pat = [0, 8];
      else if (b === BARS - 1) pat = [0, 8];
      else {
        const list = b % 4 === 3 ? FILLS[name] : BASE_PATTERNS[name];
        let k; do { k = Math.floor(r() * list.length); } while (list.length > 1 && k === prevPat && b % 4 !== 3);
        prevPat = k; pat = list[k];
      }
      const chord = PROG[b].arp.map(s => SCALE.indexOf(s));
      for (const s of pat) {
        if (s % 4 === 0 && r() < .65) {
          const c = chord.slice().sort((a, z) => Math.abs(a - idx) - Math.abs(z - idx) || a - z);
          idx = c[Math.floor(r() * Math.min(2, c.length))];
        } else {
          const d = [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)];
          idx = Math.max(0, Math.min(5, idx + d));
        }
        notes.push({id: notes.length, bar: b, step: s, t: (b * STEPS_PER_BAR + s) * STEP, pitch: idx, lane: idx >> 1});
      }
    }
    notes[notes.length - 1].pitch = 0; notes[notes.length - 1].lane = 0;
    return {diff: name, bpm: BPM, bars: BARS, notes, length: BARS * BAR};
  }

  function judge(dt, diff) { // dt = |note time - input time| in seconds
    const D = DIFFS[diff] || DIFFS.chill, a = Math.abs(dt);
    return a <= D.perfect ? 'perfect' : a <= D.good ? 'good' : null;
  }
  const multiplier = combo => combo >= 50 ? 4 : combo >= 25 ? 3 : combo >= 10 ? 2 : 1;

  function newState(chart) {
    return {
      diff: chart.diff, notes: chart.notes.map(n => ({...n, res: null})), // res: null | perfect | good | miss
      combo: 0, maxCombo: 0, score: 0, perfect: 0, good: 0, miss: 0, strays: 0, lastPress: [-9, -9, -9],
    };
  }

  // Player pressed `lane` at chart time t (offset already applied by the caller).
  function press(st, lane, t) {
    if (t - st.lastPress[lane] < MIN_GAP) return {kind: 'ignored'};
    st.lastPress[lane] = t;
    const D = DIFFS[st.diff];
    let best = null, bd = Infinity;
    for (const n of st.notes) {
      if (n.res || n.lane !== lane) continue;
      const d = Math.abs(n.t - t);
      if (d <= D.good && d < bd) { best = n; bd = d; }
    }
    if (!best) { st.strays++; st.combo = 0; return {kind: 'stray', lane}; }
    const kind = judge(bd, st.diff);
    best.res = kind; st[kind]++;
    st.combo++; if (st.combo > st.maxCombo) st.maxCombo = st.combo;
    const mult = multiplier(st.combo), points = BASE[kind] * mult;
    st.score += points;
    return {kind, note: best, combo: st.combo, mult, points, early: t < best.t, milestone: MILESTONES.includes(st.combo) ? st.combo : 0};
  }

  // Mark notes whose window has passed as missed. Returns the notes newly missed.
  function update(st, t) {
    const D = DIFFS[st.diff], out = [];
    for (const n of st.notes) if (!n.res && t > n.t + D.good + GRACE) { n.res = 'miss'; st.miss++; st.combo = 0; out.push(n); }
    return out;
  }

  function grade(acc) { return acc >= 95 ? 'S' : acc >= 85 ? 'A' : acc >= 70 ? 'B' : acc >= 50 ? 'C' : 'D'; }
  function summary(st) {
    const total = st.notes.length, denom = total + st.strays;
    const accuracy = denom ? Math.round((st.perfect + .6 * st.good) / denom * 1000) / 10 : 0;
    return {total, perfect: st.perfect, good: st.good, miss: st.miss, strays: st.strays, maxCombo: st.maxCombo, score: st.score, accuracy, grade: grade(accuracy)};
  }

  return {BPM, BEAT, STEP, BAR, BARS, LEAD_STEPS, SCALE, PROG, DIFFS, MIN_GAP, GRACE, BASE, MILESTONES, freq, rng, generateChart, judge, multiplier, newState, press, update, grade, summary};
})();
if (typeof module !== 'undefined') module.exports = Offbeat;
