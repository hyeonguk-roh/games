// Pegworks: an idle incremental built on a peg board. Pure rules + deterministic fixed-step physics, no DOM.
// You drop balls by hand (they pay more); droppers drop on their own; coins buy the board; Rebuild trades the
// run for stars, which raise all income forever and buy permanent upgrades and new mechanics.
(function (root) {
  const W = 400, H = 640, DT = 1 / 120;
  const BALL_R = 6, PEG_R = 4, BUMPER_R = 7;
  const GRAVITY = 900, REST_PEG = 0.55, REST_WALL = 0.5, MAX_SPEED = 900;
  const HAND_CD = 0.25;                 // hand drops: hard cap, hold == tap
  const DROP_Y = 34, SLOT_TOP = 548, BANK_Y = SLOT_TOP + 18;
  const SLOT_BASE = [6, 3, 2, 10, 2, 3, 6];
  const ROW0 = 116, ROW_GAP = 36, MAX_ROWS = 12, START_ROWS = 3;
  const MAX_BALLS = 90, MAX_DROPPERS = 12;
  const FRENZY_MULT = 7, FRENZY_TIME = 20;
  const PENT = [0, 2, 4, 7, 9], MAX_STEP = 10;
  const PORTALS = [{x: 30, y: 330, r: 13, tx: 360, ty: 90}, {x: 370, y: 330, r: 13, tx: 40, ty: 90}];

  // Coin upgrades. cost(level) = base * r^level. ms: every 25 levels doubles that upgrade's effect.
  const UP = {
    slot:   {name: 'Slot value',   base: 80,   r: 1.5, ms: true, desc: 'Every slot pays more.'},
    rows:   {name: 'Peg row',      base: 800,   r: 14,    max: MAX_ROWS - START_ROWS, desc: 'Another row of pegs: more hits on every ball.'},
    bounce: {name: 'Bounce',       base: 240,   r: 1.55, ms: true, desc: 'Each peg hit adds more to the ball multiplier.'},
    drop:   {name: 'Dropper',      base: 400,   r: 1.6, ms: true, desc: 'A dropper drops balls on its own. Past 12, droppers pay more instead.'},
    speed:  {name: 'Dropper speed', base: 2400, r: 2.2, max: 25, need: 'drop', desc: 'Droppers drop faster.'},
    cap:    {name: 'Bigger bar',   base: 300,  r: 3,    max: 10, desc: 'Your drop bar holds 10 more balls.'},
    rech:   {name: 'Faster refill', base: 1500, r: 7,   max: 4,  desc: 'Your drop bar refills 20% faster.'},
    gold:   {name: 'Gold pegs',    base: 4e4,  r: 8,   max: 12, desc: 'Two more pegs turn gold. Each gold hit multiplies a ball by 1.25.'},
    split:  {name: 'Splitter',     base: 8e5,   r: 25,   max: 5,  desc: 'Your hand-dropped balls split on every 3rd peg (+1 ball per level).'},
    bump:   {name: 'Bumpers',      base: 1.6e7,   r: 12,   max: 8,  desc: 'Two pegs become bumpers: they kick hard and multiply the ball by 1.5.'},
    hole:   {name: 'Black hole',   base: 8e8,   r: 40,  max: 4,  desc: 'A black hole pulls balls in. Touching it is worth 5 hits.'},
    magnet: {name: 'Centre magnet', base: 8e10,  r: 50,  max: 3,  desc: 'Falling balls drift toward the x10 slot.'},
    encore: {name: 'Encore',       base: 8e6,   r: 15,   max: 5,  star: 'u_encore', desc: 'A ball that lands with enough hits drops again for free.'},
    portal: {name: 'Portals',      base: 8e8,   r: 40,  max: 3,  star: 'u_portal', desc: 'Two portals throw balls back to the top (+3 hits per level).'},
  };
  const UP_IDS = Object.keys(UP);

  // Star shop: permanent. Stars are never lost: each star ever earned also adds +10% to all income.
  const STAR = {
    hand:     {name: 'Steady hand',   costs: [2, 5, 12, 30, 75], desc: 'Hand-dropped balls pay +1x more (start: x3).'},
    head:     {name: 'Head start',    costs: [3, 10, 30, 90], desc: 'Every rebuild starts with one more peg row.'},
    nap:      {name: 'Long nap',      costs: [2, 6, 18, 50], desc: 'Away earnings: cap +2 h and +15% of the rate.'},
    luck:     {name: 'Lucky streak',  costs: [4, 12, 35], desc: 'Frenzy balls come 25% more often.'},
    auto:     {name: 'Autobuy',       costs: [8], desc: 'Buys Slot value and Bounce for you when they are cheap.'},
    u_encore: {name: 'Unlock Encore', costs: [10], desc: 'Adds the Encore upgrade to the board.'},
    u_portal: {name: 'Unlock Portals', costs: [25], desc: 'Adds the Portals upgrade to the board.'},
  };
  const STAR_IDS = Object.keys(STAR);

  // Golden balls: the rare second currency. Earned from frenzy balls, missions and lucky hand balls.
  // Boosts are spent now; epic upgrades are permanent and survive rebuilds.
  const BOOST = {
    double: {name: 'Double time', cost: 25, secs: 600, desc: 'All income x2 for 10 minutes.'},
    over:   {name: 'Overdrive',   cost: 30, secs: 60,  desc: 'All income x10 for 60 seconds.'},
    refill: {name: 'Refill',      cost: 6,  secs: 30,  desc: 'Fill your drop bar, then 30 seconds of free drops.'},
    storm:  {name: 'Ball storm',  cost: 12, desc: '40 of your balls rain across the board.'},
    heat:   {name: 'Heat wave',   cost: 20, desc: 'Every peg on the board gains 2 levels.'},
  };
  const BOOST_IDS = Object.keys(BOOST);
  const EPIC = {
    ghand:  {name: 'Golden hand',     base: 10, r: 1.7, max: 8, desc: 'Your balls pay +25% per level.'},
    gdrop:  {name: 'Gilded droppers', base: 10, r: 1.7, max: 8, desc: 'Dropper balls pay +25% per level.'},
    gbar:   {name: 'Deep bar',        base: 8,  r: 1.8, max: 5, desc: 'Your drop bar holds 20 more.'},
    luck:   {name: 'Lucky streak',    base: 15, r: 1.8, max: 6, desc: '+0.5% chance a hand ball is a lucky golden ball.'},
    long:   {name: 'Long frenzy',     base: 12, r: 1.7, max: 6, desc: 'Frenzies last 5 seconds longer.'},
    warm:   {name: 'Warm start',      base: 25, r: 2.2, max: 4, desc: 'After a rebuild, every peg starts one level hotter.'},
  };
  const EPIC_IDS = Object.keys(EPIC);
  const ek = (s, id) => Math.min(EPIC[id].max, s.ek[id] | 0);
  const epicCost = (s, id) => ek(s, id) >= EPIC[id].max ? undefined : Math.round(EPIC[id].base * Math.pow(EPIC[id].r, ek(s, id)));
  const luckChance = s => 0.01 + 0.005 * ek(s, 'luck');
  const frenzyTime = s => FRENZY_TIME + 5 * ek(s, 'long');
  const boostMult = s => (s.boosts.double > 0 ? 2 : 1) * (s.boosts.over > 0 ? 10 : 1);
  const freeDrops = s => s.frenzy > 0 || s.boosts.refill > 0;
  const starLv = (s, k) => Math.min(STAR[k].costs.length, s.sk[k] | 0);

  function rngNext(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // ---- economy ----
  const lv = (s, id) => s.lv[id] | 0;
  const msMult = n => Math.pow(2, Math.floor(n / 25));
  const unlockedUp = (s, id) => !UP[id].star || starLv(s, UP[id].star) > 0;
  const maxed = (s, id) => UP[id].max !== undefined && lv(s, id) >= UP[id].max;
  function cost(s, id, n = 1) { // total cost of the next n levels
    const u = UP[id], l = lv(s, id); n = Math.min(n, u.max !== undefined ? u.max - l : n);
    if (n <= 0) return Infinity;
    return Math.ceil(u.r === 1 ? u.base * n : u.base * Math.pow(u.r, l) * (Math.pow(u.r, n) - 1) / (u.r - 1));
  }
  function maxAfford(s, id) {
    const u = UP[id], l = lv(s, id), cap = u.max !== undefined ? u.max - l : 1e4;
    if (cap <= 0 || s.coins < cost(s, id)) return 0;
    let n = Math.floor(Math.log(s.coins * (u.r - 1) / (u.base * Math.pow(u.r, l)) + 1) / Math.log(u.r));
    n = Math.max(1, Math.min(cap, n));
    while (n > 1 && cost(s, id, n) > s.coins) n--;
    return n;
  }
  // Visible when unlocked by stars, its prerequisite is owned, and the player has seen a third of its price.
  const visible = (s, id) => unlockedUp(s, id) && (!UP[id].need || lv(s, UP[id].need) > 0) && (id === 'slot' || lv(s, id) > 0 || s.peak >= cost(s, id) / 3);
  function buy(s, id, n = 1) {
    if (!unlockedUp(s, id) || (UP[id].need && !lv(s, UP[id].need))) return null;
    n = Math.min(n, Math.max(0, (UP[id].max ?? 1e9) - lv(s, id)));
    const c = cost(s, id, n);
    if (!(n > 0) || c > s.coins) return null;
    const before = lv(s, id);
    s.coins -= c; s.lv[id] = before + n; track(s, 'buy', n);
    if (['rows', 'gold', 'bump', 'hole'].includes(id)) rebuild(s);
    if (id === 'drop' || id === 'speed') syncDroppers(s);
    const milestone = UP[id].ms && Math.floor(s.lv[id] / 25) > Math.floor(before / 25) ? msMult(s.lv[id]) : 0;
    return {id, n, cost: c, level: s.lv[id], milestone};
  }
  const rows = s => Math.min(MAX_ROWS, START_ROWS + lv(s, 'rows') + starLv(s, 'head'));
  const slotMult = s => (1 + 0.25 * lv(s, 'slot')) * msMult(lv(s, 'slot'));
  const slotValue = (s, i) => SLOT_BASE[i] * slotMult(s);
  const perPeg = s => (1 + 0.2 * lv(s, 'bounce')) * msMult(lv(s, 'bounce'));
  const handMult = s => 3 + starLv(s, 'hand');
  const autoMult = s => Math.max(1, lv(s, 'drop') / MAX_DROPPERS) * msMult(lv(s, 'drop'));
  const dropInterval = s => Math.max(0.5, 4 * Math.pow(0.9, lv(s, 'speed')));
  const globalMult = s => 1 + 0.1 * s.starsEver;
  const frenzyOn = s => s.frenzy > 0;
  // Drop bar (hand drops spend charge; it refills over time; frenzy refills it and makes drops free)
  const barCap = s => 30 + 10 * lv(s, 'cap') + 20 * ek(s, 'gbar');
  const barRate = s => 2 * Math.pow(1.2, lv(s, 'rech'));
  // Living pegs: every hit heats a peg; your own balls heat it 5x faster. Hotter pegs count for more.
  const PEG_MAX = 12;
  const pegLevel = xp => Math.min(PEG_MAX, Math.floor(Math.log2((xp || 0) / 20 + 1)));
  const pegXpFor = L => 20 * (Math.pow(2, L) - 1);
  const pegWeight = L => 1 + 0.15 * L;
  const ballMult = (s, b) => (1 + b.pts * perPeg(s)) * Math.pow(1.25, Math.min(b.gold, 10)) * Math.pow(1.5, Math.min(b.bump, 4));
  const REBUILD_AT = 2e8;
  const starsFor = run => run < REBUILD_AT ? 0 : Math.floor(10 * Math.cbrt(run / REBUILD_AT)); // 8x the earnings doubles the stars
  const encoreAt = s => Math.max(5, 14 - 2 * lv(s, 'encore'));
  const napCap = s => 7200 * (1 + starLv(s, 'nap'));
  const napRate = s => 0.5 + 0.15 * starLv(s, 'nap');
  const frenzyGap = (s, r) => (180 + 240 * r) / (1 + 0.25 * starLv(s, 'luck'));

  // ---- board ----
  function rebuild(s) {
    const R = rows(s), pegs = [];
    for (let r = 0; r < R; r++) {
      const y = ROW0 + r * ROW_GAP, odd = r % 2, n = odd ? 8 : 9, x0 = odd ? 46 : 24;
      for (let i = 0; i < n; i++) { const key = r * 9 + i; pegs.push({x: x0 + i * 44, y, r: PEG_R, g: false, b: false, h: false, key, lv: pegLevel(s.pegXp[key])}); }
    }
    // Specials come from one fixed shuffled order so buying more never moves the old ones.
    const order = s.order.filter(k => pegs.some(p => p.key === k)), byKey = new Map(pegs.map(p => [p.key, p]));
    let k = 0;
    for (let i = 0; i < 2 * lv(s, 'gold') && k < order.length; i++) byKey.get(order[k++]).g = true;
    for (let i = 0; i < 2 * lv(s, 'bump') && k < order.length; i++) { const p = byKey.get(order[k++]); p.b = true; p.r = BUMPER_R; }
    const mids = order.slice(k).filter(q => { const p = byKey.get(q); return p.y > 180 && p.x > 60 && p.x < 340; });
    for (let i = 0; i < lv(s, 'hole') && i < mids.length; i++) byKey.get(mids[i]).h = true;
    const e = SLOT_BASE.map((_, i) => i * W / 7).concat([W]);
    for (let i = 1; i < 7; i++) pegs.push({x: e[i], y: SLOT_TOP, r: 3, div: true, g: false, b: false, h: false});
    s.pegs = pegs; s.edges = e;
  }
  const slotAt = (s, x) => Math.max(0, Math.min(6, Math.floor(x / (W / 7))));
  function syncDroppers(s) {
    const n = Math.min(MAX_DROPPERS, lv(s, 'drop'));
    while (s.droppers.length < n) s.droppers.push({t: dropInterval(s) * rngNext(s)});
    s.droppers.length = n;
    s.droppers.forEach((d, i) => { d.x = W * (i + 0.5) / n; });
  }

  function newGame(seed) {
    const s = {seed: (seed | 0) || 1, time: 0, coins: 0, run: 0, life: 0, peak: 0, lv: {}, sk: {}, stars: 0, starsEver: 0, rebuilds: 0,
      balls: [], nextId: 1, cool: 0, droppers: [], frenzy: 0, nextFrenzy: 90, rate: 0, rateAcc: 0, rateT: 0, runTime: 0,
      charge: 30, pegXp: {}, missions: [], mDone: 0, inc: 0, incAcc: 0, gb: 0, gbEver: 0, ek: {}, boosts: {}, storm: 0};
    s.order = Array.from({length: MAX_ROWS * 9}, (_, i) => i);
    for (let i = s.order.length - 1; i > 0; i--) { const j = Math.floor(rngNext(s) * (i + 1)); [s.order[i], s.order[j]] = [s.order[j], s.order[i]]; }
    rebuild(s); refillMissions(s);
    return s;
  }
  const SAVE_KEYS = ['seed', 'time', 'coins', 'run', 'life', 'peak', 'lv', 'sk', 'stars', 'starsEver', 'rebuilds', 'frenzy', 'nextFrenzy', 'rate', 'order', 'runTime', 'charge', 'pegXp', 'missions', 'mDone', 'inc', 'gb', 'gbEver', 'ek', 'boosts', 'storm'];
  const save = s => JSON.parse(JSON.stringify(Object.fromEntries(SAVE_KEYS.map(k => [k, s[k]]))));
  function load(data) {
    const s = newGame(1);
    if (data && typeof data === 'object') for (const k of SAVE_KEYS) if (data[k] !== undefined) s[k] = data[k];
    rebuild(s); syncDroppers(s); refillMissions(s);
    return s;
  }

  // ---- balls ----
  function newBall(s, x, kind) {
    return {id: s.nextId++, x: x + (rngNext(s) - 0.5) * 0.6, y: DROP_Y, vx: (rngNext(s) - 0.5) * 6, vy: 0,
      kind, hits: 0, pts: 0, gold: 0, bump: 0, since: 0, age: 0, stall: 0, lastPeg: -1, lastT: -1, ports: 0, x0: x};
  }
  const handBall = (s, x) => { const b = newBall(s, x, 'hand'); if (rngNext(s) < luckChance(s)) b.lucky = true; return b; };
  // kind: 'hand' (you), 'auto' (dropper), 'frenzy' (the golden ball), 'free' (split/encore: pays like auto)
  function drop(s, x) {
    if (s.cool > 0 || s.balls.length >= MAX_BALLS || (!freeDrops(s) && s.charge < 1)) return null;
    if (!freeDrops(s)) s.charge -= 1;
    track(s, 'hand', 1);
    x = Math.max(BALL_R + 4, Math.min(W - BALL_R - 4, x));
    const b = handBall(s, x); s.balls.push(b); s.cool = HAND_CD;
    return b;
  }
  function payFor(s, b, slot) {
    const who = b.kind === 'hand' ? handMult(s) * (1 + 0.25 * ek(s, 'ghand')) : b.kind === 'frenzy' ? handMult(s) * 3 : autoMult(s) * (1 + 0.25 * ek(s, 'gdrop'));
    return slotValue(s, slot) * ballMult(s, b) * who * globalMult(s) * (frenzyOn(s) ? FRENZY_MULT : 1) * boostMult(s);
  }
  function earn(s, v, auto) {
    s.coins += v; s.run += v; s.life += v; s.incAcc += v; if (s.coins > s.peak) s.peak = s.coins;
    track(s, 'earn', v);
    if (auto) s.rateAcc += v / boostMult(s) / (frenzyOn(s) ? FRENZY_MULT : 1); // away pay never counts boosts
  }

  // One fixed 1/120 s tick. Events: peg, split, spawn, portal, bank, frenzy, frenzyEnd, auto (autobuy)
  function step(s) {
    const ev = [];
    s.time += DT; s.runTime += DT;
    if (s.cool > 0) s.cool = Math.max(0, s.cool - DT);
    if (s.frenzy > 0 && (s.frenzy -= DT) <= 0) { s.frenzy = 0; ev.push({t: 'frenzyEnd'}); }
    // income rate (auto balls only, no frenzy): smoothed per 5 s window, used for away earnings
    if ((s.rateT += DT) >= 5) { const r = s.rateAcc / s.rateT, i = s.incAcc / s.rateT; s.rate = s.rate ? s.rate * 0.7 + r * 0.3 : r; s.inc = s.inc ? s.inc * 0.7 + i * 0.3 : i; s.rateAcc = 0; s.incAcc = 0; s.rateT = 0; }
    s.charge = freeDrops(s) ? barCap(s) : Math.min(barCap(s), s.charge + barRate(s) * DT);
    for (const k in s.boosts) if (s.boosts[k] > 0 && (s.boosts[k] -= DT) <= 0) { s.boosts[k] = 0; ev.push({t: 'boostEnd', id: k}); }
    if (s.storm > 0 && Math.floor(s.time * 10) !== Math.floor((s.time - DT) * 10) && s.balls.length < MAX_BALLS) { s.storm--; s.balls.push(handBall(s, 20 + rngNext(s) * (W - 40))); }
    for (const m of s.done || []) ev.push(m); s.done = [];
    for (let i = 0; i < s.missions.length; i++) if (s.missions[i].id === 'wait' && (s.missions[i].wait -= DT) <= 0) { s.missions[i] = {id: 'x'}; s.missions[i] = newMission(s); ev.push({t: 'newMission'}); }
    const room = () => s.balls.length + born.length < MAX_BALLS;
    const born = [];
    const iv = dropInterval(s);
    for (const d of s.droppers) if ((d.t -= DT) <= 0) { d.t += iv; if (room()) born.push(newBall(s, d.x, 'auto')); }
    if ((s.nextFrenzy -= DT) <= 0) { s.nextFrenzy = frenzyGap(s, rngNext(s)); if (room()) { const b = newBall(s, 60 + rngNext(s) * 280, 'frenzy'); born.push(b); ev.push({t: 'frenzyBall', ball: b.id, x: b.x}); } }
    if (starLv(s, 'auto') && Math.floor(s.time * 2) !== Math.floor((s.time - DT) * 2)) for (const id of ['slot', 'bounce']) { // twice a second
      let n = maxAfford(s, id); while (n > 0 && cost(s, id, n) * 10 > s.coins) n--; // spend at most a tenth
      if (n) { const r = buy(s, id, n); if (r) ev.push(Object.assign({t: 'auto'}, r)); }
    }
    const keep = [];
    const hit = (b, n, ex, w = 1) => { b.hits += n; b.pts += n * w; if (b.kind === 'hand' || b.kind === 'frenzy') track(s, 'hits', b.hits, true); ev.push(Object.assign({t: 'peg', ball: b.id, kind: b.kind, hits: b.hits, step: Math.min(MAX_STEP, b.hits - 1), mult: ballMult(s, b)}, ex)); };
    for (const b of s.balls) {
      b.age += DT; b.vy += GRAVITY * DT;
      if (lv(s, 'magnet') && b.y > 250 && b.y < SLOT_TOP) b.vx += (W / 2 - b.x) * 0.55 * lv(s, 'magnet') * DT;
      for (const p of s.pegs) if (p.h) { const dx = p.x - b.x, dy = p.y - b.y, d2 = dx * dx + dy * dy; if (d2 < 8100 && d2 > 1) { const k = 2600 / Math.max(d2, 400) / Math.sqrt(d2); b.vx += dx * k * 100 * DT; b.vy += dy * k * 100 * DT; } }
      b.x += b.vx * DT; b.y += b.vy * DT;
      if (b.x < BALL_R) { b.x = BALL_R; if (b.vx < 0) b.vx = -b.vx * REST_WALL; }
      else if (b.x > W - BALL_R) { b.x = W - BALL_R; if (b.vx > 0) b.vx = -b.vx * REST_WALL; }
      if (b.y > SLOT_TOP) { const i = slotAt(s, b.x), lo = s.edges[i] + BALL_R, hi = s.edges[i + 1] - BALL_R; if (b.x < lo) { b.x = lo; b.vx = Math.abs(b.vx) * 0.3; } else if (b.x > hi) { b.x = hi; b.vx = -Math.abs(b.vx) * 0.3; } }
      if (lv(s, 'portal') && b.ports < 2) for (const q of PORTALS) if ((b.x - q.x) ** 2 + (b.y - q.y) ** 2 < (q.r + BALL_R) ** 2) {
        b.ports++; ev.push({t: 'portal', ball: b.id, x: q.x, y: q.y, tx: q.tx, ty: q.ty});
        b.x = q.tx; b.y = q.ty; b.vx = (q.tx < W / 2 ? 1 : -1) * 50; b.vy = 0; hit(b, 3 * lv(s, 'portal'), {x: q.tx, y: q.ty, portal: true}); break;
      }
      for (let i = 0; i < s.pegs.length; i++) {
        const p = s.pegs[i], rs = BALL_R + p.r, dy = b.y - p.y;
        if (dy >= rs || dy <= -rs) continue;
        const dx = b.x - p.x, d2 = dx * dx + dy * dy;
        if (d2 >= rs * rs) continue;
        const d = Math.sqrt(d2) || 0.0001, nx = dx / d, ny = dy / d;
        b.x = p.x + nx * rs; b.y = p.y + ny * rs;
        const vn = b.vx * nx + b.vy * ny;
        if (vn >= 0) continue;
        b.vx -= (1 + REST_PEG) * vn * nx; b.vy -= (1 + REST_PEG) * vn * ny;
        b.vx += (rngNext(s) - 0.5) * 10;
        if (p.b) { const v2 = b.vx * nx + b.vy * ny; if (v2 < 340) { b.vx += (340 - v2) * nx; b.vy += (340 - v2) * ny; } }
        if (-vn > 25 && (b.lastPeg !== i || s.time - b.lastT > 0.15) && !p.div) {
          b.lastPeg = i; b.lastT = s.time;
          if (p.g) b.gold++;
          if (p.b) b.bump++;
          const xp = (s.pegXp[p.key] || 0) + (b.kind === 'hand' || b.kind === 'frenzy' ? 5 : 1); s.pegXp[p.key] = xp;
          const nl = pegLevel(xp); if (nl > p.lv) { p.lv = nl; track(s, 'pegup', 1); ev.push({t: 'pegUp', peg: i, x: p.x, y: p.y, level: nl, mine: b.kind === 'hand'}); }
          if (p.g) track(s, 'gold', 1);
          hit(b, p.h ? 5 : 1, {peg: i, x: p.x, y: p.y, gold: p.g, bumper: p.b, hole: p.h, plv: p.lv}, pegWeight(p.lv));
          if (b.kind === 'hand' && lv(s, 'split') && ++b.since >= 3) {
            b.since = 0; let made = 0; const sp = Math.max(60, Math.hypot(b.vx, b.vy));
            for (let j = 0; j < lv(s, 'split') && room(); j++) {
              const a = Math.atan2(b.vy, b.vx) + (j % 2 ? 1 : -1) * (0.5 + 0.35 * Math.floor(j / 2));
              const c = newBall(s, b.x, 'free'); Object.assign(c, {y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, lastPeg: i, lastT: s.time}); born.push(c); made++;
            }
            if (made) ev.push({t: 'split', ball: b.id, x: b.x, y: b.y, into: made + 1});
          }
        }
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
      if (sp < 20) b.stall += DT; else b.stall = 0;
      if (b.stall > 0.4 || b.age > 25) { b.vx += (rngNext(s) < 0.5 ? -1 : 1) * (50 + rngNext(s) * 30); b.stall = 0; if (b.age > 25) b.vy += 200; }
      if (b.y > BANK_Y) {
        const slot = slotAt(s, b.x), payout = payFor(s, b, slot);
        earn(s, payout, b.kind === 'auto' || b.kind === 'free');
        if (slot === 3) track(s, 'slot10', 1);
        track(s, 'mult', ballMult(s, b), true);
        ev.push({t: 'bank', ball: b.id, kind: b.kind, lucky: !!b.lucky, slot, payout, mult: ballMult(s, b), hits: b.hits, x: b.x, y: SLOT_TOP});
        if (b.kind === 'frenzy') { s.frenzy = frenzyTime(s); ev.push({t: 'frenzy', mult: FRENZY_MULT, time: frenzyTime(s)}); getGb(s, 3, 'frenzy', ev); }
        if (b.lucky) getGb(s, 1, 'lucky', ev, b.x);
        if (lv(s, 'encore') && !b.encored && b.hits >= encoreAt(s) && room()) { const c = newBall(s, b.x0, 'free'); c.encored = true; born.push(c); ev.push({t: 'spawn', ball: b.id, x: b.x0, y: DROP_Y}); }
      } else keep.push(b);
    }
    s.balls = keep.concat(born);
    return ev;
  }

  function getGb(s, n, why, ev, x) { s.gb += n; s.gbEver += n; if (ev) ev.push({t: 'gb', n, why, x}); }
  // Away earnings: the dropper rate times part of the time away, capped. Nothing is ever lost.
  function away(s, secs) {
    secs = Math.max(0, Math.min(secs, napCap(s)));
    const v = s.rate * secs * napRate(s);
    if (v > 0) earn(s, v, false);
    s.charge = Math.min(barCap(s), s.charge + barRate(s) * secs);
    return {coins: v, secs};
  }

  // Rebuild: trade this run for stars. Upgrades reset; stars, star shop and the +5% per star stay.
  function rebuildGame(s) {
    const got = starsFor(s.run);
    if (got < 1) return 0;
    s.stars += got; s.starsEver += got; s.rebuilds++;
    s.coins = 0; s.run = 0; s.peak = 0; s.lv = {}; s.balls = []; s.frenzy = 0; s.rate = 0; s.rateAcc = 0; s.rateT = 0; s.runTime = 0;
    s.pegXp = {}; if (ek(s, 'warm')) for (let k = 0; k < MAX_ROWS * 9; k++) s.pegXp[k] = pegXpFor(ek(s, 'warm'));
    s.inc = 0; s.incAcc = 0; s.charge = barCap(s); s.missions = []; s.boosts = {}; s.storm = 0;
    rebuild(s); syncDroppers(s); refillMissions(s);
    return got;
  }
  const starCost = (s, k) => STAR[k].costs[starLv(s, k)]; // undefined when maxed
  function buyStar(s, k) {
    const c = starCost(s, k);
    if (c === undefined || s.stars < c) return false;
    s.stars -= c; s.sk[k] = starLv(s, k) + 1;
    rebuild(s);
    return true;
  }

  function buyBoost(s, id) {
    const B = BOOST[id]; if (!B || s.gb < B.cost) return false;
    s.gb -= B.cost;
    if (id === 'refill') { s.charge = barCap(s); s.boosts.refill = (s.boosts.refill || 0) + B.secs; }
    else if (id === 'storm') s.storm += 40;
    else if (id === 'heat') { for (const p of s.pegs) if (p.key !== undefined) { const L = Math.min(PEG_MAX, p.lv + 2); s.pegXp[p.key] = Math.max(s.pegXp[p.key] || 0, pegXpFor(L)); p.lv = pegLevel(s.pegXp[p.key]); } }
    else s.boosts[id] = (s.boosts[id] || 0) + B.secs; // buying again extends it
    return true;
  }
  function buyEpic(s, id) {
    const c = epicCost(s, id); if (c === undefined || s.gb < c) return false;
    s.gb -= c; s.ek[id] = ek(s, id) + 1; return true;
  }

  // ---- missions: three short goals at a time; each pays a burst of coins, every 5th also pays stars ----
  const nice = v => { const e = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))); return Math.max(1, Math.ceil(v / e) * e); };
  const MISSIONS = {
    wait:   {text: () => '', need: () => Infinity, when: () => false},
    // Needs scale with how many balls you put through per second, so each one takes a few minutes.
    slot10: {text: n => 'Land ' + n + ' balls in the x10 slot', need: s => nice(Math.max(20, ballsPerSec(s) * 200 / 7))},
    hand:   {text: n => 'Drop ' + n + ' balls by hand', need: s => nice(barRate(s) * 180)},
    pegup:  {text: n => 'Level up pegs ' + n + ' times', need: (s, k) => 12 + 4 * k},
    hits:   {text: n => 'Get one of your balls to ' + n + ' hits', need: s => rows(s) + 4, peak: true},
    earn:   {text: n => 'Earn ' + fmtShort(n) + ' balls', need: s => nice(Math.max(1000, s.inc * 300))},
    gold:   {text: n => 'Hit gold pegs ' + n + ' times', need: s => nice(Math.max(40, ballsPerSec(s) * 60)), when: s => lv(s, 'gold') > 0},
    mult:   {text: n => 'Land a ball worth x' + fmtShort(n), need: s => nice(Math.max(5, (1 + (rows(s) + 1) * perPeg(s)) * 3)), peak: true},
  };
  const ballsPerSec = s => barRate(s) + Math.min(MAX_DROPPERS, lv(s, 'drop')) / dropInterval(s);
  function newMission(s) {
    const taken = s.missions.map(m => m.id), k = s.mDone;
    const pool = Object.keys(MISSIONS).filter(id => id !== 'wait').filter(id => !taken.includes(id) && (!MISSIONS[id].when || MISSIONS[id].when(s)));
    const id = pool[Math.floor(rngNext(s) * pool.length)];
    const need = MISSIONS[id].need(s, k);
    const gb = (k + 1) % 8 === 0 ? 5 : 1;
    return {id, need, have: 0, text: MISSIONS[id].text(need), secs: 20 + 5 * Math.min(k, 4), gb};
  }
  const MISSION_WAIT = 90;
  function refillMissions(s) { while (s.missions.length < 3) s.missions.push(newMission(s)); }
  // Progress: counters add up; 'peak' missions track the best single value.
  function track(s, id, v, peak) {
    if (!s.missions) return;
    for (let i = 0; i < s.missions.length; i++) {
      const m = s.missions[i]; if (m.id !== id || id === 'wait') continue;
      m.have = MISSIONS[id].peak ? Math.max(m.have, v) : m.have + v;
      if (m.have >= m.need) {
        const coins = Math.max(100, s.inc * m.secs); s.mDone++;
        s.coins += coins; s.run += coins; s.life += coins; if (s.coins > s.peak) s.peak = s.coins;
        const gb = m.gb || 1; s.gb += gb; s.gbEver += gb;
        (s.done = s.done || []).push({t: 'mission', text: m.text, coins, gb});
        s.missions.splice(i, 1, {id: 'wait', wait: MISSION_WAIT}); return;
      }
    }
  }
  function fmtShort(v) { const S = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc']; if (v < 1000) return String(Math.round(v)); const e = Math.min(S.length - 1, Math.floor(Math.log10(v) / 3)); return +(v / Math.pow(1000, e)).toPrecision(3) + ' ' + S[e]; }

  // Exact effect text of an upgrade at level n (for now -> next on the buttons).
  function upText(s, id, n) {
    const t = {
      slot: () => 'x10 slot pays ' + fmtNum(10 * (1 + 0.25 * n) * msMult(n)),
      rows: () => Math.min(MAX_ROWS, START_ROWS + n + starLv(s, 'head')) + ' rows',
      bounce: () => '+' + fmtNum((1 + 0.2 * n) * msMult(n)) + ' per peg',
      drop: () => n <= MAX_DROPPERS ? n + ' dropper' + (n === 1 ? '' : 's') : '12 droppers, pay x' + fmtNum(n / 12 * msMult(n)),
      speed: () => 'every ' + Math.max(0.5, 4 * Math.pow(0.9, n)).toFixed(2) + ' s',
      gold: () => 2 * n + ' gold pegs',
      cap: () => (30 + 10 * n) + ' balls',
      rech: () => (2 * Math.pow(1.2, n)).toFixed(1) + ' balls/s',
      split: () => n ? '+' + n + ' ball' + (n > 1 ? 's' : '') + ' every 3rd peg' : 'off',
      bump: () => 2 * n + ' bumpers',
      hole: () => n + ' black hole' + (n === 1 ? '' : 's'),
      magnet: () => n ? 'pull ' + n : 'off',
      encore: () => n ? 'at ' + Math.max(5, 14 - 2 * n) + '+ hits' : 'off',
      portal: () => n ? '+' + 3 * n + ' hits' : 'off',
    }[id];
    return t();
  }
  function fmtNum(v) { return v >= 100 ? String(Math.round(v)) : String(Math.round(v * 100) / 100); }
  const pitchFreq = (step, base = 330) => { step = Math.max(0, Math.min(MAX_STEP, step)); return base * Math.pow(2, (12 * Math.floor(step / 5) + PENT[step % 5]) / 12); };

  const api = {W, H, DT, BALL_R, SLOT_TOP, DROP_Y, MAX_BALLS, MAX_DROPPERS, FRENZY_MULT, FRENZY_TIME, PORTALS, REBUILD_AT, UP, UP_IDS, STAR, STAR_IDS,
    newGame, save, load, drop, step, away, buy, cost, maxAfford, visible, maxed, unlockedUp, rebuildGame, buyStar, starCost, starLv, starsFor,
    BOOST, BOOST_IDS, EPIC, EPIC_IDS, ek, epicCost, buyBoost, buyEpic, luckChance, boostMult, frenzyTime, barCap, barRate, pegLevel, pegXpFor, pegWeight, PEG_MAX, MISSIONS, MISSION_WAIT, track, slotValue, slotMult, perPeg, handMult, autoMult, dropInterval, globalMult, rows, ballMult, upText, napCap, napRate, pitchFreq, rngNext, lv};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pegworks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
