'use strict';
// The ground. A signed density per metre (positive = solid, roughly metres below the surface), generated in chunks,
// so digging and filling are min/max operations and a collision normal is just the gradient.
const CH = 32, DMAX = 4, Q = 30, BEDROCK = 480 * WD;
let SEED = 1;
const chunks = new Map();
const surfCache = new Map();
let loadChunk = () => null; // main.js supplies saved chunks

function resetWorld(seed) { SEED = seed | 0; chunks.clear(); surfCache.clear(); lastC = null; }

function hash(x, y = 0) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(SEED, 1274126177) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
function noise(x, y) { // value noise, -1..1
  const ix = Math.floor(x), iy = Math.floor(y), u = smooth(x - ix), v = smooth(y - iy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v) * 2 - 1;
}
const fbm = (x, y) => (noise(x, y) + noise(x * 2.1 + 40, y * 2.1) * .5 + noise(x * 4.3, y * 4.3 + 90) * .25) / 1.75;

function landAt(x) {
  let i = 0; while (i < LAND.length - 2 && LAND[i + 1][0] < x) i++;
  const a = LAND[i], b = LAND[i + 1], t = smooth((x - a[0]) / (b[0] - a[0]));
  return { h: lerp(a[1], b[1], t), amp: lerp(a[2], b[2], t), biome: t < .5 ? a[3] : b[3] };
}
const biomeAt = x => landAt(x).biome;
function surfInt(ix) {
  let v = surfCache.get(ix);
  if (v === undefined) {
    const l = landAt(ix);
    v = -(l.h + fbm(ix / 92, 7.3) * l.amp * 1.5 + noise(ix / 9, 3.1) * Math.min(l.amp, 6) * .12);
    if (surfCache.size > 20000) surfCache.clear();
    surfCache.set(ix, v);
  }
  return v;
}
// Original ground level at x (sea level is y = 0, up is negative).
function surfaceY(x) { const i = Math.floor(x); return lerp(surfInt(i), surfInt(i + 1), x - i); }
// ponytail: water is static and fills any column whose original ground was below sea level; no flow.
const isWater = (x, y) => y > 0 && surfaceY(x) > 0;
const airAt = y => clamp(1 + (y + 80 * WY) / (620 * WY), 0, 1); // 1 up to 240 m, gone by 2,100 m
function gravityAt(x, y) {
  const g = 10 * (1 - smooth((-y - 450 * WY) / (450 * WY)));
  const dx = MOON.x - x, dy = MOON.y - y, d = Math.hypot(dx, dy), m = 6 * (1 - smooth((d - MOON.r - 90) / 240));
  return [dx / (d || 1) * m, g + dy / (d || 1) * m];
}

function genDensity(x, y) {
  const s = surfaceY(x);
  let d = y - s;
  const depth = d;
  if (depth > 3 && s < -2) { // caves, only under dry land
    const n = fbm(x / 34, y / 22 + 50), open = smooth((depth - 3) / 12) * .07 + (noise(x / 60, 11) > .35 ? .05 : 0);
    d = Math.min(d, (Math.abs(n) - open) * 45);
    if (depth > 60 * WD) d = Math.min(d, (.5 - fbm(x / 60 + 300, y / 40)) * 40);
  }
  if (y < -100 * WY && y > -260 * WY && s > -60 * WY) { // floating islands, one per 510 m; island -3 is the Sky Garden
    const I = 170 * WX; for (let c = Math.floor(x / I) - 1; c <= Math.floor(x / I) + 1; c++) {
      const fixed = c === -3, cx = fixed ? -360 * WX : c * I + (40 + hash(c, 5) * 90) * WX, cy = fixed ? -169 * WY : (-130 - hash(c, 6) * 100) * WY, w = fixed ? 50 : 14 + hash(c, 7) * 30;
      const u = Math.abs(x - cx) / w; if (u > 1.3) continue;
      const top = cy + noise(x / 7, c) * .8, under = cy + w * .55 * (1 - u * u) + noise(x / 5, c + 50) * 2.5;
      d = Math.max(d, Math.min(y - top, under - y, (1 - u) * 8));
    }
  }
  if (y < -850 * WY && y > -1500 * WY) { // asteroids
    const gx = Math.floor(x / 60), gy = Math.floor(y / 60);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = gx + i, b = gy + j; if (hash(a, b) > .5 || Math.abs(a + .5) < 3) continue; // a clear lane straight up from home, 360 m wide
      const r = 4 + hash(a, b + 900) * 11, px = (a + .25 + hash(a + 70, b) * .5) * 60, py = (b + .25 + hash(a, b + 70) * .5) * 60;
      d = Math.max(d, r - Math.hypot(x - px, y - py) + noise(x / 4, y / 4) * 2);
    }
  }
  const mx = x - MOON.x, my = y - MOON.y, mr = Math.hypot(mx, my);
  if (mr < MOON.r + 12) d = MOON.r - mr + noise(Math.atan2(my, mx) * 14, 2) * 5 * (my < 0 ? smooth((Math.abs(mx) - 18) / 30) : 1) - Math.max(0, fbm(x / 20, y / 20 + 9) - .3) * 60 * smooth((MOON.r - mr - 6) / 10);
  for (const p of PLACES) if (p.hollow) { // a chamber with a flat floor
    const r = Math.hypot(x - p.x, y - p.y) - p.hollow;
    if (r < 4) d = Math.min(d, Math.max(r, y - p.y - 2));
  }
  if (y > BEDROCK) d = DMAX;
  return clamp(d, -DMAX, DMAX);
}

const ckey = (cx, cy) => cx * 4096 + cy;
let lastC = null;
function chunkAt(cx, cy) {
  if (lastC && lastC.cx === cx && lastC.cy === cy) return lastC;
  const k = ckey(cx, cy); let c = chunks.get(k);
  if (!c) {
    c = { cx, cy, d: loadChunk(cx, cy), edited: false, stale: true, img: null, seen: 0 };
    if (c.d) c.edited = true;
    else {
      c.d = new Int8Array(CH * CH);
      for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) c.d[j * CH + i] = Math.round(genDensity(cx * CH + i, cy * CH + j) * Q);
    }
    chunks.set(k, c);
  }
  return lastC = c;
}
const node = (ix, iy) => { const cx = ix >> 5, cy = iy >> 5; return chunkAt(cx, cy).d[(iy & 31) * CH + (ix & 31)] / Q; };
function setNode(ix, iy, v) {
  const c = chunkAt(ix >> 5, iy >> 5);
  c.d[(iy & 31) * CH + (ix & 31)] = Math.round(clamp(v, -DMAX, DMAX) * Q);
  c.edited = c.unsaved = true;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = chunks.get(ckey(ix + i * 2 >> 5, iy + j * 2 >> 5)); if (n) n.stale = true; }
}
function density(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
  return lerp(lerp(node(ix, iy), node(ix + 1, iy), u), lerp(node(ix, iy + 1), node(ix + 1, iy + 1), u), v);
}
function normalAt(x, y) { // unit vector out of the ground
  const e = .45, gx = density(x - e, y) - density(x + e, y), gy = density(x, y - e) - density(x, y + e), l = Math.hypot(gx, gy);
  return l < 1e-3 ? [0, -1, 1] : [gx / l, gy / l, l / (2 * e)];
}

function oreAt(ix, iy) { // index into ORES, or -1
  if (noise(ix / 5 + 500, iy / 5) < .52) return -1;
  if (iy < -800) return 5;
  const depth = iy - surfInt(ix); if (depth > -25 && depth < 4) return -1;
  let t = 0; for (let i = 0; i < 5; i++) if (Math.max(depth, 0) >= ORES[i][0]) t = i;
  if (depth < -25) t = 2; // gold in the sky islands
  return Math.max(0, t - (hash(ix >> 3, iy >> 3) < .4 ? 1 : 0));
}
// Removes ground in a circle. amount given = grind it down gradually (drills), else carve at once. Calls mined(ix, iy, ore); returns whether it hit anything solid.
function dig(x, y, r, amount, mined) {
  let bit = false;
  for (let iy = Math.ceil(y - r - 1); iy <= y + r + 1; iy++) for (let ix = Math.ceil(x - r - 1); ix <= x + r + 1; ix++) {
    if (iy >= BEDROCK) continue;
    const old = node(ix, iy), q = Math.hypot(ix - x, iy - y); let v;
    if (amount) { if (q > r) continue; v = old > 0 ? Math.min(old, 1) - amount : old; if (v < .5 / Q) v = Math.min(v, q - r); } else v = Math.min(old, q - r); // cleared cells need a true distance or wheels feel phantom ground
    if (v >= old) continue;
    setNode(ix, iy, v); bit ||= old > 0;
    if (old > 0 && v <= 0 && mined) mined(ix, iy, oreAt(ix, iy));
  }
  return bit;
}
function fill(x, y, r) {
  for (let iy = Math.ceil(y - r - 1); iy <= y + r + 1; iy++) for (let ix = Math.ceil(x - r - 1); ix <= x + r + 1; ix++) {
    const old = node(ix, iy), v = r - Math.hypot(ix - x, iy - y); if (v > old) setNode(ix, iy, v);
  }
}
function placePos(p) { return [p.x, p.y ?? surfaceY(p.x) - 1]; }
