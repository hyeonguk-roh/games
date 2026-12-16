// Arsenal rules: pure, deterministic, no DOM. Browser global `Arsenal`, or require() in node.
// A fixed, hand-designed upgrade tree: 79 tanks over 3 tiers (levels 5, 12, 20), level cap 40.
// Six lines, three choices at every step. Tanks differ by weapon, not by perks; no rammers, no dashing.
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, PI = Math.PI, MIN_INTERVAL = 1 / 30, STAT_MAX = 8, MAX_LEVEL = 40, TIER_LEVELS = [5, 12, 20];

  function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const norm = a => { a = ((a + PI) % TAU + TAU) % TAU - PI; return Math.abs(a) < 1e-9 ? 0 : a; };

  // Weapon kinds. kind decides the verb; numbers tune it. Each tank starts from one and may override.
  const BASE = {
    gun:     { kind: "bullet", rel: .42, dmg: 1, spd: 1, spread: .04, life: 1.3, r: 1, len: 1, w: .46, move: 1, view: 1 },
    long:    { kind: "bullet", rel: 1.2, dmg: 3.2, spd: 1.9, spread: 0, life: 1.5, r: .9, len: 1.8, w: .36, move: .92, view: 1.4, pierce: 2 },
    cannon:  { kind: "bullet", rel: 2.1, dmg: 7, spd: .7, spread: 0, life: 2, r: 2.6, len: 1.05, w: 1, move: .9, view: 1.1, pierce: 4, recoil: 260 },
    spray:   { kind: "bullet", rel: .1, dmg: .3, spd: .95, spread: .32, life: .85, r: .7, len: .75, w: .62, move: 1.05, view: 1, flare: true },
    pellet:  { kind: "pellet", rel: .95, dmg: .45, spd: 1.15, spread: .42, life: .42, r: .75, len: .85, w: .8, move: 1.08, view: .95, pellets: 7, recoil: 18 },
    drone:   { kind: "drone", rel: 1.1, dmg: .9, spd: .6, spread: 0, life: Infinity, r: 1, len: .7, w: .62, move: .95, view: 1.15 },
    trap:    { kind: "trap", rel: .75, dmg: 1.6, spd: .7, spread: .1, life: 8, r: 1.15, len: .95, w: .56, move: .95, view: 1.05 },
    rocket:  { kind: "rocket", rel: .95, dmg: 2.2, spd: .42, spread: .03, life: 1.9, r: 1.15, len: 1, w: .7, move: .95, view: 1.15, recoil: 30 },
    flame:   { kind: "flame", rel: .07, dmg: .2, spd: .72, spread: .26, life: .4, r: 1.1, len: .8, w: .78, move: 1.05, view: .95, pierce: 3, flare: true },
    shell:   { kind: "shell", rel: 1.05, dmg: 2.4, spd: .85, spread: .03, life: 0, r: 1.3, len: .8, w: .72, move: .95, view: 1.2, recoil: 14 },
    orbit:   { kind: "orbit", rel: .32, dmg: 1.1, spd: 1.05, spread: 0, life: Infinity, r: 1, len: 0, w: 0, move: 1, view: 1 },
    beam:    { kind: "beam", rel: 1, dmg: 2.2, spd: 1, spread: 0, life: 0, r: 0, len: 1.5, w: .4, move: .95, view: 1.2 },
  };
  // Barrel helpers: [angle, sideways offset, width, length]. All layouts are mirror-symmetric.
  const one = (w = 1, len = 1) => [[0, 0, w, len]];
  const pair = (off = .45, w = .75, len = 1) => [[0, off, w, len], [0, -off, w, len]];
  const fan = (n, step, w = .8, len = 1) => Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * step, 0, i === (n - 1) / 2 ? w : w * .88, len]);
  const ring = (n, w = .8, len = 1, rot = 0) => Array.from({ length: n }, (_, i) => [norm(rot + i * TAU / n), 0, w, len]);
  const back = b => b.concat(b.map(([a, o, w, l]) => [norm(a + PI), o, w * .9, l * .85]));
  const sides = (w = 1, len = .8) => [[PI / 2, 0, w, len], [-PI / 2, 0, w, len]];

  // id, name, parent, base weapon, overrides, barrels, systems, shot properties, body, description
  const BODY = { round: [0, 0], diamond: [4, 0], hex: [6, 0], square: [4, PI / 4], oct: [8, PI / 8], tri: [3, 0] };
  const DEFS = [
    ["cadet", "Cadet", null, "gun", {}, one(), [], [], "round", "A single steady gun. Everything starts here."],
    // tier 1 (level 5): six lines, each with its own body shape
    ["duet", "Duet", "cadet", "gun", {}, pair(), [], [], "round", "Two guns side by side for twice the stream."],
    ["lancer", "Lancer", "cadet", "long", {}, one(.7, 1.05), [], [], "diamond", "Long, piercing shots, and you see further."],
    ["lobber", "Lobber", "cadet", "shell", {}, one(1, .9), [], [], "hex", "Shells arc over everything to where you aim, then explode."],
    ["hatch", "Hatch", "cadet", "drone", {}, sides(), [], [], "square", "No guns. Drones follow your cursor; hold fire to send them in."],
    ["rocketeer", "Rocketeer", "cadet", "rocket", {}, one(.9, .95), [], [], "oct", "Rockets that start slow, speed up, and explode."],
    ["torch", "Torch", "cadet", "flame", {}, one(), [], [], "tri", "A flamethrower. Short range, burns through everything in front."],
    // tier 2 (level 12)
    ["quartet", "Quartet", "duet", "gun", {}, back(pair()), [], [], "round", "Two guns forward, two behind. Nothing sneaks up."],
    ["fanfare", "Fanfare", "duet", "gun", { spread: .06 }, fan(3, .42), [], [], "round", "Three guns in a fan that sweep a wide arc."],
    ["sentinel", "Sentinel", "duet", "gun", {}, pair(), ["sentry"], [], "round", "Twin guns plus a turret that picks its own targets."],
    ["railgun", "Railgun", "lancer", "beam", {}, one(.6, 1.15), [], [], "diamond", "A held laser that cuts through a whole line."],
    ["seeker", "Seeker", "lancer", "long", { dmg: 2.6 }, one(.7, 1.05), [], ["homing"], "diamond", "Long shots that curve onto the nearest target."],
    ["picket", "Picket", "lancer", "long", {}, one(.7, 1.05), ["warden"], [], "diamond", "Long shots ahead, traps dropped behind as you move."],
    ["howitzer", "Howitzer", "lobber", "shell", { dmg: 4.4, rel: 1.7, r: 1.8 }, one(1.55, .75), [], [], "hex", "One huge slow shell with a massive blast."],
    ["cluster", "Cluster", "lobber", "shell", {}, fan(2, .5, .8, .85), [], ["split"], "hex", "Shells burst into a ring of shrapnel."],
    ["frostfall", "Frostfall", "lobber", "shell", {}, pair(.4, .75, .9), [], ["frost"], "hex", "Twin freezing shells that slow everything they hit."],
    ["carrier", "Carrier", "hatch", "drone", {}, ring(4, .9, .8, PI / 4), [], [], "square", "Four hatches: a bigger swarm on your cursor."],
    ["spinner", "Spinner", "hatch", "orbit", {}, [], [], [], "square", "Bullets circle you as a shield; fire flings them."],
    ["nest", "Nest", "hatch", "drone", {}, one(1.1, .85), ["hive"], [], "square", "Steered drones plus a bay of drones that hunt alone."],
    ["salvo", "Salvo", "rocketeer", "rocket", {}, fan(3, .3, .75, .9), [], [], "oct", "Three rockets at once in a spread."],
    ["swarmer", "Swarmer", "rocketeer", "rocket", { dmg: 1.6, rel: .7 }, pair(.4, .65, .9), [], ["homing"], "oct", "Twin launchers of small missiles that chase targets."],
    ["bazooka", "Bazooka", "rocketeer", "rocket", { dmg: 4.2, rel: 1.6, r: 1.7 }, one(1.4, 1), [], [], "oct", "One huge rocket with a huge blast."],
    ["blaze", "Blaze", "torch", "flame", {}, pair(.42, .7), [], [], "tri", "Twin flamethrowers. A wall of fire."],
    ["cryo", "Cryo", "torch", "flame", { dmg: .17 }, one(1.1, .9), [], ["frost"], "tri", "Freezing spray. Everything it touches slows to a crawl."],
    ["arc", "Arc", "torch", "flame", { dmg: .17 }, one(.75, 1.1), [], ["chain"], "tri", "Plasma that throws lightning to nearby targets."],
    // tier 3 (level 20)
    ["octet", "Octet", "quartet", "gun", {}, ring(8, .75, .9), [], [], "round", "Eight guns all the way round."],
    ["cyclone", "Cyclone", "quartet", "gun", {}, ring(4, .85), ["sentry"], [], "round", "Four guns in a cross, and a turret."],
    ["gatling", "Gatling", "quartet", "spray", {}, pair(.35, .7, .9), [], [], "round", "Twin hoses of bullets. Melts anything close."],
    ["peacock", "Peacock", "fanfare", "gun", { spread: .05 }, fan(5, .3, .72), [], [], "round", "Five guns in a wide fan. A wall of bullets."],
    ["shatter", "Shatter", "fanfare", "gun", {}, fan(4, .28, .72, .85), [], ["split"], "round", "A four-gun fan whose shots burst on impact."],
    ["scatter", "Scatter", "fanfare", "pellet", {}, fan(3, .4, .75, .85), [], ["ricochet"], "round", "Three shotguns whose pellets bounce off walls and targets."],
    ["fortress", "Fortress", "sentinel", "gun", {}, back(one(.9)), ["sentry", "warden"], [], "round", "Turret, guns front and back, traps dropped behind."],
    ["pinball", "Pinball", "sentinel", "gun", { r: 1.4, dmg: 1.4, rel: .6 }, one(1.1, .85), ["sentry"], ["ricochet"], "round", "Big bouncing shots and a turret."],
    ["garrison", "Garrison", "sentinel", "gun", {}, pair(), ["sentry", "hive"], [], "round", "Twin guns, a turret and hunting drones: a small army."],
    ["prism", "Prism", "railgun", "beam", { dmg: 1.4 }, fan(3, .35, .5, 1.05), [], [], "diamond", "Three lasers in a spread."],
    ["tesla", "Tesla", "railgun", "beam", { dmg: 1.4 }, pair(.4, .5, 1.05), [], ["chain"], "diamond", "A laser that arcs lightning to everything nearby."],
    ["sunder", "Sunder", "railgun", "beam", { dmg: 1.3 }, back(one(.6, 1.1)), [], ["explosive"], "diamond", "Lasers front and back that set off explosions where they hit."],
    ["phantom", "Phantom", "seeker", "long", { dmg: 2.4 }, fan(2, .5, .65, 1), [], ["homing", "boomerang"], "diamond", "Seeking shots that come back for a second pass."],
    ["viper", "Viper", "seeker", "long", { dmg: 3.4, rel: 1.6, r: 1.3 }, one(1, 1.2), [], ["homing"], "diamond", "Slow, heavy seeking shots."],
    ["hornet", "Hornet", "seeker", "long", { dmg: 2.4 }, pair(.35, .6, 1), [], ["homing", "split"], "diamond", "Twin seeking shots that burst into shrapnel."],
    ["minefield", "Minefield", "picket", "trap", {}, ring(4, .7, .9), [], [], "diamond", "Traps in four directions. Own the ground."],
    ["bastion", "Bastion", "picket", "trap", {}, pair(.4, .7), ["sentry", "warden"], [], "diamond", "Twin trap launchers, rear traps and a turret."],
    ["tripwire", "Tripwire", "picket", "trap", {}, pair(.4, .7), ["warden"], ["chain"], "diamond", "Electrified traps. Lightning jumps between them."],
    ["titan", "Titan", "howitzer", "cannon", {}, one(1.3, 1.05), [], [], "hex", "A cannonball the size of a tank. Plows through anything."],
    ["quake", "Quake", "howitzer", "shell", { dmg: 4, rel: 1.8, r: 1.8 }, back(one(1.4, .75)), [], ["gravity"], "hex", "Huge shells front and back that drag shapes into the blast."],
    ["barrage", "Barrage", "howitzer", "shell", { dmg: 2, rel: .8 }, fan(3, .25, .7, .8), [], [], "hex", "Three shells at once. Carpet the ground."],
    ["fireworks", "Fireworks", "cluster", "shell", { dmg: 1.8 }, fan(3, .3, .8, .85), [], ["split"], "hex", "Three bursting shells at once."],
    ["storm", "Storm", "cluster", "shell", {}, fan(2, .5, .8, .85), ["sentry"], ["split", "chain"], "hex", "Bursting shells that throw lightning, and a turret."],
    ["hailstorm", "Hailstorm", "cluster", "shell", {}, back(one(.9, .85)), [], ["split", "frost"], "hex", "Shells front and back that burst into freezing shrapnel."],
    ["glacier", "Glacier", "frostfall", "shell", {}, ring(4, .75, .8), [], ["frost"], "hex", "Freezing shells in four directions."],
    ["blizzard", "Blizzard", "frostfall", "pellet", {}, fan(3, .35, .75, .8), [], ["frost"], "hex", "A point-blank burst of freezing pellets."],
    ["rime", "Rime", "frostfall", "trap", {}, pair(.4, .7), ["warden"], ["frost"], "hex", "Freezing traps ahead and behind. Anything that crosses them crawls."],
    ["mothership", "Mothership", "carrier", "drone", { rel: .9 }, ring(6, .7, .75, PI / 6), [], [], "square", "Six hatches. A cloud of drones."],
    ["overmind", "Overmind", "carrier", "drone", {}, ring(4, .9, .8, PI / 4), ["sentry"], [], "square", "Four hatches and a turret watching your back."],
    ["stormcell", "Stormcell", "carrier", "drone", {}, ring(4, .9, .8, PI / 4), ["warden"], ["chain"], "square", "A swarm whose every hit throws lightning, and rear traps."],
    ["galaxy", "Galaxy", "spinner", "orbit", {}, [], [], ["gravity"], "square", "Orbiting bullets that pull shapes in."],
    ["shredder", "Shredder", "spinner", "orbit", {}, [], ["sentry"], ["split"], "square", "Orbiting bullets that burst when they hit, and a turret."],
    ["saturn", "Saturn", "spinner", "orbit", {}, [], ["hive"], ["frost"], "square", "Freezing orbs and a bay of hunting drones."],
    ["queen", "Queen", "nest", "drone", {}, ring(4, .9, .8, PI / 4), ["hive", "sentry"], [], "square", "Steered drones, hunting drones and a turret."],
    ["locust", "Locust", "nest", "drone", { rel: .6, dmg: .55, spd: .9 }, back(fan(2, .5, .6, .7)), [], [], "square", "A fast swarm of small, quick drones."],
    ["brood", "Brood", "nest", "drone", {}, one(1.1, .85), ["hive", "warden"], ["explosive"], "square", "Drones that explode on impact, and rear traps."],
    ["battery", "Battery", "salvo", "rocket", { dmg: 1.7 }, fan(5, .22, .65, .9), [], [], "oct", "Five rockets at once. Nothing survives the wave."],
    ["hydra", "Hydra", "salvo", "rocket", {}, fan(3, .3, .75, .9), [], ["split"], "oct", "Three rockets that burst into shrapnel."],
    ["volley", "Volley", "salvo", "rocket", {}, back(fan(2, .35, .7, .9)), [], [], "oct", "Rockets ahead and behind."],
    ["hunter", "Hunter", "swarmer", "rocket", { dmg: 1.4, rel: .55 }, fan(4, .3, .6, .9), [], ["homing"], "oct", "Four racks of chasing missiles."],
    ["stinger", "Stinger", "swarmer", "rocket", { dmg: 1.6, rel: .7 }, pair(.4, .65, .9), ["sentry"], ["homing"], "oct", "Chasing missiles and a turret."],
    ["tracker", "Tracker", "swarmer", "rocket", { dmg: 2.4, rel: 1 }, one(.9, 1.1), [], ["homing", "chain"], "oct", "Long missiles that chase and throw lightning on impact."],
    ["doomsday", "Doomsday", "bazooka", "rocket", { dmg: 6, rel: 2.3, r: 2.2 }, one(1.7, 1.05), [], ["gravity"], "oct", "A rocket so big it drags shapes in before it blows."],
    ["thumper", "Thumper", "bazooka", "rocket", { dmg: 3.6, rel: 1.6, r: 1.6 }, back(one(1.3, .95)), [], [], "oct", "Huge rockets front and back."],
    ["shockwave", "Shockwave", "bazooka", "rocket", { dmg: 3.4, rel: 1.5, r: 1.6 }, pair(.45, 1, .95), [], ["frost"], "oct", "Twin heavy rockets whose blasts freeze."],
    ["inferno", "Inferno", "blaze", "flame", {}, fan(3, .45, .7), [], [], "tri", "Three flamethrowers in a fan."],
    ["dragon", "Dragon", "blaze", "flame", {}, back(pair(.42, .7)), [], [], "tri", "Fire ahead and behind."],
    ["furnace", "Furnace", "blaze", "flame", {}, pair(.42, .7), ["warden"], ["explosive"], "tri", "Exploding fire, and traps dropped behind."],
    ["whiteout", "Whiteout", "cryo", "flame", { dmg: .15 }, fan(3, .45, .75, .9), [], ["frost"], "tri", "A freezing fan. Whole crowds stop."],
    ["icewall", "Icewall", "cryo", "flame", { dmg: .17 }, one(1.1, .9), ["warden"], ["frost"], "tri", "Freezing spray, and traps that hold the ground behind you."],
    ["hoarfrost", "Hoarfrost", "cryo", "flame", { dmg: .15 }, back(one(1, .9)), [], ["frost"], "tri", "Freezing spray front and back."],
    ["stormbreath", "Stormbreath", "arc", "flame", { dmg: .15 }, fan(3, .4, .7, 1.05), [], ["chain"], "tri", "Three plasma jets that throw lightning."],
    ["plasma", "Plasma", "arc", "flame", { dmg: .17 }, pair(.4, .7, 1.05), ["sentry"], ["chain"], "tri", "Twin plasma jets and a turret."],
    ["ionizer", "Ionizer", "arc", "flame", { dmg: .17 }, one(.75, 1.1), ["hive"], ["chain"], "tri", "Plasma plus drones that carry the lightning further."],
  ];

  const PROP = {
    ricochet: "Ricochet", homing: "Homing", split: "Split", explosive: "Explosive", boomerang: "Boomerang", chain: "Chain",
    gravity: "Gravity", frost: "Frost",
  };
  const SYS = { hive: "Hive", warden: "Rear traps", sentry: "Turret" };

  // Build the tree. Paths are child indices ("" = Cadet, "0" = its first child, ...), so saves stay small.
  const ARCH = {}, BY_ID = {}, KIDS = {};
  for (const [id, name, parent, base, over, barrels, sys, props, body, desc] of DEFS) {
    ARCH[id] = Object.assign({ name }, BASE[base], over);
    BY_ID[id] = { id, name, parent, arch: id, sys, props, body: BODY[body], bodyKey: body, desc,
      barrels: BASE[base].kind === "orbit" ? [] : barrels.map(([a, off, w, len]) => ({ a, off, w, len })) };
    KIDS[id] = [];
    if (parent) KIDS[parent].push(id);
  }
  const NODES = new Map();
  (function walk(id, path) {
    const n = BY_ID[id]; n.path = path; n.depth = path.length; n.change = { kind: "tank", key: id, title: n.name, desc: n.desc };
    NODES.set(path, n); KIDS[id].forEach((k, i) => walk(k, path + i));
  })("cadet", "");
  function node(path) { const n = NODES.get(path); if (!n) throw new Error("no tank at " + path); return n; }
  const children = n => KIDS[n.id].map(k => BY_ID[k]);
  const lineage = path => Array.from({ length: path.length + 1 }, (_, i) => node(path.slice(0, i)));
  const describe = n => [...n.sys.map(k => SYS[k]), ...n.props.map(k => PROP[k])].join(" · ") || "";
  function randomPath(depth, r) { let n = node(""); while (n.depth < depth && KIDS[n.id].length) n = children(n)[Math.floor(r() * KIDS[n.id].length)]; return n.path; }
  const lvl = (n, k) => k === "spikes" ? +n.sys.includes("thorn") : k === "dash" ? +n.sys.includes("jet") : +n.props.includes(k);
  const tierAt = level => TIER_LEVELS.filter(l => level >= l).length;

  const STATS = [["hull", "Hull"], ["regen", "Regen"], ["ram", "Ram"], ["speed", "Shot speed"], ["power", "Shot power"], ["pierce", "Pierce"], ["reload", "Reload"], ["move", "Move"]];
  function mult(k, p) {
    p = Math.min(STAT_MAX, p || 0);
    if (k === "reload") return 1 / (1 + 0.09 * p);
    if (k === "move" || k === "speed") return 1 + 0.45 * Math.log1p(p * 0.35);
    return 1 + 0.14 * p;
  }
  const power = level => Math.pow(1.03, Math.min(level || 1, MAX_LEVEL) - 1);

  function shot(n, st, level) {
    const A = ARCH[n.arch], nb = Math.max(1, n.barrels.length);
    let interval = A.rel * mult("reload", st.reload), dmg = 7 * A.dmg * power(level) * mult("power", st.power) * Math.pow(nb, -0.6);
    if (interval < MIN_INTERVAL) { dmg *= MIN_INTERVAL / interval; interval = MIN_INTERVAL; }
    return { interval, dmg, spd: 520 * A.spd * mult("speed", st.speed), r: 6 * A.r, life: A.life,
      hits: 1 + (A.pierce || 0) + Math.min(STAT_MAX, st.pierce || 0), spread: A.spread, pellets: A.pellets || 1,
      range: 560 * mult("speed", st.speed) * A.len, recoil: A.recoil || 4 };
  }
  function tank(n, st, level) {
    const A = ARCH[n.arch], pw = power(level), maxHp = 100 * mult("hull", st.hull) * (1 + 0.02 * Math.min(level || 1, MAX_LEVEL)) * pw;
    const spikes = (A.spikes || 0) + (n.sys.includes("thorn") ? 6 : 0);
    return { maxHp, regen: maxHp * 0.012 * (1 + 0.3 * Math.min(STAT_MAX, st.regen || 0)), spikes,
      ram: 8 * (1 + 0.5 * spikes) * (A.ram || 1) * mult("ram", st.ram) * pw,
      move: 250 * A.move * mult("move", st.move), r: 24 + n.depth * 2.5, view: A.view };
  }
  function dps(n, st, level) {
    const A = ARCH[n.arch], s = shot(n, st, level);
    const nb = A.kind === "orbit" || A.kind === "beam" ? 1 : n.barrels.length;
    return s.dmg / s.interval * nb * s.pellets * (1 + .5 * lvl(n, "explosive") + .4 * lvl(n, "chain") + .3 * lvl(n, "split") + .45 * lvl(n, "echo") + .2 * lvl(n, "ricochet"));
  }

  const xpToNext = level => Math.floor(4 * Math.pow(level, 1.35) + 6);
  const evolvesAt = level => TIER_LEVELS.includes(level);

  const L = { TAU, MIN_INTERVAL, STAT_MAX, MAX_LEVEL, TIER_LEVELS, ARCH, BASE, BY_ID, KIDS, NODES, DEFS, PROP, SYS, STATS,
    norm, hash, rng, node, children, lineage, describe, randomPath, lvl, tierAt, mult, power, shot, tank, dps, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Arsenal = L;
})(this);
