// 2048 rules on a flat 16-cell board (0 = empty).
function slideRow(row) {
  const v = row.filter(x => x), out = []; let gained = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === v[i + 1]) { out.push(v[i] * 2); gained += v[i] * 2; i++; } else out.push(v[i]);
  }
  while (out.length < 4) out.push(0);
  return {row: out, gained};
}
// dir: 0 left, 1 right, 2 up, 3 down
function move(b, dir) {
  const n = b.slice(); let gained = 0;
  for (let k = 0; k < 4; k++) {
    const idx = [0, 1, 2, 3].map(i => dir < 2 ? k * 4 + i : i * 4 + k);
    if (dir === 1 || dir === 3) idx.reverse();
    const r = slideRow(idx.map(i => b[i])); gained += r.gained;
    idx.forEach((i, j) => n[i] = r.row[j]);
  }
  return {board: n, moved: n.some((x, i) => x !== b[i]), gained};
}
function addTile(b, r = Math.random) {
  const empty = b.map((x, i) => x ? -1 : i).filter(i => i >= 0);
  if (!empty.length) return b;
  const n = b.slice(); n[empty[Math.floor(r() * empty.length)]] = r() < 0.9 ? 2 : 4; return n;
}
const canMove = b => [0, 1, 2, 3].some(d => move(b, d).moved);
if (typeof module !== "undefined") module.exports = {slideRow, move, addTile, canMove};
