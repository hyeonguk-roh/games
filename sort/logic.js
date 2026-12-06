// Ball sort: tubes hold up to CAP balls (bottom first). Move the top run onto an empty tube or a matching top.
const CAP = 4;
const topOf = t => t[t.length - 1];
function canMove(ts, a, b) { const A = ts[a], B = ts[b]; return a !== b && A.length && B.length < CAP && (!B.length || topOf(B) === topOf(A)); }
function move(ts, a, b) {
  if (!canMove(ts, a, b)) return null;
  const n = ts.map(t => t.slice()), c = topOf(n[a]);
  while (n[a].length && topOf(n[a]) === c && n[b].length < CAP) n[b].push(n[a].pop());
  return n;
}
const done = ts => ts.every(t => !t.length || (t.length === CAP && t.every(x => x === t[0])));
// Depth-first search with a node budget; true if solvable within it.
function solvable(ts, budget = 60000) {
  const seen = new Set(); let nodes = 0;
  const key = s => s.map(t => t.join(",")).sort().join("|");
  return (function dfs(s) {
    if (done(s)) return true;
    if (++nodes > budget) return false;
    const k = key(s); if (seen.has(k)) return false; seen.add(k);
    for (let a = 0; a < s.length; a++) for (let b = 0; b < s.length; b++) {
      if (!canMove(s, a, b)) continue;
      // Skip pointless moves: a full single-colour tube, or moving a whole tube into an empty one.
      if (!s[b].length && s[a].every(x => x === s[a][0])) continue;
      const n = move(s, a, b); if (dfs(n)) return true;
    }
    return false;
  })(ts);
}
function level(L) {
  const colors = Math.min(3 + Math.floor((L - 1) / 3), 10), r = K.rng(L * 977 + 13);
  for (;;) {
    const balls = K.shuffle([...Array(colors)].flatMap((_, c) => Array(CAP).fill(c)), r);
    const ts = [...Array(colors)].map((_, i) => balls.slice(i * CAP, i * CAP + CAP)).concat([[], []]);
    if (!done(ts) && solvable(ts)) return ts;
  }
}
if (typeof module !== "undefined") { global.K = require("../kit/kit.js"); module.exports = {CAP, canMove, move, done, solvable, level}; }
