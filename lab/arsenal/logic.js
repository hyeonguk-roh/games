// Arsenal rules: pure, deterministic, no DOM. Browser global `Arsenal`, or require() in node.
// A fixed, hand-designed upgrade tree: 79 tanks over 3 tiers (levels 5, 12, 20), level cap 40.
// Six lines, three choices at every step. Tanks differ by weapon, not by perks; no rammers, no dashing.
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, PI = Math.PI, MIN_INTERVAL = 1 / 30, STAT_MAX = 10, MAX_LEVEL = 45, TIER_LEVELS = [8, 16, 28, 40];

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
  // The tree grows like a classic arena-shooter tree: every tier adds barrels you can see, and branches meet again
  // (a tank listed with two parents can be reached from either). Four tiers: levels 8, 16, 28, 40; cap 45.
  // id, name, parent(s), base weapon, overrides, barrels, systems, shot properties, body, description
  const DEFS = [
    ["cadet", "Cadet", null, "gun", {}, one(), [], [], "round", "A single steady gun. Everything starts here."],
    // tier 1 (level 8)
    ["duet", "Duet", "cadet", "gun", {}, pair(), [], [], "round", "Two guns side by side."],
    ["lancer", "Lancer", "cadet", "long", {}, one(.7, 1.05), [], [], "diamond", "A long gun: piercing shots and a wider view."],
    ["hose", "Hose", "cadet", "spray", {}, one(1, .85), [], [], "round", "A flared barrel that sprays fast, loose bullets."],
    ["flanker", "Flanker", "cadet", "gun", {}, back(one(1, 1)), [], [], "round", "A gun ahead and one behind."],
    ["lobber", "Lobber", "cadet", "shell", {}, one(1, .9), [], [], "hex", "Shells that arc over everything and explode where you aim."],
    // tier 2 (level 16)
    ["trident", "Trident", "duet", "gun", { spread: .06 }, fan(3, .42), [], [], "round", "Three guns in a fan."],
    ["quadrant", "Quadrant", ["duet", "flanker"], "gun", {}, back(pair()), [], [], "round", "Two guns ahead, two behind."],
    ["bouncer", "Bouncer", "duet", "gun", { r: 1.2 }, pair(.45, .85, .95), [], ["ricochet"], "round", "Twin shots that bounce off walls and targets."],
    ["gatling", "Gatling", ["duet", "hose"], "spray", {}, pair(.35, .7, .9), [], [], "round", "Twin sprayers. A wall of lead up close."],
    ["marksman", "Marksman", "lancer", "long", { dmg: 4.2, rel: 1.6, view: 1.6 }, one(.8, 1.25), [], [], "diamond", "Heavier shots and an even wider view."],
    ["hatch", "Hatch", "lancer", "drone", {}, sides(), [], [], "square", "No guns. Drones swarm your cursor and pass through targets."],
    ["picket", "Picket", "lancer", "trap", {}, one(1, .95), [], [], "diamond", "Lays traps that sit and wait."],
    ["railgun", "Railgun", "lancer", "beam", {}, one(.6, 1.15), [], [], "diamond", "A held laser that cuts through a whole line."],
    ["scattergun", "Scattergun", "hose", "pellet", {}, one(1, .9), [], [], "round", "A shotgun. Devastating up close."],
    ["torch", "Torch", "hose", "flame", {}, one(), [], [], "tri", "A flamethrower. Burns through everything in front."],
    ["cross", "Cross", "flanker", "gun", {}, ring(4, .85), [], [], "round", "Four guns in a cross."],
    ["rearguard", "Rearguard", "flanker", "gun", {}, one(.9), ["warden"], [], "round", "A gun ahead, traps dropped behind as you move."],
    ["howitzer", "Howitzer", "lobber", "shell", { dmg: 4.4, rel: 1.7, r: 1.8 }, one(1.55, .75), [], [], "hex", "One huge slow shell with a massive blast."],
    ["rocketeer", "Rocketeer", "lobber", "rocket", {}, one(.9, .95), [], [], "oct", "Rockets start slow, speed up and explode."],
    ["cluster", "Cluster", "lobber", "shell", {}, fan(2, .5, .8, .85), [], ["split"], "hex", "Shells burst into shrapnel."],
    // tier 3 (level 28)
    ["peacock", "Peacock", "trident", "gun", { spread: .05 }, fan(5, .3, .72), [], [], "round", "Five guns in a wide fan."],
    ["spreadfire", "Spreadfire", "trident", "gun", {}, fan(4, .3, .7, .9), [], ["split"], "round", "Four guns whose shots burst on impact."],
    ["wyvern", "Wyvern", "trident", "gun", {}, [...fan(3, .42, .8), [PI, 0, .8, .9]], [], [], "round", "A three-gun fan and a rear gun."],
    ["octet", "Octet", ["quadrant", "cross"], "gun", {}, ring(8, .75, .9), [], [], "round", "Eight guns all the way round."],
    ["windmill", "Windmill", ["quadrant", "cross"], "gun", {}, ring(4, .85), ["sentry"], [], "round", "Four guns in a cross and a turret."],
    ["pinball", "Pinball", "bouncer", "gun", { r: 1.4, dmg: 1.4, rel: .6 }, fan(3, .42, .9, .9), [], ["ricochet"], "round", "Three big bouncing shots."],
    ["carom", "Carom", "bouncer", "gun", { r: 1.2 }, back(pair(.45, .85, .95)), [], ["ricochet"], "round", "Bouncing shots ahead and behind."],
    ["minigun", "Minigun", "gatling", "spray", { rel: .07, spread: .2, dmg: .36 }, one(1.2, 1.05), [], [], "round", "One spinning barrel. The tightest, fastest stream."],
    ["cyclone", "Cyclone", "gatling", "spray", {}, ring(4, .7, .85), [], [], "round", "Four sprayers in a cross. Spin and shred."],
    ["garrison", "Garrison", "gatling", "spray", {}, pair(.35, .7, .9), ["sentry"], [], "round", "Twin sprayers and a turret."],
    ["deadeye", "Deadeye", "marksman", "long", { dmg: 6.5, rel: 2.2, view: 1.85, pierce: 4 }, one(.9, 1.45), [], [], "diamond", "One shot, one kill. The longest view."],
    ["twinshot", "Twinshot", "marksman", "long", { dmg: 3.6, rel: 1.4, view: 1.6 }, pair(.3, .6, 1.25), [], [], "diamond", "Two heavy rifles side by side."],
    ["seeker", "Seeker", "marksman", "long", { dmg: 2.8 }, one(.7, 1.1), [], ["homing"], "diamond", "Rifle shots that curve onto what you point at."],
    ["carrier", "Carrier", "hatch", "drone", {}, ring(4, .9, .8, PI / 4), [], [], "square", "Four hatches: a bigger swarm."],
    ["spinner", "Spinner", "hatch", "orbit", {}, [], [], [], "square", "Bullets circle you as a shield; fire flings them."],
    ["nest", "Nest", "hatch", "drone", {}, one(1.1, .85), ["hive"], [], "square", "Steered drones plus drones that hunt alone."],
    ["minefield", "Minefield", "picket", "trap", {}, ring(4, .7, .9), [], [], "diamond", "Traps in four directions."],
    ["bastion", "Bastion", ["picket", "rearguard"], "trap", {}, pair(.4, .7), ["warden"], [], "diamond", "Twin trap launchers and traps dropped behind."],
    ["tarpit", "Tarpit", "picket", "trap", {}, one(1.2, .9), [], ["gravity"], "diamond", "Traps that pull targets onto themselves."],
    ["prism", "Prism", "railgun", "beam", { dmg: 1.4 }, fan(3, .35, .5, 1.05), [], [], "diamond", "Three lasers in a spread."],
    ["tesla", "Tesla", "railgun", "beam", { dmg: 1.4 }, pair(.4, .5, 1.05), [], ["chain"], "diamond", "Twin lasers that arc lightning."],
    ["lance", "Lance", "railgun", "beam", { dmg: 3 }, one(.95, 1.35), [], [], "diamond", "One thick, brutal laser."],
    ["blunderbuss", "Blunderbuss", "scattergun", "pellet", { pellets: 12, rel: 1.3, spread: .55 }, one(1.4, .85), [], [], "round", "One huge barrel, twelve pellets a blast."],
    ["scatter", "Scatter", "scattergun", "pellet", {}, fan(3, .4, .75, .85), [], ["ricochet"], "round", "Three shotguns whose pellets bounce."],
    ["breacher", "Breacher", "scattergun", "pellet", {}, back(one(1, .9)), [], [], "round", "Shotguns ahead and behind."],
    ["blaze", "Blaze", "torch", "flame", {}, pair(.42, .7), [], [], "tri", "Twin flamethrowers."],
    ["cryo", "Cryo", "torch", "flame", { dmg: .17 }, one(1.1, .9), [], ["frost"], "tri", "Freezing spray. Everything slows to a crawl."],
    ["arc", "Arc", "torch", "flame", { dmg: .17 }, one(.75, 1.1), [], ["chain"], "tri", "Plasma that throws lightning."],
    ["compass", "Compass", "cross", "gun", {}, ring(6, .75, .9), [], [], "round", "Six guns, evenly spaced."],
    ["fortress", "Fortress", "rearguard", "gun", {}, back(one(.9)), ["sentry", "warden"], [], "round", "Guns ahead and behind, a turret, and rear traps."],
    ["titan", "Titan", "howitzer", "cannon", {}, one(1.3, 1.05), [], [], "hex", "A cannonball the size of a tank."],
    ["quake", "Quake", "howitzer", "shell", { dmg: 4, rel: 1.8, r: 1.8 }, back(one(1.4, .75)), [], ["gravity"], "hex", "Huge shells ahead and behind that drag targets in."],
    ["barrage", "Barrage", "howitzer", "shell", { dmg: 2, rel: .8 }, fan(3, .25, .7, .8), [], [], "hex", "Three shells at once."],
    ["salvo", "Salvo", "rocketeer", "rocket", {}, fan(3, .3, .75, .9), [], [], "oct", "Three rockets in a spread."],
    ["swarmer", "Swarmer", "rocketeer", "rocket", { dmg: 1.6, rel: .7 }, pair(.4, .65, .9), [], ["homing"], "oct", "Twin launchers of missiles that chase what you point at."],
    ["bazooka", "Bazooka", "rocketeer", "rocket", { dmg: 4.2, rel: 1.6, r: 1.7 }, one(1.4, 1), [], [], "oct", "One huge rocket, one huge blast."],
    ["fireworks", "Fireworks", "cluster", "shell", { dmg: 1.8 }, fan(3, .3, .8, .85), [], ["split"], "hex", "Three bursting shells."],
    ["carpet", "Carpet", "cluster", "shell", {}, back(fan(2, .5, .8, .85)), [], ["split"], "hex", "Bursting shells ahead and behind."],
    ["singularity", "Singularity", "cluster", "shell", { dmg: 3, rel: 1.4, r: 1.6 }, one(1.3, .85), [], ["split", "gravity"], "hex", "A shell that pulls everything in, then bursts."],
    // tier 4 (level 40)
    ["aurora", "Aurora", "peacock", "gun", { spread: .04 }, fan(7, .22, .62), [], [], "round", "Seven guns. The widest fan."],
    ["flechette", "Flechette", "spreadfire", "gun", {}, fan(6, .22, .62, .9), [], ["split"], "round", "Six bursting guns."],
    ["hydra", "Hydra", "wyvern", "gun", {}, [...fan(3, .42, .8), ...fan(2, .5, .75, .9).map(([a, o, w, l]) => [norm(a + PI), o, w, l])], [], [], "round", "A three-gun fan ahead, two guns behind."],
    ["corona", "Corona", ["octet", "compass"], "gun", { rel: .5 }, ring(12, .55, .85), [], [], "round", "Twelve guns. A ring of fire."],
    ["citadel", "Citadel", "windmill", "gun", {}, ring(4, .85), ["sentry", "warden"], [], "round", "Four guns, a turret and rear traps."],
    ["nova", "Nova", "compass", "gun", { r: 1.2 }, ring(6, .75, .9), [], ["ricochet"], "round", "Six guns of bouncing shots."],
    ["jackpot", "Jackpot", "pinball", "gun", { r: 1.4, dmg: 1.2, rel: .6 }, fan(5, .3, .8, .9), [], ["ricochet"], "round", "Five big bouncing shots."],
    ["rebound", "Rebound", "carom", "gun", { r: 1.2 }, ring(4, .8, .95), [], ["ricochet"], "round", "Bouncing shots in four directions."],
    ["shredder", "Shredder", "minigun", "spray", { rel: .06, spread: .18, dmg: .32 }, pair(.3, 1, 1.05), [], [], "round", "Two spinning barrels."],
    ["maelstrom", "Maelstrom", "cyclone", "spray", {}, ring(6, .6, .85), [], [], "round", "Six sprayers all around."],
    ["armory", "Armory", "garrison", "spray", {}, pair(.35, .7, .9), ["sentry", "hive"], [], "round", "Twin sprayers, a turret and hunting drones."],
    ["ghost", "Ghost", "deadeye", "long", { dmg: 9, rel: 2.6, view: 2.1, pierce: 6 }, one(1, 1.6), [], [], "diamond", "The heaviest rifle. Sees almost everything."],
    ["duelist", "Duelist", "twinshot", "long", { dmg: 3.6, rel: 1.4, view: 1.6 }, [...pair(.3, .6, 1.25), [PI, 0, .6, 1]], [], [], "diamond", "Twin rifles and one behind."],
    ["phantom", "Phantom", "seeker", "long", { dmg: 2.4 }, fan(2, .5, .65, 1), [], ["homing", "boomerang"], "diamond", "Seeking shots that come back for a second pass."],
    ["mothership", "Mothership", "carrier", "drone", { rel: .9 }, ring(6, .7, .75, PI / 6), [], [], "square", "Six hatches. A cloud of drones."],
    ["legion", "Legion", "carrier", "drone", { rel: .8, dmg: .7 }, ring(8, .6, .7, PI / 8), [], [], "square", "Eight hatches. The biggest swarm."],
    ["saturn", "Saturn", "spinner", "orbit", {}, [], ["hive"], [], "square", "Orbiting bullets plus hunting drones."],
    ["galaxy", "Galaxy", "spinner", "orbit", {}, [], [], ["gravity"], "square", "Orbiting bullets that pull shapes in."],
    ["queen", "Queen", "nest", "drone", {}, ring(4, .9, .8, PI / 4), ["hive"], [], "square", "Steered drones from four hatches, plus hunters."],
    ["brood", "Brood", "nest", "drone", { rel: .7, dmg: .6 }, one(1.3, .85), ["hive"], [], "square", "A flood of small drones, plus hunters."],
    ["warzone", "Warzone", "minefield", "trap", {}, ring(6, .6, .85), [], [], "diamond", "Traps in six directions."],
    ["bulwark", "Bulwark", "bastion", "trap", {}, pair(.4, .7), ["warden", "sentry"], [], "diamond", "Trap launchers, rear traps and a turret."],
    ["blackhole", "Black Hole", "tarpit", "trap", { r: 1.6, dmg: 2.2 }, one(1.5, .9), [], ["gravity"], "diamond", "One huge trap that drags everything onto it."],
    ["spectrum", "Spectrum", "prism", "beam", { dmg: 1.1 }, fan(5, .25, .45, 1.05), [], [], "diamond", "Five lasers in a spread."],
    ["stormcaller", "Stormcaller", "tesla", "beam", { dmg: 1.3 }, back(pair(.4, .5, 1.05)), [], ["chain"], "diamond", "Lightning lasers ahead and behind."],
    ["judgement", "Judgement", "lance", "beam", { dmg: 4.4 }, one(1.25, 1.45), [], [], "diamond", "The thickest laser there is."],
    ["thunderclap", "Thunderclap", "blunderbuss", "pellet", { pellets: 18, rel: 1.6, spread: .6 }, one(1.7, .85), [], [], "round", "Eighteen pellets a blast."],
    ["hailshot", "Hailshot", "scatter", "pellet", {}, fan(5, .3, .65, .85), [], ["ricochet"], "round", "Five shotguns of bouncing pellets."],
    ["porcupine", "Porcupine", "breacher", "pellet", {}, ring(4, .85, .85), [], [], "round", "Shotguns in four directions."],
    ["inferno", "Inferno", "blaze", "flame", {}, fan(3, .45, .7), [], [], "tri", "Three flamethrowers in a fan."],
    ["dragon", "Dragon", "blaze", "flame", {}, back(pair(.42, .7)), [], [], "tri", "Fire ahead and behind."],
    ["whiteout", "Whiteout", "cryo", "flame", { dmg: .15 }, fan(3, .45, .75, .9), [], ["frost"], "tri", "A freezing fan. Whole crowds stop."],
    ["stormbreath", "Stormbreath", "arc", "flame", { dmg: .15 }, fan(3, .4, .7, 1.05), [], ["chain"], "tri", "Three plasma jets that throw lightning."],
    ["thunderfrost", "Thunderfrost", ["arc", "cryo"], "flame", { dmg: .17 }, pair(.4, .8, 1.05), [], ["chain", "frost"], "tri", "Lightning that freezes. Frozen targets carry it further."],
    ["keep", "Keep", "fortress", "gun", {}, back(pair(.4, .8)), ["sentry", "warden"], [], "round", "Twin guns ahead and behind, a turret, rear traps."],
    ["colossus", "Colossus", "titan", "cannon", { dmg: 10, rel: 2.8, r: 3.4 }, one(1.7, 1.1), [], [], "hex", "A cannonball bigger than most tanks."],
    ["epicenter", "Epicenter", "quake", "shell", { dmg: 3, rel: 1.6, r: 1.6 }, ring(4, 1.1, .75), [], ["gravity"], "hex", "Huge shells in four directions that drag targets in."],
    ["bombardier", "Bombardier", "barrage", "shell", { dmg: 1.7, rel: .8 }, fan(5, .2, .6, .8), [], [], "hex", "Five shells at once."],
    ["battery", "Battery", "salvo", "rocket", { dmg: 1.7 }, fan(5, .22, .65, .9), [], [], "oct", "Five rockets at once."],
    ["starburst", "Starburst", "salvo", "rocket", { dmg: 1.6 }, ring(6, .6, .85), [], ["explosive"], "oct", "Rockets in every direction, with bigger blasts."],
    ["hunter", "Hunter", "swarmer", "rocket", { dmg: 1.4, rel: .55 }, fan(4, .3, .6, .9), [], ["homing"], "oct", "Four racks of chasing missiles."],
    ["wasp", "Wasp", "swarmer", "rocket", { dmg: 1.5, rel: .7 }, back(pair(.4, .6, .9)), [], ["homing"], "oct", "Chasing missiles ahead and behind."],
    ["doomsday", "Doomsday", "bazooka", "rocket", { dmg: 6, rel: 2.3, r: 2.2 }, one(1.7, 1.05), [], ["explosive"], "oct", "The biggest rocket. The biggest blast."],
    ["twinbore", "Twinbore", "bazooka", "rocket", { dmg: 3.4, rel: 1.5, r: 1.6 }, pair(.45, 1, .95), [], ["explosive"], "oct", "Twin heavy rockets with bigger blasts."],
    ["finale", "Finale", "fireworks", "shell", { dmg: 1.5 }, fan(5, .22, .7, .85), [], ["split"], "hex", "Five bursting shells."],
    ["blitz", "Blitz", "carpet", "shell", {}, back(fan(3, .35, .7, .85)), [], ["split"], "hex", "Three bursting shells ahead, three behind."],
    ["horizon", "Event Horizon", "singularity", "shell", { dmg: 4.5, rel: 1.8, r: 2.2 }, one(1.7, .85), [], ["split", "gravity"], "hex", "A huge shell that pulls everything in, then bursts."],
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
    trap: "engineer", drone: "commander", orbit: "commander", flame: "brawler" };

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
    const nb = A.kind === "orbit" || A.kind === "beam" ? 1 : n.barrels.length;
    return s.dmg / s.interval * nb * s.pellets * (1 + .5 * lvl(n, "explosive") + .4 * lvl(n, "chain") + .3 * lvl(n, "split") + .45 * lvl(n, "echo") + .2 * lvl(n, "ricochet"));
  }

  const xpToNext = level => Math.floor(4 * Math.pow(level, 1.35) + 6);
  const evolvesAt = level => TIER_LEVELS.includes(level);

  const L = { TAU, MIN_INTERVAL, STAT_MAX, MAX_LEVEL, TIER_LEVELS, ARCH, BASE, BY_ID, KIDS, NODES, DEFS, PROP, SYS, STATS,
    CAPS, ROLE, roleOf, cap, norm, hash, rng, node, children, lineage, describe, randomPath, lvl, tierAt, mult, power, shot, tank, dps, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Arsenal = L;
})(this);
