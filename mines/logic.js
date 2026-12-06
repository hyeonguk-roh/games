// Minesweeper. Mines are placed after the first click so it, and its neighbours, are always safe.
function around(i, w, h) { const y = Math.floor(i / w), x = i % w, o = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if ((dy || dx) && yy >= 0 && yy < h && xx >= 0 && xx < w) o.push(yy * w + xx); } return o; }
function lay(w, h, mines, safe, r = Math.random) {
  const keep = new Set([safe, ...around(safe, w, h)]), spots = [...Array(w * h).keys()].filter(i => !keep.has(i));
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  const mine = Array(w * h).fill(false); spots.slice(0, mines).forEach(i => mine[i] = true);
  const count = mine.map((_, i) => around(i, w, h).filter(j => mine[j]).length);
  return {w, h, mine, count};
}
// Opens a cell; zeros spread. Returns the list of cells newly opened.
function open(B, shown, i) {
  const out = [], st = [i];
  while (st.length) { const c = st.pop(); if (shown[c]) continue; shown[c] = true; out.push(c); if (!B.mine[c] && B.count[c] === 0) st.push(...around(c, B.w, B.h)); }
  return out;
}
const won = (B, shown) => B.mine.every((m, i) => m || shown[i]);
if (typeof module !== "undefined") module.exports = {around, lay, open, won};
