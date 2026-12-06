// Zip: draw one path through every square, passing the numbers in order.
const nbrs = (i, n) => { const y = Math.floor(i / n), x = i % n, o = []; if (y) o.push(i - n); if (y < n - 1) o.push(i + n); if (x) o.push(i - 1); if (x < n - 1) o.push(i + 1); return o; };
// Random path through every cell: depth-first, preferring cells with fewest exits (Warnsdorff), with backtracking.
function hamPath(n, r) {
  for (;;) {
    const start = Math.floor(r() * n * n), path = [start], seen = new Set(path); let steps = 0;
    const go = () => {
      if (path.length === n * n) return true;
      if (++steps > 20000) return false;
      const here = path[path.length - 1];
      const opts = K.shuffle(nbrs(here, n).filter(j => !seen.has(j)), r).map(j => [j, nbrs(j, n).filter(k => !seen.has(k)).length]).sort((a, b) => a[1] - b[1]);
      for (const [j] of opts) { path.push(j); seen.add(j); if (go()) return true; path.pop(); seen.delete(j); }
      return false;
    };
    if (go()) return path;
  }
}
function daily(day) {
  const r = K.rng(day * 31 + 3), n = [7, 6, 6, 6, 7, 6, 7][((day + 5) % 7 + 7) % 7], path = hamPath(n, r);
  const k = n === 6 ? 8 : 10, at = new Set([0, path.length - 1]);
  while (at.size < k) at.add(1 + Math.floor(r() * (path.length - 2)));
  const nums = {}; [...at].sort((a, b) => a - b).forEach((p, idx) => nums[path[p]] = idx + 1);
  return {n, nums, k, solution: path};
}
// Can the player's path move onto cell j next?
function canStep(path, j, P) {
  const last = path[path.length - 1];
  if (path.includes(j) || !nbrs(last, P.n).includes(j)) return false;
  if (P.nums[j]) { const reached = Math.max(0, ...path.map(i => P.nums[i] || 0)); return P.nums[j] === reached + 1; }
  return true;
}
const solved = (path, P) => path.length === P.n * P.n && P.nums[path[path.length - 1]] === P.k;
if (typeof module !== "undefined") { global.K = require("../kit/kit.js"); module.exports = {nbrs, hamPath, daily, canStep, solved}; }
