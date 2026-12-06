// Crease: lay cards in a row, then fold the row in half again and again until one card is left.
// Card i meets card n-1-i. Same colour: values multiply. Different colours: values add (left card's colour stays).
// An odd middle card stays where it is. The last card's value is the score.
const COLORS = ["r", "b", "g"];
// Perks change the fold rules. Each is picked at most once per run.
const PERKS = {
  pairs:  {name: "Twins", text: "Two cards with the same number triple instead of combining normally."},
  wild:   {name: "Green wild", text: "Green matches every colour."},
  middle: {name: "Spine", text: "A middle card that stays put is doubled."},
  plus:   {name: "Glue", text: "Adding gives +3 extra."},
  ones:   {name: "Ones up", text: "Your 1s count as 4."},
  short:  {name: "Tight fold", text: "A row of exactly 4 cards scores ×2."},
  refill: {name: "Deep pockets", text: "+1 redraw every round."},
  hand:   {name: "Big hands", text: "+1 card in hand."},
};
function combine(a, b, P) {
  if (P.pairs && a.v === b.v) return {v: a.v * 3, c: a.c};
  const same = a.c === b.c || (P.wild && (a.c === "g" || b.c === "g"));
  return same ? {v: a.v * b.v, c: a.c === "g" && P.wild ? b.c : a.c} : {v: a.v + b.v + (P.plus ? 3 : 0), c: a.c};
}
// Returns every stage of the fold (first = the row as laid, last = one card).
function fold(row, P = {}) {
  let cur = row.map(k => ({v: P.ones && k.v === 1 ? 4 : k.v, c: k.c})); const stages = [cur];
  while (cur.length > 1) {
    const n = cur.length, half = Math.floor(n / 2), next = [];
    for (let i = 0; i < half; i++) next.push(combine(cur[i], cur[n - 1 - i], P));
    if (n % 2) { const m = cur[half]; next.push(P.middle ? {v: m.v * 2, c: m.c} : m); }
    cur = next; stages.push(cur);
  }
  return stages;
}
const score = (row, P = {}) => row.length ? fold(row, P).at(-1)[0].v * (P.short && row.length === 4 ? 2 : 1) : 0;
// Round targets (sum of three folds). Grows faster than a careless player, slower than a careful one.
const target = r => Math.round(40 * Math.pow(2.35, r - 1));
function deck() { const d = []; for (const c of COLORS) for (let v = 1; v <= 9; v++) d.push({v, c}); return d; }
if (typeof module !== "undefined") module.exports = {COLORS, PERKS, combine, fold, score, target, deck};
