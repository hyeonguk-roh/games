// Reachability check with the real physics: from every place you can stand, try walks and many kinds of jumps.
// Used by the tests (and could be used at generation time). Enemies are ignored (they can be stomped or avoided).
const B = typeof require !== "undefined" ? require("./logic.js") : globalThis;
function settle(W, P) { for (let i = 0; i < 120 && !P.ground; i++) B.step(W, P, {}); return P.ground; }
function simulate(W, from, plan) {
  const P = B.newPlayer(W, {}); P.x = from.x; P.y = from.y; P.ground = true; P.vx = plan.run ? plan.dir * B.PH.run : 0;
  let left = false;
  for (let f = 0; f < 240; f++) {
    const d = plan.dirAt(f), ev = B.step(W, P, {left: d < 0, right: d > 0, jump: plan.jump && f < plan.hold, jumpPressed: plan.jump && f === 0});
    if (ev.includes("hurt") || ev.includes("fell")) return null;
    if (ev.includes("exit")) return {x: P.x, y: P.y, exit: true};
    if (!P.ground) left = true;
    if (left && P.ground && f > 2) { for (let k = 0; k < 20 && Math.abs(P.vx) > .01; k++) B.step(W, P, {}); return {x: P.x, y: P.y}; }
    if (!plan.jump && f >= plan.frames && P.ground) return {x: P.x, y: P.y};
  }
  return null;
}
function plans() {
  const out = [];
  for (const dir of [-1, 1]) for (const frames of [6, 14]) out.push({jump: false, frames, dir, dirAt: () => dir});
  for (const dir of [-1, 0, 1]) for (const hold of [5, 11, 99]) for (const run of dir ? [false, true] : [false]) for (const mode of dir ? ["all", "early", "late"] : ["all"]) {
    out.push({jump: true, hold, run, dir, dirAt: f => mode === "all" ? dir : mode === "early" ? (f < 14 ? dir : 0) : (f < 16 ? 0 : dir)});
  }
  return out;
}
function reachable(L) {
  const W = B.parse(L); W.enemies = [];
  const P0 = B.newPlayer(W, {}); settle(W, P0);
  const key = p => Math.round(p.x * 3) + "," + Math.round(p.y * 2), seen = new Set([key(P0)]), q = [{x: P0.x, y: P0.y}], PL = plans();
  let far = 0;
  while (q.length) { const n = q.shift(); far = Math.max(far, n.x);
    for (const pl of PL) { const r = simulate(W, n, pl); if (!r) continue; if (r.exit) return {ok: true, far: W.w}; const k = key(r); if (!seen.has(k)) { seen.add(k); q.push(r); } } }
  return {ok: false, far, nodes: seen.size};
}
if (typeof module !== "undefined") module.exports = {reachable};
