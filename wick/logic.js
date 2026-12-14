// Wick: your finger draws a fuse; a flame burns along it toward your finger and keeps getting faster.
// Cross your own unburned fuse and the flame takes the shortcut when it gets there.
function newFuse(x, y) { return {pts: [[x, y]], len: [0], burn: 0, jumps: []}; }
const total = F => F.len[F.len.length - 1];
function segHit(a, b, c, d) {                       // intersection of segments ab and cd -> [t, u] or null
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? [t, u] : null;
}
// Extends the fuse to (x, y). Returns true if the new piece crossed unburned fuse (a shortcut was made).
function extend(F, x, y) {
  const n = F.pts.length, a = F.pts[n - 1], seg = Math.hypot(x - a[0], y - a[1]); if (seg < 1e-6) return false;
  let crossed = false;
  for (let i = 0; i < n - 2; i++) {
    if (F.len[i + 1] <= F.burn) continue;           // already burned
    const h = segHit(F.pts[i], F.pts[i + 1], a, [x, y]);
    if (h) { const from = F.len[i] + h[0] * (F.len[i + 1] - F.len[i]); if (from > F.burn) { F.jumps.push({from, to: F.len[n - 1] + h[1] * seg}); crossed = true; } }
  }
  F.pts.push([x, y]); F.len.push(F.len[n - 1] + seg);
  return crossed;
}
// Burns `d` further along the fuse. Returns how much fuse is left between the flame and the tip.
function burn(F, d) {
  let to = F.burn + d;
  for (const j of F.jumps) if (j.from > F.burn && j.from <= to) to = Math.max(to, j.to + (to - j.from));
  F.burn = Math.min(to, total(F)); F.jumps = F.jumps.filter(j => j.from > F.burn);
  return total(F) - F.burn;
}
function pointAt(F, d) {
  let i = 1; while (i < F.len.length - 1 && F.len[i] < d) i++;
  const a = F.pts[i - 1], b = F.pts[i] || a, L = (F.len[i] - F.len[i - 1]) || 1, t = Math.max(0, Math.min(1, (d - F.len[i - 1]) / L));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
const speed = t => .16 + .012 * t;                    // field widths per second, t in seconds
// Rank titles give a goal to aim for each run: [minimum sparks, title].
const RANKS = [[0, "Ember"], [5, "Flicker"], [10, "Torch"], [20, "Blaze"], [35, "Inferno"], [50, "Wildfire"]];
function rank(sparks) { let r = RANKS[0]; for (const x of RANKS) if (sparks >= x[0]) r = x; const n = RANKS[RANKS.indexOf(r) + 1]; return {title: r[1], next: n ? n[0] - sparks : 0, nextTitle: n ? n[1] : ""}; }
if (typeof module !== "undefined") module.exports = {newFuse, extend, burn, pointAt, total, speed, rank};
