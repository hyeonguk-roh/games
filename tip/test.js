const T = require("./logic.js"), assert = require("assert");
const seq = ws => { let k = 0; return () => (ws[k++ % ws.length] - 1) / 5 + .01; };
let G = T.newGame(seq([4, 3, 3, 2, 1]));            // weights 4,3,3,2,1...
assert.equal(G.w, 4);
let p = T.place(G, 5);                             // 4 on +2 -> tilt 8
assert(p.safe && T.tilt(G.stacks) === 8);
T.place(G, 2);                                     // 3 on -2 -> tilt 2
T.place(G, 5); T.place(G, 2);                      // +2 stack 4+3=7 (tilt 8), then 2 on -2 -> stack 5, tilt 4
assert.equal(T.tilt(G.stacks), 4);
p = T.preview({...G, w: 3}, 5);                    // 7+3 = 10 on +2 clears; tilt back to -10
assert(p.clear && p.tilt === -10 && p.safe);
G.w = 3; T.place(G, 5); assert.equal(G.clears, 1); assert.equal(G.stacks[5].length, 0); assert.equal(G.score, 5 + 30);
assert(!T.preview({...G, w: 5, stacks: G.stacks.map((s, i) => i === 0 ? [8] : s)}, 0).fits, "stack cannot pass 10");
G.w = 5; T.place(G, 0); assert.equal(G.over, "tipped");   // -10 + 5*-4 = -30
assert.equal(T.limit(0), 12); assert.equal(T.limit(16), 10); assert.equal(T.limit(999), 5);
// A careful bot survives far longer than a random one: the game rewards thinking.
const bot = smart => { const G = T.newGame(); let n = 0; while (!G.over && n < 3000) { const ok = T.SLOTS.map((_, i) => i).filter(i => T.preview(G, i).safe);
  const i = smart ? ok.sort((a, b) => { const A = T.preview(G, a), B = T.preview(G, b); return (B.clear - A.clear) || Math.abs(A.tilt) - Math.abs(B.tilt); })[0] : ok[Math.floor(Math.random() * ok.length)]; T.place(G, i); n++; } return n; };
const avg = s => { let t = 0; for (let i = 0; i < 200; i++) t += bot(s); return t / 200; };
assert(avg(true) > 1.5 * avg(false));
const a = T.rng("tip-2026-12-14"), b = T.rng("tip-2026-12-14"), c = T.rng("tip-2026-12-15");
const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
assert.deepEqual(sa, sb); assert.notDeepEqual(sa, sc); assert(sa.every(x => x >= 0 && x < 1));
assert.equal(T.dayKey(new Date(2026, 0, 5)), "2026-01-05");
console.log("ok");
