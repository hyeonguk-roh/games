// Leap: a platformer where the path of every jump you land turns into a solid ledge you can stand on.
// Only your last few arcs stay. Units are tiles; y grows downward; 60 steps a second.
const G_ = 40, JUMP = 14.4, RUN = 5, PW = .6, PH = .8, DT = 1 / 60;
function parse(rows, maxArcs = 3) {
  const h = rows.length, w = rows[0].length, L = {w, h, maxArcs, tile: rows.map(r => [...r])};
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === "P") L.start = [x + .5, y + 1]; if (c === "E") L.exit = [x, y]; }));
  return L;
}
const solid = (L, x, y) => { const tx = Math.floor(x), ty = Math.floor(y); if (tx < 0 || tx >= L.w) return true; if (ty < 0) return false; if (ty >= L.h) return false; return L.tile[ty][tx] === "#"; };
const newRun = L => ({maxArcs: L.maxArcs, x: L.start[0], y: L.start[1], vy: 0, ground: true, arcs: [], cur: null, dead: false, won: false, t: 0, jumps: 0});
// Height of the highest arc surface at x that is at or below `from` (feet y), or null.
function arcY(S, x, from) {
  let best = null;
  for (const a of S.arcs) for (let i = 1; i < a.length; i++) {
    const [x1, y1] = a[i - 1], [x2, y2] = a[i]; if (x < Math.min(x1, x2) || x > Math.max(x1, x2) || x1 === x2) continue;
    const y = y1 + (y2 - y1) * (x - x1) / (x2 - x1); if (y >= from && (best === null || y < best)) best = y;
  }
  return best;
}
const boxHits = (L, x, y) => { for (const [dx, dy] of [[-PW / 2, -PH + .01], [PW / 2 - .001, -PH + .01], [-PW / 2, -.01], [PW / 2 - .001, -.01], [-PW / 2, -PH / 2], [PW / 2 - .001, -PH / 2]]) if (solid(L, x + dx, y + dy)) return true; return false; };
function tick(L, S, inp) {
  if (S.dead || S.won) return;
  S.t++;
  const vx = (inp.right ? RUN : 0) - (inp.left ? RUN : 0);
  if (inp.jump && S.ground) { S.vy = -JUMP; S.ground = false; S.cur = [[S.x, S.y]]; S.jumps++; }
  // horizontal
  const nx = S.x + vx * DT; if (!boxHits(L, nx, S.y)) S.x = nx;
  if (S.ground) {                                         // walking: stay on tiles, or follow an arc up/down
    const onTile = solid(L, S.x - PW / 2 + .01, S.y + .02) || solid(L, S.x + PW / 2 - .01, S.y + .02);
    const ay = arcY(S, S.x, S.y - .35);
    if (ay !== null && ay <= S.y + .35 && !boxHits(L, S.x, ay)) { if (!onTile || ay < S.y) S.y = ay; }
    else if (!onTile) { S.ground = false; S.vy = 0; S.cur = null; }
  }
  if (!S.ground) {
    S.vy = Math.min(S.vy + G_ * DT, 25); const prev = S.y, ny = S.y + S.vy * DT;
    if (S.vy < 0 && boxHits(L, S.x, ny)) { S.vy = 0; }
    else if (S.vy >= 0 && (solid(L, S.x - PW / 2 + .01, ny) || solid(L, S.x + PW / 2 - .01, ny))) { S.y = Math.floor(ny); land(S); }
    else { const ay = S.vy >= 0 ? arcY(S, S.x, prev - .001) : null; if (ay !== null && ay <= ny) { S.y = ay; land(S); } else S.y = ny; }
    if (S.cur && !S.ground) S.cur.push([S.x, S.y]);
  }
  // hazards, exit, falling out
  const cx = Math.floor(S.x), cells = [[cx, Math.floor(S.y - .05)], [cx, Math.floor(S.y - PH + .05)], [Math.floor(S.x - PW / 2 + .05), Math.floor(S.y - .05)], [Math.floor(S.x + PW / 2 - .05), Math.floor(S.y - .05)]];
  for (const [x, y] of cells) { const c = L.tile[y]?.[x]; if (c === "^") S.dead = true; if (c === "E") S.won = true; }
  if (S.y > L.h + 1) S.dead = true;
}
function land(S) {
  S.vy = 0; S.ground = true;
  if (S.cur && S.cur.length > 3) {
    S.cur.push([S.x, S.y]); const xs = S.cur.map(p => p[0]);
    if (Math.max(...xs) - Math.min(...xs) > .4) { S.arcs.push(S.cur); if (S.arcs.length > S.maxArcs) S.arcs.shift(); }
  }
  S.cur = null;
}
if (typeof module !== "undefined") module.exports = {parse, newRun, tick, arcY, JUMP, RUN, G_};
// Every level is checked by test.js with a scripted run that reaches the exit.
const LEVELS = [
  {name: "Climb", hint: "Too high to jump. Jump once, then walk up the arc you left and jump again.", rows: ["............", "............", "............", "..........E.", "........####", "........####", ".P......####", "############"]},
  {name: "Stack", hint: "Jump from the top of one arc to leave a higher one.", rows: ["................", "................", "................", "..............E.", "............####", "............####", "............####", "............####", ".P..........####", "################"]},
  {name: "Upstairs", hint: "Arcs that hit a wall become cliffs. Leave room.", rows: ["..................", "..................", "................E.", ".............#####", ".............#####", ".............#####", "........##########", "........##########", ".P......##########", "##################"]},
  {name: "Edge", hint: "Land your first arc right next to the spike.", rows: ["................", "................", "................", "................", "................", ".............E..", "...........#####", ".P.........#####", "##########^#####", "################"]},
];
if (typeof module !== "undefined") module.exports.LEVELS = LEVELS;
