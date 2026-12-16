'use strict';
// Progress, the save, enemies and places. Everything here works without a page, so test.js can run it.
let S = null; // the save of the world being played
const newSave = creative => ({ v: 1, creative, seed: 1 + Math.floor(Math.random() * 1e9), scrap: 40, done: [], bp: PRESETS.Runabout.map(p => ({ ...p })), slots: {},
  wv: 2, x: 0, y: null, places: { home: 1 }, bases: [], camp: 'home', won: false, best: {},
  st: { far: 0, kills: 0, mined: 0, speed: 0, sailed: 0, air: 0, high: 0, deep: 0, parts: 0, deaths: 0 } });

// Heat: after the Moon, every crate can be sealed again with tougher bosses. Places and bosses store the heat + 1 they were last taken at.
const heat = () => S.heat || 0, taken = p => (S.places[p.id] || 0) > heat(), beaten = id => (S.best[id] || 0) > heat();
const canHeat = () => !S.creative && S.won && PLACES.every(taken);
const featPrize = (f, pre = '', and = ', ') => [f.gives && pre + f.gives.map(g => PARTS[g].n).join(and), f.size && `Size ${f.size} parts`, f.scrap && `+${f.scrap} scrap`].filter(Boolean).join('. ');
const unlocked = id => S.creative || START_PARTS.includes(id) || FEATS.some(f => f.gives?.includes(id) && S.done.includes(f.id));
const lifts = b => b.parts.some(p => PARTS[p.id].thrust || PARTS[p.id].lift || p.id === 'wing' || p.id === 'hover');
const costOf = bp => bp.reduce((n, p) => n + ps(norm(p)).cost, 0);
const maxSize = () => S.creative ? MAX_SIZE : Math.max(1, ...FEATS.filter(f => f.size && S.done.includes(f.id)).map(f => f.size)); // biggest size you may build

// --- blueprint codes ---
const IDS = Object.keys(PARTS), TRIGS = Object.keys(TRIGGERS); // codes store indexes: append new rows, never reorder
const encodeBP = bp => 'TW1.' + btoa(JSON.stringify(bp.map(p => [p.x, p.y, IDS.indexOf(p.id), p.rot, p.col, TRIGS.indexOf(p.trig), ...(p.s > 1 ? [p.s] : [])])));
function decodeBP(code) { // returns a clean blueprint or throws with a reason a person can read
  let raw; try { raw = JSON.parse(atob(String(code).trim().replace(/^TW1\./, ''))); } catch { throw Error('That is not a blueprint code.'); }
  if (!Array.isArray(raw) || !raw.every(Array.isArray)) throw Error('That is not a blueprint code.');
  return cleanBP(raw.map(([x, y, i, rot, col, t, sz]) => ({ x, y, id: IDS[i], rot, col, trig: TRIGS[t], s: sz })));
}
function cleanBP(list) {
  const seen = new Set(), out = [], int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  if (!Array.isArray(list) || list.length > MAX_PARTS) throw Error(`A machine can have at most ${MAX_PARTS} parts.`);
  for (let p of list) {
    if (p && Object.hasOwn(PARTS, p.id ?? '')) p = norm(p);
    const sz = p?.s ?? 1; if (!Number.isInteger(sz) || sz < 1 || sz > MAX_SIZE || sz > 1 && (p.id === 'core' || p.id === 'mount')) throw Error('That blueprint is damaged.');
    if (!p || !Object.hasOwn(PARTS, p.id ?? '') || !int(p.x, -GRID, GRID) || !int(p.y, -GRID, GRID) || !int(p.rot, 0, 3) || seen.has(key(p.x, p.y))) throw Error('That blueprint is damaged.');
    seen.add(key(p.x, p.y)); out.push({ x: p.x, y: p.y, id: p.id, rot: p.rot, col: int(p.col, 0, PAINT.length - 1) ? p.col : 0, trig: Object.hasOwn(TRIGGERS, p.trig ?? '') ? p.trig : 'auto', ...(sz > 1 && { s: sz }) });
  }
  const cell = new Map(out.map(p => [key(p.x, p.y), p])), whole = new Set(); // a big part needs mounts on all its other cells
  for (const p of out) { const s = p.s; if (!s) continue; const fp = foot(p.x, p.y, s).map(([x, y]) => cell.get(key(x, y))); if (fp.every((q, i) => i ? q?.id === 'mount' && !whole.has(q) : true)) fp.forEach(q => whole.add(q)); }
  for (let i = out.length; i--;) if ((out[i].s || out[i].id === 'mount') && !whole.has(out[i])) out.splice(i, 1);
  if (out.filter(p => p.id === 'core').length !== 1 || !out.some(p => p.id === 'core' && !p.x && !p.y)) throw Error('A machine needs exactly one cockpit.');
  return attached(out);
}
function attached(bp) { // only what connects back to the cockpit
  const m = new Map(bp.map(p => [key(p.x, p.y), p])), st = [m.get(key(0, 0))], keep = new Set(st);
  while (st.length) { const p = st.pop(); for (const [dx, dy] of DIRS) { const q = m.get(key(p.x + dx, p.y + dy)); if (q && !keep.has(q)) { keep.add(q); st.push(q); } } }
  return bp.filter(p => keep.has(p));
}

const game = {
  say() { }, // main.js shows these messages
  spawnT: 8, bossUp: {}, deadT: 0,
  start(save) {
    S = save; S.bp = S.bp.map(norm); for (const k in S.slots) S.slots[k] = S.slots[k].map(norm); resetWorld(S.seed); Object.assign(G, { bodies: [], shots: [], picks: [], fx: [], t: 0, shake: 0, god: false }); game.bossUp = {}; game.deadT = 0; game.spawnT = 12;
    for (const b of S.bases) G.bodies.push(Object.assign(makeBody(b.parts, b.x, b.y, { a: b.a, fixed: true, loose: true }), { loose: true }));
    game.deploy(S.x, S.y ?? surfaceY(S.x) - 3);
  },
  // Put the current blueprint into the world with its cockpit at x, y, lifted (or dug) clear of the ground.
  deploy(x, y) {
    const old = G.me, b = makeBody(S.bp, x, y); if (old) { G.bodies = G.bodies.filter(o => o !== old); b.level = old.level; b.ctrl.tx = old.ctrl.tx; b.ctrl.ty = old.ctrl.ty; }
    const stuck = () => b.parts.some(p => { const [px, py] = toWorld(b, p.x, p.y), r = PARTS[p.id].r || .5; return density(px, py + r - .1) > 0 || density(px, py - r + .1) > 0 || density(px, py) > 0 || G.bodies.some(o => Math.hypot(o.x - px, o.y - py) < o.r + 1 && partAt(o, px, py)); });
    let n = 0; while (stuck() && n++ < 32) b.y -= .25;
    if (n > 32) { b.y += 8; for (const p of b.parts) { const [px, py] = toWorld(b, p.x, p.y); dig(px, py, 1.3); } }
    G.me = b; G.bodies.push(b); S.st.parts = Math.max(S.st.parts, b.parts.length); return b;
  },
  collect(p) { S.scrap += p.v; if (p.ore) S.st.mined += p.v; SND.play('coin', p.x, p.y); game.gain = (game.gain || 0) + p.v; game.gainT = 1.2; },
  coreLost(b, pos) {
    boom(...pos, 4, 40, b.team);
    if (b === G.me) { S.st.deaths++; const loss = S.creative ? 0 : Math.floor(S.scrap * .1); S.scrap -= loss; game.deadT = 2.5; game.say('Wrecked!', loss ? `You dropped ${loss} scrap. Rebuilding at the last camp.` : 'Rebuilding at the last camp.'); return; }
    if (b.team !== 1) return;
    const F = FOES[b.kind]; S.st.kills++;
    const worth = (F ? F.worth : b.worth || 10) * (1 + .5 * heat()), n = Math.min(30, 4 + worth / 8 | 0);
    for (let i = 0; i < n; i++) G.picks.push({ x: pos[0], y: pos[1], vx: (Math.random() - .5) * 16, vy: -Math.random() * 12, v: Math.ceil(worth / n), col: '#ffd23f', t: 0 });
    if (b.boss) { game.beaten = b.boss; game.say(`${F.n} is down`, 'Now open the crate.'); S.best[b.boss] = heat() + 1; }
  },
  respawn() { const [x, y] = placePos(PLACES.find(p => p.id === S.camp)); G.bodies = G.bodies.filter(b => b.team !== 1 && b !== G.me || b.boss && Math.abs(b.x - x) > 200); game.bossUp = {}; G.bodies = G.bodies.filter(b => b.team !== 1); G.shots = []; game.deploy(x, y - 3); game.deadT = 0; },
  travel(id) { S.camp = id; G.me.gone = true; game.respawn(); },
  canBuild: () => S.creative || G.me.hitT > 3 && !G.bodies.some(b => b.boss && Math.hypot(b.x - G.me.x, b.y - G.me.y) < 90),

  spawn(kind, x, y) {
    const F = FOES[kind], b = game.toughen(makeBody(F.bp, x, y, { team: 1, ai: F.ai, kind })); b.side = Math.random() < .5 ? -1 : 1;
    for (let n = 0; n < 60 && b.pts.some(q => { const [px, py] = toWorld(b, q.x, q.y); return density(px, py) > -.3; }); n++) b.y -= 1;
    G.bodies.push(b); return b;
  },
  toughen(b) { const h = heat(); if (h) { b.hot = 1 + .25 * h; for (const p of b.parts) p.hp *= 1 + .5 * h; } return b; },
  rival(bp, x = G.me.x + 35, y = G.me.y - 12) { // fight a copy of your own machine
    const b = makeBody(bp, x, y, { team: 1, ai: bp.some(p => PARTS[p.id].thrust || p.id === 'balloon' || p.id === 'hover') ? 'fly' : bp.some(p => p.id === 'pontoon') ? 'boat' : 'ground' });
    b.side = 1; b.mirror = true; b.worth = costOf(bp) / 3; /* exactly as good as you made it: no heat bonus */ for (let n = 0; n < 60 && b.pts.some(q => { const [px, py] = toWorld(b, q.x, q.y); return density(px, py) > -.3; }); n++) b.y -= 1; G.bodies.push(b); return b;
  },
  director(dt) {
    const me = G.me; if (S.creative && !G.wild) return;
    game.spawnT -= dt; if (game.spawnT > 0) return; game.spawnT = 9 + Math.random() * 10;
    const s = surfaceY(me.x), where = me.y < -800 * WY ? 'space' : me.y < Math.min(0, s) - 60 ? 'sky' : me.y > s + 14 ? 'deep' : s > 2 ? 'sea' : 'land';
    if (Math.hypot(me.x, me.y) < 130) return;
    const lv = Math.min(3, heat() + Math.abs(me.x) / (420 * WX) + Math.max(0, -me.y) / (320 * WY) + Math.max(0, me.y) / (130 * WD)), near = G.bodies.filter(b => b.team === 1 && b.core).length;
    if (near >= 2 + lv || G.bodies.some(b => b.boss)) return;
    const pool = Object.keys(FOES).filter(k => !FOES[k].boss && FOES[k].lv <= lv + .3 && FOES[k].where.includes(where)); if (!pool.length) return;
    const kind = pool[Math.floor(Math.random() * pool.length)], dir = Math.random() < .5 ? -1 : 1;
    let x = me.x + dir * (where === 'deep' ? 24 : 75), y = me.y - 10;
    if (where === 'deep') { let ok = false; for (let i = 0; i < 40 && !ok; i++) { x = me.x + (Math.random() - .5) * 70; y = me.y + (Math.random() - .5) * 50; ok = density(x, y) < -2 && Math.hypot(x - me.x, y - me.y) > 18 && y > surfaceY(x); } if (!ok) return; }
    else if (FOES[kind].ai !== 'fly') { y = Math.min(0, surfaceY(x)) - 3; if (FOES[kind].ai === 'boat' && surfaceY(x) < 4 || FOES[kind].ai === 'ground' && surfaceY(x) > -1) return; }
    game.spawn(kind, x, y);
  },
  think(b, dt) { // one enemy. Flyers are pushed straight to where they want to be, so any design can fly.
    const me = G.me, dx = me.x - b.x, dy = me.y - b.y, d = Math.hypot(dx, dy), c = b.ctrl; b.foe ||= null;
    c.fire = c.drill = d < 48 && !!me.core; c.x = 0; c.y = 0;
    if (!b.boss && d > 190) { b.gone = true; return; }
    const keep = b.boss ? 24 : 17 + b.r, top = b.boss ? 15 : 13;
    if (Math.random() < dt * .15) b.side *= -1;
    if (b.ai === 'fly' && !lifts(b)) b.ai = 'ground'; // shot its wings off: it falls
    if (b.ai === 'fly') {
      let tx = me.x + b.side * keep, ty = me.y - (me.y > surfaceY(me.x) + 8 ? 3 : 11) + Math.sin(G.t * .9 + b.r) * 3;
      if (!me.core) ty = b.y - 5;
      const look = density(b.x + Math.sign(b.vx) * (b.r + 2), b.y) > -1 || density(b.x, b.y + b.r + 1) > 0; if (look) ty = b.y - 12;
      const ax = clamp((clamp((tx - b.x) * .8, -top, top) - b.vx) * 3, -18, 18), ay = clamp((clamp((ty - b.y) * .8, -top, top) - b.vy) * 3, -18, 18);
      b.vx += ax * dt; b.vy += (ay - b.g[1]) * dt; b.vx -= b.g[0] * dt; c.x = 0;
    } else {
      const want = me.x + (dx > 0 ? -1 : 1) * keep - b.x; c.x = clamp(want / 6, -1, 1) * .75;
      if (b.ai === 'boat') { b.vx += clamp(c.x * 10 - b.vx, -6, 6) * dt; const ahead = surfaceY(b.x + Math.sign(b.vx) * (b.r + 3)); if (ahead < 2) { b.vx *= .9; } }
      else if (Math.cos(b.a) < .2) { b.flip = (b.flip || 0) + dt; if (b.flip > 2.5) { b.a = 0; b.w = 0; b.y -= 2; b.flip = 0; } }
      else if (Math.abs(b.vx) < 1 && Math.abs(want) > 8) { b.jam = (b.jam || 0) + dt; if (b.jam > 2) { b.vy -= 9; b.jam = 0; } }
    }
  },

  track(dt) { // statistics, feats and places
    const me = G.me, st = S.st, sp = Math.hypot(me.vx, me.vy); if (!me.core) return;
    st.far = Math.max(st.far, Math.abs(me.x)); st.high = Math.max(st.high, -me.y); st.deep = Math.max(st.deep, me.y > surfaceY(me.x) + 2 && !me.wet ? me.y - surfaceY(me.x) : 0);
    if (me.age > 3) st.speed = Math.max(st.speed, sp);
    if (me.wet && me.y > -4) st.sailed += Math.abs(me.vx) * dt;
    game.airT = me.ground > .1 && !me.wet && me.age > 2 && (me.alt > 2 || me.y < -80) ? (game.airT || 0) + dt : 0; st.air = Math.max(st.air, game.airT);
    S.x = me.x; S.y = me.y;
    for (const p of PLACES) {
      const [x, y] = placePos(p), d = Math.hypot(me.x - x, me.y - y); if (taken(p) || d > 75) continue;
      if (p.boss && !beaten(p.id)) {
        if (!game.bossUp[p.id]) { game.bossUp[p.id] = 1; const boat = FOES[p.boss].ai === 'boat', side = me.x < x ? -1 : 1, b = game.spawn(p.boss, boat ? x + side * 45 : x, boat ? -4 : y - 14); b.boss = p.id; if (heat()) game.rival(S.bp, b.x - side * 30, b.y - 10); game.say(FOES[p.boss].n, `Guards ${p.n}. Wreck its cockpit.${heat() ? ' A copy of your machine rides with it.' : ''}`); SND.play('horn', b.x, b.y); }
      } else if (d < 9 + me.r) {
        const prize = p.prize * (1 + heat()); S.places[p.id] = heat() + 1; S.camp = p.id; S.scrap += prize; SND.play('win'); for (let i = 0; i < 40; i++) spark(x, y - 1, 16, PAINT[1 + i % 6], 1.4, .3);
        game.say(p.n, `${S.creative ? '' : `+${prize} scrap. `}You can now travel here from the journal.`);
        if (p.id === 'moon' && !S.won) { S.won = true; game.say('You took the Moon!', 'A box of scraps got you all the way here. Nothing left to prove, so go build something ridiculous.'); }
        if (canHeat()) game.say(heat() ? `Heat ${heat()} cleared` : 'Every crate is yours', 'Raise the heat in the journal (M) to seal them again behind tougher bosses, for bigger prizes.');
      }
    }
    for (const f of FEATS) if (!S.done.includes(f.id) && f.v({ ...st, places: S.places, heat: heat() }) >= f.goal) {
      S.done.push(f.id); if (f.scrap) S.scrap += f.scrap; if (!S.creative) SND.play('win');
      if (!S.creative) game.say(f.n, featPrize(f, 'Unlocked: ', ' and '));
    }
  },
  heatUp() { if (!canHeat()) return; S.heat = heat() + 1; S.places.home = S.heat + 1; game.bossUp = {}; game.say(`Heat ${S.heat}`, 'Every boss has rebuilt, tougher and hitting harder, and every crate is sealed again with a bigger prize.'); },
  recover() { const me = G.me; if (!me.core || game.recT > 0) return; game.recT = 2.5; const [x, y] = toWorld(me, 0, 0); me.a = 0; me.w = 0; me.vx = 0; me.vy = -6; const [x2, y2] = toWorld(me, 0, 0); me.x += x - x2; me.y += y - y2 - 1.5; SND.play('spring', x, y); },

  update(dt) {
    if (game.recT > 0) game.recT -= dt; if (game.gainT > 0 && (game.gainT -= dt) <= 0) game.gain = 0;
    for (const b of G.bodies) if (b.ai && b.core && b.g) game.think(b, dt);
    stepWorld(dt); game.track(dt); game.director(dt);
    for (const b of G.bodies) if (b.boss && Math.hypot(b.x - G.me.x, b.y - G.me.y) > 230) { b.gone = true; game.bossUp[b.boss] = 0; }
    if (game.deadT > 0 && (game.deadT -= dt) <= 0) game.respawn();
    G.shake *= Math.exp(-5 * dt);
  },
  snapshot() { // what gets written to storage
    S.bases = G.bodies.filter(b => b.fixed && b.team === 0).slice(-40).map(b => { const [x, y] = toWorld(b, 0, 0); return { x, y, a: b.a, parts: b.parts.map(p => ({ x: p.x, y: p.y, id: p.id, rot: p.rot, col: p.col, trig: p.trig, hp: p.hp, cut: p.cut, ...(p.s > 1 && { s: p.s }) })) }; });
    return S;
  },
};
