// Seam: pure rules. Works in the browser (global Seam) and in node (module.exports).
// A board hides cracks. Opening a safe tile shows two numbers:
//   n = cracks in the 4 tiles touching it (up, down, left, right)
//   s = cracks exactly two steps away along its row and column (the "seam", up to 4 tiles)
// Boards are generated so that, after the free opening, every safe tile can be deduced by logic.
(function (root) {
  const KK = typeof K !== 'undefined' ? K : require('../../kit/kit.js');

  const LEVELS = [{n: 5, c: 5}, {n: 6, c: 8}, {n: 6, c: 10}, {n: 7, c: 14}, {n: 7, c: 17}];
  const MAX_HEARTS = 5, START_HEARTS = 3, START_PEEKS = 1;
  const HID = 0, OPEN = 1, FLAG = 2, HIT = 3;
  const PERKS = {
    heart: {name: 'Mend', desc: '+1 heart'},
    peek: {name: 'Lantern', desc: '+2 peeks'},
    shield: {name: 'Brace', desc: 'The first mistake on each board is free'},
    scout: {name: 'Scout', desc: 'Each board starts with 2 extra safe tiles open'},
    windfall: {name: 'Windfall', desc: '+150 score'},
  };

  // ---------- geometry ----------
  const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const FAR = [[-2, 0], [2, 0], [0, -2], [0, 2]];
  const near = (n, r, c, d) => d.map(([a, b]) => [r + a, c + b]).filter(([y, x]) => y >= 0 && x >= 0 && y < n && x < n);
  const orth = (n, r, c) => near(n, r, c, ORTH);
  const seamCells = (n, r, c) => near(n, r, c, FAR);
  function clueOf(n, grid, r, c) {
    let a = 0, b = 0;
    for (const [y, x] of orth(n, r, c)) a += grid[y * n + x];
    for (const [y, x] of seamCells(n, r, c)) b += grid[y * n + x];
    return {n: a, s: b};
  }
  const clueAt = (board, r, c) => clueOf(board.n, board.grid, r, c);
  const levelCfg = i => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))];

  // ---------- solver ----------
  // st: -1 unknown, 0 opened safe, 1 known crack. cn/cs: clue arrays for opened tiles.
  function buildCons(n, st, cn, cs, total) {
    const cons = [], unk = []; let known = 0;
    for (let i = 0; i < n * n; i++) { if (st[i] === 1) known++; else if (st[i] === -1) unk.push(i); }
    for (let i = 0; i < n * n; i++) {
      if (st[i] !== 0) continue;
      const r = (i / n) | 0, c = i % n;
      for (const [list, target] of [[orth(n, r, c), cn[i]], [seamCells(n, r, c), cs[i]]]) {
        const v = []; let k = 0;
        for (const [y, x] of list) { const j = y * n + x; if (st[j] === -1) v.push(j); else if (st[j] === 1) k++; }
        if (v.length) cons.push({v, t: target - k});
      }
    }
    if (unk.length) cons.push({v: unk, t: total - known});
    return cons;
  }
  function propagate(cons, a) {
    let ch = true;
    while (ch) {
      ch = false;
      for (const q of cons) {
        let s = 0, u = 0;
        for (const v of q.v) { if (a[v] === 1) s++; else if (a[v] < 0) u++; }
        if (s > q.t || s + u < q.t) return false;
        if (u && (s === q.t || s + u === q.t)) {
          const val = s === q.t ? 0 : 1;
          for (const v of q.v) if (a[v] < 0) a[v] = val;
          ch = true;
        }
      }
    }
    return true;
  }
  // Is there an assignment consistent with all constraints? Over budget answers "yes" (conservative).
  function sat(cons, a, b) {
    if (--b.n < 0) return true;
    a = a.slice();
    if (!propagate(cons, a)) return false;
    let p = -1;
    for (const q of cons) { for (const v of q.v) if (a[v] < 0) { p = v; break; } if (p >= 0) break; }
    if (p < 0) return true;
    a[p] = 1; if (sat(cons, a, b)) return true;
    a[p] = 0; return sat(cons, a, b);
  }
  function deduce(n, st, cn, cs, total) {
    const N = n * n, cons = buildCons(n, st, cn, cs, total), a = new Int8Array(N).fill(-1);
    if (!propagate(cons, a)) return {safe: [], crack: []};
    let changed = true;
    while (changed) {
      changed = false;
      for (let v = 0; v < N; v++) {
        if (st[v] !== -1 || a[v] >= 0) continue;
        const t1 = a.slice(); t1[v] = 1;
        if (!sat(cons, t1, {n: 4000})) { a[v] = 0; propagate(cons, a); changed = true; continue; }
        const t0 = a.slice(); t0[v] = 0;
        if (!sat(cons, t0, {n: 4000})) { a[v] = 1; propagate(cons, a); changed = true; }
      }
    }
    const safe = [], crack = [];
    for (let v = 0; v < N; v++) if (st[v] === -1) { if (a[v] === 0) safe.push(v); else if (a[v] === 1) crack.push(v); }
    return {safe, crack};
  }

  // ---------- generation ----------
  // Opens (r,c) and floods through zero-n tiles. Returns the opened list in breadth order with depth.
  function flood(n, grid, isOpen, openFn, start) {
    const out = [], q = [[start, 0]];
    while (q.length) {
      const [i, d] = q.shift();
      if (isOpen(i) || grid[i]) continue;
      openFn(i); out.push({i, r: (i / n) | 0, c: i % n, d});
      const r = (i / n) | 0, c = i % n;
      if (clueOf(n, grid, r, c).n === 0) for (const [y, x] of orth(n, r, c)) q.push([y * n + x, d + 1]);
    }
    return out;
  }
  // Plays the deduction game on a grid, as a perfect logician would. Returns how many safe tiles end up open.
  function simulate(n, grid, start) {
    const N = n * n, st = new Int8Array(N).fill(-1), cn = new Int8Array(N), cs = new Int8Array(N);
    let total = 0; for (const v of grid) total += v;
    let opened = 0;
    const openFn = i => { st[i] = 0; const k = clueOf(n, grid, (i / n) | 0, i % n); cn[i] = k.n; cs[i] = k.s; opened++; };
    flood(n, grid, i => st[i] === 0, openFn, start);
    for (let guard = 0; guard < N; guard++) {
      const d = deduce(n, st, cn, cs, total);
      for (const i of d.crack) st[i] = 1;
      if (!d.safe.length) break;
      for (const i of d.safe) if (st[i] === -1) flood(n, grid, j => st[j] === 0, openFn, i);
    }
    return {opened, solved: opened === N - total};
  }
  function generate(n, cracks, rng, maxTry = 400) {
    const N = n * n; let best = null;
    for (let t = 0; t < maxTry; t++) {
      const start = Math.floor(rng() * N), sr = (start / n) | 0, sc = start % n;
      const banned = new Set([start, ...orth(n, sr, sc).map(([y, x]) => y * n + x)]);
      const pool = []; for (let i = 0; i < N; i++) if (!banned.has(i)) pool.push(i);
      KK.shuffle(pool, rng);
      const grid = new Int8Array(N); for (let k = 0; k < cracks; k++) grid[pool[k]] = 1;
      const sim = simulate(n, grid, start);
      if (sim.solved) return {n, grid, start, solvable: true, tries: t + 1};
      if (!best || sim.opened > best.opened) best = {n, grid, start, solvable: false, opened: sim.opened, tries: t + 1};
    }
    return best;
  }

  // ---------- run state ----------
  const hashSeed = (seed, k) => (Math.imul((seed | 0) ^ 0x5bd1e995, 0x9E3779B1) + Math.imul(k + 1, 0x85ebca6b)) | 0;

  function newBoard(run) {
    const cfg = levelCfg(run.level), g = generate(cfg.n, cfg.c, KK.rng(hashSeed(run.seed, run.level)));
    const n = g.n, board = {n, grid: g.grid, total: cfg.c, st: new Int8Array(n * n), start: g.start, solvable: g.solvable,
      opened: 0, shieldUsed: false, tries: g.tries};
    run.board = board;
    board.intro = flood(n, g.grid, i => board.st[i] === OPEN, i => { board.st[i] = OPEN; board.opened++; }, g.start);
    if (!g.solvable) { run.peeks++; board.gift = true; }
    return board;
  }
  function newRun(seed) {
    const run = {seed: seed | 0, level: 0, hearts: START_HEARTS, slots: START_HEARTS, peeks: START_PEEKS, shield: false, scout: 0,
      score: 0, phase: 'play', offer: null, perks: [], moves: 0, mistakes: 0, board: null};
    newBoard(run);
    return run;
  }
  const safeLeft = b => b.n * b.n - b.total - b.opened;

  // Tiles the player can deduce to be safe right now (uses only what is visible).
  function deducedSafe(board) {
    const n = board.n, N = n * n, st = new Int8Array(N), cn = new Int8Array(N), cs = new Int8Array(N);
    for (let i = 0; i < N; i++) {
      if (board.st[i] === OPEN) { st[i] = 0; const k = clueOf(n, board.grid, (i / n) | 0, i % n); cn[i] = k.n; cs[i] = k.s; }
      else if (board.st[i] === HIT) st[i] = 1; else st[i] = -1;
    }
    return deduce(n, st, cn, cs, board.total).safe;
  }

  // Opens one known-safe tile (with flood). Returns the opened list.
  function revealSafe(run, i) {
    const b = run.board, n = b.n;
    const list = flood(n, b.grid, j => b.st[j] === OPEN, j => { b.st[j] = OPEN; b.opened++; }, i);
    const mult = list.length >= 8 ? 2 : 1;
    run.score += list.length * 10 * mult;
    return list;
  }
  function checkClear(run, res) {
    const b = run.board;
    if (safeLeft(b) > 0) return;
    res.cleared = true;
    const bonus = 50 * (run.level + 1) + 25 * run.hearts;
    run.score += bonus; res.bonus = bonus;
    if (run.level >= LEVELS.length - 1) { run.phase = 'won'; res.won = true; }
    else { run.phase = 'perk'; run.offer = offerPerks(run); }
  }
  function openCell(run, r, c) {
    const b = run.board, n = b.n, i = r * n + c;
    if (run.phase !== 'play') return {ok: false, reason: 'phase'};
    if (r < 0 || c < 0 || r >= n || c >= n) return {ok: false, reason: 'bounds'};
    if (b.st[i] === FLAG) return {ok: false, reason: 'flag'};
    if (b.st[i] !== HID) return {ok: false, reason: 'done'};
    run.moves++;
    const res = {ok: true, r, c, kind: 'safe', opened: [], cleared: false, over: false, won: false, bonus: 0};
    if (b.grid[i]) {
      if (run.shield && !b.shieldUsed) { b.shieldUsed = true; b.st[i] = FLAG; res.kind = 'shield'; }
      else {
        b.st[i] = HIT; run.hearts--; run.mistakes++; res.kind = 'crack';
        if (run.hearts <= 0) { run.hearts = 0; run.phase = 'lost'; res.over = true; }
      }
      res.hearts = run.hearts; return res;
    }
    res.opened = revealSafe(run, i);
    res.hearts = run.hearts;
    checkClear(run, res);
    return res;
  }
  function toggleFlag(run, r, c) {
    const b = run.board, n = b.n, i = r * n + c;
    if (run.phase !== 'play' || r < 0 || c < 0 || r >= n || c >= n) return {ok: false};
    if (b.st[i] === HID) { b.st[i] = FLAG; return {ok: true, flagged: true}; }
    if (b.st[i] === FLAG) { b.st[i] = HID; return {ok: true, flagged: false}; }
    return {ok: false};
  }
  // Picks the tile a peek or scout reveals: a deduced-safe tile if one exists, else a seeded random safe tile.
  function pickSafe(run) {
    const b = run.board, n = b.n, d = deducedSafe(b).filter(i => b.st[i] !== OPEN);
    if (d.length) return {i: d[0], deduced: true};
    const pool = []; for (let i = 0; i < n * n; i++) if (!b.grid[i] && b.st[i] !== OPEN) pool.push(i);
    if (!pool.length) return null;
    return {i: pool[Math.floor(KK.rng(hashSeed(run.seed, 100 + run.level * 50 + run.moves))() * pool.length)], deduced: false};
  }
  function peek(run) {
    if (run.phase !== 'play' || run.peeks <= 0 || safeLeft(run.board) <= 0) return {ok: false};
    const p = pickSafe(run); if (!p) return {ok: false};
    run.peeks--; run.moves++;
    const res = {ok: true, kind: 'peek', deduced: p.deduced, r: (p.i / run.board.n) | 0, c: p.i % run.board.n, opened: revealSafe(run, p.i), cleared: false, over: false, won: false, bonus: 0, hearts: run.hearts};
    checkClear(run, res);
    return res;
  }

  // ---------- perks and board advance ----------
  function offerPerks(run) {
    const pool = ['heart', 'peek', 'shield', 'scout', 'windfall'].filter(id =>
      !(id === 'heart' && run.hearts >= MAX_HEARTS) && !(id === 'shield' && run.shield) && !(id === 'scout' && run.scout >= 1));
    const rng = KK.rng(hashSeed(run.seed, 900 + run.level));
    return KK.shuffle(pool, rng).slice(0, 2);
  }
  function choosePerk(run, id) {
    if (run.phase !== 'perk' || !run.offer || !run.offer.includes(id)) return {ok: false};
    if (id === 'heart') { run.hearts = Math.min(MAX_HEARTS, run.hearts + 1); run.slots = Math.max(run.slots, run.hearts); }
    else if (id === 'peek') run.peeks += 2;
    else if (id === 'shield') run.shield = true;
    else if (id === 'scout') run.scout = 1;
    else if (id === 'windfall') run.score += 150;
    run.perks.push(id); run.offer = null; run.level++; run.phase = 'play';
    newBoard(run);
    const scouted = [];
    if (run.scout) for (let k = 0; k < 2; k++) {
      if (safeLeft(run.board) <= 0) break;
      const p = pickSafe(run); if (!p) break;
      scouted.push(...revealSafe(run, p.i).map(t => Object.assign(t, {scout: true})));
    }
    return {ok: true, id, scouted, board: run.board};
  }
  const isOver = run => run.phase === 'lost' || run.phase === 'won';

  const api = {LEVELS, MAX_HEARTS, START_HEARTS, START_PEEKS, HID, OPEN, FLAG, HIT, PERKS, orth, seamCells, clueOf, clueAt, levelCfg,
    deduce, simulate, generate, flood, newBoard, newRun, openCell, toggleFlag, peek, pickSafe, deducedSafe, offerPerks, choosePerk,
    safeLeft, isOver, hashSeed};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Seam = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
