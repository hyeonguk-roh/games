// Plink: pure rules + deterministic fixed-step physics. No DOM. Works in browser (global Plink) and node.
// Endless: every round has its own goal, goals grow each round, perks stack (some multiply) to keep up.
(function (root) {
  const W = 400, H = 640, DT = 1 / 120;
  const BALL_R = 6, PEG_R = 4, BUMPER_R = 8;
  const GRAVITY = 900, REST_PEG = 0.55, REST_WALL = 0.5, MAX_SPEED = 900;
  const DROP_CD = 0.25;            // seconds of sim time between drops, hard cap
  const DROP_Y = 34, SLOT_TOP = 548, BANK_Y = SLOT_TOP + 18;
  const SLOT_VALUES = [6, 3, 2, 10, 2, 3, 6];
  const BALLS_PER_ROUND = 10, GRID_PEGS = 77, MAX_BALLS = 60;
  const PENT = [0, 2, 4, 7, 9];     // pentatonic ladder (semitones within an octave)
  const MAX_STEP = 10;              // 2 octaves
  const MAX_LIFE = 30;

  const PERKS = {
    bounce:   {id: 'bounce',   name: '+1 per bounce',      desc: 'Every peg hit adds 1 more to the ball multiplier.', stack: true},
    extra:    {id: 'extra',    name: '+2 balls a round',   desc: 'Every round gives you two more balls.', stack: true},
    gold:     {id: 'gold',     name: 'Gold pegs',          desc: 'Three pegs turn gold. Each gold peg a ball hits multiplies it by 1.5.', stack: true},
    slots:    {id: 'slots',    name: 'Richer slots',       desc: 'Every slot pays 40% more.', stack: true},
    split:    {id: 'split',    name: 'Splitter',           desc: 'The ball you drop splits on every 3rd peg it hits. Each stack adds a ball per split.', stack: true},
    finale:   {id: 'finale',   name: 'Grand finale',       desc: 'The last ball of each round pays x3.', stack: true},
    bumpers:  {id: 'bumpers',  name: 'Bumper row',         desc: 'A row of bouncy bumpers above the slots. They kick hard.', stack: false},
    wide:     {id: 'wide',     name: 'Wider centre slot',  desc: 'The x10 centre slot grows by half.', stack: false},
    magnet:   {id: 'magnet',   name: 'Centre magnet',      desc: 'Falling balls drift gently toward the x10 slot.', stack: false},
    overflow: {id: 'overflow', name: 'Overflow',           desc: 'Score past a round\'s goal carries into the next round.', stack: false},
  };
  const PERK_IDS = Object.keys(PERKS);

  // Meta progression: stars earned per run buy permanent upgrades and unlock perks.
  const META = {
    balls:  {name: 'Deeper bag',     desc: '+1 ball every round.', costs: [3, 7, 12]},
    start:  {name: 'Head start',     desc: 'Begin each run with a free random perk.', costs: [5, 12]},
    reroll: {name: 'Reroll',         desc: 'Reroll the perk choices once per run.', costs: [4, 9, 15]},
    second: {name: 'Second chance',  desc: 'Once per run, miss a goal by under 25% and keep going.', costs: [10]},
    u_split:    {name: 'Unlock Splitter',      desc: 'Adds Splitter to the perk pool.', costs: [4], unlocks: 'split'},
    u_finale:   {name: 'Unlock Grand finale',  desc: 'Adds Grand finale to the perk pool.', costs: [6], unlocks: 'finale'},
    u_magnet:   {name: 'Unlock Centre magnet', desc: 'Adds Centre magnet to the perk pool.', costs: [6], unlocks: 'magnet'},
    u_overflow: {name: 'Unlock Overflow',      desc: 'Adds Overflow to the perk pool.', costs: [8], unlocks: 'overflow'},
  };
  const META_IDS = Object.keys(META);
  const LOCKED = META_IDS.filter(k => META[k].unlocks).map(k => META[k].unlocks);
  const metaLevel = (meta, k) => Math.min(META[k].costs.length, Math.max(0, (meta && meta[k]) | 0));
  const metaCost = (meta, k) => META[k].costs[metaLevel(meta, k)]; // undefined when maxed
  function buy(meta, stars, k) { // pure: returns {meta, stars} or null
    const c = metaCost(meta, k);
    if (c === undefined || stars < c) return null;
    return {meta: Object.assign({}, meta, {[k]: metaLevel(meta, k) + 1}), stars: stars - c};
  }
  const starsFor = s => s.round + Math.floor(s.round / 5) * 2; // rounds cleared, plus a bonus every 5
  const unlocked = (s, id) => !LOCKED.includes(id) || metaLevel(s.meta, 'u_' + id) > 0;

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

  function buildPegs(perks, goldOrder) {
    const pegs = [];
    for (let row = 0; row < 9; row++) {
      const y = 130 + row * 42, odd = row % 2;
      const n = odd ? 8 : 9, x0 = odd ? 46 : 24;
      for (let i = 0; i < n; i++) pegs.push({x: x0 + i * 44, y, r: PEG_R, b: false, g: false});
    }
    if (goldOrder) for (const i of goldOrder.slice(0, Math.min(GRID_PEGS, 3 * perks.gold))) pegs[i].g = true;
    const edges = slotEdges(perks.wide > 0);
    for (let i = 1; i < edges.length - 1; i++) pegs.push({x: edges[i], y: SLOT_TOP, r: 3, b: false, g: false}); // divider tops
    if (perks.bumpers > 0) for (let i = 0; i < edges.length - 1; i++) pegs.push({x: (edges[i] + edges[i + 1]) / 2, y: 506, r: BUMPER_R, b: true, g: false});
    return pegs;
  }

  function newGame(seed, meta) {
    const s = {
      seed: (seed | 0) || 1, time: 0, cool: 0, round: 0, phase: 'play', score: 0,
      perks: Object.fromEntries(PERK_IDS.map(k => [k, 0])), offer: null,
      balls: [], nextId: 1, ballsLeft: BALLS_PER_ROUND, dropped: 0, roundScore: 0, banked: 0, carry: 0,
    };
    const order = Array.from({length: GRID_PEGS}, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rngNext(s) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    s.goldOrder = order;
    s.meta = Object.assign({}, meta || {}); s.rerolls = metaLevel(s.meta, 'reroll'); s.second = metaLevel(s.meta, 'second'); s.startPerks = [];
    for (let i = 0; i < metaLevel(s.meta, 'start'); i++) { const id = pickOffer(s)[0]; s.perks[id]++; s.startPerks.push(id); }
    s.ballsLeft = ballsPerRound(s);
    s.edges = slotEdges(s.perks.wide > 0); s.pegs = buildPegs(s.perks, s.goldOrder);
    return s;
  }
  const ballsPerRound = s => BALLS_PER_ROUND + 2 * s.perks.extra + metaLevel(s.meta, 'balls');
  const target = s => Math.round(260 * Math.pow(1.42, s.round) * Math.pow(1.006, s.round * s.round) / 10) * 10; // goal for this round alone
  const multOf = (s, hits, gold = 0) => (1 + hits * (1 + s.perks.bounce)) * Math.pow(1.5, Math.min(gold, 12));
  const slotValue = (s, i) => Math.round(SLOT_VALUES[i] * Math.pow(1.4, s.perks.slots));
  const stepOf = hits => Math.max(0, Math.min(MAX_STEP, hits - 1));
  function pitchSemis(step) { step = Math.max(0, Math.min(MAX_STEP, step)); return 12 * Math.floor(step / 5) + PENT[step % 5]; }
  function pitchFreq(step, base = 330) { return base * Math.pow(2, pitchSemis(step) / 12); }
  // Juice tier of a payout, relative to the round's goal so late rounds still climax: 0 tick .. 4 climax.
  function payoutTier(p, goal = 300) { const r = p / goal; return r < .066 ? 0 : r < .2 ? 1 : r < .46 ? 2 : r < .93 ? 3 : 4; }

  function newBall(s, x, y, vx, vy, from) {
    return {id: s.nextId++, x, y, vx, vy, hits: from ? from.hits : 0, gold: from ? from.gold : 0, finale: from ? from.finale : false,
      since: 0, age: 0, stall: 0, lastPeg: from ? from.lastPeg : -1, lastT: from ? from.lastT : -1};
  }
  // Returns the new ball, or null when the cap / phase / supply says no. Extra attempts are simply ignored.
  function drop(s, x) {
    if (s.phase !== 'play' || s.ballsLeft <= 0 || s.cool > 0) return null;
    x = Math.max(BALL_R + 4, Math.min(W - BALL_R - 4, x));
    const b = newBall(s, x + (rngNext(s) - 0.5) * 0.6, DROP_Y, (rngNext(s) - 0.5) * 6, 0);
    s.balls.push(b); s.ballsLeft--; s.dropped++; s.cool = DROP_CD;
    if (s.ballsLeft === 0 && s.perks.finale) b.finale = true;
    return b;
  }

  // One fixed 1/120 s tick. Returns events: {t:'peg'|'wall'|'split'|'bank'|'round'|'end', ...}
  function step(s) {
    const ev = [];
    s.time += DT;
    if (s.cool > 0) s.cool = Math.max(0, s.cool - DT);
    const keep = [], born = [];
    for (const b of s.balls) {
      b.age += DT;
      b.vy += GRAVITY * DT;
      if (s.perks.magnet && b.y > 200 && b.y < SLOT_TOP) b.vx += (W / 2 - b.x) * 1.1 * DT;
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
            b.hits++; b.lastPeg = i; b.lastT = s.time; if (p.g) b.gold++;
            ev.push({t: 'peg', ball: b.id, peg: i, x: p.x, y: p.y, bumper: p.b, gold: p.g, hits: b.hits, step: stepOf(b.hits), mult: multOf(s, b.hits, b.gold) * (b.finale ? finaleMult(s.perks.finale) : 1), finale: b.finale});
            // Splitter: the ball you dropped splits on every 3rd peg it hits. Balls it makes never split.
            if (s.perks.split && !b.child && ++b.since >= 3) {
              b.since = 0; let made = 0;
              const n = s.perks.split, sp = Math.max(60, Math.hypot(b.vx, b.vy));
              for (let j = 0; j < n && s.balls.length + born.length < MAX_BALLS; j++) {
                const a = Math.atan2(b.vy, b.vx) + (j % 2 ? 1 : -1) * (0.5 + 0.35 * Math.floor(j / 2));
                { const c = newBall(s, b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp, b); c.hits = 0; c.gold = 0; c.child = true; born.push(c); } made++; // new balls start at x1
              }
              if (made) ev.push({t: 'split', ball: b.id, x: b.x, y: b.y, into: made + 1});
            }
          }
        }
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
      if (sp < 20) b.stall += DT; else b.stall = 0;
      if (b.stall > 0.4 || b.age > MAX_LIFE) { b.vx += (rngNext(s) < 0.5 ? -1 : 1) * (50 + rngNext(s) * 30); b.stall = 0; if (b.age > MAX_LIFE) b.vy += 200; }
      if (b.y > BANK_Y) {
        const slot = slotAt(s.edges, b.x), value = slotValue(s, slot), mult = multOf(s, b.hits, b.gold) * (b.finale ? finaleMult(s.perks.finale) : 1), payout = Math.round(value * mult);
        s.score += payout; s.roundScore += payout; s.banked++;
        ev.push({t: 'bank', ball: b.id, slot, value, mult, payout, hits: b.hits, finale: b.finale, x: b.x, y: SLOT_TOP, tier: payoutTier(payout, target(s))});
      } else keep.push(b);
    }
    s.balls = keep.concat(born);
    if (s.phase === 'play' && s.ballsLeft === 0 && s.balls.length === 0) ev.push(endRound(s));
    return ev;
  }

  function pickOffer(s) {
    const pool = PERK_IDS.filter(id => unlocked(s, id) && (PERKS[id].stack || s.perks[id] === 0));
    const out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rngNext(s) * pool.length), 1)[0]);
    return out;
  }
  function endRound(s) {
    const goal = target(s);
    let saved = false;
    if (s.roundScore < goal) {
      if (s.second > 0 && s.roundScore >= goal * 0.75) { s.second--; saved = true; }
      else { s.phase = 'over'; return {t: 'end', won: false, score: s.score, round: s.round, roundScore: s.roundScore, goal, stars: starsFor(s)}; }
    }
    s.carry = s.perks.overflow ? Math.max(0, s.roundScore - goal) : 0;
    s.phase = 'perk'; s.offer = pickOffer(s);
    return {t: 'round', round: s.round, score: s.score, roundScore: s.roundScore, goal, offer: s.offer, saved};
  }
  const finaleMult = n => Math.pow(3, n);
  // The exact effect of perk `id` at stack level n (n = 0 means not owned).
  function perkValue(s, id, n) {
    switch (id) {
      case 'bounce': return '+' + (1 + n) + ' per peg';
      case 'extra': return (BALLS_PER_ROUND + 2 * n + metaLevel(s.meta, 'balls')) + ' balls a round';
      case 'gold': return Math.min(GRID_PEGS, 3 * n) + ' gold pegs (x1.5 each)';
      case 'slots': return 'centre slot x' + Math.round(SLOT_VALUES[3] * Math.pow(1.4, n));
      case 'split': return n ? 'dropped ball, every 3rd peg: +' + n + (n > 1 ? ' balls' : ' ball') : 'no splits';
      case 'finale': return n ? 'last ball x' + finaleMult(n) : 'off';
      default: return n ? 'on' : 'off';
    }
  }
  const perkNowNext = (s, id) => [perkValue(s, id, s.perks[id]), perkValue(s, id, s.perks[id] + 1)];
  function reroll(s) {
    if (s.phase !== 'perk' || s.rerolls <= 0) return false;
    s.rerolls--; const old = s.offer; let next = pickOffer(s), k = 0;
    while (next.every(id => old.includes(id)) && k++ < 8) next = pickOffer(s);
    s.offer = next; return true;
  }
  function choosePerk(s, id) {
    if (s.phase !== 'perk' || !s.offer || !s.offer.includes(id)) return false;
    s.perks[id]++;
    s.pegs = buildPegs(s.perks, s.goldOrder); s.edges = slotEdges(s.perks.wide > 0);
    s.round++; s.phase = 'play'; s.offer = null; s.ballsLeft = ballsPerRound(s); s.roundScore = s.carry; s.carry = 0; s.cool = 0;
    return true;
  }

  const api = {W, H, DT, BALL_R, PEG_R, DROP_CD, SLOT_TOP, SLOT_VALUES, BALLS_PER_ROUND, PERKS, MAX_STEP, MAX_BALLS,
    perkValue, perkNowNext, finaleMult, META, META_IDS, LOCKED, metaLevel, metaCost, buy, starsFor, reroll,
    newGame, drop, step, choosePerk, slotEdges, slotAt, buildPegs, multOf, slotValue, stepOf, pitchSemis, pitchFreq, payoutTier, target, ballsPerRound, rngNext};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plink = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
