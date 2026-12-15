const A = require("./logic.js"), assert = require("assert");
assert.deepEqual(A.line(A.at(0, 0), A.at(3, 0)).sort((a, b) => a - b), [1, 2, 4, 5], "whole row, edge to edge");
assert.deepEqual(A.line(A.at(0, 0), A.at(2, 2)).sort((a, b) => a - b), [A.at(1, 1), A.at(3, 3), A.at(4, 4), A.at(5, 5)]);
assert.equal(A.line(A.at(0, 0), A.at(1, 0)).length, 4, "neighbours still fire along the row");
let G = A.newGame(() => .99);
G.foes = [{i: A.at(2, 6), hp: 1}, {i: A.at(3, 6), hp: 2}];
const r = A.swap(G, 0, 2);                         // (1,6) <-> (4,6): line covers (2,6),(3,6)
assert.equal(r.dead, 1); assert.equal(G.foes[0].hp, 1); assert.equal(G.kills, 1);
assert.equal(A.swap(G, 2, 0), null, "same pair can't swap twice in a turn");
assert(A.step(G, 1, A.at(3, 6)) === false, "can't step onto an enemy");
assert(A.step(G, 1, A.at(2, 7)));
assert.equal(G.acts, 0);
// The foe at (3,6) is next to a unit, so it strikes and is spent.
assert.equal(A.intents(G)[0], -1); assert.equal(A.endTurn(G), 1); assert.equal(G.hearts, 4); assert(!G.foes.some(f => f.i === A.at(3, 6)));
// Thinking pays: a bot that plans both actions lasts far longer than one acting at random.
const clone = G => ({...G, units: G.units.slice(), foes: G.foes.map(f => ({...f})), swapped: G.swapped.slice()});
function acts(G) { const o = []; for (let u = 0; u < 3; u++) for (let v = u + 1; v < 3; v++) o.push(["s", u, v]);
  for (let u = 0; u < 3; u++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const [x, y] = A.xy(G.units[u]), t = A.at(x + dx, y + dy); if (t >= 0 && (dx || dy)) o.push(["m", u, t]); } return o; }
const apply = (G, a) => a[0] === "s" ? A.swap(G, a[1], a[2]) !== null : A.step(G, a[1], a[2]);
const evalG = G => { const nx = A.intents(G), L = [A.line(G.units[0], G.units[1]), A.line(G.units[0], G.units[2]), A.line(G.units[1], G.units[2])].flat(); return G.kills * 10 - nx.filter(x => x === -1).length * 12 - G.foes.reduce((s, f) => s + f.hp, 0) + nx.filter(x => x >= 0 && L.includes(x)).length * 4; };
function smartTurn(G) { let best = null, bv = -1e9;
  for (const a of acts(G)) { const g1 = clone(G); if (!apply(g1, a)) continue; for (const b of acts(g1)) { const g2 = clone(g1); if (!apply(g2, b)) continue; const v = evalG(g2); if (v > bv) { bv = v; best = [a, b]; } } }
  if (best) for (const a of best) apply(G, a); }
function randTurn(G) { for (let k = 0; k < 2; k++) { const o = acts(G).filter(a => apply(clone(G), a)); if (o.length) apply(G, o[Math.floor(Math.random() * o.length)]); } }
function run(f) { const G = A.newGame(); while (!G.over && G.turn < 200) { f(G); A.endTurn(G); } return G.turn; }
const avg = (f, n) => { let t = 0; for (let i = 0; i < n; i++) t += run(f); return t / n; };
const smart = avg(smartTurn, 12), rand = avg(randTurn, 100);
assert(smart > 2.5 * rand, `planner ${smart} vs random ${rand}`);
console.log("ok", "turns survived: planner", smart.toFixed(1), "random", rand.toFixed(1));
// Daily run: the same seed gives the same arrivals for every player.
{ const K = require("../kit/kit.js"), a = A.newGame(K.rng(42)), b = A.newGame(K.rng(42)), c = A.newGame(K.rng(43));
  for (let t = 0; t < 12; t++) { assert.deepEqual(a.warn, b.warn); A.endTurn(a); A.endTurn(b); if (a.over) break; }
  assert(JSON.stringify(a.warn) === JSON.stringify(b.warn)); void c; console.log("ok daily seed"); }
