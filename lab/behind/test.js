const M = require("./logic.js"), assert = require("assert");
const {N, C} = M;

let tight = 0, worst = 1e9;
for (let seed = 1; seed <= 300; seed++) {
  const H = M.house(seed);
  // Every room reachable, lamps spread out and away from the door, nothing on top of anything else.
  assert.ok(M.bfs(H, H.start).dist.every(d => d >= 0), "connected " + seed);
  assert.equal(new Set([H.start, ...H.lamps, ...H.batteries]).size, 1 + 5 + 4, "distinct " + seed);
  const fromStart = M.bfs(H, H.start).dist;
  for (const l of H.lamps) assert.ok(fromStart[l] >= 3, "lamp near door " + seed);
  for (const a of H.lamps) for (const b of H.lamps) if (a !== b) assert.ok(M.bfs(H, a).dist[b] >= 2, "lamps bunched " + seed);
  // Room centres and doorways are walkable; the line between neighbouring centres never meets a wall.
  for (let c = 0; c < N * N; c++) {
    const [x, z] = M.centre(c);
    assert.deepEqual(M.collide(H.rects, x, z, .3), [x, z], "centre blocked " + seed);
    for (const n of M.neighbours(H, c)) assert.ok(M.clear(H.rects, x, z, ...M.centre(n)), "doorway blocked " + seed);
  }
  // The race after the lights go out: it starts behind you on your trail. Sprinting escapes from every lamp,
  // but only just; walking never does.
  for (const l of H.lamps) {
    const L = M.doorRun(H, l), g = M.chaseGap(L), m = M.race(L, g);
    worst = Math.min(worst, m);
    assert.ok(m >= 2.5 && m <= 4, `seed ${seed} lamp ${l}: closest ${m.toFixed(2)} m`);
    assert.ok(g <= 30, `seed ${seed} lamp ${l}: needs a ${g} m head start`);
    if (L > 20) { assert.equal(M.race(L, g, false), 0, "walking escapes " + seed); tight++; }
  }
}
assert.ok(tight > 1000, "most chases are long enough to matter: " + tight);

// Walls hold: you can't walk through one, and you can walk through a doorway.
const H = M.house(7);
const c = H.start, [x, z] = M.centre(c);
assert.ok(M.collide(H.rects, x, z + C / 2, .3)[1] < z + C / 2 - .3, "south wall of the start room is solid");
const d = H.open[c].findIndex(o => o);
const [ex, ez] = [x + M.DIRS[d][0] * C / 2, z + M.DIRS[d][1] * C / 2];
assert.deepEqual(M.collide(H.rects, ex, ez, .3), [ex, ez], "doorway is open");

// It walks only when you do (early on), runs when you run, and stops waiting later.
const b = o => M.budget({moved: 0, running: false, lit: 0, dt: 1, chaseT: -1, stillT: 0, ...o});
assert.equal(b({}), 0);
assert.ok(b({moved: 1}) < 1 && b({moved: 1, running: true}) > 1);
assert.ok(b({lit: 3}) > 0 && b({stillT: 20}) > 0);
assert.ok(b({chaseT: 0}) > M.WALK, "in the chase you can't walk away from it");

// Waypoints follow doorways: from a room centre it heads to the next room's centre.
const p = M.path(H, 0, N * N - 1);
assert.deepEqual(M.waypoint(H, ...M.centre(p[0]), ...M.centre(p[p.length - 1])), M.centre(p[1]));

// Stamina: five seconds of sprint, then winded.
const s = {v: M.STAM, winded: false};
let ran = 0;
while (M.stamina(s, true, 1 / 60)) ran += 1 / 60;
assert.ok(ran > 4.9 && ran < 5.1 && s.winded, "sprint " + ran);
assert.ok(!M.stamina(s, true, 1), "winded");

console.log(`ok: 300 houses, closest chase ${worst.toFixed(2)} m, ${tight} of 1500 chases over 20 m`);
