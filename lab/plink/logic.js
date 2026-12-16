// Plink: pure rules + deterministic fixed-step physics. No DOM. Works in browser (global Plink) and node.
// Endless: every round has its own goal, goals grow each round, perks stack to keep up.
// Between runs: stars buy upgrades, perk unlocks, ball types and boards; ascension levels add twists.
(function (root) {
  const W = 400, H = 640, DT = 1 / 120;
  const BALL_R = 6, PEG_R = 4, BUMPER_R = 8;
  const GRAVITY = 900, REST_PEG = 0.55, REST_WALL = 0.5, MAX_SPEED = 900;
  const DROP_CD = 0.25;            // seconds of sim time between drops, hard cap
  const DROP_Y = 34, SLOT_TOP = 548, BANK_Y = SLOT_TOP + 18;
  const SLOT_VALUES = [6, 3, 2, 10, 2, 3, 6];
  const BALLS_PER_ROUND = 10, MAX_BALLS = 60;
  const PENT = [0, 2, 4, 7, 9];     // pentatonic ladder (semitones within an octave)
  const MAX_STEP = 10;              // 2 octaves
  const MAX_LIFE = 30;

  const PERKS = {
    bounce:   {id: 'bounce',   name: '+1 per bounce',      desc: 'Every peg hit adds 1 more to the ball multiplier.', stack: true},
    extra:    {id: 'extra',    name: '+2 balls a round',   desc: 'Every round gives you two more balls.', stack: true},
    gold:     {id: 'gold',     name: 'Gold pegs',          desc: 'Three pegs turn gold. Each gold peg a ball hits multiplies it by 1.5.', stack: true},
    slots:    {id: 'slots',    name: 'Richer slots',       desc: 'Every slot pays 40% more.', stack: true},
    split:    {id: 'split',    name: 'Splitter',           desc: 'The ball you drop splits on every 3rd peg it hits. Each stack adds a ball per split.', stack: true},
    finale:   {id: 'finale',   name: 'Grand finale',       desc: 'The last ball of each round pays x3 (x6, x9, ... as it stacks).', stack: true},
    bumpers:  {id: 'bumpers',  name: 'Bumper row',         desc: 'A row of bouncy bumpers above the slots. They kick hard.', stack: false},
    wide:     {id: 'wide',     name: 'Wider centre slot',  desc: 'The x10 centre slot grows by half.', stack: false},
    magnet:   {id: 'magnet',   name: 'Centre magnet',      desc: 'Falling balls drift gently toward the x10 slot.', stack: false},
    overflow: {id: 'overflow', name: 'Overflow',           desc: 'Score past a round\'s goal carries into the next round.', stack: false},
    goldrush: {id: 'goldrush', name: 'Gold rush',          desc: 'A dropped ball that hits a gold peg spawns a free ball there.', stack: true, needs: 'gold'},
    combo:    {id: 'combo',    name: 'Combo',              desc: 'Landing in the same slot as the last ball pays +50% per ball in the streak.', stack: true},
    charge:   {id: 'charge',   name: 'Bumper charge',      desc: 'Each bumper hit multiplies the ball by 1.5.', stack: true, needs: 'bumpers'},
    hole:     {id: 'hole',     name: 'Black hole',         desc: 'A peg becomes a black hole: it pulls balls in, and touching it adds +5 hits.', stack: true},
    encore:   {id: 'encore',   name: 'Encore',             desc: 'A ball that lands with 12+ hits drops again from the top for free.', stack: true},
    rebound:  {id: 'rebound',  name: 'Rebound',            desc: 'Bouncing off a side wall counts as a peg hit.', stack: true},
  };
  const PERK_IDS = Object.keys(PERKS);

  // Ball types change how the ball moves and pays. Chosen before a run.
  const BALLS = {
    standard: {name: 'Standard', desc: 'The ball you know.', r: 6, grav: 1, rest: REST_PEG, wall: REST_WALL, hitsPer: 1, pay: 1, ballsMod: 0, ghost: 0},
    heavy:    {name: 'Heavy',    desc: 'Big and fast. Every peg counts twice, but 3 fewer balls a round.', r: 8.5, grav: 1.25, rest: .45, wall: .4, hitsPer: 2, pay: 1, ballsMod: -3, ghost: 0},
    ghost:    {name: 'Ghost',    desc: 'Slips through a third of the pegs it touches. Slots pay double.', r: 6, grav: 1, rest: REST_PEG, wall: REST_WALL, hitsPer: 1, pay: 2, ballsMod: 0, ghost: .34},
    bouncy:   {name: 'Bouncy',   desc: 'Springy: far more bounces, but slots pay 30% less.', r: 6, grav: .95, rest: .82, wall: .85, hitsPer: 1, pay: .7, ballsMod: 0, ghost: 0},
    magnetic: {name: 'Magnetic', desc: 'Pulled toward gold pegs. Every run starts with Gold pegs.', r: 6, grav: 1, rest: REST_PEG, wall: REST_WALL, hitsPer: 1, pay: 1, ballsMod: 0, ghost: 0, seeks: true},
  };
  const BOARDS = {
    classic: {name: 'Classic', desc: 'Nine rows of pegs.'},
    dense:   {name: 'Dense',   desc: 'Eleven tight rows: more hits, less control.'},
    spinner: {name: 'Spinner', desc: 'Two spinning rings of pegs in the middle.'},
    portals: {name: 'Portals', desc: 'Two portals throw balls back up the other side (+2 hits each).'},
  };

  // Ascension: each level adds its twist to all lower ones. Unlock the next by reaching round 20.
  const ASCENSION = [
    'Goals are 50% higher.',
    'Two fewer balls a round.',
    'Four cursed pegs: each one a ball touches cuts it by 30%.',
    'The outer slots pay half.',
    'Only two perk choices each round.',
    'Goals grow faster.',
    'No rerolls and no second chance.',
    'Eight cursed pegs.',
  ];
  const ascTwists = a => ASCENSION.slice(0, Math.min(a, ASCENSION.length)).concat(a > ASCENSION.length ? ['Goals another 50% higher per level past ' + ASCENSION.length + '.'] : []);
  const ASC_ROUND = 20;

  // Meta progression: stars buy permanent upgrades, perk unlocks, balls and boards.
  const META = {
    balls:  {name: 'Deeper bag',     desc: '+1 ball every round.', costs: [3, 7, 12], group: 'Upgrades'},
    start:  {name: 'Head start',     desc: 'Begin each run with a free random perk.', costs: [5, 12], group: 'Upgrades'},
    reroll: {name: 'Reroll',         desc: 'Reroll the perk choices once per run.', costs: [4, 9, 15], group: 'Upgrades'},
    second: {name: 'Second chance',  desc: 'Once per run, miss a goal by under 25% and keep going.', costs: [10], group: 'Upgrades'},
    u_split:    {name: 'Splitter',      costs: [4], unlocks: 'split', group: 'Perks'},
    u_finale:   {name: 'Grand finale',  costs: [6], unlocks: 'finale', group: 'Perks'},
    u_magnet:   {name: 'Centre magnet', costs: [6], unlocks: 'magnet', group: 'Perks'},
    u_overflow: {name: 'Overflow',      costs: [8], unlocks: 'overflow', group: 'Perks'},
    u_combo:    {name: 'Combo',         costs: [8], unlocks: 'combo', group: 'Perks'},
    u_rebound:  {name: 'Rebound',       costs: [8], unlocks: 'rebound', group: 'Perks'},
    u_goldrush: {name: 'Gold rush',     costs: [10], unlocks: 'goldrush', group: 'Perks'},
    u_charge:   {name: 'Bumper charge', costs: [10], unlocks: 'charge', group: 'Perks'},
    u_encore:   {name: 'Encore',        costs: [12], unlocks: 'encore', group: 'Perks'},
    u_hole:     {name: 'Black hole',    costs: [12], unlocks: 'hole', group: 'Perks'},
    k_heavy:    {name: 'Heavy ball',    costs: [12], ball: 'heavy', group: 'Balls'},
    k_bouncy:   {name: 'Bouncy ball',   costs: [12], ball: 'bouncy', group: 'Balls'},
    k_ghost:    {name: 'Ghost ball',    costs: [15], ball: 'ghost', group: 'Balls'},
    k_magnetic: {name: 'Magnetic ball', costs: [20], ball: 'magnetic', group: 'Balls'},
    b_dense:    {name: 'Dense board',   costs: [10], board: 'dense', group: 'Boards'},
    b_spinner:  {name: 'Spinner board', costs: [15], board: 'spinner', group: 'Boards'},
    b_portals:  {name: 'Portals board', costs: [20], board: 'portals', group: 'Boards'},
  };
  for (const k in META) { const m = META[k]; if (!m.desc) m.desc = m.unlocks ? PERKS[m.unlocks].desc : m.ball ? BALLS[m.ball].desc : BOARDS[m.board].desc; }
  const META_IDS = Object.keys(META);
  const LOCKED = META_IDS.filter(k => META[k].unlocks).map(k => META[k].unlocks);
  const metaLevel = (meta, k) => Math.min(META[k].costs.length, Math.max(0, (meta && meta[k]) | 0));
  const metaCost = (meta, k) => META[k].costs[metaLevel(meta, k)]; // undefined when maxed
  function buy(meta, stars, k) { // pure: returns {meta, stars} or null
    const c = metaCost(meta, k);
    if (c === undefined || stars < c) return null;
    return {meta: Object.assign({}, meta, {[k]: metaLevel(meta, k) + 1}), stars: stars - c};
  }
  const ballOwned = (meta, id) => id === 'standard' || META_IDS.some(k => META[k].ball === id && metaLevel(meta, k));
  const boardOwned = (meta, id) => id === 'classic' || META_IDS.some(k => META[k].board === id && metaLevel(meta, k));
  const ascMax = meta => Math.max(0, (meta && meta.ascMax) | 0);
  const starsFor = s => Math.round((s.round + Math.floor(s.round / 5) * 2) * (1 + 0.5 * (s.asc || 0))); // rounds cleared, bonus every 5, more per ascension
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

  // The board's own pegs (before gold, holes, curses, dividers and bumpers).
  function gridPegs(board) {
    const pegs = [], P = (x, y, r = PEG_R) => pegs.push({x, y, r, b: false, g: false, h: false, c: false});
    if (board === 'dense') {
      for (let row = 0; row < 11; row++) { const y = 122 + row * 35, odd = row % 2, n = odd ? 10 : 11, x0 = odd ? 38 : 20; for (let i = 0; i < n; i++) P(x0 + i * 36, y, 3.5); }
    } else {
      for (let row = 0; row < 9; row++) {
        if (board === 'spinner' && row >= 3 && row <= 5) continue;
        const y = 130 + row * 42, odd = row % 2, n = odd ? 8 : 9, x0 = odd ? 46 : 24;
        for (let i = 0; i < n; i++) {
          const x = x0 + i * 44;
          if (board === 'portals' && row === 4 && (x < 80 || x > 320)) continue;
          P(x, y);
        }
      }
      if (board === 'spinner') for (const [cx, dir] of [[112, 1], [288, -1]]) for (let i = 0; i < 8; i++) {
        P(cx, 0); Object.assign(pegs[pegs.length - 1], {spin: {cx, cy: 298, r: 56, a0: i * Math.PI / 4, w: 1.3 * dir}});
      }
    }
    return pegs;
  }
  const PORTALS = [{x: 52, y: 298, r: 15, tx: 330, ty: 100}, {x: 348, y: 298, r: 15, tx: 70, ty: 100}];

  function buildPegs(s) {
    const pegs = gridPegs(s.board), n = pegs.length, order = s.order;
    for (const i of order.slice(0, Math.min(n, 3 * s.perks.gold))) pegs[i].g = true;
    for (const i of order.slice(n - s.perks.hole, n)) if (!pegs[i].g) pegs[i].h = true;
    const curses = s.asc >= 8 ? 8 : s.asc >= 3 ? 4 : 0;
    for (const i of order.slice(n - s.perks.hole - curses, n - s.perks.hole)) if (!pegs[i].g && !pegs[i].h) pegs[i].c = true;
    const edges = slotEdges(s.perks.wide > 0);
    for (let i = 1; i < edges.length - 1; i++) pegs.push({x: edges[i], y: SLOT_TOP, r: 3, b: false, g: false, h: false, c: false, div: true}); // divider tops
    if (s.perks.bumpers > 0) for (let i = 0; i < edges.length - 1; i++) pegs.push({x: (edges[i] + edges[i + 1]) / 2, y: 506, r: BUMPER_R, b: true, g: false, h: false, c: false});
    placeSpinners(s, pegs);
    return pegs;
  }
  function placeSpinners(s, pegs) { for (const p of pegs) if (p.spin) { const a = p.spin.a0 + p.spin.w * s.time; p.x = p.spin.cx + Math.cos(a) * p.spin.r; p.y = p.spin.cy + Math.sin(a) * p.spin.r; } }
  function rebuild(s) { s.pegs = buildPegs(s); s.edges = slotEdges(s.perks.wide > 0); }

  function newGame(seed, meta, opts) {
    opts = opts || {};
    const s = {
      seed: (seed | 0) || 1, time: 0, cool: 0, round: 0, phase: 'play', score: 0,
      perks: Object.fromEntries(PERK_IDS.map(k => [k, 0])), offer: null,
      balls: [], nextId: 1, ballsLeft: BALLS_PER_ROUND, dropped: 0, roundScore: 0, banked: 0, carry: 0, streak: 0, lastSlot: -1,
    };
    s.meta = Object.assign({}, meta || {});
    s.asc = Math.max(0, Math.min(ascMax(s.meta), opts.asc | 0));
    s.ballType = BALLS[opts.ball] && ballOwned(s.meta, opts.ball) ? opts.ball : 'standard';
    s.board = BOARDS[opts.board] && boardOwned(s.meta, opts.board) ? opts.board : 'classic';
    const n = gridPegs(s.board).length, order = Array.from({length: n}, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rngNext(s) * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    s.order = s.goldOrder = order;
    const noHelp = s.asc >= 7;
    s.rerolls = noHelp ? 0 : metaLevel(s.meta, 'reroll'); s.second = noHelp ? 0 : metaLevel(s.meta, 'second'); s.startPerks = [];
    if (BALLS[s.ballType].seeks) s.perks.gold = 1;
    for (let i = 0; i < metaLevel(s.meta, 'start'); i++) { const id = pickOffer(s)[0]; s.perks[id]++; s.startPerks.push(id); }
    s.ballsLeft = ballsPerRound(s);
    rebuild(s);
    return s;
  }
  const ballsPerRound = s => Math.max(3, BALLS_PER_ROUND + 2 * s.perks.extra + metaLevel(s.meta, 'balls') + BALLS[s.ballType || 'standard'].ballsMod - (s.asc >= 2 ? 2 : 0));
  function target(s) {
    const r = s.round, a = s.asc || 0;
    let g = 260 * Math.pow(a >= 6 ? 1.5 : 1.42, r) * Math.pow(1.006, r * r);
    if (a >= 1) g *= 1.5;
    if (a > ASCENSION.length) g *= Math.pow(1.5, a - ASCENSION.length);
    return Math.round(g / 10) * 10; // goal for this round alone
  }
  const multOf = (s, hits, gold = 0) => (1 + hits * (1 + s.perks.bounce)) * Math.pow(1.5, Math.min(gold, 12));
  const finaleMult = n => 3 * n;
  // Everything a ball carries: hits, gold, bumpers, curses and the finale.
  const ballMult = (s, b) => multOf(s, b.hits, b.gold) * Math.pow(1 + 0.5 * s.perks.charge, Math.min(b.bump || 0, 8)) * Math.pow(0.7, b.curse || 0) * (b.finale ? finaleMult(s.perks.finale) : 1);
  const slotValue = (s, i) => Math.max(1, Math.round(SLOT_VALUES[i] * Math.pow(1.4, s.perks.slots) * (s.asc >= 4 && (i === 0 || i === SLOT_VALUES.length - 1) ? 0.5 : 1)));
  const stepOf = hits => Math.max(0, Math.min(MAX_STEP, hits - 1));
  function pitchSemis(step) { step = Math.max(0, Math.min(MAX_STEP, step)); return 12 * Math.floor(step / 5) + PENT[step % 5]; }
  function pitchFreq(step, base = 330) { return base * Math.pow(2, pitchSemis(step) / 12); }
  // Juice tier of a payout, relative to the round's goal so late rounds still climax: 0 tick .. 4 climax.
  function payoutTier(p, goal = 300) { const r = p / goal; return r < .066 ? 0 : r < .2 ? 1 : r < .46 ? 2 : r < .93 ? 3 : 4; }

  function newBall(s, x, y, vx, vy, from) {
    return {id: s.nextId++, x, y, vx, vy, r: BALLS[s.ballType || 'standard'].r, hits: from ? from.hits : 0, gold: from ? from.gold : 0, finale: from ? from.finale : false,
      since: 0, age: 0, stall: 0, lastPeg: from ? from.lastPeg : -1, lastT: from ? from.lastT : -1, x0: x, bump: 0, curse: 0, ports: 0};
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
  const freeBall = (s, x, y, vx, vy) => { const c = newBall(s, x, y, vx, vy); c.child = true; return c; };

  // One fixed 1/120 s tick. Returns events: {t:'peg'|'wall'|'split'|'spawn'|'portal'|'bank'|'round'|'end', ...}
  function step(s) {
    const ev = [], T = BALLS[s.ballType || 'standard'];
    s.time += DT;
    if (s.cool > 0) s.cool = Math.max(0, s.cool - DT);
    if (s.board === 'spinner') placeSpinners(s, s.pegs);
    const keep = [], born = [], room = () => s.balls.length + born.length < MAX_BALLS;
    const hit = (b, n, ex) => { // n hits land on ball b
      b.hits += n;
      ev.push(Object.assign({t: 'peg', ball: b.id, hits: b.hits, step: stepOf(b.hits), mult: ballMult(s, b), finale: b.finale}, ex));
    };
    for (const b of s.balls) {
      const R = b.r || BALL_R;
      b.age += DT;
      b.vy += GRAVITY * T.grav * DT;
      if (s.perks.magnet && b.y > 200 && b.y < SLOT_TOP) b.vx += (W / 2 - b.x) * 1.1 * DT;
      for (const p of s.pegs) {
        if (p.h) { const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy; if (d2 < 90 * 90 && d2 > 1) { const k = 26000 / Math.max(d2, 400); b.vx += dx * k * DT / Math.sqrt(d2) * 10; b.vy += dy * k * DT / Math.sqrt(d2) * 10; } }
        else if (T.seeks && p.g) { const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy; if (d2 < 100 * 100 && d2 > 1) { b.vx += dx / Math.sqrt(d2) * 500 * DT; b.vy += dy / Math.sqrt(d2) * 250 * DT; } }
      }
      b.x += b.vx * DT; b.y += b.vy * DT;
      let wall = false;
      if (b.x < R) { b.x = R; if (b.vx < 0) { b.vx = -b.vx * T.wall; wall = true; } }
      else if (b.x > W - R) { b.x = W - R; if (b.vx > 0) { b.vx = -b.vx * T.wall; wall = true; } }
      if (wall) {
        ev.push({t: 'wall', ball: b.id, x: b.x, y: b.y});
        if (s.perks.rebound && b.y < SLOT_TOP && s.time - (b.wallT || -1) > 0.15) { b.wallT = s.time; hit(b, s.perks.rebound * T.hitsPer, {x: b.x, y: b.y, wall: true}); }
      }
      if (b.y > SLOT_TOP) { // slot dividers act as walls
        const i = slotAt(s.edges, b.x), lo = s.edges[i] + R, hi = s.edges[i + 1] - R;
        if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * 0.3; } else if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * 0.3; }
      }
      if (s.board === 'portals' && b.ports < 3) for (const q of PORTALS) {
        if ((b.x - q.x) ** 2 + (b.y - q.y) ** 2 < (q.r + R) ** 2) {
          b.ports++; ev.push({t: 'portal', ball: b.id, x: q.x, y: q.y, tx: q.tx, ty: q.ty});
          b.x = q.tx; b.y = q.ty; b.vx = (q.tx < W / 2 ? 1 : -1) * 60; b.vy = 0; hit(b, 2 * T.hitsPer, {x: q.tx, y: q.ty, portal: true}); break;
        }
      }
      for (let i = 0; i < s.pegs.length; i++) {
        const p = s.pegs[i], rs = R + p.r, dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 >= rs * rs) continue;
        if (T.ghost && !p.div && !p.b && b.lastPeg !== i && b.ghostPeg !== i) { b.ghostPeg = i; b.ghostPass = rngNext(s) < T.ghost; }
        if (T.ghost && b.ghostPeg === i && b.ghostPass) continue; // slipped through this peg
        const d = Math.sqrt(d2) || 0.0001, nx = dx / d, ny = dy / d;
        b.x = p.x + nx * rs; b.y = p.y + ny * rs;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= (1 + T.rest) * vn * nx; b.vy -= (1 + T.rest) * vn * ny;
          b.vx += (rngNext(s) - 0.5) * 10; // tiny deterministic nudge
          if (p.b) { const v2 = b.vx * nx + b.vy * ny; if (v2 < 360) { b.vx += (360 - v2) * nx; b.vy += (360 - v2) * ny; } }
          if (-vn > 25 && (b.lastPeg !== i || s.time - b.lastT > 0.15)) {
            b.lastPeg = i; b.lastT = s.time;
            if (p.g) b.gold++;
            if (p.b) b.bump = (b.bump || 0) + 1;
            if (p.c) b.curse = (b.curse || 0) + 1;
            hit(b, (p.h ? 5 : 1) * T.hitsPer, {peg: i, x: p.x, y: p.y, bumper: p.b, gold: p.g, hole: p.h, curse: p.c});
            // Gold rush: a dropped ball hitting gold spawns free balls (x1) at the peg.
            if (p.g && s.perks.goldrush && !b.child) for (let j = 0; j < s.perks.goldrush && room(); j++) {
              const a = -Math.PI / 2 + (j % 2 ? 1 : -1) * (0.6 + 0.3 * j); born.push(freeBall(s, p.x, p.y - rs, Math.cos(a) * 220, Math.sin(a) * 220));
              ev.push({t: 'spawn', ball: b.id, x: p.x, y: p.y, why: 'gold'});
            }
            // Splitter: the ball you dropped splits on every 3rd peg it hits. Balls it makes never split.
            if (s.perks.split && !b.child && ++b.since >= 3) {
              b.since = 0; let made = 0;
              const n = s.perks.split, sp = Math.max(60, Math.hypot(b.vx, b.vy));
              for (let j = 0; j < n && room(); j++) {
                const a = Math.atan2(b.vy, b.vx) + (j % 2 ? 1 : -1) * (0.5 + 0.35 * Math.floor(j / 2));
                const c = newBall(s, b.x, b.y, Math.cos(a) * sp, Math.sin(a) * sp, b); c.hits = 0; c.gold = 0; c.bump = 0; c.curse = 0; c.finale = false; c.child = true; born.push(c); made++; // new balls start at x1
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
        const slot = slotAt(s.edges, b.x), value = slotValue(s, slot);
        s.streak = slot === s.lastSlot ? Math.min(10, s.streak + 1) : 0; s.lastSlot = slot;
        const combo = s.perks.combo ? 1 + 0.5 * s.perks.combo * s.streak : 1;
        const mult = ballMult(s, b) * T.pay * combo, payout = Math.round(value * mult);
        s.score += payout; s.roundScore += payout; s.banked++;
        ev.push({t: 'bank', ball: b.id, slot, value, mult, payout, hits: b.hits, finale: b.finale, streak: s.perks.combo ? s.streak : 0, x: b.x, y: SLOT_TOP, tier: payoutTier(payout, target(s))});
        // Encore: a big ball goes again from where you dropped it.
        if (s.perks.encore && !b.encored && b.hits >= Math.max(4, 12 - 2 * (s.perks.encore - 1)) && room()) {
          const c = freeBall(s, b.x0, DROP_Y, 0, 0); c.encored = true; born.push(c);
          ev.push({t: 'spawn', ball: b.id, x: b.x0, y: DROP_Y, why: 'encore'});
        }
      } else keep.push(b);
    }
    s.balls = keep.concat(born);
    if (s.phase === 'play' && s.ballsLeft === 0 && s.balls.length === 0) ev.push(endRound(s));
    return ev;
  }

  function pickOffer(s) {
    const pool = PERK_IDS.filter(id => unlocked(s, id) && (PERKS[id].stack || s.perks[id] === 0) && (!PERKS[id].needs || s.perks[PERKS[id].needs] > 0));
    const out = [], n = s.asc >= 5 ? 2 : 3;
    while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rngNext(s) * pool.length), 1)[0]);
    return out;
  }
  function endRound(s) {
    const goal = target(s);
    let saved = false;
    if (s.roundScore < goal) {
      if (s.second > 0 && s.roundScore >= goal * 0.75) { s.second--; saved = true; }
      else {
        s.phase = 'over';
        const ascUnlocked = s.round + 1 >= ASC_ROUND && s.asc + 1 > ascMax(s.meta) ? s.asc + 1 : 0;
        return {t: 'end', won: false, score: s.score, round: s.round, roundScore: s.roundScore, goal, stars: starsFor(s), ascUnlocked};
      }
    }
    s.carry = s.perks.overflow ? Math.max(0, s.roundScore - goal) : 0;
    s.phase = 'perk'; s.offer = pickOffer(s);
    return {t: 'round', round: s.round, score: s.score, roundScore: s.roundScore, goal, offer: s.offer, saved};
  }
  // The exact effect of perk `id` at stack level n (n = 0 means not owned).
  function perkValue(s, id, n) {
    switch (id) {
      case 'bounce': return '+' + (1 + n) + ' per peg';
      case 'extra': return (ballsPerRound(Object.assign({}, s, {perks: Object.assign({}, s.perks, {extra: n})}))) + ' balls a round';
      case 'gold': return 3 * n + ' gold pegs (x1.5 each)';
      case 'slots': return 'centre slot x' + Math.round(SLOT_VALUES[3] * Math.pow(1.4, n));
      case 'split': return n ? 'dropped ball, every 3rd peg: +' + n + (n > 1 ? ' balls' : ' ball') : 'no splits';
      case 'finale': return n ? 'last ball x' + finaleMult(n) : 'off';
      case 'goldrush': return n ? '+' + n + ' free ball' + (n > 1 ? 's' : '') + ' per gold hit' : 'off';
      case 'combo': return n ? '+' + 50 * n + '% per ball in a streak' : 'off';
      case 'charge': return n ? 'bumper hit x' + (1 + 0.5 * n) : 'off';
      case 'hole': return n + ' black hole' + (n === 1 ? '' : 's');
      case 'encore': return n ? 'encore at ' + Math.max(4, 12 - 2 * (n - 1)) + '+ hits' : 'off';
      case 'rebound': return n ? 'wall bounce = ' + n + ' hit' + (n > 1 ? 's' : '') : 'off';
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
    rebuild(s);
    s.round++; s.phase = 'play'; s.offer = null; s.ballsLeft = ballsPerRound(s); s.roundScore = s.carry; s.carry = 0; s.cool = 0; s.streak = 0; s.lastSlot = -1;
    return true;
  }

  const api = {W, H, DT, BALL_R, PEG_R, DROP_CD, SLOT_TOP, SLOT_VALUES, BALLS_PER_ROUND, PERKS, MAX_STEP, MAX_BALLS, BALLS, BOARDS, PORTALS, ASCENSION, ASC_ROUND,
    perkValue, perkNowNext, finaleMult, ballMult, META, META_IDS, LOCKED, metaLevel, metaCost, buy, starsFor, reroll, ballOwned, boardOwned, ascMax, ascTwists,
    newGame, drop, step, choosePerk, slotEdges, slotAt, buildPegs, multOf, slotValue, stepOf, pitchSemis, pitchFreq, payoutTier, target, ballsPerRound, rngNext};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plink = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
