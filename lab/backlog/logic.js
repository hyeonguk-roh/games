// Backlog: pure deterministic rules. Browser global `Backlog`, node module.exports.
(function (root) {
  "use strict";
  const COLS = 8, ROWS = 6, N = COLS * ROWS;
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0 up, 1 right, 2 down, 3 left
  const TICK_MS = 200;            // ~5 ticks/s
  const SHIFT_TICKS = 750;        // 150 s of sim time
  const MAX_SHIFTS = 8, MAX_FAILS = 2;
  const H = 1000;                 // heat is stored in thousandths so the sim is exact integer maths
  const TOOLS = ["belt", "srcR", "srcY", "srcB", "mixer", "heater", "cooler", "sink", "bin"];
  const PRIMARY = "RYB";
  const MIXES = { RY: "O", BY: "G", BR: "P" };
  const COLORS = { R: "#e8505b", Y: "#f5c542", B: "#4d8cf5", G: "#3fb27f", O: "#f08a35", P: "#9b6bd6", X: "#7a5c45" };
  const NAMES = { R: "Red", Y: "Yellow", B: "Blue", G: "Green", O: "Orange", P: "Purple", X: "Junk" };

  const BASE_RULES = {
    parts: 24, ticks: SHIFT_TICKS, srcEvery: 4, srcJunkOneIn: 0, mixTime: 3,
    jamAt: 10 * H, resumeAt: 3 * H, heatPerHeater: 1 * H, ambient: 200, cool: 500, leakDiv: 20,
    hotBelt: 0, coldMix: 0, binEvery: 3, junkPenalty: 1, bonusPts: 0, qtyMul: 1,
  };
  const MODS = [
    { id: "parts", name: "Bigger Stockroom", text: "+4 parts every shift.", apply: r => { r.parts += 4; } },
    { id: "hotbelts", name: "Hot Belts", text: "A belt beside a heater adds 0.5 heat per tick to the machine it feeds.", apply: r => { r.hotBelt = 500; } },
    { id: "overclock", name: "Overclock", text: "Sources emit every 3 ticks, but 1 item in 6 is junk.", apply: r => { r.srcEvery = 3; r.srcJunkOneIn = 6; } },
    { id: "coldchain", name: "Cold Chain", text: "Coolers pull twice the heat, but a mixer beside a cooler needs 2 extra ticks.", apply: r => { r.cool *= 2; r.coldMix = 2; } },
    { id: "incinerator", name: "Incinerator", text: "Bins eat every tick, and junk in the market is free.", apply: r => { r.binEvery = 1; r.junkPenalty = 0; } },
    { id: "loose", name: "Loose Tolerances", text: "Machines jam at 13 heat and recover at 5.", apply: r => { r.jamAt = 13 * H; r.resumeAt = 5 * H; } },
    { id: "long", name: "Long Shift", text: "+30 s on every shift clock.", apply: r => { r.ticks += 150; } },
    { id: "rush", name: "Rush Contract", text: "Every order asks for 20% more, but each shift pays +2 points.", apply: r => { r.qtyMul *= 1.2; r.bonusPts += 2; } },
  ];
  const MOD_BY_ID = {}; MODS.forEach(m => MOD_BY_ID[m.id] = m);

  function rngOf(seed) { // same generator as K.rng
    seed |= 0;
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function rulesFor(mods) { const r = Object.assign({}, BASE_RULES); (mods || []).forEach(id => MOD_BY_ID[id] && MOD_BY_ID[id].apply(r)); return r; }
  function mixOf(a, b) { if (a !== b && PRIMARY.includes(a) && PRIMARY.includes(b)) return MIXES[[a, b].sort().join("")]; return "X"; }

  const nb = (i, d) => { const x = i % COLS + DX[d], y = (i / COLS | 0) + DY[d]; return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : y * COLS + x; };
  const NBRS = []; for (let i = 0; i < N; i++) NBRS.push([0, 1, 2, 3].map(d => nb(i, d)).filter(j => j >= 0));
  const dirTo = (a, b) => { for (let d = 0; d < 4; d++) if (nb(a, d) === b) return d; return -1; };

  function mkCell(t, d, k) {
    const c = { t: t || null, d: d || 0, k: k || "", item: null, pf: -1, h: 0, jam: false, p: 0, inp: [], out: null, run: false, res: null, rr: 0, flash: 0 };
    return c;
  }
  const isMachine = c => c.t === "src" || c.t === "mixer";
  function toolSpec(tool) { return tool === "belt" ? ["belt"] : tool.startsWith("src") && tool.length === 4 ? ["src", tool[3]] : [tool]; }

  function newGrid() { const g = []; for (let i = 0; i < N; i++) g.push(mkCell()); return g; }
  function gridFromLayout(layout) { const g = newGrid(); (layout || []).forEach((l, i) => { if (l && l.t && i < N) g[i] = mkCell(l.t, l.d, l.k); }); return g; }
  function layoutOf(g) { return g.map(c => c.t ? { t: c.t, d: c.d, k: c.k } : null); }

  // ---- orders
  const QTY0 = 34, QTYG = 22;           // base order size and growth per shift
  const qtyFor = shift => QTY0 + QTYG * shift;
  const ticksFor = (rules, shift) => Math.max(400, rules.ticks - 40 * shift); // later shifts are shorter
  function genOrders(seed, shift, mods) {
    const r = rngOf((seed * 7919 + shift * 104729 + 17) | 0), rules = rulesFor(mods);
    const mixes = ["O", "G", "P"]; for (let i = 2; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [mixes[i], mixes[j]] = [mixes[j], mixes[i]]; }
    const count = shift < 1 ? 3 : (r() < 0.5 + shift * 0.1 ? 4 : 3);
    const out = [];
    for (let i = 0; i < count; i++) {
      const c = i < 3 ? mixes[i] : "RYB"[Math.floor(r() * 3)];
      const n = Math.round(qtyFor(shift) * (0.8 + 0.4 * r()) * (i < 3 ? 1 : 0.6) * rules.qtyMul);
      out.push({ c, n, have: 0 });
    }
    return out;
  }

  // ---- shift state
  function newShift(o) {
    o = o || {};
    const mods = o.mods || [], rules = rulesFor(mods), sandbox = !!o.sandbox;
    if (sandbox) { rules.parts = Infinity; } else rules.ticks = ticksFor(rules, o.shift | 0);
    const S = {
      sandbox, mods, rules, seed: o.seed | 0, shift: o.shift | 0,
      grid: o.layout ? gridFromLayout(o.layout) : newGrid(),
      tick: 0, orders: sandbox ? [] : genOrders(o.seed | 0, o.shift | 0, mods),
      rng: rngOf(((o.seed | 0) * 31 + (o.shift | 0) * 977 + 5) | 0),
      junk: 0, wasted: 0, delivered: 0, tally: { R: 0, Y: 0, B: 0, G: 0, O: 0, P: 0, X: 0 },
      done: false, result: null, binTick: 0,
    };
    return S;
  }
  const used = S => { let n = 0; for (const c of S.grid) if (c.t) n++; return n; };
  const partsLeft = S => S.rules.parts - used(S);
  const ordersDone = S => S.orders.filter(o => o.have >= o.n).length;

  // ---- editing (live)
  function place(S, i, tool, d) {
    if (i < 0 || i >= N) return { ok: false, reason: "off" };
    if (tool === "erase") return remove(S, i);
    const sp = toolSpec(tool); if (!TOOLS.includes(tool)) return { ok: false, reason: "tool" };
    const c = S.grid[i];
    if (c.t === sp[0] && (c.t !== "src" || c.k === sp[1])) {
      if (c.t === "belt" || c.t === "mixer") { c.d = d === undefined ? (c.d + 1) % 4 : d & 3; return { ok: true, rotated: true }; }
      return { ok: false, reason: "same" };
    }
    if (c.t) { if (partsLeft(S) < 0) return { ok: false, reason: "parts" }; } else if (partsLeft(S) < 1) return { ok: false, reason: "parts" };
    S.grid[i] = mkCell(sp[0], d === undefined ? 1 : d & 3, sp[1]);
    return { ok: true, replaced: !!c.t };
  }
  function remove(S, i) { const c = S.grid[i]; if (!c || !c.t) return { ok: false, reason: "empty" }; S.grid[i] = mkCell(); return { ok: true, removed: true }; }
  function rotate(S, i) { const c = S.grid[i]; if (!c || (c.t !== "belt" && c.t !== "mixer")) return false; c.d = (c.d + 1) % 4; return true; }
  function setDir(S, i, d) { const c = S.grid[i]; if (!c || (c.t !== "belt" && c.t !== "mixer")) return false; c.d = d & 3; return true; }

  const speedOf = (g, i) => { let s = 1; for (const j of NBRS[i]) if (g[j].t === "heater") s++; return s; };
  const countAdj = (g, i, t) => { let n = 0; for (const j of NBRS[i]) if (g[j].t === t) n++; return n; };

  function deliver(S, item, ev, at) {
    S.delivered++; S.tally[item]++;
    if (item === "X") { S.junk++; ev.push({ t: "junk", i: at }); return; }
    if (!S.sandbox) {
      const o = S.orders.find(o => o.c === item && o.have < o.n);
      if (o) { o.have++; ev.push({ t: "fill", i: at, item, order: S.orders.indexOf(o), done: o.have >= o.n, n: o.n }); return; }
      S.wasted++; ev.push({ t: "waste", i: at, item }); return;
    }
    ev.push({ t: "fill", i: at, item, order: -1, done: false, n: 0 });
  }

  function mixerOut(S, i, ev) { // try to push a finished item out of the mixer
    const g = S.grid, m = g[i], t = nb(i, m.d); if (t < 0) return;
    const tc = g[t];
    if (tc.t === "belt" && tc.item === null && nb(t, tc.d) !== i) { tc.item = m.out; tc.pf = i; m.out = null; }
    else if (tc.t === "sink") { deliver(S, m.out, ev, t); m.out = null; }
    else if (tc.t === "bin" && tc.item === null) { tc.item = m.out; tc.p = 0; m.out = null; }
  }

  function tick(S) {
    const ev = [], g = S.grid, R = S.rules;
    if (S.done) return ev;
    for (const c of g) { c.pf = -1; if (c.flash > 0) c.flash--; }

    // 0. bins eat (before belts move, so a bin frees up the tick its item is eaten)
    for (let i = 0; i < N; i++) { const b = g[i]; if (b.t === "bin" && b.item !== null && ++b.p >= R.binEvery) { ev.push({ t: "bin", i, item: b.item }); b.item = null; b.p = 0; } }
    // hot belts: belts carrying an item next to a heater feed extra heat to the machine they point at
    const hot = new Int32Array(N);
    if (R.hotBelt) for (let i = 0; i < N; i++) { const b = g[i]; if (b.t === "belt" && b.item !== null && countAdj(g, i, "heater")) { const t = nb(i, b.d); if (t >= 0 && isMachine(g[t])) hot[t] += R.hotBelt; } }
    // 1. belts move (chains flow together; a full ring with no gap stays put)
    const state = new Int8Array(N), moved = new Uint8Array(N), claimed = new Uint8Array(N), pend = new Uint8Array(N), plan = [];
    const resolve = i => {
      if (state[i] === 2) return moved[i] === 1;
      if (state[i] === 1) return false;
      state[i] = 1; const c = g[i]; let ok = false;
      if (c.item !== null) {
        const t = nb(i, c.d);
        if (t >= 0) {
          const tc = g[t];
          if (tc.t === "belt") ok = !claimed[t] && (tc.item === null || resolve(t));
          else if (tc.t === "mixer") ok = !tc.jam && !tc.run && tc.out === null && tc.inp.length + pend[t] < 2;
          else if (tc.t === "sink") ok = true;
          else if (tc.t === "bin") ok = !claimed[t] && tc.item === null;
          if (ok) { if (tc.t === "mixer") pend[t]++; else if (tc.t !== "sink") claimed[t] = 1; plan.push([i, t]); }
        }
      }
      state[i] = 2; moved[i] = ok ? 1 : 0; return ok;
    };
    for (let i = 0; i < N; i++) if (g[i].t === "belt") resolve(i);
    const items = plan.map(p => g[p[0]].item);
    for (const p of plan) g[p[0]].item = null;
    plan.forEach((p, k) => {
      const tc = g[p[1]], it = items[k];
      if (tc.t === "belt") { tc.item = it; tc.pf = p[0]; }
      else if (tc.t === "mixer") { tc.inp.push(it); }
      else if (tc.t === "sink") deliver(S, it, ev, p[1]);
      else if (tc.t === "bin") { tc.item = it; tc.p = 0; }
    });

    // 2. mixers
    const active = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const m = g[i]; if (m.t !== "mixer") continue;
      if (m.jam) continue;
      if (m.out !== null) { mixerOut(S, i, ev); continue; }
      if (!m.run && m.inp.length === 2) { m.run = true; m.p = 0; m.res = mixOf(m.inp[0], m.inp[1]); }
      if (m.run) {
        active[i] = 1; m.p += speedOf(g, i);
        const dur = R.mixTime + (R.coldMix && countAdj(g, i, "cooler") ? R.coldMix : 0);
        if (m.p >= dur) { m.run = false; m.out = m.res; m.inp = []; m.flash = 3; ev.push({ t: "mix", i, item: m.out }); mixerOut(S, i, ev); }
      }
    }
    // 3. sources
    for (let i = 0; i < N; i++) {
      const s = g[i]; if (s.t !== "src" || s.jam) continue;
      if (s.p < R.srcEvery) { active[i] = 1; s.p += speedOf(g, i); }
      if (s.p >= R.srcEvery) {
        const adj = NBRS[i]; let done = false;
        for (let k = 0; k < adj.length && !done; k++) {
          const j = adj[(s.rr + k) % adj.length], bc = g[j];
          if (bc.t === "belt" && bc.item === null && nb(j, bc.d) !== i) {
            const junk = R.srcJunkOneIn && S.rng() < 1 / R.srcJunkOneIn;
            bc.item = junk ? "X" : s.k; bc.pf = i; s.p -= R.srcEvery; s.rr = (s.rr + k + 1) % adj.length; s.flash = 2; done = true;
            ev.push({ t: "emit", i, to: j, item: bc.item });
          }
        }
        if (!done) s.p = R.srcEvery;
      }
    }
    // 5. heat
    const hs = g.map(c => c.h), add = new Int32Array(N);
    for (let i = 0; i < N; i++) {
      const c = g[i]; if (!isMachine(c)) continue;
      let d = 0;
      if (active[i]) d += countAdj(g, i, "heater") * R.heatPerHeater;
      d -= countAdj(g, i, "cooler") * R.cool + R.ambient;
      for (const j of NBRS[i]) {
        if (isMachine(g[j])) d += Math.trunc((hs[j] - hs[i]) / R.leakDiv);
      }
      add[i] = d + hot[i];
    }
    for (let i = 0; i < N; i++) {
      const c = g[i]; if (!isMachine(c)) continue;
      c.h = Math.max(0, c.h + add[i]);
      if (!c.jam && c.h >= R.jamAt) { c.jam = true; ev.push({ t: "jam", i }); }
      else if (c.jam && c.h <= R.resumeAt) { c.jam = false; ev.push({ t: "unjam", i }); }
    }

    S.tick++;
    if (!S.sandbox) {
      const all = S.orders.every(o => o.have >= o.n);
      if (all || S.tick >= R.ticks) finishShift(S, all);
    }
    return ev;
  }

  function finishShift(S, won) {
    S.done = true;
    const left = Math.max(0, S.rules.ticks - S.tick), filled = ordersDone(S);
    const speed = won ? Math.floor(left / 100) : 0;
    const pts = Math.max(0, filled + speed + (won ? S.rules.bonusPts : 0) - S.junk * S.rules.junkPenalty);
    S.result = { won, filled, speed, junk: S.junk, bonus: won ? S.rules.bonusPts : 0, points: pts, ticksLeft: left, total: S.orders.length };
  }

  // ---- run (a campaign of shifts)
  function newRun(seed) { return { seed: seed | 0, shift: 0, fails: 0, score: 0, mods: [], layout: null, over: false, won: false, history: [] }; }
  function startShift(run) { return newShift({ seed: run.seed, shift: run.shift, mods: run.mods, layout: run.layout }); }
  function endShift(run, S) {
    if (!S.result) finishShift(S, false);
    const r = S.result;
    run.layout = layoutOf(S.grid); run.score += r.points; run.history.push(r);
    if (!r.won) run.fails++;
    run.shift++;
    if (run.fails >= MAX_FAILS) { run.over = true; run.won = false; }
    else if (run.shift >= MAX_SHIFTS) { run.over = true; run.won = true; }
    return run;
  }
  function offerMods(run) {
    const pool = MODS.filter(m => !run.mods.includes(m.id)).map(m => m.id), r = rngOf((run.seed * 131 + run.shift * 7 + 3) | 0);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool.slice(0, 3);
  }
  function takeMod(run, id) { if (MOD_BY_ID[id] && !run.mods.includes(id)) run.mods.push(id); return run; }

  const api = { COLS, ROWS, N, DX, DY, TICK_MS, SHIFT_TICKS, MAX_SHIFTS, MAX_FAILS, H, TOOLS, COLORS, NAMES, MODS, MOD_BY_ID, BASE_RULES,
    rngOf, rulesFor, mixOf, nb, dirTo, NBRS, newGrid, mkCell, layoutOf, gridFromLayout, genOrders, newShift, used, partsLeft, ordersDone,
    place, remove, rotate, setDir, tick, speedOf, newRun, startShift, endShift, offerMods, takeMod, finishShift };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Backlog = api;
})(typeof window !== "undefined" ? window : globalThis);
