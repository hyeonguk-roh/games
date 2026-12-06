// Falling-sand simulation on a W×H grid of element ids.
const E = {EMPTY: 0, SAND: 1, WATER: 2, STONE: 3, PLANT: 4, FIRE: 5, LAVA: 6, STEAM: 7, OIL: 8};
function World(W, H) {
  const g = new Uint8Array(W * H), life = new Uint8Array(W * H), stamp = new Uint8Array(W * H);
  let tick = 0;
  const at = (x, y) => x < 0 || x >= W || y < 0 || y >= H ? E.STONE : g[y * W + x];
  const set = (x, y, e, l = 0) => { const i = y * W + x; g[i] = e; life[i] = l; stamp[i] = tick; };
  const swap = (x1, y1, x2, y2) => {
    const a = y1 * W + x1, b = y2 * W + x2;
    [g[a], g[b]] = [g[b], g[a]]; [life[a], life[b]] = [life[b], life[a]]; stamp[a] = stamp[b] = tick;
  };
  const liquid = e => e === E.WATER || e === E.OIL || e === E.STEAM;
  const near = (x, y, f) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) f(x + dx, y + dy, at(x + dx, y + dy)); };
  // Try moves in order; `into(e)` says which cells this element may displace.
  function move(x, y, moves, into) {
    for (const [dx, dy] of moves) { const t = at(x + dx, y + dy); if (into(t)) { swap(x, y, x + dx, y + dy); return true; } }
    return false;
  }
  function flow(x, y, into, dir) {
    return move(x, y, [[0, 1], [dir, 1], [-dir, 1], [dir, 0], [-dir, 0]], into);
  }
  function update(x, y, dir) {
    const e = at(x, y);
    if (e === E.SAND) move(x, y, [[0, 1], [dir, 1], [-dir, 1]], t => t === E.EMPTY || liquid(t));
    else if (e === E.WATER) {
      near(x, y, (nx, ny, t) => { if (t === E.FIRE) set(nx, ny, E.STEAM, 80); });
      flow(x, y, t => t === E.EMPTY || t === E.OIL || t === E.STEAM, dir);
    } else if (e === E.OIL) flow(x, y, t => t === E.EMPTY || t === E.STEAM, dir);
    else if (e === E.LAVA) {
      let cooled = false;
      near(x, y, (nx, ny, t) => {
        if (t === E.WATER) { set(nx, ny, E.STEAM, 80); cooled = true; }
        else if ((t === E.PLANT || t === E.OIL) && Math.random() < 0.3) set(nx, ny, E.FIRE, 40);
      });
      if (cooled) set(x, y, E.STONE); else if (Math.random() < 0.4) flow(x, y, t => t === E.EMPTY || t === E.STEAM, dir);
    } else if (e === E.PLANT) {
      near(x, y, (nx, ny, t) => { if (t === E.WATER && Math.random() < 0.02) set(nx, ny, E.PLANT); });
    } else if (e === E.FIRE) {
      const i = y * W + x;
      if (life[i]-- <= 1) { set(x, y, E.EMPTY); return; }
      let fuel = false; // fire clings to what it is burning instead of floating off
      near(x, y, (nx, ny, t) => {
        if (t !== E.PLANT && t !== E.OIL) return;
        fuel = true;
        if (Math.random() < (t === E.PLANT ? 0.08 : 0.3)) set(nx, ny, E.FIRE, 30 + Math.random() * 30);
      });
      if (!fuel && Math.random() < 0.5) move(x, y, [[0, -1], [dir, -1], [-dir, -1]], t => t === E.EMPTY);
    } else if (e === E.STEAM) {
      const i = y * W + x;
      if (life[i]-- <= 1) { set(x, y, Math.random() < 0.5 ? E.WATER : E.EMPTY); return; }
      move(x, y, [[0, -1], [dir, -1], [-dir, -1], [dir, 0], [-dir, 0]], t => t === E.EMPTY);
    }
  }
  function step() {
    tick = (tick + 1) & 255;
    for (let y = H - 1; y >= 0; y--) {
      const dir = (y + tick) & 1 ? 1 : -1;
      for (let k = 0; k < W; k++) {
        const x = dir === 1 ? k : W - 1 - k, i = y * W + x;
        if (g[i] && stamp[i] !== tick) update(x, y, Math.random() < 0.5 ? 1 : -1);
      }
    }
  }
  return {W, H, g, at, set, step, life};
}
if (typeof module !== "undefined") module.exports = {E, World};
