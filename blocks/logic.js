// Block puzzle on an 8×8 board. Board cells hold 0 (empty) or a colour index 1..n.
const N = 8;
const P = s => s.trim().split("/").flatMap((row, r) => [...row].map((ch, c) => ch === "#" ? [r, c] : null).filter(Boolean));
const SHAPES = [
  "#", "##", "#/#", "###", "#/#/#", "####", "#/#/#/#", "#####", "#/#/#/#/#",
  "##/##", "###/###/###", "##/#.", "##/.#", "#./##", ".#/##",
  "###/#..", "###/..#", "#../###", "..#/###", "#./#./##", ".#/.#/##", "##/#./#.", "##/.#/.#",
  "###/.#.", ".#./###", "#./##/#.", ".#/##/.#", "##./.##", ".##/##.", "#./##/.#", ".#/##/#.",
  "#../#../###", "..#/..#/###", "###/#../#..", "###/..#/..#",
].map(P);
function fits(b, sh, r, c) { return sh.every(([dr, dc]) => { const y = r + dr, x = c + dc; return y >= 0 && y < N && x >= 0 && x < N && !b[y * N + x]; }); }
function fitsAnywhere(b, sh) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (fits(b, sh, r, c)) return true; return false; }
// Which full rows/cols would clear if this placement happened.
function lines(b) {
  const rows = [], cols = [];
  for (let i = 0; i < N; i++) {
    if ([...Array(N)].every((_, j) => b[i * N + j])) rows.push(i);
    if ([...Array(N)].every((_, j) => b[j * N + i])) cols.push(i);
  }
  return {rows, cols};
}
// Returns the new board, the cells that cleared and points. combo = clears in a row so far.
function place(b, sh, r, c, color, combo = 0) {
  const n = b.slice(); for (const [dr, dc] of sh) n[(r + dr) * N + c + dc] = color;
  const {rows, cols} = lines(n), cleared = new Set();
  rows.forEach(y => { for (let x = 0; x < N; x++) cleared.add(y * N + x); });
  cols.forEach(x => { for (let y = 0; y < N; y++) cleared.add(y * N + x); });
  cleared.forEach(i => n[i] = 0);
  const k = rows.length + cols.length, newCombo = k ? combo + 1 : 0;
  const points = sh.length + (k ? 10 * k * k * newCombo : 0) + (k && n.every(v => !v) ? 300 : 0);
  return {board: n, cleared: [...cleared], lines: k, combo: newCombo, points};
}
// Deal three pieces, making sure at least one fits.
function deal(b, r = Math.random) {
  for (let tries = 0; tries < 50; tries++) {
    const set = [0, 1, 2].map(() => SHAPES[Math.floor(r() * SHAPES.length)]);
    if (set.some(sh => fitsAnywhere(b, sh))) return set;
  }
  return [0, 1, 2].map(() => SHAPES[0]);
}
if (typeof module !== "undefined") module.exports = {N, SHAPES, fits, fitsAnywhere, place, deal, lines};
