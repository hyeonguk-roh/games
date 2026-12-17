// Riveted rules: pure, no DOM. Browser global `Riveted`, or require() in node.
// A machine is a grid of parts around a core. Parts change their neighbours: reactors speed up and power
// adjacent weapons (and explode), shields cover nearby cells, repair bays mend neighbours, and anything
// cut off from the core falls away.
(function (root) {
  "use strict";
  const N = 9, C = 4, CORE = C + "," + C; // 9x9 grid, core in the middle
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // 0 = forward (up in the garage)
  // cost, hp, mass, thrust; aim: "fixed" (fires where it faces), "turret" (follows your cursor)
  const PARTS = {
    core:    { name: "Core", cost: 0, hp: 90, mass: 3, thrust: 7, color: "#7cc79a", desc: "You. Lose it and the fight is over. Has a small gun and a little thrust." },
    armor:   { name: "Armor", cost: 1, hp: 45, mass: 2, color: "#c9cdd9", desc: "Cheap and tough. Heavy." },
    gun:     { name: "Gun", cost: 2, hp: 18, mass: 1, aim: "fixed", color: "#97c3e8", desc: "Fast bullets in the direction it faces." },
    cannon:  { name: "Cannon", cost: 4, hp: 26, mass: 3, aim: "fixed", color: "#bcaeea", desc: "Slow, huge shells. Kicks your machine back." },
    laser:   { name: "Laser", cost: 5, hp: 14, mass: 1, aim: "fixed", color: "#eda6c5", desc: "A continuous beam. Only works next to a reactor or the core." },
    missile: { name: "Missiles", cost: 5, hp: 20, mass: 2, aim: "fixed", color: "#f1bd8c", desc: "Missiles that curve toward your cursor." },
    turret:  { name: "Turret", cost: 4, hp: 20, mass: 2, aim: "turret", color: "#8ed3bb", desc: "A gun that swivels to your cursor whichever way you face." },
    engine:  { name: "Engine", cost: 3, hp: 16, mass: 1, thrust: 9, color: "#e9cf86", desc: "Thrust. Speed and turning come from thrust against total mass." },
    reactor: { name: "Reactor", cost: 4, hp: 22, mass: 2, color: "#efa3a3", desc: "Adjacent weapons fire 60% faster and lasers get power. Explodes when destroyed." },
    shield:  { name: "Shield", cost: 5, hp: 14, mass: 1, color: "#b8d8f0", desc: "A bubble that soaks hits on every part within 2 cells, then recharges." },
    repair:  { name: "Repair", cost: 4, hp: 18, mass: 1, color: "#cde8b5", desc: "Slowly mends the four parts next to it." },
  };
  const WEAPON = { // per weapon: shots per second, damage, speed, range
    core: { rate: 2.2, dmg: 5, spd: 820, range: 520 }, gun: { rate: 5, dmg: 5, spd: 920, range: 560 }, turret: { rate: 3.5, dmg: 5, spd: 920, range: 560 },
    cannon: { rate: .7, dmg: 34, spd: 430, range: 620, recoil: 160 }, laser: { dps: 22, range: 340 }, missile: { rate: .8, dmg: 16, spd: 300, range: 760 },
  };
  const key = (x, y) => x + "," + y, xy = k => k.split(",").map(Number);
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const neighbours = k => { const [x, y] = xy(k); return DIRS.map(([dx, dy]) => key(x + dx, y + dy)); };
  const blank = () => ({ [CORE]: { p: "core", d: 0 } });

  function connected(cells, from = CORE) { // the parts still joined to the core
    const seen = new Set(); if (!cells[from]) return seen;
    const q = [from]; seen.add(from);
    while (q.length) for (const n of neighbours(q.pop())) if (cells[n] && !seen.has(n)) { seen.add(n); q.push(n); }
    return seen;
  }
  const powered = (cells, k) => neighbours(k).some(n => cells[n] && (cells[n].p === "reactor" || cells[n].p === "core"));
  const boosted = (cells, k) => neighbours(k).some(n => cells[n] && cells[n].p === "reactor");
  const cost = cells => Object.values(cells).reduce((s, c) => s + PARTS[c.p].cost, 0);

  function stats(cells) {
    let mass = 0, thrust = 0, dps = 0, hp = 0;
    for (const [k, c] of Object.entries(cells)) {
      const P = PARTS[c.p], W = WEAPON[c.p]; mass += P.mass; thrust += P.thrust || 0; hp += P.hp;
      if (W && (c.p !== "laser" || powered(cells, k))) dps += (W.dps || W.rate * W.dmg) * (boosted(cells, k) ? 1.6 : 1);
    }
    const ratio = thrust / mass; // thrust-to-mass sets top speed and turning
    return { mass, thrust, hp, dps, cost: cost(cells), speed: Math.round(60 + 260 * Math.min(1, ratio / 1.6)), turn: 1 + 4 * Math.min(1, ratio / 1.6) };
  }
  // Can this part go here? Must touch the machine and fit the budget.
  function canPlace(cells, x, y, p, budget) {
    const k = key(x, y);
    if (!inGrid(x, y) || k === CORE || p === "core") return false;
    if (!neighbours(k).some(n => cells[n] && n !== k)) return false;
    return cost(cells) - (cells[k] ? PARTS[cells[k].p].cost : 0) + PARTS[p].cost <= budget;
  }
  // Removing a part drops whatever it was holding on.
  function remove(cells, k) { if (k === CORE) return cells; const out = Object.assign({}, cells); delete out[k]; const keep = connected(out); for (const j of Object.keys(out)) if (!keep.has(j)) delete out[j]; return out; }
  const valid = (cells, budget) => !!cells[CORE] && connected(cells).size === Object.keys(cells).length && cost(cells) <= budget;

  // Rounds: budget grows with wins; enemies get more numerous and better built.
  const budgetFor = wins => Math.min(140, 16 + 7 * wins);
  const enemiesFor = round => { // the enemies' total budget is a growing share of yours, split between more of them
    const count = 1 + Math.floor(round / 3), share = Math.min(.95, .55 + .035 * round);
    return { count, budget: Math.max(6, Math.round(budgetFor(round) * share / count)) }; };

  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  // An enemy design: grows from the core, weapons mostly face forward, keeps itself mobile, often symmetric.
  const UNLOCK = { armor: 0, gun: 0, engine: 0, turret: 1, cannon: 1, reactor: 2, repair: 3, laser: 3, missile: 4, shield: 5 }; // wins needed
  const unlocked = wins => Object.keys(UNLOCK).filter(p => UNLOCK[p] <= wins);
  function enemy(budget, r, allowed = Object.keys(UNLOCK)) {
    const cells = blank(), mirror = r() < .7;
    const pick = () => { const w = [["armor", 3], ["gun", 4], ["cannon", 1.5], ["laser", 1], ["missile", 1], ["turret", 1.5], ["engine", 2], ["reactor", 1], ["shield", .6], ["repair", .5]];
      const ww = w.filter(x => allowed.includes(x[0])); let t = r() * ww.reduce((s, x) => s + x[1], 0); for (const [p, v] of ww) if ((t -= v) < 0) return p; return "armor"; };
    for (let tries = 0; tries < 300; tries++) {
      const st = stats(cells); let p = tries === 0 ? "gun" : st.thrust / st.mass < .8 && allowed.includes("engine") ? "engine" : pick();
      if (cost(cells) + PARTS[p].cost > budget) { if (cost(cells) + 1 <= budget) p = "armor"; else break; }
      const spots = []; for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (!cells[key(x, y)] && canPlace(cells, x, y, p, budget)) spots.push([x, y]);
      if (!spots.length) break;
      const [x, y] = spots[Math.floor(r() * spots.length)];
      const d = PARTS[p].aim === "fixed" ? (r() < .75 ? 0 : r() < .5 ? 1 : 3) : 0;
      cells[key(x, y)] = { p, d };
      const mx = 2 * C - x, mk = key(mx, y);
      if (mirror && mx !== x && !cells[mk] && canPlace(cells, mx, y, p, budget)) cells[mk] = { p, d: d === 1 ? 3 : d === 3 ? 1 : d };
    }
    return cells;
  }

  const R = { N, C, CORE, DIRS, PARTS, WEAPON, key, xy, inGrid, neighbours, blank, connected, powered, boosted, cost, stats, canPlace, remove, valid, budgetFor, enemiesFor, rng, enemy, UNLOCK, unlocked };
  if (typeof module !== "undefined" && module.exports) module.exports = R; else root.Riveted = R;
})(this);
