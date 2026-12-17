// Arsenal rules: pure, deterministic, no DOM. Browser global `Arsenal`, or require() in node.
// A hand-designed upgrade tree: 50 tanks over 3 tiers (levels 8, 18, 30), level cap 45.
// Every upgrade past tier 1 adds a new verb (a trick), not more barrels. No rammers, no dashing.
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, PI = Math.PI, MIN_INTERVAL = 1 / 30, STAT_MAX = 10, MAX_LEVEL = 45, TIER_LEVELS = [8, 18, 30];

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
    tether:  { kind: "tether", rel: .5, dmg: 1.6, spd: 1, spread: 0, life: 0, r: 0, len: .9, w: .55, move: 1, view: 1.05 },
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
  const BODY = { round: [0, 0], diamond: [4, 0], hex: [6, 0], square: [4, PI / 4], oct: [8, PI / 8], tri: [3, 0], pent: [5, 0] };
  // The tree grows like a classic arena-shooter tree: every tier adds barrels you can see, and branches meet again
  // (a tank listed with two parents can be reached from either). Four tiers: levels 8, 16, 28, 40; cap 45.
  // id, name, parent(s), base weapon, overrides, barrels, systems, shot properties, body, description
  // Every upgrade past tier 1 gives a new verb (a "trick": a new way to aim, defend, build or control), never just more barrels.
  // id, name, parent(s), base weapon, overrides, barrels, tricks, shot properties, body, description
  const DEFS = [
    ["cadet", "Cadet", null, "gun", {}, one(), [], [], "round", "A single steady gun. Everything starts here."],
    // tier 1 (level 8): six weapons
    ["duet", "Duet", "cadet", "gun", {}, pair(), [], [], "round", "Two guns side by side."],
    ["lancer", "Lancer", "cadet", "long", {}, one(.7, 1.05), ["scope"], [], "diamond", "A long rifle. Hold right-click or Shift to scope far ahead."],
    ["hatch", "Hatch", "cadet", "drone", {}, sides(), [], [], "square", "No guns. Drones swarm your cursor while you hold fire."],
    ["picket", "Picket", "cadet", "trap", {}, one(1, .95), [], [], "diamond", "Lays traps that sit and wait."],
    ["lobber", "Lobber", "cadet", "shell", {}, one(1, .9), [], [], "hex", "Shells arc over everything and explode where you aim."],
    ["torch", "Torch", "cadet", "flame", {}, one(), [], [], "tri", "A flamethrower. Burns everything in front."],
    // tier 2 (level 18): every tank is a new verb
    ["gatling", "Gatling", "duet", "spray", { spread: .16 }, one(1.15, 1.1), ["spin"], [], "round", "Spins up: the longer you hold fire, the faster it shoots. Slows you while spinning."],
    ["sentinel", "Sentinel", "duet", "gun", {}, pair(.42, .7, .95), ["auto"], [], "oct", "The guns aim and fire on their own. You drive; your cursor picks the target."],
    ["aegis", "Aegis", "duet", "gun", {}, one(.85, .95), ["shield"], [], "round", "A shield in front blocks bullets. Fight from behind it."],
    ["railgun", "Railgun", "lancer", "long", { dmg: 3.6, rel: 1 }, one(.75, 1.35), ["scope", "charge"], [], "diamond", "Hold to charge, release to fire. A full charge is five times the hit and pierces a crowd."],
    ["stalker", "Stalker", "lancer", "long", {}, one(.65, 1.2), ["scope", "cloak"], [], "diamond", "Stop shooting and you vanish. The first shot out of hiding hits 2.5 times as hard."],
    ["laser", "Laser", "lancer", "beam", {}, one(.6, 1.15), ["scope"], [], "diamond", "A held laser that cuts through a whole line."],
    ["reaper", "Reaper", "hatch", "drone", {}, sides(1.1, .8), ["necro"], [], "pent", "Shapes you destroy rise as your drones."],
    ["foundry", "Foundry", "hatch", "drone", { rel: 2 }, one(1.3, .9), ["minion"], [], "square", "Builds small tanks that drive and shoot for you."],
    ["spinner", "Spinner", "hatch", "orbit", {}, [], [], [], "square", "Bullets circle you as armor; fire flings them one by one."],
    ["mason", "Mason", "picket", "trap", { rel: 1.3 }, one(1.4, .85), ["wall"], [], "square", "Throws walls that stop bullets and tanks. Build your own cover."],
    ["minelayer", "Minelayer", "picket", "trap", { rel: .6 }, pair(.35, .7, .9), ["remote"], [], "diamond", "Lays mines. Right-click or Shift sets them all off at once."],
    ["outpost", "Outpost", "picket", "trap", { rel: 2 }, one(1.2, .9), ["turret"], [], "oct", "Drops turrets that shoot whatever comes near, or what you point at."],
    ["pilot", "Pilot", "lobber", "rocket", {}, one(.9, .95), ["guided"], [], "oct", "Rockets steer toward your cursor in flight."],
    ["singularity", "Singularity", "lobber", "shell", { rel: 2.2, dmg: 2 }, one(1.4, .85), ["hole"], [], "hex", "Shells open a black hole that drags everything in, then bursts."],
    ["siege", "Siege", "lobber", "shell", {}, one(1.1, 1), ["siege"], [], "square", "Stand still to dig in: double fire rate and much longer range."],
    ["leech", "Leech", "torch", "tether", {}, one(.8, .9), ["drain"], [], "tri", "Latch a beam onto whatever is nearest your cursor and drain its life into yours."],
    ["napalm", "Napalm", "torch", "flame", {}, one(1.05, .95), ["napalm"], [], "tri", "Flames leave burning ground behind."],
    ["cryo", "Cryo", "torch", "flame", { dmg: .17 }, one(1.15, .85), [], ["frost"], "tri", "Freezing spray. Everything it touches slows to a crawl."],
    // tier 3 (level 30): a second verb, and branches meet
    ["gunship", "Gunship", ["gatling", "sentinel"], "spray", { spread: .16 }, pair(.38, .75, 1), ["spin", "auto"], [], "oct", "Self-aiming twin sprayers that spin up while they fire."],
    ["blizzard", "Blizzard", ["gatling", "cryo"], "spray", { spread: .16 }, one(1.3, 1.1), ["spin"], ["frost"], "round", "A spinning frost gun. Hold it and whole crowds freeze."],
    ["warden", "Warden", ["sentinel", "aegis"], "gun", {}, pair(.42, .7, .95), ["auto", "shield"], [], "oct", "The guns aim themselves and the shield turns to face whatever they shoot."],
    ["reflector", "Reflector", "aegis", "gun", {}, one(.85, .95), ["shield", "reflect"], [], "round", "Shots that hit your shield fly back toward your cursor."],
    ["riot", "Riot", "aegis", "pellet", {}, one(1, .9), ["shield", "knock"], [], "round", "A shotgun behind a shield. Pellets shove tanks away."],
    ["phantom", "Phantom", ["railgun", "stalker"], "long", { dmg: 4.5, rel: 1.1 }, one(.8, 1.45), ["scope", "cloak", "charge"], [], "diamond", "Charge your shot unseen. A charged shot from hiding is the hardest hit in the game."],
    ["ion", "Ion", ["railgun", "laser"], "beam", { dmg: 3 }, one(.95, 1.3), ["scope", "charge"], [], "diamond", "Hold to charge, release for a huge laser that lasts as long as you charged."],
    ["specter", "Specter", ["stalker", "reaper"], "drone", {}, sides(.9, .8), ["necro", "cloak"], [], "tri", "You stay invisible while your drones work. Shapes you destroy join the swarm."],
    ["vampire", "Vampire", ["laser", "leech"], "beam", {}, one(.7, 1.1), ["scope", "drain"], [], "tri", "A long laser that heals you with every second it burns."],
    ["overmind", "Overmind", ["reaper", "foundry"], "drone", {}, ring(4, .9, .8, PI / 4), ["overmind"], [], "pent", "Your drones carry guns and shoot whatever they fly past."],
    ["warlord", "Warlord", ["reaper", "foundry"], "drone", { rel: 1.8 }, one(1.5, .9), ["minion", "necro"], [], "pent", "Shapes you destroy rise as tanks that fight for you."],
    ["comet", "Comet", "spinner", "orbit", {}, [], ["guided"], [], "pent", "Flung bullets steer toward your cursor."],
    ["bastion", "Bastion", ["spinner", "aegis"], "orbit", {}, [], ["shield"], [], "round", "Orbiting bullets all round and a shield in front."],
    ["fortress", "Fortress", ["mason", "outpost"], "trap", { rel: 2 }, pair(.4, .9, .85), ["wall", "turret"], [], "square", "Walls with guns on top."],
    ["bunker", "Bunker", ["mason", "siege"], "trap", { rel: 1.3 }, one(1.6, .85), ["wall", "siege"], [], "square", "Dig in behind your walls: standing still doubles how fast you build."],
    ["demolisher", "Demolisher", ["minelayer", "singularity"], "trap", { rel: .8, dmg: 2 }, pair(.35, .8, .9), ["remote", "hole"], [], "hex", "Mines that open black holes when you set them off."],
    ["crawler", "Crawler", "minelayer", "trap", { rel: .7 }, one(1, 1.05), ["remote", "crawl"], [], "diamond", "Mines that creep toward enemy tanks. Set them off when they arrive."],
    ["teslagrid", "Tesla Grid", "outpost", "trap", { rel: 1.6 }, pair(.4, .8, .9), ["turret", "link"], [], "oct", "Turrets linked by lightning. Anything that crosses a link gets zapped."],
    ["warhead", "Warhead", "pilot", "rocket", { dmg: 3.2, rel: 1.5, r: 1.6 }, one(1.3, 1), ["guided", "remote"], ["split"], "oct", "Steer a heavy rocket, then right-click or Shift to burst it into shrapnel."],
    ["hornet", "Hornet", "pilot", "rocket", {}, pair(.42, .7, .9), ["guided", "swarm"], [], "oct", "Each rocket splits into four small steerable rockets."],
    ["horizon", "Event Horizon", "singularity", "shell", { rel: 2.4, dmg: 2.6 }, one(1.7, .85), ["hole", "eat"], [], "hex", "A bigger black hole that also swallows enemy shots."],
    ["bombard", "Bombard", "siege", "shell", {}, pair(.42, .9, .9), ["siege", "auto"], [], "square", "Dig in and your shells pick their own targets."],
    ["harpoon", "Harpoon", "leech", "tether", {}, one(1.05, .9), ["drain", "pull"], [], "tri", "A drain beam that reels your target in."],
    ["inferno", "Inferno", "napalm", "flame", {}, pair(.42, .7), ["napalm", "trail"], [], "tri", "Burning ground in front and a fire trail behind you."],
    ["permafrost", "Permafrost", ["napalm", "cryo"], "flame", { dmg: .17 }, one(1.2, .95), ["napalm", "chill"], ["frost"], "tri", "Freezing spray that leaves ice on the ground."],
  ];
  // Stat caps by weapon role (absolute max STAT_MAX). The weapon you pick decides how you can build.
  const CAPS = {
    cadet:     { hull: 7, regen: 7, ram: 7, speed: 7, power: 7, pierce: 7, reload: 7, move: 7 },
    gunner:    { hull: 7, regen: 6, ram: 4, speed: 7, power: 7, pierce: 6, reload: 10, move: 8 },
    sniper:    { hull: 5, regen: 5, ram: 2, speed: 10, power: 10, pierce: 10, reload: 6, move: 6 },
    heavy:     { hull: 9, regen: 7, ram: 4, speed: 7, power: 10, pierce: 4, reload: 7, move: 5 },
    engineer:  { hull: 9, regen: 8, ram: 3, speed: 6, power: 8, pierce: 8, reload: 8, move: 5 },
    commander: { hull: 6, regen: 7, ram: 2, speed: 9, power: 8, pierce: 9, reload: 9, move: 6 },
    brawler:   { hull: 10, regen: 10, ram: 8, speed: 4, power: 7, pierce: 7, reload: 6, move: 10 },
  };
  const ROLE = { gun: "gunner", spray: "gunner", pellet: "gunner", long: "sniper", beam: "sniper", shell: "heavy", cannon: "heavy", rocket: "heavy",
    trap: "engineer", drone: "commander", orbit: "commander", flame: "brawler", tether: "brawler" };

  const PROP = {
    ricochet: "Ricochet", homing: "Homing", split: "Split", explosive: "Explosive", boomerang: "Boomerang", chain: "Chain",
    gravity: "Gravity", frost: "Frost",
  };
  // Tricks: what a tank does besides shoot. Each one changes how you play.
  const SYS = { scope: "Scope", spin: "Spin-up", auto: "Self-aiming", shield: "Shield", reflect: "Reflect", knock: "Knockback", charge: "Charge",
    cloak: "Cloak", necro: "Raise shapes", minion: "Minions", overmind: "Armed drones", wall: "Walls", remote: "Remote detonate", turret: "Turrets",
    link: "Lightning links", crawl: "Crawling mines", guided: "Steered", swarm: "Swarm", hole: "Black hole", eat: "Eats shots", siege: "Dig in",
    drain: "Drain", pull: "Reel in", napalm: "Napalm", trail: "Fire trail", chill: "Ice ground" };

  // Build the tree. Paths are child indices ("" = Cadet, "0" = its first child, ...), so saves stay small.
  const ARCH = {}, BY_ID = {}, KIDS = {};
  for (const [id, name, parent, base, over, barrels, sys, props, body, desc] of DEFS) {
    ARCH[id] = Object.assign({ name }, BASE[base], over);
    BY_ID[id] = { id, name, parent, arch: id, base, sys, props, body: BODY[body], bodyKey: body, desc,
      barrels: BASE[base].kind === "orbit" ? [] : barrels.map(([a, off, w, len]) => ({ a, off, w, len })) };
    KIDS[id] = [];
    for (const par of parent ? [].concat(parent) : []) KIDS[par].push(id);
  }
  // One node per path: a tank with two parents appears once under each.
  const NODES = new Map();
  (function walk(id, path) {
    const n = Object.assign({}, BY_ID[id], { path, depth: path.length }); n.change = { kind: "tank", key: id, title: n.name, desc: n.desc };
    NODES.set(path, n); KIDS[id].forEach((k, i) => walk(k, path + i));
  })("cadet", "");
  function node(path) { const n = NODES.get(path); if (!n) throw new Error("no tank at " + path); return n; }
  const children = n => KIDS[n.id].map((k, i) => NODES.get(n.path + i));
  const lineage = path => Array.from({ length: path.length + 1 }, (_, i) => node(path.slice(0, i)));
  const describe = n => [...n.sys.map(k => SYS[k]), ...n.props.map(k => PROP[k])].join(" · ") || "";
  function randomPath(depth, r) { let n = node(""); while (n.depth < depth && KIDS[n.id].length) n = children(n)[Math.floor(r() * KIDS[n.id].length)]; return n.path; }
  const lvl = (n, k) => k === "spikes" ? +n.sys.includes("thorn") : k === "dash" ? +n.sys.includes("jet") : +n.props.includes(k);
  const roleOf = n => n.depth ? ROLE[n.base] : "cadet";
  const cap = (n, k) => CAPS[roleOf(n)][k];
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
    const nb = A.kind === "orbit" || A.kind === "beam" || A.kind === "tether" ? 1 : n.barrels.length;
    return s.dmg / s.interval * nb * s.pellets * (1 + .5 * lvl(n, "explosive") + .4 * lvl(n, "chain") + .3 * lvl(n, "split") + .45 * lvl(n, "echo") + .2 * lvl(n, "ricochet"));
  }

  const xpToNext = level => Math.floor(4 * Math.pow(level, 1.35) + 6);
  const evolvesAt = level => TIER_LEVELS.includes(level);

  const L = { TAU, MIN_INTERVAL, STAT_MAX, MAX_LEVEL, TIER_LEVELS, ARCH, BASE, BY_ID, KIDS, NODES, DEFS, PROP, SYS, STATS,
    CAPS, ROLE, roleOf, cap, norm, hash, rng, node, children, lineage, describe, randomPath, lvl, tierAt, mult, power, shot, tank, dps, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Arsenal = L;
})(this);
