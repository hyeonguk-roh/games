// Drop: marbles fall through rows of switches. A switch pushes the marble one column left or right
// (it stays put at the edge), then flips. Drop marbles so they land in the bins in the order shown.
function drop(sw, cols, c) {                       // mutates sw; returns the column at each row, last = bin
  const path = [c];
  for (const row of sw) { const s = row[c]; row[c] ^= 1; c = Math.min(cols - 1, Math.max(0, c + (s ? 1 : -1))); path.push(c); }
  return path;
}
const copy = sw => sw.map(r => r.slice());
function tier(n) { return n <= 3 ? [3, 4, 4] : n <= 8 ? [4, 5, 6] : n <= 15 ? [4, 5, 8] : [5, 6, 9]; }
// How often a player who only makes sure the NEXT marble is right would still win (lower = needs more planning).
function shortSighted(L, r, tries = 30) {
  let wins = 0;
  for (let t = 0; t < tries; t++) {
    const sw = copy(L.sw); let ok = true;
    for (const bin of L.seq) { const good = []; for (let c = 0; c < L.cols; c++) { const p = drop(copy(sw), L.cols, c); if (p[p.length - 1] === bin) good.push(c); }
      if (!good.length) { ok = false; break; } drop(sw, L.cols, good[Math.floor(r() * good.length)]); }
    wins += ok;
  }
  return wins / tries;
}
function level(n, r = K.rng(n * 15485863 + 11)) {
  const [rows, cols, balls] = tier(n), hi = Math.max(.25, .95 - .05 * n), lo = Math.max(0, hi - .45);
  for (let tries = 0; ; tries++) {
    const sw = [...Array(rows)].map(() => [...Array(cols)].map(() => r() < .5 ? 1 : 0)), play = copy(sw), seq = [], sol = [];
    for (let i = 0; i < balls; i++) { const c = Math.floor(r() * cols), p = drop(play, cols, c); sol.push(c); seq.push(p[p.length - 1]); }
    const L = {sw, seq, sol, cols, rows}, w = shortSighted(L, r);
    if ((w >= lo && w <= hi) || tries > 400) return L;
  }
}
const shareText = (level, miss) => { const st = miss === 0 ? 3 : miss <= 2 ? 2 : 1; return `Drop level ${level} ${"★".repeat(st)}${"☆".repeat(3 - st)} (${miss} miss${miss === 1 ? "" : "es"})\nhttps://hyeonguk-roh.github.io/games/drop/`; };
const totalStars = b => Object.values(b || {}).reduce((a, v) => a + (+v || 0), 0);
if (typeof module !== "undefined") module.exports = {drop, copy, tier, shortSighted, level, shareText, totalStars};
