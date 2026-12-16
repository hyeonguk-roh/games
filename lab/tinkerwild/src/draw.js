'use strict';
// Everything on the canvas. World units are metres; cam.z is CSS pixels per metre. Never use shadowBlur (it stalls).
const cv = document.getElementById('c'), cx2 = cv.getContext('2d');
const INK = '#1d2547', cam = { x: 0, y: 0, z: 22, want: 22, zoom: 1 };
let W = 0, H = 0, DPR = 1;
function resize() { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), tint = (h, t) => css(mix(rgb(h), t > 0 ? [255, 255, 255] : [20, 18, 50], Math.abs(t)));
const screenX = x => (x - cam.x) * cam.z + W / 2, screenY = y => (y - cam.y) * cam.z + H / 2;
const worldX = x => (x - W / 2) / cam.z + cam.x, worldY = y => (y - H / 2) / cam.z + cam.y;

// --- part sprites, drawn once per part and colour in cell units ---
const SP = 64, SZ = 2.6, sprites = new Map();
const BASECOL = { wood: '#d9955a', wedge: '#d9955a', steel: '#93a3bd', titan: '#e6d9ff', glass: '#bfeaf7', balloon: '#e8503a', wing: '#f4f1e8', flag: '#e8503a', core: '#2f7de1' };
function sprite(id, col) {
  const k = id + col; let s = sprites.get(k); if (s) return s;
  s = mk(SP * SZ, SP * SZ); const c = s.getContext('2d'); c.translate(SP * SZ / 2, SP * SZ / 2); c.scale(SP, SP); c.lineJoin = c.lineCap = 'round';
  paintPart(c, id, PAINT[col] || BASECOL[id] || '#f7b32b'); sprites.set(k, s); return s;
}
function paintPart(c, id, col) {
  const shape = (pts, f, w = .07) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); if (f) { c.fillStyle = f; c.fill(); } if (w) { c.strokeStyle = INK; c.lineWidth = w; c.stroke(); } };
  const rect = (x, y, w, h, f, r = .06, lw = .07) => { c.beginPath(); c.roundRect(x, y, w, h, r); if (f) { c.fillStyle = f; c.fill(); } if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); } };
  const circ = (x, y, r, f, lw = .07) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (f) { c.fillStyle = f; c.fill(); } if (lw) { c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); } };
  const line = (pts, s = INK, w = .06) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.strokeStyle = s; c.lineWidth = w; c.stroke(); };
  const box = (f, x = -.47, y = -.47, w = .94, h = .94) => { rect(x, y, w, h, f, .08, 0); rect(x, y + h * .72, w, h * .28, tint(f, -.22), .08, 0); rect(x + .05, y + .05, w - .1, h * .12, tint(f, .4), .05, 0); rect(x, y, w, h, null, .08); };
  const bolt = (x, y) => circ(x, y, .045, INK, 0);
  switch (id) {
    case 'core': box(col); c.save(); rect(-.3, -.34, .6, .5, '#bfeaf7', .2); circ(0, -.04, .15, '#ffcf9e', .05); c.beginPath(); c.arc(0, -.07, .16, Math.PI, 0); c.fillStyle = '#e8503a'; c.fill(); circ(.05, -.03, .025, INK, 0); circ(-.05, -.03, .025, INK, 0); c.restore(); line([[-.2, -.22], [-.12, -.3]], '#fff', .06); rect(-.2, .26, .4, .1, '#ffd02e', .04, .04); break;
    case 'wood': box(col); line([[-.34, -.1], [.1, -.1]], tint(col, -.3), .05); line([[-.1, .1], [.34, .1]], tint(col, -.3), .05); bolt(-.34, -.28); bolt(.34, -.28); break;
    case 'wedge': shape([[-.47, -.47], [.47, .47], [-.47, .47]], col); shape([[-.43, .24], [.2, .24], [.4, .43], [-.43, .43]], tint(col, -.22), 0); line([[-.36, -.24], [.12, .24]], tint(col, .4), .07); shape([[-.47, -.47], [.47, .47], [-.47, .47]]); break;
    case 'steel': box(col); rect(-.28, -.22, .56, .4, tint(col, -.12), .05, .04); for (const x of [-.36, .36]) for (const y of [-.32, .34]) bolt(x, y); break;
    case 'titan': box(col); shape([[0, -.28], [.28, 0], [0, .28], [-.28, 0]], tint(col, .5), .05); line([[-.1, -.06], [0, -.16]], '#fff', .06); break;
    case 'glass': c.globalAlpha = .75; rect(-.47, -.47, .94, .94, col, .08); c.globalAlpha = 1; rect(-.47, -.47, .94, .94, null, .08); line([[-.3, .05], [.05, -.3]], '#fff', .08); line([[-.1, .2], [.2, -.1]], '#fff', .05); break;
    case 'eye': circ(0, 0, .46, '#fff'); break; // pupil moves, see drawBody
    case 'flag': line([[-.36, .5], [-.36, -.5]], INK, .12); shape([[-.32, -.46], [.46, -.22], [-.32, .06]], col); break;
    case 'lamp': rect(-.2, .16, .4, .34, '#6b7590'); circ(0, -.08, .32, '#fff3b0'); circ(-.08, -.16, .09, '#fff', 0); break;
    case 'wheel': case 'bigwheel': {
      const R = PARTS[id].r - .03, big = id === 'bigwheel'; circ(0, 0, R, '#39405c'); if (big) for (let i = 0; i < 10; i++) { c.save(); c.rotate(i * .628); rect(R - .13, -.1, .16, .2, '#262c47', .03, .05); c.restore(); }
      circ(0, 0, R * .58, col, .06); for (let i = 0; i < 5; i++) { const a = i * 1.257; circ(Math.cos(a) * R * .36, Math.sin(a) * R * .36, R * .1, INK, 0); } circ(0, 0, R * .14, '#fff', .05); break; }
    case 'prop': box(col, -.47, -.34, .7, .68); shape([[.22, -.16], [.5, -.07], [.5, .07], [.22, .16]], '#6b7590'); break;
    case 'thruster': shape([[.42, -.36], [-.1, -.36], [-.16, -.2], [-.5, -.42], [-.5, .42], [-.16, .2], [-.1, .36], [.42, .36]], '#8391ad'); rect(-.08, -.36, .52, .72, col, .08); rect(.04, -.36, .14, .72, '#fff', 0, .04); line([[-.42, -.2], [-.42, .2]], '#ffb35c', .06); break;
    case 'wing': shape([[-.5, -.02], [-.5, .12], [.36, .12], [.5, .02], [.3, -.12], [-.2, -.12]], col); line([[-.38, -.0], [.3, -.0]], tint(col, -.25), .05); break;
    case 'balloon': c.beginPath(); c.ellipse(0, -.08, .56, .62, 0, 0, 7); c.fillStyle = col; c.fill(); c.save(); c.clip(); c.beginPath(); c.ellipse(.14, .08, .6, .62, 0, 0, 7); c.rect(-2, -2, 4, 4); c.fillStyle = tint(col, -.2); c.globalAlpha = .0; c.fill(); c.globalAlpha = 1; c.beginPath(); c.ellipse(0, -.08, .24, .62, 0, 0, 7); c.fillStyle = '#fff8ea'; c.fill(); c.restore(); c.beginPath(); c.ellipse(0, -.08, .56, .62, 0, 0, 7); c.strokeStyle = INK; c.lineWidth = .07; c.stroke(); line([[-.34, -.34], [-.2, -.5]], '#fff', .08); break;
    case 'pontoon': rect(-.5, -.34, 1, .68, '#f2a03d', .3); rect(-.1, -.34, .2, .68, '#fff', 0, .05); line([[-.34, -.16], [-.2, -.16]], '#fff', .07); break;
    case 'hover': rect(-.1, -.4, .5, .8, col, .1); shape([[-.1, -.46], [-.42, -.34], [-.42, .34], [-.1, .46]], '#5b6788'); line([[-.46, -.22], [-.46, .22]], '#5fe3e0', .1); break;
    case 'spring': rect(.2, -.42, .26, .84, '#8391ad'); line([[.16, -.2], [.02, .2], [-.1, -.2], [-.22, .2], [-.32, -.2]], INK, .13); line([[.16, -.2], [.02, .2], [-.1, -.2], [-.22, .2], [-.32, -.2]], col, .06); rect(-.5, -.4, .16, .8, '#39405c'); break;
    case 'gyro': box('#4c5878'); circ(0, 0, .33, '#fff', .06); c.save(); c.rotate(.5); c.beginPath(); c.ellipse(0, 0, .33, .12, 0, 0, 7); c.strokeStyle = '#2f7de1'; c.lineWidth = .08; c.stroke(); c.restore(); circ(0, 0, .09, '#e8503a', .05); break;
    case 'grapple': box('#4c5878', -.47, -.1, .94, .57); circ(0, -.05, .3, col); break;
    case 'battery': box('#58b368'); rect(-.2, -.5, .4, .12, '#8391ad', .03, .05); shape([[.06, -.26], [-.18, .06], [-.02, .06], [-.08, .32], [.18, -.02], [.02, -.02]], '#ffe14a', .045); break;
    case 'solar': shape([[-.5, -.2], [.5, -.2], [.5, .04], [-.5, .04]], '#2457e6'); for (const x of [-.25, 0, .25]) line([[x, -.18], [x, .02]], '#a9c8ff', .04); rect(-.1, .04, .2, .44, '#8391ad'); break;
    case 'reactor': box('#4c5878'); circ(0, 0, .34, '#9cf04d', .06); for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, .28, i * 2.094 - .5, i * 2.094 + .5); c.closePath(); c.fillStyle = INK; c.fill(); } circ(0, 0, .08, '#9cf04d', .05); break;
    case 'drill': rect(-.5, -.34, .36, .68, col); shape([[-.14, -.42], [.72, 0], [-.14, .42]], '#b9c4d8'); for (const t of [.12, .42, .7]) line([[-.14 + t * .86, -.42 * (1 - t)], [-.14 + t * .62, .42 * (1 - t * .72)]], '#5b6788', .07); break;
    case 'magnet': c.beginPath(); c.arc(0, .04, .3, 0, Math.PI); c.strokeStyle = INK; c.lineWidth = .36; c.stroke(); c.strokeStyle = '#e8503a'; c.lineWidth = .24; c.stroke(); for (const x of [-.42, .18]) { rect(x, -.42, .24, .46, '#e8503a', 0); rect(x, -.42, .24, .18, '#fff', 0, .05); } break;
    case 'repair': box('#f4f1e8'); rect(-.1, -.32, .2, .64, '#e8503a', .03, 0); rect(-.32, -.1, .64, .2, '#e8503a', .03, 0); break;
    case 'decoupler': rect(-.47, -.4, .5, .8, '#4c5878'); rect(.08, -.4, .34, .8, col, .04); for (const y of [-.22, .05]) shape([[.12, y], [.38, y], [.38, y + .13], [.12, y + .13]], INK, 0); break;
    case 'anchor': box('#4c5878'); circ(0, -.24, .09, null, .08); line([[0, -.14], [0, .3]], '#fff', .1); line([[-.18, -.02], [.18, -.02]], '#fff', .08); c.beginPath(); c.arc(0, .02, .28, .3, Math.PI - .3); c.strokeStyle = '#fff'; c.lineWidth = .1; c.stroke(); break;
    case 'shield': box('#4c5878'); shape([[0, -.34], [.3, -.22], [.24, .14], [0, .36], [-.24, .14], [-.3, -.22]], '#8fe9ff', .06); break;
    case 'tnt': box('#e8503a'); rect(-.47, -.17, .94, .34, '#fff', 0, .05); c.fillStyle = INK; c.font = '900 .32px "Lilita One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TNT', 0, .02); break;
    case 'mount': break; // drawn by the big part it belongs to
    case 'barrel': box('#4c5878'); rect(-.5, -.15, 1, .3, '#8391ad', .05); for (const x of [-.25, .25]) rect(x - .05, -.2, .1, .4, '#5b6788', .02, .04); break;
    case 'loader': box('#f7b32b'); for (const x of [-.24, 0, .24]) { rect(x - .08, -.28, .16, .44, '#ffe14a', .05, .04); rect(x - .08, .1, .16, .1, '#c77b2a', 0, .03); } break;
    case 'boom': box('#e8503a'); shape([[0, -.32], [.09, -.1], [.32, -.12], [.13, .04], [.22, .28], [0, .13], [-.22, .28], [-.13, .04], [-.32, -.12], [-.09, -.1]], '#ffe14a', .05); break;
    case 'pierce': box('#4c5878'); shape([[-.34, -.07], [.1, -.07], [.1, -.22], [.36, 0], [.1, .22], [.1, .07], [-.34, .07]], '#fff', .05); break;
    case 'lead': box('#5d6275'); rect(-.3, -.16, .6, .3, '#7d8398', .05, .05); break;
    case 'foam': box('#fff1b8'); for (const [x, y, r] of [[-.2, -.15, .1], [.18, -.05, .13], [-.05, .2, .08], [.25, .25, .06]]) circ(x, y, r, '#ffe27a', .04); break;
    case 'ion': shape([[-.5, -.3], [-.2, -.2], [-.2, .2], [-.5, .3]], '#5b6788'); rect(-.2, -.38, .66, .76, col, .12); circ(.13, 0, .18, '#8fe9ff', .05); break;
    case 'warp': box('#3b2f6b'); circ(0, 0, .3, '#c79bff', .06); shape([[.12, -.18], [.4, 0], [.12, .18]], '#fff', .05); break;
    case 'saw': box('#4c5878'); for (let i = 0; i < 8; i++) { c.save(); c.translate(.2, 0); c.rotate(i * .785); shape([[.26, -.1], [.44, 0], [.26, .1]], '#d8dfeb', .04); c.restore(); } circ(.2, 0, .3, '#d8dfeb', .06); circ(.2, 0, .07, INK, 0); break;
    default: box('#4c5878'); circ(0, 0, .36, '#39405c', .06); circ(0, 0, .27, { coil: '#5fe3e0', scatter: '#58b368', gun: '#f7b32b', cannon: '#e8503a', laser: '#f28fb5', missile: '#f4f1e8', dirt: '#a8693f' }[id] || col); circ(-.08, -.09, .07, 'rgba(255,255,255,.6)', 0); // a square body with a turret ring on top
  }
}
const BARREL = { coil: [.2, 1.05, '#bfe6ff'], scatter: [.3, .7, '#5b6788'], gun: [.16, .85, '#5b6788'], cannon: [.34, 1, '#5b6788'], laser: [.18, .8, '#ffb9dd'], missile: [.42, .62, '#8391ad'], dirt: [.4, .7, '#8a6a55'], grapple: [.14, .72, '#8391ad'] };

// Draws one part at the origin of the current transform, 1 unit per cell.
const THIN = new Set(['wing', 'wheel', 'bigwheel', 'prop', 'eye', 'lamp', 'solar', 'balloon']);
function drawPart(c, p, b, has = b && ((x, y) => b.map.has(key(x, y)))) { // has(x, y): is there a part there to bolt on to?
  const s = sprite(p.id, p.col), P = PARTS[p.id]; c.save(); if (p.id === 'mount') return c.restore();
  const z = p.s || 1; if (z > 1) { c.translate((z - 1) / 2, (z - 1) / 2); c.scale(z, z); } // a big part fills its whole square
  if (has && THIN.has(p.id)) for (const [dx, dy] of DIRS) if (has(p.x + dx, p.y + dy)) for (const [w, col] of [[.3, INK], [.16, '#8391ad']]) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.moveTo(0, 0); c.lineTo(dx * .5, dy * .5); c.stroke(); }
  const bar = BARREL[p.id];
  if (bar) {
    c.drawImage(s, -SZ / 2, -SZ / 2, SZ, SZ); c.rotate(b ? p.aim : 0); const k = Math.max(0, p.sq || 0) * .18;
    c.fillStyle = bar[2]; c.strokeStyle = INK; c.lineWidth = .07; c.beginPath(); c.roundRect(.05 - k, -bar[0] / 2, bar[1], bar[0], .05); c.fill(); c.stroke();
    if (p.id === 'cannon') { c.beginPath(); c.roundRect(bar[1] - .12 - k, -.23, .2, .46, .05); c.fill(); c.stroke(); } c.restore(); return;
  }
  if (P.r) { c.rotate(p.spin || 0); c.drawImage(s, -SZ / 2, -SZ / 2, SZ, SZ); c.restore(); return; }
  c.rotate(p.rot * Math.PI / 2);
  if ((p.id === 'thruster' || p.id === 'ion') && p.on) { const f = .9 + Math.random() * .7; for (const [w, l, col] of p.id === 'ion' ? [[.2, f * .9, '#8fe9ff'], [.1, f * .6, '#fff']] : [[.36, f * 1.3, '#ff7a3c'], [.22, f * .85, '#ffe14a']]) { c.beginPath(); c.moveTo(-.45, -w); c.quadraticCurveTo(-.6 - l * .5, -w, -.5 - l, 0); c.quadraticCurveTo(-.6 - l * .5, w, -.45, w); c.fillStyle = col; c.fill(); } }
  if (p.id === 'spring' && p.sq > 0) { c.translate(-p.sq * .3, 0); }
  if (p.id === 'saw' && p.on) c.translate(0, Math.sin((p.spin || 0) * 3) * .03);
  if (p.id === 'drill' && p.on) c.translate(0, Math.sin((p.spin || 0) * 3) * .04);
  c.drawImage(s, -SZ / 2, -SZ / 2, SZ, SZ);
  if (p.id === 'prop') { const k = p.on ? Math.cos(p.spin) : .9; c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = .06; c.beginPath(); c.ellipse(.5, 0, .08, Math.abs(k) * .72 + .06, 0, 0, 7); c.fill(); c.stroke(); if (p.on) { c.globalAlpha = .25; c.beginPath(); c.ellipse(.5, 0, .1, .78, 0, 0, 7); c.fill(); c.globalAlpha = 1; } c.fillStyle = '#e8503a'; c.beginPath(); c.arc(.54, 0, .1, 0, 7); c.fill(); c.stroke(); }
  if (p.id === 'eye') { c.rotate(-p.rot * Math.PI / 2 - (b ? b.a : 0)); const a = b ? clamp(b.vx * .02, -.2, .2) : 0, q = b ? clamp(b.vy * .02, -.2, .2) : .16; c.fillStyle = INK; c.beginPath(); c.arc(-a, b ? .16 - q : .16, .22, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-a + .07, .02 + (b ? .06 - q : .06), .06, 0, 7); c.fill(); }
  if (p.id === 'hover' && p.on) { c.fillStyle = 'rgba(95,227,224,.35)'; c.beginPath(); c.moveTo(-.45, -.25); c.lineTo(-1.3, -.5); c.lineTo(-1.3, .5); c.lineTo(-.45, .25); c.fill(); }
  c.restore();
}
function drawBody(c, b) {
  c.save(); c.translate(screenX(b.x), screenY(b.y)); c.rotate(b.a); c.scale(cam.z, cam.z); c.translate(-b.cx, -b.cy);
  if (!b.core && !b.fixed && b.team === 1) c.globalAlpha = clamp(14 - b.age, 0, 1);
  for (const pass of [0, 1]) for (const p of b.parts) { // wheels and turrets go on top
    if (!!(PARTS[p.id].r || BARREL[p.id]) !== !!pass) continue;
    c.save(); c.translate(p.x, p.y); drawPart(c, p, b); const z = p.s || 1; if (z > 1) { c.translate((z - 1) / 2, (z - 1) / 2); c.scale(z, z); }
    const f = p.hp / ps(p).hp;
    if (f < .7) { c.strokeStyle = INK; c.lineWidth = .06; c.beginPath(); c.moveTo(-.3, -.35); c.lineTo(-.05, -.05); c.lineTo(-.2, .15); if (f < .4) { c.moveTo(.35, -.2); c.lineTo(.05, .05); c.lineTo(.2, .4); } c.stroke(); }
    if (p.flash > 0) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-.48, -.48, .96, .96); }
    c.restore();
  }
  if (b.shield) for (const p of b.parts) if (p.id === 'shield' && p.on && !(p.down > 0)) { const P = ps(p), o = ((p.s || 1) - 1) / 2, k = (p.sp ?? P.pool) / P.pool; c.beginPath(); c.arc(p.x + o, p.y + o, P.rad, 0, 7); c.fillStyle = `rgba(143,233,255,${(b.bub > 0 ? .3 : .1) * (.4 + k * .6)})`; c.fill(); c.strokeStyle = `rgba(190,245,255,${.25 + k * .45})`; c.lineWidth = .08; c.stroke(); }
  if (b.bub > 0) b.bub -= .016;
  c.restore();
  if (b.hook) { const [x, y] = toWorld(b, b.hook.p.x, b.hook.p.y); c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(screenX(x), screenY(y)); c.lineTo(screenX(b.hook.x), screenY(b.hook.y)); c.stroke(); c.fillStyle = '#ffd02e'; c.beginPath(); c.arc(screenX(b.hook.x), screenY(b.hook.y), 5, 0, 7); c.fill(); c.stroke(); }
}

// --- terrain: marching squares into one cached picture per chunk ---
const PX = 16, TMP = mk(CH * PX, CH * PX);
const BANDS = [[2.2, .0], [7, .22], [15, .42], [30, .62], [60, .82], [120, 1]];
function paintChunk(c) {
  c.stale = false; c.at = performance.now(); c.img ||= mk(CH * PX, CH * PX);
  const g = c.img.getContext('2d'), t = TMP.getContext('2d'), X = c.cx * CH, Y = c.cy * CH, space = Y < -700 * WY;
  for (const k of [g, t]) { k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, CH * PX, CH * PX); k.setTransform(PX, 0, 0, PX, -X * PX, -Y * PX); k.lineCap = k.lineJoin = 'round'; }
  const segs = []; t.globalCompositeOperation = 'source-over'; t.beginPath(); let any = false;
  for (let y = Y - 1; y <= Y + CH; y++) for (let x = X - 1; x <= X + CH; x++) {
    const v = [node(x, y), node(x + 1, y), node(x + 1, y + 1), node(x, y + 1)], n = (v[0] > 0) + (v[1] > 0) + (v[2] > 0) + (v[3] > 0);
    if (!n) continue; any = true; if (n === 4) { t.rect(x, y, 1, 1); continue; }
    const P = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], out = [], cross = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] > 0) out.push(P[i]); if (v[i] > 0 !== v[j] > 0) { const k = v[i] / (v[i] - v[j]), q = [lerp(P[i][0], P[j][0], k), lerp(P[i][1], P[j][1], k)]; out.push(q); cross.push(q); } }
    out.forEach((p, i) => i ? t.lineTo(p[0], p[1]) : t.moveTo(p[0], p[1])); t.closePath();
    const up = v[0] + v[1] < v[2] + v[3] && Math.abs(v[2] + v[3] - v[0] - v[1]) > Math.abs(v[1] + v[2] - v[0] - v[3]) * .6;
    for (let i = 0; i + 1 < cross.length; i += 2) segs.push([cross[i], cross[i + 1], up, x, y]);
  }
  // The dark back wall of caves and tunnels
  if (!space && Y + CH > surfaceY(X + 16) - 40) {
    g.beginPath(); g.moveTo(X - 1, Y + CH + 1); for (let x = X - 1; x <= X + CH + 1; x++) g.lineTo(x, Math.max(Y - 2, surfaceY(x) + .6)); g.lineTo(X + CH + 1, Y + CH + 1); g.closePath();
    g.fillStyle = tint(BIOMES[biomeAt(X + 16)].deep, -.35); if (surfaceY(X + 16) < 4) { g.fill(); g.fillStyle = 'rgba(255,255,255,.04)'; for (let i = 0; i < 26; i++) { const x = X + hash(X + i, Y) * CH, y = Y + hash(X, Y + i) * CH; if (y > surfaceY(x) + 2) g.fillRect(x, y, 1.5 + hash(i, X) * 2, .5); } }
  }
  if (!any) return;
  t.fillStyle = '#000'; t.fill(); t.globalCompositeOperation = 'source-atop';
  if (space) { t.fillStyle = '#b9b2cf'; t.fillRect(X, Y, CH, CH); }
  else {
    const isle = Y + CH < surfaceY(X + 16) - 25, B = BIOMES[biomeAt(X + 16)], nb = [BIOMES[biomeAt(X)], BIOMES[biomeAt(X + CH)]];
    for (let h = 0; h < 2; h++) { t.fillStyle = nb[h].earth; t.fillRect(X + h * 16, Y, 16.1, CH); }
    if (isle) { t.fillStyle = BIOMES.meadow.earth; t.fillRect(X, Y, CH, CH); }
    else for (const [d, k] of BANDS) { t.beginPath(); t.moveTo(X - 1, Y + CH + 1); for (let x = X - 1; x <= X + CH + 1; x++) t.lineTo(x, surfaceY(x) + d + noise(x / 6, d) * d * .16); t.lineTo(X + CH + 1, Y + CH + 1); t.closePath(); t.fillStyle = css(mix(rgb(tint0(B.earth, -.1)), rgb(B.deep), k)); t.fill(); }
  }
  for (let i = 0; i < 90; i++) { const x = X + 1 + hash(X + i, Y + 7) * (CH - 2), y = Y + .7 + hash(X + 7, Y + i) * (CH - 1.4), r = .12 + hash(i, X ^ Y) * .4; t.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(20,10,40,.12)'; t.beginPath(); t.ellipse(x, y, r * 1.5, r, 0, 0, 7); t.fill(); }
  t.lineWidth = .1;
  for (let y = Y - 1; y <= Y + CH; y++) for (let x = X - 1; x <= X + CH; x++) { // ore lumps
    if (node(x, y) <= 0) continue; const o = oreAt(x, y); if (o < 0) continue;
    const a = hash(x, y) * 6, r = .26 + hash(y, x) * .34, u = x + (hash(x, y + 60) - .5) * .7, v = y + (hash(x + 60, y) - .5) * .7, col = ORES[o][2]; t.beginPath(); for (let i = 0; i < 5; i++) t.lineTo(u + Math.cos(a + i * 1.257) * r, v + Math.sin(a + i * 1.257) * r); t.closePath(); t.fillStyle = col; t.fill(); t.strokeStyle = INK; t.stroke(); t.fillStyle = 'rgba(255,255,255,.7)'; t.fillRect(u - .14, v - .16, .12, .12);
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(TMP, 0, 0); g.setTransform(PX, 0, 0, PX, -X * PX, -Y * PX);
  g.beginPath(); for (const [a, b] of segs) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.strokeStyle = 'rgba(29,37,71,.75)'; g.lineWidth = .16; g.stroke();
  for (const [off, w, k] of [[.22, .62, -.25], [.06, .42, 0]]) for (const [a, b, up, x, y] of segs) { // turf on ground that has not been dug away
    if (!up) continue; let col; if (space) col = '#e9e4f5'; else if (y < surfaceY(x) - 25) col = BIOMES.meadow.top; else { if (y - surfaceY(x) > 1.6 || y - surfaceY(x) < -2.5) continue; col = BIOMES[biomeAt(x)].top; }
    g.beginPath(); g.moveTo(a[0], a[1] + off); g.lineTo(b[0], b[1] + off); g.strokeStyle = k ? tint(col, k) : col; g.lineWidth = w; g.stroke();
  }
}
const tint0 = (h, t) => '#' + mix(rgb(h), t > 0 ? [255, 255, 255] : [20, 18, 50], Math.abs(t)).map(v => (v | 0).toString(16).padStart(2, '0')).join('');
const FAR = 4; // below this many pixels a metre, draw the outline instead of the detailed ground
function drawFarTerrain(c) { // zoomed far out: the ground's outline from the height map, without caves or digging
  const step = 3, by = screenY(BEDROCK); let last = null, path = null;
  const flush = () => { if (path) { c.fillStyle = BIOMES[last].earth; c.fill(path); } };
  for (let sx = -step; sx <= W + step; sx += step) {
    const x = worldX(sx), B = biomeAt(x), sy = screenY(surfaceY(x));
    if (B !== last) { if (path) { path.lineTo(sx, by); path.closePath(); } flush(); last = B; path = new Path2D(); path.moveTo(sx - step, by); path.lineTo(sx - step, sy); }
    path.lineTo(sx, sy);
  }
  path.lineTo(W + step, by); path.closePath(); flush();
  c.lineWidth = Math.max(2, cam.z * 1.2); c.lineJoin = 'round'; last = null; c.beginPath();
  for (let sx = -step; sx <= W + step; sx += step) { const x = worldX(sx), B = biomeAt(x), sy = screenY(surfaceY(x)); if (B !== last) { c.stroke(); c.strokeStyle = BIOMES[B].top; c.beginPath(); c.moveTo(sx - step, screenY(surfaceY(worldX(sx - step)))); last = B; } c.lineTo(sx, sy); }
  c.stroke();
}
function drawTerrain(c) {
  if (cam.z < FAR) return drawFarTerrain(c);
  const x0 = Math.floor(worldX(0) / CH), x1 = Math.floor(worldX(W) / CH), y0 = Math.floor(worldY(0) / CH), y1 = Math.floor(worldY(H) / CH), now = performance.now(); let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = chunkAt(x, y); k.seen = now; if (!k.img || k.stale && now - k.at > 90 && n < 3) { paintChunk(k); n++; }
    const sx = Math.floor(screenX(x * CH)), sy = Math.floor(screenY(y * CH)); c.drawImage(k.img, sx, sy, Math.ceil(CH * cam.z) + 1, Math.ceil(CH * cam.z) + 1);
  }
  const live = [...chunks.values()].filter(k => k.img); if (live.length > 70) { live.sort((a, b) => a.seen - b.seen); for (const k of live.slice(0, live.length - 60)) k.img = null; }
}

// --- scenery ---
const CLOUD = mk(400, 200); { const g = CLOUD.getContext('2d'); g.scale(100, 100); g.fillStyle = '#fff'; for (const [x, y, r] of [[2, 1.1, 1], [3, 1.3, .72], [.95, 1.35, .66]]) { g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.fill(); g.fillRect(x - r, y - .01, r * 2, 1.7 - y); } g.beginPath(); g.roundRect(.1, 1.4, 3.8, .34, .17); g.fill(); }
const mood = { top: rgb('#4aa8e8'), low: rgb('#cdeefb'), far: rgb('#8fcf9a') };
function drawSky(c, dt) {
  const B = BIOMES[biomeAt(cam.x)], k = Math.min(1, dt * 1.2); mood.top = mix(mood.top, rgb(B.sky[0]), k); mood.low = mix(mood.low, rgb(B.sky[1]), k); mood.far = mix(mood.far, rgb(B.far), k);
  const sp = smooth((-cam.y - 250 * WY) / (650 * WY)), night = rgb('#171236'), g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, css(mix(mood.top, night, sp))); g.addColorStop(1, css(mix(mood.low, rgb('#2b2160'), sp))); c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (sp > .05) { c.fillStyle = '#fff'; for (let i = 0; i < 160; i++) { const x = ((hash(i, 1) * W * 1.3 - cam.x * .4) % W + W) % W, y = ((hash(i, 2) * H * 1.3 - cam.y * .4) % H + H) % H, r = hash(i, 3) * 1.8 + .4; c.globalAlpha = sp * (.4 + hash(i, 4) * .6); c.fillRect(x, y, r, r); } c.globalAlpha = 1; }
  const sx = W * .78, sy = H * .2 + cam.y * .15 * (1 - sp); c.fillStyle = 'rgba(255,255,255,.18)'; for (const r of [86, 62]) { c.beginPath(); c.arc(sx, Math.max(H * .12, sy), r, 0, 7); c.fill(); } c.fillStyle = '#fff6cf'; c.beginPath(); c.arc(sx, Math.max(H * .12, sy), 42, 0, 7); c.fill();
  // far hills in three flat layers, tied to the local ground level so they sit on the horizon
  // Backdrops scroll at a fixed rate per metre. Never multiply by cam.z: zoom follows speed, so far from x = 0 that flings them about.
  let land = 0; for (let i = -4; i <= 4; i++) land += Math.max(0, landAt(cam.x + i * 45).h) / 9; // averaged, so cliffs do not jolt the horizon
  const base = H / 2 + 26 - (land + cam.y) * 5;
  if (base < H + 500) for (let l = 0; l < 3; l++) {
    const par = .12 + l * .13, col = mix(mood.far, mood.low, .62 - l * .3), amp = 120 - l * 28; c.fillStyle = css(mix(col, night, sp)); c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 16; x += 16) { const q = (x + cam.x * 22 * par) / (300 - l * 50) + l * 40; c.lineTo(x, base - 70 + l * 44 - (noise(q, l) * .5 + .5) * amp - noise(q * 3, l + 5) * amp * .16); } c.lineTo(W, H); c.fill();
  }
  for (let i = 0; i < 12; i++) { // clouds
    const par = .3 + hash(i, 9) * .3, wide = W + 500, x = ((hash(i, 10) * 3000 - cam.x * 22 * par + G.t * 5) % wide + wide) % wide - 250, y = H * .5 + (-28 - hash(i, 11) * 70 - cam.y) * 22 * par * .8, s = 26 + hash(i, 12) * 34; if (y < -90 || y > H + 90 || sp > .7) continue;
    c.globalAlpha = (1 - sp) * .85; c.drawImage(CLOUD, x - s * 2, y - s * 1.1, s * 4, s * 2); c.globalAlpha = 1;
  }
}
const ink = (c, w = .1) => { c.strokeStyle = INK; c.lineWidth = w; c.stroke(); };
const blob = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); ink(c, .12); };
const TREES = {
  oak(c, h) { c.fillStyle = '#8a5a3a'; c.beginPath(); c.rect(-.25, -h, .5, h); c.fill(); ink(c); const f = '#4fae4a'; blob(c, -1, -h, 1.1, '#3f9b4c'); blob(c, 1, -h - .1, 1.15, '#3f9b4c'); blob(c, 0, -h - 1, 1.5, f); c.beginPath(); c.arc(-.4, -h - 1.4, .5, 0, 7); c.fillStyle = '#86d46a'; c.fill(); },
  pine(c, h, snow) { c.fillStyle = '#6b4a3a'; c.beginPath(); c.rect(-.22, -1, .44, 1); c.fill(); ink(c); for (let i = 0; i < 3; i++) { const y = -.8 - i * h * .3, w = 1.7 - i * .42; c.beginPath(); c.moveTo(-w, y); c.lineTo(0, y - h * .5); c.lineTo(w, y); c.closePath(); c.fillStyle = snow ? '#4d8f8a' : '#2f7d4f'; c.fill(); ink(c, .12); if (snow) { c.beginPath(); c.moveTo(-w * .5, y - h * .25); c.lineTo(0, y - h * .5); c.lineTo(w * .5, y - h * .25); c.quadraticCurveTo(0, y - h * .18, -w * .5, y - h * .25); c.fillStyle = '#fff'; c.fill(); } } },
  palm(c, h) { c.beginPath(); c.moveTo(-.2, 0); c.quadraticCurveTo(.2, -h * .6, .9, -h); c.lineTo(1.3, -h); c.quadraticCurveTo(.7, -h * .5, .3, 0); c.fillStyle = '#b57a48'; c.fill(); ink(c); for (const a of [-2.8, -2.1, -1.1, -.3, .3]) { c.beginPath(); c.moveTo(1.1, -h); c.quadraticCurveTo(1.1 + Math.cos(a) * 1.4, -h + Math.sin(a) * 1.4 - .7, 1.1 + Math.cos(a) * 2.5, -h + Math.sin(a) * 1.1 + .5); c.quadraticCurveTo(1.1 + Math.cos(a) * 1.2, -h + Math.sin(a) * .9, 1.1, -h); c.fillStyle = '#4fae4a'; c.fill(); ink(c); } },
  cactus(c, h) { const f = '#5fa853'; for (const [x, y, w, k] of [[-1.1, -h * .75, .5, h * .3], [.65, -h * .9, .5, h * .4], [-.35, -h, .7, h]]) { c.beginPath(); c.roundRect(x, y, w, k, .25); c.fillStyle = f; c.fill(); ink(c); } c.fillStyle = f; c.fillRect(-.9, -h * .5, .7, .35); c.fillRect(.2, -h * .55, .7, .35); blob(c, 0, -h - .08, .2, '#f28fb5'); },
  spire(c, h) { c.beginPath(); c.moveTo(-.9, 0); c.lineTo(-.3, -h * .7); c.lineTo(.1, -h * 1.1); c.lineTo(.9, 0); c.closePath(); c.fillStyle = '#463c58'; c.fill(); ink(c, .12); c.beginPath(); c.moveTo(0, -h * .7); c.lineTo(-.2, -h * .35); c.lineTo(.15, -.2); c.strokeStyle = '#ff7a3c'; c.lineWidth = .14; c.stroke(); },
  rock(c, h) { c.beginPath(); c.moveTo(-1, 0); c.lineTo(-.7, -h * .25); c.lineTo(0, -h * .32); c.lineTo(.8, -h * .2); c.lineTo(1.1, 0); c.closePath(); c.fillStyle = '#9aa3b8'; c.fill(); ink(c); },
  flower(c, h) { c.strokeStyle = '#3f9b4c'; c.lineWidth = .12; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -.8); c.stroke(); blob(c, 0, -.9, .28, h > 4 ? '#f28fb5' : '#ffd02e'); },
  kelp(c, h) { c.strokeStyle = '#3c8f6b'; c.lineWidth = .3; c.beginPath(); c.moveTo(0, 0); for (let i = 1; i <= 6; i++) c.lineTo(Math.sin(i + G.t) * .4, -i * h * .2); c.stroke(); },
};
const GROWS = { meadow: ['oak', 'flower', 'flower', 'rock', 'flower'], forest: ['pine', 'oak', 'pine', 'pine', 'rock'], frost: ['snow', 'snow', 'rock'], desert: ['cactus', 'rock', 'cactus'], ash: ['spire', 'rock'], sea: ['kelp', 'kelp', 'rock'] };
function drawScenery(c) {
  for (let i = Math.floor(worldX(-120) / 5); i <= worldX(W + 120) / 5; i++) {
    if (hash(i, 21) > .72) continue; const x = i * 5 + hash(i, 22) * 4, y = surfaceY(x); if (Math.abs(x) < 13 || PLACES.some(p => p.y === null && Math.abs(p.x - x) < 7) || density(x, y + .9) <= 0 || density(x, y - .9) > 0) continue;
    const B = biomeAt(x), set = GROWS[B], kind = x > 620 * WX && x < 700 * WX ? 'palm' : set[Math.floor(hash(i, 23) * set.length)], h = 2.8 + hash(i, 24) * 2.6;
    c.save(); c.translate(screenX(x), screenY(y + .15)); c.scale(cam.z, cam.z); kind === 'snow' ? TREES.pine(c, h, true) : TREES[kind](c, h); c.restore();
  }
}
function drawPlaces(c) {
  for (const p of PLACES) {
    const [x, y] = placePos(p), sx = screenX(x), sy = screenY(y + 1); if (sx < -200 || sx > W + 200 || sy < -200 || sy > H + 300) continue;
    c.save(); c.translate(sx, sy); c.scale(cam.z, cam.z);
    if (p.id === 'home') { c.translate(-8, .1); c.fillStyle = '#e8503a'; c.beginPath(); c.moveTo(-4.6, -3.6); c.lineTo(0, -6.2); c.lineTo(4.6, -3.6); c.closePath(); c.fill(); ink(c, .14); c.beginPath(); c.rect(-3.9, -3.6, 7.8, 3.8); c.fillStyle = '#f4f1e8'; c.fill(); ink(c, .14); c.beginPath(); c.rect(-2.6, -2.7, 5.2, 2.9); c.fillStyle = '#39405c'; c.fill(); ink(c, .1); c.strokeStyle = '#5b6788'; c.beginPath(); for (const q of [-2.2, -1.7]) { c.moveTo(-2.5, q); c.lineTo(2.5, q); } c.stroke(); c.save(); c.translate(0, -4.5); c.rotate(G.t * .4); c.drawImage(sprite('wheel', 2), -SZ / 2, -SZ / 2, SZ, SZ); c.restore(); }
    else if (!taken(p)) { // a crate under a beam of light
      const g = c.createLinearGradient(0, -22, 0, 0); g.addColorStop(0, 'rgba(255,225,90,0)'); g.addColorStop(1, 'rgba(255,225,90,.55)'); c.fillStyle = g; c.fillRect(-1.3, -22, 2.6, 22);
      c.beginPath(); c.roundRect(-1.2, -1.8, 2.4, 1.8, .15); c.fillStyle = '#ffd02e'; c.fill(); ink(c, .14); c.beginPath(); c.rect(-1.2, -1.2, 2.4, .25); c.fillStyle = INK; c.fill(); c.beginPath(); c.roundRect(-.3, -1.4, .6, .65, .1); c.fillStyle = '#fff'; c.fill(); ink(c, .1);
    } else { c.beginPath(); c.rect(-.1, -4, .2, 4); c.fillStyle = '#8391ad'; c.fill(); ink(c, .08); c.beginPath(); c.moveTo(.1, -3.9); c.quadraticCurveTo(1.2, -4.2 + Math.sin(G.t * 3) * .2, 2.2, -3.5); c.lineTo(2.2, -2.3); c.quadraticCurveTo(1.2, -2.8 + Math.sin(G.t * 3) * .2, .1, -2.5); c.closePath(); c.fillStyle = '#2f7de1'; c.fill(); ink(c, .1); }
    c.restore();
  }
}
function drawWater(c, front) {
  if (worldY(H) < -1) return; const step = Math.max(.5, 6 / cam.z), x0 = worldX(0), x1 = worldX(W); let run = [];
  const flush = () => { if (run.length > 1) {
      const top = x => screenY(Math.sin(x * .5 + G.t * 1.6) * .18 + Math.sin(x * 1.3 - G.t) * .08);
      c.beginPath(); run.forEach((x, i) => i ? c.lineTo(screenX(x), top(x)) : c.moveTo(screenX(x), top(x))); for (const x of [...run].reverse()) c.lineTo(screenX(x), screenY(surfaceY(x) + 1)); c.closePath();
      const g = c.createLinearGradient(0, screenY(0), 0, screenY(50)); g.addColorStop(0, front ? 'rgba(64,178,222,.42)' : '#5cc7e0'); g.addColorStop(1, front ? 'rgba(20,50,130,.62)' : '#1d3f8f'); c.fillStyle = g; c.fill();
      if (front) { c.beginPath(); run.forEach((x, i) => i ? c.lineTo(screenX(x), top(x)) : c.moveTo(screenX(x), top(x))); c.strokeStyle = '#eafcff'; c.lineWidth = 3; c.stroke(); } } run = []; };
  for (let x = x0 - step; x <= x1 + step; x += step) { if (surfaceY(x) > 0) run.push(x); else flush(); } flush();
}
const dark = mk(2, 2);
function drawDark(c) {
  if (cam.y < surfaceY(cam.x) - 30 || worldY(H) < 0 && surfaceY(cam.x) > worldY(H)) return; const k = 5, w = Math.ceil(W / k), h = Math.ceil(H / k); if (dark.width !== w || dark.height !== h) { dark.width = w; dark.height = h; }
  const d = dark.getContext('2d'); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, w, h); d.fillStyle = 'rgba(18,10,40,.4)';
  for (const off of [8, 14, 22, 34]) { d.beginPath(); d.moveTo(0, h); for (let x = 0; x <= W + 20; x += 20) d.lineTo(x / k, screenY(Math.max(surfaceY(worldX(x)), surfaceY(worldX(x)) > 0 ? 22 : -999) + off) / k); d.lineTo(w, h); d.fill(); }
  d.globalCompositeOperation = 'destination-out';
  const light = (x, y, r, a = 1) => { const sx = screenX(x) / k, sy = screenY(y) / k, q = r * cam.z / k; if (sx < -q || sy < -q || sx > w + q || sy > h + q) return; const g = d.createRadialGradient(sx, sy, 0, sx, sy, q); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(.5, `rgba(0,0,0,${a * .75})`); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(sx - q, sy - q, q * 2, q * 2); };
  for (const b of G.bodies) { if (b === G.me) light(b.x, b.y, 15 + b.r, .9); else if (b.core) light(b.x, b.y, b.r + 4, .8); for (const p of b.parts) if (p.id === 'lamp' && p.on !== false) { const z = p.s || 1, [x, y] = toWorld(b, p.x + (z - 1) / 2, p.y + (z - 1) / 2); light(x, y, 26 * z); } }
  for (const s of G.shots) light(s.x, s.y, 4, .7); for (const f of G.fx) if (f.k === 'boom') light(f.x, f.y, f.r * 3, 1 - f.t / f.life); for (const p of PLACES) if (!taken(p) || p.hollow) { const [x, y] = placePos(p); light(x, y, p.hollow ? p.hollow * 2.2 : 10); }
  c.imageSmoothingEnabled = true; c.drawImage(dark, 0, 0, w * k, h * k);
}
function drawFx(c) {
  for (const p of G.picks) { const x = screenX(p.x), y = screenY(p.y), r = Math.max(3, cam.z * .22); c.save(); c.translate(x, y); c.rotate(p.t * 4); c.fillStyle = p.col; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.rect(-r, -r, r * 2, r * 2); c.fill(); c.stroke(); c.restore(); }
  for (const s of G.shots) {
    const x = screenX(s.x), y = screenY(s.y), a = Math.atan2(s.vy, s.vx); c.save(); c.translate(x, y); c.rotate(a); c.scale(cam.z * (s.size || 1) ** .85, cam.z * (s.size || 1) ** .85); // big guns fire big shots c.strokeStyle = INK; c.lineWidth = .08;
    if (s.k === 'gun') { c.fillStyle = s.team === 1 ? '#ff6a5a' : '#ffe14a'; c.beginPath(); c.roundRect(-.6, -.13, 1.2, .26, .13); c.fill(); if (s.team === 1) c.stroke(); } else if (s.k === 'missile') { c.fillStyle = s.team === 1 ? '#ff6a5a' : '#f4f1e8'; c.beginPath(); c.roundRect(-.5, -.16, .9, .32, .15); c.fill(); c.stroke(); } else { c.fillStyle = s.k === 'dirt' ? biomeColor(s.x) : s.team === 1 ? '#ff6a5a' : '#39405c'; c.beginPath(); c.arc(0, 0, s.k === 'dirt' ? .45 : .28, 0, 7); c.fill(); c.stroke(); } c.restore();
  }
  for (const b of G.beams) for (const [w, col] of [[.5, b.team === 1 ? 'rgba(255,80,70,.4)' : 'rgba(255,120,200,.4)'], [.16, '#fff']]) { c.strokeStyle = col; c.lineWidth = w * cam.z * (b.w || 1); c.lineCap = 'round'; c.beginPath(); c.moveTo(screenX(b.x), screenY(b.y)); c.lineTo(screenX(b.x2), screenY(b.y2)); c.stroke(); }
  for (const f of G.fx) { const x = screenX(f.x), y = screenY(f.y), k = f.t / f.life;
    if (f.k === 'boom') { c.globalAlpha = 1 - k * k; for (const [q, col] of [[1.15, '#ff7a3c'], [.8, '#ffd02e'], [.45, '#fff']]) { c.beginPath(); c.arc(x, y, f.r * cam.z * q * Math.sqrt(k + .15) * (q < 1 ? 1 - k * .5 : 1), 0, 7); c.fillStyle = col; c.fill(); } c.globalAlpha = 1; }
    else { c.globalAlpha = (1 - k) * (f.puff ? .6 : 1); c.fillStyle = f.col; const r = f.s * cam.z; c.beginPath(); c.arc(x, y, Math.max(1, r), 0, 7); c.fill(); } } c.globalAlpha = 1;
}
function drawArrow(c, x, y, col, label) { // points at something off screen
  const sx = screenX(x), sy = screenY(y), m = 46, top = 120; if (sx > 0 && sx < W && sy > 60 && sy < H) return;
  const px = clamp(sx, m, W - m), py = clamp(sy, top, H - (isTouch ? 250 : 90)), a = Math.atan2(sy - py, sx - px); c.save(); c.translate(px, py); c.save(); c.rotate(a); c.beginPath(); c.moveTo(18, 0); c.lineTo(-8, -12); c.lineTo(-3, 0); c.lineTo(-8, 12); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.restore();
  if (label) { c.font = '800 13px Nunito, sans-serif'; c.textAlign = px > W / 2 ? 'right' : 'left'; c.lineWidth = 4; c.strokeStyle = INK; c.fillStyle = '#fff'; c.lineJoin = 'round'; const o = px > W / 2 ? 14 : -14; c.strokeText(label, o, 32); c.fillText(label, o, 32); } c.restore();
}
const nextPlace = () => PLACES.find(p => !taken(p));

function drawWorld(dt, hideMe, bare = hideMe) {
  const c = cx2; c.setTransform(DPR, 0, 0, DPR, 0, 0); const sx = cam.x, sy = cam.y; if (G.shake > .01 && !calm) { cam.x += (Math.random() - .5) * G.shake; cam.y += (Math.random() - .5) * G.shake; }
  drawSky(c, dt); drawWater(c, false); drawScenery(c); drawTerrain(c); drawPlaces(c);
  for (const b of G.bodies) if (b !== G.me || !hideMe) { if (Math.abs(screenX(b.x) - W / 2) < W / 2 + b.r * cam.z && Math.abs(screenY(b.y) - H / 2) < H / 2 + b.r * cam.z) drawBody(c, b); }
  drawFx(c); drawWater(c, true); drawDark(c);
  if (!bare) {
    for (const b of G.bodies) if (b.boss && b.core && Math.hypot(b.x - G.me.x, b.y - G.me.y) < 120) { const w = Math.min(420, W - 40), x = (W - w) / 2, y = isTouch ? 236 : H - 64, f = b.core.hp / PARTS.core.hp; c.fillStyle = INK; c.beginPath(); c.roundRect(x - 4, y - 4, w + 8, 22, 11); c.fill(); c.fillStyle = '#e8503a'; c.beginPath(); c.roundRect(x, y, Math.max(8, w * f), 14, 7); c.fill(); c.font = '400 18px "Lilita One", sans-serif'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = INK; c.fillStyle = '#fff'; c.lineJoin = 'round'; c.strokeText(FOES[b.kind].n, W / 2, y - 10); c.fillText(FOES[b.kind].n, W / 2, y - 10); }
    for (const b of G.bodies) if (b.team === 1 && b.core) drawArrow(c, b.x, b.y, '#e8503a');
    const p = nextPlace(); if (p) { const [x, y] = placePos(p); drawArrow(c, x, y, '#ffd02e', `${p.n} ${Math.round(Math.hypot(x - G.me.x, y - G.me.y))} m`); }
  }
  cam.x = sx; cam.y = sy;
}
