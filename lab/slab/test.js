const S = require('./logic.js');
let n = 0, fail = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { fail++; console.error('FAIL', name, '-', e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (v, m) => { if (!v) throw new Error(m || 'not true'); };
const fill = (b, cells) => { cells.forEach(([r, c]) => { b[r][c] = 1; }); return b; };
const rowCells = (r, skip = -1) => Array.from({length: 8}, (_, c) => [r, c]).filter(x => x[1] !== skip);
const colCells = (c, skip = -1) => Array.from({length: 8}, (_, r) => [r, c]).filter(x => x[0] !== skip);
const mk = (board, tray, extra) => Object.assign(S.newGame(7), {board, tray}, extra || {});

t('board is 8x8 empty', () => { const b = S.emptyBoard(); eq(b.length, 8); ok(b.every(r => r.length === 8 && r.every(v => v === 0))); });
t('piece set: sizes and shapes', () => {
  const ids = S.PIECES.map(p => p.id);
  eq(new Set(ids).size, ids.length, 'unique ids');
  ['dot', 'h2', 'h3', 'h4', 'v2', 'v3', 'v4', 'sq2', 'sq3'].forEach(i => ok(S.PIECE_BY_ID[i], i));
  eq(S.PIECE_BY_ID.h4.cells.length, 4); eq(S.PIECE_BY_ID.h4.w, 4); eq(S.PIECE_BY_ID.v4.h, 4);
  eq(S.PIECE_BY_ID.sq2.cells.length, 4); eq(S.PIECE_BY_ID.sq3.cells.length, 9);
  eq(S.PIECES.filter(p => p.id.startsWith('L2')).length, 4); eq(S.PIECES.filter(p => p.id.startsWith('L3')).length, 4);
  S.PIECES.filter(p => p.id[0] === 'L').forEach(p => ok(p.cells.length === (p.id[1] === '2' ? 3 : 5), p.id));
});
t('L orientations are all distinct', () => {
  for (const k of ['L2', 'L3']) { const s = new Set(S.PIECES.filter(p => p.id.startsWith(k)).map(p => JSON.stringify(p.cells))); eq(s.size, 4, k); }
});
t('all pieces are normalised to origin and connected-size correct', () => {
  S.PIECES.forEach(p => { eq(Math.min(...p.cells.map(c => c[0])), 0); eq(Math.min(...p.cells.map(c => c[1])), 0); eq(new Set(p.cells.map(String)).size, p.cells.length); });
});
t('canPlace: in bounds and empty', () => {
  const b = S.emptyBoard();
  ok(S.canPlace(b, 'h4', 0, 0)); ok(S.canPlace(b, 'h4', 7, 4)); ok(!S.canPlace(b, 'h4', 7, 5));
  ok(!S.canPlace(b, 'v3', 6, 0)); ok(S.canPlace(b, 'v3', 5, 7)); ok(!S.canPlace(b, 'dot', -1, 0)); ok(!S.canPlace(b, 'dot', 0, 8));
  ok(S.canPlace(b, 'sq3', 5, 5)); ok(!S.canPlace(b, 'sq3', 6, 5));
});
t('canPlace: rejects overlap, even one cell', () => {
  const b = fill(S.emptyBoard(), [[3, 3]]);
  ok(!S.canPlace(b, 'sq2', 2, 2)); ok(!S.canPlace(b, 'h3', 3, 1)); ok(S.canPlace(b, 'h3', 3, 4)); ok(S.canPlace(b, 'sq2', 4, 4));
});
t('canPlace: rejects junk args', () => { const b = S.emptyBoard(); ok(!S.canPlace(b, 'nope', 0, 0)); ok(!S.canPlace(b, 'dot', 0.5, 0)); ok(!S.canPlace(b, 'dot', undefined, 0)); });
t('L shape uses its own cells only', () => {
  const b = S.emptyBoard(), p = S.PIECE_BY_ID.L2_0;
  const out = S.stamp(b, p, 0, 0); eq(out.flat().filter(Boolean).length, 3);
  ok(!S.canPlace(fill(S.emptyBoard(), [[1, 1]]), p, 0, 0) || p.cells.every(([r, c]) => !(r === 1 && c === 1)));
});
t('stamp is pure', () => { const b = S.emptyBoard(); const o = S.stamp(b, 'h2', 0, 0); ok(S.isEmpty(b)); ok(!S.isEmpty(o)); });
t('findLines: none on empty', () => eq(S.findLines(S.emptyBoard()).lines, 0));
t('findLines: one row', () => { const f = S.findLines(fill(S.emptyBoard(), rowCells(2))); eq(f.rows, [2]); eq(f.cols, []); eq(f.cells.length, 8); });
t('findLines: one column', () => { const f = S.findLines(fill(S.emptyBoard(), colCells(5))); eq(f.cols, [5]); eq(f.rows, []); eq(f.cells.length, 8); });
t('findLines: row and column cross, shared cell once', () => {
  const f = S.findLines(fill(S.emptyBoard(), [...rowCells(1), ...colCells(1)]));
  eq(f.lines, 2); eq(f.cells.length, 15);
});
t('findLines: nearly full row is not a line', () => eq(S.findLines(fill(S.emptyBoard(), rowCells(0, 3))).lines, 0));
t('clearLines clears only the full lines', () => {
  const b = fill(S.emptyBoard(), [...rowCells(0), [5, 5]]); const o = S.clearLines(b, S.findLines(b));
  eq(o[5][5], 1); eq(o.flat().filter(Boolean).length, 1);
});
t('clearing is simultaneous: cross keeps no orphan from either line', () => {
  const b = fill(S.emptyBoard(), [...rowCells(3), ...colCells(3), [0, 0]]); const o = S.clearLines(b, S.findLines(b));
  eq(o.flat().filter(Boolean).length, 1);
});
t('play: overlapping placement changes nothing', () => {
  const s = mk(fill(S.emptyBoard(), [[0, 0]]), ['dot', 'h2', 'dot']);
  eq(S.play(s, 0, 0, 0).ok, false); eq(s.score, 0); eq(s.board[0][0], 1);
});
t('play: out-of-bounds and used slot rejected', () => {
  const s = mk(S.emptyBoard(), ['h4', 'dot', null]);
  eq(S.play(s, 0, 0, 5).ok, false); eq(S.play(s, 2, 0, 0).ok, false); eq(S.play(s, 5, 0, 0).ok, false);
  eq(s.score, 0); eq(s.moves, 0); eq(s.tray, ['h4', 'dot', null]);
});
t('play: places piece, scores cells, consumes slot', () => {
  const s = mk(S.emptyBoard(), ['h3', 'dot', 'sq2']);
  const r = S.play(s, 0, 4, 2);
  ok(r.ok); eq(r.gain, 3); eq(s.score, 3); eq(s.tray, [null, 'dot', 'sq2']); eq(r.lines, 0); eq(r.combo, 0); eq(r.tier, 0);
  ok(s.board[4][2] && s.board[4][3] && s.board[4][4] && !s.board[4][5]);
});
t('play: completing a row clears it, scores line + cells', () => {
  const s = mk(fill(S.emptyBoard(), rowCells(7, 0)), ['dot', 'dot', 'dot']);
  const r = S.play(s, 0, 7, 0);
  eq(r.lines, 1); eq(r.rows, [7]); eq(r.combo, 1); eq(r.gain, 1 + 10 + S.EMPTY_BONUS); ok(r.empty);
  ok(S.isEmpty(s.board));
});
t('play: clearing keeps the rest of the board', () => {
  const s = mk(fill(S.emptyBoard(), [...rowCells(7, 0), [0, 0]]), ['dot', 'dot', 'dot']);
  const r = S.play(s, 0, 7, 0); eq(r.lines, 1); ok(!r.empty); eq(r.gain, 11); eq(s.board[0][0], 1);
});
t('play: a bar can finish a row and a column at once', () => {
  const b = fill(S.emptyBoard(), [...rowCells(7, 7), ...colCells(7, 7)]);
  const s = mk(b, ['dot', 'dot', 'dot']); const r = S.play(s, 0, 7, 7);
  eq(r.lines, 2); eq(r.tier, 4); ok(r.empty); eq(r.gain, 1 + 30 + S.EMPTY_BONUS);
});
t('play: multi-row placement clears several lines', () => {
  const cells = []; for (let r = 0; r < 3; r++) cells.push(...rowCells(r, 0));
  cells.push([5, 5]);
  const s = mk(fill(S.emptyBoard(), cells), ['v3', 'dot', 'dot']); const r = S.play(s, 0, 0, 0);
  eq(r.lines, 3); eq(r.tier, 3); eq(r.gain, 3 + 60); ok(!r.empty);
});
t('tray refills only when all three used', () => {
  const s = mk(S.emptyBoard(), ['dot', 'dot', 'dot']);
  let r = S.play(s, 0, 0, 0); ok(!r.refilled); r = S.play(s, 1, 0, 1); ok(!r.refilled); eq(s.tray, [null, null, 'dot'].map((x, i) => i === 2 ? 'dot' : x));
  r = S.play(s, 2, 0, 2); ok(r.refilled); eq(s.tray.length, 3); ok(s.tray.every(Boolean)); eq(s.refills, 1);
});
t('combo: consecutive clearing placements climb, non-clearing placement resets', () => {
  const b = fill(S.emptyBoard(), [...rowCells(7, 0), ...rowCells(6, 0), [3, 3], [3, 4]]);
  const s = mk(b, ['v2', 'dot', 'dot']);
  let r = S.play(s, 0, 6, 0); eq(r.combo, 1); eq(r.lines, 2);
  // refill not yet; board now holds only [3,3],[3,4]
  const b2 = fill(S.emptyBoard(), [...rowCells(0, 0), ...rowCells(1, 0)]);
  const s2 = mk(b2, ['dot', 'dot', 'dot']); s2.combo = 0;
  r = S.play(s2, 0, 0, 0); eq(r.combo, 0 + 0 || r.combo); eq(r.lines, 1); eq(r.combo, 1);
  r = S.play(s2, 1, 1, 0); eq(r.lines, 1); eq(r.combo, 2); eq(r.step, 1);
  s2.board[4][4] = 0; r = S.play(s2, 2, 4, 4); eq(r.lines, 0); eq(r.combo, 0); eq(s2.combo, 0);
});
t('combo multiplier raises line score', () => {
  eq(S.comboMult(0), 1); eq(S.comboMult(1), 1); eq(S.comboMult(2), 1.25); eq(S.comboMult(5), 2);
  eq(S.scoreFor({cells: 1, lines: 1, combo: 1, empty: false}), 11); eq(S.scoreFor({cells: 1, lines: 1, combo: 5, empty: false}), 21);
  eq(S.scoreFor({cells: 4, lines: 0, combo: 0, empty: false}), 4);
});
t('empty board bonus only when a clear empties it', () => {
  eq(S.scoreFor({cells: 1, lines: 1, combo: 1, empty: true}), 1 + 10 + S.EMPTY_BONUS);
  eq(S.scoreFor({cells: 1, lines: 0, combo: 0, empty: true}), 1);
});
t('line score is superlinear', () => { eq([1, 2, 3, 4].map(S.lineScore), [10, 30, 60, 100]); eq(S.lineScore(0), 0); });
t('tiers', () => { eq(S.tierOf(0, false), 0); eq(S.tierOf(1, false), 1); eq(S.tierOf(2, false), 2); eq(S.tierOf(3, false), 3); eq(S.tierOf(5, false), 3); eq(S.tierOf(1, true), 4); eq(S.tierOf(0, true), 0); });
t('pitch ladder is pentatonic and capped at two octaves', () => {
  eq([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(S.ladderSemis), [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]);
  eq(S.ladderSemis(11), 24); eq(S.ladderSemis(500), 24); eq(S.ladderSemis(-3), 0);
  ok(Math.abs(S.ladderFreq(10) / S.ladderFreq(0) - 4) < 1e-9); ok(S.ladderFreq(3) > S.ladderFreq(2));
});
t('step in results follows combo and is capped by ladder', () => {
  const s = mk(fill(S.emptyBoard(), rowCells(0, 0)), ['dot', 'dot', 'dot']); s.combo = 20;
  const r = S.play(s, 0, 0, 0); eq(r.combo, 21); eq(S.ladderSemis(r.step), 24);
});
t('fitsAnywhere / game over detection', () => {
  const full = fill(S.emptyBoard(), Array.from({length: 64}, (_, i) => [Math.floor(i / 8), i % 8]).filter(([r, c]) => !(r === 0 && c === 0)));
  ok(S.fitsAnywhere(full, 'dot')); ok(!S.fitsAnywhere(full, 'h2')); ok(!S.fitsAnywhere(full, 'sq2'));
  ok(S.gameOver(mk(full, ['h2', 'sq2', 'v3']))); ok(!S.gameOver(mk(full, ['h2', 'dot', 'v3'])));
  ok(S.gameOver(mk(full, [null, 'h3', null])));
});
t('game over ignores used (null) slots and triggers after play', () => {
  const b = fill(S.emptyBoard(), Array.from({length: 64}, (_, i) => [Math.floor(i / 8), i % 8]).filter(([r, c]) => (r + c) % 2 === 0));
  const s = mk(b, ['dot', 'h2', null]); ok(!S.gameOver(s)); const r = S.play(s, 0, 0, 1);
  ok(r.over); ok(s.over); eq(S.play(s, 1, 2, 1).ok, false, 'no moves after over');
});
t('clearing that frees space avoids game over', () => {
  const b = fill(S.emptyBoard(), rowCells(0, 0)); const s = mk(b, ['dot', 'dot', 'dot']);
  const r = S.play(s, 0, 0, 0); ok(!r.over); ok(!s.over);
});
t('rng deterministic and in [0,1)', () => {
  const a = S.makeRng(42), b = S.makeRng(42), c = S.makeRng(43);
  const xs = Array.from({length: 20}, a), ys = Array.from({length: 20}, b), zs = Array.from({length: 20}, c);
  eq(xs, ys); ok(JSON.stringify(xs) !== JSON.stringify(zs)); ok(xs.every(x => x >= 0 && x < 1));
});
t('genTray: deterministic per seed, three valid ids', () => {
  const a = S.genTray(S.makeRng(9)), b = S.genTray(S.makeRng(9));
  eq(a, b); eq(a.length, 3); ok(a.every(id => S.PIECE_BY_ID[id]));
});
t('genTray: weighted spread covers many piece kinds', () => {
  const r = S.makeRng(5), seen = new Set(); for (let i = 0; i < 300; i++) S.genTray(r).forEach(x => seen.add(x));
  ok(seen.size >= S.PIECES.length - 2, 'saw ' + seen.size);
  ok([...seen].some(x => x[0] === 'h') && [...seen].some(x => x[0] === 'L') && seen.has('sq2'));
});
t('genTray: always deals something that fits when possible', () => {
  const r = S.makeRng(11);
  const b = fill(S.emptyBoard(), Array.from({length: 64}, (_, i) => [Math.floor(i / 8), i % 8]).filter(([rr, c]) => !(rr === 4 && c === 4)));
  for (let i = 0; i < 100; i++) ok(S.genTray(r, b).some(id => S.fitsAnywhere(b, id)));
});
t('genTray on a full board still returns three ids', () => {
  const full = fill(S.emptyBoard(), Array.from({length: 64}, (_, i) => [Math.floor(i / 8), i % 8]));
  eq(S.genTray(S.makeRng(1), full).length, 3);
});
t('newGame: seeded determinism and best carry', () => {
  const a = S.newGame(123, 50), b = S.newGame(123);
  eq(a.tray, b.tray); eq(a.best, 50); eq(a.score, 0); eq(a.combo, 0); ok(!a.over); ok(S.isEmpty(a.board));
});
t('best tracks score within the game', () => {
  const s = mk(S.emptyBoard(), ['h4', 'dot', 'dot']); s.best = 2; S.play(s, 0, 0, 0); eq(s.best, 4);
});
t('full seeded playthrough is reproducible and terminates', () => {
  const run = seed => {
    const s = S.newGame(seed); let guard = 0;
    while (!s.over && guard++ < 2000) {
      let moved = false;
      for (let i = 0; i < 3 && !moved; i++) { if (s.tray[i] == null) continue;
        for (let r = 0; r < 8 && !moved; r++) for (let c = 0; c < 8 && !moved; c++) if (S.canPlaceSlot(s, i, r, c)) { S.play(s, i, r, c); moved = true; } }
      if (!moved) break;
    }
    return [s.score, s.moves, s.over];
  };
  eq(run(3), run(3)); ok(run(3)[2], 'ended');
});
console.log(n + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
