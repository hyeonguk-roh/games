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
if (typeof module !== "undefined") module.exports = {SLOTS, CAP, limit, tilt, newGame, preview, place, canMove};
