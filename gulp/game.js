// Gulp: eat pellets and smaller blobs. Solo with bots, or share a room link to play with friends (peer-to-peer).
const WORLD = 2400, PELLETS = 320, BOTS = 14;
const BOT_NAMES = ["Mochi", "Blip", "Gloop", "Pebble", "Nugget", "Zork", "Bubbles", "Wobble", "Jelly", "Orbit", "Muffin", "Splat", "Quark", "Noodle", "Pip", "Dumpling"];
const COLORS = ["#ff5d73", "#ffb84d", "#7bd88f", "#4dc9ff", "#b18cff", "#ff7ad9", "#f4e04d", "#4df0c9"];
const radius = m => 4 * Math.sqrt(m) + 6;
const speed = m => 330 / m ** 0.3;
const rand = n => Math.random() * n;
const hashColor = s => COLORS[[...s].reduce((a, ch) => a + ch.charCodeAt(0), 0) % COLORS.length];

const c = document.getElementById("c"), ctx = c.getContext("2d");
const ui = id => document.getElementById(id);
let me = null, bots = [], pellets = [], others = new Map(), best = 0, aim = {x: 0, y: 0}, keys = {};
let net = null;
const cool = new Map();   // id -> time it was eaten; ignore stale network copies for 1.5 s
const fresh = id => !(performance.now() - (cool.get(id) || -1e9) < 1500);   // set when in a room: {send, eat, isHost, selfId}

function spawnPellet() { return {x: rand(WORLD), y: rand(WORLD), c: COLORS[Math.floor(rand(COLORS.length))]}; }
function newBot(i) { return {id: "b" + i + "-" + Math.floor(rand(1e6)), name: BOT_NAMES[i % BOT_NAMES.length], x: rand(WORLD), y: rand(WORLD), m: 8 + rand(40), tx: rand(WORLD), ty: rand(WORLD), think: 0}; }
function reset() { pellets = Array.from({length: PELLETS}, spawnPellet); bots = Array.from({length: BOTS}, (_, i) => newBot(i)); }

function start(name) {
  me = {id: "me", name: name || "You", x: rand(WORLD), y: rand(WORLD), m: 10, c: hashColor(name || "You")};
  best = 10; ui("menu").hidden = true; ui("dead").hidden = true; c.focus();
}
function die(by) {
  if (!me) return;
  ui("deadText").textContent = `${by} ate you. Your biggest size: ${Math.floor(best)}.`;
  me = null; ui("dead").hidden = false; ui("again").focus();
  net?.send({n: "", x: 0, y: 0, m: 0});
}

function moveToward(o, tx, ty, dt) {
  const dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy) || 1, v = speed(o.m) * dt * Math.min(1, d / 60);
  o.x = Math.max(0, Math.min(WORLD, o.x + dx / d * v)); o.y = Math.max(0, Math.min(WORLD, o.y + dy / d * v));
}
const canEat = (a, b) => a.m > b.m * 1.15 && Math.hypot(a.x - b.x, a.y - b.y) < radius(a.m);

function botBrain(b, dt, all) {
  if ((b.think -= dt) > 0) return;
  b.think = 0.4 + rand(0.4);
  let threat = null, prey = null;
  for (const o of all) {
    if (o === b) continue;
    const d = Math.hypot(o.x - b.x, o.y - b.y);
    if (d < 320 && o.m > b.m * 1.15 && (!threat || d < threat.d)) threat = {o, d};
    if (d < 260 && b.m > o.m * 1.15 && (!prey || d < prey.d)) prey = {o, d};
  }
  if (threat) { b.tx = b.x - (threat.o.x - b.x) * 3; b.ty = b.y - (threat.o.y - b.y) * 3; }
  else if (prey) { b.tx = prey.o.x; b.ty = prey.o.y; }
  else {   // ponytail: samples 25 pellets instead of a spatial index; fine at this world size
    let bestP = null, bd = Infinity;
    for (let k = 0; k < 25; k++) { const p = pellets[Math.floor(rand(pellets.length))], d = Math.hypot(p.x - b.x, p.y - b.y); if (d < bd) { bd = d; bestP = p; } }
    b.tx = bestP.x; b.ty = bestP.y;
  }
}

function eatPellets(o) {
  const r = radius(o.m);
  for (let i = 0; i < pellets.length; i++) {
    const p = pellets[i];
    if (Math.abs(p.x - o.x) < r && Math.abs(p.y - o.y) < r && Math.hypot(p.x - o.x, p.y - o.y) < r) { o.m += 1; pellets[i] = spawnPellet(); }
  }
}

function update(dt) {
  const peers = [...others.values()].filter(o => o.m > 0 && fresh(o.id));
  const runBots = !net || net.isHost();
  if (me) {
    let tx = me.x + aim.x * 400, ty = me.y + aim.y * 400;
    const kx = (keys.ArrowRight || keys.d ? 1 : 0) - (keys.ArrowLeft || keys.a ? 1 : 0), ky = (keys.ArrowDown || keys.s ? 1 : 0) - (keys.ArrowUp || keys.w ? 1 : 0);
    if (kx || ky) { tx = me.x + kx * 400; ty = me.y + ky * 400; aim = {x: kx, y: ky}; }
    moveToward(me, tx, ty, dt);
    eatPellets(me);
    if (me.m > 40) me.m -= me.m * 0.002 * dt;   // slow shrink keeps big players moving
    best = Math.max(best, me.m);
  }
  if (runBots) {
    const everyone = [...bots, ...(me ? [me] : []), ...peers];
    for (const b of bots) { botBrain(b, dt, everyone); moveToward(b, b.tx, b.ty, dt); eatPellets(b); if (b.m > 40) b.m -= b.m * 0.002 * dt; }
    for (let i = 0; i < bots.length; i++) {
      const b = bots[i];
      for (const o of bots) if (o !== b && canEat(b, o)) { b.m += o.m; Object.assign(o, newBot(i + BOTS), {m: 10}); }
      if (me && canEat(b, me)) { b.m += me.m; die(b.name); }
      for (const p of peers) if (fresh(p.id) && canEat(b, p)) { cool.set(p.id, performance.now()); b.m += p.m; p.m = 0; net.eat({by: b.name}, p.id); }
    }
  }
  if (!me) return;
  for (const b of bots) if (b.m > 0 && fresh(b.id) && canEat(me, b)) {
    me.m += b.m; cool.set(b.id, performance.now());
    if (runBots) Object.assign(b, newBot(bots.indexOf(b)), {m: 10}); else { b.m = 0; net.eat({bot: b.id}, net.hostId()); }
  }
  if (!runBots) for (const b of bots) if (b.m > 0 && canEat(b, me)) { die(b.name); return; }
  for (const p of peers) if (fresh(p.id) && canEat(me, p)) { cool.set(p.id, performance.now()); me.m += p.m; p.m = 0; net.eat({by: me.name}, p.id); }
}

function draw() {
  const W = c.width = c.clientWidth * devicePixelRatio, H = c.height = c.clientHeight * devicePixelRatio;
  const focus = me || {x: WORLD / 2, y: WORLD / 2, m: 10};
  const scale = devicePixelRatio * Math.max(0.45, 1 / (1 + (radius(focus.m) - radius(10)) / 160));
  ctx.fillStyle = "#0f1b2d"; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(scale, scale); ctx.translate(-focus.x, -focus.y);
  ctx.fillStyle = "#13233a"; ctx.fillRect(0, 0, WORLD, WORLD);
  ctx.strokeStyle = "#1c3150"; ctx.lineWidth = 1; ctx.beginPath();
  for (let g = 0; g <= WORLD; g += 60) { ctx.moveTo(g, 0); ctx.lineTo(g, WORLD); ctx.moveTo(0, g); ctx.lineTo(WORLD, g); }
  ctx.stroke();
  for (const p of pellets) { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill(); }
  const blobs = [...bots.filter(b => b.m > 0).map(b => ({...b, c: hashColor(b.name)})), ...[...others.values()].filter(o => o.m > 0), ...(me ? [me] : [])].sort((a, b) => a.m - b.m);
  for (const o of blobs) {
    const r = radius(o.m);
    ctx.fillStyle = o.c; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 7); ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.08); ctx.strokeStyle = "rgba(0,0,0,.25)"; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = `700 ${Math.max(12, r * 0.42)}px system-ui,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(o.name, o.x, o.y);
  }
  ctx.restore();
  const top = blobs.slice().sort((a, b) => b.m - a.m);
  ui("board").innerHTML = top.slice(0, 5).map((o, i) => `<li${o === me ? ' class="me"' : ""}>${i + 1}. ${o.name.replace(/[<&]/g, "")} <span>${Math.floor(o.m)}</span></li>`).join("")
    + (me && top.indexOf(me) >= 5 ? `<li class="me">${top.indexOf(me) + 1}. ${me.name.replace(/[<&]/g, "")} <span>${Math.floor(me.m)}</span></li>` : "");
}

let last = performance.now();
function frame(now) { const dt = Math.min(0.05, (now - last) / 1000); last = now; update(dt); draw(); requestAnimationFrame(frame); }

c.addEventListener("pointermove", e => { if (e.pointerType === "mouse" || e.buttons) { const r = c.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy) || 1; aim = {x: dx / d * Math.min(1, d / 150), y: dy / d * Math.min(1, d / 150)}; } });
c.addEventListener("pointerdown", e => c.dispatchEvent(new PointerEvent("pointermove", e)));
addEventListener("keydown", e => { keys[e.key] = true; }); addEventListener("keyup", e => { keys[e.key] = false; });

// ---------- Rooms (peer-to-peer, no server of ours) ----------
async function joinNet(roomId) {
  const {joinRoom} = await import("https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm");
  const room = joinRoom({appId: "hyeonguk-roh.github.io/games/gulp", identity: "none"}, roomId);
  const selfId = (await room.getSelf()).peerId;
  const st = room.makeAction("st"), bt = room.makeAction("bots"), ea = room.makeAction("eat");
  const hostId = () => [selfId, ...Object.keys(room.getPeers())].sort()[0];
  net = {selfId, hostId, isHost: () => hostId() === selfId, send: d => st.send(d), eat: (d, to) => ea.send(d, {target: to})};
  st.onMessage((d, {peerId}) => others.set(peerId, {id: peerId, name: String(d.n).slice(0, 16), x: +d.x, y: +d.y, m: +d.m, c: hashColor(String(d.n)), t: performance.now()}));
  bt.onMessage((list, {peerId}) => { if (peerId === hostId() && !net.isHost()) bots = list.filter(([id]) => fresh(id)).map(([id, name, x, y, m]) => ({id, name, x, y, m})); });
  ea.onMessage((d, {peerId}) => {
    if (d.bot && net.isHost()) { const b = bots.find(x => x.id === d.bot); if (b) Object.assign(b, newBot(bots.indexOf(b)), {m: 10}); }
    else if (d.by && me) die(String(d.by).slice(0, 16));
  });
  room.onPeerLeave(({peerId}) => others.delete(peerId));
  room.onPeerJoin(() => ui("count").textContent = Object.keys(room.getPeers()).length + 1);
  room.onPeerLeave(() => ui("count").textContent = Object.keys(room.getPeers()).length + 1);
  setInterval(() => {
    if (me) st.send({n: me.name, x: Math.round(me.x), y: Math.round(me.y), m: Math.round(me.m * 10) / 10});
    if (net.isHost()) bt.send(bots.map(b => [b.id, b.name, Math.round(b.x), Math.round(b.y), Math.round(b.m * 10) / 10]));
    for (const [id, o] of others) if (performance.now() - o.t > 4000) others.delete(id);
  }, 100);
}

const params = new URLSearchParams(location.hash.slice(1)), roomId = params.get("room");
ui("name").value = localStorage.getItem("gulp-name") || "";
const go = () => { const n = ui("name").value.trim().slice(0, 16); localStorage.setItem("gulp-name", n); start(n); };
ui("form").onsubmit = e => { e.preventDefault(); go(); };
ui("again").onclick = go;
ui("friends").onclick = () => { location.hash = "room=" + Math.random().toString(36).slice(2, 8); location.reload(); };
if (roomId) {
  ui("roombar").hidden = false; ui("friends").hidden = true;
  ui("copy").onclick = async () => { await navigator.clipboard.writeText(location.href); ui("copy").textContent = "Link copied"; };
  joinNet(roomId).catch(() => { ui("roombar").textContent = "Couldn't connect to the room. Playing with bots only."; });
}
reset(); requestAnimationFrame(frame);
