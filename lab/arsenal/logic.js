// Arsenal rules: pure, deterministic, no DOM. Browser global `Arsenal`, or require() in node.
// A fixed, hand-designed upgrade tree: 79 tanks over 3 tiers (levels 5, 12, 20), level cap 40.
// Six lines, three choices at every step. Tanks differ by weapon, not by perks; no rammers, no dashing.
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, PI = Math.PI, MIN_INTERVAL = 1 / 30, STAT_MAX = 10, MAX_LEVEL = 40, TIER_LEVELS = [5, 12, 20];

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
  // Every line owns its weapons, shot properties and add-ons outright: nothing is shared between lines.
  const DEFS = [
    ["cadet", "Cadet", null, "gun", {}, one(), [], [], "round", "A single steady gun. Everything starts here."],
    // tier 1 (level 5): six lines
    ["duet", "Duet", "cadet", "gun", {}, pair(), [], [], "round", "Gunner line. Fast, steady streams of bullets, shotguns and bouncing shots."],
    ["lancer", "Lancer", "cadet", "long", {}, one(.7, 1.05), [], [], "diamond", "Sniper line. Long piercing shots, lasers and returning blades. Sees far, moves slowly."],
    ["lobber", "Lobber", "cadet", "shell", {}, one(1, .9), [], [], "hex", "Siege line. Shells that arc over everything, shrapnel and traps. Very tough, very slow."],
    ["hatch", "Hatch", "cadet", "drone", {}, sides(), [], [], "square", "Commander line. No guns: a swarm of drones that follows your cursor and passes through targets."],
    ["rocketeer", "Rocketeer", "cadet", "rocket", {}, one(.9, .95), [], [], "oct", "Rocket line. Rockets start slow, speed up and explode. The hardest single hits."],
    ["torch", "Torch", "cadet", "flame", {}, one(), [], [], "tri", "Brawler line. Flamethrowers, frost and lightning at close range. Fast and very hard to kill."],
    // tier 2 (level 12)
    ["fanfare", "Fanfare", "duet", "gun", { spread: .06 }, fan(3, .42), [], [], "round", "Three guns in a fan that sweep a wide arc."],
    ["scattergun", "Scattergun", "duet", "pellet", {}, one(1, .9), [], [], "round", "A shotgun. Devastating up close."],
    ["gatling", "Gatling", "duet", "spray", {}, pair(.35, .7, .9), [], [], "round", "Twin hoses of bullets. Melts anything close."],
    ["marksman", "Marksman", "lancer", "long", { dmg: 4.2, rel: 1.6, view: 1.6 }, one(.8, 1.25), [], [], "diamond", "Heavier shots and a wider view."],
    ["railgun", "Railgun", "lancer", "beam", {}, one(.6, 1.15), [], [], "diamond", "A held laser that cuts through a whole line."],
    ["ranger", "Ranger", "lancer", "long", { dmg: 2.6 }, pair(.35, .6, 1), [], ["boomerang"], "diamond", "Twin shots that fly out and come back for a second pass."],
    ["howitzer", "Howitzer", "lobber", "shell", { dmg: 4.4, rel: 1.7, r: 1.8 }, one(1.55, .75), [], [], "hex", "One huge slow shell with a massive blast."],
    ["cluster", "Cluster", "lobber", "shell", {}, fan(2, .5, .8, .85), [], ["split"], "hex", "Shells burst into a ring of shrapnel."],
    ["trapper", "Trapper", "lobber", "trap", {}, one(1, .95), [], [], "hex", "Lays traps that sit and wait. Own the ground."],
    ["carrier", "Carrier", "hatch", "drone", {}, ring(4, .9, .8, PI / 4), [], [], "square", "Four hatches: a bigger swarm."],
    ["spinner", "Spinner", "hatch", "orbit", {}, [], [], [], "square", "Bullets circle you as a shield; fire flings them."],
    ["nest", "Nest", "hatch", "drone", {}, one(1.1, .85), ["hive"], [], "square", "Steered drones plus a bay of drones that hunt alone."],
    ["salvo", "Salvo", "rocketeer", "rocket", {}, fan(3, .3, .75, .9), [], [], "oct", "Three rockets at once in a spread."],
    ["swarmer", "Swarmer", "rocketeer", "rocket", { dmg: 1.6, rel: .7 }, pair(.4, .65, .9), [], ["homing"], "oct", "Twin launchers of small missiles that chase what you point at."],
    ["bazooka", "Bazooka", "rocketeer", "rocket", { dmg: 4.2, rel: 1.6, r: 1.7 }, one(1.4, 1), [], [], "oct", "One huge rocket with a huge blast."],
    ["blaze", "Blaze", "torch", "flame", {}, pair(.42, .7), [], [], "tri", "Twin flamethrowers. A wall of fire."],
    ["cryo", "Cryo", "torch", "flame", { dmg: .17 }, one(1.1, .9), [], ["frost"], "tri", "Freezing spray. Everything it touches slows to a crawl."],
    ["arc", "Arc", "torch", "flame", { dmg: .17 }, one(.75, 1.1), [], ["chain"], "tri", "Plasma that throws lightning to nearby targets."],
    // tier 3 (level 20)
    ["peacock", "Peacock", "fanfare", "gun", { spread: .05 }, fan(5, .3, .72), [], [], "round", "Five guns in a wide fan. A wall of bullets."],
    ["octet", "Octet", "fanfare", "gun", {}, ring(8, .75, .9), [], [], "round", "Eight guns all the way round."],
    ["pinball", "Pinball", "fanfare", "gun", { r: 1.4, dmg: 1.4, rel: .6 }, fan(3, .42, .9, .9), [], ["ricochet"], "round", "Three big shots that bounce off walls and targets."],
    ["scatter", "Scatter", "scattergun", "pellet", {}, fan(3, .4, .75, .85), [], ["ricochet"], "round", "Three shotguns whose pellets bounce."],
    ["blunderbuss", "Blunderbuss", "scattergun", "pellet", { pellets: 12, rel: 1.3, spread: .55 }, one(1.4, .85), [], [], "round", "One huge barrel, twelve pellets a blast."],
    ["breacher", "Breacher", "scattergun", "pellet", {}, back(one(1, .9)), [], [], "round", "Shotguns front and back. Nobody gets behind you."],
    ["minigun", "Minigun", "gatling", "spray", { rel: .07, spread: .2, dmg: .36 }, one(1.2, 1.05), [], [], "round", "One spinning barrel. The tightest, fastest stream there is."],
    ["cyclone", "Cyclone", "gatling", "spray", {}, ring(4, .7, .85), [], [], "round", "Four hoses in a cross. Spin and shred."],
    ["garrison", "Garrison", "gatling", "spray", {}, pair(.35, .7, .9), ["sentry"], [], "round", "Twin hoses and a turret that picks its own targets."],
    ["deadeye", "Deadeye", "marksman", "long", { dmg: 6.5, rel: 2.2, view: 1.85, pierce: 4 }, one(.9, 1.45), [], [], "diamond", "One shot, one kill. The longest view in the game."],
    ["twinshot", "Twinshot", "marksman", "long", { dmg: 3.6, rel: 1.4, view: 1.6 }, pair(.3, .6, 1.25), [], [], "diamond", "Two heavy rifles side by side."],
    ["glaive", "Glaive", "marksman", "long", { dmg: 4.4, rel: 1.5, view: 1.5, r: 1.6 }, one(1.1, 1.1), [], ["boomerang"], "diamond", "A heavy blade that flies out and comes back."],
    ["prism", "Prism", "railgun", "beam", { dmg: 1.4 }, fan(3, .35, .5, 1.05), [], [], "diamond", "Three lasers in a spread."],
    ["lighthouse", "Lighthouse", "railgun", "beam", { dmg: 1.6 }, back(one(.6, 1.1)), [], [], "diamond", "Lasers front and back."],
    ["lance", "Lance", "railgun", "beam", { dmg: 3 }, one(.95, 1.35), [], [], "diamond", "One thick, brutal laser."],
    ["phantom", "Phantom", "ranger", "long", { dmg: 2.4 }, fan(3, .4, .6, 1), [], ["boomerang"], "diamond", "Three returning shots in a fan."],
    ["chakram", "Chakram", "ranger", "long", { dmg: 2.2, r: 1.5 }, ring(4, .6, .9), [], ["boomerang"], "diamond", "Returning blades in all four directions."],
    ["shuttle", "Shuttle", "ranger", "long", { dmg: 2.6 }, back(one(.7, 1)), [], ["boomerang"], "diamond", "Returning shots front and back."],
    ["titan", "Titan", "howitzer", "cannon", {}, one(1.3, 1.05), [], [], "hex", "A cannonball the size of a tank. Plows through anything."],
    ["quake", "Quake", "howitzer", "shell", { dmg: 4, rel: 1.8, r: 1.8 }, back(one(1.4, .75)), [], ["gravity"], "hex", "Huge shells front and back that drag targets into the blast."],
    ["barrage", "Barrage", "howitzer", "shell", { dmg: 2, rel: .8 }, fan(3, .25, .7, .8), [], [], "hex", "Three shells at once. Carpet the ground."],
    ["fireworks", "Fireworks", "cluster", "shell", { dmg: 1.8 }, fan(3, .3, .8, .85), [], ["split"], "hex", "Three bursting shells at once."],
    ["singularity", "Singularity", "cluster", "shell", { dmg: 3, rel: 1.4, r: 1.6 }, one(1.3, .85), [], ["split", "gravity"], "hex", "A shell that pulls everything in, then bursts."],
    ["carpet", "Carpet", "cluster", "shell", {}, back(fan(2, .5, .8, .85)), [], ["split"], "hex", "Bursting shells ahead and behind."],
    ["minefield", "Minefield", "trapper", "trap", {}, ring(4, .7, .9), [], [], "hex", "Traps in four directions."],
    ["bastion", "Bastion", "trapper", "trap", {}, pair(.4, .7), ["warden"], [], "hex", "Twin trap launchers, and traps dropped behind as you move."],
    ["tarpit", "Tarpit", "trapper", "trap", {}, pair(.4, .7), [], ["gravity"], "hex", "Traps that pull targets onto themselves."],
    ["mothership", "Mothership", "carrier", "drone", { rel: .9 }, ring(6, .7, .75, PI / 6), [], [], "square", "Six hatches. A cloud of drones."],
    ["locust", "Locust", "carrier", "drone", { rel: .6, dmg: .55, spd: .9 }, back(fan(2, .5, .6, .7)), [], [], "square", "A fast swarm of small, quick drones."],
    ["legion", "Legion", "carrier", "drone", { rel: .8, dmg: .7 }, ring(8, .6, .7, PI / 8), [], [], "square", "Eight hatches. The biggest swarm in the game."],
    ["saturn", "Saturn", "spinner", "orbit", {}, [], ["hive"], [], "square", "Orbiting bullets plus a bay of hunting drones."],
    ["orrery", "Orrery", "spinner", "drone", {}, ring(3, .8, .8), [], [], "square", "Three hatches; drones circle you until you send them."],
    ["sling", "Sling", "spinner", "drone", { spd: 1.1, dmg: 1.2 }, pair(.4, .8, .8), [], [], "square", "Fast, heavy drones from twin hatches."],
    ["queen", "Queen", "nest", "drone", {}, ring(4, .9, .8, PI / 4), ["hive"], [], "square", "Steered drones from four hatches, plus hunters."],
    ["brood", "Brood", "nest", "drone", { rel: .7, dmg: .6 }, one(1.3, .85), ["hive"], [], "square", "A flood of small drones, plus hunters."],
    ["colony", "Colony", "nest", "drone", {}, back(one(1.1, .85)), ["hive"], [], "square", "Hatches front and back, plus hunters."],
    ["battery", "Battery", "salvo", "rocket", { dmg: 1.7 }, fan(5, .22, .65, .9), [], [], "oct", "Five rockets at once. Nothing survives the wave."],
    ["volley", "Volley", "salvo", "rocket", {}, back(fan(2, .35, .7, .9)), [], [], "oct", "Rockets ahead and behind."],
    ["starburst", "Starburst", "salvo", "rocket", { dmg: 1.6 }, ring(6, .6, .85), [], ["explosive"], "oct", "Six rockets in every direction, with bigger blasts."],
    ["hunter", "Hunter", "swarmer", "rocket", { dmg: 1.4, rel: .55 }, fan(4, .3, .6, .9), [], ["homing"], "oct", "Four racks of chasing missiles."],
    ["tracker", "Tracker", "swarmer", "rocket", { dmg: 2.6, rel: 1 }, one(.9, 1.1), [], ["homing", "explosive"], "oct", "Long missiles that chase and hit with a big blast."],
    ["wasp", "Wasp", "swarmer", "rocket", { dmg: 1.5, rel: .7 }, back(pair(.4, .6, .9)), [], ["homing"], "oct", "Chasing missiles front and back."],
    ["doomsday", "Doomsday", "bazooka", "rocket", { dmg: 6, rel: 2.3, r: 2.2 }, one(1.7, 1.05), [], ["explosive"], "oct", "The biggest rocket. The biggest blast."],
    ["thumper", "Thumper", "bazooka", "rocket", { dmg: 3.6, rel: 1.6, r: 1.6 }, back(one(1.3, .95)), [], [], "oct", "Huge rockets front and back."],
    ["twinbore", "Twinbore", "bazooka", "rocket", { dmg: 3.4, rel: 1.5, r: 1.6 }, pair(.45, 1, .95), [], ["explosive"], "oct", "Twin heavy rockets with bigger blasts."],
    ["inferno", "Inferno", "blaze", "flame", {}, fan(3, .45, .7), [], [], "tri", "Three flamethrowers in a fan."],
    ["dragon", "Dragon", "blaze", "flame", {}, back(pair(.42, .7)), [], [], "tri", "Fire ahead and behind."],
    ["hellmouth", "Hellmouth", "blaze", "flame", { dmg: .32, r: 1.5 }, one(1.5, .8), [], [], "tri", "One enormous nozzle. Huge, hot flames."],
    ["whiteout", "Whiteout", "cryo", "flame", { dmg: .15 }, fan(3, .45, .75, .9), [], ["frost"], "tri", "A freezing fan. Whole crowds stop."],
    ["hoarfrost", "Hoarfrost", "cryo", "flame", { dmg: .15 }, back(one(1, .9)), [], ["frost"], "tri", "Freezing spray front and back."],
    ["permafrost", "Permafrost", "cryo", "flame", { dmg: .16 }, pair(.4, .8, .9), [], ["frost"], "tri", "Twin freezing jets."],
    ["stormbreath", "Stormbreath", "arc", "flame", { dmg: .15 }, fan(3, .4, .7, 1.05), [], ["chain"], "tri", "Three plasma jets that throw lightning."],
    ["plasma", "Plasma", "arc", "flame", { dmg: .17 }, pair(.4, .7, 1.05), [], ["chain"], "tri", "Twin plasma jets."],
    ["thunderfrost", "Thunderfrost", "arc", "flame", { dmg: .17 }, one(.9, 1.1), [], ["chain", "frost"], "tri", "Lightning that freezes. Frozen targets carry it further."],
  ];
  // Stat caps per line (absolute max STAT_MAX). Each line is built to play differently.
  const CAPS = {
    cadet:     { hull: 6, regen: 6, ram: 6, speed: 6, power: 6, pierce: 6, reload: 6, move: 6 },
    duet:      { hull: 7, regen: 6, ram: 4, speed: 7, power: 7, pierce: 5, reload: 10, move: 8 },
    lancer:    { hull: 5, regen: 5, ram: 2, speed: 10, power: 10, pierce: 10, reload: 6, move: 6 },
    lobber:    { hull: 10, regen: 8, ram: 4, speed: 7, power: 9, pierce: 4, reload: 7, move: 4 },
    hatch:     { hull: 6, regen: 7, ram: 2, speed: 9, power: 8, pierce: 9, reload: 9, move: 6 },
    rocketeer: { hull: 7, regen: 5, ram: 3, speed: 8, power: 10, pierce: 3, reload: 7, move: 8 },
    torch:     { hull: 10, regen: 10, ram: 8, speed: 4, power: 7, pierce: 7, reload: 6, move: 10 },
  };

  const PROP = {
    ricochet: "Ricochet", homing: "Homing", split: "Split", explosive: "Explosive", boomerang: "Boomerang", chain: "Chain",
    gravity: "Gravity", frost: "Frost",
  };
  const SYS = { hive: "Hive", warden: "Rear traps", sentry: "Turret" };

  // Build the tree. Paths are child indices ("" = Cadet, "0" = its first child, ...), so saves stay small.
  const ARCH = {}, BY_ID = {}, KIDS = {};
  for (const [id, name, parent, base, over, barrels, sys, props, body, desc] of DEFS) {
    ARCH[id] = Object.assign({ name }, BASE[base], over);
    BY_ID[id] = { id, name, parent, arch: id, base, sys, props, body: BODY[body], bodyKey: body, desc,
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
  const lineOf = n => n.depth ? BY_ID[KIDS.cadet[+n.path[0]]].id : "cadet";
  const cap = (n, k) => CAPS[lineOf(n)][k];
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
    CAPS, lineOf, cap, norm, hash, rng, node, children, lineage, describe, randomPath, lvl, tierAt, mult, power, shot, tank, dps, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Arsenal = L;
})(this);
