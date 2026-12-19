// Rent Day: pure rules. Browser global `RentDay`, node module.exports.
(function (root) {
  "use strict";
  const COLS = 5, ROWS = 4, N = COLS * ROWS;
  const SPIN_GAP = 350;       // ms minimum between spins
  const HOLDS = 2;            // player holds per spin
  const PERIOD = 6;           // spins per rent
  const FREE_CAP = 3;         // most free holds Frost can give per spin
  const RENT0 = 70, RENTG = 1.3, CARRY = 0.25;
  const START_POOL = 10;

  const GLYPHS = {
    pebble:  { name: "Pebble",  color: "#8f95ab", power: 1, offer: 0,   rule: "Plain. Scores 1." },
    seed:    { name: "Seed",    color: "#7bd88f", power: 5, offer: 1,   rule: "Scores 1. Held, it grows (4, 12, 24...). Next to a Lantern or Bell it ripens: cashes its growth, then replants." },
    bell:    { name: "Bell",    color: "#ffe27a", power: 7, offer: 1,   rule: "Scores 2. Doubles every neighbour's score (and ripens Seeds)." },
    ember:   { name: "Ember",   color: "#ff6b4a", power: 9, offer: 1,   rule: "Scores 7. Burns neighbouring Seeds to Ash and takes their growth. Burns out to Ash after 2 spins." },
    frost:   { name: "Frost",   color: "#7fd6ff", power: 2, offer: 1,   rule: "Scores 1. While held, freezes its 2 best neighbours: free holds (max 3 a spin, chains through Frosts)." },
    moth:    { name: "Moth",    color: "#c7a6ff", power: 4, offer: 1,   rule: "Eats the highest-scoring neighbour's score, +2, and turns it to Ash." },
    magnet:  { name: "Magnet",  color: "#ff6fa8", power: 3, offer: 1,   rule: "Scores 1, +2 per pair of equal neighbours. Pulls a copy of its best neighbour in, swapping out its weakest." },
    mirror:  { name: "Mirror",  color: "#e8ecf5", power: 3, offer: 1,   rule: "Copies the rule of its strongest neighbour." },
    root:    { name: "Root",    color: "#c08a55", power: 8, offer: 1,   rule: "Scores 1. Each neighbouring Ash: +6, and the Ash becomes a Seed." },
    ash:     { name: "Ash",     color: "#5b6074", power: 0, offer: 0.5, rule: "Nothing alone. Food for Root." },
    lantern: { name: "Lantern", color: "#ffb347", power: 6, offer: 1,   rule: "Scores 2, +2 per neighbouring Seed it ripens." },
  };
  const IDS = Object.keys(GLYPHS);
  const ORDER = [
    "Mirror copies its strongest neighbour",
    "Magnet pulls pairs together",
    "Ember burns Seeds to Ash",
    "Everything scores its base",
    "Seeds ripen beside Lantern or Bell",
    "Moth eats the best neighbour",
    "Root drinks Ash",
    "Bell doubles neighbours",
    "Ember burns out",
  ];

  const NB = [];
  for (let i = 0; i < N; i++) {
    const x = i % COLS, y = (i / COLS) | 0, a = [];
    if (y > 0) a.push(i - COLS); if (x > 0) a.push(i - 1); if (x < COLS - 1) a.push(i + 1); if (y < ROWS - 1) a.push(i + COLS);
    NB.push(a.sort((p, q) => p - q));
  }
  const dist = (i, j) => Math.abs((i % COLS) - (j % COLS)) + Math.abs(((i / COLS) | 0) - ((j / COLS) | 0));

  function hash(str) { let h = 2166136261; str = String(str); for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rnd(s) { let t = (s.rs = (s.rs + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const draw = s => s.pool[Math.floor(rnd(s) * s.pool.length)];
  const mk = g => ({ g, a: g, age: 0 });
  const seedVal = age => 2 * age * (age + 1);
  const rentFor = n => Math.round(RENT0 * Math.pow(RENTG, n - 1));
  const nm = g => GLYPHS[g].name;

  function create(opts) {
    opts = opts || {};
    const sandbox = opts.mode === "sandbox";
    const s = {
      seed: String(opts.seed == null ? "x" : opts.seed), mode: sandbox ? "sandbox" : "run",
      rs: hash(opts.seed == null ? "x" : opts.seed), pool: [], board: [], held: Array(N).fill(false),
      holdsMax: sandbox ? 20 : HOLDS, spins: 0, period: 0, rentIdx: 1, rent: sandbox ? 0 : rentFor(1),
      periodScore: 0, total: 0, phase: "play", offers: [], lastSpin: -1e9, last: null,
      best: { score: 0, chain: 0, events: [], board: null, spin: 0 }, paid: 0, bestChain: { chain: 0, score: 0, events: [], board: null, spin: 0 },
    };
    if (sandbox) { for (const g of IDS) { s.pool.push(g, g); } }
    else for (let i = 0; i < START_POOL; i++) s.pool.push("pebble");
    for (let i = 0; i < N; i++) s.board.push(mk(draw(s)));
    return s;
  }

  function canSpin(s, now) { return s.phase === "play" && now - s.lastSpin >= SPIN_GAP; }
  function toggleHold(s, i) {
    if (s.phase !== "play" || i < 0 || i >= N) return false;
    if (s.held[i]) { s.held[i] = false; return true; }
    if (s.held.filter(Boolean).length >= s.holdsMax) return false;
    s.held[i] = true; return true;
  }

  // Which tiles Frost would freeze for free if you spun now.
  function freezePlan(s) {
    const kept = s.held.slice(), plan = [], queue = [];
    for (let i = 0; i < N; i++) if (kept[i] && s.board[i].g === "frost") queue.push(i);
    while (queue.length && plan.length < FREE_CAP) {
      const i = queue.shift();
      const cand = NB[i].filter(j => !kept[j] && s.board[j].g !== "pebble" && s.board[j].g !== "ash")
        .sort((a, b) => GLYPHS[s.board[b].g].power - GLYPHS[s.board[a].g].power || a - b);
      for (const j of cand.slice(0, 2)) {
        if (plan.length >= FREE_CAP) break;
        kept[j] = true; plan.push({ frost: i, tile: j });
        if (s.board[j].g === "frost") queue.push(j);
      }
    }
    return { kept, plan };
  }

  // Resolve a board in place. Returns { events, sc }.
  function resolve(b) {
    const ev = [], sc = Array(N).fill(0);
    const push = (txt, at, gain, kind) => ev.push({ txt, at, gain: gain || 0, kind });
    const A = i => b[i].a;
    // 1 Mirror
    for (let i = 0; i < N; i++) {
      if (b[i].g !== "mirror") { b[i].a = b[i].g; continue; }
      let best = -1;
      for (const j of NB[i]) if (b[j].g !== "mirror" && (best < 0 || GLYPHS[b[j].g].power > GLYPHS[b[best].g].power)) best = j;
      b[i].a = best < 0 ? "pebble" : b[best].g;
      if (best >= 0 && !["pebble", "ash"].includes(b[best].g)) push("Mirror copied " + nm(b[best].g), [i, best], 0, "mirror");
    }
    // 2 Magnet
    for (let i = 0; i < N; i++) {
      if (A(i) !== "magnet") continue;
      let a = -1;
      for (const j of NB[i]) if (b[j].g !== "magnet" && (a < 0 || GLYPHS[b[j].g].power > GLYPHS[b[a].g].power)) a = j;
      if (a < 0) continue;
      const g = b[a].g; if (g === "pebble" || g === "ash") continue;
      let B = -1, bd = 99;
      for (let j = 0; j < N; j++) if (j !== a && j !== i && b[j].g === g && !NB[i].includes(j)) { const d = dist(i, j); if (d < bd) { bd = d; B = j; } }
      let C = -1;
      for (const j of NB[i]) if (j !== a && b[j].g !== "magnet" && GLYPHS[b[j].g].power < GLYPHS[g].power && (C < 0 || GLYPHS[b[j].g].power < GLYPHS[b[C].g].power)) C = j;
      if (B < 0 || C < 0) continue;
      const t = b[B]; b[B] = b[C]; b[C] = t;
      push("Magnet pulled " + nm(g) + " in, " + nm(b[B].g) + " out", [i, C, B], 0, "magnet");
    }
    // 3 Ember burns Seeds
    const fuel = Array(N).fill(0);
    for (let i = 0; i < N; i++) {
      if (A(i) !== "ember") continue;
      for (const j of NB[i]) if (b[j].g === "seed") {
        const v = seedVal(b[j].age); fuel[i] += v;
        b[j] = mk("ash");
        push("Ember burned Seed to Ash" + (v ? ", took +" + v + " growth" : ""), [i, j], 0, "ember");
      }
    }
    // 4 base
    const groups = {};
    for (let i = 0; i < N; i++) {
      const g = A(i); let v = 0;
      if (g === "pebble" || g === "frost" || g === "seed" || g === "root") v = 1;
      else if (g === "bell" || g === "lantern") v = 2;
      else if (g === "ember") v = 7 + fuel[i];
      else if (g === "magnet") {
        v = 1; const c = {}; for (const j of NB[i]) { const k = b[j].g; if (k !== "pebble" && k !== "ash") c[k] = (c[k] || 0) + 1; }
        let pairs = 0, pn = []; for (const k in c) { const p = Math.floor(c[k] / 2); if (p) { pairs += p; pn.push(nm(k)); } }
        if (pairs) { v += 2 * pairs; push("Magnet paired " + pn.join(" & ") + " +" + 2 * pairs, [i], 2 * pairs, "magnet"); }
      }
      sc[i] = v;
      if (v && b[i].g !== "mirror") { const k = b[i].g; (groups[k] = groups[k] || { n: 0, v: 0, at: [] }); groups[k].n++; groups[k].v += v; groups[k].at.push(i); }
      else if (v) { (groups.mirror = groups.mirror || { n: 0, v: 0, at: [] }); groups.mirror.n++; groups.mirror.v += v; groups.mirror.at.push(i); }
    }
    const baseEv = []; for (const k of IDS) if (groups[k]) baseEv.push({ txt: nm(k) + (groups[k].n > 1 ? " x" + groups[k].n : "") + " +" + groups[k].v, at: groups[k].at, gain: groups[k].v, kind: k, base: true });
    // base events go at the start of the log
    // 5 ripen
    const rip = [];
    for (let i = 0; i < N; i++) {
      if (b[i].g !== "seed" || b[i].age < 1) continue;
      let by = -1;
      for (const j of NB[i]) if (A(j) === "lantern") { by = j; break; }
      if (by < 0) for (const j of NB[i]) if (A(j) === "bell") { by = j; break; }
      if (by < 0) continue;
      const v = seedVal(b[i].age); sc[i] += v; b[i].age = 0;
      rip.push({ txt: "Seed ripened by " + nm(b[by].g) + " +" + v, at: [i, by], gain: v, kind: "seed" });
      if (A(by) === "lantern") { sc[by] += 2; rip.push({ txt: "Lantern lit by Seed +2", at: [by, i], gain: 2, kind: "lantern" }); }
    }
    // 6 Moth
    const moth = [];
    for (let i = 0; i < N; i++) {
      if (A(i) !== "moth") continue;
      let v = -1;
      for (const j of NB[i]) if (b[j].g !== "moth" && sc[j] > 0 && (v < 0 || sc[j] > sc[v])) v = j;
      if (v < 0) continue;
      const loot = sc[v]; sc[i] += loot + 2; sc[v] = 0;
      moth.push({ txt: "Moth ate " + nm(b[v].g) + " (" + loot + ") +2, left Ash", at: [i, v], gain: 2, kind: "moth" });
      b[v] = mk("ash");
    }
    // 7 Root
    const root = [];
    for (let i = 0; i < N; i++) {
      if (A(i) !== "root") continue;
      for (const j of NB[i]) if (b[j].g === "ash") {
        sc[i] += 6; b[j] = mk("seed");
        root.push({ txt: "Root drank Ash +6, planted Seed", at: [i, j], gain: 6, kind: "root" });
      }
    }
    // 8 Bell
    const bell = [];
    for (let i = 0; i < N; i++) {
      if (A(i) !== "bell") continue;
      for (const j of NB[i]) if (sc[j] > 0) {
        const g = sc[j]; sc[j] *= 2;
        bell.push({ txt: "Bell doubled " + nm(b[j].g) + " +" + g, at: [i, j], gain: g, kind: "bell" });
      }
    }
    // 9 burnout
    const out = [];
    for (let i = 0; i < N; i++) if (A(i) === "ember" && b[i].age >= 1) {
      out.push({ txt: "Ember burned out to Ash", at: [i], gain: 0, kind: "ember" }); b[i] = mk("ash");
    }
    // magnet/mirror/ember rewrites logged first (they came earlier in `ev`), then base, then the rest
    const all = ev.filter(e => !e.gain).concat(baseEv, ev.filter(e => e.gain), rip, moth, root, bell, out);
    return { events: all, sc };
  }

  function spin(s, now) {
    if (s.phase !== "play") return { ok: false, reason: "phase" };
    if (now - s.lastSpin < SPIN_GAP) return { ok: false, reason: "cap" };
    s.lastSpin = now;
    const fp = freezePlan(s), frostEv = fp.plan.map(p => ({ txt: "Frost kept " + nm(s.board[p.tile].g) + " (free hold)", at: [p.frost, p.tile], gain: 0, kind: "frost" }));
    const fresh = Array(N).fill(false);
    for (let i = 0; i < N; i++) {
      if (fp.kept[i]) s.board[i].age++;
      else { s.board[i] = mk(draw(s)); fresh[i] = true; }
    }
    const r = resolve(s.board);
    const events = frostEv.concat(r.events);
    const score = r.sc.reduce((a, b) => a + b, 0);
    const chain = events.filter(e => !e.base).length;
    s.spins++; s.total += score; s.periodScore += score;
    s.held = Array(N).fill(false);
    const snap = s.board.map(t => t.g);
    s.last = { score, events, sc: r.sc, fresh, chain, kept: fp.kept };
    if (score > s.best.score) s.best = { score, chain, events, board: snap, spin: s.spins };
    if (chain > s.bestChain.chain || (chain === s.bestChain.chain && score > s.bestChain.score)) s.bestChain = { score, chain, events, board: snap, spin: s.spins };
    let rentEvent = null;
    if (s.mode === "run") {
      s.period++;
      if (s.period >= PERIOD) {
        if (s.periodScore >= s.rent) { s.paid++; s.phase = "offer"; s.offers = makeOffers(s); rentEvent = "paid"; }
        else { s.phase = "over"; rentEvent = "failed"; }
      }
    }
    return { ok: true, score, events, rent: rentEvent, last: s.last };
  }

  function makeOffers(s) {
    const ids = IDS.filter(g => GLYPHS[g].offer > 0), out = [];
    while (out.length < 3) {
      const tot = ids.filter(g => !out.includes(g)).reduce((a, g) => a + GLYPHS[g].offer, 0);
      let r = rnd(s) * tot;
      for (const g of ids) { if (out.includes(g)) continue; r -= GLYPHS[g].offer; if (r <= 0) { out.push(g); break; } }
    }
    return out;
  }

  // After rent is paid: { add: id } or { remove: id }
  function pick(s, c) {
    if (s.phase !== "offer") return false;
    if (c.add && s.offers.includes(c.add)) s.pool.push(c.add);
    else if (c.remove && s.pool.length > 4 && s.pool.includes(c.remove)) s.pool.splice(s.pool.indexOf(c.remove), 1);
    else return false;
    const surplus = Math.max(0, s.periodScore - s.rent);
    s.rentIdx++; s.rent = rentFor(s.rentIdx); s.period = 0; s.periodScore = Math.floor(surplus * CARRY);
    s.offers = []; s.phase = "play"; return true;
  }

  // Sandbox helpers
  function place(s, i, g) { if (s.mode !== "sandbox" || !GLYPHS[g] || i < 0 || i >= N) return false; s.board[i] = mk(g); return true; }
  function tweak(s, g, d) {
    if (s.mode !== "sandbox") return false;
    if (d > 0) { s.pool.push(g); return true; }
    const k = s.pool.indexOf(g); if (k < 0 || s.pool.length <= 1) return false; s.pool.splice(k, 1); return true;
  }
  function poolCounts(s) { const c = {}; for (const g of s.pool) c[g] = (c[g] || 0) + 1; return c; }
  // Juice tier 0..3 from a spin score against a reference (a fair per-spin share of rent).
  function tier(score, ref) { const r = score / Math.max(1, ref); return r >= 3 ? 3 : r >= 1.6 ? 2 : r >= 0.8 ? 1 : 0; }
  function dailySeed(day) { return "daily-" + day; }

  const api = { COLS, ROWS, N, SPIN_GAP, HOLDS, PERIOD, GLYPHS, IDS, ORDER, NB, create, canSpin, toggleHold, spin, pick, place, tweak, poolCounts, freezePlan, resolve, rentFor, seedVal, tier, dailySeed, mk, makeOffers };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RentDay = api;
})(typeof window !== "undefined" ? window : globalThis);
