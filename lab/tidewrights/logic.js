// Tidewrights: pure deterministic rules. Browser global `Tide`, node module.exports.
(function (root) {
  "use strict";
  const W = 10, H = 8, N = W * H;
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0 up, 1 right, 2 down, 3 left
  const PERIOD = 30, MID = 2.5, AMP = 2, PEAK = MID + AMP, DT = 0.25, EPS = 1e-6;
  const LEVY_CYCLES = 3, LEVY_PERIOD = PERIOD * LEVY_CYCLES;
  const PARTS = ["wall", "pan", "pump", "hut", "mill", "sluice"];
  const COST = { wall: 1, pan: 2, pump: 3, hut: 2, mill: 3, sluice: 2 };
  const START = { salt: 10, bp: 11, bpCap: 14, saltPerBp: 9 };
  const LEVY = { base: 24, grow: 1.9, hut: 0.05, late: 0.12 };
  const CROWD = 0.5; // touching pans share one brine supply: each touching neighbour cuts a pan's yield
  const BASE_RULES = {
    wallRise: 2,      // wall top = tile height + this
    evap: 0.05,       // trapped pool surface drop per second
    soak: 0.2,        // brine per second, sea-flooded pan
    poolSoak: 0.07,   // brine per second, trapped-pool pan
    brineCap: 1, cr: 0.12, yield: 5, hutB: 0.5,
    pumpDrain: 0.8, pumpDrop: 1, pumpRadius: 2, pumpUp: 0.1, sluiceDrain: 0.6,
    mill: 3, surgeMul: 1, levyMul: 1, bpCap: START.bpCap,
  };
  const CHARTERS = [
    { id: "tall", name: "Tall walls", txt: "Walls stand 1 higher.", fx: r => { r.wallRise += 1; } },
    { id: "brine", name: "Long brine", txt: "Pans hold 60% more brine.", fx: r => { r.brineCap *= 1.6; } },
    { id: "soak", name: "Deep soak", txt: "Pans soak brine 60% faster.", fx: r => { r.soak *= 1.6; r.poolSoak *= 2; } },
    { id: "sun", name: "Slow sun", txt: "Trapped pools evaporate 60% slower.", fx: r => { r.evap *= 0.4; } },
    { id: "pumps", name: "Strong pumps", txt: "Pumps drain twice as fast and cost half.", fx: r => { r.pumpDrain *= 2; r.pumpUp *= 0.5; r.pumpDrop += 0.5; } },
    { id: "kind", name: "Kind levy", txt: "Every future levy is 15% smaller.", fx: r => { r.levyMul *= 0.85; } },
    { id: "wheel", name: "Mill wheel", txt: "Mills earn double.", fx: r => { r.mill *= 2; } },
    { id: "warm", name: "Warm huts", txt: "Huts add +100% instead of +50%.", fx: r => { r.hutB += 0.5; } },
    { id: "hands", name: "Free hands", txt: "+6 build points now, +3 capacity.", fx: r => { r.bpCap += 3; }, now: s => { s.bp = Math.min(s.rules.bpCap, s.bp + 6); } },
    { id: "ward", name: "Storm warden", txt: "Surges are half as high.", fx: r => { r.surgeMul *= 0.5; } },
    { id: "crust", name: "Quick crust", txt: "Brine crystallises 80% faster.", fx: r => { r.cr *= 1.8; } },
    { id: "mine", name: "Rich brine", txt: "Salt yield +25%.", fx: r => { r.yield *= 1.25; } },
  ];
  const CH_BY_ID = {}; CHARTERS.forEach(c => CH_BY_ID[c.id] = c);

  // ---- seeded randomness
  function rngOf(seed) { seed = seed | 0; return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hash(a, b) { let x = Math.imul(a | 0, 0x9E3779B1) ^ Math.imul((b | 0) + 0x7F4A7C15, 0x85EBCA6B); x ^= x >>> 15; x = Math.imul(x, 0x2C1B3C6D); x ^= x >>> 12; x = Math.imul(x, 0x297A2D39); x ^= x >>> 15; return (x >>> 0) / 4294967296; }
  const xy = i => [i % W, (i / W) | 0];
  const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  // ---- island: heights 0..5, sea on two seeded sides [N,E,S,W]
  function genIsland(seed) {
    const r = rngOf(seed * 7 + 13);
    const sides = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sides[i], sides[j]] = [sides[j], sides[i]]; }
    const sea = [false, false, false, false]; sea[sides[0]] = true; sea[sides[1]] = true;
    const g = []; for (let k = 0; k < 6 * 5; k++) g.push(r());
    const noise = (x, y) => { const fx = x / (W - 1) * 5, fy = y / (H - 1) * 4, x0 = Math.min(4, Math.floor(fx)), y0 = Math.min(3, Math.floor(fy)), tx = fx - x0, ty = fy - y0;
      const a = g[y0 * 6 + x0], b = g[y0 * 6 + x0 + 1], c = g[(y0 + 1) * 6 + x0], d = g[(y0 + 1) * 6 + x0 + 1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty; };
    const h = new Array(N);
    for (let i = 0; i < N; i++) {
      const [x, y] = xy(i); let ds = 99;
      if (sea[0]) ds = Math.min(ds, y); if (sea[1]) ds = Math.min(ds, W - 1 - x);
      if (sea[2]) ds = Math.min(ds, H - 1 - y); if (sea[3]) ds = Math.min(ds, x);
      const v = ds * 0.95 + (noise(x, y) - 0.5) * 4.6 + 0.75;
      h[i] = Math.max(0, Math.min(5, Math.round(v)));
    }
    return { h, sea };
  }

  // ---- tide
  function surgeOf(seed, c, mul = 1) { if (c < 2) return 0; return hash(seed, c) < 0.3 ? (0.5 + 0.9 * hash(seed + 99, c)) * mul : 0; }
  function tideLevel(seed, t, mul = 1) {
    const th = 2 * Math.PI * t / PERIOD, c = Math.floor(t / PERIOD), s = Math.sin(th);
    return MID + AMP * s + surgeOf(seed, c, mul) * Math.max(0, s);
  }
  // Level for a state: seeded surges plus any surge the sandbox forced for a given cycle.
  function levelAt(s, t) {
    const c = Math.floor(t / PERIOD), v = s.force && s.force.cycle === c ? s.force.v : 0;
    return tideLevel(s.seed, t, s.rules.surgeMul) + v * Math.max(0, Math.sin(2 * Math.PI * t / PERIOD));
  }
  function surgeIn(s, c) { return surgeOf(s.seed, c, s.rules.surgeMul) + (s.force && s.force.cycle === c ? s.force.v : 0); }
  function forecast(s, t, n = 3) {
    const out = []; let c = Math.floor(t / PERIOD);
    while (out.length < n) { const tp = (c + 0.25) * PERIOD; if (tp >= t - 0.5) { const su = surgeIn(s, c); out.push({ cycle: c, t: tp, surge: su, peak: PEAK + su }); } c++; }
    return out;
  }
  // Highest tide coming in the next two high tides (4.5 plus any announced surge).
  function nextPeak(s) { return Math.max.apply(null, forecast(s, s.t, 2).map(f => f.peak)); }
  function forceSurge(s, v) { s.force = { cycle: Math.floor(s.t / PERIOD) + 1, v: v == null ? 1.2 : v }; }

  // ---- rules
  function rulesFor(ids) { const r = Object.assign({}, BASE_RULES); for (const id of ids) CH_BY_ID[id] && CH_BY_ID[id].fx(r); return r; }
  function offerCharters(seed, n, taken) {
    const r = rngOf(seed * 31 + n * 977 + 5), pool = CHARTERS.filter(c => !taken.includes(c.id)).map(c => c.id);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, 3);
  }
  function levyAmount(s) {
    let huts = 0; for (let i = 0; i < N; i++) if (s.part[i] === "hut") huts++;
    return Math.round(LEVY.base * Math.pow(LEVY.grow, s.levyIdx) * s.rules.levyMul * (1 + LEVY.hut * huts) * (1 + LEVY.late * Math.max(0, s.levyIdx - 1)));
  }

  // ---- state
  function newState(o) {
    o = o || {}; const seed = o.seed | 0, mode = o.mode || "run", isl = genIsland(seed);
    const s = { seed, mode, h: isl.h, sea: isl.sea, t: 0, part: new Array(N).fill(null), dir: new Array(N).fill(1), brine: new Array(N).fill(0), acc: new Array(N).fill(0),
      water: new Array(N).fill(-1), reach: new Array(N).fill(0), prevD: new Array(N).fill(0), pumpOn: false, level: 0,
      salt: mode === "run" ? START.salt : 0, bp: mode === "run" ? START.bp : 99, bpFrac: 0, charters: [], rules: rulesFor([]),
      force: null, levyIdx: 0, levyAt: LEVY_PERIOD, score: 0, phase: "play", offers: [], totalSalt: 0, breaches: 0, lost: 0 };
    s.level = levelAt(s, 0); updateWater(s, 0, []); for (let i = 0; i < N; i++) s.prevD[i] = depthOf(s, i);
    return s;
  }
  const depthOf = (s, i) => s.water[i] > s.h[i] + EPS ? Math.min(1.5, s.water[i] - s.h[i]) : 0;
  const isWet = (s, i) => s.water[i] > s.h[i] + EPS;
  const crowd = (s, i) => { const [x, y] = xy(i); let n = 0; for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d]; if (inb(a, b) && s.part[b * W + a] === "pan") n++; } return n; };
  const hutsAround = (s, i) => { const [x, y] = xy(i); let n = 0; for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d]; if (inb(a, b) && s.part[b * W + a] === "hut") n++; } return n; };

  // ---- building
  function place(s, i, part, dir) {
    if (s.phase !== "play") return { ok: false, reason: "paused" };
    if (!PARTS.includes(part) || i < 0 || i >= N) return { ok: false, reason: "bad" };
    if (s.part[i] === part) return { ok: false, reason: "same" };
    if (part === "hut" && isWet(s, i)) return { ok: false, reason: "wet" };
    if (part === "hut" && s.h[i] < nextPeak(s)) return { ok: false, reason: "low" };
    const refund = s.part[i] ? Math.floor(COST[s.part[i]] / 2) : 0;
    if (s.mode === "run" && s.bp + refund < COST[part]) return { ok: false, reason: "points" };
    if (s.mode === "run") s.bp = Math.min(s.rules.bpCap, s.bp + refund - COST[part]);
    s.part[i] = part; s.dir[i] = dir == null ? (s.dir[i] | 0) : dir & 3; s.brine[i] = 0; s.acc[i] = 0;
    if (part === "wall") { s.water[i] = -1; s.reach[i] = 0; }
    s.prevD[i] = depthOf(s, i);
    return { ok: true };
  }
  function remove(s, i) {
    if (s.phase !== "play" || !s.part[i]) return false;
    if (s.mode === "run") s.bp = Math.min(s.rules.bpCap, s.bp + Math.floor(COST[s.part[i]] / 2));
    s.part[i] = null; s.brine[i] = 0; s.acc[i] = 0; return true;
  }
  function rotate(s, i) { if (s.part[i] !== "sluice") return false; s.dir[i] = (s.dir[i] + 1) & 3; return true; }

  // ---- flood
  function dropMap(s) {
    const d = new Array(N).fill(0); if (!s.pumpOn) return d; const R = s.rules.pumpRadius;
    for (let p = 0; p < N; p++) if (s.part[p] === "pump") { const [px, py] = xy(p);
      for (let i = 0; i < N; i++) { const [x, y] = xy(i); if (Math.abs(x - px) + Math.abs(y - py) <= R) d[i] = Math.max(d[i], s.rules.pumpDrop); } }
    return d;
  }
  const seaSide = (s, x, y, d) => { // does stepping from (x,y) in direction d leave the map onto a sea side?
    const a = x + DX[d], b = y + DY[d]; return !inb(a, b) && s.sea[d];
  };
  function flood(s, L, drop, ev) {
    const reach = new Array(N).fill(0), q = [], passed = [], wr = s.rules.wallRise, loc = i => L - drop[i];
    const passable = i => { const p = s.part[i]; if (p === "sluice") return false; return p === "wall" ? s.h[i] + wr < loc(i) : s.h[i] < loc(i); };
    const enq = i => { if (!reach[i]) { reach[i] = 1; if (s.part[i] === "wall") passed.push(i); q.push(i); } };
    const gate = (j, from) => { // sluice j opened from tile `from` (or from sea)
      if (!reach[j] && s.h[j] < loc(j)) { reach[j] = 1; const [x, y] = xy(j), d = s.dir[j], a = x + DX[d], b = y + DY[d]; if (inb(a, b) && passable(b * W + a)) enq(b * W + a); } };
    for (let i = 0; i < N; i++) {
      const [x, y] = xy(i); let border = false;
      for (let d = 0; d < 4; d++) if (seaSide(s, x, y, d)) border = true;
      if (!border) continue;
      if (s.part[i] === "sluice") { const d = s.dir[i], bd = (d + 2) & 3; if (seaSide(s, x, y, bd)) gate(i); }
      else if (passable(i)) enq(i);
    }
    while (q.length) {
      const i = q.pop(), [x, y] = xy(i);
      for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d]; if (!inb(a, b)) continue; const j = b * W + a;
        if (s.part[j] === "sluice") { if (s.dir[j] === d) gate(j, i); } else if (passable(j)) enq(j); }
    }
    if (L > PEAK + EPS) for (const i of passed) { s.part[i] = null; s.brine[i] = 0; s.breaches++; ev.push({ type: "breach", i }); }
    return reach;
  }

  function updateWater(s, dt, ev) {
    const L = s.level, drop = dropMap(s), reach = flood(s, L, drop, ev), R = s.rules;
    s.reach = reach;
    for (let i = 0; i < N; i++) if (reach[i]) s.water[i] = L - drop[i];
    // trapped pools
    const pool = i => !reach[i] && s.part[i] !== "wall" && s.water[i] > s.h[i] + EPS, seen = new Array(N).fill(0);
    for (let i = 0; i < N; i++) {
      if (!pool(i) || seen[i]) { if (!reach[i] && !pool(i)) s.water[i] = -1; continue; }
      const comp = [], q = [i]; seen[i] = 1; let surf = Infinity, rim = Infinity, pumps = 0, outlet = null;
      while (q.length) {
        const c = q.pop(); comp.push(c); surf = Math.min(surf, s.water[c]); const [x, y] = xy(c);
        if (s.part[c] === "pump" && s.pumpOn) pumps++;
        for (let d = 0; d < 4; d++) { const a = x + DX[d], b = y + DY[d];
          if (!inb(a, b)) { if (s.sea[d]) rim = Math.min(rim, L - drop[c]); continue; }
          const j = b * W + a; if (pool(j)) { if (!seen[j]) { seen[j] = 1; q.push(j); } continue; }
          if (s.part[j] === "sluice") {
            if (s.dir[j] === d) { const v1 = a + DX[d], v2 = b + DY[d]; let tgt = s.h[j];
              if (inb(v1, v2)) { const v = v2 * W + v1; if (reach[v]) tgt = Math.max(tgt, s.water[v]); } else if (s.sea[d]) tgt = Math.max(tgt, L);
              outlet = outlet === null ? tgt : Math.min(outlet, tgt); }
            continue;
          }
          rim = Math.min(rim, s.part[j] === "wall" ? s.h[j] + R.wallRise : reach[j] ? s.water[j] : s.h[j]);
        }
      }
      surf -= R.evap * dt + pumps * R.pumpDrain * dt;
      if (outlet !== null && surf > outlet) surf = Math.max(outlet, surf - R.sluiceDrain * dt);
      surf = Math.min(surf, rim);
      for (const c of comp) s.water[c] = surf > s.h[c] + EPS ? surf : -1;
    }
    for (let i = 0; i < N; i++) if (!reach[i] && !(s.water[i] > s.h[i] + EPS)) s.water[i] = -1;
  }

  // ---- one simulation step (<= DT) and the public step
  function sub(s, dt, ev) {
    s.t += dt; const R = s.rules; s.level = levelAt(s, s.t);
    let gain = 0, npump = 0;
    for (let i = 0; i < N; i++) if (s.part[i] === "pump") npump++;
    s.pumpOn = false;
    if (npump) { const cost = npump * R.pumpUp * dt; if (s.mode === "sandbox" || s.salt >= cost) { s.pumpOn = true; if (s.mode !== "sandbox") s.salt -= cost; } else s.salt = 0; }
    updateWater(s, dt, ev);
    for (let i = 0; i < N; i++) {
      const p = s.part[i];
      if (p === "hut" && isWet(s, i)) { s.part[i] = null; s.lost++; ev.push({ type: "hutlost", i }); }
      else if (p === "pan") {
        const wet = isWet(s, i), cap = R.brineCap;
        if (wet) {
          if (s.acc[i] > 0.3) { ev.push({ type: "crystal", i, amount: s.acc[i] }); } s.acc[i] = 0;
          s.brine[i] = Math.min(cap, s.brine[i] + (s.reach[i] ? R.soak : R.poolSoak) * dt);
        } else if (s.brine[i] > 0) {
          const q = Math.min(s.brine[i], R.cr * dt), amt = q * R.yield * (1 + R.hutB * Math.min(3, hutsAround(s, i))) / (1 + CROWD * crowd(s, i));
          s.brine[i] -= q; s.acc[i] += amt; gain += amt;
          if (s.brine[i] <= 1e-9) { s.brine[i] = 0; ev.push({ type: "crystal", i, amount: s.acc[i] }); s.acc[i] = 0; }
        }
      } else if (p === "mill") {
        const d = depthOf(s, i), amt = R.mill * Math.abs(d - s.prevD[i]); gain += amt; s.prevD[i] = d; if (amt > 0) s.acc[i] += amt;
        if (s.acc[i] > 3) { ev.push({ type: "mill", i, amount: s.acc[i] }); s.acc[i] = 0; }
      }
    }
    if (s.mode === "sandbox") gain = 0;
    s.salt += gain; s.totalSalt += gain;
    if (s.mode === "run") {
      s.bpFrac += gain / START.saltPerBp; while (s.bpFrac >= 1) { s.bpFrac -= 1; if (s.bp < R.bpCap) s.bp++; }
      if (s.t >= s.levyAt - EPS) {
        const due = levyAmount(s);
        if (s.salt + EPS >= due) {
          s.salt = Math.max(0, s.salt - due); s.score++; s.levyIdx++; s.levyAt += LEVY_PERIOD;
          s.offers = offerCharters(s.seed, s.levyIdx, s.charters); s.phase = s.offers.length ? "charter" : "play"; ev.push({ type: "levy", amount: due, score: s.score });
        } else { s.phase = "over"; ev.push({ type: "over", due, score: s.score }); }
      }
    }
  }
  function step(s, dt) {
    const ev = []; if (s.phase !== "play") return ev; let rem = dt;
    while (rem > 1e-9 && s.phase === "play") { const d = Math.min(DT, rem); sub(s, d, ev); rem -= d; }
    return ev;
  }
  function choose(s, id) {
    if (s.phase !== "charter" || !s.offers.includes(id)) return false;
    s.charters.push(id); s.rules = rulesFor(s.charters); const c = CH_BY_ID[id]; if (c.now) c.now(s);
    s.offers = []; s.phase = "play"; return true;
  }
  function cycleOf(s) { return Math.floor(s.t / PERIOD); }
  // Shortcut for tests/bots: set the tile height or a sluice/part layout from ASCII is done in test.js directly on state.

  const api = { W, H, N, DX, DY, PERIOD, MID, AMP, PEAK, DT, LEVY_PERIOD, LEVY_CYCLES, PARTS, COST, START, LEVY, BASE_RULES, CHARTERS, CH_BY_ID,
    rngOf, hash, xy, genIsland, surgeOf, tideLevel, levelAt, surgeIn, forceSurge, nextPeak, crowd, forecast, rulesFor, offerCharters, levyAmount, newState, place, remove, rotate, step, choose,
    updateWater, depthOf, isWet, hutsAround, cycleOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Tide = api;
})(typeof window !== "undefined" ? window : globalThis);
