// Turf: grid territory game. Leave your land to draw a trail; get back home and everything you circled becomes yours.
// Touch someone's trail and they're out. Touch your own trail, a wall, or get cut and you're out.
const DIRS = {up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]}, OPP = {up: "down", down: "up", left: "right", right: "left"};
function newWorld(N = 90) { return {N, own: new Int16Array(N * N), trail: new Int16Array(N * N), players: [], step: 0, events: []}; }
// Players are 1-based ids so 0 can mean "nobody".
function spawn(W, p, r = Math.random) {
  const N = W.N;
  for (let tries = 0; tries < 400; tries++) {
    const x = 4 + Math.floor(r() * (N - 8)), y = 4 + Math.floor(r() * (N - 8)); let free = true;
    for (let dy = -3; dy <= 3 && free; dy++) for (let dx = -3; dx <= 3; dx++) { const i = (y + dy) * N + x + dx; if (W.own[i] || W.trail[i]) { free = false; break; } }
    if (!free) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) W.own[(y + dy) * N + x + dx] = p.id;
    Object.assign(p, {x, y, px: x, py: y, dir: ["up", "down", "left", "right"][Math.floor(r() * 4)], next: null, alive: true, trailCells: [], kills: 0, born: W.step, best: 25});
    return true;
  }
  return false;
}
function addPlayer(W, name, color, bot, r) { const p = {id: W.players.length + 1, name, color, bot}; W.players.push(p); spawn(W, p, r); return p; }
const area = (W, id) => { let n = 0; for (let i = 0; i < W.own.length; i++) if (W.own[i] === id) n++; return n; };
function kill(W, p, by, why) {
  if (!p.alive) return; p.alive = false; p.diedAt = W.step;
  for (const i of p.trailCells) if (W.trail[i] === p.id) W.trail[i] = 0; p.trailCells = [];
  for (let i = 0; i < W.own.length; i++) if (W.own[i] === p.id) W.own[i] = 0;
  if (by && by !== p) by.kills++;
  W.events.push({type: "kill", victim: p, by, why});
}
// Closes a loop: trail becomes land, and every cell the trail+land encloses (not reachable from the map edge) too.
function capture(W, p) {
  const N = W.N, mine = i => W.own[i] === p.id || W.trail[i] === p.id, out = new Uint8Array(N * N), q = [];
  for (let i = 0; i < N; i++) for (const c of [i, (N - 1) * N + i, i * N, i * N + N - 1]) if (!mine(c) && !out[c]) { out[c] = 1; q.push(c); }
  while (q.length) { const c = q.pop(), x = c % N, y = (c / N) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const j = yy * N + xx; if (!out[j] && !mine(j)) { out[j] = 1; q.push(j); } } }
  let gained = 0; const victims = new Set();
  for (let i = 0; i < N * N; i++) if (!out[i] && W.own[i] !== p.id) { if (W.own[i]) victims.add(W.own[i]); W.own[i] = p.id; gained++; }
  for (const i of p.trailCells) if (W.trail[i] === p.id) W.trail[i] = 0; p.trailCells = [];
  // anyone whose land is now gone is out
  for (const v of victims) { const o = W.players[v - 1]; if (o.alive && area(W, v) === 0) kill(W, o, p, "lost all their land"); }
  W.events.push({type: "capture", p, gained});
  return gained;
}
function turn(p, d) { if (p.alive && d !== OPP[p.dir]) p.next = d; }
function stepWorld(W) {
  W.step++; W.events = [];
  const live = W.players.filter(p => p.alive);
  for (const p of live) { if (p.next && p.next !== OPP[p.dir]) p.dir = p.next; p.next = null; p.px = p.x; p.py = p.y; const [dx, dy] = DIRS[p.dir]; p.x += dx; p.y += dy; }
  // walls
  for (const p of live) if (p.x < 0 || p.y < 0 || p.x >= W.N || p.y >= W.N) { p.x = p.px; p.y = p.py; kill(W, p, null, "hit the wall"); }
  // head-on: two heads on one square. Whoever is at home survives; otherwise both go.
  const heads = new Map(); for (const p of live) if (p.alive) { const i = p.y * W.N + p.x; heads.set(i, [...(heads.get(i) || []), p]); }
  for (const [i, ps] of heads) if (ps.length > 1) { const home = ps.filter(p => W.own[i] === p.id); for (const p of ps) if (!home.includes(p)) kill(W, p, home[0] || null, "crashed"); }
  // trails
  for (const p of live) { if (!p.alive) continue; const i = p.y * W.N + p.x, t = W.trail[i];
    if (t) { const o = W.players[t - 1]; if (o === p) kill(W, p, null, "crossed their own trail"); else kill(W, o, p, "got cut"); } }
  // land and trails
  for (const p of live) { if (!p.alive) continue; const i = p.y * W.N + p.x;
    if (W.own[i] === p.id) { if (p.trailCells.length) capture(W, p); }
    else { W.trail[i] = p.id; p.trailCells.push(i); } }
  for (const p of live) if (p.alive) p.best = Math.max(p.best, area(W, p.id));
  return W.events;
}
// ---- bots
// Plan: leave home, go out a few squares, turn, run along, turn back, and head home. Run home early if an enemy gets close to the trail.
function botThink(W, p, r = Math.random) {
  if (!p.alive) return;
  const N = W.N, i = p.y * N + p.x, home = W.own[i] === p.id;
  const free = d => { const [dx, dy] = DIRS[d], x = p.x + dx, y = p.y + dy; if (x < 0 || y < 0 || x >= N || y >= N) return false; const j = y * N + x; return W.trail[j] !== p.id; };
  const safeDirs = Object.keys(DIRS).filter(d => d !== OPP[p.dir] && free(d));
  const goHome = () => { // move toward the nearest own cell
    let best = null, bd = 1e9; for (let k = 0; k < N * N; k += 1) if (W.own[k] === p.id) { const d = Math.abs(k % N - p.x) + Math.abs(((k / N) | 0) - p.y); if (d < bd) { bd = d; best = k; } }
    if (best === null) return; const tx = best % N, ty = (best / N) | 0;
    const want = [tx > p.x ? "right" : tx < p.x ? "left" : null, ty > p.y ? "down" : ty < p.y ? "up" : null].filter(Boolean);
    const ok = want.filter(d => safeDirs.includes(d)); if (ok.length) turn(p, ok[Math.floor(r() * ok.length)]); else if (!safeDirs.includes(p.dir) && safeDirs.length) turn(p, safeDirs[0]);
  };
  if (home) { p.plan = null; if (!safeDirs.includes(p.dir) || r() < .08) { if (safeDirs.length) turn(p, safeDirs[Math.floor(r() * safeDirs.length)]); } return; }
  // danger: an enemy head close to our trail
  const danger = W.players.some(o => o.alive && o !== p && p.trailCells.some(c => Math.abs(c % N - o.x) + Math.abs(((c / N) | 0) - o.y) < 5));
  // opportunity: an enemy trail cell right next to us
  for (const d of safeDirs) { const [dx, dy] = DIRS[d], j = (p.y + dy) * N + p.x + dx; if (W.trail[j] && W.trail[j] !== p.id) return turn(p, d); }
  if (!p.plan) p.plan = {out: 3 + Math.floor(r() * (p.greed || 6)), side: 3 + Math.floor(r() * (p.greed || 6)), t: 0, turn: r() < .5 ? "l" : "r"};
  p.plan.t++;
  if (danger || p.trailCells.length > p.plan.out + p.plan.side * 2 + 6) return goHome();
  if (p.plan.t === p.plan.out || p.plan.t === p.plan.out + p.plan.side) { const L = {up: "left", left: "down", down: "right", right: "up"}, Rr = {up: "right", right: "down", down: "left", left: "up"}; const d = (p.plan.turn === "l" ? L : Rr)[p.dir]; if (safeDirs.includes(d)) return turn(p, d); }
  if (p.plan.t > p.plan.out + p.plan.side) return goHome();
  if (!safeDirs.includes(p.dir) && safeDirs.length) turn(p, safeDirs[Math.floor(r() * safeDirs.length)]);
}
const NAMES = ["mika", "zed", "Panda_9", "lumen", "Kiko", "orbitz", "nova", "tofu", "Rexy", "sable", "Juno", "pix", "Moss", "quill", "bunbun", "Vex", "cleo", "Okra", "rumble", "Ziggy", "Hal", "peach", "Taro", "wisp", "Bolt", "nyx", "Dot", "frodo22", "Inky", "maple"];
const COLORS = ["#e03131", "#1c7ed6", "#2f9e44", "#f08c00", "#ae3ec9", "#0c8599", "#e8590c", "#5f3dc4", "#c2255c", "#66a80f", "#1098ad", "#d6336c"];
// Land milestones (percent of the map): returns the highest one newly crossed going from prev to now, or 0.
const MILESTONES = [5, 10, 20, 35, 50, 75];
function milestone(prev, now) { let m = 0; for (const t of MILESTONES) if (prev < t && now >= t) m = t; return m; }
function shareText(best, kills, secs, rank) { return `Turf.io: claimed ${best.toFixed(1)}% of the map, ${kills} knockout${kills === 1 ? "" : "s"}, best rank #${rank}, alive ${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}. Beat it: https://hyeonguk-roh.github.io/games/turf/`; }
if (typeof module !== "undefined") module.exports = {milestone, shareText, MILESTONES, DIRS, newWorld, addPlayer, spawn, area, capture, turn, stepWorld, botThink, kill, NAMES, COLORS};
