// Stack: where a sliding block lands on the one below. PERFECT = how close counts as exact.
const PERFECT = 5;
function cut(px, pw, x, w) {
  if (Math.abs(x - px) <= PERFECT) return {x: px, w: pw, perfect: true, off: null};
  const l = Math.max(px, x), r = Math.min(px + pw, x + w);
  if (r <= l) return null;                                   // missed completely
  const off = x < px ? {x, w: px - x} : {x: px + pw, w: x + w - px - pw};
  return {x: l, w: r - l, perfect: false, off};
}
if (typeof module !== "undefined") module.exports = {PERFECT, cut};
