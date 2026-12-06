// The living cross-section of the colony. Draws tunnels, chambers and walking ants from the game state.
function Hill(cv, getState) {
  const W = 640, H = 250, GROUND = 60, ctx = cv.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  ctx.scale(cv.width / W, cv.height / H);
  let nodes, pebbles, ants = [], seed;
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // Each colony digs its own layout: chamber 0 is the entrance, each new chamber hangs off an earlier one.
  function reset(s) {
    seed = s.colonies + 1; const r = rng(seed * 7919);
    nodes = [{x: W / 2, y: GROUND, rx: 0, ry: 0, parent: -1}];
    for (let tries = 0; nodes.length < 16 && tries < 2000; tries++) {
      const p = Math.floor(r() * nodes.length), P = nodes[p];
      const x = Math.max(40, Math.min(W - 40, P.x + (r() - 0.5) * 220)), y = Math.max(GROUND + 35, Math.min(H - 25, P.y + 25 + r() * 45));
      if (nodes.some(n => Math.hypot(n.x - x, n.y - y) < 50)) continue;
      nodes.push({x, y, rx: 18 + r() * 16, ry: 9 + r() * 6, parent: p});
    }
    pebbles = Array.from({length: 70}, () => [r() * W, GROUND + 6 + r() * (H - GROUND), 1 + r() * 2.5]);
    ants = [];
  }
  // More chambers open as total food grows (one per power of ten, roughly).
  const opened = s => Math.min(nodes.length, 2 + Math.floor(Math.log10(s.total + 1) * 0.95));
  const neighbours = (i, k) => nodes.map((n, j) => j).filter(j => j < k && (nodes[j].parent === i || nodes[i].parent === j));

  function syncAnts(s, k) {
    const want = {worker: Math.min(120, Math.max(1, Math.ceil(s.worker))), nurse: Math.min(30, Math.ceil(s.nurse)), queen: Math.min(4, Math.ceil(s.queen))};
    for (const kind of ["worker", "nurse", "queen"]) {
      const have = ants.filter(a => a.kind === kind);
      for (let i = have.length; i < want[kind]; i++) {
        const home = kind === "worker" ? 0 : 1 + Math.floor(Math.random() * Math.max(1, k - 1));
        ants.push({kind, at: home, x: nodes[home].x, y: nodes[home].y, tx: nodes[home].x, ty: nodes[home].y, dir: Math.random() * 7, carry: false,
          speed: kind === "worker" ? 40 + Math.random() * 25 : kind === "nurse" ? 12 : 4});
      }
      if (have.length > want[kind]) ants = ants.filter(a => a.kind !== kind || have.indexOf(a) < want[kind]);
    }
  }

  // Each ant walks straight at a target; workers hop between connected chambers, others potter in their own.
  function retarget(a, k) {
    if (a.kind === "worker") {
      const nb = neighbours(a.at, k);
      if (nb.length) { const to = nb[Math.floor(Math.random() * nb.length)]; a.carry = to === 0 && Math.random() < 0.7; a.at = to; a.tx = nodes[to].x; a.ty = nodes[to].y; return; }
    }
    const n = nodes[a.at]; a.tx = n.x + (Math.random() - 0.5) * n.rx * 1.4; a.ty = n.y + (Math.random() - 0.2) * n.ry * 0.7;
  }
  function move(a, dt, k) {
    if (a.at >= k) { a.at = 0; a.x = nodes[0].x; a.y = nodes[0].y; a.tx = a.x; a.ty = a.y; }
    const d = Math.hypot(a.tx - a.x, a.ty - a.y);
    if (d < 0.5) { retarget(a, k); return; }
    if (still) return;
    const st = Math.min(d, a.speed * dt);
    a.dir = Math.atan2(a.ty - a.y, a.tx - a.x); a.x += Math.cos(a.dir) * st; a.y += Math.sin(a.dir) * st;
  }

  function ant(a) {
    const size = a.kind === "queen" ? 2.6 : a.kind === "nurse" ? 1.3 : 1.4;
    ctx.save(); ctx.translate(a.x, a.y - 2); ctx.rotate(a.dir); ctx.scale(size, size);
    ctx.fillStyle = a.kind === "nurse" ? "#e9d8c2" : a.kind === "queen" ? "#ff9a5c" : "#f0b46a";
    ctx.beginPath(); ctx.ellipse(-3.2, 0, 2.6, 1.9, 0, 0, 7); ctx.ellipse(0, 0, 1.4, 1.2, 0, 0, 7); ctx.ellipse(2.6, 0, 1.5, 1.4, 0, 0, 7); ctx.fill();
    if (a.carry) { ctx.fillStyle = "#7cc36b"; ctx.beginPath(); ctx.ellipse(5, -0.5, 2.6, 1.6, 0.5, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    const s = getState(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const k = opened(s);
    // Soil, surface and sky.
    ctx.fillStyle = "#4a3426"; ctx.fillRect(0, 0, W, GROUND);
    ctx.fillStyle = "#3a281c"; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#33231a"; for (const [x, y, r] of pebbles) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    const mound = Math.min(46, 6 + Math.log10(s.total + 1) * 3);
    ctx.fillStyle = "#5a4130"; ctx.beginPath(); ctx.ellipse(W / 2, GROUND, mound * 2.2, mound, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = "#7cc36b"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let x = 3; x < W; x += 7) if (Math.abs(x - W / 2) > mound * 2.2) { ctx.moveTo(x, GROUND); ctx.lineTo(x + ((x * 13) % 5) - 2, GROUND - 6 - ((x * 7) % 6)); }
    ctx.stroke();
    // Tunnels then chambers.
    ctx.strokeStyle = "#1f150e"; ctx.lineCap = "round"; ctx.lineWidth = 9; ctx.beginPath();
    for (let i = 1; i < k; i++) { const n = nodes[i], p = nodes[n.parent]; ctx.moveTo(p.x, p.y); ctx.lineTo(n.x, n.y); }
    ctx.moveTo(W / 2, GROUND - mound + 2); ctx.lineTo(W / 2, GROUND); ctx.stroke();
    ctx.fillStyle = "#1f150e";
    for (let i = 1; i < k; i++) { const n = nodes[i]; ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx, n.ry, 0, 0, 7); ctx.fill(); }
    // The first chamber is the larder: its pile grows with stored food.
    if (k > 1) {
      const n = nodes[1], pile = Math.min(1, Math.log10(s.food + 1) / 12);
      ctx.fillStyle = "#6aa95a"; ctx.beginPath(); ctx.ellipse(n.x, n.y + n.ry * 0.6, n.rx * 0.9 * pile, n.ry * 0.9 * pile, 0, Math.PI, 0); ctx.fill();
    }
    syncAnts(s, k);
    for (const a of ants) { move(a, dt, k); ant(a); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {reset};
}
