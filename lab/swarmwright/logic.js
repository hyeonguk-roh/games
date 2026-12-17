// Swarmwright: pure rules. Browser global `Swarm`, node module.exports. No DOM.
// A colony of self-replicating probes steered only by painted scent. Fixed 60 Hz steps.
(function (root) {
  const W = 160, H = 100, GW = 40, GH = 25, CELL = 4, DT = 1 / 60;
  const LMAX = 12, WMAX = 6;
  const P = {
    startProbes: 6, speed: 15, turn: 4.2, noise: 5, life: 90, lifeVar: 0.15,
    costBase: 6, costPer: 0.6, carry: 3, harvest: 0.5, crowdN: 5, crowdR: 7, reach: 4.2, sense: 20,
    nodeMax: 60, regen: 3, fallow: 10, nodes: 9,
    deposit: 3, evap: 0.05, evapLin: 0.004, diffuse: 0.5, wardEvap: 0.05, wardLin: 0.01,
    inkMax: 100, inkDrain: 22, wardDrain: 30, inkRefill: 20, inkDelay: 0.5, paintRate: 24, paintR: 7,
    blightStart: 20, blightRate0: 0.012, blightRateUp: 0.0003, spreadBase: 0.022, spreadLure: 0.6, dieBack: 0.05, dieBackBelow: 0.4,
    hubR: 6, hubDanger: 16,
  };
  const DISC = {
    highway:   {name: 'Highway',   text: 'A trail segment carried 15 loaded probes. The colony built a road.'},
    famine:    {name: 'Famine',    text: 'Three ore nodes are empty at once. Spread out or starve.'},
    overcrowd: {name: 'Overcrowd', text: 'Too many probes on one node. They are in each other\'s way.'},
    feast:     {name: 'Feast',     text: 'Blight spread along your lure trail. Your highway fed it.'},
    firebreak: {name: 'Firebreak', text: 'A ward stopped an advancing blight front.'},
    boom:      {name: 'Boom',      text: 'The population doubled in 20 seconds.'},
    mill:      {name: 'Mill',      text: 'Six probes circling a spot with no ore. A trail loop.'},
    phoenix:   {name: 'Phoenix',   text: 'Down to 3 probes and back to 15. The colony recovered.'},
  };
  const DISC_IDS = Object.keys(DISC);
  const cost = pop => P.costBase + P.costPer * pop;
  const ci = (x, y) => y * GW + x;
  const cellX = x => Math.max(0, Math.min(GW - 1, Math.floor(x / CELL)));
  const cellY = y => Math.max(0, Math.min(GH - 1, Math.floor(y / CELL)));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function mkrng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function create(seed) {
    const rnd = mkrng(seed);
    const hub = {x: W / 2, y: H / 2, bank: 0};
    const nodes = [];
    let guard = 0;
    while (nodes.length < P.nodes && guard++ < 2000) {
      const x = 10 + rnd() * (W - 20), y = 10 + rnd() * (H - 20);
      const dh = Math.hypot(x - hub.x, y - hub.y);
      if (dh < 16 || dh > 66) continue;
      if (nodes.some(n => Math.hypot(n.x - x, n.y - y) < 20)) continue;
      nodes.push({x, y, amt: 45 + rnd() * 15, last: -P.fallow, crowd: 0});
    }
    const s = {
      seed, rnd, t: 0, step: 0, hub, nodes, probes: [], nextId: 1,
      lure: new Float32Array(GW * GH), ward: new Float32Array(GW * GH), blight: new Float32Array(GW * GH),
      pass: new Float32Array(GW * GH), mill: new Float32Array(GW * GH),
      ink: P.inkMax, inkIdle: 0, cur: {x: hub.x, y: hub.y},
      score: 0, peak: 0, born: 0, died: 0, over: false, blightKills: 0,
      found: {}, newDisc: [], ev: [], popHist: [], blocked: 0, blockT: 0, lowSeen: false, hubThreatT: -9, feastN: 0, overT: -9,
      outbreaks: 0, lastSpawn: 0,
    };
    for (let i = 0; i < P.startProbes; i++) addProbe(s, rnd() * 30);
    s.peak = s.probes.length;
    return s;
  }

  function addProbe(s, age) {
    const r = s.rnd;
    const p = {id: s.nextId++, x: s.hub.x + (r() - .5) * 3, y: s.hub.y + (r() - .5) * 3, h: r() * Math.PI * 2, load: 0,
      age: age || 0, life: P.life * (1 - P.lifeVar + 2 * P.lifeVar * r()), hv: -1, cell: -1, tgt: -1};
    s.probes.push(p); s.born++;
    return p;
  }

  function emit(s, type, x, y, v) { if (s.ev.length < 200) s.ev.push({type, x, y, v}); }
  function discover(s, id, x, y) {
    if (s.found[id]) return;
    s.found[id] = s.t; s.newDisc.push(id); emit(s, 'disc', x == null ? W / 2 : x, y == null ? H / 2 : y, id);
  }

  function paintAt(s, mode, dt) {
    const cost_ = (mode === 2 ? P.wardDrain : P.inkDrain) * dt;
    if (s.ink <= 0) return false;
    const spend = Math.min(s.ink, cost_); s.ink -= spend;
    const k = spend / cost_;
    const arr = mode === 2 ? s.ward : s.lure, mx = mode === 2 ? WMAX : LMAX;
    const cx = s.cur.x, cy = s.cur.y, R = P.paintR;
    const x0 = cellX(cx - R), x1 = cellX(cx + R), y0 = cellY(cy - R), y1 = cellY(cy + R);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot((x + .5) * CELL - cx, (y + .5) * CELL - cy);
      if (d > R) continue;
      const f = 1 - d / (R + 1);
      arr[ci(x, y)] = Math.min(mx, arr[ci(x, y)] + P.paintRate * f * dt * k);
    }
    return true;
  }

  function grad(a, x, y) {
    const cx = cellX(x), cy = cellY(y);
    const l = a[ci(Math.max(0, cx - 1), cy)], r = a[ci(Math.min(GW - 1, cx + 1), cy)];
    const u = a[ci(cx, Math.max(0, cy - 1))], d = a[ci(cx, Math.min(GH - 1, cy + 1))];
    return [(r - l) / 2, (d - u) / 2];
  }
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

  function stepProbes(s, dt) {
    const r = s.rnd, hub = s.hub, t = s.t;
    for (const n of s.nodes) n.crowd = 0;
    for (const p of s.probes) for (const n of s.nodes) if (Math.hypot(p.x - n.x, p.y - n.y) < P.crowdR) n.crowd++;
    const dead = [];
    for (const p of s.probes) {
      p.age += dt;
      if (p.age >= p.life) { dead.push(p); emit(s, 'age', p.x, p.y); continue; }
      const c = ci(cellX(p.x), cellY(p.y));
      if (s.blight[c] > 0) { dead.push(p); s.blightKills++; emit(s, 'blightkill', p.x, p.y); continue; }
      // harvesting: stand still while working
      if (p.hv >= 0) {
        p.hv -= dt;
        if (p.hv <= 0) {
          const n = s.nodes[p.tgt];
          const take = Math.min(P.carry, Math.floor(n.amt));
          if (take > 0 && s.blight[ci(cellX(n.x), cellY(n.y))] <= 0) { n.amt -= take; p.load = take; n.last = t; }
          p.hv = -1; p.tgt = -1;
        }
        continue;
      }
      // steering
      let vx = Math.cos(p.h), vy = Math.sin(p.h);
      if (p.load > 0) {
        const dx = hub.x - p.x, dy = hub.y - p.y, d = Math.hypot(dx, dy) || 1;
        vx += 3 * dx / d; vy += 3 * dy / d;
      } else {
        const g = grad(s.lure, p.x, p.y), m = Math.hypot(g[0], g[1]);
        if (m > 0.02) { const k = Math.min(1, m / 1.2) * 2.6; vx += k * g[0] / m; vy += k * g[1] / m; }
        // sniff for ore
        let best = null, bd = P.sense;
        for (const n of s.nodes) {
          if (n.amt < 1 || s.blight[ci(cellX(n.x), cellY(n.y))] > 0) continue;
          const d = Math.hypot(n.x - p.x, n.y - p.y);
          if (d < bd) { bd = d; best = n; }
        }
        if (best) { vx += 0.9 * (best.x - p.x) / bd; vy += 0.9 * (best.y - p.y) / bd; }
      }
      const wg = grad(s.ward, p.x, p.y), wm = Math.hypot(wg[0], wg[1]);
      if (wm > 0.01) { const k = Math.min(1, wm / 0.8) * 4; vx -= k * wg[0] / wm; vy -= k * wg[1] / wm; }
      if (s.ward[c] > 0.3) { vx -= 0; }
      const want = Math.atan2(vy, vx);
      const dh = clamp(angDiff(p.h, want), -P.turn * dt, P.turn * dt);
      p.h += dh + (r() - .5) * P.noise * dt;
      p.x += Math.cos(p.h) * P.speed * dt; p.y += Math.sin(p.h) * P.speed * dt;
      if (p.x < 1) { p.x = 1; p.h = Math.PI - p.h; } else if (p.x > W - 1) { p.x = W - 1; p.h = Math.PI - p.h; }
      if (p.y < 1) { p.y = 1; p.h = -p.h; } else if (p.y > H - 1) { p.y = H - 1; p.h = -p.h; }
      const nc = ci(cellX(p.x), cellY(p.y));
      if (p.load > 0) {
        const d = Math.hypot(p.x - hub.x, p.y - hub.y);
        s.lure[nc] = Math.min(LMAX, s.lure[nc] + P.deposit * dt * (0.3 + d / 50));
        if (nc !== p.cell && d > 10) { s.pass[nc]++; if (s.pass[nc] >= 15) { discover(s, 'highway', p.x, p.y); } }
        if (d < P.hubR) {
          hub.bank += p.load; s.score += p.load; emit(s, 'deliver', p.x, p.y, p.load); p.load = 0;
          p.h += Math.PI * (0.5 + r() * 0.5) * (r() < .5 ? 1 : -1);
        }
      }
      p.cell = nc;
      // touch ore
      if (p.load === 0) {
        for (let i = 0; i < s.nodes.length; i++) {
          const n = s.nodes[i];
          if (Math.hypot(n.x - p.x, n.y - p.y) > P.reach) continue;
          if (s.blight[ci(cellX(n.x), cellY(n.y))] > 0) continue;
          n.last = t;
          if (n.amt < 1) continue;
          const over = n.crowd > P.crowdN;
          p.hv = P.harvest * (1 + (over ? 0.5 * (n.crowd - P.crowdN) : 0)); p.tgt = i;
          if (over) { discover(s, 'overcrowd', n.x, n.y); if (t - s.overT > 3) { s.overT = t; emit(s, 'crowd', n.x, n.y); } }
          break;
        }
      }
    }
    if (dead.length) {
      s.died += dead.length;
      const set = new Set(dead); s.probes = s.probes.filter(p => !set.has(p));
    }
  }

  function stepHub(s) {
    const hub = s.hub;
    if (s.probes.length > 0 && hub.bank >= cost(s.probes.length)) {
      hub.bank -= cost(s.probes.length);
      const p = addProbe(s, 0); emit(s, 'spawn', p.x, p.y);
      s.lastSpawn = s.t;
    }
  }

  function stepScent(s, dt) {
    const L = s.lure, Wd = s.ward, tmp = stepScent.tmp || (stepScent.tmp = new Float32Array(GW * GH));
    const ek = Math.exp(-P.evap * dt), wk = Math.exp(-P.wardEvap * dt), dk = Math.min(.2, P.diffuse * dt);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = ci(x, y);
      const a = L[ci(Math.max(0, x - 1), y)] + L[ci(Math.min(GW - 1, x + 1), y)] + L[ci(x, Math.max(0, y - 1))] + L[ci(x, Math.min(GH - 1, y + 1))];
      tmp[i] = Math.max(0, (L[i] + dk * (a / 4 - L[i])) * ek - P.evapLin * dt);
      Wd[i] = Math.max(0, Wd[i] * wk - P.wardLin * dt);
    }
    L.set(tmp);
  }

  function stepNodes(s, dt) {
    let empty = 0;
    for (const n of s.nodes) {
      const b = s.blight[ci(cellX(n.x), cellY(n.y))] > 0;
      if (!b && s.t - n.last >= P.fallow && n.amt < P.nodeMax) n.amt = Math.min(P.nodeMax, n.amt + P.regen * dt);
      if (n.amt < 1 || b) empty++;
    }
    s.empty = empty;
    if (empty >= 3 && s.t > 5) discover(s, 'famine');
  }

  function stepBlight(s, dt) {
    const B = s.blight, r = s.rnd, t = s.t;
    if (t < P.blightStart) return;
    // outbreaks from the board edge, rate rising with time
    const rate = P.blightRate0 + P.blightRateUp * (t - P.blightStart);
    let n = 0;
    if (s.outbreaks === 0) n = 1; else if (r() < rate * dt) n = 1;
    if (n) {
      const side = Math.floor(r() * 4), u = r();
      const x = side === 0 ? 0 : side === 1 ? GW - 1 : Math.floor(u * GW), y = side === 2 ? 0 : side === 3 ? GH - 1 : Math.floor(u * GH);
      const i = ci(x, y);
      if (side < 2 ? true : true) {
        if (s.ward[i] < 1 && B[i] === 0) { B[i] = t + 1; s.outbreaks++; emit(s, 'outbreak', (x + .5) * CELL, (y + .5) * CELL); }
        else if (s.outbreaks === 0) { /* retry next tick */ }
      }
    }
    const add = [], rem = [];
    let near = false;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = ci(x, y);
      if (B[i] <= 0) continue;
      const young = t + 1 - B[i] < 15;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ci(nx, ny);
        if (B[j] > 0) continue;
        if (s.ward[j] >= 1) {
          if (young) { s.blocked += dt; if (s.blocked > 1.5) discover(s, 'firebreak', (nx + .5) * CELL, (ny + .5) * CELL); }
          continue;
        }
        const p = (P.spreadBase + P.spreadLure * s.lure[j] / LMAX) * dt;
        if (r() < p) { add.push(j); if (s.lure[j] > 3) { s.feastN++; if (s.feastN >= 4) discover(s, 'feast', (nx + .5) * CELL, (ny + .5) * CELL); } }
      }
      if (s.lure[i] < P.dieBackBelow && r() < P.dieBack * dt) rem.push(i);
      if (Math.hypot((x + .5) * CELL - s.hub.x, (y + .5) * CELL - s.hub.y) < P.hubDanger) near = true;
    }
    for (const j of add) if (B[j] === 0) B[j] = t + 1;
    for (const i of rem) B[i] = 0;
    s.blightCount = 0; for (let i = 0; i < B.length; i++) if (B[i] > 0) s.blightCount++;
    if (near && t - s.hubThreatT > 2) { s.hubThreatT = t; emit(s, 'hubthreat', s.hub.x, s.hub.y); }
  }

  function stepSecond(s) {
    const pop = s.probes.length;
    s.popHist.push(pop); if (s.popHist.length > 21) s.popHist.shift();
    if (s.popHist.length >= 21 && pop >= 12 && pop >= 2 * s.popHist[0]) { if (!s.found.boom) emit(s, 'boom', s.hub.x, s.hub.y, pop); discover(s, 'boom', s.hub.x, s.hub.y); }
    if (pop <= 3 && s.peak >= 8 && s.t > 20) s.lowSeen = true;
    if (s.lowSeen && pop >= 15) discover(s, 'phoenix');
    for (let i = 0; i < s.pass.length; i++) s.pass[i] *= 0.985;
    // mill: unloaded probes bunched in a spot with no ore, hub or node nearby
    const bins = new Map();
    for (const p of s.probes) {
      if (p.load > 0 || p.hv >= 0) continue;
      if (Math.hypot(p.x - s.hub.x, p.y - s.hub.y) < 14) continue;
      if (s.nodes.some(n => Math.hypot(n.x - p.x, n.y - p.y) < 10)) continue;
      const k = ci(Math.min(GW / 2 - 1, Math.floor(p.x / 8)), Math.min(GH / 2 - 1, Math.floor(p.y / 8)));
      bins.set(k, (bins.get(k) || 0) + 1);
    }
    const seen = new Set();
    for (const [k, c] of bins) if (c >= 6) { seen.add(k); s.mill[k]++; if (s.mill[k] >= 5) discover(s, 'mill', (k % GW) * 8 + 4, Math.floor(k / GW) * 8 + 4); }
    for (let k = 0; k < s.mill.length; k++) if (s.mill[k] && !seen.has(k)) s.mill[k] = 0;
  }

  // input: {x, y, paint: 0 none | 1 lure | 2 ward}
  function step(s, inp) {
    if (s.over) return s;
    const dt = DT;
    if (inp) { if (inp.x != null) s.cur.x = clamp(inp.x, 0, W); if (inp.y != null) s.cur.y = clamp(inp.y, 0, H); }
    const mode = inp && inp.paint || 0;
    let painted = false;
    if (mode) { painted = paintAt(s, mode, dt); if (painted) s.inkIdle = 0; }
    if (!mode || !painted) { s.inkIdle += dt; if (s.inkIdle >= P.inkDelay) s.ink = Math.min(P.inkMax, s.ink + P.inkRefill * dt); }
    s.painting = painted ? mode : 0;
    s.step++; s.t = s.step * DT;
    stepProbes(s, dt);
    stepHub(s);
    if (s.step % 6 === 0) { stepScent(s, 6 * dt); }
    stepNodes(s, dt);
    if (s.step % 12 === 0) stepBlight(s, 12 * dt);
    if (s.step % 60 === 0) stepSecond(s);
    if (s.probes.length > s.peak) s.peak = s.probes.length;
    if (s.probes.length === 0) { s.over = true; emit(s, 'over', s.hub.x, s.hub.y); }
    return s;
  }

  function hash(s) {
    let h = 2166136261 >>> 0;
    const mix = v => { h ^= (Math.round(v * 1000) | 0); h = Math.imul(h, 16777619) >>> 0; };
    mix(s.score); mix(s.probes.length); mix(s.hub.bank);
    for (const p of s.probes) { mix(p.x); mix(p.y); }
    for (let i = 0; i < s.lure.length; i++) { mix(s.lure[i]); mix(s.blight[i] > 0 ? 1 : 0); }
    return h;
  }
  const popcount = s => s.probes.length;
  const spawnProgress = s => Math.min(1, s.hub.bank / cost(Math.max(1, s.probes.length)));

  const api = {W, H, GW, GH, CELL, DT, LMAX, WMAX, P, DISC, DISC_IDS, cost, create, step, hash, cellX, cellY, ci, popcount, spawnProgress, addProbe, mkrng, stepScent, stepBlight, stepSecond, stepNodes, grad};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Swarm = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
