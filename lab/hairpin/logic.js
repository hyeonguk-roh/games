// Hairpin: pure, deterministic, fixed-timestep rules. No DOM, no Math.random, no Date.
(function (root) {
  const C = {
    DT: 1 / 120,            // fixed timestep (s)
    SLOPE: 0.7,             // |dx/dy| of every diagonal (track and dot share it)
    SPEED0: 240, SPEED_MAX: 320, SPEED_RAMP: 0.0035, // forward px/s; +per px travelled
    HW0: 84, HW_MIN: 50, HW_NARROW: 0.0015, // half-width (px) and narrowing per px travelled
    DOT_R: 5,
    SEG_MIN: 150, SEG_MAX: 300, FIRST_SEG: 260,
    INPUT_GAP: 0.08,        // min seconds between accepted flips
    NEAR_FRAC: 0.22,        // gap <= NEAR_FRAC*halfwidth => near-miss
    WIDE_FRAC: 0.55,        // gap >= WIDE_FRAC*halfwidth => safe wide turn (resets streak)
    MILESTONE: 25,          // turns
    UNIT: 10,               // px per distance point
  };
  C.GAP_TICKS = Math.ceil(C.INPUT_GAP / C.DT - 1e-9);

  function rng(seed) { // mulberry32
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // Track = corners[i] = {y, x, dir}; segment i runs corner i -> i+1 with horizontal direction dir (+1/-1), alternating.
  function makeTrack(seed) {
    const r = rng(seed >>> 0 || 1);
    const t = { seed, r, corners: [{ y: 0, x: 0, dir: r() < 0.5 ? -1 : 1 }] };
    extend(t, 2000);
    return t;
  }
  function extend(t, uptoY) {
    let c = t.corners[t.corners.length - 1];
    while (c.y <= uptoY) {
      const len = t.corners.length === 1 ? C.FIRST_SEG : C.SEG_MIN + Math.floor(t.r() * (C.SEG_MAX - C.SEG_MIN + 1));
      c = { y: c.y + len, x: c.x + c.dir * C.SLOPE * len, dir: -c.dir };
      t.corners.push(c);
    }
  }
  function segIndex(t, y) { // index i with corners[i].y <= y < corners[i+1].y
    extend(t, y + 600);
    const cs = t.corners; let lo = 0, hi = cs.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cs[m].y <= y) lo = m; else hi = m - 1; }
    return lo;
  }
  function centerX(t, y) { const i = segIndex(t, y), c = t.corners[i]; return c.x + c.dir * C.SLOPE * (y - c.y); }
  function halfWidth(y) { return Math.max(C.HW_MIN, C.HW0 - C.HW_NARROW * Math.max(0, y)); }
  function speedAt(y) { return Math.min(C.SPEED_MAX, C.SPEED0 + C.SPEED_RAMP * Math.max(0, y)); }

  function newGame(seed) {
    const track = makeTrack(seed);
    return {
      seed, track, tick: 0, y: 0, x: 0, heading: track.corners[0].dir,
      alive: true, turns: 0, lastFlipTick: -1e9, streak: 0, bestStreak: 0, nearTotal: 0,
    };
  }
  const distance = s => Math.floor(s.y / C.UNIT);
  const offset = s => s.x - centerX(s.track, s.y);
  // Gap between dot edge and the nearest track edge (px). Negative = outside.
  const edgeGap = s => halfWidth(s.y) - Math.abs(offset(s)) - C.DOT_R;

  // Advance one fixed tick. `flip` = player requested a flip this tick. Returns list of events.
  function step(s, flip) {
    const ev = [];
    if (!s.alive) return ev;
    if (flip && s.tick - s.lastFlipTick >= C.GAP_TICKS) {
      const i = segIndex(s.track, s.y), seg = s.track.corners[i];
      const o = offset(s), hw = halfWidth(s.y), gap = hw - Math.abs(o) - C.DOT_R;
      const toward = (s.heading - seg.dir) * o > 0; // drifting toward the edge it is nearest
      const frac = gap / hw;
      s.heading = -s.heading; s.lastFlipTick = s.tick;
      if (toward && frac <= C.NEAR_FRAC && gap >= 0) {
        s.streak++; s.nearTotal++; if (s.streak > s.bestStreak) s.bestStreak = s.streak;
        ev.push({ type: 'close', tightness: Math.min(1, Math.max(0, 1 - frac / C.NEAR_FRAC)), streak: s.streak, gap });
      } else {
        if (frac >= C.WIDE_FRAC && s.streak > 0) { s.streak = 0; ev.push({ type: 'streakReset' }); }
        ev.push({ type: 'flip', gap });
      }
    }
    const v = speedAt(s.y), dy = v * C.DT;
    s.y += dy; s.x += s.heading * C.SLOPE * dy; s.tick++;
    const cs = s.track.corners; extend(s.track, s.y + 600);
    while (cs[s.turns + 1] && cs[s.turns + 1].y <= s.y) {
      s.turns++; ev.push({ type: 'turn', turns: s.turns });
      if (s.turns % C.MILESTONE === 0) ev.push({ type: 'milestone', turns: s.turns });
    }
    if (edgeGap(s) < 0) { s.alive = false; ev.push({ type: 'die', distance: distance(s), turns: s.turns }); }
    return ev;
  }

  // Reference bot for tests/tuning: flips once per corner, steering the offset back toward the centreline.
  // lagTicks > 0 = reacts late, < 0 = flips early. Returns policy(state) -> bool.
  function makeBot(lagTicks) {
    let done = 0, pending = -1;
    return function (s) {
      if (pending >= 0) { if (--pending < 0) { done++; return true; } return false; }
      const cs = s.track.corners, d = cs[done].dir, corner = cs[done + 1];
      const yf = corner.y - offset(s) * d / (2 * C.SLOPE);
      if (s.y + speedAt(s.y) * C.DT * (1 - Math.min(0, lagTicks)) >= yf) {
        if (lagTicks > 0) { pending = lagTicks - 1; return false; }
        done++; return true;
      }
      return false;
    };
  }

  function hash(s) { // compact fingerprint for determinism checks
    return [s.tick, s.y.toFixed(6), s.x.toFixed(6), s.heading, s.turns, s.streak, s.alive ? 1 : 0].join('|');
  }

  const L = { C, rng, makeTrack, extend, segIndex, centerX, halfWidth, speedAt, newGame, step, distance, offset, edgeGap, makeBot, hash };
  if (typeof module !== 'undefined') module.exports = L; else root.Hairpin = L;
})(typeof window !== 'undefined' ? window : globalThis);
