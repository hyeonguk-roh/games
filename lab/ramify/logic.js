// Ramify rules: pure, deterministic, no DOM. Browser global `Ramify`, or require() in node.
// The tree is infinite, but every evolve gives a new machine: a different main weapon, barrel layout, add-on
// system or shot property. Nothing ever levels up. Power comes from your level this life and stops at level 30.
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, MIN_INTERVAL = 1 / 30, STAT_MAX = 10, POWER_LEVEL_CAP = 30, MAX_SYS = 2, MAX_PROPS = 3;

  function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  const norm = a => { a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; return Math.abs(a) < 1e-9 ? 0 : a; };

  // Main weapons. kind decides the verb.
  const ARCH = {
    gunner:    { name: "Gunner",    kind: "bullet", desc: "Steady, reliable bullets.", rel: .42, dmg: 1, spd: 1, spread: .04, life: 1.3, r: 1, len: 1, w: .46, move: 1, view: 1 },
    sniper:    { name: "Sniper",    kind: "bullet", desc: "Slow, piercing long shots. You see much further.", rel: 1.25, dmg: 3.4, spd: 1.9, spread: 0, life: 1.5, r: .9, len: 1.9, w: .34, move: .9, view: 1.45, pierce: 2 },
    destroyer: { name: "Destroyer", kind: "bullet", desc: "One huge, slow cannonball that plows through everything. Big recoil.", rel: 2.1, dmg: 7, spd: .7, spread: 0, life: 2, r: 2.6, len: 1.05, w: 1, move: .92, view: 1.05, pierce: 4, recoil: 260 },
    hose:      { name: "Hose",      kind: "bullet", desc: "A wide spray of light bullets, fired very fast.", rel: .1, dmg: .3, spd: .95, spread: .32, life: .85, r: .7, len: .75, w: .62, move: 1.05, view: 1, flare: true },
    scatter:   { name: "Scatter",   kind: "pellet", desc: "Point-blank bursts of pellets. Get close.", rel: .95, dmg: .45, spd: 1.15, spread: .42, life: .42, r: .75, len: .85, w: .8, move: 1.08, view: .95, pellets: 7, recoil: 18 },
    commander: { name: "Commander", kind: "drone",  desc: "No guns. Drones fly to your cursor; hold fire to send them in.", rel: 1.1, dmg: .9, spd: .6, spread: 0, life: Infinity, r: 1, len: .7, w: .62, move: .95, view: 1.15 },
    trapper:   { name: "Trapper",   kind: "trap",   desc: "Lay traps that hold ground and block shots.", rel: .75, dmg: 1.6, spd: .7, spread: .1, life: 8, r: 1.15, len: .95, w: .56, move: .95, view: 1.05 },
    rammer:    { name: "Rammer",    kind: "dash",   desc: "No guns. Fast and spiked; fire to dash through things.", rel: 1.2, dmg: 0, spd: 0, spread: 0, life: 0, r: 0, len: 0, w: 0, move: 1.35, view: 1, spikes: 6, ram: 2.6 },
    mortar:    { name: "Mortar",    kind: "shell",  desc: "Shells arc to where you aim and explode.", rel: 1.05, dmg: 2.4, spd: .85, spread: .03, life: 0, r: 1.3, len: .8, w: .72, move: .95, view: 1.2, recoil: 14 },
    orbit:     { name: "Orbit",     kind: "orbit",  desc: "Bullets circle you as a shield. Fire to fling them.", rel: .32, dmg: 1.1, spd: 1.05, spread: 0, life: Infinity, r: 1, len: 0, w: 0, move: 1, view: 1 },
    beam:      { name: "Beam",      kind: "beam",   desc: "A continuous laser that cuts through a line of targets.", rel: 1, dmg: 2.2, spd: 1, spread: 0, life: 0, r: 0, len: 1.5, w: .4, move: .95, view: 1.15 },
  };
  const ARCHS = Object.keys(ARCH);
  const NO_LAYOUT = ["dash", "orbit"];

  // Barrel layouts, each mirror-symmetric about the aim.
  const LAYOUT = {
    single: { name: "",       desc: "One barrel.", b: [[0, 0, 1]] },
    twin:   { name: "Twin",   desc: "Two barrels side by side.", b: [[0, .5, .8], [0, -.5, .8]] },
    triple: { name: "Triple", desc: "Three barrels in a fan.", b: [[0, 0, 1], [.45, 0, .8], [-.45, 0, .8]] },
    penta:  { name: "Penta",  desc: "Five barrels in a wide fan.", b: [[0, 0, 1], [.3, 0, .85], [-.3, 0, .85], [.6, 0, .7], [-.6, 0, .7]] },
    flank:  { name: "Flank",  desc: "A barrel forward and one covering your back.", b: [[0, 0, 1], [Math.PI, 0, .85]] },
    quad:   { name: "Quad",   desc: "Four barrels in a cross.", b: [[0, 0, 1], [Math.PI / 2, 0, 1], [-Math.PI / 2, 0, 1], [Math.PI, 0, 1]] },
    octo:   { name: "Octo",   desc: "Eight barrels all the way round.", b: Array.from({ length: 8 }, (_, i) => [norm(i * TAU / 8), 0, .8]) },
    hydra:  { name: "Hydra",  desc: "Twin barrels forward and twin barrels behind.", b: [[0, .5, .8], [0, -.5, .8], [Math.PI, .5, .7], [Math.PI, -.5, .7]] },
  };
  const LAYOUTS = Object.keys(LAYOUT);

  // Add-on systems: a second thing your tank does on its own.
  const SYS = {
    hive:   { name: "Hive",   desc: "A drone bay: small drones hunt anything near you." },
    warden: { name: "Warden", desc: "A rear launcher drops traps behind you as you move." },
    sentry: { name: "Sentry", desc: "An auto-turret on top shoots the nearest enemy." },
    halo:   { name: "Halo",   desc: "Three orbs circle you and block bullets." },
    thorn:  { name: "Thorn",  desc: "A spiked hull: ramming does heavy damage." },
    jet:    { name: "Jet",    desc: "Thrusters: press Shift (or Dash) to burst forward." },
  };
  const SYSS = Object.keys(SYS);

  // Shot properties for the main weapon. Each is either on or off.
  const PROP = {
    ricochet:  { name: "Ricochet",  desc: "Shots bounce off walls and targets instead of stopping." },
    homing:    { name: "Homing",    desc: "Shots curve toward the nearest enemy." },
    split:     { name: "Split",     desc: "Shots burst into smaller shots when they hit." },
    explosive: { name: "Explosive", desc: "Hits explode, damaging everything nearby." },
    boomerang: { name: "Boomerang", desc: "Shots fly out, then come back through everything." },
    chain:     { name: "Chain",     desc: "Hits arc lightning to nearby targets." },
    gravity:   { name: "Gravity",   desc: "Shots drag nearby shapes toward them." },
    leech:     { name: "Leech",     desc: "Damage you deal heals you." },
    frost:     { name: "Frost",     desc: "Hits slow whatever they touch." },
    echo:      { name: "Echo",      desc: "Every shot fires again a moment later." },
    overdrive: { name: "Overdrive", desc: "Every kill makes you fire much faster for 3 seconds." },
  };
  const NOT_FOR = {
    dash: ["ricochet", "homing", "split", "boomerang", "gravity", "echo"],
    orbit: ["boomerang"],
    beam: ["ricochet", "homing", "split", "boomerang", "gravity", "echo", "explosive"],
    drone: ["homing", "boomerang", "echo"],
    trap: ["homing", "boomerang"],
    shell: ["boomerang", "ricochet"],
  };
  const propOk = (arch, k) => !(NOT_FOR[ARCH[arch].kind] || []).includes(k);
  const sysOk = (arch, k) => !(k === "jet" && arch === "rammer");
  const has = (n, k) => n.props.includes(k) || n.sys.includes(k);
  // Effect level the game reads: 1 if on, 0 if off. spikes/dash come from systems.
  const lvl = (n, k) => k === "spikes" ? +n.sys.includes("thorn") : k === "dash" ? +n.sys.includes("jet") : +n.props.includes(k);

  function barrels(n) { return NO_LAYOUT.includes(ARCH[n.arch].kind) ? [] : LAYOUT[n.layout].b.map(([a, off, w]) => ({ a, off, w })); }
  function named(n) {
    const lay = NO_LAYOUT.includes(ARCH[n.arch].kind) ? "" : LAYOUT[n.layout].name;
    return [lay, ARCH[n.arch].name, n.sys.map(k => SYS[k].name).join("-")].filter(Boolean).join(" ");
  }
  function make(parent, i, edit) {
    const c = { path: parent.path + i, depth: parent.depth + 1, arch: parent.arch, layout: parent.layout, sys: parent.sys.slice(), props: parent.props.slice(), hist: parent.hist };
    c.change = edit(c);
    c.hist = parent.hist.concat(c.change.key).slice(-8); // recent picks, avoided next time
    c.props = c.props.filter(k => propOk(c.arch, k)); c.sys = c.sys.filter(k => sysOk(c.arch, k));
    c.barrels = barrels(c); c.name = named(c);
    return c;
  }
  const swapIn = (list, max, k, r) => { if (list.length < max) { list.push(k); return null; } const j = Math.floor(r() * list.length), out = list[j]; list[j] = k; return out; };

  const fresh = (opts, node) => { const f = opts.filter(o => !node.hist.includes(o)); return f.length ? f : opts; };
  function children(node) {
    const r = rng(hash("o:" + node.path));
    const kind = ARCH[node.arch].kind;
    // 1: a new main weapon or a new barrel layout
    const weapon = NO_LAYOUT.includes(kind) || r() < .5;
    const c0 = make(node, 0, c => {
      if (weapon) { c.arch = pick(fresh(ARCHS.filter(a => a !== node.arch), node), r); return { kind: "arch", key: c.arch, title: "Become a " + ARCH[c.arch].name, desc: ARCH[c.arch].desc }; }
      c.layout = pick(fresh(LAYOUTS.filter(l => l !== node.layout && l !== "single"), node), r); return { kind: "layout", key: c.layout, title: (LAYOUT[c.layout].name || "Single") + " barrels", desc: LAYOUT[c.layout].desc };
    });
    // 2: a new add-on system (swaps one out once you have two)
    const c1 = make(node, 1, c => {
      const k = pick(fresh(SYSS.filter(s => !c.sys.includes(s) && sysOk(c.arch, s)), node), r), out = swapIn(c.sys, MAX_SYS, k, r);
      return { kind: "sys", key: k, out, title: (out ? SYS[out].name + " → " : "Add ") + SYS[k].name, desc: SYS[k].desc };
    });
    // 3: a new shot property (swaps one out once you have three)
    const c2 = make(node, 2, c => {
      const opts = Object.keys(PROP).filter(p => !c.props.includes(p) && propOk(c.arch, p)), k = pick(fresh(opts, node), r), out = swapIn(c.props, MAX_PROPS, k, r);
      return { kind: "prop", key: k, out, title: (out ? PROP[out].name + " → " : "Add ") + PROP[k].name + " shots", desc: PROP[k].desc };
    });
    return [c0, c1, c2];
  }

  const ROOT = { path: "", depth: 0, arch: "gunner", layout: "single", sys: [], props: [], change: null, hist: ["gunner", "single"] };
  ROOT.barrels = barrels(ROOT); ROOT.name = named(ROOT);
  const cache = new Map([["", ROOT]]);
  function node(path) {
    if (!/^[012]*$/.test(path)) throw new Error("bad path " + path);
    if (cache.has(path)) return cache.get(path);
    let k = path.length; while (!cache.has(path.slice(0, k))) k--;
    for (; k < path.length; k++) children(cache.get(path.slice(0, k))).forEach(c => cache.set(c.path, c));
    return cache.get(path);
  }
  const lineage = path => Array.from({ length: path.length + 1 }, (_, i) => node(path.slice(0, i)));
  const describe = n => n.props.map(k => PROP[k].name).join(" · ") || "Plain shots";
  function randomPath(depth, r) { let p = ""; for (let i = 0; i < depth; i++) p += Math.floor(r() * 3); return p; }
  const key = n => [n.arch, n.layout, n.sys.slice().sort().join("+"), n.props.slice().sort().join("+")].join("|");

  // Stats: up to STAT_MAX points each. Power: grows with level until POWER_LEVEL_CAP, then stops.
  const STATS = [["hull", "Hull"], ["regen", "Regen"], ["ram", "Ram"], ["speed", "Shot speed"], ["power", "Shot power"], ["pierce", "Pierce"], ["reload", "Reload"], ["move", "Move"]];
  function mult(k, p) {
    p = Math.min(STAT_MAX, p || 0);
    if (k === "reload") return 1 / (1 + 0.08 * p);
    if (k === "move" || k === "speed") return 1 + 0.45 * Math.log1p(p * 0.3);
    return 1 + 0.12 * p;
  }
  const power = level => Math.pow(1.03, Math.min(level || 1, POWER_LEVEL_CAP) - 1);

  function shot(n, st, level) {
    const A = ARCH[n.arch], nb = Math.max(1, n.barrels.length);
    let interval = A.rel * mult("reload", st.reload), dmg = 7 * A.dmg * power(level) * mult("power", st.power) * Math.pow(nb, -0.85); // more barrels = more coverage, only a little more damage
    if (interval < MIN_INTERVAL) { dmg *= MIN_INTERVAL / interval; interval = MIN_INTERVAL; }
    return { interval, dmg, spd: 520 * A.spd * mult("speed", st.speed), r: 6 * A.r, life: A.life,
      hits: 1 + (A.pierce || 0) + Math.min(STAT_MAX, st.pierce || 0), spread: A.spread, pellets: A.pellets || 1,
      range: 560 * mult("speed", st.speed) * A.len, recoil: A.recoil || 4 };
  }
  function tank(n, st, level) {
    const A = ARCH[n.arch], pw = power(level), maxHp = 100 * mult("hull", st.hull) * (1 + 0.02 * Math.min(level || 1, POWER_LEVEL_CAP)) * pw;
    const spikes = (A.spikes || 0) + (n.sys.includes("thorn") ? 6 : 0);
    return { maxHp, regen: maxHp * 0.012 * (1 + 0.3 * Math.min(STAT_MAX, st.regen || 0)), spikes,
      ram: 8 * (1 + 0.5 * spikes) * (A.ram || 1) * mult("ram", st.ram) * pw,
      move: 250 * A.move * mult("move", st.move), r: 24 + (n.sys.length + n.props.length) * 1.2, view: A.view };
  }
  function dps(n, st, level) {
    const A = ARCH[n.arch], s = shot(n, st, level);
    if (A.kind === "dash") return tank(n, st, level).ram * 3;
    const nb = A.kind === "orbit" || A.kind === "beam" ? 1 : n.barrels.length;
    return s.dmg / s.interval * nb * s.pellets * (1 + .5 * lvl(n, "explosive") + .4 * lvl(n, "chain") + .3 * lvl(n, "split") + .45 * lvl(n, "echo") + .2 * lvl(n, "ricochet"));
  }

  const xpToNext = level => Math.floor(4 * Math.pow(level, 1.35) + 6);
  const evolvesAt = level => level % 5 === 0;

  const L = { TAU, MIN_INTERVAL, STAT_MAX, POWER_LEVEL_CAP, MAX_SYS, MAX_PROPS, ARCH, ARCHS, LAYOUT, LAYOUTS, SYS, SYSS, PROP, STATS,
    norm, hash, rng, node, children, lineage, describe, randomPath, key, propOk, sysOk, has, lvl, mult, power, shot, tank, dps, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Ramify = L;
})(this);
