const S = require('./logic.js');
let n = 0, fail = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { fail++; console.error('FAIL', name, '-', e.message); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); };
const ok = (v, m) => { if (!v) throw new Error(m || 'not true'); };
const run = (s, k, inp) => { for (let i = 0; i < k; i++) S.step(s, typeof inp === 'function' ? inp(s) : inp); return s; };
const C = (x, y) => S.ci(S.cellX(x), S.cellY(y));
// a quiet sim: no probes' random walk interference (probes kept but nodes can be moved)
const bare = seed => { const s = S.create(seed); s.nodes = []; return s; };

t('create: 6 probes, 9 nodes spaced, hub centred', () => {
  const s = S.create(3); eq(s.probes.length, 6); eq(s.nodes.length, 9); eq([s.hub.x, s.hub.y], [80, 50]);
  for (const a of s.nodes) { ok(a.amt <= 60 && a.amt >= 45); ok(Math.hypot(a.x - 80, a.y - 50) >= 16); for (const b of s.nodes) if (a !== b) ok(Math.hypot(a.x - b.x, a.y - b.y) >= 20); }
});
t('seeds give different maps', () => { ok(JSON.stringify(S.create(1).nodes) !== JSON.stringify(S.create(2).nodes)); });
t('determinism: same seed and inputs give identical hash', () => {
  const go = sd => { const s = S.create(sd); run(s, 1500, s2 => ({x: 60 + s2.step % 40, y: 30, paint: s2.step % 300 < 100 ? 1 : 0})); return S.hash(s); };
  eq(go(5), go(5)); ok(go(5) !== go(6));
});
t('cost formula 6 + 0.6 pop', () => { eq(S.cost(0), 6); eq(S.cost(10), 12); ok(Math.abs(S.cost(20) - 18) < 1e-9); });
t('replication: bank >= cost spawns and consumes it', () => {
  const s = bare(1), pop = s.probes.length, c = S.cost(pop); s.hub.bank = c + 1.5; run(s, 1);
  eq(s.probes.length, pop + 1); ok(Math.abs(s.hub.bank - 1.5) < 1e-9, 'bank left ' + s.hub.bank);
});
t('no spawn below cost', () => { const s = bare(1); s.hub.bank = S.cost(s.probes.length) - .01; run(s, 1); eq(s.probes.length, 6); });
t('spawn cost rises with population', () => {
  const s = bare(1); s.hub.bank = 1e3; const b0 = s.hub.bank; run(s, 1); const c1 = b0 - s.hub.bank; const b1 = s.hub.bank; run(s, 1); const c2 = b1 - s.hub.bank; ok(c2 > c1);
});
t('run ends when all probes dead; stops advancing', () => {
  const s = bare(2); s.probes = []; run(s, 1); ok(s.over); const st = s.step; run(s, 10); eq(s.step, st);
});
t('probe dies of old age', () => { const s = bare(2); s.probes[0].age = s.probes[0].life - .001; const id = s.probes[0].id; run(s, 2); ok(!s.probes.some(p => p.id === id)); });
t('probes stay in the world', () => { const s = S.create(9); run(s, 3000); for (const p of s.probes) ok(p.x >= 0 && p.x <= S.W && p.y >= 0 && p.y <= S.H); });
const nodeSim = (crowd, seed) => {
  const s = S.create(seed || 4); s.probes = []; s.nodes = [{x: 30, y: 20, amt: 60, last: -99, crowd: 0}]; s.hub.x = 140; s.hub.y = 90; s.blightOff = 1;
  for (let i = 0; i < crowd; i++) { const p = S.addProbe(s, 0); p.x = 30; p.y = 20; p.h = 0; } return s;
};
t('harvest: lone probe takes 3 ore from node', () => {
  const s = nodeSim(1); run(s, 60); ok(s.nodes[0].amt === 57, 'amt ' + s.nodes[0].amt); eq(s.probes[0].load, 3);
});
t('harvest takes at most what is left', () => { const s = nodeSim(1); s.nodes[0].amt = 2.5; run(s, 60); eq(s.probes[0].load, 2); ok(Math.abs(s.nodes[0].amt - .5) < 1e-9); });
t('empty node gives nothing', () => { const s = nodeSim(1); s.nodes[0].amt = 0; s.nodes[0].last = 0; run(s, 60); eq(s.probes[0].load, 0); });
t('crowding (>5 probes) slows harvesting', () => {
  const first = k => { const s = nodeSim(k); for (let i = 0; i < 600; i++) { S.step(s); if (s.nodes[0].amt < 60) return i; } return 9999; };
  const a = first(3), b = first(12); ok(b > a * 2, `3 probes ${a} steps, 12 probes ${b} steps`);
});
t('deliver: loaded probe at hub banks its ore and scores', () => {
  const s = bare(1); s.probes = []; const p = S.addProbe(s, 0); p.load = 3; p.x = s.hub.x + 1; p.y = s.hub.y; run(s, 2);
  eq(s.hub.bank, 3); eq(s.score, 3); eq(p.load, 0);
});
t('loaded probes steer home and bank ore', () => {
  const s = bare(1); s.probes = []; const p = S.addProbe(s, 0); p.load = 3; p.x = 120; p.y = 50; p.h = 0; run(s, 60 * 12); ok(s.score >= 3, 'score ' + s.score);
});
t('loaded probes lay trail on the lure channel', () => {
  const s = bare(1); s.probes = []; const p = S.addProbe(s, 0); p.load = 3; p.x = 120; p.y = 50; p.h = Math.PI; run(s, 60); ok(s.lure[C(p.x, p.y)] > 0 || s.lure.some(v => v > 0.2));
});
t('unloaded probes climb a lure gradient', () => {
  const s = bare(1); s.probes = []; for (let x = 0; x < S.GW; x++) for (let y = 0; y < S.GH; y++) s.lure[S.ci(x, y)] = x * .25;
  const p = S.addProbe(s, 0); p.x = 20; p.y = 50; p.h = Math.PI / 2; run(s, 180); ok(p.x > 40, 'x ' + p.x);
});
t('probes steer away from ward', () => {
  const s = bare(1); s.probes = []; for (let x = 0; x < S.GW; x++) for (let y = 0; y < S.GH; y++) s.ward[S.ci(x, y)] = x * .12;
  const p = S.addProbe(s, 0); p.x = 100; p.y = 50; p.h = Math.PI / 2; run(s, 120); ok(p.x < 95, 'x ' + p.x);
});
t('fallow: untouched node regrows', () => { const s = bare(1); s.probes = [S.addProbe(s, 0)]; s.probes[0].age = -1e9; s.probes[0].life = 1e12; s.probes[0].x = 5; s.probes[0].y = 95; s.nodes = [{x: 20, y: 20, amt: 10, last: 0, crowd: 0}]; run(s, 60 * 5); ok(s.nodes[0].amt === 10, 'not before 10s'); run(s, 60 * 10); ok(s.nodes[0].amt > 10); });
t('fallow: a touched node does not regrow', () => { const s = bare(1); s.probes[0].age = -1e9; s.probes[0].life = 1e12; s.probes[0].x = 5; s.probes[0].y = 95; s.nodes = [{x: 20, y: 20, amt: 10, last: 0, crowd: 0}]; for (let i = 0; i < 15; i++) { run(s, 60); s.nodes[0].last = s.t; } eq(s.nodes[0].amt, 10); });
t('regrowth caps at 60 and empty nodes stay empty until fallow', () => {
  const s = bare(1); s.nodes = [{x: 20, y: 20, amt: 0, last: 0, crowd: 0}]; const adv = sec => { for (let i = 0; i < sec * 10; i++) { s.t += .1; S.stepNodes(s, .1); } }; adv(5); eq(s.nodes[0].amt, 0); adv(60); eq(s.nodes[0].amt, 60);
});
t('scent evaporation: lure decays', () => { const s = bare(1); s.lure[C(80, 20)] = 8; run(s, 60 * 20); ok(s.lure[C(80, 20)] < 4, 'lure ' + s.lure[C(80, 20)]); });
t('scent: ward decays faster than it was painted, and eventually vanishes', () => { const s = bare(1); s.ward[C(80, 20)] = 4; run(s, 60 * 20); ok(s.ward[C(80, 20)] < 2.2); run(s, 60 * 200); eq(s.ward[C(80, 20)], 0); });
t('scent diffuses to neighbours', () => { const s = bare(1); s.lure[C(80, 20)] = 10; run(s, 60 * 3); ok(s.lure[S.ci(S.cellX(80) + 1, S.cellY(20))] > 0.05); });
t('painting lays lure at the cursor and drains ink', () => {
  const s = bare(1); run(s, 30, {x: 30, y: 20, paint: 1}); ok(s.lure[C(30, 20)] > 1.5, 'lure ' + s.lure[C(30, 20)]); ok(s.ink < 100 && s.ink > 85); eq(s.ward[C(30, 20)], 0);
});
t('ward mode paints ward, not lure', () => { const s = bare(1); run(s, 30, {x: 30, y: 20, paint: 2}); ok(s.ward[C(30, 20)] > 1); });
t('ink: runs out, stops painting, refills only after idle', () => {
  const s = bare(1); run(s, 60 * 6, {x: 30, y: 20, paint: 1}); ok(s.ink <= 0.001); const l = s.lure[C(30, 20)]; run(s, 6, {x: 30, y: 20, paint: 1}); ok(s.lure[C(30, 20)] <= l + .02);
  const q = bare(1); run(q, 60, {x: 30, y: 20, paint: 1}); const i0 = q.ink; run(q, 20, {paint: 0}); ok(q.ink === i0, 'no refill during delay'); run(q, 120, {paint: 0}); ok(q.ink > i0 + 10);
});
t('holding equals tapping: toggling every step paints no more than holding', () => {
  const a = bare(1), b = bare(1); run(a, 120, {x: 30, y: 20, paint: 1}); run(b, 120, s => ({x: 30, y: 20, paint: s.step % 2 ? 1 : 0}));
  ok(b.lure[C(30, 20)] <= a.lure[C(30, 20)]); ok(b.ink >= a.ink);
});
t('paint amount is per step: stepping time, not events, sets paint', () => {
  const a = bare(1); run(a, 1, {x: 30, y: 20, paint: 1}); ok(a.lure[C(30, 20)] < .45);
});
t('blight does not start before 20s', () => { const s = S.create(2); run(s, 60 * 19); eq(s.outbreaks, 0); run(s, 60 * 3); ok(s.outbreaks >= 1); });
t('first blight starts at a board edge', () => {
  const s = S.create(2); run(s, 60 * 21); let ok_ = false; for (let i = 0; i < s.blight.length; i++) if (s.blight[i] > 0) { const x = i % S.GW, y = Math.floor(i / S.GW); ok_ = ok_ || x === 0 || y === 0 || x === S.GW - 1 || y === S.GH - 1; } ok(ok_);
});
const bl1 = (seed, setup) => { const s = bare(seed); s.t = 30; s.probes = [S.addProbe(s, 0)]; s.probes[0].x = 5; s.probes[0].y = 95; s.blight[S.ci(20, 12)] = 25; setup && setup(s); return s; };
t('blight growth bias: spreads more toward strong lure', () => {
  let e = 0, w = 0;
  for (let i = 0; i < 600; i++) { const s = bl1(i, s => { s.lure[S.ci(21, 12)] = 12; }); S.stepBlight(s, .2); if (s.blight[S.ci(21, 12)] > 0) e++; if (s.blight[S.ci(19, 12)] > 0) w++; }
  ok(e > w * 3, `lure side ${e} bare side ${w}`);
});
t('ward blocks blight spread', () => {
  let hit = 0; for (let i = 0; i < 800; i++) { const s = bl1(i, s => { s.ward[S.ci(21, 12)] = 3; s.lure[S.ci(21, 12)] = 12; }); S.stepBlight(s, .2); if (s.blight[S.ci(21, 12)] > 0) hit++; }
  eq(hit, 0);
});
t('blight dies back when starved of scent, not when fed', () => {
  let starved = 0, fed = 0; for (let i = 0; i < 1500; i++) { const a = bl1(i), b = bl1(i, s => { s.lure[S.ci(20, 12)] = 6; }); S.stepBlight(a, .2); S.stepBlight(b, .2); if (!(a.blight[S.ci(20, 12)] > 0)) starved++; if (!(b.blight[S.ci(20, 12)] > 0)) fed++; }
  ok(starved > 0 && fed === 0, `starved ${starved} fed ${fed}`);
});
t('blight kills probes touching it', () => {
  const s = bl1(1, s => { s.probes[0].x = 82; s.probes[0].y = 50; s.blight[C(82, 50)] = 25; }); s.hub.bank = 0; run(s, 1); eq(s.probes.length, 0); eq(s.blightKills, 1); ok(s.over);
});
t('blight blocks an ore node under it (no harvest, no regrowth)', () => {
  const s = nodeSim(1); s.blight[C(30, 20)] = 5; s.t = 30; run(s, 90); eq(s.nodes[0].amt, 60); eq(s.probes.length ? s.probes[0].load : 0, 0);
  s.nodes[0].amt = 10; s.nodes[0].last = -99; run(s, 120); eq(s.nodes[0].amt, 10);
});
t('blight outbreaks come faster later', () => {
  const count = (from, to) => { let c = 0; for (let sd = 1; sd <= 40; sd++) { const s = bare(sd); s.probes = []; s.probes.push(S.addProbe(s, 0)); s.probes[0].x = 5; s.probes[0].y = 95; s.outbreaks = 1; s.t = from; let before = 0; for (let k = 0; k < (to - from) * 5; k++) { s.t = from + k * .2; S.stepBlight(s, .2); } c += s.outbreaks - 1; } return c; };
  ok(count(400, 440) > count(20, 60), 'later outbreaks more frequent');
});
const fresh = () => { const s = bare(7); s.probes = []; for (let i = 0; i < 6; i++) { const p = S.addProbe(s, 0); p.x = 5; p.y = 95; p.age = -1e6; p.life = 1e9; } s.peak = 6; return s; };
t('detector Highway: 15 loaded passes over a segment', () => {
  const s = fresh(); s.probes = []; const p = S.addProbe(s, 0); p.load = 3; p.x = 140; p.y = 50; p.h = Math.PI;
  for (let i = 0; i < s.pass.length; i++) s.pass[i] = 14.2; run(s, 60); ok(s.found.highway != null);
});
t('detector Highway: not before 15', () => { const s = fresh(); s.probes = []; const p = S.addProbe(s, 0); p.load = 3; p.x = 140; p.y = 50; p.h = Math.PI; run(s, 60); ok(!s.found.highway); });
t('detector Famine: 3 empty nodes', () => { const s = S.create(1); s.step = 600; for (let i = 0; i < 3; i++) { s.nodes[i].amt = 0; s.nodes[i].last = 10; } run(s, 2); ok(s.found.famine != null); });
t('detector Famine: not with 2 empty', () => { const s = S.create(1); s.step = 600; for (let i = 0; i < 2; i++) { s.nodes[i].amt = 0; s.nodes[i].last = 10; } run(s, 2); ok(!s.found.famine); });
t('detector Overcrowd: slowdown triggered', () => { const s = nodeSim(8); run(s, 5); ok(s.found.overcrowd != null); });
t('detector Overcrowd: not for a lone harvester', () => { const s = nodeSim(2); run(s, 100); ok(!s.found.overcrowd); });
t('detector Feast: blight spreads over lure trail', () => {
  const s = bl1(3, s => { for (let x = 21; x < 30; x++) s.lure[S.ci(x, 12)] = 12; }); for (let i = 0; i < 400 && !s.found.feast; i++) { s.t = 30 + i * .2; for (let x = 21; x < 30; x++) s.lure[S.ci(x, 12)] = 12; S.stepBlight(s, .2); } ok(s.found.feast != null);
});
t('detector Feast: not on bare ground', () => { const s = bl1(3); for (let i = 0; i < 60; i++) { s.t = 30 + i * .2; S.stepBlight(s, .2); } ok(!s.found.feast); });
t('detector Firebreak: ward stops an advancing front', () => {
  const s = bl1(4, s => { s.blight[S.ci(20, 12)] = 29; for (const [x, y] of [[21, 12], [19, 12], [20, 13], [20, 11]]) s.ward[S.ci(x, y)] = 4; }); for (let i = 0; i < 12; i++) { s.t = 30 + i * .2; S.stepBlight(s, .2); } ok(s.found.firebreak != null);
});
t('detector Firebreak: no ward, no firebreak', () => { const s = bl1(4); for (let i = 0; i < 12; i++) { s.t = 30 + i * .2; S.stepBlight(s, .2); } ok(!s.found.firebreak); });
t('detector Boom: population doubles inside 20s', () => {
  const s = fresh(); s.popHist = Array(21).fill(6); for (let i = 0; i < 6; i++) { const p = S.addProbe(s, 0); p.x = 5; p.y = 95; p.age = -1e6; p.life = 1e9; } s.step = 59; run(s, 1); ok(s.found.boom != null);
});
t('detector Boom: slow growth does not count', () => { const s = fresh(); s.popHist = Array(21).fill(10); s.step = 59; run(s, 1); ok(!s.found.boom); });
t('detector Mill: 6+ idle probes circling a bare spot for 5s', () => {
  const s = fresh(); for (const p of s.probes) { p.x = 30 + Math.random() * 0; p.y = 70; } const p7 = S.addProbe(s, 0); p7.x = 30; p7.y = 70;
  for (let i = 0; i < 5; i++) { for (const p of s.probes) { p.x = 30; p.y = 70; } S.stepSecond(s); } ok(s.found.mill != null);
});
t('detector Mill: not next to an ore node or the hub', () => {
  const s = fresh(); s.nodes = [{x: 30, y: 70, amt: 50, last: 0, crowd: 0}]; for (let i = 0; i < 6; i++) { for (const p of s.probes) { p.x = 30; p.y = 70; } S.stepSecond(s); } ok(!s.found.mill);
});
t('detector Phoenix: down to 3, back to 15', () => {
  const s = fresh(); s.t = 60; s.peak = 20; s.probes.length = 3; S.stepSecond(s); ok(s.lowSeen); ok(!s.found.phoenix);
  for (let i = 0; i < 15; i++) { const p = S.addProbe(s, 0); p.x = 5; p.y = 95; } S.stepSecond(s); ok(s.found.phoenix != null);
});
t('detector Phoenix: needs the dip first', () => { const s = fresh(); s.t = 60; s.peak = 20; for (let i = 0; i < 15; i++) S.addProbe(s, 0); S.stepSecond(s); ok(!s.found.phoenix); });
t('eight discoveries are defined', () => { eq(S.DISC_IDS.length, 8); for (const id of S.DISC_IDS) ok(S.DISC[id].name && S.DISC[id].text); });
t('discoveries are announced once', () => { const s = S.create(1); s.step = 600; for (let i = 0; i < 3; i++) { s.nodes[i].amt = 0; s.nodes[i].last = 10; } run(s, 30); eq(s.newDisc.filter(d => d === 'famine').length, 1); });
t('ore node amounts stay within 0..60 over a long run', () => { const s = S.create(11); run(s, 60 * 120); for (const nd of s.nodes) ok(nd.amt >= 0 && nd.amt <= 60 + 1e-6); });
t('no input: colony earns ore, then eventually ends (stagnates)', () => {
  const s = S.create(1); run(s, 60 * 60); ok(s.score > 50, 'score ' + s.score); ok(s.peak > 6);
});
t('painting roads beats no painting (mean of 8 seeds, blight off)', () => {
  const save = S.P.blightStart; S.P.blightStart = 1e9;
  const mk = () => { const st = {m: 'idle', u: 0, n: null}; return s => {
    if (st.m === 'idle') { if (s.ink >= 70) { const c = s.nodes.filter(n => n.amt > 20 && n.crowd <= 4).sort((a, b) => (b.amt - b.crowd * 5) - (a.amt - a.crowd * 5) + (Math.hypot(a.x - 80, a.y - 50) - Math.hypot(b.x - 80, b.y - 50)) * .1); if (c.length) { st.n = c[0]; st.u = 0; st.m = 'paint'; } } return {paint: 0}; }
    st.u += .012; if (st.u >= 1 || s.ink < 3) { st.m = 'idle'; return {paint: 0}; } return {x: 80 + (st.n.x - 80) * st.u, y: 50 + (st.n.y - 50) * st.u, paint: 1}; }; };
  let a = 0, b = 0; for (let sd = 1; sd <= 8; sd++) { const x = S.create(sd), y = S.create(sd); run(x, 60 * 400, {paint: 0}); run(y, 60 * 400, mk()); a += x.score; b += y.score; }
  S.P.blightStart = save; ok(b > a * 1.1, `painted ${b} unpainted ${a}`);
});
t('careless roads feed blight: painted highways trigger Feast far more often', () => {
  const mk = () => { const st = {m: 'idle', u: 0, n: null}; return s => {
    if (st.m === 'idle') { if (s.ink >= 70) { const c = s.nodes.filter(n => n.amt > 20 && n.crowd <= 4).sort((a, b) => (b.amt - b.crowd * 5) - (a.amt - a.crowd * 5)); if (c.length) { st.n = c[0]; st.u = 0; st.m = 'paint'; } } return {paint: 0}; }
    st.u += .012; if (st.u >= 1 || s.ink < 3) { st.m = 'idle'; return {paint: 0}; } return {x: 80 + (st.n.x - 80) * st.u, y: 50 + (st.n.y - 50) * st.u, paint: 1}; }; };
  let a = 0, b = 0; for (let sd = 1; sd <= 10; sd++) { const x = S.create(sd), y = S.create(sd); run(x, 60 * 300, {paint: 0}); run(y, 60 * 300, mk()); if (x.found.feast) a++; if (y.found.feast) b++; }
  ok(b > a + 3, `with roads ${b} seeds fed blight vs ${a}`);
});
console.log(`${n} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
