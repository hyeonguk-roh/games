// Daily puzzle generation: same date -> same puzzles for everyone.
const EPOCH = Date.UTC(2026, 11, 5);
function dayNumber(d = new Date()) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5) + 1; }
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function apply(a, op, b) {
  if (op === "+") return a + b;
  if (op === "−") return a - b > 0 ? a - b : null;
  if (op === "×") return a > 1 && b > 1 ? a * b : null;
  if (op === "÷") return b > 1 && a % b === 0 ? a / b : null;
}
// Build a target by really combining some of the numbers, so a solution always exists.
function makePuzzle(r, steps, big, min) {
  for (;;) {
    const nums = [...Array(5)].map(() => 1 + Math.floor(r() * 9)).concat(big[Math.floor(r() * big.length)]);
    const pool = nums.slice(); let ok = true;
    for (let s = 0; s < steps && ok; s++) {
      const i = Math.floor(r() * pool.length); let a = pool.splice(i, 1)[0];
      const j = Math.floor(r() * pool.length), b = pool.splice(j, 1)[0];
      const ops = ["+", "−", "×", "÷"].filter(o => { const v = apply(a, o, b) ?? apply(b, o, a); return v && v < 1000; });
      if (!ops.length) { ok = false; break; }
      const op = ops[Math.floor(r() * ops.length)];
      pool.push(apply(a, op, b) ?? apply(b, op, a));
    }
    const target = pool[pool.length - 1];
    if (ok && target >= min && target < 1000 && !nums.includes(target)) return {nums, target};
  }
}
function dailyPuzzles(day) {
  const r = rng(day * 7919);
  return [makePuzzle(r, 2, [10, 15, 20], 20), makePuzzle(r, 3, [10, 20, 25], 100), makePuzzle(r, 4, [25, 50, 75, 100], 150)];
}
// Streak: consecutive days with all three puzzles finished. Pure so it can be tested.
function updateStreak(s, day) {
  s = s && typeof s === "object" ? {...s} : {};
  s.streak = s.streak | 0; s.best = s.best | 0; s.played = s.played | 0;
  if (s.last === day) return s;
  s.streak = s.last === day - 1 ? s.streak + 1 : 1;
  s.last = day; s.played++; s.best = Math.max(s.best, s.streak);
  return s;
}
if (typeof module !== "undefined") module.exports = {dailyPuzzles, apply, dayNumber, updateStreak};
