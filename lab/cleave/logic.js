// Cleave rules: pure, no DOM. Browser global `Cleave`, or require() in node.
// A living block of ice on a grid. Chips add stress (more along the grain) and cracks form and run along the
// grain; cut-off pieces fall and shatter (landing adds stress); exposed ice melts into water; water flows and
// pools; a cold snap freezes water (healing over-cuts), and water freezing in a narrow slit wedges the ice apart.
(function (root) {
  "use strict";
  const N = 48, TICK = 1 / 30;
  const EMPTY = 0, ICE = 1, WATER = 2;
  const T = {                       // tuning numbers
    CHIP_MS: 40,                    // min ms between chips (25/s max, taps and holds alike)
    HEAT_MS: 60,                    // min ms between heat pulses
    STRESS_CRACK: 1,                // stress at which ice cracks
    CHIP_BASE: 0.06, CHIP_PER_CELL: 0.02, GRAIN_GAIN: 1.6, SPREAD: 5.5,
    STRESS_HALF: 0.42,              // stress decay per second (fraction)
    MELT_P: 0.0006,                 // per exposed ice cell per tick
    COLD_MELT: 0.12,                // melt multiplier while cold
    COLD_DUR: 6,                    // seconds a cold snap lasts
    COLD_MAX: 3, COLD_START: 2, COLD_REGEN: 15, // charges, seconds per charge
    FREEZE_P: 0.4,                  // per water cell touching ice per tick while cold
    WEDGE: 0.6,                     // stress added to each wall of a freezing slit cell
    IMPACT: 0.05,                   // shard landing stress scale
    CRACK_LEN: 5, CRACK_MAX: 14,
    SIDE_P: 0.75                    // water sideways probability per tick
  };
  const BLOCK = { x0: 6, x1: 41, y0: 5, y1: 40, rad: 4 };

  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  function inRound(x, y, x0, y0, x1, y1, r) { // cell centre inside rounded rect (inclusive cells)
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
    return (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r + 0.5;
  }
  function components(mask) { // 4-connected components of cells where mask[i]==1; returns array of index lists
    const seen = new Uint8Array(N * N), out = [];
    for (let s = 0; s < N * N; s++) {
      if (!mask[s] || seen[s]) continue;
      const comp = [], st = [s]; seen[s] = 1;
      while (st.length) {
        const i = st.pop(); comp.push(i);
        const x = i % N, y = (i / N) | 0;
        if (x > 0 && mask[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; st.push(i - 1); }
        if (x < N - 1 && mask[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; st.push(i + 1); }
        if (y > 0 && mask[i - N] && !seen[i - N]) { seen[i - N] = 1; st.push(i - N); }
        if (y < N - 1 && mask[i + N] && !seen[i + N]) { seen[i + N] = 1; st.push(i + N); }
      }
      out.push(comp);
    }
    return out;
  }
  function blockMask() {
    const m = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inRound(x, y, BLOCK.x0, BLOCK.y0, BLOCK.x1, BLOCK.y1, BLOCK.rad)) m[y * N + x] = 1;
    return m;
  }
  // Target silhouette: a connected union of rounded rects and circles that fits inside the block.
  function genTarget(seed) {
    const r = rng(hashStr("target" + seed)), bm = blockMask(), total = bm.reduce((a, b) => a + b, 0);
    for (let tries = 0; tries < 80; tries++) {
      const shapes = [], k = 2 + Math.floor(r() * 3), m = new Uint8Array(N * N);
      for (let s = 0; s < k; s++) {
        const circle = r() < 0.4;
        let cx = 24 + (r() - 0.5) * 14, cy = 22 + (r() - 0.5) * 14;
        if (s > 0) { const p = shapes[Math.floor(r() * shapes.length)]; cx = p.cx + (r() - 0.5) * 16; cy = p.cy + (r() - 0.5) * 16; }
        shapes.push(circle ? { circle, cx, cy, r: 5 + r() * 5 } : { circle, cx, cy, w: 5 + r() * 8, h: 5 + r() * 8, rad: 1 + r() * 3 });
      }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        if (!bm[y * N + x] || x < BLOCK.x0 + 2 || x > BLOCK.x1 - 2 || y < BLOCK.y0 + 2 || y > BLOCK.y1 - 2) continue;
        for (const s of shapes) {
          if (s.circle ? (x - s.cx) * (x - s.cx) + (y - s.cy) * (y - s.cy) <= s.r * s.r
                       : inRound(x, y, s.cx - s.w, s.cy - s.h, s.cx + s.w, s.cy + s.h, s.rad)) { m[y * N + x] = 1; break; }
        }
      }
      const cnt = m.reduce((a, b) => a + b, 0), comps = components(m);
      if (comps.length === 1 && cnt > total * 0.28 && cnt < total * 0.6) return m;
    }
    // fallback: a plain rounded square
    const m = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inRound(x, y, 12, 12, 34, 34, 5)) m[y * N + x] = 1;
    return m;
  }

  function create(seed, opts) {
    opts = opts || {};
    const r = rng(hashStr("grain" + seed)), base = r() * Math.PI, p1 = r() * 6.28, p2 = r() * 6.28, p3 = r() * 6.28;
    const gx = new Float32Array(N * N), gy = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = base + 0.5 * Math.sin(x * 0.13 + p1) + 0.5 * Math.cos(y * 0.11 + p2) + 0.3 * Math.sin((x + y) * 0.07 + p3);
      gx[y * N + x] = Math.cos(a); gy[y * N + x] = Math.sin(a);
    }
    const s = new Uint8Array(N * N); s.set(blockMask());
    return {
      N, seed: String(seed), s, st: new Float32Array(N * N), cr: new Uint8Array(N * N), fz: new Uint8Array(N * N), mv: new Uint32Array(N * N),
      gx, gy, target: opts.free ? null : genTarget(seed), free: !!opts.free,
      rnd: rng(hashStr("sim" + seed)), tick: 0, acc: 0, time: 0,
      lastChip: -1e9, lastHeat: -1e9, charge: T.COLD_START, coldT: 0,
      shards: [], events: [], dirty: true, stressDirty: false,
      stats: { chips: 0, cracks: 0, shards: 0, wedges: 0, drained: 0, melted: 0, frozen: 0 }
    };
  }

  const emit = (S, e) => { if (S.events.length < 200) S.events.push(e); };

  // ---- chisel
  function chip(S, x, y, r, now) {
    if (now - S.lastChip < T.CHIP_MS) return null;
    S.lastChip = now;
    r = r || 1; x = Math.round(x); y = Math.round(y);
    const removed = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + (r > 1 ? 0.5 : 0)) continue;
      const px = x + dx, py = y + dy;
      if (!inGrid(px, py) || py >= N - 1) continue;
      const i = py * N + px;
      if (S.s[i] === ICE) { S.s[i] = EMPTY; S.fz[i] = 0; S.st[i] = 0; removed.push(i); }
    }
    const n = removed.length;
    if (!n) return { n: 0, x, y };
    S.stats.chips++;
    const amt = T.CHIP_BASE + T.CHIP_PER_CELL * n, R = T.SPREAD + (r > 1 ? 1 : 0);
    for (let py = Math.max(0, y - 7); py <= Math.min(N - 1, y + 7); py++) for (let px = Math.max(0, x - 7); px <= Math.min(N - 1, x + 7); px++) {
      const i = py * N + px; if (S.s[i] !== ICE) continue;
      const dx = px - x, dy = py - y, d = Math.sqrt(dx * dx + dy * dy); if (d >= R) continue;
      const al = d > 0 ? Math.abs((dx * S.gx[i] + dy * S.gy[i]) / d) : 0.5;
      S.st[i] += amt * (1 - d / R) * (1 + T.GRAIN_GAIN * al * al);
    }
    S.dirty = true; S.stressDirty = true;
    emit(S, { t: "chip", x, y, n, r });
    fracture(S); settle(S);
    return { n, x, y };
  }
  // ---- heat touch
  function heat(S, x, y, now) {
    if (now - S.lastHeat < T.HEAT_MS) return null;
    S.lastHeat = now; x = Math.round(x); y = Math.round(y);
    const c = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const px = x + dx, py = y + dy; if (!inGrid(px, py) || py >= N - 1) continue;
      const i = py * N + px; if (S.s[i] === ICE) c.push([dx * dx + dy * dy, i]);
    }
    c.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let n = 0;
    for (const [, i] of c) { if (n >= 2) break; S.s[i] = WATER; S.st[i] = 0; S.fz[i] = 0; n++; }
    for (let py = Math.max(0, y - 3); py <= Math.min(N - 1, y + 3); py++) for (let px = Math.max(0, x - 3); px <= Math.min(N - 1, x + 3); px++) S.st[py * N + px] *= 0.85; // warm ice relaxes
    if (n) { S.stats.melted += n; S.dirty = true; emit(S, { t: "heat", x, y, n }); settle(S); }
    return { n, x, y };
  }
  // ---- cold snap
  function cold(S) {
    if (S.charge < 1) return false;
    S.charge -= 1; S.coldT = T.COLD_DUR; emit(S, { t: "cold" }); return true;
  }

  // ---- fracture: ice over threshold cracks and the crack runs along the grain
  function fracture(S) {
    if (!S.stressDirty) return;
    S.stressDirty = false;
    const hot = [];
    for (let i = 0; i < N * N; i++) if (S.s[i] === ICE && S.st[i] >= T.STRESS_CRACK) hot.push(i);
    if (!hot.length) return;
    hot.sort((a, b) => S.st[b] - S.st[a] || a - b);
    for (const i0 of hot) {
      if (S.s[i0] !== ICE || S.st[i0] < T.STRESS_CRACK) continue;
      const over = S.st[i0] - T.STRESS_CRACK, L = Math.min(T.CRACK_MAX, T.CRACK_LEN + Math.floor(over * 14));
      const cells = [];
      const x0 = i0 % N, y0 = (i0 / N) | 0;
      for (const sgn of [1, -1]) {
        let px = x0 + 0.5, py = y0 + 0.5, ci = i0, len = sgn === 1 ? 0 : -1; // the nucleus counts once
        for (let step = 0; step < L; step++) {
          if (ci !== i0 || step === 0) {
            if (S.s[ci] === ICE) { S.s[ci] = EMPTY; S.cr[ci] = 1; S.st[ci] = 0; S.fz[ci] = 0; cells.push(ci); }
            else if (S.s[ci] === WATER) S.cr[ci] = 1;
            else if (step > 0) break;
          }
          const wob = (S.rnd() - 0.5) * 0.5;
          px += sgn * (S.gx[ci] - S.gy[ci] * wob) * 1.0; py += sgn * (S.gy[ci] + S.gx[ci] * wob) * 1.0;
          const nx = Math.floor(px), ny = Math.floor(py);
          if (!inGrid(nx, ny) || ny >= N - 1) break;
          const ni = ny * N + nx;
          if (ni === ci) continue;
          if (S.s[ni] === EMPTY) { S.cr[ni] = 1; break; }
          ci = ni; len++;
        }
      }
      for (const c of cells) { // relieve
        const cx = c % N, cy = (c / N) | 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inGrid(cx + dx, cy + dy)) S.st[(cy + dy) * N + cx + dx] *= 0.55;
      }
      if (cells.length) { S.stats.cracks++; emit(S, { t: "crack", x: x0, y: y0, n: cells.length, cells }); }
    }
    S.dirty = true;
  }

  // ---- settle: ice pieces cut off from the largest body fall as shards
  function settle(S) {
    if (!S.dirty) return 0;
    S.dirty = false;
    const comps = components(S.s.map(v => (v === ICE ? 1 : 0)));
    if (comps.length < 2) return 0;
    let mi = 0; for (let k = 1; k < comps.length; k++) if (comps[k].length > comps[mi].length) mi = k;
    let total = 0;
    comps.forEach((c, k) => {
      if (k === mi) return;
      const cells = c.map(i => [i % N, (i / N) | 0]);
      for (const i of c) { S.s[i] = EMPTY; S.st[i] = 0; S.fz[i] = 0; }
      S.shards.push({ cells, oy: 0, v: 0, acc: 0, n: c.length });
      total += c.length; S.stats.shards++;
    });
    emit(S, { t: "split", n: total });
    return total;
  }

  function stepShards(S) {
    for (let k = S.shards.length - 1; k >= 0; k--) {
      const sh = S.shards[k];
      sh.v = Math.min(3, sh.v + 0.28); sh.acc += sh.v;
      let landed = false;
      while (sh.acc >= 1 && !landed) {
        let blocked = false, onIce = [];
        for (const [x, y] of sh.cells) {
          const ny = y + sh.oy + 1;
          if (ny >= N - 1) { blocked = true; continue; }
          if (S.s[ny * N + x] === ICE) { blocked = true; onIce.push([x, ny]); }
        }
        if (blocked) { landed = true; land(S, sh, onIce); break; }
        sh.oy++; sh.acc -= 1;
      }
      if (landed) S.shards.splice(k, 1);
    }
  }
  function land(S, sh, contacts) {
    const amt = T.IMPACT * Math.pow(Math.min(sh.n, 30), 0.8);
    for (const [cx, cy] of contacts) {
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const px = cx + dx, py = cy + dy; if (!inGrid(px, py)) continue;
        const i = py * N + px; if (S.s[i] !== ICE) continue;
        const d = Math.sqrt(dx * dx + dy * dy); if (d >= 4) continue;
        S.st[i] += (amt / Math.max(1, contacts.length * 0.35)) * (1 - d / 4);
      }
    }
    if (contacts.length) S.stressDirty = true;
    const mx = sh.cells.reduce((a, c) => a + c[0], 0) / sh.n, my = sh.cells.reduce((a, c) => a + c[1], 0) / sh.n + sh.oy;
    emit(S, { t: "land", x: mx, y: my, n: sh.n, onIce: contacts.length > 0, cells: sh.cells.map(c => [c[0], c[1] + sh.oy]) });
  }

  // ---- water
  function flow(S) {
    const s = S.s, cr = S.cr, mv = S.mv, tk = S.tick + 1, rnd = S.rnd, L2R = (S.tick & 1) === 0;
    for (let y = N - 2; y >= 0; y--) {
      for (let k = 0; k < N; k++) {
        const x = L2R ? k : N - 1 - k, i = y * N + x;
        if (s[i] !== WATER || mv[i] === tk) continue;
        const b = i + N;
        if (s[b] === EMPTY) { s[b] = WATER; s[i] = EMPTY; mv[b] = tk; continue; }
        const dirs = rnd() < 0.5 ? [-1, 1] : [1, -1];
        let moved = false;
        for (const d of dirs) {
          const nx = x + d; if (nx < 0 || nx >= N) continue;
          const t = b + d;
          if (s[t] !== EMPTY) continue;
          const side = i + d, sideIce = s[side] === ICE, belowIce = s[b] === ICE;
          if (sideIce && belowIce && !cr[t] && !cr[i]) continue;
          s[t] = WATER; s[i] = EMPTY; mv[t] = tk; moved = true; break;
        }
        if (moved) continue;
        if (rnd() < T.SIDE_P) for (const d of dirs) {
          const nx = x + d; if (nx < 0 || nx >= N) continue;
          const t = i + d; if (s[t] !== EMPTY) continue;
          s[t] = WATER; s[i] = EMPTY; mv[t] = tk; break;
        }
      }
    }
    for (let x = 0; x < N; x++) { const i = (N - 1) * N + x; if (s[i] === WATER) { s[i] = EMPTY; S.stats.drained++; } } // floor drain
  }

  function melt(S) {
    const s = S.s, p = T.MELT_P * (S.coldT > 0 ? T.COLD_MELT : 1);
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (s[i] !== ICE) continue;
      const exp = (x === 0 || s[i - 1] === EMPTY) + (x === N - 1 || s[i + 1] === EMPTY) + (y === 0 || s[i - N] === EMPTY) + (s[i + N] === EMPTY);
      if (exp && S.rnd() < p * exp) { s[i] = WATER; S.st[i] = 0; S.fz[i] = 0; S.stats.melted++; S.dirty = true; }
    }
  }

  function freeze(S) {
    const s = S.s, fz = S.fz, list = [];
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (s[i] !== WATER) continue;
      if ((x > 0 && s[i - 1] === ICE) || (x < N - 1 && s[i + 1] === ICE) || (y > 0 && s[i - N] === ICE) || s[i + N] === ICE) if (S.rnd() < T.FREEZE_P) list.push(i);
    }
    let wedge = 0, wx = 0, wy = 0;
    for (const i of list) {
      const x = i % N, y = (i / N) | 0;
      s[i] = ICE; S.cr[i] = 0; fz[i] = 1; S.stats.frozen++;
      const wall = j => s[j] === ICE && !fz[j];
      const add = (a, b) => { // both sides are original ice: the slit cell pushes them apart
        for (const j of [a, b]) {
          const jx = j % N, jy = (j / N) | 0;
          for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
            const px = jx + dx, py = jy + dy; if (!inGrid(px, py)) continue;
            const q = py * N + px; if (s[q] !== ICE) continue;
            const d = Math.abs(dx) + Math.abs(dy);
            const al = d ? Math.abs((dx * S.gx[q] + dy * S.gy[q]) / Math.sqrt(dx * dx + dy * dy)) : 1;
            S.st[q] += T.WEDGE * (d === 0 ? 1 : 0.35 * (1 + al) / d);
          }
        }
        wedge++; wx = x; wy = y;
      };
      if (x > 0 && x < N - 1 && wall(i - 1) && wall(i + 1)) add(i - 1, i + 1);
      if (y > 0 && y < N - 2 && wall(i - N) && wall(i + N)) add(i - N, i + N);
    }
    if (list.length) { S.dirty = true; if (wedge) { S.stats.wedges += wedge; S.stressDirty = true; emit(S, { t: "wedge", n: wedge, x: wx, y: wy }); } else emit(S, { t: "freeze", n: list.length }); }
  }

  function tick(S) {
    S.tick++; S.time += TICK;
    S.charge = Math.min(T.COLD_MAX, S.charge + TICK / T.COLD_REGEN);
    const k = Math.exp(-T.STRESS_HALF * TICK);
    for (let i = 0; i < N * N; i++) if (S.st[i] > 0.001) S.st[i] *= k; else S.st[i] = 0;
    stepShards(S);
    flow(S); melt(S);
    if (S.coldT > 0) { S.coldT -= TICK; freeze(S); if (S.coldT <= 0) { S.coldT = 0; S.fz.fill(0); } }
    fracture(S); settle(S);
    if (S.stressDirty) fracture(S);
  }
  function step(S, dt) { S.acc += Math.min(dt, 0.25); let n = 0; while (S.acc >= TICK && n < 8) { S.acc -= TICK; tick(S); n++; } return n; }

  // ---- scoring
  function counts(S) { let ice = 0, water = 0, crack = 0; for (let i = 0; i < N * N; i++) { if (S.s[i] === ICE) ice++; else if (S.s[i] === WATER) water++; if (S.cr[i]) crack++; } return { ice, water, crack }; }
  function score(S) { // IoU of ice vs target, 0..1; null in freeplay
    if (!S.target) return null;
    let inter = 0, uni = 0;
    for (let i = 0; i < N * N; i++) { const a = S.s[i] === ICE, b = S.target[i] === 1; if (a && b) inter++; if (a || b) uni++; }
    return uni ? inter / uni : 0;
  }
  function rating(sc) { return sc >= 0.95 ? "Flawless" : sc >= 0.88 ? "Sharp" : sc >= 0.75 ? "Clean" : sc >= 0.55 ? "Rough" : "Chunky"; }
  function hash(S) { let h = 2166136261; for (let i = 0; i < N * N; i++) { h ^= S.s[i] | (S.cr[i] << 3) | (Math.min(7, S.st[i] * 4 | 0) << 4); h = Math.imul(h, 16777619); } return h >>> 0; }
  function dailySeed(d) { return "daily-" + (d || new Date().toISOString().slice(0, 10)); }

  const C = { N, TICK, T, BLOCK, EMPTY, ICE, WATER, rng, hashStr, create, genTarget, blockMask, chip, heat, cold, step, tick, settle, fracture, counts, score, rating, hash, dailySeed, components, inGrid };
  if (typeof module !== "undefined" && module.exports) module.exports = C; else root.Cleave = C;
})(this);
