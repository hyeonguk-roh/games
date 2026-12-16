// Headless check: node test.js. Loads the same simulation files as the page and drives real machines around.
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const src = ['data', 'world', 'sim', 'game'].map(f => fs.readFileSync(path.join(__dirname, 'src', f + '.js'), 'utf8')).join('\n');
const T = vm.runInThisContext(`(() => {${src}\n;return { G, game, PARTS, PRESETS, FOES, FEATS, PLACES, START_PARTS, MOON, newSave, WX, WY, WD, taken, foot, modK, hurt, stat, norm, encodeBP, decodeBP, cleanBP, surfaceY, density, dig, fill, node, makeBody, toWorld, stepWorld, placePos, isWater, get S() { return S; } }; })()`);
const { G, game, PARTS, PRESETS, FOES, FEATS, PLACES } = T;
const ok = (name, c, info = '') => { console.log((c ? 'ok   ' : 'FAIL ') + name, info); if (!c) process.exitCode = 1; };
function start(bp, x = 0, y = null, creative = true) { const s = T.newSave(creative); s.seed = 7; s.bp = bp; s.x = x * T.WX; s.y = y === null ? null : y * (y > 0 ? T.WD : T.WY); /* positions are in old map units, stretched like the world */ game.start(s); if (creative) G.god = false; return G.me; }
function run(sec, ctrl = {}, each) { for (let i = 0; i < sec * 60; i++) { Object.assign(G.me.ctrl, ctrl); game.update(1 / 60); if (each) each(); } return G.me; }
const f = n => Math.round(n * 10) / 10;

// Data: every unlockable part is reachable exactly once, every design is valid
const given = [...T.START_PARTS, ...FEATS.flatMap(x => x.gives || [])], real = Object.keys(PARTS).filter(k => !PARTS[k].legacy);
ok('every part can be unlocked once', given.length === real.length && new Set(given).size === given.length, real.filter(p => !given.includes(p)).join());
for (const [n, bp] of Object.entries(PRESETS)) { let k = 0; try { k = T.cleanBP(bp).length; } catch (e) { k = e.message; } ok('preset ' + n, k === bp.length, `${k}/${bp.length} parts`); }
for (const [n, x] of Object.entries(FOES)) { let k = 0; try { k = T.cleanBP(x.bp).length; } catch (e) { k = e.message; } ok('foe ' + n, k === x.bp.length, `${k}/${x.bp.length}`); }
assert.deepStrictEqual(T.decodeBP(T.encodeBP(PRESETS.Bomber)), PRESETS.Bomber);
for (const bad of ['', 'x', 'TW1.e30=', 'TW1.' + btoa('[[0,0,0,9,0,0]]'), 'TW1.' + btoa('[[1,0,1,0,0,0]]'), 'TW1.' + btoa('[[0,0,0,0,0,0],[0,0,1,0,0,0]]'), 'TW1.' + btoa('[null]')]) assert.throws(() => T.decodeBP(bad));
ok('blueprint codes round-trip and reject junk', true);

let me = start(PRESETS.Runabout); run(3); ok('car rests on its wheels', Math.abs(me.vx) < .3 && Math.abs(me.vy) < .3 && Math.abs(me.a) < .2 && me.parts.length === PRESETS.Runabout.length, `v ${f(me.vx)},${f(me.vy)} a ${f(me.a)}`);
run(10, { x: 1 }); ok('car drives', me.x > 80 && me.parts.length === PRESETS.Runabout.length, `x ${f(me.x)} parts ${me.parts.length}`);
for (const [x, d] of [[-60, -1], [-300, -1], [1120, 1]]) { me = start(PRESETS.Runabout, x); const x0 = me.x; run(12, { x: d }); ok(`car crosses country from ${x * T.WX}`, Math.abs(me.x - x0) > 60 && T.S.st.deaths === 0, `went ${f(me.x - x0)} parts ${me.parts.length}`); }

me = start(PRESETS.Mole, -230, 12); const m0 = T.S.st.mined; run(12, { x: .4, fire: true }); ok('firing does not dig', T.S.st.mined === m0); run(12, { x: .4, fire: false, drill: true }); ok('mole digs ore', T.S.st.mined > m0, `mined ${T.S.st.mined} at ${f(me.x)},${f(me.y)}`);
me = start(PRESETS.Tugboat, 450, -1); run(5); const by = me.y; run(10, { x: 1 }); ok('boat floats and sails', me.wet > 0 && Math.abs(me.a) < .4 && me.x > 480 * T.WX && Math.abs(me.y - by) < 2, `x ${f(me.x)} y ${f(me.y)} a ${f(me.a)}`);
me = start(PRESETS.Skylark); let hi = 0; run(6, { x: 1 }); run(8, { x: 1 }, () => { G.me.ctrl.r = G.me.a > -.35 ? -1 : 0; hi = Math.max(hi, -G.me.y); }); ok('plane flies', hi > 35, `top ${f(hi)} x ${f(me.x)} v ${f(Math.hypot(me.vx, me.vy))}`);
me = start(PRESETS.Balloonist); run(15, { y: -1 }); ok('balloon rises', me.y < -60 && Math.abs(me.a) < .5, `alt ${f(-me.y)}`); const ba = me.y; run(8, { y: 1 }); ok('balloon sinks on S', me.vy > 0, `v ${f(me.vy)}`);
me = start(PRESETS.Hopper); run(2); const hy = me.y; let top = 0; run(3, { y: -1 }, () => top = Math.max(top, hy - G.me.y)); ok('hopper hops', top > 2.5 && me.core, `${f(top)} m`);
me = start(PRESETS.Moonshot); const moonTop = -T.MOON.y - T.MOON.r - 5; let t = 0; run(120, { y: -1 }, () => { G.me.ctrl.r = Math.abs(G.me.a) > .05 ? -Math.sign(G.me.a) : 0; if (-G.me.y < moonTop) t += 1 / 60; }); /* steer upright with Q / E, as a player would */ ok('rocket reaches the moon\'s height', -me.y > moonTop, `alt ${f(-me.y)} after ${f(t)} s, e ${f(me.e)}`);
me = start(PRESETS.Bomber, 0, -60); run(1, { x: 1 }); me.ctrl.keys.k1 = true; run(.2); const n = G.bodies.length; me.ctrl.keys.k1 = false; run(6); ok('bombs drop', n >= 2 && me.core, `bodies ${n}`);

// Falling hard breaks things into separate pieces
me = start(PRESETS['War wagon'], 0, -90); const full = me.parts.length; run(10); ok('a long fall hurts', G.me.parts.length < full || T.S.st.deaths > 0, `${G.me.parts.length}/${full}`);

// Structures: an anchored piece stays and is saved
const base = [{ x: 0, y: 0, id: 'core', rot: 0, col: 0, trig: 'auto' }, { x: 0, y: 1, id: 'decoupler', rot: 1, col: 0, trig: 'k1' }, { x: 0, y: 2, id: 'anchor', rot: 0, col: 0, trig: 'auto' }, { x: 1, y: 2, id: 'gun', rot: 0, col: 0, trig: 'auto' }];
me = start(base); run(1); me.ctrl.keys.k1 = true; run(.1); me.ctrl.keys.k1 = false; run(1); const fixed = G.bodies.find(b => b.fixed), wasAt = fixed && fixed.y; run(1); ok('anchored base stays', fixed && fixed.y === wasAt && JSON.parse(JSON.stringify(game.snapshot())).bases.length === 1);
const foe = game.spawn('buzzer', fixed.x + 15, fixed.y - 8); me.y -= 200; G.god = true; run(12, {}, () => { me.y = -200; me.vy = 0; foe.x = foe.gone ? foe.x : fixed.x + 15; foe.y = foe.gone ? foe.y : fixed.y - 8; foe.vx = foe.vy = 0; }); ok('base turret defends itself', foe.parts.length < FOES.buzzer.bp.length || !foe.core, `${foe.parts.length}`);

// Terrain: dig then fill
start(PRESETS.Runabout); const gy = T.surfaceY(40) + 5; T.dig(40, gy, 4); const dug = T.density(40, gy); T.fill(40, gy, 3); ok('dig and fill', dug < 0 && T.density(40, gy) > 0);

// Fights: each foe survives its own spawn, approaches and can be killed
for (const k in FOES) {
  const ai = FOES[k].ai, x = ai === 'boat' ? 500 : 1160, y = k === 'sentinel' || k === 'keeper' ? -1200 : ai === 'boat' ? -1 : null;
  me = start(ai === 'boat' ? PRESETS.Tugboat : PRESETS['War wagon'], x, y, true); G.god = true; run(1);
  const e = game.spawn(k, me.x + 40, ai === 'fly' ? me.y - 15 : me.y - 2), n0 = e.parts.length; run(8); const d = Math.hypot(e.x - me.x, e.y - me.y), alive = !!e.core, shots = e.parts.length;
  run(50, { fire: true }, () => { G.me.ctrl.tx = e.x; G.me.ctrl.ty = e.y - 1; });
  ok(`fight ${k}`, d < 60 && alive && Number.isFinite(e.x), `dist ${f(d)}, after 8 s ${shots}/${n0}, after 58 s ${e.core ? e.parts.length : 'dead'}`);
}
ok('every flying foe has flying parts', Object.values(FOES).every(x => x.ai !== 'fly' || x.bp.some(p => PARTS[p.id].thrust || PARTS[p.id].lift || p.id === 'wing' || p.id === 'hover')));
// A flyer that loses all its propellers falls instead of hovering
me = start(PRESETS['War wagon'], 1160, null, true); G.god = true; run(1); const bz = game.spawn('buzzer', me.x + 30, me.y - 25); run(1); bz.parts = bz.parts.filter(p => p.id !== 'prop'); const by0 = bz.y; run(3); ok('wingless flyer falls', bz.y > me.y - 5, `ended ${f(me.y - bz.y)} m above you`);
// New parts: scattergun fans pellets, warp jumps through rock, saw shreds, foam floats and lead sinks
const P0 = (id, x, y, rot = 0, trig = 'auto') => ({ x, y, id, rot, col: 0, trig });
me = start([P0('core', 0, 0), P0('scatter', 1, 0), P0('wheel', -1, 1), P0('wheel', 1, 1), P0('steel', -1, 0), P0('steel', 0, 1)]); run(1); G.shots = []; run(.05, { fire: true, tx: me.x + 20, ty: me.y }); ok('scattergun fires pellets', G.shots.filter(x => x.k === 'scatter').length === 7, `${G.shots.length}`);
me = start([P0('core', 0, 0), P0('warp', 1, 0, 0, 'k3')], -230, 20); run(.6); const wx = me.x, rock = T.density(me.x + 7, me.y) > 0; T.dig(me.x + 14.5, me.y, 3); me.ctrl.keys.k3 = true; run(.1); me.ctrl.keys.k3 = false; ok('warp jumps through rock', rock && Math.abs(me.x - wx - 14) < 2, `moved ${f(me.x - wx)}`);
me = start([P0('core', 0, 0), P0('saw', 1, 0), P0('wheel', -1, 1), P0('wheel', 0, 1)]); G.god = true; run(1); const foeHp = () => G.bodies.filter(o => o.team === 1).reduce((n, o) => n + o.parts.reduce((m, q) => m + q.hp, 0), 0); game.spawn('crawler', me.x + 4.5, me.y); const sh = foeHp(); run(3, { x: 1 }); ok('saw shreds', foeHp() < sh - 60, `${f(sh)} -> ${f(foeHp())}`);
const raft = id => [P0('core', 0, 0), ...[-2, -1, 1, 2].map(x => P0(id, x, 0)), ...[-2, -1, 0, 1, 2].map(x => P0(id, x, 1))];
me = start(raft('foam'), 450, -2); run(6); const fy = me.y; me = start(raft('lead'), 450, -2); run(6); ok('foam floats, lead sinks', fy < 1 && me.y > fy + 3, `foam ${f(fy)} lead ${f(me.y)}`);
// Shields soak up a fixed amount, then drop and let shots through
me = start([P0('core', 0, 0), P0('shield', 1, 0, 0, 'always'), P0('reactor', -1, 0), P0('wheel', -1, 1), P0('wheel', 1, 1), P0('steel', 0, 1)]); run(1); const shp = me.parts.find(q => q.id === 'shield');
const volley = () => G.shots.push({ x: me.x + 8, y: me.y - .3, vx: -60, vy: 0, team: 1, dmg: 40, k: 'gun', t: 1 }); let held = 0; for (let i = 0; i < 12 && !(shp.down > 0); i++) { const c0 = me.core.hp; volley(); run(.2); if (i < 5 && me.core.hp === c0) held++; } ok('shield holds then breaks', held === 5 && shp.down > 0, `held ${held}, pool ${f(shp.sp)}, down ${f(shp.down || 0)}`);
const hpSum = () => me.parts.reduce((n, q) => n + q.hp, 0), hp0 = hpSum(); volley(); run(.3); ok('broken shield lets shots through', hpSum() < hp0); run(6); ok('shield comes back', me.parts.includes(shp) && !(shp.down > 0) && shp.sp > 0, `down ${f(shp.down || 0)}`);
// Big weapons: whole squares only, hits on any cell go to the weapon, and they fire
const big = (id, x, y, n) => T.foot(x, y, n).map(([a, b], i) => i ? P0('mount', a, b) : { ...P0(id, a, b), s: n });
const hc = [P0('core', 0, 0), P0('steel', 0, 1), P0('wheel', -1, 1), P0('wheel', 3, 2), P0('steel', 1, 2), ...big('cannon', 1, 0, 2), P0('steel', 2, 2)];
const oldCode = T.encodeBP(hc.map(p => p.s ? { ...p, id: 'hcannon', s: undefined } : p)), fromOld = T.decodeBP(oldCode).find(p => p.x === 1 && p.y === 0);
ok('old codes with a Heavy cannon load as a size 2 cannon', fromOld.id === 'cannon' && fromOld.s === 2, JSON.stringify(fromOld));
ok('big weapon survives a blueprint code', T.decodeBP(T.encodeBP(hc)).length === hc.length);
ok('a big weapon missing a mount is dropped', !T.cleanBP(hc.filter(p => !(p.id === 'mount' && p.x === 2 && p.y === 1))).some(p => p.s || p.id === 'mount'));
me = start(hc); run(1); const hcp = me.parts.find(q => q.s === 2), mt = me.parts.find(q => q.id === 'mount'); T.hurt(me, mt, 100); ok('hits on a mount go to the big weapon', hcp.hp === T.stat('cannon', 2).hp - 100 && mt.hp === PARTS.mount.hp);
G.shots = []; run(.1, { fire: true, tx: me.x + 30, ty: me.y - 5 }); ok('heavy cannon fires an arcing shell', G.shots.some(x => x.k === 'cannon' && x.size === 2 && x.arc && x.blast > PARTS.cannon.blast));
T.hurt(me, hcp, 1e4); run(.1); ok('a wrecked big weapon takes its mounts with it', !G.me.parts.some(q => q.id === 'mount' || q.s > 1));
me = start([P0('core', 0, 0), P0('reactor', -1, 0), P0('wheel', -1, 1), P0('wheel', 3, 3), P0('steel', 0, 1), P0('steel', 3, 2), ...big('coil', 1, -1, 3)], 1160); G.god = true; run(1);
const wall = game.spawn('tank', me.x + 30, me.y - 1); wall.vx = 0; const tank0 = foeHp(); G.me.parts.find(q => q.id === 'coil').cd = 0; run(.05, { fire: true, tx: wall.x, ty: wall.y }); ok('railgun hits several parts at once', foeHp() < tank0 - 2 * T.stat('coil', 3).dmg, `${f(tank0)} -> ${f(foeHp())}`);
// Modifiers change the weapons they touch, and stack with less each time
const gunWith = (...mods) => { me = start([P0('core', 0, 0), P0('reactor', -1, 0), P0('wheel', -1, 1), P0('wheel', 1, 1), P0('steel', 0, 1), P0('gun', 1, 0), ...mods.map((m, i) => P0(m, ...[[1, -1], [2, 0]][i]))]); run(.5); G.shots = []; G.me.parts.find(q => q.id === 'gun').cd = 0; run(1 / 60, { fire: true, tx: me.x + 30, ty: me.y }); return G.shots.find(x => x.k === 'gun'); };
const plain = gunWith(), barreled = gunWith('barrel'), boomy = gunWith('boom'), piercing = gunWith('pierce'), fast = gunWith('accel'), heavy = gunWith('heavy'), wide = gunWith('boom', 'charge');
ok('barrel adds range', barreled.t > plain.t * 1.3);
ok('accelerator speeds shots up', Math.hypot(fast.vx, fast.vy) > Math.hypot(plain.vx, plain.vy) * 1.4);
ok('heavy rounds hit harder', heavy.dmg > plain.dmg * 1.3);
ok('blast charge widens blasts', wide.blast > boomy.blast * 1.3);
ok('explosive rounds burst', !plain.blast && boomy.blast > 1 && boomy.dmg < plain.dmg);
ok('piercing rounds pierce', piercing.pierce === 1 && !plain.pierce);
me = start([P0('core', 0, 0), P0('gun', 1, 0), P0('loader', 2, 0), P0('loader', 1, -1), P0('loader', 1, 1), P0('steel', 0, 1)]); run(.1); ok('modifiers stack with less each time', G.me.parts.find(q => q.id === 'gun').mods.loader === 3 && T.modK(3) === 1.75);
me = start(PRESETS.Runabout, 1160); G.god = true; run(.5); const tk = game.spawn('tank', me.x + 40, me.y - 2); tk.vx = tk.vy = 0; run(.05); const hurtCount = () => tk.parts.filter(q => q.hp < PARTS[q.id].hp * (1 + .5 * (T.S.heat || 0))).length;
G.shots.push({ x: tk.x - 12, y: tk.y, vx: 70, vy: 0, team: 0, dmg: 5, pierce: 1, k: 'gun', t: 1 }); run(.3); ok('a piercing shot damages two parts', hurtCount() >= 2, `${hurtCount()}`);
// Every weapon comes in three sizes, and bigger is stronger per shot
for (const b of ['gun', 'cannon', 'laser', 'missile', 'scatter', 'saw', 'coil', 'tnt']) { const st = [1, 2, 3, 4, 5].map(z => T.stat(b, z)); ok('every size of ' + b + ' hits harder', st.every((P, i) => !i || P.dmg > st[i - 1].dmg && P.hp > st[i - 1].hp)); }
ok('big engines, balloons, batteries and wheels scale', T.stat('thruster', 3).thrust === PARTS.thruster.thrust * 9 && T.stat('balloon', 2).lift === PARTS.balloon.lift * 4 && T.stat('battery', 2).cap === PARTS.battery.cap * 4 && T.stat('wheel', 2).r === PARTS.wheel.r * 2);
ok('a big missile rack fires big missiles', T.stat('missile', 5).blast > PARTS.missile.blast * 3 && T.stat('missile', 5).dmg > PARTS.missile.dmg * 40);
me = start([P0('core', 0, 0), P0('reactor', -1, 0), P0('wheel', -1, 1), P0('wheel', 3, 2), P0('steel', 0, 1), P0('steel', 1, 2), ...big('saw', 1, -1, 3)], 1160); G.god = true; run(1); const sw3 = T.toWorld(me, 2, 0); game.spawn('crawler', sw3[0] + 4.2, sw3[1]); const g0 = foeHp(); run(3, { x: 1 }); ok('a grinder shreds', foeHp() < g0 - 60, `${f(g0)} -> ${f(foeHp())}`);
// Engines answer to the screen, not the machine: upside down, W still climbs and D still goes right
const pod = [P0('core', 0, 0), ...[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => P0('steel', x, y)), P0('thruster', -1, -1, 3), P0('thruster', 1, -1, 3), P0('thruster', -1, 1, 1), P0('thruster', 1, 1, 1), P0('thruster', 2, 0, 0), P0('thruster', -2, 0, 2)];
me = start(pod, 0, -120); G.god = true; me.level = false; me.a = Math.PI; let y0 = me.y; run(1, { y: -1 }, () => { G.me.a = Math.PI; G.me.w = 0; }); ok('upside down, W still climbs', me.y < y0 - 3, `moved ${f(y0 - me.y)} up`);
me.a = Math.PI / 2; const x0 = me.x; run(1, { x: 1, y: 0 }, () => { G.me.a = Math.PI / 2; G.me.w = 0; }); ok('on its side, D still goes right', me.x > x0 + 3, `moved ${f(me.x - x0)}`);
// Places can be reached: not buried, and the rock around them is open
for (const p of PLACES) { const [x, y] = T.placePos(p); ok('place ' + p.id, T.density(x, y - 2) < 0, `density ${f(T.density(x, y - 2))} below ${f(T.density(x, y + 3))}`); }
// Claiming: a boss place needs its boss beaten first
me = start(PRESETS.Runabout, 650, null, false); G.god = true; run(1); ok('boss appears and blocks the crate', G.bodies.some(b => b.boss === 'isle') && !T.S.places.isle); T.S.best.isle = 1; run(2); T.S.x = 660 * T.WX; me.x = 660 * T.WX; run(1); ok('crate opens after', !!T.S.places.isle && T.S.done.includes('isle'));
// Heat: once everything is taken, raising it reseals crates behind tougher bosses but keeps travel
for (const p of PLACES) T.S.places[p.id] = T.S.best[p.id] = 1; T.S.won = true; game.heatUp(); ok('heat reseals crates', T.S.heat === 1 && !!T.S.places.isle && T.taken(PLACES[0]) && !PLACES.slice(1).some(T.taken));
me = G.me; me.x = 650 * T.WX; G.bodies = G.bodies.filter(b => !b.boss); game.bossUp = {}; run(1); const hb = G.bodies.find(b => b.boss === 'isle'); ok('heated boss is tougher', hb && hb.hot > 1 && hb.core.hp > PARTS.core.hp, hb ? `hot ${hb.hot} hp ${hb.core?.hp}` : `none; me ${f(me.x)},${f(me.y)} core ${!!me.core}`);
ok('a copy of your machine joins heated boss fights', G.bodies.some(o => o.mirror && o.parts.length === T.S.bp.length));
// Long random soak for crashes and NaN
me = start(PRESETS['War wagon'], 300, null, false); run(60, {}, () => { const c = G.me.ctrl; if (Math.random() < .03) Object.assign(c, { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, r: Math.random() * 2 - 1, fire: Math.random() < .5, hook: Math.random() < .3, tx: G.me.x + Math.random() * 40 - 20, ty: G.me.y - 10 }); assert(G.bodies.every(b => Number.isFinite(b.x + b.y + b.a + b.vx))); }); ok('soak', true);
// Speed
me = start(PRESETS['War wagon'], 1160); for (let i = 0; i < 3; i++) game.spawn('gunship', me.x + 20 + i * 12, me.y - 20); const t0 = process.hrtime.bigint(); run(5, { fire: true }); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 300; ok('fast enough', ms < 8, `${f(ms)} ms per frame`);

// Build screen: big parts centre on the pointer and only fit where their whole square is free (build.js, with a stand-in page)
{
  globalThis.document = { getElementById: () => ({ style: {}, classList: { toggle() {} }, querySelectorAll: () => [] }), querySelectorAll: () => [] };
  const B = vm.runInThisContext(`(() => { var W = 1200, H = 800, cam = { zoom: 1 }; const say = () => {};\n${src}\n${fs.readFileSync(path.join(__dirname, 'src', 'build.js'), 'utf8')}\n;S = newSave(true); return { ed, cellAt, cellScreen, put, fits, placing }; })()`);
  B.ed.bp = [{ x: 0, y: 0, id: 'core', rot: 0, col: 0, trig: 'auto' }, { x: 1, y: 0, id: 'steel', rot: 0, col: 0, trig: 'auto' }]; B.ed.tool = 'place';
  const centred = [1, 2, 3, 5].every(z => { const i = z - 1; B.ed.id = 'gun'; B.ed.size = z; const [sx, sy] = B.cellScreen(3 + i / 2, i / 2); const [x, y] = B.cellAt(sx, sy, B.placing()); return x === 3 && y === 0; });
  B.ed.size = 3; ok('big parts centre on the pointer', centred);
  ok('big parts fit only on a free square touching the machine', B.fits(2, -1, 3) && !B.fits(1, -1, 3) && !B.fits(5, 5, 3) && B.put(2, -1) && B.ed.bp.filter(p => p.id === 'mount').length === 8 && B.ed.bp.some(p => p.id === 'gun' && p.s === 3) && !B.put(3, 0));
}
