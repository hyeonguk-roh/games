"use strict";
// Headless bots + run harness. node bot.js prints tuning numbers.
const M = require("./logic.js");
function randomBot(s, st) {
  if (!st.t || s.t > st.t) { st.t = s.t + 0.4 + M.rnd(st.r) * 0.8; st.a = M.rnd(st.r) * 6.283; }
  return { ax: Math.cos(st.a), ay: Math.sin(st.a), exhale: M.rnd(st.r) < 0.005 };
}
function greedyBot(s) {
  const me = s.me; let best = null, bs = -1, danger = null, dd = 1e9;
  for (const b of s.bodies) {
    const d = Math.hypot(b.x - me.x, b.y - me.y) || 1;
    if (M.edible(s, b)) {
      let sc = b.m / (d + 30);
      if (b.type === "ember" && s.heat > 70) sc *= 0.2;
      if (b.type === "ice" && s.heat < 20) sc *= 0.6;
      if (sc > bs) { bs = sc; best = b; }
    } else {
      const g = d - M.radius(b.m) - M.radius(me.m);
      if (g < dd) { dd = g; danger = b; }
    }
  }
  let tx = best ? best.x : M.W / 2, ty = best ? best.y : M.H / 2, ex = false;
  if (danger && dd < 70) {
    const dx = me.x - danger.x, dy = me.y - danger.y, l = Math.hypot(dx, dy) || 1;
    tx = me.x + dx / l * 120 + (best ? (best.x - me.x) * 0.3 : 0); ty = me.y + dy / l * 120 + (best ? (best.y - me.y) * 0.3 : 0);
    if (dd < 30) ex = true;
  }
  return { tx, ty, exhale: ex };
}
function play(seed, kind, appetites, seconds, mode) {
  const s = M.create({ seed, mode: mode || "run", appetites: appetites || [] }), st = { r: { rs: seed * 7 + 1 } };
  const lim = seconds || 100, log = [];
  while (!s.over && s.t < lim) {
    const inp = kind === "random" ? randomBot(s, st) : greedyBot(s);
    M.step(s, inp, 1 / 30);
    for (const e of s.events) log.push(Object.assign({ t: s.t }, e));
  }
  return { s, log };
}
module.exports = { play, randomBot, greedyBot };
if (require.main === module) {
  const stat = (a) => { a = a.slice().sort((x, y) => x - y); return { min: +a[0].toFixed(0), med: +a[a.length >> 1].toFixed(0), mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(0), max: +a[a.length - 1].toFixed(0) }; };
  for (const kind of ["random", "greedy"]) {
    const sc = [], starved = []; let fl = 0, hv = 0, ch = 0, stm = 0, sh = 0;
    for (let i = 1; i <= 60; i++) { const { s } = play(i, kind); sc.push(s.peak); starved.push(s.reason === "starved" ? 1 : 0); fl += s.stats.flares; hv += s.stats.hunterEats; ch = Math.max(ch, s.stats.maxChain); stm += s.stats.steams; sh += s.stats.shatters; }
    console.log(kind, "peak", JSON.stringify(stat(sc)), "starved%", Math.round(starved.reduce((a, b) => a + b) / 0.6), "flares/run", (fl / 60).toFixed(2), "hunterEats/run", (hv / 60).toFixed(2), "maxChain", ch, "steam/run", (stm / 60).toFixed(1), "shatter/run", (sh / 60).toFixed(1));
  }
}
