// Ramify rules: pure, deterministic, no DOM. Browser global `Ramify`, or require() in node.
// The upgrade tree is infinite. Every node offers 3 children: two add or level up an ability, one turns you
// into a different class (keeping your abilities). Classes change how you play; abilities stack and combine.
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, MAX_BARRELS = 12, MIN_INTERVAL = 1 / 30;

  function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const norm = a => { a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; return Math.abs(a) < 1e-9 ? 0 : a; };

  // Classes. kind decides the verb; the numbers tune it.
  const ARCH = {
    gunner:    { name: "Gunner",    kind: "bullet", desc: "Steady, reliable bullets.", rel: .42, dmg: 1, spd: 1, spread: .04, life: 1.3, r: 1, len: 1, w: .46, move: 1, view: 1 },
    sniper:    { name: "Sniper",    kind: "bullet", desc: "Slow, piercing long shots. You see much further.", rel: 1.25, dmg: 3.4, spd: 1.9, spread: 0, life: 1.5, r: .9, len: 1.9, w: .34, move: .88, view: 1.45, pierce: 2 },
    hose:      { name: "Hose",      kind: "bullet", desc: "A wide spray of light bullets, fired very fast.", rel: .1, dmg: .3, spd: .95, spread: .32, life: .85, r: .7, len: .75, w: .62, move: 1.05, view: 1, flare: true },
    scatter:   { name: "Scatter",   kind: "pellet", desc: "Point-blank bursts of pellets. Get close.", rel: .95, dmg: .45, spd: 1.15, spread: .42, life: .42, r: .75, len: .85, w: .8, move: 1.08, view: .95, pellets: 7 },
    commander: { name: "Commander", kind: "drone",  desc: "No guns. Drones fly to your cursor; hold fire to send them in. Bullets knock them out.", rel: 1.1, dmg: .9, spd: .6, spread: 0, life: Infinity, r: 1, len: .7, w: .62, move: .95, view: 1.15 },
    trapper:   { name: "Trapper",   kind: "trap",   desc: "Lay traps that hold ground and soak up shots.", rel: .75, dmg: 1.6, spd: .7, spread: .1, life: 8, r: 1.15, len: .95, w: .56, move: .95, view: 1.05 },
    rammer:    { name: "Rammer",    kind: "dash",   desc: "No guns. Fast and spiked; fire to dash through things.", rel: 1.2, dmg: 0, spd: 0, spread: 0, life: 0, r: 0, len: 0, w: 0, move: 1.35, view: 1, spikes: 6, ram: 2.6 },
    mortar:    { name: "Mortar",    kind: "shell",  desc: "Shells arc to where you aim and explode.", rel: 1.05, dmg: 2.4, spd: .85, spread: .03, life: 0, r: 1.3, len: .8, w: .72, move: .95, view: 1.2 },
    orbit:     { name: "Orbit",     kind: "orbit",  desc: "Bullets circle you as a shield. Fire to fling them.", rel: .32, dmg: 1.1, spd: 1.05, spread: 0, life: Infinity, r: 1, len: 0, w: 0, move: 1, view: 1 },
    beam:      { name: "Beam",      kind: "beam",   desc: "A continuous laser that cuts through a line of targets.", rel: 1, dmg: 2.2, spd: 1, spread: 0, life: 0, r: 0, len: 1.5, w: .4, move: .95, view: 1.15 },
  };
  const ARCHS = Object.keys(ARCH);

  // Abilities. Every one stacks: taking it again raises its level, with no cap.
  const MOD = {
    ricochet:  { name: "Ricochet",  adj: "Ricochet",  desc: "Shots bounce off walls and targets instead of stopping." },
    homing:    { name: "Homing",    adj: "Seeking",   desc: "Shots curve toward the nearest enemy." },
    split:     { name: "Split",     adj: "Splitting", desc: "Shots burst into smaller shots when they hit." },
    explosive: { name: "Explosive", adj: "Blast",     desc: "Hits explode, damaging everything nearby." },
    boomerang: { name: "Boomerang", adj: "Boomerang", desc: "Shots fly out, then come back through everything." },
    chain:     { name: "Chain",     adj: "Arc",       desc: "Hits arc lightning to nearby targets." },
    gravity:   { name: "Gravity",   adj: "Gravity",   desc: "Shots drag nearby shapes and tanks toward them." },
    leech:     { name: "Leech",     adj: "Leeching",  desc: "Damage you deal heals you." },
    frost:     { name: "Frost",     adj: "Frost",     desc: "Hits slow whatever they touch." },
    echo:      { name: "Echo",      adj: "Echo",      desc: "Every shot fires again a moment later." },
    dash:      { name: "Dash",      adj: "Dashing",   desc: "Press Shift (or the Dash button) to burst forward." },
    spikes:    { name: "Spikes",    adj: "Spiked",    desc: "Your body deals heavy ramming damage." },
    overdrive: { name: "Overdrive", adj: "Overdrive", desc: "Every kill makes you fire much faster for 3 seconds." },
    fork:      { name: "Fork",      adj: "Forked",    desc: "Each barrel splits into an angled pair.", pattern: 2 },
    twin:      { name: "Twin",      adj: "Twin",      desc: "Each barrel becomes two, side by side.", pattern: 2 },
    flank:     { name: "Flank",     adj: "Flank",     desc: "Every barrel gets a mirror firing behind you.", pattern: 2 },
    ring:      { name: "Ring",      adj: "Ring",      desc: "Your barrels repeat all the way around you.", pattern: 3 },
  };
  const NOT_FOR = {
    dash: ["ricochet", "homing", "split", "boomerang", "gravity", "echo", "fork", "twin", "flank", "ring", "dash"],
    orbit: ["fork", "twin", "flank", "ring", "boomerang"],
    beam: ["ricochet", "homing", "split", "boomerang", "gravity", "echo", "explosive"],
    drone: ["homing", "boomerang", "echo"],
    trap: ["homing", "boomerang"],
    shell: ["boomerang", "ricochet"],
  };
  const allowed = (arch, k) => !(NOT_FOR[ARCH[arch].kind] || []).includes(k);
  const active = n => Object.keys(n.mods).filter(k => allowed(n.arch, k));
  const lvl = (n, k) => allowed(n.arch, k) ? (n.mods[k] || 0) : 0;
  const ROMAN = ["", "", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];
  const roman = v => v < ROMAN.length ? ROMAN[v] : " " + v;

  // Barrel layout. Always mirror-symmetric about the aim: (a, off) has a partner at (-a, -off).
  function pattern(layout, k, r) {
    if (k === "fork") { const t = .25 + r() * .35; return layout.flatMap(b => [{ ...b, a: norm(b.a + t) }, { ...b, a: norm(b.a - t) }]); }
    if (k === "twin") return layout.flatMap(b => { const d = Math.max(.2, b.w * .5); return [{ ...b, off: b.off + d, w: b.w * .8 }, { ...b, off: b.off - d, w: b.w * .8 }]; });
    if (k === "flank") return layout.concat(layout.map(b => ({ ...b, a: norm(b.a + Math.PI) })));
    if (k === "ring") { let n = 5; while (n > 2 && layout.length * n > MAX_BARRELS) n--; const out = []; for (let i = 0; i < n; i++) for (const b of layout) out.push({ ...b, a: norm(b.a + TAU * i / n) }); return out; }
    return layout;
  }
  const fitsPattern = (n, k) => n.layout.length * MOD[k].pattern <= MAX_BARRELS;

  const ROOT = { path: "", depth: 0, arch: "gunner", mods: {}, layout: [{ a: 0, off: 0, w: 1 }], recent: [], power: 1, change: null, name: "Gunner" };

  function named(n) {
    const rec = n.recent.filter(k => allowed(n.arch, k) && !MOD[k].pattern).slice(-1)[0] || n.recent.filter(k => allowed(n.arch, k)).slice(-1)[0];
    return (rec ? MOD[rec].adj + " " : "") + ARCH[n.arch].name;
  }
  function child(node, i, kind, key) {
    const c = { ...node, mods: { ...node.mods }, layout: node.layout.map(b => ({ ...b })), recent: node.recent.slice() };
    c.path = node.path + i; c.depth = node.depth + 1; c.power = Math.pow(1.15, c.depth);
    if (kind === "arch") { c.arch = key; c.change = { kind, key, title: "Become a " + ARCH[key].name, desc: ARCH[key].desc }; }
    else {
      c.mods[key] = (c.mods[key] || 0) + 1;
      if (MOD[key].pattern) c.layout = pattern(c.layout, key, rng(hash("p:" + c.path)));
      c.recent.push(key); if (c.recent.length > 6) c.recent.shift();
      c.change = { kind, key, title: (c.mods[key] > 1 ? "" : "New: ") + MOD[key].name + roman(c.mods[key]), desc: MOD[key].desc };
    }
    // side-by-side barrels never overlap
    for (const b of c.layout) for (const o of c.layout)
      if (b !== o && Math.abs(norm(b.a - o.a)) < 1e-6 && Math.abs(b.off - o.off) > 1e-9) b.w = Math.min(b.w, .85 * Math.abs(b.off - o.off) / ARCH[c.arch].w || b.w);
    c.name = named(c);
    return c;
  }
  function children(node) {
    const r = rng(hash("o:" + node.path));
    const usable = Object.keys(MOD).filter(k => allowed(node.arch, k) && !(MOD[k].pattern && !fitsPattern(node, k)));
    const order = shuffle(usable, r), fresh = order.filter(k => !node.mods[k]), old = order.filter(k => node.mods[k]);
    // mostly new abilities, sometimes a level-up of one you have
    const picks = (old.length && r() < .35) ? [fresh[0] || old[0], old[0]] : [fresh[0] || old[0], fresh[1] || old[0]];
    if (picks[0] === picks[1]) picks[1] = order.find(k => k !== picks[0]) || picks[0];
    const arch = shuffle(ARCHS.filter(a => a !== node.arch), r)[0];
    return [child(node, 0, "mod", picks[0]), child(node, 1, "mod", picks[1]), child(node, 2, "arch", arch)];
  }

  // node(path): walks from the deepest cached ancestor, so any depth works without recursion.
  const cache = new Map([["", ROOT]]);
  function node(path) {
    if (!/^[012]*$/.test(path)) throw new Error("bad path " + path);
    if (cache.has(path)) return cache.get(path);
    let k = path.length; while (!cache.has(path.slice(0, k))) k--;
    for (; k < path.length; k++) children(cache.get(path.slice(0, k))).forEach(c => cache.set(c.path, c));
    return cache.get(path);
  }
  const lineage = path => Array.from({ length: path.length + 1 }, (_, i) => node(path.slice(0, i)));
  const describe = n => active(n).map(k => MOD[k].name + roman(n.mods[k])).join(" · ") || "No abilities yet";
  function randomPath(depth, r) { let p = ""; for (let i = 0; i < depth; i++) p += Math.floor(r() * 3); return p; }

  // Stats: no cap. Every point always helps.
  const STATS = [["hull", "Hull"], ["regen", "Regen"], ["ram", "Ram"], ["speed", "Shot speed"], ["power", "Shot power"], ["pierce", "Pierce"], ["reload", "Reload"], ["move", "Move"]];
  function mult(k, p) {
    p = p || 0;
    if (k === "reload") return 1 / (1 + 0.08 * p);
    if (k === "move" || k === "speed") return 1 + 0.45 * Math.log1p(p * 0.3);
    return 1 + 0.12 * p;
  }

  // Per-barrel shot. Fire rate above 30/s turns into damage, so reload never stops paying off.
  function shot(n, st) {
    const A = ARCH[n.arch], barrels = A.kind === "dash" || A.kind === "orbit" || A.kind === "beam" ? 1 : n.layout.length;
    let interval = A.rel * mult("reload", st.reload), dmg = 7 * A.dmg * n.power * mult("power", st.power) * Math.pow(barrels, -0.4); // total grows as barrels^0.6: more barrels always help, never 5x at once
    if (interval < MIN_INTERVAL) { dmg *= MIN_INTERVAL / interval; interval = MIN_INTERVAL; }
    return { interval, dmg, spd: 520 * A.spd * mult("speed", st.speed), r: 6 * A.r, life: A.life,
      hits: 1 + (A.pierce || 0) + (st.pierce || 0), spread: A.spread, pellets: A.pellets || 1,
      range: 560 * mult("speed", st.speed) * A.len };
  }
  function tank(n, st, level) {
    const A = ARCH[n.arch], maxHp = 100 * mult("hull", st.hull) * (1 + 0.1 * level) * Math.sqrt(n.power);
    const spikes = (A.spikes || 0) + 2 * lvl(n, "spikes");
    return { maxHp, regen: maxHp * 0.012 * (1 + 0.3 * (st.regen || 0)), spikes,
      ram: 8 * (1 + 0.5 * spikes) * (A.ram || 1) * mult("ram", st.ram) * n.power,
      move: 250 * A.move * mult("move", st.move), r: 22 + Math.min(16, n.depth * 0.8), view: A.view };
  }

  // Rough damage per second, used to show players what an evolve really changes.
  function dps(n, st) {
    const A = ARCH[n.arch], s = shot(n, st), t = tank(n, st, 1);
    if (A.kind === "dash") return t.ram * 3;
    const barrels = A.kind === "orbit" || A.kind === "beam" ? 1 : n.layout.length;
    let v = s.dmg / s.interval * barrels * s.pellets;
    v *= 1 + .5 * lvl(n, "explosive") + .4 * lvl(n, "chain") + .3 * lvl(n, "split") + .45 * lvl(n, "echo") + .2 * lvl(n, "ricochet");
    return v;
  }
  const xpToNext = level => Math.floor(4 * Math.pow(level, 1.35) + 6); // first evolve (level 5) after ~85 xp
  const evolvesAt = level => level % 5 === 0;

  const L = { TAU, MAX_BARRELS, MIN_INTERVAL, ARCH, ARCHS, MOD, STATS, norm, hash, rng, node, children, lineage, describe, randomPath,
    allowed, active, lvl, roman, mult, shot, tank, dps, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Ramify = L;
})(this);
