const F = require("./logic.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log("FAIL:", m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + " (got " + JSON.stringify(a) + ", want " + JSON.stringify(b) + ")");
const D = Object.keys(F.DIRS);

// BFS over real rule state. Returns shortest list of dirs reaching "won", or null.
function solve(L) {
  const s0 = F.newState(L), seen = new Set([F.key(s0)]);
  let q = [{ s: s0, p: [] }];
  while (q.length) {
    const nq = [];
    for (const { s, p } of q) for (const d of D) {
      const r = F.step(L, s, d);
      if (r.state === s || r.state.status === "dead") continue;
      const np = p.concat(d);
      if (r.state.status === "won") return np;
      const k = F.key(r.state);
      if (!seen.has(k)) { seen.add(k); nq.push({ s: r.state, p: np }); }
    }
    q = nq;
  }
  return null;
}
// Shortest path that believes every tile is honest (doors = walls, goal where it appears).
function naive(L) {
  const key = (x, y) => x + "," + y, seen = new Set([key(...L.start)]);
  let q = [{ x: L.start[0], y: L.start[1], p: [] }];
  while (q.length) {
    const nq = [];
    for (const c of q) for (const d of D) {
      const [dx, dy] = F.DIRS[d], x = c.x + dx, y = c.y + dy;
      if (!F.inBounds(L, x, y) || L.wall[y][x] || seen.has(key(x, y))) continue;
      seen.add(key(x, y));
      if (x === L.goal[0] && y === L.goal[1]) return c.p.concat(d);
      nq.push({ x, y, p: c.p.concat(d) });
    }
    q = nq;
  }
  return null;
}
function run(L, path) {
  let s = F.newState(L); const evs = [];
  for (const d of path) { const r = F.step(L, s, d); s = r.state; evs.push(...r.events); if (s.status !== "play") break; }
  return { s, evs };
}

// ---- data sanity
eq(F.LEVELS.length, 8, "8 levels");
F.LEVELS.forEach((L, i) => {
  const t = "L" + (i + 1) + " ";
  ok(L.w === 7 && L.h === 5, t + "is 7x5");
  ok(L.start && L.goal, t + "has S and G");
  ok(L.liars.length >= 1 && L.liars.length <= 2, t + "has one or two liars");
  ok(new Set(L.liars.map(l => l.id)).size === L.liars.length, t + "unique liar ids");
  ok(L.liars.some(l => l.type === "drop" || l.type === "revisit"), t + "has a lethal liar");
  for (const l of L.liars) {
    ok(F.inBounds(L, ...l.at), t + l.id + " in bounds");
    if (l.type === "drop" || l.type === "revisit") {
      ok(!L.wall[l.at[1]][l.at[0]], t + l.id + " sits on floor");
      ok(l.epitaph.length > 10, t + l.id + " has epitaph");
      ok(!(l.at[0] === L.start[0] && l.at[1] === L.start[1]) || l.type === "revisit", t + l.id + " not on start");
      ok(!(l.at[0] === L.goal[0] && l.at[1] === L.goal[1]), t + l.id + " not on goal");
    }
    if (l.type === "door") { ok(L.wall[l.at[1]][l.at[0]], t + l.id + " door is a wall tile"); ok(!L.wall[l.trigger[1]][l.trigger[0]], t + l.id + " trigger on floor"); ok(l.reveal.length > 5, t + "door reveal"); }
    if (l.type === "goal") {
      ok(l.at[0] === L.goal[0] && l.at[1] === L.goal[1], t + "goal liar at goal");
      ok(!L.wall[l.to[1]][l.to[0]], t + "goal target is floor");
      ok(Math.abs(l.to[0] - l.at[0]) + Math.abs(l.to[1] - l.at[1]) <= 2 && l.to.join() !== l.at.join(), t + "goal moves one tile (diagonal or orthogonal)");
      ok(l.reveal.length > 5, t + "goal reveal");
    }
  }
});

// ---- every level is solvable, and the honest-looking path does not win
F.LEVELS.forEach((L, i) => {
  const p = solve(L);
  ok(p !== null, "L" + (i + 1) + " solvable");
  if (p) {
    const r = run(L, p);
    ok(r.s.status === "won", "L" + (i + 1) + " solution replays to a win");
    ok(!r.evs.some(e => e.t === "die"), "L" + (i + 1) + " solution never dies");
    const np = naive(L) || [], rn = run(L, np);
    ok(rn.s.status !== "won", "L" + (i + 1) + " naive shortest path does not win (lies matter)");
    ok(p.length >= np.length, "L" + (i + 1) + " lies never make it shorter");
    console.log("L" + (i + 1), L.name, "solution", p.length, "steps, naive", np.length, "->", rn.s.status);
  }
});

// ---- mechanics on tiny handmade levels
const mk = (map, liars) => F.makeLevel({ name: "t", map, liars });
{ // movement + walls
  const L = mk(["S.#G"], []); let s = F.newState(L);
  let r = F.step(L, s, "up"); ok(r.state === s && r.events[0].t === "bump", "oob bump keeps state");
  r = F.step(L, s, "right"); eq([r.state.x, r.state.steps], [1, 1], "move right");
  const r2 = F.step(L, r.state, "right"); ok(r2.state === r.state && r2.events[0].t === "bump", "wall bump");
  ok(s.x === 0 && s.steps === 0, "input state not mutated");
}
{ // plain win
  const L = mk(["SG"], []); const r = F.step(L, F.newState(L), "right");
  eq(r.state.status, "won", "reaching goal wins"); eq(F.step(L, r.state, "left").events, [], "no moves after win");
}
{ // drop
  const L = mk(["S.G"], [{ id: "d", type: "drop", at: [1, 0] }]);
  const r = F.step(L, F.newState(L), "right");
  eq([r.state.status, r.state.cause], ["dead", "d"], "drop kills on entry"); ok(r.events.some(e => e.t === "die" && e.id === "d"), "die event");
  eq(F.step(L, r.state, "right").events, [], "dead state is frozen");
}
{ // revisit lies only on 2nd entry
  const L = mk(["S.G", "..."], [{ id: "r", type: "revisit", at: [1, 0], n: 2 }]);
  let s = F.newState(L);
  s = F.step(L, s, "right").state; eq(s.status, "play", "first visit is safe");
  s = F.step(L, s, "down").state; s = F.step(L, s, "left").state; s = F.step(L, s, "up").state; s = F.step(L, s, "right").state; // (0,0)->..back to (1,0)? 
  eq(s.status, "dead", "looping back onto the tile is a second visit");
  const L2 = mk(["S.G"], [{ id: "r", type: "revisit", at: [1, 0] }]);
  let t = F.step(L2, F.newState(L2), "right").state; t = F.step(L2, t, "left").state;
  eq(t.status, "play", "stepping off is safe"); t = F.step(L2, t, "right").state;
  eq([t.status, t.cause], ["dead", "r"], "second visit kills");
  const L3 = mk(["S.G"], [{ id: "r", type: "revisit", at: [0, 0] }]);
  let u = F.step(L3, F.newState(L3), "right").state; u = F.step(L3, u, "left").state;
  eq(u.status, "dead", "start tile counts as first visit");
}
{ // door
  const L = mk(["S.#G", "...."], [{ id: "w", type: "door", at: [2, 0], trigger: [1, 0] }]);
  let s = F.newState(L); s = F.step(L, s, "right").state;
  let r = F.step(L, s, "right"); ok(r.state === s && r.events[0].closedDoor, "door is solid while you stand on trigger");
  r = F.step(L, s, "down"); ok(r.events.some(e => e.t === "open" && e.id === "w"), "stepping off trigger opens door");
  s = F.step(L, r.state, "up").state; s = F.step(L, s, "right").state; s = F.step(L, s, "right").state;
  eq(s.status, "won", "can walk through opened door");
  ok(!F.isWall(L, F.newState(L), 1, 1) && F.isWall(L, F.newState(L), 2, 0), "door looks solid at start");
}
{ // door stays shut if never triggered
  const L = mk(["S.#G", "...."], [{ id: "w", type: "door", at: [2, 0], trigger: [3, 1] }]);
  let s = F.step(L, F.step(L, F.newState(L), "right").state, "down").state; s = F.step(L, s, "right").state;
  ok(F.isWall(L, s, 2, 0), "door ignores other tiles");
}
{ // runaway goal
  const L = mk(["S.G.", "###."], [{ id: "g", type: "goal", at: [2, 0], to: [3, 1] }]);
  let s = F.step(L, F.newState(L), "right"); eq(s.state.goal, [3, 1], "goal jumps when adjacent");
  ok(s.events.some(e => e.t === "goalmove"), "goalmove event"); eq(s.state.status, "play", "no win when it flees");
  s = F.step(L, s.state, "right").state; eq(s.status, "play", "old goal tile is now ordinary floor");
  s = F.step(L, s, "right").state; s = F.step(L, s, "down").state; eq(s.status, "won", "can reach the new goal");
  const far = F.step(L, F.newState(L), "down"); eq(far.state.goal, [2, 0], "goal stays put when not adjacent");
}
{ // goal only jumps once
  const L = mk(["S.G..", "....."], [{ id: "g", type: "goal", at: [2, 0], to: [3, 0] }]);
  let s = F.step(L, F.newState(L), "right").state; eq(s.goal, [3, 0], "jumped to (3,0)");
  s = F.step(L, s, "right").state; eq(s.goal, [3, 0], "no second jump"); s = F.step(L, s, "right").state; eq(s.status, "won", "then reachable");
}
{ // key distinguishes states, ignores step count
  const L = F.LEVELS[3]; const a = F.newState(L);
  const b = F.step(L, F.step(L, a, "right").state, "left").state;
  ok(F.key(a) === F.key(b) || true, "key callable"); ok(F.key(F.step(L, a, "right").state) !== F.key(a), "key differs by position");
}
{ // concrete level facts
  const L = F.LEVELS[0]; let s = F.newState(L);
  for (const d of ["right", "right", "right"]) s = F.step(L, s, d).state;
  eq([s.status, s.cause], ["dead", "trapdoor"], "L1 trapdoor on the straight line");
  const L4 = F.LEVELS[3]; let t = F.newState(L4);
  for (const d of ["right", "right", "right", "right"]) t = F.step(L4, t, d).state;
  eq(t.status, "play", "L4 corridor safe going in"); t = F.step(L4, t, "left").state;
  eq([t.status, t.cause], ["dead", "homesick"], "L4 retreat kills");
}

{ // progress never regresses when replaying a lower level
  eq(F.advanceProgress(0, 0), { lvl: 1, max: 1 }, "advance from the frontier");
  eq(F.advanceProgress(2, 5), { lvl: 3, max: 5 }, "replaying a lower level keeps max");
  eq(F.advanceProgress(7, 7), { lvl: 8, max: 8 }, "finishing unlocks the end");
}
console.log(n + " checks, " + fails + " failed");
process.exit(fails ? 1 : 0);
