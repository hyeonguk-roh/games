// Queens: one queen per row, column and colour region; queens may not touch, even diagonally.
function solve(reg, n, limit = 2) {
  const col = Array(n).fill(false), used = new Set(), pos = []; let count = 0, first = null;
  (function row(r) {
    if (count >= limit) return;
    if (r === n) { count++; first ??= pos.slice(); return; }
    for (let c = 0; c < n; c++) {
      const g = reg[r * n + c];
      if (col[c] || used.has(g) || (r && Math.abs(pos[r - 1] - c) < 2)) continue;
      col[c] = true; used.add(g); pos[r] = c; row(r + 1); col[c] = false; used.delete(g);
    }
  })(0);
  return {count, first};
}
function generate(n, r) {
  for (let attempt = 0; attempt < 5000; attempt++) {
    // Random queen placement that obeys the touching rule.
    const q = [];
    (function place(i) {
      if (i === n) return true;
      for (const c of K.shuffle([...Array(n).keys()], r)) if (!q.includes(c) && (!i || Math.abs(q[i - 1] - c) > 1)) { q[i] = c; if (place(i + 1)) return true; }
      q.length = i; return false;
    })(0);
    // Grow a colour region out from each queen.
    const reg = Array(n * n).fill(-1); q.forEach((c, i) => reg[i * n + c] = i);
    let left = n * n - n;
    while (left) {
      const g = Math.floor(r() * n), opts = [];
      reg.forEach((v, i) => { if (v !== g) return; const y = Math.floor(i / n), x = i % n; for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < n && xx >= 0 && xx < n && reg[yy * n + xx] < 0) opts.push(yy * n + xx); } });
      if (!opts.length) continue;
      reg[opts[Math.floor(r() * opts.length)]] = g; left--;
    }
    // Repair: while another solution exists, hand one of its queen cells to a neighbouring region.
    for (let fix = 0; fix < 400; fix++) {
      const {count, first} = solve(reg, n, 2);
      if (count === 1) return {n, reg, queens: q};
      const alt = firstOther(reg, n, q); if (!alt) break;
      const rows = K.shuffle([...Array(n).keys()].filter(y => alt[y] !== q[y]), r);
      let moved = false;
      for (const y of rows) {
        const i = y * n + alt[y], x = alt[y], from = reg[i];
        const nb = K.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dy, dx]) => [y + dy, x + dx]).filter(([yy, xx]) => yy >= 0 && yy < n && xx >= 0 && xx < n).map(([yy, xx]) => reg[yy * n + xx]).filter(g => g !== from), r);
        for (const g of nb) { reg[i] = g; if (connected(reg, n, from)) { moved = true; break; } reg[i] = from; }
        if (moved) break;
      }
      if (!moved) break;
    }
  }
  return null;
}
// A solution other than the intended one, or null.
function firstOther(reg, n, q) {
  const col = Array(n).fill(false), used = new Set(), pos = []; let found = null;
  (function row(r) {
    if (found) return;
    if (r === n) { if (pos.some((c, i) => c !== q[i])) found = pos.slice(); return; }
    for (let c = 0; c < n; c++) {
      const g = reg[r * n + c];
      if (col[c] || used.has(g) || (r && Math.abs(pos[r - 1] - c) < 2)) continue;
      col[c] = true; used.add(g); pos[r] = c; row(r + 1); col[c] = false; used.delete(g);
    }
  })(0);
  return found;
}
function connected(reg, n, g) {
  const cells = reg.map((v, i) => v === g ? i : -1).filter(i => i >= 0); if (!cells.length) return false;
  const seen = new Set([cells[0]]), st = [cells[0]];
  while (st.length) { const i = st.pop(), y = Math.floor(i / n), x = i % n; for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const yy = y + dy, xx = x + dx, j = yy * n + xx; if (yy >= 0 && yy < n && xx >= 0 && xx < n && reg[j] === g && !seen.has(j)) { seen.add(j); st.push(j); } } }
  return seen.size === cells.length;
}
// Daily puzzle: size grows across the week (Mon 7 ... Sun 9).
function daily(day) { const n = [9, 7, 7, 8, 8, 8, 9][((day + 5) % 7 + 7) % 7]; return generate(n, K.rng(day * 101 + 7)); }
// Cells that break a rule given the queens a player placed.
function conflicts(reg, n, qs) {
  const bad = new Set();
  for (let a = 0; a < qs.length; a++) for (let b = a + 1; b < qs.length; b++) {
    const [ya, xa] = [Math.floor(qs[a] / n), qs[a] % n], [yb, xb] = [Math.floor(qs[b] / n), qs[b] % n];
    if (ya === yb || xa === xb || reg[qs[a]] === reg[qs[b]] || (Math.abs(ya - yb) < 2 && Math.abs(xa - xb) < 2)) { bad.add(qs[a]); bad.add(qs[b]); }
  }
  return bad;
}
if (typeof module !== "undefined") { global.K = require("../kit/kit.js"); module.exports = {solve, generate, daily, conflicts, connected}; }
