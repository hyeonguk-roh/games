"use strict";
// node bot.js [seeds] : headless players. Prints how far a no-thought layout and a thoughtful one get.
const T = require("./logic.js");
const W = T.W, N = T.N;
const nb = i => { const x = i % W, y = (i / W) | 0, o = []; for (let d = 0; d < 4; d++) { const a = x + T.DX[d], b = y + T.DY[d]; if (a >= 0 && b >= 0 && a < W && b < T.H) o.push(b * W + a); } return o; };

function pickCharter(s, pref) { for (const id of pref) if (s.offers.includes(id)) return id; return s.offers[0]; }

// "No thought": spend build points on random parts on random tiles, never revisit.
function naive(s, r) {
  let guard = 0;
  while (s.bp >= 1 && guard++ < 40) { const p = T.PARTS[Math.floor(r() * 6)], i = Math.floor(r() * N); if (!s.part[i]) T.place(s, i, p, Math.floor(r() * 4)); }
}
// "Thoughtful": pans on mid-height ground, huts on dry ground touching two pans, pumps next to low pans, mills on shoreline.
function smart(s, r, o) {
  o = o || {};
  const land = []; for (let i = 0; i < N; i++) land.push(i);
  const panScore = i => { const h = s.h[i]; return h >= 2 && h <= 4 ? 3 : h === 1 ? 1 : 0; };
  const pans = () => land.filter(i => s.part[i] === "pan").length;
  let guard = 0;
  while (s.bp >= 2 && guard++ < 30) {
    const huts = land.filter(i => s.part[i] === "hut").length, np = pans();
    if (o.huts !== false && np >= 3 && huts < Math.floor(np / 2.5)) {
      // hut on dry tile with the most adjacent pans, high ground
      let best = -1, bs = -1; for (const i of land) { if (s.part[i] || s.h[i] < 5 && s.h[i] < 4) continue; if (s.h[i] < 5) continue; const sc = nb(i).filter(j => s.part[j] === "pan").length; if (sc > bs) { bs = sc; best = i; } }
      if (best >= 0 && bs >= 1 && T.place(s, best, "hut").ok) continue;
    }
    // next pan: free tile, good height, prefer touching an h5 tile (future hut spot)
    if (o.mills && land.filter(i => s.part[i] === "mill").length < o.mills && s.bp >= 3) { const m = land.filter(i => !s.part[i] && (s.h[i] === 3 || s.h[i] === 2)).sort((a, b) => (s.h[b] === 3) - (s.h[a] === 3))[0]; if (m != null && T.place(s, m, "mill").ok) continue; }
    let best = -1, bs = -1; for (const i of land) { if (s.part[i]) continue; if (o.spread && nb(i).some(j => s.part[j] === "pan")) continue; const sc = panScore(i) * 2 + nb(i).filter(j => s.h[j] === 5 && !s.part[j]).length; if (sc > bs) { bs = sc; best = i; } }
    if (best < 0 || !T.place(s, best, "pan").ok) break;
  }
}
function play(seed, strat, o) {
  o = o || {}; const s = T.newState({ seed, mode: "run" }), r = T.rngOf(seed + 5); let maxT = o.maxT || 3600;
  const pref = ["kind", "warm", "brine", "soak", "mine", "crust", "tall", "ward"];
  while (s.phase !== "over" && s.t < maxT) {
    if (s.phase === "charter") { T.choose(s, strat === "naive" ? s.offers[Math.floor(r() * 3)] : pickCharter(s, pref)); }
    (strat === "naive" ? naive : (x, y) => smart(x, y, o))(s, r);
    T.step(s, 5);
  }
  return s;
}
if (require.main === module) {
  const n = +process.argv[2] || 60;
  const V = { naive: [{}], "pans only": [{ huts: false }], "pans+huts": [{}], "spread pans+huts+8 mills": [{ spread: true, mills: 8 }] };
  for (const strat of Object.keys(V)) {
    const sc = []; for (let k = 1; k <= n; k++) sc.push(play(k, strat === "naive" ? "naive" : "smart", Object.assign({ maxT: 2500 }, V[strat][0])).score);
    sc.sort((a, b) => a - b);
    console.log(strat, "n=" + n, "mean", (sc.reduce((a, b) => a + b, 0) / n).toFixed(2), "median", sc[n >> 1], "p10", sc[Math.floor(n * .1)], "p90", sc[Math.floor(n * .9)], "max", sc[n - 1]);
  }
}
module.exports = { play, naive, smart };
