// Arc: you have three units and two actions a turn. An action is a step (one square, any direction, onto an empty square)
// or a swap: two units trade places and lightning runs along the straight line between them, hitting every enemy on it.
// Each pair can swap once a turn. Enemies step toward the nearest unit; one that starts its turn next to a unit
// strikes it: you lose a heart and that enemy is spent.
const W = 6, H = 8;
const xy = i => [i % W, (i / W) | 0], at = (x, y) => x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1;
// Squares on the straight line through a and b, edge to edge (a and b themselves excluded).
function line(a, b) {
  const [x0, y0] = xy(a), [x1, y1] = xy(b), dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), out = new Set();
  if (!len) return [];
  for (let t = -20; t <= 20; t += .05) { const j = at(Math.round(x0 + dx / len * t), Math.round(y0 + dy / len * t)); if (j >= 0 && j !== a && j !== b) out.add(j); }
  return [...out];
}
const near = (a, b) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return Math.max(Math.abs(ax - bx), Math.abs(ay - by)) === 1; };
function newGame(r = Math.random) {
  const G = {units: [at(1, 6), at(3, 7), at(4, 6)], foes: [], hearts: 5, turn: 1, kills: 0, acts: 2, swapped: [], warn: [], r, over: false};
  G.warn = spawnPlan(G); return G;
}
// Next turn's arrivals are shown in advance on the top row.
function spawnPlan(G) {
  const n = Math.min(4, (G.turn % 2 ? 1 : 0) + Math.floor(G.turn / 7) + (G.r() < .25 ? 1 : 0)), cols = [0, 1, 2, 3, 4, 5].sort(() => G.r() - .5);
  return cols.slice(0, n).map(x => ({i: at(x, 0), hp: G.turn > 6 && G.r() < Math.min(.5, G.turn / 40) ? 2 : 1}));
}
const occupied = (G, i) => G.units.includes(i) || G.foes.some(f => f.i === i);
function step(G, u, to) {
  if (G.over || G.acts < 1 || !near(G.units[u], to) || to < 0 || occupied(G, to)) return false;
  G.units[u] = to; G.acts--; return true;
}
function swap(G, u, v) {
  const key = [u, v].sort().join();
  if (G.over || G.acts < 1 || u === v || G.swapped.includes(key)) return null;
  const path = line(G.units[u], G.units[v]), hit = [];
  for (const f of G.foes) if (path.includes(f.i)) { f.hp--; hit.push(f.i); }
  const dead = G.foes.filter(f => f.hp <= 0).length; G.kills += dead; G.foes = G.foes.filter(f => f.hp > 0);
  [G.units[u], G.units[v]] = [G.units[v], G.units[u]]; G.swapped.push(key); G.acts--;
  return {path, hit, dead};
}
// Where each enemy will go (or -1 = it attacks). Shown to the player before ending the turn.
function intents(G) {
  const taken = new Set(G.units), out = [];
  for (const f of G.foes) {
    if (G.units.some(u => near(u, f.i))) { out.push(-1); taken.add(f.i); continue; }
    const [fx, fy] = xy(f.i); let best = f.i, bd = Infinity;
    const dist = i => Math.min(...G.units.map(u => { const [ux, uy] = xy(u), [x, y] = xy(i); return Math.max(Math.abs(ux - x), Math.abs(uy - y)) * 10 + Math.abs(ux - x) + Math.abs(uy - y); }));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = at(fx + dx, fy + dy); if (j < 0 || taken.has(j)) continue; const d = dist(j); if (d < bd) { bd = d; best = j; } }
    taken.add(best); out.push(best);
  }
  return out;
}
function endTurn(G) {
  if (G.over) return;
  const plan = intents(G); let hits = 0;
  G.foes.forEach((f, k) => { if (plan[k] === -1) { hits++; f.hp = 0; } else f.i = plan[k]; });
  G.foes = G.foes.filter(f => f.hp > 0);
  G.hearts -= hits;
  for (const w of G.warn) if (!occupied(G, w.i)) G.foes.push({i: w.i, hp: w.hp});
  G.turn++; G.acts = 2; G.swapped = []; G.warn = spawnPlan(G);
  if (G.hearts <= 0) { G.hearts = 0; G.over = true; }
  return hits;
}
if (typeof module !== "undefined") module.exports = {W, H, xy, at, line, near, newGame, step, swap, intents, endTurn};
