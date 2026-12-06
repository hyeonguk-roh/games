const B = require("./logic.js"), R = require("./reach.js"), assert = require("assert");
const t0 = Date.now();
// The checker itself: a 6-wide spike pit is jumpable, a 9-wide one isn't; a 3-high wall is climbable, a 4-high one isn't.
const mk = mid => ({rows: [...Array(14)].map((_, y) => (y === 10 ? ".P." : y > 10 ? "###" : "...") + mid[y] + (y === 10 ? "...E.." : y > 10 ? "######" : "......"))});
const gap = n => [...Array(14)].map((_, y) => y < 11 ? ".".repeat(n + 4) : y === 11 ? "##" + ".".repeat(n) + "##" : y === 12 ? "##" + "^".repeat(n) + "##" : "#".repeat(n + 4));
const wall = h => [...Array(14)].map((_, y) => y > 10 ? "######" : y >= 11 - h ? "..##.." : "......");
assert(R.reachable(mk(gap(6))).ok && !R.reachable(mk(gap(9))).ok);
assert(R.reachable(mk(wall(3))).ok && !R.reachable(mk(wall(4))).ok);
// Every generated level can be finished with the starting moves (no double jump, no dash).
for (let n = 1; n <= 20; n++) { const L = B.makeLevel(n); assert(L.rows.every(r => r.length === L.rows[0].length)); assert(R.reachable(L).ok, `level ${n} can be finished`); }
assert.deepEqual(B.makeLevel(7).rows, B.makeLevel(7).rows, "same level every time");
assert(B.makeLevel(15).rows[0].length > B.makeLevel(1).rows[0].length, "levels get longer");
// Stomping an enemy kills it and bounces you; walking into one hurts.
const W = B.parse({rows: [...Array(14)].map((_, y) => y === 10 ? ".P........" : y > 10 ? "##########" : "..........")});
W.enemies.push({type: "w", x: 5, y: 11, vx: 0, vy: 0, alive: true, t: 0});
let P = B.newPlayer(W, {}); P.x = 5; P.y = 9.5; P.vy = 6; P.ground = false; let ev = B.step(W, P, {});
for (let i = 0; i < 10 && !ev.includes("stomp"); i++) ev = B.step(W, P, {});
assert(ev.includes("stomp") && !W.enemies[0].alive && P.vy < 0);
W.enemies[0].alive = true; W.enemies[0].x = 3; P = B.newPlayer(W, {}); P.x = 2.2; P.y = 11; let hurt = false;
for (let i = 0; i < 30; i++) if (B.step(W, P, {right: true}).includes("hurt")) hurt = true;
assert(hurt);
console.log("ok", Date.now() - t0, "ms");
