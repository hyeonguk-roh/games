// Loop: every compulsion mechanic in one abstract game. No DOM, so test.js can run it in node.
//
// One press = stop a moving marker (skill) + spin three reels (chance). Payout = bet × outcome × skill × combo.
// Base return is ~0.7 of the bet (you drain), timing well pushes it past 1 (you climb). That gap is the flow hook.

const SYMS = 5, STAR = 4; // symbol 4 is the rare one

const ODDS = {jackpot: .005, triple: .035, pair: .33};
const PAY = {jackpot: 50, triple: 8, pairSmall: .3, pairBig: 1.5, pairBigChance: .2};

// perks: {lucky, fatPairs, zone, comboCap, slow, shield} counts, all default 0
function odds(perks = {}) {
  return {jackpot: ODDS.jackpot * (1 + .3 * (perks.lucky || 0)), triple: ODDS.triple, pair: ODDS.pair};
}
function pairPay(perks = {}) { return PAY.pairSmall + .15 * (perks.fatPairs || 0); }

const pickOther = (rand, not) => { let s; do s = Math.floor(rand() * SYMS); while (not.includes(s)); return s; };

// Decide the outcome first, then draw reels that show it. reels[col] = [above, payline, below].
function roll(rand, perks = {}) {
  const o = odds(perks), r = rand();
  let kind, sym = -1, mult = 0, near = false;
  if (r < o.jackpot) { kind = "jackpot"; sym = STAR; mult = PAY.jackpot; }
  else if (r < o.jackpot + o.triple) { kind = "triple"; sym = pickOther(rand, [STAR]); mult = PAY.triple; }
  else if (r < o.jackpot + o.triple + o.pair) {
    kind = "pair"; sym = rand() < .4 ? STAR : pickOther(rand, [STAR]);
    mult = rand() < PAY.pairBigChance ? PAY.pairBig : pairPay(perks);
    near = sym === STAR; // two stars on the line, the third just off it
  } else { kind = "none"; near = rand() < .6; }

  const line = kind === "jackpot" || kind === "triple" ? [sym, sym, sym]
    : kind === "pair" ? [sym, sym, pickOther(rand, [sym])]
    : (() => { const a = near ? STAR : pickOther(rand, []), b = pickOther(rand, [a]); return [a, b, pickOther(rand, [a, b])]; })();
  const reels = line.map(s => [pickOther(rand, [s]), s, pickOther(rand, [s])]);
  if (near) {
    const off = rand() < .5 ? 0 : 2;
    if (kind === "pair") reels[2][off] = STAR; // ★ ★ and the third ★ slipped by one row
    else { reels[1][off] = STAR; reels[2][off] = STAR; } // ★ on the line, two more one row off
  }
  return {kind, sym, mult, near, line, reels};
}

// Marker at pos 0..1, target zone centred on .5 with width w.
function skill(pos, w) {
  const d = Math.abs(pos - .5);
  if (d < w * .15) return {grade: "perfect", mult: 2};
  if (d < w / 2) return {grade: "hit", mult: 1.25};
  return {grade: "miss", mult: 1};
}
// Dynamic difficulty: success narrows the zone, failure widens it. Keeps you at the edge of your skill.
function nextZone(w, grade, perks = {}) {
  const lo = .06 + .02 * (perks.zone || 0), hi = .45;
  return grade === "miss" ? Math.min(hi, w * 1.18) : Math.max(lo, w * (grade === "perfect" ? .88 : .94));
}
const comboMult = (combo, perks = {}) => 1 + .05 * Math.min(combo, 10 + 5 * (perks.comboCap || 0));

const bet = level => Math.round(10 * Math.pow(1.12, level - 1));
const xpNeed = level => Math.round(20 * Math.pow(1.25, level - 1));
const ENDOW = .15; // each new level starts 15% full

function payout(b, outcome, sk, combo, perks) { return Math.round(b * outcome.mult * sk.mult * comboMult(combo, perks)); }

// Expected return per unit bet for a player with a fixed skill multiplier and combo.
function ev(perks = {}, skillMult = 1, combo = 0) {
  const o = odds(perks), pair = (1 - PAY.pairBigChance) * pairPay(perks) + PAY.pairBigChance * PAY.pairBig;
  return (o.jackpot * PAY.jackpot + o.triple * PAY.triple + o.pair * pair) * skillMult * comboMult(combo, perks);
}

const PERKS = [
  {id: "lucky", name: "Lucky", desc: "★★★ 30% more likely"},
  {id: "fatPairs", name: "Fat pairs", desc: "Small pairs pay more"},
  {id: "zone", name: "Wide zone", desc: "Target never shrinks as far"},
  {id: "comboCap", name: "Deep combo", desc: "Combo cap +5"},
  {id: "slow", name: "Slow marker", desc: "Marker 10% slower"},
  {id: "shield", name: "Shield", desc: "Next miss keeps your combo"},
];
function draft(rand, n = 3) { const p = PERKS.slice(); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, n); }

function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const M = {SYMS, STAR, ODDS, PAY, roll, skill, nextZone, comboMult, bet, xpNeed, ENDOW, payout, ev, PERKS, draft, rng};
if (typeof module !== "undefined") module.exports = M;
