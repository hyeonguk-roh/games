// Slab: pure rules. Works as a browser global (Slab) and as a node module.
(function (root) {
  const SIZE = 8;
  const EMPTY_BONUS = 300;
  const PENTA = [0, 2, 4, 7, 9];
  const LADDER_MAX = 10; // index 10 = two octaves above the root

  // Seeded rng (mulberry32), deterministic across node and browser.
  function makeRng(seed) {
    let s = seed | 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- pieces ----
  const norm = cells => {
    const mr = Math.min(...cells.map(c => c[0])), mc = Math.min(...cells.map(c => c[1]));
    return cells.map(([r, c]) => [r - mr, c - mc]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };
  const rot = cells => norm(cells.map(([r, c]) => [c, -r]));
  const bar = (n, horiz) => norm(Array.from({length: n}, (_, i) => horiz ? [0, i] : [i, 0]));
  const sq = n => norm(Array.from({length: n * n}, (_, i) => [Math.floor(i / n), i % n]));
  const Lshape = n => norm([...Array.from({length: n}, (_, i) => [i, 0]), ...Array.from({length: n - 1}, (_, i) => [n - 1, i + 1])]);

  const PIECES = [];
  const add = (id, cells, weight, color) => PIECES.push({id, cells, weight, color, w: Math.max(...cells.map(c => c[1])) + 1, h: Math.max(...cells.map(c => c[0])) + 1});
  add('dot', [[0, 0]], 1, 0);
  for (const n of [2, 3, 4]) {
    add('h' + n, bar(n, true), n === 4 ? 1.5 : 2, n - 1);
    add('v' + n, bar(n, false), n === 4 ? 1.5 : 2, n - 1);
  }
  add('sq2', sq(2), 3, 4);
  add('sq3', sq(3), 1, 4);
  for (const n of [2, 3]) {
    let c = Lshape(n);
    for (let i = 0; i < 4; i++) { add('L' + n + '_' + i, c, n === 2 ? 2 : 1, 5); c = rot(c); }
  }
  const PIECE_BY_ID = {};
  PIECES.forEach(p => { PIECE_BY_ID[p.id] = p; });
  const pieceOf = p => typeof p === 'string' ? PIECE_BY_ID[p] : p;

  // ---- board ----
  const emptyBoard = () => Array.from({length: SIZE}, () => Array(SIZE).fill(0));
  const cloneBoard = b => b.map(r => r.slice());
  const isEmpty = b => b.every(r => r.every(v => !v));

  function canPlace(board, piece, r, c) {
    const p = pieceOf(piece);
    if (!p || !Number.isInteger(r) || !Number.isInteger(c)) return false;
    for (const [dr, dc] of p.cells) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= SIZE || cc >= SIZE || board[rr][cc]) return false;
    }
    return true;
  }
  function fitsAnywhere(board, piece) {
    const p = pieceOf(piece);
    for (let r = 0; r <= SIZE - p.h; r++) for (let c = 0; c <= SIZE - p.w; c++) if (canPlace(board, p, r, c)) return true;
    return false;
  }
  // Returns a new board with the piece written (no clearing).
  function stamp(board, piece, r, c) {
    const p = pieceOf(piece), b = cloneBoard(board);
    for (const [dr, dc] of p.cells) b[r + dr][c + dc] = p.color + 1;
    return b;
  }
  // Finds full rows and columns (simultaneously), returns the cleared cells too.
  function findLines(board) {
    const rows = [], cols = [];
    for (let i = 0; i < SIZE; i++) {
      if (board[i].every(v => v)) rows.push(i);
      if (board.every(row => row[i])) cols.push(i);
    }
    const cells = [], seen = new Set();
    const addCell = (r, c) => { const k = r * SIZE + c; if (!seen.has(k)) { seen.add(k); cells.push([r, c, board[r][c]]); } };
    rows.forEach(r => { for (let c = 0; c < SIZE; c++) addCell(r, c); });
    cols.forEach(c => { for (let r = 0; r < SIZE; r++) addCell(r, c); });
    return {rows, cols, lines: rows.length + cols.length, cells};
  }
  function clearLines(board, found) {
    const b = cloneBoard(board);
    found.cells.forEach(([r, c]) => { b[r][c] = 0; });
    return b;
  }

  // ---- scoring ----
  const lineScore = n => n <= 0 ? 0 : 10 * n * (n + 1) / 2; // 10, 30, 60, 100, 150...
  const comboMult = combo => combo <= 1 ? 1 : 1 + 0.25 * (combo - 1);
  function scoreFor({cells, lines, combo, empty}) {
    return cells + Math.round(lineScore(lines) * comboMult(combo)) + (empty && lines > 0 ? EMPTY_BONUS : 0);
  }
  // Event size tier: 0 no clear, 1 single line, 2 two lines, 3 three or more, 4 empty board.
  function tierOf(lines, empty) {
    if (lines > 0 && empty) return 4;
    if (lines >= 3) return 3;
    return lines;
  }
  // Pitch ladder: step 0 is the root; pentatonic, capped at two octaves.
  function ladderSemis(step) {
    const i = Math.max(0, Math.min(LADDER_MAX, step | 0));
    return 12 * Math.floor(i / 5) + PENTA[i % 5];
  }
  const ladderFreq = (step, root = 261.63) => root * Math.pow(2, ladderSemis(step) / 12);

  // ---- tray generation ----
  function pickPiece(rng) {
    const total = PIECES.reduce((s, p) => s + p.weight, 0);
    let x = rng() * total;
    for (const p of PIECES) { x -= p.weight; if (x < 0) return p.id; }
    return PIECES[PIECES.length - 1].id;
  }
  // Three piece ids. If the board allows it, at least one is guaranteed to fit (a calm game never deals a dead tray).
  function genTray(rng, board) {
    let tray;
    for (let tries = 0; tries < 40; tries++) {
      tray = [pickPiece(rng), pickPiece(rng), pickPiece(rng)];
      if (!board || tray.some(id => fitsAnywhere(board, id))) return tray;
    }
    const fit = board && PIECES.find(p => fitsAnywhere(board, p.id));
    if (fit) tray[0] = fit.id;
    return tray;
  }

  // ---- game state ----
  function newGame(seed, best) {
    const rng = makeRng(seed == null ? 1 : seed);
    const board = emptyBoard();
    const s = {seed: seed == null ? 1 : seed, rng, board, tray: genTray(rng, board), score: 0, combo: 0, best: best || 0, over: false, moves: 0, refills: 0};
    return s;
  }
  const gameOver = s => s.tray.every(id => id == null || !fitsAnywhere(s.board, id));
  function canPlaceSlot(s, slot, r, c) {
    return !s.over && s.tray[slot] != null && canPlace(s.board, s.tray[slot], r, c);
  }
  // Applies a placement. Returns {ok:false} or a result describing what happened.
  function play(s, slot, r, c) {
    if (!canPlaceSlot(s, slot, r, c)) return {ok: false};
    const id = s.tray[slot], p = pieceOf(id);
    let b = stamp(s.board, p, r, c);
    const found = findLines(b);
    b = clearLines(b, found);
    const empty = isEmpty(b);
    s.combo = found.lines > 0 ? s.combo + 1 : 0;
    const gain = scoreFor({cells: p.cells.length, lines: found.lines, combo: s.combo, empty});
    s.board = b; s.score += gain; s.moves++;
    if (s.score > s.best) s.best = s.score;
    s.tray[slot] = null;
    let refilled = false;
    if (s.tray.every(x => x == null)) { s.tray = genTray(s.rng, s.board); s.refills++; refilled = true; }
    s.over = gameOver(s);
    return {ok: true, piece: id, r, c, placed: p.cells.map(([dr, dc]) => [r + dr, c + dc]), lines: found.lines, rows: found.rows, cols: found.cols,
      cleared: found.cells, gain, combo: s.combo, empty, tier: tierOf(found.lines, empty), step: Math.max(0, s.combo - 1), refilled, over: s.over};
  }

  const api = {SIZE, EMPTY_BONUS, LADDER_MAX, PIECES, PIECE_BY_ID, makeRng, emptyBoard, cloneBoard, isEmpty, canPlace, fitsAnywhere, stamp,
    findLines, clearLines, lineScore, comboMult, scoreFor, tierOf, ladderSemis, ladderFreq, pickPiece, genTray, newGame, gameOver, canPlaceSlot, play, rot};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Slab = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
