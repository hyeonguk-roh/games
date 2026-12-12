// Twin: one input moves both tokens. Blue moves the way you press; orange moves mirrored (left and right swap).
// A token that would hit a wall or the edge stays put. Get both onto their own rings at the same time.
const DIRS = {up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]};
function step(L, p, dx, dy) { const x = p % L.w + dx, y = ((p / L.w) | 0) + dy; return x < 0 || y < 0 || x >= L.w || y >= L.h || L.wall[y * L.w + x] ? p : y * L.w + x; }
const move = (L, s, d) => { const [dx, dy] = DIRS[d]; return [step(L, s[0], dx, dy), step(L, s[1], -dx, dy)]; };
const won = (L, s) => s[0] === L.g[0] && s[1] === L.g[1];
function solve(L) {                                    // fewest moves (breadth-first over both positions)
  const key = s => s[0] * 1000 + s[1], seen = new Set([key(L.s)]); let q = [L.s];
  for (let d = 0; q.length; d++) { const nq = []; for (const s of q) { if (won(L, s)) return d; for (const k in DIRS) { const t = move(L, s, k); if (!seen.has(key(t))) { seen.add(key(t)); nq.push(t); } } } q = nq; }
  return -1;
}
// Harder levels need more moves beyond the obvious walk, i.e. more use of walls to shift one token against the other.
function level(n, r = K.rng(n * 104729 + 3)) {
  const size = n <= 4 ? 5 : n <= 14 ? 6 : 7, lo = Math.min(1 + Math.floor((n - 1) / 2), 9), hi = lo + 2;
  const man = (a, b) => Math.abs(a % size - b % size) + Math.abs(((a / size) | 0) - ((b / size) | 0));
  for (;;) {
    const wall = [...Array(size * size)].map(() => r() < .22), free = [...wall.keys()].filter(i => !wall[i]), pick = () => free[Math.floor(r() * free.length)];
    const L = {w: size, h: size, wall, s: [pick(), pick()], g: [pick(), pick()]};
    if (new Set([...L.s, ...L.g]).size < 4) continue;
    const m = solve(L), extra = m - Math.max(man(L.s[0], L.g[0]), man(L.s[1], L.g[1]));
    if (m >= 4 && m <= 22 && extra >= lo && extra <= hi) { L.par = m; return L; }
  }
}
const stars = (moves, par) => moves <= par ? 3 : moves <= par + 4 ? 2 : 1;
const shareText = (level, moves, par) => `Twin level ${level} ${"★".repeat(stars(moves, par))}${"☆".repeat(3 - stars(moves, par))} (${moves} moves, best ${par})\nhttps://hyeonguk-roh.github.io/games/twin/`;
const totalStars = b => Object.values(b || {}).reduce((a, v) => a + (+v || 0), 0);
if (typeof module !== "undefined") module.exports = {DIRS, move, won, solve, level, stars, shareText, totalStars};
