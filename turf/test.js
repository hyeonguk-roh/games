const T = require("./logic.js"), assert = require("assert");
// Capture: walk a loop out of home and back.
let W = T.newWorld(20); const p = T.addPlayer(W, "me", "#000", false, () => .5);
const start = T.area(W, p.id); assert.equal(start, 25);
p.dir = "up"; const path = ["up", "up", "up", "right", "right", "right", "right", "down", "down", "down", "left", "left"];
for (const d of path) { T.turn(p, d); T.stepWorld(W); }
assert(p.alive); assert(T.area(W, p.id) > start + 10, "loop captured");
// Crossing your own trail ends you.
W = T.newWorld(20); const q = T.addPlayer(W, "me", "#000", false, () => .5); q.dir = "up";
for (const d of ["up", "up", "up", "up", "right", "down", "left"]) { T.turn(q, d); T.stepWorld(W); }
assert(!q.alive);
// Cutting another player's trail knocks them out and counts a kill.
W = T.newWorld(30); const a = T.addPlayer(W, "a", "#000", false, () => .2), b = T.addPlayer(W, "b", "#111", false, () => .8);
W.trail[(b.y) * 30 + a.x] = b.id; b.trailCells.push(b.y * 30 + a.x);   // pretend b left a trail in a's column
a.y = b.y + 1; a.dir = "up"; T.stepWorld(W);
assert(!b.alive && a.kills === 1);
// Bots: a world of bots keeps running, captures land and sometimes knocks each other out.
W = T.newWorld(80); for (let k = 0; k < 10; k++) T.addPlayer(W, T.NAMES[k], T.COLORS[k], true);
let caps = 0, kills = 0, selfOut = 0;
for (let s = 0; s < 3000; s++) { for (const b of W.players) T.botThink(W, b); for (const e of T.stepWorld(W)) { if (e.type === "capture") caps++; if (e.type === "kill") { kills++; if (!e.by) selfOut++; } }
  for (const b of W.players) if (!b.alive && W.step - b.diedAt > 20) T.spawn(W, b); }
console.log(`ok  bot captures ${caps}, knockouts ${kills} (${selfOut} by walls/own trail) in 3000 steps`);
assert(caps > 200 && kills > 3 && selfOut < kills);

assert.equal(T.milestone(4.9, 5), 5); assert.equal(T.milestone(5, 5.5), 0); assert.equal(T.milestone(4, 12), 10); assert.equal(T.milestone(0, 80), 75);
assert(T.shareText(12.34, 1, 65, 2).includes("12.3%") && T.shareText(1, 2, 5, 1).includes("2 knockouts") && T.shareText(1, 1, 5, 1).includes("1 knockout,"));
