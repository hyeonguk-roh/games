const S = require('./logic.js');
const K = require('../../kit/kit.js');
let n = 0, fail = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { fail++; console.error('FAIL', name, '-', e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (v, m) => { if (!v) throw new Error(m || 'not true'); };

// Hand-built board helper: cracks given as [r,c] list on an n x n grid, nothing opened.
function mk(nn, cracks, over) {
  const run = S.newRun(1);
  const grid = new Int8Array(nn * nn); cracks.forEach(([r, c]) => { grid[r * nn + c] = 1; });
  run.board = {n: nn, grid, total: cracks.length, st: new Int8Array(nn * nn), start: 0, solvable: true, opened: 0, shieldUsed: false, intro: []};
  run.level = 0; run.phase = 'play'; run.hearts = 3; run.slots = 3; run.score = 0;
  return Object.assign(run, over || {});
}
const solveAll = (run, guard = 200) => { // plays like a perfect logician using only visible information
  while (run.phase === 'play' && guard--) {
    const d = S.deducedSafe(run.board).filter(i => run.board.st[i] !== S.OPEN);
    if (!d.length) break;
    S.openCell(run, (d[0] / run.board.n) | 0, d[0] % run.board.n);
  }
};

t('levels grow in size and density', () => {
  eq(S.LEVELS.length, 5);
  for (let i = 1; i < 5; i++) { ok(S.LEVELS[i].n >= S.LEVELS[i - 1].n, 'size'); ok(S.LEVELS[i].c / S.LEVELS[i].n ** 2 >= S.LEVELS[i - 1].c / S.LEVELS[i - 1].n ** 2 - .001, 'density'); }
  eq(S.LEVELS[4].n, 7);
});

t('orthogonal neighbours: corner, edge, middle', () => {
  eq(S.orth(5, 0, 0).length, 2); eq(S.orth(5, 0, 2).length, 3); eq(S.orth(5, 2, 2).length, 4);
  ok(!S.orth(5, 2, 2).some(([r, c]) => r !== 2 && c !== 2), 'no diagonals');
});
t('seam cells are exactly two steps along row and column', () => {
  eq(S.seamCells(7, 3, 3).sort().join(';'), '1,3;3,1;3,5;5,3');
  eq(S.seamCells(7, 0, 0).length, 2); eq(S.seamCells(5, 2, 2).length, 4);
});
t('clue counts: ortho n and seam s are separate', () => {
  const g = new Int8Array(49); [[2, 3], [1, 3], [3, 5], [5, 3], [2, 2]].forEach(([r, c]) => { g[r * 7 + c] = 1; });
  eq(S.clueOf(7, g, 3, 3), {n: 1, s: 3}, 'centre'); // (2,3) touches; (1,3),(3,5),(5,3) two away; (2,2) diagonal ignored
  eq(S.clueOf(7, g, 2, 2), {n: 1, s: 0});
});

t('flood: zero tile opens neighbours and cascades, stops at numbers', () => {
  const run = mk(5, [[4, 4]]);
  const res = S.openCell(run, 0, 0);
  ok(res.ok && res.kind === 'safe');
  ok(res.opened.length > 10, 'cascade size ' + res.opened.length);
  eq(res.opened[0].d, 0); ok(res.opened.every((o, i) => i === 0 || o.d >= res.opened[i - 1].d), 'breadth order');
  eq(run.board.st[4 * 5 + 4], S.HID, 'crack never opened');
  ok(run.board.st[3 * 5 + 4] === S.OPEN && run.board.st[4 * 5 + 3] === S.OPEN, 'numbered neighbours open');
  eq(run.board.opened, res.opened.length);
});
t('flood does not pass a numbered tile', () => {
  const run = mk(5, [[0, 2]]);
  const res = S.openCell(run, 0, 0); // (0,0) n=0 -> opens (0,1) n=1 and (1,0)
  ok(run.board.st[0 * 5 + 1] === S.OPEN);
  eq(run.board.st[0 * 5 + 2], S.HID);
  ok(res.opened.length > 2);
});
t('flood opens wrongly flagged tiles but not through bounds', () => {
  const run = mk(5, [[4, 4]]);
  S.toggleFlag(run, 1, 1); S.openCell(run, 0, 0);
  eq(run.board.st[6], S.OPEN, 'safe flagged tile opened by cascade');
});

t('hearts: crack costs one heart, tile marked, state stays play', () => {
  const run = mk(5, [[2, 2], [4, 4]]);
  const res = S.openCell(run, 2, 2);
  eq(res.kind, 'crack'); eq(run.hearts, 2); eq(run.board.st[12], S.HIT); eq(run.phase, 'play'); ok(!res.over);
  eq(S.openCell(run, 2, 2).ok, false, 'cannot reopen');
});
t('lose: third crack ends the run and blocks input', () => {
  const run = mk(5, [[1, 1], [1, 3], [3, 1], [3, 3]]);
  S.openCell(run, 1, 1); S.openCell(run, 1, 3); const r = S.openCell(run, 3, 1);
  ok(r.over); eq(run.hearts, 0); eq(run.phase, 'lost'); eq(S.openCell(run, 0, 0).ok, false); ok(S.isOver(run));
  eq(S.peek(run).ok, false);
});
t('flag: toggles, blocks opening, never costs', () => {
  const run = mk(5, [[2, 2]]);
  eq(S.toggleFlag(run, 2, 2), {ok: true, flagged: true});
  const r = S.openCell(run, 2, 2); eq(r.ok, false); eq(r.reason, 'flag'); eq(run.hearts, 3);
  eq(S.toggleFlag(run, 2, 2), {ok: true, flagged: false}); eq(S.openCell(run, 2, 2).kind, 'crack');
  eq(S.toggleFlag(run, 2, 2).ok, false, 'cannot flag a hit tile');
});
t('win a board: clearing every safe tile advances to perk phase with a bonus', () => {
  const run = mk(5, [[4, 4]]);
  const res = S.openCell(run, 0, 0);
  ok(S.safeLeft(run.board) > 0 || res.cleared);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (!(r === 4 && c === 4)) S.openCell(run, r, c);
  eq(S.safeLeft(run.board), 0); eq(run.phase, 'perk'); eq(run.offer.length, 2);
  ok(run.score > 24 * 10, 'bonus added'); eq(new Set(run.offer).size, 2);
});
t('shield perk: first mistake each board is free, second is not', () => {
  const run = mk(5, [[1, 1], [3, 3]], {shield: true});
  eq(S.openCell(run, 1, 1).kind, 'shield'); eq(run.hearts, 3); eq(run.board.st[6], S.FLAG);
  eq(S.openCell(run, 3, 3).kind, 'crack'); eq(run.hearts, 2);
});

t('perks: choosing applies effect, builds the next board, rejects unoffered ids', () => {
  const run = S.newRun(5); run.phase = 'perk'; run.offer = ['heart', 'peek'];
  eq(S.choosePerk(run, 'shield').ok, false); eq(run.phase, 'perk');
  const p0 = run.peeks, h0 = run.hearts;
  const r = S.choosePerk(run, 'peek');
  ok(r.ok); eq(run.peeks, p0 + 2); eq(run.hearts, h0); eq(run.level, 1); eq(run.phase, 'play'); eq(run.board.n, S.LEVELS[1].n);
  run.phase = 'perk'; run.offer = ['heart', 'peek']; S.choosePerk(run, 'heart'); eq(run.hearts, h0 + 1); ok(run.slots >= run.hearts);
});
t('perk offers are always two distinct valid options, even when maxed', () => {
  const run = S.newRun(9); run.hearts = S.MAX_HEARTS; run.shield = true; run.scout = 1;
  const o = S.offerPerks(run); eq(o.length, 2); ok(!o.includes('heart') && !o.includes('shield') && !o.includes('scout'));
});
t('scout perk opens two extra safe tiles on the next board', () => {
  const run = S.newRun(11); run.phase = 'perk'; run.offer = ['scout', 'peek'];
  const r = S.choosePerk(run, 'scout');
  ok(r.scouted.length >= 2); ok(r.scouted.every(o => !run.board.grid[o.r * run.board.n + o.c]), 'all safe');
});
t('last board cleared wins the run', () => {
  const run = mk(5, [[4, 4]]); run.level = 4;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (!(r === 4 && c === 4)) S.openCell(run, r, c);
  eq(run.phase, 'won'); ok(S.isOver(run));
});

t('generator: counts, safe start area, solvable for every level over many seeds', () => {
  for (let L = 0; L < 5; L++) for (let s = 1; s <= 25; s++) {
    const run = S.newRun(s * 101); run.level = L; const b = S.newBoard(run), cfg = S.LEVELS[L];
    eq(b.n, cfg.n); eq(b.grid.reduce((a, v) => a + v, 0), cfg.c, 'crack count');
    ok(!b.grid[b.start], 'start safe'); ok(S.orth(b.n, (b.start / b.n) | 0, b.start % b.n).every(([r, c]) => !b.grid[r * b.n + c]), 'start cascades');
    ok(b.intro.length >= 3, 'intro opens an area'); ok(b.intro.every(o => !b.grid[o.r * b.n + o.c]), 'intro safe');
    eq(b.opened, b.intro.length);
    ok(b.solvable, 'level ' + L + ' seed ' + s + ' not solvable');
  }
});
t('generator guarantee is real: perfect logic clears boards with zero hearts lost', () => {
  for (let L = 0; L < 5; L++) for (let s = 1; s <= 12; s++) {
    const run = S.newRun(s * 313 + L); run.level = L; S.newBoard(run); const h = run.hearts;
    solveAll(run);
    eq(run.hearts, h, 'no heart lost, level ' + L + ' seed ' + s);
    ok(run.phase === 'perk' || run.phase === 'won', 'cleared level ' + L + ' seed ' + s + ' phase ' + run.phase);
  }
});
t('solver is sound: deduced-safe never a crack, deduced-crack always a crack (partial states)', () => {
  const rng = K.rng(4242);
  for (let s = 1; s <= 30; s++) {
    const run = S.newRun(s * 17); run.level = s % 5; const b = S.newBoard(run);
    const open = [...b.intro]; // then open a few random safe tiles to make partial states
    for (let k = 0; k < 3; k++) { const hid = []; for (let i = 0; i < b.n * b.n; i++) if (!b.grid[i] && b.st[i] === S.HID) hid.push(i); if (hid.length) S.openCell(run, (hid[Math.floor(rng() * hid.length)] / b.n) | 0, hid[0] % b.n); }
    const n = b.n, st = new Int8Array(n * n), cn = new Int8Array(n * n), cs = new Int8Array(n * n);
    for (let i = 0; i < n * n; i++) { if (b.st[i] === S.OPEN) { st[i] = 0; const c = S.clueOf(n, b.grid, (i / n) | 0, i % n); cn[i] = c.n; cs[i] = c.s; } else st[i] = -1; }
    const d = S.deduce(n, st, cn, cs, b.total);
    ok(d.safe.every(i => !b.grid[i]), 'unsound safe'); ok(d.crack.every(i => b.grid[i]), 'unsound crack');
  }
});
t('solver finds a forced deduction on a tiny hand board', () => {
  // 3x3 grid, one crack at (0,2). Open (2,0),(2,1),(1,0),(1,1) region manually.
  const g = new Int8Array(9); g[2] = 1; const n = 3, st = new Int8Array(9).fill(-1), cn = new Int8Array(9), cs = new Int8Array(9);
  [[2, 0], [2, 1], [1, 0], [1, 1], [2, 2]].forEach(([r, c]) => { const i = r * 3 + c, k = S.clueOf(n, g, r, c); st[i] = 0; cn[i] = k.n; cs[i] = k.s; });
  const d = S.deduce(n, st, cn, cs, 1);
  eq(d.crack, [2]); ok(d.safe.includes(0) && d.safe.includes(1) && !d.safe.includes(2));
});

t('peek: spends a charge, always opens a safe tile, prefers deduced ones', () => {
  const run = S.newRun(77); const p0 = run.peeks;
  const res = S.peek(run); ok(res.ok); eq(run.peeks, p0 - 1); ok(res.opened.length >= 1);
  ok(!run.board.grid[res.r * run.board.n + res.c], 'peeked tile safe'); eq(run.hearts, 3);
  ok(res.deduced, 'solvable board offers a deduced tile');
  run.peeks = 0; eq(S.peek(run).ok, false);
});
t('peek with no deduction available still opens a safe tile', () => {
  const run = mk(5, [[1, 1], [3, 3]]); run.peeks = 1;
  const r = S.peek(run); ok(r.ok); ok(!run.board.grid[r.r * 5 + r.c]);
});

t('determinism: same seed gives identical boards, perks and play', () => {
  const play = seed => {
    const run = S.newRun(seed), log = [];
    for (let lvl = 0; lvl < 5 && run.phase === 'play'; lvl++) {
      log.push(Array.from(run.board.grid).join(''), run.board.start);
      solveAll(run); log.push(run.score);
      if (run.phase === 'perk') { log.push(run.offer.join(',')); S.choosePerk(run, run.offer[0]); }
    }
    return JSON.stringify(log);
  };
  eq(play(2024), play(2024)); ok(play(2024) !== play(2025), 'different seeds differ');
  const a = S.newRun(5).board.grid, b = S.newRun(5).board.grid; eq(Array.from(a), Array.from(b));
});
t('full run with perfect logic reaches won, keeps hearts and scores monotonically', () => {
  const run = S.newRun(31337); let prev = 0;
  for (let i = 0; i < 5; i++) {
    solveAll(run); ok(run.score > prev, 'score grows'); prev = run.score;
    if (run.phase === 'perk') S.choosePerk(run, run.offer[0]);
  }
  eq(run.phase, 'won'); ok(run.hearts >= 3, 'no hearts lost');
});
t('kit rng is the source of randomness (K.rng is seeded and stable)', () => {
  const a = K.rng(3), b = K.rng(3); eq([a(), a(), a()], [b(), b(), b()]);
});

console.log(n + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
