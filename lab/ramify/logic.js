// Ramify rules: pure, deterministic, no DOM. Browser global `Ramify`, or require() in node.
// The upgrade tree is infinite: every node has 3 children generated from its path ("", "0", "02", "021", ...).
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, MAX_EMITTERS = 14, MIN_INTERVAL = 1 / 30;

  function hash(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const clone = n => ({ ...n, emitters: n.emitters.map(e => ({ ...e })), tags: [] });
  const gun = () => ({ type: "gun", a: 0, off: 0, len: 1, w: 0.42, dmg: 1, spd: 1, rel: 1, spread: 0.05, size: 1 });

  const ROOT = { path: "", depth: 0, name: "Seed", emitters: [gun()], sides: 6, spikes: 0, hp: 1, move: 1, power: 1, tags: [] };

  // Mutations. Each child of a node applies one (sometimes two) to a copy of its parent.
  const ADDS = new Set(["twin", "fork", "rear", "ring"]);
  const MUT = {
    twin(n, r) { const e = pick(r, n.emitters), d = 0.22 + r() * 0.18; n.emitters.push({ ...e, off: e.off + d, w: e.w * 0.85 }); e.off -= d; e.w *= 0.85; },
    fork(n, r) { const e = pick(r, n.emitters), t = 0.25 + r() * 0.45; n.emitters.push({ ...e, a: e.a + t }); e.a -= t; },
    rear(n, r) { const e = pick(r, n.emitters); n.emitters.push({ ...e, a: e.a + Math.PI, dmg: e.dmg * 0.75 }); },
    ring(n, r) {
      const k = 3 + Math.floor(r() * 4), b = pick(r, n.emitters);
      for (let i = 1; i < k && n.emitters.length < MAX_EMITTERS; i++) n.emitters.push({ ...b, a: b.a + TAU * i / k, dmg: b.dmg * 0.65, w: b.w * 0.85, len: b.len * 0.85 });
    },
    heavy(n) { for (const e of n.emitters) { e.dmg *= 1.8; e.size *= 1.3; e.rel *= 1.45; e.spd *= 0.9; e.w = Math.min(1.1, e.w * 1.15); } },
    rapid(n) { for (const e of n.emitters) { e.rel *= 0.6; e.dmg *= 0.8; e.spread += 0.05; } },
    long(n) { for (const e of n.emitters) { e.spd *= 1.35; e.len = Math.min(2.4, e.len * 1.2); e.dmg *= 1.25; e.rel *= 1.12; e.spread *= 0.5; } },
    drone(n, r) { pick(r, n.emitters).type = "drone"; },
    trap(n, r) { pick(r, n.emitters).type = "trap"; },
    flak(n, r) { pick(r, n.emitters).type = "flak"; },
    spikes(n, r) { n.spikes += 2 + Math.floor(r() * 3); n.hp *= 1.1; },
    hull(n) { n.sides = n.sides >= 12 ? 3 : n.sides + 1; n.hp *= 1.2; n.move *= 0.97; },
    swift(n) { n.move *= 1.12; },
  };
  const KEYS = Object.keys(MUT);
  const LABEL = { twin: "Twin", fork: "Fork", rear: "Rear", ring: "Ring", heavy: "Heavy", rapid: "Rapid", long: "Long",
    drone: "Drones", trap: "Traps", flak: "Flak", spikes: "Spikes", hull: "Hull", swift: "Swift" };

  const SYL = ["ka", "ve", "lo", "ri", "tor", "vex", "an", "mo", "sil", "dra", "qua", "zen", "ith", "ul", "pyr", "nox", "el", "ser", "gal", "fen", "or", "thu", "bri", "ost"];
  function makeName(r) { let s = ""; for (let i = 0, k = 2 + (r() < 0.4 ? 1 : 0); i < k; i++) s += pick(r, SYL); return s[0].toUpperCase() + s.slice(1); }

  function apply(n, key, r) {
    if (ADDS.has(key) && n.emitters.length >= MAX_EMITTERS) key = "heavy"; // emitter cap only for frame rate; power keeps growing
    if ((key === "drone" || key === "trap" || key === "flak") && n.emitters.every(e => e.type === key)) key = "long";
    MUT[key](n, r); n.tags.push(key);
    // Keep each emitter's *shape* playable; raw strength grows without limit through depth power.
    const cl = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    for (const e of n.emitters) {
      e.rel = cl(e.rel, 0.08, 12); e.size = cl(e.size, 0.4, 3.5); e.spd = cl(e.spd, 0.4, 3);
      e.spread = cl(e.spread, 0, 0.6); e.dmg = cl(e.dmg, 0.05, 60);
    }
    n.move = cl(n.move, 0.5, 2.5); n.hp = Math.min(n.hp, 1e6);
  }

  function children(node) {
    const base = rng(hash("order:" + node.path)), order = KEYS.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(base() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    return [0, 1, 2].map(i => {
      const r = rng(hash("node:" + node.path + i)), c = clone(node);
      c.path = node.path + i; c.depth = node.depth + 1; c.power = Math.pow(1.15, c.depth);
      apply(c, order[i], r); // the three siblings always start with different mutations
      if (r() < 0.55) apply(c, pick(r, KEYS), r);
      c.name = makeName(r);
      return c;
    });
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
  const describe = n => n.tags.map(t => LABEL[t]).join(" + ") || "Origin";
  function randomPath(depth, r) { let p = ""; for (let i = 0; i < depth; i++) p += Math.floor(r() * 3); return p; }

  // Stats: no cap. Every point always helps; some grow linearly, some logarithmically.
  const STATS = [["hull", "Hull"], ["regen", "Regen"], ["ram", "Ram"], ["speed", "Shot speed"], ["power", "Shot power"], ["pierce", "Pierce"], ["reload", "Reload"], ["move", "Move"]];
  function mult(k, p) {
    p = p || 0;
    if (k === "reload") return 1 / (1 + 0.08 * p);
    if (k === "move" || k === "speed") return 1 + 0.45 * Math.log1p(p * 0.3);
    return 1 + 0.12 * p;
  }

  // One emitter's shot. Fire rate above 30/s turns into damage, so reload never stops paying off.
  function shot(e, n, st) {
    let interval = 0.55 * e.rel * mult("reload", st.reload), dmg = 7 * e.dmg * n.power * mult("power", st.power);
    if (e.type === "drone") { interval *= 2.2; dmg *= 1.6; }
    if (e.type === "trap") { interval *= 1.6; dmg *= 1.5; }
    if (interval < MIN_INTERVAL) { dmg *= MIN_INTERVAL / interval; interval = MIN_INTERVAL; }
    return { interval, dmg, spd: 520 * e.spd * mult("speed", st.speed) * (e.type === "trap" ? 0.7 : 1),
      r: 6 * e.size * (e.w / 0.42), hits: 1 + Math.floor((st.pierce || 0) * 0.5), spread: e.spread };
  }

  function tank(n, st, level) {
    const maxHp = 100 * n.hp * mult("hull", st.hull) * (1 + 0.1 * level);
    return { maxHp, regen: maxHp * 0.012 * (1 + 0.3 * (st.regen || 0)), ram: 8 * (1 + 0.6 * n.spikes) * mult("ram", st.ram) * n.power,
      move: 250 * n.move * mult("move", st.move), r: 22 + Math.min(16, n.depth * 0.8) };
  }

  const xpToNext = level => Math.floor(10 * Math.pow(level, 1.5) + 10);
  const evolvesAt = level => level % 5 === 0;

  const L = { TAU, MAX_EMITTERS, MIN_INTERVAL, STATS, LABEL, hash, rng, node, children, lineage, describe, randomPath, mult, shot, tank, xpToNext, evolvesAt };
  if (typeof module !== "undefined" && module.exports) module.exports = L; else root.Ramify = L;
})(this);
