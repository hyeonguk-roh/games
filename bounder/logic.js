// Bounder: physics, levels and enemies. Units are tiles, y grows downward, fixed 60 steps per second.
const DT = 1 / 60, H = 14, FLOOR = 10;            // every chunk enters and exits standing on row FLOOR (ground below it)
const PH = {run: 9, accG: 70, accA: 40, fric: 55, jump: 17.5, gUp: 48, gDown: 95, maxFall: 22, wallFall: 4, wallJumpX: 9, wallJumpY: 15.5, coyote: 7, buffer: 7, spring: 26, dash: 22, dashT: .16};
const PW = .7, PHh = .9;
// ---- chunks: 14 rows. Legend: # ground, = block, - one-way, / \ slopes, ^ spikes, o coin, * gem, S spring, w walker, h hopper, f flyer.
// Each enters at the left and exits at the right standing on row 10 (ground on rows 11-13).
const CHUNKS = [
  {d: 0, rows: ["..........", "..........", "..........", "..........", "..........", "..........", "..........", "....ooo...", "..........", "..........", "..........", "##########", "##########", "##########"]},
  {d: 1, rows: ["............", "............", "............", "............", "............", "............", "......o.....", ".....===....", "....o...o...", "...===.===..", "............", "############", "############", "############"]},
  {d: 1, rows: ["..............", "..............", "..............", "..............", "..............", "..............", "..............", "......oo......", "....../\\......", "...../##\\.....", "..../####\\....", "##############", "##############", "##############"]},
  {d: 1, rows: ["..............", "..............", "..............", "..............", "..............", "..............", "..............", "..............", ".....o..o.....", "..............", "..............", "####......####", "####^^^^^^####", "##############"]},
  {d: 1, rows: ["................", "................", "................", "................", "................", "........o.......", ".......===......", "....o.......o...", "...===.....===..", "................", "......w.........", "################", "################", "################"]},
  {d: 2, rows: ["................", "................", "................", "................", "...........ooo..", "..........=====.", "................", "......----......", "................", "...----.........", "................", "################", "################", "################"]},
  {d: 2, rows: ["..............", "..............", "..............", "..o.......o...", "..............", "..............", "..............", "..............", "..............", "...S......S...", "...=......=...", "##############", "##############", "##############"].map((r, i) => i === 10 ? "..............": r), spring: true},
  {d: 2, rows: ["................", "................", "................", "................", "................", "........o.......", "......=====.....", "......=...=.....", "...o..=...=..o..", "......=...=.....", "...........w....", "################", "################", "################"]},
  {d: 2, rows: ["..................", "..................", "..................", "..................", "..................", "..................", "......o....o......", "..................", "......=....=......", "..................", "..................", "####..........####", "####^^^^^^^^^^####", "##################"]},
  {d: 2, rows: ["................", "................", "................", "................", "................", "................", "................", "........*.......", "......./=\\......", "....../###\\.....", "..h../#####\\....", "################", "################", "################"]},
  {d: 3, rows: ["................", "................", "..........o.....", ".........===....", "................", "......o.........", ".....===........", "..o.............", ".===............", "................", "................", "#####.....######", "#####^^^^^######", "################"]},
  {d: 3, rows: ["..............", "..............", "..............", "....o....o....", "..............", "..............", "..............", "..............", "....=....=....", "..............", ".......f......", "###..........#", "###^^^^^^^^^^#", "##############"].map((r, i) => i === 11 ? "###........###" : i === 12 ? "###^^^^^^^^###" : r)},
  {d: 3, rows: ["................", "................", "........*.......", "................", "......====......", "......=..=......", "......=..=......", "......=..=......", "......=..=......", "................", "...w.......w....", "################", "################", "################"]},
  {d: 3, rows: ["....................", "....................", "....................", "....................", "....................", "....................", "........oooo........", "....................", "......--------......", "....................", "......w....w........", "####################", "####################", "####################"]},
  {d: 3, rows: ["..............", "..............", "..............", "..............", "..............", "..o........o..", "..............", "..S........S..", "..=...^^...=..", "..=...==...=..", "..............", "##############", "##############", "##############"].map((r, i) => i === 7 ? ".............." : i === 9 ? "..S...==...S.." : i === 10 ? "..=........=.." : r)},
];
const THEMES = [
  {name: "Meadow", sky: ["#bde0fe", "#e7f5ff"], hill: "#b2f2bb", hill2: "#8ce99a", ground: "#8d6e63", top: "#51cf66", block: "#f59f00"},
  {name: "Dusk", sky: ["#ffc9de", "#ffe8cc"], hill: "#e599f7", hill2: "#cc5de8", ground: "#5f3dc4", top: "#f783ac", block: "#ff922b"},
  {name: "Caves", sky: ["#343a40", "#495057"], hill: "#5c636a", hill2: "#6c757d", ground: "#212529", top: "#20c997", block: "#74c0fc"},
  {name: "Snow", sky: ["#d0ebff", "#f8f9fa"], hill: "#e9ecef", hill2: "#dee2e6", ground: "#868e96", top: "#ffffff", block: "#4dabf7"},
];
const NAMES = ["Steps", "Hills", "Gaps", "Hollow", "Ridge", "Run", "Heights", "Drop", "Climb", "Dash"];
function rngOf(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Builds level n (1-based). Longer and harder as n grows. Same n, same level.
function makeLevel(n) {
  const r = rngOf(n * 7919 + 13), count = Math.min(5 + n, 16), maxD = Math.min(3, 1 + Math.floor(n / 2));
  const pad = ["...", "...", "...", "...", "...", "...", "...", "...", "...", "...", "...", "###", "###", "###"];
  const pieces = [pad.map((row, i) => i === 10 ? ".P." : row)], used = [];
  for (let k = 0; k < count; k++) {
    const pool = CHUNKS.filter(c => c.d <= maxD && c.d >= (k < 2 ? 0 : Math.min(1, maxD)));
    let c = pool[Math.floor(r() * pool.length)]; if (used.slice(-2).includes(c) && pool.length > 2) c = pool[Math.floor(r() * pool.length)]; used.push(c);
    let rows = c.rows.map(row => row.split(""));
    if (r() < .5 && !c.noFlip) rows = rows.map(row => row.reverse().map(ch => ch === "/" ? "\\" : ch === "\\" ? "/" : ch));
    // enemies only from level 2; more often later
    rows = rows.map(row => row.map(ch => "whf".includes(ch) && (n < 2 || r() > .4 + n * .06) ? "." : ch));
    pieces.push(rows.map(row => row.join("")));
    if (k % 4 === 3 && k < count - 1) pieces.push(pad.map((row, i) => i === 10 ? ".C." : row));
  }
  pieces.push(["......", "......", "......", "......", "......", "......", "......", "......", "......", "......", "...E..", "######", "######", "######"]);
  const rows = [...Array(H)].map((_, y) => pieces.map(p => p[y]).join(""));
  const theme = THEMES[(n - 1) % THEMES.length];
  return {n, rows, theme, name: theme.name + " " + NAMES[(n * 3) % NAMES.length]};
}
// ---- world
function parse(L) {
  const W = {w: L.rows[0].length, h: H, t: L.rows.map(r => r.split("")), coins: [], enemies: [], springs: [], checkpoints: [], start: null, exit: null};
  W.t.forEach((row, y) => row.forEach((c, x) => {
    if (c === "P") { W.start = [x + .5, y + 1]; row[x] = "."; }
    if (c === "E") { W.exit = [x, y]; }
    if (c === "C") { W.checkpoints.push({x: x + .5, y: y + 1, on: false}); row[x] = "."; }
    if (c === "o" || c === "*") { W.coins.push({x: x + .5, y: y + .5, v: c === "*" ? 5 : 1, got: false}); row[x] = "."; }
    if (c === "S") { W.springs.push({x, y, t: 0}); }
    if ("whf".includes(c)) { W.enemies.push({type: c, x: x + .5, y: y + 1, vx: c === "f" ? 0 : -2, vy: 0, alive: true, t: 0, y0: y + .5}); row[x] = "."; }
  }));
  return W;
}
const tileAt = (W, x, y) => { const tx = Math.floor(x), ty = Math.floor(y); if (tx < 0 || tx >= W.w) return "#"; if (ty < 0) return "."; if (ty >= W.h) return "."; return W.t[ty][tx]; };
const isSolid = c => c === "#" || c === "=" || c === "S";
// Surface height of a slope tile at x (or null).
function slopeY(W, x, ty) { const c = W.t[ty]?.[Math.floor(x)], fx = x - Math.floor(x); if (c === "/") return ty + 1 - fx; if (c === "\\") return ty + fx; return null; }
function newPlayer(W, abil = {}) { return {x: W.start[0], y: W.start[1], vx: 0, vy: 0, ground: false, coyote: 0, buf: 0, wall: 0, face: 1, air: 0, jumps: 0, dashT: 0, dashCD: 0, canDash: true, abil, inv: 0, sq: 0, events: []}; }
function hitsSolid(W, x, y) { // box with feet at (x,y)
  for (const [ox, oy] of [[-PW / 2, -PHh + .02], [PW / 2 - .001, -PHh + .02], [-PW / 2, -.02], [PW / 2 - .001, -.02], [-PW / 2, -PHh / 2], [PW / 2 - .001, -PHh / 2]]) if (isSolid(tileAt(W, x + ox, y + oy))) return true;
  return false;
}
// One physics step. inp: {left,right,jump (held),jumpPressed,dash}
function step(W, P, inp) {
  P.events.length = 0;
  const abil = P.abil, speed = PH.run * (1 + .06 * (abil.speed || 0));
  if (inp.jumpPressed) P.buf = PH.buffer; else if (P.buf > 0) P.buf--;
  if (P.inv > 0) P.inv--;
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0); if (dir) P.face = dir;
  // dash
  if (P.dashCD > 0) P.dashCD--;
  if (inp.dash && abil.dash && P.canDash && P.dashCD <= 0) { P.dashT = PH.dashT; P.vx = P.face * PH.dash; P.vy = 0; P.canDash = false; P.dashCD = 30; P.events.push("dash"); }
  if (P.dashT > 0) { P.dashT -= DT; }
  else {
    const acc = P.ground ? PH.accG : PH.accA;
    if (dir) { P.vx += dir * acc * DT * (Math.sign(P.vx) === -dir ? 2 : 1); if (Math.abs(P.vx) > speed) P.vx = Math.sign(P.vx) * Math.max(speed, Math.abs(P.vx) - PH.fric * DT); }
    else if (P.ground) { const f = PH.fric * DT; P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx) * f; }
    else P.vx *= .995;
    // gravity (lighter while rising with jump held)
    const g = P.vy < 0 && inp.jump ? PH.gUp : PH.gDown; P.vy = Math.min(PH.maxFall, P.vy + g * DT);
    if (P.wall && !P.ground && P.vy > PH.wallFall && dir === P.wall) P.vy = PH.wallFall;
  }
  // jumps: ground/coyote, wall, double
  if (P.buf > 0) {
    if (P.ground || P.coyote > 0) { P.vy = -PH.jump; P.ground = false; P.coyote = 0; P.buf = 0; P.jumps = 1; P.sq = -1; P.events.push("jump"); }
    else if (P.wall) { P.vy = -PH.wallJumpY; P.vx = -P.wall * PH.wallJumpX; P.face = -P.wall; P.buf = 0; P.jumps = 1; P.events.push("jump"); }
    else if (abil.double && P.jumps < 2) { P.vy = -PH.jump * .9; P.jumps = 2; P.buf = 0; P.events.push("double"); }
  }
  // move X
  const nx = P.x + P.vx * DT; P.wall = 0;
  if (!hitsSolid(W, nx, P.y)) P.x = nx; else { const s = Math.sign(P.vx); P.wall = s; P.vx = 0; P.dashT = 0; }
  if (!P.wall) { for (const s of [-1, 1]) if (hitsSolid(W, P.x + s * .05, P.y)) P.wall = s; if (!dir || dir !== P.wall) P.wall = P.ground ? 0 : P.wall; }
  // move Y
  const wasGround = P.ground, prevY = P.y; let ny = P.y + P.vy * DT; P.ground = false;
  if (P.vy < 0) { if (hitsSolid(W, P.x, ny)) { ny = Math.floor(ny - PHh) + 1 + PHh; P.vy = 0; } }
  else {
    // solid tiles and one-way platforms below the feet
    for (const ox of [-PW / 2 + .02, 0, PW / 2 - .02]) {
      const c = tileAt(W, P.x + ox, ny), top = Math.floor(ny);
      if ((isSolid(c) ? prevY <= top + .05 : c === "-" && prevY <= top + .02) && ny >= top) { ny = top; P.ground = true; }
    }
    // slopes: snap to the surface under the centre
    for (const ty of [Math.floor(ny), Math.floor(ny) - 1, Math.floor(ny) + 1]) { const sy = slopeY(W, P.x, ty); if (sy !== null && ny >= sy - (wasGround ? .45 : .02) && prevY <= sy + .3) { ny = sy; P.ground = true; } }
    if (P.ground) { if (!wasGround && P.vy > 6) { P.sq = Math.min(1, P.vy / 20); P.events.push("land"); } P.vy = 0; }
  }
  // walking down slopes / off ledges onto slopes: stick if close
  if (!P.ground && wasGround && P.vy >= 0) { for (const ty of [Math.floor(ny), Math.floor(ny) + 1]) { const sy = slopeY(W, P.x, ty); if (sy !== null && sy - ny < .5 && sy >= ny) { ny = sy; P.ground = true; P.vy = 0; } } }
  P.y = ny;
  if (P.ground) { P.coyote = PH.coyote; P.jumps = 0; P.canDash = true; } else if (P.coyote > 0) P.coyote--;
  P.sq *= .85;
  // springs
  for (const s of W.springs) if (P.vy >= 0 && P.x > s.x - .1 && P.x < s.x + 1.1 && Math.abs(P.y - s.y) < .12) { P.vy = -PH.spring; P.ground = false; P.jumps = 1; s.t = 1; P.events.push("spring"); }
  // hazards
  const feet = tileAt(W, P.x, P.y - .1), body = tileAt(W, P.x, P.y - PHh * .5);
  if (feet === "^" || body === "^") P.events.push("fell");
  if (P.y > W.h + 2) { P.events.push("fell"); }
  // coins
  const mag = .6 + (abil.magnet || 0) * .9;
  for (const c of W.coins) if (!c.got) { const dx = c.x - P.x, dy = c.y - (P.y - PHh / 2), d = Math.hypot(dx, dy);
    if (d < mag) { c.got = true; P.events.push(c.v > 1 ? "gem" : "coin"); P.coinsGot = (P.coinsGot || 0) + c.v * (1 + (abil.value || 0)); }
    else if (abil.magnet && d < mag * 2.5) { c.x -= dx / d * .12; c.y -= dy / d * .12; } }
  // checkpoints & exit
  for (const c of W.checkpoints) if (!c.on && Math.abs(P.x - c.x) < .8 && Math.abs(P.y - c.y) < 1.5) { c.on = true; P.events.push("checkpoint"); }
  if (W.exit && Math.abs(P.x - (W.exit[0] + .5)) < .7 && P.y > W.exit[1] && P.y <= W.exit[1] + 1.05) P.events.push("exit");
  // enemies
  for (const e of W.enemies) { if (!e.alive) continue; stepEnemy(W, e);
    const hx = Math.abs(P.x - e.x) < .75, top = e.y - (e.type === "f" ? .7 : .8);
    if (hx && P.y > top - .1 && P.y - PHh < e.y) {
      if (P.vy > 0 && prevY <= top + .25 || P.dashT > 0) { e.alive = false; P.vy = -(inp.jump ? PH.jump * .95 : PH.jump * .6); P.jumps = 1; P.canDash = true; P.events.push("stomp"); P.coinsGot = (P.coinsGot || 0) + 2; e.dieT = 1; }
      else hurt(P, "enemy", e);
    } }
  return P.events;
}
function hurt(P, why, e) { if (P.inv > 0) return; P.inv = 70; P.vy = -11; P.vx = e ? Math.sign(P.x - e.x || 1) * 7 : -P.face * 5; P.events.push("hurt"); }
function stepEnemy(W, e) {
  e.t += DT;
  if (e.type === "f") { e.x += Math.sin(e.t * 1.3) * .035; e.y = e.y0 + .5 + Math.sin(e.t * 2.6) * .9; return; }
  e.vy = Math.min(20, e.vy + 60 * DT); let nx = e.x + e.vx * DT, ny = e.y + e.vy * DT;
  const ahead = tileAt(W, nx + Math.sign(e.vx) * .35, e.y - .4), floorAhead = tileAt(W, nx + Math.sign(e.vx) * .4, e.y + .2);
  if (isSolid(ahead) || (!isSolid(floorAhead) && floorAhead !== "-" && floorAhead !== "/" && floorAhead !== "\\" && e.vy === 0)) { e.vx = -e.vx; nx = e.x; }
  const below = tileAt(W, nx, ny); if ((isSolid(below) || below === "-") && ny >= Math.floor(ny)) { ny = Math.floor(ny); e.vy = 0; if (e.type === "h" && e.t > 1.2) { e.vy = -14; e.t = 0; } }
  const sy = slopeY(W, nx, Math.floor(ny)) ?? slopeY(W, nx, Math.floor(ny) - 1); if (sy !== null && ny >= sy - .3) { ny = sy; e.vy = 0; }
  e.x = nx; e.y = ny;
}
// ---- shop
const SHOP = [
  {id: "hearts", name: "Extra heart", text: "+1 max heart", max: 3, cost: k => 40 + k * 40},
  {id: "double", name: "Double jump", text: "Jump again in mid-air", max: 1, cost: () => 120},
  {id: "dash", name: "Dash", text: "Burst sideways (X / Shift). Breaks through enemies.", max: 1, cost: () => 160},
  {id: "magnet", name: "Coin magnet", text: "Pull coins from farther away", max: 3, cost: k => 50 + k * 60},
  {id: "speed", name: "Fast feet", text: "+6% run speed", max: 4, cost: k => 60 + k * 50},
  {id: "value", name: "Lucky coins", text: "Each coin is worth +1", max: 2, cost: k => 150 + k * 150},
];
if (typeof module !== "undefined") module.exports = {DT, H, PH, CHUNKS, THEMES, makeLevel, parse, newPlayer, step, tileAt, isSolid, slopeY, hitsSolid, SHOP};
