// Fibber rules: pure, no DOM. Works as a browser global (Fibber) and via node require.
(function (root) {
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  // Liar types:
  //  drop    : looks like floor, kills on entry.
  //  revisit : floor, kills when you enter it for the n-th time (default 2). Start tile counts as visit 1.
  //  door    : looks like wall; becomes floor once you step OFF the `trigger` tile.
  //  goal    : goal at `at` jumps to `to` once the player ends a move orthogonally adjacent to it.
  const DEFS = [
    { name: "Solid ground",
      map: ["S.....G", "##...##", ".......", "#.....#", "#######"],
      liars: [{ id: "trapdoor", type: "drop", at: [3, 0],
        epitaph: "The floor swore it was floor. It was a trapdoor with excellent PR.",
        reveal: "" }] },
    { name: "Look away",
      map: [".......", "#...#..", "S...G#.", "#######", "#######"],
      liars: [
        { id: "runner", type: "goal", at: [4, 2], to: [5, 1],
          epitaph: "", reveal: "The goal took one step sideways the moment you got close. Rude." },
        { id: "trapstep", type: "drop", at: [3, 1],
          epitaph: "You chased the runaway goal up the obvious path. The obvious path was a trapdoor.", reveal: "" }] },
    { name: "Open sesame",
      map: ["#######", "##...##", "S...#.G", "#######", "#######"],
      liars: [
        { id: "plank", type: "drop", at: [3, 2],
          epitaph: "The obvious tile was obviously a trap. Obviousness is not a safety rating.", reveal: "" },
        { id: "slider", type: "door", at: [4, 2], trigger: [2, 2],
          epitaph: "", reveal: "The wall slid open the second you stepped off that tile. It was never solid." }] },
    { name: "Dead end",
      map: ["S....#G", "####.##", "#.....#", "#.###.#", "#######"],
      liars: [
        { id: "homesick", type: "revisit", at: [3, 0], n: 2,
          epitaph: "You went back the way you came. The tile remembered you, and it was not pleased.", reveal: "" },
        { id: "slider", type: "door", at: [5, 0], trigger: [4, 0],
          epitaph: "", reveal: "The wall slid open once you stepped off that tile. Walls, huh." }] },
    { name: "Moving target",
      map: ["#......", "#....#.", "S....G#", "#.....#", "#######"],
      liars: [
        { id: "pit", type: "drop", at: [2, 2],
          epitaph: "The middle of the corridor was a hole in disguise. A hole in a hat.", reveal: "" },
        { id: "runner", type: "goal", at: [5, 2], to: [6, 1],
          epitaph: "", reveal: "The goal hopped diagonally out of reach. It has done this before." }] },
    { name: "Second thoughts",
      map: ["#######", "##..###", "S...#.G", "#######", "#######"],
      liars: [
        { id: "junction", type: "revisit", at: [2, 2], n: 2,
          epitaph: "Fine the first time, fatal the second. That tile only lies to people who hesitate.", reveal: "" },
        { id: "slider", type: "door", at: [4, 2], trigger: [2, 1],
          epitaph: "", reveal: "The wall opened as soon as you left the nook. Of course it did." }] },
    { name: "Two-faced",
      map: ["...#...", ".#.#.#.", "S.....G", ".#.#.#.", "......."],
      liars: [
        { id: "left", type: "drop", at: [2, 2],
          epitaph: "Left trapdoor. In a row of floor, someone had to be the trapdoor.", reveal: "" },
        { id: "right", type: "drop", at: [4, 2],
          epitaph: "Right trapdoor. You spotted the first and trusted the second. Understandable.", reveal: "" }] },
    { name: "Last lie",
      map: ["##.....", "###.#..", "S...G#.", "#......", "#######"],
      liars: [
        { id: "runner", type: "goal", at: [4, 2], to: [5, 1],
          epitaph: "", reveal: "The goal shuffled away again. Fine. Where did it go?" },
        { id: "shortcut", type: "drop", at: [5, 0],
          epitaph: "The shortcut to the runaway goal was a trapdoor. The long way was honest.", reveal: "" }] },
  ];

  function makeLevel(def) {
    const h = def.map.length, w = def.map[0].length;
    const wall = [];
    let start = null, goal = null;
    for (let y = 0; y < h; y++) {
      wall.push([]);
      for (let x = 0; x < w; x++) {
        const c = def.map[y][x];
        wall[y].push(c === "#");
        if (c === "S") start = [x, y];
        if (c === "G") goal = [x, y];
      }
    }
    const liars = def.liars.map((l, i) => Object.assign({ idx: i, n: 2 }, l));
    return { name: def.name, w, h, wall, start, goal, liars };
  }

  const LEVELS = DEFS.map(makeLevel);
  const inBounds = (L, x, y) => x >= 0 && y >= 0 && x < L.w && y < L.h;

  function newState(L) {
    const visits = L.liars.map(() => 0);
    L.liars.forEach((l, i) => { if (l.type === "revisit" && l.at[0] === L.start[0] && l.at[1] === L.start[1]) visits[i] = 1; });
    return { x: L.start[0], y: L.start[1], steps: 0, visits, opened: L.liars.map(() => false),
      goal: L.goal.slice(), status: "play", cause: null };
  }

  const doorAt = (L, S, x, y) => L.liars.find(l => l.type === "door" && l.at[0] === x && l.at[1] === y && !S.opened[l.idx]);
  function isWall(L, S, x, y) {
    if (!inBounds(L, x, y)) return true;
    if (!L.wall[y][x]) return false;
    // A wall tile is passable only if an opened door lives there.
    return !L.liars.some(l => l.type === "door" && S.opened[l.idx] && l.at[0] === x && l.at[1] === y);
  }

  // Apply one move. Returns {state, events}; the input state is never mutated.
  function step(L, S, dir) {
    if (S.status !== "play") return { state: S, events: [] };
    const d = DIRS[dir]; if (!d) return { state: S, events: [] };
    const nx = S.x + d[0], ny = S.y + d[1];
    if (isWall(L, S, nx, ny)) return { state: S, events: [{ t: "bump", x: nx, y: ny, closedDoor: !!doorAt(L, S, nx, ny) }] };
    const N = Object.assign({}, S, { x: nx, y: ny, steps: S.steps + 1, visits: S.visits.slice(), opened: S.opened.slice(), goal: S.goal.slice() });
    const ev = [{ t: "step", x: nx, y: ny }];
    // Lethal liars first.
    for (const l of L.liars) {
      if (l.at[0] !== nx || l.at[1] !== ny) continue;
      if (l.type === "drop") { N.status = "dead"; N.cause = l.id; ev.push({ t: "die", id: l.id, x: nx, y: ny }); return { state: N, events: ev }; }
      if (l.type === "revisit") {
        N.visits[l.idx] = Math.min(l.n, N.visits[l.idx] + 1);
        if (N.visits[l.idx] >= l.n) { N.status = "dead"; N.cause = l.id; ev.push({ t: "die", id: l.id, x: nx, y: ny }); return { state: N, events: ev }; }
      }
    }
    for (const l of L.liars) {
      if (l.type === "door" && !N.opened[l.idx] && S.x === l.trigger[0] && S.y === l.trigger[1]) {
        N.opened[l.idx] = true; ev.push({ t: "open", id: l.id, x: l.at[0], y: l.at[1] });
      }
      if (l.type === "goal" && N.goal[0] === l.at[0] && N.goal[1] === l.at[1] &&
          Math.abs(nx - l.at[0]) + Math.abs(ny - l.at[1]) === 1) {
        N.goal = l.to.slice(); ev.push({ t: "goalmove", id: l.id, from: l.at.slice(), to: l.to.slice(), x: l.at[0], y: l.at[1] });
      }
    }
    if (nx === N.goal[0] && ny === N.goal[1]) { N.status = "won"; ev.push({ t: "win" }); }
    return { state: N, events: ev };
  }

  // Compact identity of a rule state (for search / dedupe).
  const key = S => S.x + "," + S.y + "|" + S.visits.join("") + "|" + S.opened.map(o => +o).join("") + "|" + S.goal.join(",");

  // Marker tile for the "known liar" outline.
  const markTile = l => l.at;

  // Level progress: `lvl` is the level being played, `max` the furthest unlocked (never regresses).
  const advanceProgress = (lvl, max) => ({ lvl: lvl + 1, max: Math.max(max, lvl + 1) });

  const api = { advanceProgress, DIRS, LEVELS, DEFS, makeLevel, newState, step, key, isWall, inBounds, markTile };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Fibber = api;
})(typeof window !== "undefined" ? window : globalThis);
