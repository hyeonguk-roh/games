// Reagent: pure rules. Browser global `Reagent`, node module.exports.
// A falling-grid cellular automaton. Every cell has a type (t) and one byte of state (a).
(function (root) {
  const KK = typeof K !== 'undefined' ? K : require('../../kit/kit.js');

  const E = 0, SAND = 1, WATER = 2, OIL = 3, STONE = 4, SEED = 5, FIRE = 6, STEAM = 7, ACID = 8, ASH = 9, LAVA = 10, GLASS = 11, PLANT = 12, SLUDGE = 13;
  const M = {
    sand:   {id: SAND,   name: 'Sand',   color: '#e3b95c', dens: 6,  kind: 'powder'},
    water:  {id: WATER,  name: 'Water',  color: '#3d8bf0', dens: 3,  kind: 'liquid'},
    oil:    {id: OIL,    name: 'Oil',    color: '#93602b', dens: 2,  kind: 'liquid'},
    stone:  {id: STONE,  name: 'Stone',  color: '#5f677d', dens: 99, kind: 'solid'},
    seed:   {id: SEED,   name: 'Seed',   color: '#d4f06a', dens: 5,  kind: 'powder'},
    fire:   {id: FIRE,   name: 'Fire',   color: '#ff7a1c', dens: -2, kind: 'gas'},
    steam:  {id: STEAM,  name: 'Steam',  color: '#9fb2cc', dens: -1, kind: 'gas'},
    acid:   {id: ACID,   name: 'Acid',   color: '#8dff3a', dens: 4,  kind: 'liquid'},
    ash:    {id: ASH,    name: 'Ash',    color: '#a9adb8', dens: 2.5, kind: 'powder'},
    lava:   {id: LAVA,   name: 'Lava',   color: '#ff3d24', dens: 8,  kind: 'liquid'},
    glass:  {id: GLASS,  name: 'Glass',  color: '#8aeaea', dens: 99, kind: 'solid'},
    plant:  {id: PLANT,  name: 'Plant',  color: '#2fae55', dens: 99, kind: 'solid'},
    sludge: {id: SLUDGE, name: 'Sludge', color: '#6c6a3c', dens: 7,  kind: 'powder'},
  };
  // Pour palette order (number keys 1..9, 0 = eraser handled by UI).
  const POUR = ['sand', 'water', 'oil', 'stone', 'seed', 'fire', 'acid', 'lava', 'ash', 'steam', 'glass', 'plant'];
  const NAME = []; const DENS = []; const FLUID = []; const COLOR = [];
  NAME[E] = 'Air'; DENS[E] = 0; FLUID[E] = 1; COLOR[E] = '#10131c';
  for (const k in M) { const m = M[k]; NAME[m.id] = m.name; DENS[m.id] = m.dens; FLUID[m.id] = (m.kind === 'liquid' || m.kind === 'gas') ? 1 : 0; COLOR[m.id] = m.color; }

  // Reactions: a + b -> c. Order is display order in the Codex.
  const REACTIONS = [
    {id: 'boil',      name: 'Flash boil',      a: 'Fire',  b: 'Water',  c: 'Steam',  size: 1},
    {id: 'rain',      name: 'Rain cycle',      a: 'Steam', b: 'Cold',   c: 'Water',  size: 1},
    {id: 'oilfire',   name: 'Slick ablaze',    a: 'Fire',  b: 'Oil',    c: 'Fire',   size: 2},
    {id: 'sprout',    name: 'Sprout',          a: 'Seed',  b: 'Water',  c: 'Plant',  size: 2},
    {id: 'mudsprout', name: 'Mud sprout',      a: 'Seed',  b: 'Sludge', c: 'Plant',  size: 2},
    {id: 'wildfire',  name: 'Wildfire',        a: 'Fire',  b: 'Plant',  c: 'Fire',   size: 2},
    {id: 'char',      name: 'Charred leaf',    a: 'Burning plant', b: 'Time', c: 'Ash', size: 1},
    {id: 'soak',      name: 'Ash soak',        a: 'Ash',   b: 'Water',  c: 'Sludge', size: 1},
    {id: 'acidsand',  name: 'Etch sand',       a: 'Acid',  b: 'Sand',   c: 'Steam',  size: 2},
    {id: 'acidstone', name: 'Etch stone',      a: 'Acid',  b: 'Stone',  c: 'Steam',  size: 3},
    {id: 'acidplant', name: 'Wilt',            a: 'Acid',  b: 'Plant',  c: 'Steam',  size: 2},
    {id: 'quench',    name: 'Quench',          a: 'Lava',  b: 'Water',  c: 'Stone',  size: 3},
    {id: 'melt',      name: 'Glassmaking',     a: 'Lava',  b: 'Sand',   c: 'Glass',  size: 3},
    {id: 'lavaplant', name: 'Lava ignites',    a: 'Lava',  b: 'Plant',  c: 'Fire',   size: 3},
    {id: 'lavaoil',   name: 'Lava ignites oil', a: 'Lava', b: 'Oil',    c: 'Fire',   size: 3},
  ];
  const RID = REACTIONS.map(r => r.id);

  const OOB = 255;
  const OILFIRE = 70, PLANTFIRE = 40, FUEL = 40; // fire life; > FUEL it stays put like burning fuel

  function create(seed, W, H) {
    W = W || 96; H = H || 64;
    const sim = {W, H, t: new Uint8Array(W * H), a: new Uint8Array(W * H), mv: new Int32Array(W * H), tick: 0, seed: seed | 0,
      rng: KK.rng(seed | 0), counts: {}, found: {}, events: [], fresh: []};
    RID.forEach(id => { sim.counts[id] = 0; });
    return sim;
  }
  const idx = (s, x, y) => y * s.W + x;
  const at = (s, x, y) => (x < 0 || y < 0 || x >= s.W || y >= s.H) ? OOB : s.t[y * s.W + x];
  function setCell(s, x, y, t, a) { const i = y * s.W + x; s.t[i] = t; s.a[i] = a || 0; }
  function initAux(t, r) {
    if (t === FIRE) return 50 + ((r() * 40) | 0);
    if (t === PLANT) return 10;
    return 0;
  }
  function emit(s, id, x, y) {
    s.counts[id]++;
    if (s.events.length < 400) s.events.push({id, x, y});
    if (!s.found[id]) { s.found[id] = s.tick; s.fresh.push(id); }
  }
  function swap(s, i, j) {
    const t = s.t[i], a = s.a[i]; s.t[i] = s.t[j]; s.a[i] = s.a[j]; s.t[j] = t; s.a[j] = a;
    const st = s.tick + 1; s.mv[i] = st; s.mv[j] = st;
  }
  function put(s, i, t, a) { s.t[i] = t; s.a[i] = a || 0; s.mv[i] = s.tick + 1; }

  // can mover of density d displace cell type q (lighter fluid)?
  const sinks = (p, q) => q === E || (FLUID[q] && DENS[p] > DENS[q]);
  const DIRS4 = [[0, 1], [0, -1], [-1, 0], [1, 0]];

  function step(s) {
    s.tick++;
    const {W, H, t, a, mv} = s, r = s.rng, st = s.tick + 1;
    // events from last step are consumed by the caller; clear here so tests can read after step
    s.events.length = 0;
    const ltr = (s.tick & 1) === 0;
    for (let y = H - 1; y >= 0; y--) {
      for (let k = 0; k < W; k++) {
        const x = ltr ? k : W - 1 - k, i = y * W + x, c = t[i];
        if (c === E || mv[i] === st) continue;
        switch (c) {
          case SAND: case ASH: case SLUDGE: case SEED: powder(s, x, y, i, c, r); break;
          case WATER: case OIL: case ACID: case LAVA: liquid(s, x, y, i, c, r); break;
          case STEAM: steam(s, x, y, i, r); break;
          case FIRE: fire(s, x, y, i, r); break;
          case PLANT: plant(s, x, y, i, r); break;
        }
      }
    }
  }

  function powder(s, x, y, i, c, r) {
    const {t} = s;
    if (c === SEED && r() < .5) { // germinate
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS4[d][0], ny = y + DIRS4[d][1], q = at(s, nx, ny);
        if (q === WATER) { put(s, nx + ny * s.W, E); put(s, i, PLANT, 24); emit(s, 'sprout', x, y); return; }
        if (q === SLUDGE) { put(s, nx + ny * s.W, E); put(s, i, PLANT, 30); emit(s, 'mudsprout', x, y); return; }
      }
    }
    if (c === ASH) { // soak water
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS4[d][0], ny = y + DIRS4[d][1];
        if (at(s, nx, ny) === WATER && r() < .35) { put(s, nx + ny * s.W, E); put(s, i, SLUDGE); emit(s, 'soak', x, y); return; }
      }
    }
    const b = at(s, x, y + 1);
    if (sinks(c, b)) {
      if (b === E || r() < .45) swap(s, i, i + s.W);
      return;
    }
    {
      const dir = r() < .5 ? -1 : 1;
      for (let k = 0; k < 2; k++) {
        const dx = k ? -dir : dir, q = at(s, x + dx, y + 1), side = at(s, x + dx, y);
        if (q !== OOB && sinks(c, q) && (side === E || FLUID[side]) && (q === E || r() < .4)) { swap(s, i, i + s.W + dx); return; }
      }
    }
  }

  function liquid(s, x, y, i, c, r) {
    const W = s.W;
    if (c === LAVA) {
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS4[d][0], ny = y + DIRS4[d][1], q = at(s, nx, ny), j = nx + ny * W;
        if (q === WATER && r() < .5) { put(s, i, STONE); put(s, j, STEAM); emit(s, 'quench', nx, ny); return; }
        if (q === SAND && r() < .18) { put(s, j, GLASS); emit(s, 'melt', nx, ny); if (r() < .12) put(s, i, GLASS); }
        else if (q === PLANT && r() < .5) { put(s, j, FIRE, 128 | (PLANTFIRE + ((r() * 30) | 0))); emit(s, 'lavaplant', nx, ny); }
        else if (q === OIL && r() < .5) { put(s, j, FIRE, OILFIRE + ((r() * 40) | 0)); emit(s, 'lavaoil', nx, ny); }
        else if (q === SEED && r() < .4) put(s, j, FIRE, 20);
      }
      if (r() > .3) return; // viscous
    } else if (c === ACID) {
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS4[d][0], ny = y + DIRS4[d][1], q = at(s, nx, ny), j = nx + ny * W;
        let id = null, p = 0;
        if (q === SAND) { id = 'acidsand'; p = .3; } else if (q === PLANT) { id = 'acidplant'; p = .4; } else if (q === STONE) { id = 'acidstone'; p = .07; }
        if (id && r() < p) { put(s, j, E); put(s, i, STEAM); emit(s, id, nx, ny); return; }
      }
    }
    // fall (lighter liquids are displaced)
    const b = at(s, x, y + 1);
    if (b !== OOB && sinks(c, b) && (c !== LAVA || b === E || r() < .5)) { swap(s, i, i + W); return; }
    const dir = r() < .5 ? -1 : 1;
    for (let k = 0; k < 2; k++) {
      const dx = k ? -dir : dir, q = at(s, x + dx, y + 1);
      if (q !== OOB && sinks(c, q) && at(s, x + dx, y) === E) { swap(s, i, i + W + dx); return; }
    }
    // spread sideways over empty cells
    const reach = c === LAVA ? 1 : c === OIL ? 3 : 4;
    for (let k = 0; k < 2; k++) {
      const dx = k ? -dir : dir; let nx = x;
      for (let n = 1; n <= reach; n++) { if (at(s, x + dx * n, y) === E) nx = x + dx * n; else break; }
      if (nx !== x) { swap(s, i, y * W + nx); return; }
    }
  }

  function steam(s, x, y, i, r) {
    const W = s.W;
    const up = at(s, x, y - 1);
    const cold = up === OOB || up === STONE || up === GLASS;
    if (s.a[i] < 255) s.a[i]++;
    if ((cold && r() < .06) || (s.a[i] > 200 && r() < .004)) { put(s, i, WATER); emit(s, 'rain', x, y); return; }
    if (up !== OOB && (up === E || (FLUID[up] && DENS[up] > -1 && r() < .6))) { swap(s, i, i - W); return; }
    const dir = r() < .5 ? -1 : 1;
    for (let k = 0; k < 2; k++) {
      const dx = k ? -dir : dir, q = at(s, x + dx, y - 1);
      if (q === E) { swap(s, i, i - W + dx); return; }
    }
    if (r() < .7 && at(s, x + dir, y) === E) swap(s, i, i + dir);
  }

  function fire(s, x, y, i, r) {
    const W = s.W, v = s.a[i], life = v & 127, flag = v & 128;
    if (life <= 0) {
      if (flag && r() < .85) { put(s, i, ASH); emit(s, 'char', x, y); } else put(s, i, E);
      return;
    }
    s.a[i] = flag | (life - 1);
    const fuel = life > FUEL;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS4[d][0], ny = y + DIRS4[d][1], q = at(s, nx, ny), j = nx + ny * W;
      if (q === WATER && r() < (fuel ? .3 : .5)) { put(s, j, STEAM); put(s, i, E); emit(s, 'boil', nx, ny); return; }
      if (q === OIL && r() < .22) { put(s, j, FIRE, OILFIRE + ((r() * 50) | 0)); emit(s, 'oilfire', nx, ny); }
      else if (q === PLANT && r() < .12) { put(s, j, FIRE, 128 | (PLANTFIRE + ((r() * 40) | 0))); emit(s, 'wildfire', nx, ny); }
      else if (q === SEED && r() < .3) put(s, j, FIRE, 20);
    }
    for (let d = 0; d < 4; d++) { // flames also catch plants diagonally
      const nx = x + (d & 1 ? 1 : -1), ny = y + (d & 2 ? 1 : -1);
      if (at(s, nx, ny) === PLANT && r() < .16) { put(s, nx + ny * W, FIRE, 128 | (PLANTFIRE + ((r() * 40) | 0))); emit(s, 'wildfire', nx, ny); }
    }
    if (fuel) return;
    if (r() < .5) { // flames lick upwards
      const dx = ((r() * 3) | 0) - 1, q = at(s, x + dx, y - 1);
      if (q === E) swap(s, i, i - W + dx);
    }
  }

  function plant(s, x, y, i, r) {
    if (r() > .3) return;
    const W = s.W; let e = s.a[i];
    if (e < 24) { // drink
      const d = (r() * 8) | 0, dx = ((d % 3) - 1), dy = (((d / 3) | 0) - 1);
      if ((dx || dy) && at(s, x + dx, y + dy) === WATER) { put(s, (y + dy) * W + x + dx, E); e += 7; s.a[i] = e; s.mv[i] = s.tick + 1; }
    }
    if (e >= 3 && r() < .4) {
      const roll = r(); let dx, dy;
      if (roll < .55) { dx = 0; dy = -1; } else if (roll < .75) { dx = -1; dy = -1; } else if (roll < .95) { dx = 1; dy = -1; } else { dx = r() < .5 ? -1 : 1; dy = 0; }
      const nx = x + dx, ny = y + dy, q = at(s, nx, ny);
      if (q === E || q === WATER) {
        let n = 0;
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) if ((ox || oy) && at(s, nx + ox, ny + oy) === PLANT) n++;
        if (n <= 3) {
          const bonus = q === WATER ? 5 : 0, child = Math.min(255, ((e - 1) >> 1) + bonus);
          s.a[i] = e - 1 - ((e - 1) >> 1);
          put(s, ny * W + nx, PLANT, child);
        }
      }
    }
  }

  // ---- player verbs ----
  // Pour a brush of material `name` ('eraser' clears). Returns cells changed. Deterministic via sim rng.
  function pour(s, x, y, name, size) {
    const m = M[name], rad = size * 1.5 - .5; let n = 0; const r = s.rng;
    const R = Math.ceil(rad);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > rad * rad + .01) continue;
      const px = x + dx, py = y + dy; if (px < 0 || py < 0 || px >= s.W || py >= s.H) continue;
      const i = py * s.W + px;
      if (name === 'eraser') { if (s.t[i]) { s.t[i] = 0; s.a[i] = 0; n++; } continue; }
      if (s.t[i] !== E) continue;
      if (size > 1 && r() > (m.kind === 'solid' ? .9 : .55)) continue;
      s.t[i] = m.id; s.a[i] = initAux(m.id, r); s.mv[i] = s.tick + 1; n++;
    }
    return n;
  }
  function line(s, x0, y0, x1, y1, name, size) { // drag interpolation, capped to 24 stamps
    const dx = x1 - x0, dy = y1 - y0, n = Math.min(24, Math.max(Math.abs(dx), Math.abs(dy), 1)); let c = 0;
    for (let k = 0; k <= n; k++) c += pour(s, Math.round(x0 + dx * k / n), Math.round(y0 + dy * k / n), name, size);
    return c;
  }

  function count(s) {
    const c = new Array(14).fill(0); for (let i = 0; i < s.t.length; i++) c[s.t[i]]++; return c;
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.t.length; i++) { h = Math.imul(h ^ s.t[i], 16777619); h = Math.imul(h ^ s.a[i], 16777619); } return h >>> 0; }

  // ---- Commissions ----
  const KINDS = [
    {k: 'plant',  lo: 30, hi: 80, title: n => 'Grow ' + n + ' plants',                  hint: 'live plant cells'},
    {k: 'glass',  lo: 20, hi: 50, title: n => 'Hold ' + n + ' glass at once',           hint: 'glass on the grid'},
    {k: 'rain',   lo: 40, hi: 100, title: n => 'Make it rain: ' + n + ' steam condensed', hint: 'steam condensed'},
    {k: 'ash',    lo: 30, hi: 70, title: n => 'Burn a forest to ash: ' + n + ' ash',    hint: 'ash on the grid'},
    {k: 'quench', lo: 8,  hi: 24, title: n => 'Quench ' + n + ' lava into stone',       hint: 'lava quenched'},
    {k: 'sludge', lo: 20, hi: 60, title: n => 'Brew ' + n + ' sludge at once',          hint: 'sludge on the grid'},
    {k: 'steam',  lo: 40, hi: 120, title: n => 'Build a cloud: ' + n + ' steam at once', hint: 'steam on the grid'},
  ];
  function makeCommission(seed, n) {
    const r = KK.rng((seed ^ Math.imul(n + 1, 0x9E3779B1)) | 0);
    const kd = KINDS[(r() * KINDS.length) | 0];
    const step = 5, target = kd.lo + step * Math.floor(r() * ((kd.hi - kd.lo) / step + 1));
    return {seed: seed | 0, n, kind: kd.k, target, title: kd.title(target), hint: kd.hint, layout: layoutName(seed, n)};
  }
  function progress(s, c) {
    const cnt = count(s); let have = 0;
    switch (c.kind) {
      case 'plant': have = cnt[PLANT]; break;
      case 'glass': have = cnt[GLASS]; break;
      case 'ash': have = cnt[ASH]; break;
      case 'sludge': have = cnt[SLUDGE]; break;
      case 'steam': have = cnt[STEAM]; break;
      case 'rain': have = s.counts.rain; break;
      case 'quench': have = s.counts.quench; break;
    }
    return {have, need: c.target, done: have >= c.target};
  }
  // Wall layouts: a few stone structures picked + jittered from the seed so runs differ.
  const LAYOUTS = ['basin', 'shelves', 'pillars', 'funnel'];
  function layoutName(seed, n) { return LAYOUTS[Math.floor(KK.rng((seed * 31 + n * 7 + 5) | 0)() * LAYOUTS.length)]; }
  function rect(s, x0, y0, x1, y1) {
    for (let y = Math.max(0, y0); y <= Math.min(s.H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(s.W - 1, x1); x++) setCell(s, x, y, STONE, 0);
  }
  function buildWalls(s, seed, n) {
    const r = KK.rng((seed * 31 + n * 7 + 11) | 0), W = s.W, H = s.H, name = layoutName(seed, n);
    const ri = (a, b) => { a = Math.round(a); b = Math.round(b); return a + Math.floor(r() * (b - a + 1)); };
    if (name === 'basin') {
      const w = ri(W * .3, W * .5), x0 = ((W - w) / 2) | 0, top = H - ri(14, 22);
      rect(s, x0 - 2, top, x0, H - 1); rect(s, x0 + w, top, x0 + w + 2, H - 1);
      rect(s, 0, H - ri(3, 6), W - 1, H - 1); // ground
    } else if (name === 'shelves') {
      const k = ri(2, 3);
      for (let j = 0; j < k; j++) {
        const y = Math.floor(H * (j + 1) / (k + 1)) + ri(-2, 2), len = ri(W * .5, W * .7), left = (j + (r() < .5 ? 0 : 1)) % 2 === 0;
        rect(s, left ? 0 : W - len, y, left ? len : W - 1, y + 1);
      }
    } else if (name === 'pillars') {
      const k = ri(3, 5);
      for (let j = 0; j < k; j++) { const x = Math.floor(W * (j + .5) / k) + ri(-3, 3), h = ri(H * .2, H * .5); rect(s, x, H - h, x + ri(1, 3), H - 1); }
    } else { // funnel
      const gap = ri(4, 8), y0 = ri(H * .3, H * .5);
      for (let y = y0; y < y0 + 14; y++) { const inset = Math.floor((y - y0) * ((W / 2 - gap) / 14)); rect(s, 0, y, inset, y); rect(s, W - 1 - inset, y, W - 1, y); }
    }
    return name;
  }

  const api = {E, SAND, WATER, OIL, STONE, SEED, FIRE, STEAM, ACID, ASH, LAVA, GLASS, PLANT, SLUDGE, M, POUR, NAME, DENS, COLOR, REACTIONS, RID,
    create, step, setCell, at, pour, line, count, hash, KINDS, makeCommission, progress, buildWalls, LAYOUTS, layoutName, idx, FUEL};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Reagent = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
