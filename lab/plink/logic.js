// Plink: pure rules + deterministic fixed-step physics. No DOM. Works in browser (global Plink) and node.
(function (root) {
  const W = 400, H = 640, DT = 1 / 120;
  const BALL_R = 6, PEG_R = 4, BUMPER_R = 8;
  const GRAVITY = 900, REST_PEG = 0.55, REST_WALL = 0.5, MAX_SPEED = 900;
  const DROP_CD = 0.25;            // seconds of sim time between drops, hard cap
  const DROP_Y = 34, SLOT_TOP = 548, BANK_Y = SLOT_TOP + 18;
  const SLOT_VALUES = [6, 3, 2, 10, 2, 3, 6];
  const BALLS_PER_ROUND = 10, ROUNDS = 3;
  const TARGETS = [300, 780, 1400];  // cumulative score needed at the end of each round
  const PENT = [0, 2, 4, 7, 9];     // pentatonic ladder (semitones within an octave)
  const MAX_STEP = 10;              // 2 octaves
  const MAX_LIFE = 30;

  const PERKS = {
    bounce: {id: 'bounce', name: '+1 per bounce', desc: 'Every peg hit adds 1 more to the ball multiplier.', stack: true},
    bumpers: {id: 'bumpers', name: 'Bumper row', desc: 'A row of bouncy bumpers above the slots. They kick hard.', stack: false},
    wide: {id: 'wide', name: 'Wider centre slot', desc: 'The x10 centre slot grows by half.', stack: false},
    extra: {id: 'extra', name: '+2 balls a round', desc: 'Every round gives you two more balls.', stack: true},
  };
  const PERK_IDS = Object.keys(PERKS);

  function rngNext(s) { // mulberry32 on s.seed (state lives in the game object, so runs are reproducible)
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function slotEdges(wide) {
    const w = SLOT_VALUES.map((_, i) => (wide && i === 3 ? 1.5 : 1));
    const tot = w.reduce((a, b) => a + b, 0), e = [0];
    w.forEach(x => e.push(e[e.length - 1] + x * W / tot));
    e[e.length - 1] = W;
    return e;
  }
  function slotAt(edges, x) {
    for (let i = 0; i < edges.length - 1; i++) if (x < edges[i + 1]) return i;
    return edges.length - 2;
  }

  function buildPegs(perks) {
    const pegs = [];
    for (let row = 0; row < 9; row++) {
      const y = 130 + row * 42, odd = row % 2;
      const n = odd ? 8 : 9, x0 = odd ? 46 : 24;
      for (let i = 0; i < n; i++) pegs.push({x: x0 + i * 44, y, r: PEG_R, b: false});
    }
    const edges = slotEdges(perks.wide > 0);
    for (let i = 1; i < edges.length - 1; i++) pegs.push({x: edges[i], y: SLOT_TOP, r: 3, b: false}); // divider tops
    if (perks.bumpers > 0) for (let i = 0; i < edges.length - 1; i++) pegs.push({x: (edges[i] + edges[i + 1]) / 2, y: 506, r: BUMPER_R, b: true});
    return pegs;
  }

  function newGame(seed) {
    const s = {
      seed: (seed | 0) || 1, time: 0, cool: 0, round: 0, phase: 'play', score: 0,
      perks: {bounce: 0, bumpers: 0, wide: 0, extra: 0}, offer: null,
      balls: [], nextId: 1, ballsLeft: BALLS_PER_ROUND, dropped: 0, roundScore: 0, banked: 0,
    };
    s.edges = slotEdges(false); s.pegs = buildPegs(s.perks);
    return s;
  }
  const ballsPerRound = s => BALLS_PER_ROUND + 2 * s.perks.extra;
  const target = s => TARGETS[Math.min(s.round, ROUNDS - 1)];
  const multOf = (s, hits) => 1 + hits * (1 + s.perks.bounce);
  const stepOf = hits => Math.max(0, Math.min(MAX_STEP, hits - 1));
  function pitchSemis(step) { step = Math.max(0, Math.min(MAX_STEP, step)); return 12 * Math.floor(step / 5) + PENT[step % 5]; }
  function pitchFreq(step, base = 330) { return base * Math.pow(2, pitchSemis(step) / 12); }
  // Juice tier of a payout: 0 tick .. 4 climax.
  function payoutTier(p) { return p < 20 ? 0 : p < 60 ? 1 : p < 140 ? 2 : p < 280 ? 3 : 4; }

  // Returns the new ball, or null when the cap / phase / supply says no. Extra attempts are simply ignored.
  function drop(s, x) {
    if (s.phase !== 'play' || s.ballsLeft <= 0 || s.cool > 0) return null;
    x = Math.max(BALL_R + 4, Math.min(W - BALL_R - 4, x));
    const b = {id: s.nextId++, x: x + (rngNext(s) - 0.5) * 0.6, y: DROP_Y, vx: (rngNext(s) - 0.5) * 6, vy: 0, hits: 0, age: 0, stall: 0, lastPeg: -1, lastT: -1};
    s.balls.push(b); s.ballsLeft--; s.dropped++; s.cool = DROP_CD;
    return b;
  }

  // One fixed 1/120 s tick. Returns events: {t:'drop'|'peg'|'wall'|'bank'|'round'|'end', ...}
  function step(s) {
    const ev = [];
    s.time += DT;
    if (s.cool > 0) s.cool = Math.max(0, s.cool - DT);
    const keep = [];
    for (const b of s.balls) {
      b.age += DT;
      b.vy += GRAVITY * DT;
      b.x += b.vx * DT; b.y += b.vy * DT;
      if (b.x < BALL_R) { b.x = BALL_R; if (b.vx < 0) { b.vx = -b.vx * REST_WALL; ev.push({t: 'wall', ball: b.id, x: b.x, y: b.y}); } }
      else if (b.x > W - BALL_R) { b.x = W - BALL_R; if (b.vx > 0) { b.vx = -b.vx * REST_WALL; ev.push({t: 'wall', ball: b.id, x: b.x, y: b.y}); } }
      if (b.y > SLOT_TOP) { // slot dividers act as walls
        const i = slotAt(s.edges, b.x), lo = s.edges[i] + BALL_R, hi = s.edges[i + 1] - BALL_R;
        if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * 0.3; } else if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * 0.3; }
      }
      for (let i = 0; i < s.pegs.length; i++) {
        const p = s.pegs[i], rs = BALL_R + p.r, dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 >= rs * rs) continue;
        const d = Math.sqrt(d2) || 0.0001, nx = dx / d, ny = dy / d;
        b.x = p.x + nx * rs; b.y = p.y + ny * rs;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + REST_PEG) * vn * nx; b.vy -= (1 + REST_PEG) * vn * ny;
          b.vx += (rngNext(s) - 0.5) * 10; // tiny deterministic nudge
          if (p.b) { const v2 = b.vx * nx + b.vy * ny; if (v2 < 360) { b.vx += (360 - v2) * nx; b.vy += (360 - v2) * ny; } }
          if (-vn > 25 && (b.lastPeg !== i || s.time - b.lastT > 0.15)) {
            b.hits++; b.lastPeg = i; b.lastT = s.time;
            ev.push({t: 'peg', ball: b.id, peg: i, x: p.x, y: p.y, bumper: p.b, hits: b.hits, step: stepOf(b.hits), mult: multOf(s, b.hits)});
          }
        }
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
      if (sp < 20) b.stall += DT; else b.stall = 0;
      if (b.stall > 0.4 || b.age > MAX_LIFE) { b.vx += (rngNext(s) < 0.5 ? -1 : 1) * (50 + rngNext(s) * 30); b.stall = 0; if (b.age > MAX_LIFE) b.vy += 200; }
      if (b.y > BANK_Y) {
        const slot = slotAt(s.edges, b.x), value = SLOT_VALUES[slot], mult = multOf(s, b.hits), payout = value * mult;
        s.score += payout; s.roundScore += payout; s.banked++;
        ev.push({t: 'bank', ball: b.id, slot, value, mult, payout, hits: b.hits, x: b.x, y: SLOT_TOP, tier: payoutTier(payout)});
      } else keep.push(b);
    }
    s.balls = keep;
    if (s.phase === 'play' && s.ballsLeft === 0 && s.balls.length === 0) ev.push(endRound(s));
    return ev;
  }

  function pickOffer(s) {
    const pool = PERK_IDS.filter(id => PERKS[id].stack || s.perks[id] === 0);
    const out = [];
    while (out.length < 2 && pool.length) out.push(pool.splice(Math.floor(rngNext(s) * pool.length), 1)[0]);
    return out;
  }
  function endRound(s) {
    const reached = s.score >= target(s), last = s.round >= ROUNDS - 1;
    if (!reached) { s.phase = 'over'; return {t: 'end', won: false, score: s.score}; }
    if (last) { s.phase = 'won'; return {t: 'end', won: true, score: s.score}; }
    s.phase = 'perk'; s.offer = pickOffer(s);
    return {t: 'round', round: s.round, score: s.score, offer: s.offer};
  }
  function choosePerk(s, id) {
    if (s.phase !== 'perk' || !s.offer || !s.offer.includes(id)) return false;
    s.perks[id]++;
    if (id === 'bumpers' || id === 'wide') { s.pegs = buildPegs(s.perks); s.edges = slotEdges(s.perks.wide > 0); }
    s.round++; s.phase = 'play'; s.offer = null; s.ballsLeft = ballsPerRound(s); s.roundScore = 0; s.cool = 0;
    return true;
  }

  const api = {W, H, DT, BALL_R, PEG_R, DROP_CD, SLOT_TOP, SLOT_VALUES, BALLS_PER_ROUND, ROUNDS, TARGETS, PERKS, MAX_STEP,
    newGame, drop, step, choosePerk, slotEdges, slotAt, buildPegs, multOf, stepOf, pitchSemis, pitchFreq, payoutTier, target, ballsPerRound, rngNext};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plink = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
