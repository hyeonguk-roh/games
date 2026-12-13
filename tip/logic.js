// Tip: place weights on a beam. A weight w on slot x adds w*x to the tilt; the beam tips past the limit.
// A stack that sums to exactly 10 clears. The limit shrinks by 1 every 8 clears (never below 5).
const SLOTS = [-4, -3, -2, -1, 1, 2, 3, 4], CAP = 10;
const sum = a => a.reduce((p, q) => p + q, 0);
const limit = clears => Math.max(5, 12 - Math.floor(clears / 8));
const tilt = stacks => stacks.reduce((t, s, i) => t + sum(s) * SLOTS[i], 0);
function newGame(r = Math.random) { const w = () => 1 + Math.floor(r() * 5); return {stacks: SLOTS.map(() => []), clears: 0, score: 0, w: w(), next: w(), roll: w, over: false}; }
// What placing the current weight on slot i would do. fits=false: the stack would pass 10.
function preview(G, i) {
  const s = sum(G.stacks[i]) + G.w, clear = s === CAP;
  const t = tilt(G.stacks) + G.w * SLOTS[i] - (clear ? CAP * SLOTS[i] : 0);
  const lim = limit(G.clears + (clear ? 1 : 0));
  return {fits: s <= CAP, clear, tilt: t, safe: s <= CAP && Math.abs(t) <= lim};
}
const canMove = G => SLOTS.some((_, i) => preview(G, i).safe);
function place(G, i) {
  const p = preview(G, i); if (!p.fits || G.over) return null;
  G.stacks[i].push(G.w); G.score += 1; let gained = 1;
  if (p.clear) { const n = G.stacks[i].length; gained += 10 * n; G.score += 10 * n; G.stacks[i] = []; G.clears++; }
  if (!p.safe) G.over = "tipped";
  G.w = G.next; G.next = G.roll();
  if (!G.over && !canMove(G)) G.over = "stuck";
  return {...p, gained};
}
// Seeded run for the daily challenge: everyone gets the same weights on the same date.
const dayKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function rng(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
  let a = h >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
if (typeof module !== "undefined") module.exports = {dayKey, rng, SLOTS, CAP, limit, tilt, newGame, preview, place, canMove};
