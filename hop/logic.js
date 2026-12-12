// Hop: each square holds a jump length. From your square jump exactly that far up, down, left or right,
// onto a square you haven't stood on. Every board is built from a hidden route that visits every square.
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function gen(n, r, maxV = n - 1) {
  const N = n * n;
  for (;;) {
    const start = Math.floor(r() * N), seen = new Uint8Array(N), path = [start]; seen[start] = 1; let budget = 30000;
    const step = () => {
      if (path.length === N) return true; if (--budget < 0) return false;
      const c = path[path.length - 1], x = c % n, y = (c / n) | 0, opts = [];
      for (const [dx, dy] of DIR4) for (let d = 1; d <= maxV; d++) { const xx = x + dx * d, yy = y + dy * d; if (xx < 0 || yy < 0 || xx >= n || yy >= n) break; const j = yy * n + xx; if (!seen[j]) opts.push(j); }
      for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
      for (const j of opts) { seen[j] = 1; path.push(j); if (step()) return true; path.pop(); seen[j] = 0; }
      return false;
    };
    if (!step()) continue;
    const v = Array(N);
    for (let i = 0; i < N - 1; i++) { const a = path[i], b = path[i + 1]; v[a] = Math.abs(a % n - b % n) + Math.abs(((a / n) | 0) - ((b / n) | 0)); }
    v[path[N - 1]] = 1 + Math.floor(r() * maxV);
    return {n, v, start, route: path};
  }
}
function jumps(B, seen, c) {
  const n = B.n, x = c % n, y = (c / n) | 0, d = B.v[c], o = [];
  for (const [dx, dy] of DIR4) { const xx = x + dx * d, yy = y + dy * d; if (xx >= 0 && yy >= 0 && xx < n && yy < n && !seen[yy * n + xx]) o.push(yy * n + xx); }
  return o;
}
const sizeFor = level => level <= 3 ? 4 : level <= 12 ? 5 : 6;
const board = level => gen(sizeFor(level), K.rng(level * 7919 + 17));
// Stars for squares visited: all = 3, 90% = 2, 70% = 1.
const stars = (k, N) => k === N ? 3 : k >= Math.ceil(N * .9) ? 2 : k >= Math.ceil(N * .7) ? 1 : 0;
const shareText = (level, k, N) => `Hop level ${level} ${"★".repeat(stars(k, N))}${"☆".repeat(3 - stars(k, N))} (${k}/${N} squares)\nhttps://hyeonguk-roh.github.io/games/hop/`;
const totalStars = b => Object.values(b || {}).reduce((a, v) => a + (+v || 0), 0);
if (typeof module !== "undefined") module.exports = {gen, jumps, sizeFor, stars, board, shareText, totalStars};
