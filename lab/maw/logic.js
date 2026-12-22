// Maw: pure deterministic rules. Browser global `Maw`, node module.exports.
(function (root) {
  "use strict";
  const DT = 1 / 60, W = 960, H = 600;
  const TYPES = ["rock", "ember", "ice", "volt"];
  const BASE_W = { rock: 5, ember: 2, ice: 2, volt: 1.5 };
  const C = {
    start: 20, floor: 6, edible: 0.8, runTime: 90, maxSpeed: 175, accel: 9,
    pullBase: 62, pullK: 9, pullAcc: 300, bodySpeed: 330,
    mergeSpeed: 105, hitSpeed: 165, shatterSpeed: 150, splitSpeed: 235,
    exCd: 1.2, exR: 210, exDv: 430,
    flareR: 250, flareDv: 560, heatDecay: 2.5, heatShed: 0.03,
    hurtFrac: 0.17, hurtInv: 0.7, hunterAt: 45, hunterMul: 1.2, hunterCd: 16,
    target: 36, spawnEvery: 1.0,
  };
  const APPETITES = [
    { id: "slowburn", name: "Slow Burn", desc: "Embers heat you 35% more and heat fades half as fast." },
    { id: "thickice", name: "Thick Ice", desc: "Ice doesn't chill you. It feeds you 1.6x mass instead." },
    { id: "feast", name: "Feast Burst", desc: "Volatile bursts near you feed you half the bursting mass." },
    { id: "wide", name: "Wide Maw", desc: "Pull radius +35%." },
    { id: "hide", name: "Thick Hide", desc: "Contact with big bodies hurts half as much." },
    { id: "lungs", name: "Deep Lungs", desc: "Exhale recharges in 0.7s and reaches 25% farther." },
    { id: "gorge", name: "Gorge", desc: "You can eat bodies up to 0.95x your mass." },
  ];

  function rnd(s) { // mulberry32 on state
    s.rs = (s.rs + 0x6D2B79F5) | 0; let t = Math.imul(s.rs ^ (s.rs >>> 15), 1 | s.rs);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const radius = (m) => 2.6 * Math.sqrt(Math.max(m, 0)) + 2;
  const has = (s, id) => !!s.ap[id];
  const edibleLimit = (s) => (has(s, "gorge") ? 0.95 : C.edible);
  const edible = (s, b) => b.m < edibleLimit(s) * s.me.m;
  const pullR = (s) => (C.pullBase + C.pullK * Math.sqrt(s.me.m)) * (1 + 0.6 * s.heat / 100) * (has(s, "wide") ? 1.35 : 1);
  const exCd = (s) => (has(s, "lungs") ? 0.7 : C.exCd);

  function create(o) {
    o = o || {};
    const s = {
      rs: (o.seed | 0) || 1, mode: o.mode || "run", t: 0, acc: 0, nextId: 1, ap: {},
      me: { x: W / 2, y: H / 2, vx: 0, vy: 0, m: C.start, inv: 0 },
      bodies: [], heat: 0, exCd: 0, exHeld: false, exQueue: 0, flareT: 0,
      eaten: { rock: 0, ember: 0, ice: 0, volt: 0, hunter: 0 }, spawnAcc: 0, hunterCd: 4,
      timeLeft: C.runTime, peak: C.start, over: false, score: 0, speedMul: 1, events: [],
      stats: { eats: 0, bursts: 0, maxChain: 0, steams: 0, shatters: 0, flares: 0, hunterEats: 0, merges: 0, exhales: 0, splits: 0, hurts: 0 },
    };
    (o.appetites || []).forEach((a) => { s.ap[a] = true; });
    for (let i = 0; i < 30; i++) spawnRandom(s, true);
    return s;
  }

  function addBody(s, type, x, y, m, vx, vy, extra) {
    const b = Object.assign({ id: s.nextId++, type, x, y, vx: vx || 0, vy: vy || 0, m, frozen: false, hunter: false, mt: 0, fuse: -1, depth: 0, age: 0 }, extra || {});
    s.bodies.push(b); return b;
  }
  function typeWeights(s) {
    const tot = TYPES.reduce((a, t) => a + s.eaten[t], 0), w = {};
    TYPES.forEach((t) => {
      const share = (s.eaten[t] + 1) / (tot + TYPES.length);
      w[t] = BASE_W[t] * Math.min(3, Math.max(0.35, (1 / TYPES.length) / share));
    });
    return w;
  }
  function pickType(s) {
    const w = typeWeights(s); let tot = 0; TYPES.forEach((t) => (tot += w[t]));
    let r = rnd(s) * tot; for (const t of TYPES) { r -= w[t]; if (r <= 0) return t; }
    return "rock";
  }
  function spawnRandom(s, anywhere) {
    const type = pickType(s), r = rnd(s);
    const m = Math.max(3, Math.pow(s.me.m / C.start, 0.2) * 9 * (0.12 + r * r * 1.9));
    let x, y, tries = 0;
    do {
      if (anywhere) { x = rnd(s) * W; y = rnd(s) * H; }
      else { const e = rnd(s) * 4 | 0; x = e < 2 ? rnd(s) * W : (e === 2 ? 0 : W); y = e >= 2 ? rnd(s) * H : (e === 0 ? 0 : H); }
      tries++;
    } while (Math.hypot(x - s.me.x, y - s.me.y) < 170 && tries < 12);
    const a = rnd(s) * 6.283, sp = 12 + rnd(s) * 30;
    return addBody(s, type, x, y, m, Math.cos(a) * sp, Math.sin(a) * sp);
  }
  const ev = (s, o) => { s.events.push(o); };

  function mergeType(a, b) {
    if (a.hunter || b.hunter) { const h = a.hunter ? a : b, o = h === a ? b : a; return { type: h.type === "rock" ? o.type : h.type, frozen: h.frozen || o.frozen, hunter: true }; }
    if ((a.type === "ember" && b.type === "ice") || (a.type === "ice" && b.type === "ember")) return null; // steam
    if (a.type === b.type) return { type: a.type, frozen: a.frozen || b.frozen || a.type === "ice" };
    if (a.type === "rock") return { type: b.type, frozen: b.frozen };
    if (b.type === "rock") return { type: a.type, frozen: a.frozen };
    // volt dominates ember; ice+volt = frozen volt (defused: shatters instead of bursting)
    if (a.type === "volt" || b.type === "volt") {
      const other = a.type === "volt" ? b : a;
      return { type: "volt", frozen: a.frozen || b.frozen || other.type === "ice" };
    }
    return { type: a.type, frozen: false };
  }

  function removeBody(s, b) { b.dead = true; }
  function sweep(s) { if (s.bodies.some((b) => b.dead)) s.bodies = s.bodies.filter((b) => !b.dead); }

  function impulse(b, ox, oy, dv) { // push b away from (ox,oy) by dv
    const dx = b.x - ox, dy = b.y - oy, d = Math.hypot(dx, dy) || 1;
    b.vx += dx / d * dv; b.vy += dy / d * dv;
  }
  function shatter(s, b) {
    b.dead = true; s.stats.shatters++;
    const n = 3 + (rnd(s) * 3 | 0), a0 = rnd(s) * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 6.283 / n, sp = 110 + rnd(s) * 90;
      addBody(s, "rock", b.x + Math.cos(a) * radius(b.m) * 0.4, b.y + Math.sin(a) * radius(b.m) * 0.4, Math.max(1.5, b.m * 0.8 / n), b.vx * 0.3 + Math.cos(a) * sp, b.vy * 0.3 + Math.sin(a) * sp, { mt: 0.4 });
    }
    ev(s, { k: "shatter", x: b.x, y: b.y, m: b.m });
  }
  function burst(s, b, fromEat) {
    b.dead = true; s.stats.bursts++; s.stats.maxChain = Math.max(s.stats.maxChain, b.depth + 1);
    const R = 75 + 6 * Math.sqrt(b.m);
    ev(s, { k: "burst", x: b.x, y: b.y, m: b.m, depth: b.depth, r: R });
    for (const o of s.bodies) {
      if (o === b || o.dead) continue;
      const d = Math.hypot(o.x - b.x, o.y - b.y); if (d > R + radius(o.m)) continue;
      const dv = 380 * Math.max(0, 1 - d / (R + radius(o.m))) / (1 + o.m / 90);
      if (dv < 8) continue;
      impulse(o, b.x, b.y, dv); o.mt = Math.max(o.mt, 0.25);
      if (o.type === "volt" && o.fuse < 0 && dv > 150 && !o.frozen) { o.fuse = 0.07; o.depth = b.depth + 1; }
      else if (o.frozen && dv > C.shatterSpeed - 10) { o.dead = true; o.m = o.m; shatterLater(s, o); }
      else if (o.m > 45 && dv > C.splitSpeed * 0.6 && !o.hunter) split(s, o, b);
    }
    const me = s.me, dm = Math.hypot(me.x - b.x, me.y - b.y);
    if (dm < R + radius(me.m)) {
      const dv = 300 * (1 - dm / (R + radius(me.m))) / (1 + me.m / 120); me.vx += (me.x - b.x) / (dm || 1) * dv; me.vy += (me.y - b.y) / (dm || 1) * dv;
      if (has(s, "feast") && dm < pullR(s)) { const g = b.m * 0.5; me.m += g; ev(s, { k: "feast", x: b.x, y: b.y, m: g }); }
    }
  }
  function shatterLater(s, b) { b.dead = false; shatter(s, b); }
  function split(s, o, src) {
    s.stats.splits++; o.dead = true;
    const a = Math.atan2(o.y - src.y, o.x - src.x) + 1.5708, h = o.m / 2;
    for (const sg of [1, -1]) {
      addBody(s, o.type, o.x + Math.cos(a) * sg * radius(h) * 0.6, o.y + Math.sin(a) * sg * radius(h) * 0.6, h, o.vx + Math.cos(a) * sg * 90, o.vy + Math.sin(a) * sg * 90, { frozen: o.frozen, mt: 0.4 });
    }
    ev(s, { k: "split", x: o.x, y: o.y, m: o.m });
  }

  function eat(s, b) {
    const me = s.me, big = b.m >= 0.35 * me.m;
    b.dead = true; s.stats.eats++;
    let gain = b.m;
    if (b.type === "ice" && has(s, "thickice")) gain *= 1.6;
    me.m += gain;
    if (b.type === "ember") s.heat = Math.min(100, s.heat + Math.min(50, 20 + b.m * 0.6) * (has(s, "slowburn") ? 1.35 : 1));
    else if (b.type === "ice" && !has(s, "thickice")) s.heat = Math.max(0, s.heat - Math.min(45, 18 + b.m * 0.6));
    if (b.frozen) s.heat = Math.max(0, s.heat - 12);
    if (b.hunter) { s.eaten.hunter++; s.stats.hunterEats++; s.hunterCd = C.hunterCd; ev(s, { k: "hunterEat", x: b.x, y: b.y, m: b.m }); }
    s.eaten[b.type]++;
    ev(s, { k: "eat", x: b.x, y: b.y, m: b.m, type: b.type, big, frozen: b.frozen, hunter: b.hunter, n: s.stats.eats });
    if (b.type === "volt" && !b.frozen) { b.depth = 0; burst(s, b, true); }
    else if (b.type === "volt" && b.frozen) shatter(s, b);
  }

  function flare(s) {
    const me = s.me; s.heat = 0; s.stats.flares++; s.flareT = 0.6; me.inv = Math.max(me.inv, 0.6);
    me.m *= 0.9;
    ev(s, { k: "flare", x: me.x, y: me.y, r: C.flareR });
    for (const b of s.bodies) {
      const d = Math.hypot(b.x - me.x, b.y - me.y); if (d > C.flareR + radius(b.m)) continue;
      const f = 1 - d / (C.flareR + radius(b.m));
      impulse(b, me.x, me.y, C.flareDv * f / (1 + b.m / 150)); b.mt = Math.max(b.mt, 0.3);
      if (b.hunter || b.m > me.m * 0.5) b.m *= (b.hunter ? 0.6 : 0.8);
    }
  }
  function exhale(s) {
    const me = s.me, R = C.exR * (has(s, "lungs") ? 1.25 : 1); s.exCd = exCd(s); s.stats.exhales++;
    ev(s, { k: "exhale", x: me.x, y: me.y, r: R });
    for (const b of s.bodies) {
      const d = Math.hypot(b.x - me.x, b.y - me.y); if (d > R + radius(b.m)) continue;
      impulse(b, me.x, me.y, C.exDv * (1 - d / (R + radius(b.m))) / (1 + b.m / 120)); b.mt = Math.max(b.mt, 0.25);
    }
  }

  function tick(s, inp) {
    const me = s.me, dt = DT * s.speedMul; s.t += dt;
    // --- exhale: rising edge only, clamped by cooldown, 0.25s buffer
    s.exCd = Math.max(0, s.exCd - dt);
    const want = !!inp.exhale;
    if (want && !s.exHeld) s.exQueue = 0.25;
    s.exHeld = want; s.exQueue = Math.max(0, s.exQueue - dt);
    if (s.exQueue > 0 && s.exCd <= 0) { exhale(s); s.exQueue = 0; }
    // --- me movement
    const hf = s.heat / 100, vmax = C.maxSpeed * (1 + 0.4 * hf) / (1 + me.m / 900);
    let tvx = 0, tvy = 0;
    if (inp.tx != null && inp.ty != null) {
      const dx = inp.tx - me.x, dy = inp.ty - me.y, d = Math.hypot(dx, dy);
      if (d > 3) { const sp = Math.min(vmax, d * 6); tvx = dx / d * sp; tvy = dy / d * sp; }
    } else {
      let ax = inp.ax || 0, ay = inp.ay || 0; const l = Math.hypot(ax, ay);
      if (l > 0) { tvx = ax / l * vmax; tvy = ay / l * vmax; }
    }
    const k = Math.min(1, dt * C.accel);
    me.vx += (tvx - me.vx) * k; me.vy += (tvy - me.vy) * k;
    me.x += me.vx * dt; me.y += me.vy * dt;
    const rm = radius(me.m);
    if (me.x < rm) { me.x = rm; me.vx = Math.abs(me.vx) * 0.3; } if (me.x > W - rm) { me.x = W - rm; me.vx = -Math.abs(me.vx) * 0.3; }
    if (me.y < rm) { me.y = rm; me.vy = Math.abs(me.vy) * 0.3; } if (me.y > H - rm) { me.y = H - rm; me.vy = -Math.abs(me.vy) * 0.3; }
    me.inv = Math.max(0, me.inv - dt); s.flareT = Math.max(0, s.flareT - dt);
    // --- heat
    if (s.heat > 0) {
      s.heat = Math.max(0, s.heat - C.heatDecay * (has(s, "slowburn") ? 0.5 : 1) * dt);
      me.m -= (0.25 + C.heatShed * me.m) * hf * dt;
    }
    if (s.heat >= 99) flare(s);
    // --- bodies
    const R = pullR(s), pulledMul = 1;
    for (const b of s.bodies) {
      b.age += dt; b.mt = Math.max(0, b.mt - dt);
      if (b.fuse >= 0) { b.fuse -= dt; if (b.fuse < 0) { b.fuse = -2; burst(s, b, false); continue; } }
      const dx = me.x - b.x, dy = me.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (b.hunter) {
        const a = 150; b.vx += dx / d * a * dt; b.vy += dy / d * a * dt;
        const sp = Math.hypot(b.vx, b.vy), cap = 155; if (sp > cap && b.mt <= 0) { b.vx *= cap / sp; b.vy *= cap / sp; }
      } else if (d < R + radius(b.m)) {
        const f = 1 - d / (R + radius(b.m)), sc = Math.min(1, Math.max(0.15, me.m / b.m));
        b.vx += dx / d * C.pullAcc * f * sc * dt; b.vy += dy / d * C.pullAcc * f * sc * dt;
      }
      if (b.hunter && d < R) { /* hunters resist the pull */ }
      const damp = Math.exp(-0.35 * dt); b.vx *= damp; b.vy *= damp;
      const sp = Math.hypot(b.vx, b.vy); if (sp > C.bodySpeed) { b.vx *= C.bodySpeed / sp; b.vy *= C.bodySpeed / sp; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      const r = radius(b.m);
      if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx) * 0.8; } if (b.x > W - r) { b.x = W - r; b.vx = -Math.abs(b.vx) * 0.8; }
      if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy) * 0.8; } if (b.y > H - r) { b.y = H - r; b.vy = -Math.abs(b.vy) * 0.8; }
    }
    sweep(s);
    // --- body-body collisions
    const bs = s.bodies;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i]; if (a.dead) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j]; if (b.dead || a.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, ra = radius(a.m), rb = radius(b.m);
        if (d >= ra + rb) continue;
        const nx = dx / d, ny = dy / d, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, relSp = Math.hypot(a.vx - b.vx, a.vy - b.vy);
        if (relSp > C.hitSpeed) {
          if (a.type === "volt" && a.fuse < 0 && !a.frozen) { a.fuse = 0.05; a.depth = Math.max(a.depth, 0); }
          if (b.type === "volt" && b.fuse < 0 && !b.frozen) { b.fuse = 0.05; b.depth = Math.max(b.depth, 0); }
        }
        if (relSp > C.shatterSpeed) {
          if (a.frozen) { shatter(s, a); }
          if (b.frozen) { shatter(s, b); }
          if (a.dead || b.dead) continue;
        }
        if ((a.mt > 0 || b.mt > 0) || relSp > C.mergeSpeed) { // bounce
          if (rel > 0) {
            const ma = a.m, mb = b.m, j2 = (1.7 * rel) / (1 / ma + 1 / mb);
            a.vx -= j2 / ma * nx; a.vy -= j2 / ma * ny; b.vx += j2 / mb * nx; b.vy += j2 / mb * ny;
          }
          const ov = (ra + rb - d) / 2; a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
          continue;
        }
        // merge
        const mt = mergeType(a, b);
        if (!mt) {
          a.dead = b.dead = true; s.stats.steams++;
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dm = Math.hypot(mx - me.x, my - me.y);
          if (dm < 260) s.heat = Math.max(0, s.heat - 14);
          ev(s, { k: "steam", x: mx, y: my, m: a.m + b.m, near: dm < 260 });
          continue;
        }
        const m = a.m + b.m; s.stats.merges++;
        const hadFuse = Math.max(a.fuse, b.fuse);
        a.x = (a.x * a.m + b.x * b.m) / m; a.y = (a.y * a.m + b.y * b.m) / m;
        a.vx = (a.vx * a.m + b.vx * b.m) / m; a.vy = (a.vy * a.m + b.vy * b.m) / m;
        a.m = m; a.type = mt.type; a.frozen = mt.frozen; a.hunter = !!mt.hunter; if (hadFuse >= 0) a.fuse = hadFuse;
        b.dead = true;
        ev(s, { k: "merge", x: a.x, y: a.y, m, type: a.type, big: m > me.m * edibleLimit(s) });
      }
    }
    sweep(s);
    // --- me vs bodies
    for (const b of s.bodies) {
      if (b.dead) continue;
      const dx = b.x - me.x, dy = b.y - me.y, d = Math.hypot(dx, dy) || 0.01, rb = radius(b.m), rmm = radius(me.m);
      if (edible(s, b)) { if (d < rmm + rb * 0.1) eat(s, b); }
      else if (d < rmm + rb) {
        const nx = dx / d, ny = dy / d, ov = rmm + rb - d;
        if (me.inv <= 0) {
          const frac = (b.hunter ? 0.25 : C.hurtFrac) * (has(s, "hide") ? 0.5 : 1), loss = Math.max(2, me.m * frac);
          me.m -= loss; me.inv = C.hurtInv; s.stats.hurts++;
          me.vx -= nx * 260; me.vy -= ny * 260; b.vx += nx * 110; b.vy += ny * 110; b.mt = Math.max(b.mt, 0.3);
          ev(s, { k: "hurt", x: me.x + nx * rmm, y: me.y + ny * rmm, m: loss, hunter: b.hunter });
        }
        me.x -= nx * ov * 0.5; me.y -= ny * ov * 0.5; b.x += nx * ov * 0.5; b.y += ny * ov * 0.5;
      }
    }
    sweep(s);
    // --- field reacts
    s.spawnAcc += dt; s.hunterCd = Math.max(0, s.hunterCd - dt);
    while (s.spawnAcc >= C.spawnEvery) {
      s.spawnAcc -= C.spawnEvery;
      if (!s.noSpawn && s.bodies.length < C.target) spawnRandom(s, false);
    }
    const hunters = s.bodies.filter((b) => b.hunter).length, maxH = me.m > 260 ? 2 : 1;
    if (!s.noSpawn && me.m > C.hunterAt && hunters < maxH && s.hunterCd <= 0) {
      const side = rnd(s) < 0.5 ? 0 : W, y = rnd(s) * H;
      addBody(s, "rock", side, y, me.m * C.hunterMul, 0, 0, { hunter: true, mt: 0.5 });
      s.hunterCd = C.hunterCd; ev(s, { k: "hunter", x: side, y });
    }
    // --- end / peak
    if (s.mode === "sandbox") me.m = Math.max(C.floor, me.m);
    s.peak = Math.max(s.peak, me.m);
    if (s.mode === "run" && !s.over) {
      s.timeLeft -= dt;
      if (me.m <= 2 || s.timeLeft <= 0) { s.over = true; s.score = Math.round(s.peak); s.reason = me.m <= 2 ? "starved" : "time"; ev(s, { k: "end", reason: s.reason, score: s.score }); }
    }
  }

  function step(s, inp, dt) {
    s.events = []; inp = inp || {};
    if (s.over) return s;
    s.acc += Math.min(dt, 0.1);
    while (s.acc >= DT && !s.over) { s.acc -= DT; tick(s, inp); }
    return s;
  }
  function offer(seed, owned) {
    const s = { rs: (seed | 0) || 7 }, pool = APPETITES.filter((a) => !owned.includes(a.id)), out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(rnd(s) * pool.length | 0, 1)[0]);
    return out;
  }
  function spawnAt(s, type, x, y, m) {
    const f = type === "frozen";
    return addBody(s, f ? "ice" : type, x, y, m || Math.max(4, s.me.m * 0.4), 0, 0, { frozen: f });
  }

  const api = { DT, W, H, C, TYPES, APPETITES, create, step, radius, pullR, edible, edibleLimit, typeWeights, offer, spawnAt, exCd, rnd, mergeType };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Maw = api;
})(typeof self !== "undefined" ? self : this);
