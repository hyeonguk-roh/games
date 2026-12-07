// Culture: an endless idle game about growing cells across procedurally generated petri dishes.
// Every number is stored as its log10 so it can grow without limit (biomass 1e500 is stored as 500).
const NEG = -Infinity;
const ladd = (a, b) => a === NEG ? b : b === NEG ? a : Math.max(a, b) + Math.log10(1 + 10 ** -Math.abs(a - b));
const lsub = (a, b) => b >= a ? NEG : b === NEG ? a : a + Math.log10(1 - 10 ** (b - a));
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const START = Math.log10(15), TIERS = 8, TIER_NAMES = ["Cell", "Cluster", "Colony", "Film", "Tissue", "Organ", "Body", "Bloom"];
const BASE = [1, 2, 4, 6, 9, 13, 18, 24], STEP = [.3, .4, .5, .6, .8, 1, 1.2, 1.5]; // log10 price, and its rise per unit bought
const MEDIA = [["Agar", 150], ["Broth", 40], ["Gel", 190], ["Brine", 210], ["Sap", 30], ["Silt", 25], ["Serum", 345], ["Moss", 100]];
// Strains: collect several mutations of one strain for a set bonus. Four strains thrive in one kind of dish.
const STRAINS = [
  {id: "photo", name: "Photo", col: "#fcc419", cond: "light", kinds: ["cond", "cond", "all"]},
  {id: "thermo", name: "Thermo", col: "#ff6b6b", cond: "fever", kinds: ["cond", "cond", "tier"]},
  {id: "acido", name: "Acido", col: "#94d82d", cond: "acid", kinds: ["cond", "cond", "cost"]},
  {id: "swarm", name: "Swarm", col: "#f783ac", cond: "rival", kinds: ["tap", "bloom", "cond"]},
  {id: "spore", name: "Spore", col: "#4dabf7", kinds: ["head", "auto", "per10"]},
  {id: "apex", name: "Apex", col: "#b197fc", kinds: ["all", "per10", "tier"]},
];
const setBonus = c => Math.floor(c / 2) ** 2 * SETK; // log10 boost to every tier, stepping up every 2 of a strain: 2 → ×1e4, 4 → ×1e16, 6 → ×1e36, 8 → ×1e64
let SETK = 4;
// Dish conditions. Most change how you play, not just a number. "from" is the first dish they can appear on.
const CONDS = [
  {id: "rich", name: "Nutrient-rich", text: "Everything is 1,000× cheaper", from: 2},
  {id: "cold", name: "Cold", text: "Every tier 10× slower, but every 10 bought gives ×3", from: 2},
  {id: "dense", name: "Crowded", text: "Prices rise 40% faster", from: 3, hard: 1},
  {id: "light", name: "Light cycle", text: "15 s light: growth ×100. 15 s dark: growth 100× slower but prices 1,000× cheaper. Buy in the dark.", from: 4},
  {id: "small", name: "Shallow", text: "Only 5 tiers fit", from: 5, hard: 1},
  {id: "acid", name: "Acidic", text: "Stored biomass dissolves 10% a second. Spend it fast.", from: 6, hard: 1},
  {id: "fever", name: "Fever", text: "Starts a million times slower, but growth doubles every 3 seconds", from: 9},
  {id: "rival", name: "Rival culture", text: "Invaders appear, each making growth 10× slower. Tap them.", from: 15, hard: 1},
];
const UNLOCKS = [[2, "Mutations", "Fill the dish, then pick 1 of 3 mutations. Collect one strain for huge set bonuses."], [3, "Routes", "Choose which dish to grow in next."], [5, "Boss dishes", "Every 5th dish has two hard conditions and pays an Epic or better mutation."],
  [8, "Three routes", "Routes now offer three dishes, some with rewards."], [10, "Hybrids", "Some mutations belong to two strains and count for both."], [12, "Reroll", "Reroll a draft once per dish."], [15, "Rival cultures", "Invaders now appear in some dishes."], [20, "Wild dishes", "A third, wild route: three conditions, guaranteed Legendary."]];
const has = (S, n) => S.dish >= n;
const boss = n => n % 5 === 0;
// A dish: n = number, v = which route option it was (0, 1, 2), wild = the dish-20+ wild route.
function dish(n, seed, v = 0) {
  const r = rng(seed * 7919 + n * 104729 + v * 15485863); r(); r();
  const [med, hue] = pick(r, MEDIA), code = String.fromCharCode(65 + Math.floor(r() * 26)) + String.fromCharCode(65 + Math.floor(r() * 26)) + "-" + (10 + Math.floor(r() * 90));
  const wild = v === 2 && n > 20, pool = CONDS.filter(c => c.from <= n), want = n === 1 ? 0 : wild ? 3 : boss(n) ? 2 : 1, conds = [];
  while (conds.length < Math.min(want, pool.length)) { const p = boss(n) && conds.length === 0 ? pool.filter(c => c.hard) : pool, c = pick(r, p.length ? p : pool).id; if (!conds.includes(c) && !(c === "rich" && conds.includes("dense"))) conds.push(c); }
  const reward = wild ? "legendary" : n >= 8 && !boss(n) ? pick(r, ["", "", "rarity", "four"]) : "";
  return {n, v, name: `${med} ${code}`, medium: med, hue: hue + Math.floor(r() * 20 - 10), conds, reward, wild};
}
const routes = S => boss(S.dish + 1) ? [0] : has(S, 20) ? [0, 1, 2] : has(S, 8) ? [0, 1, 2].slice(0, 3) : has(S, 3) ? [0, 1] : [0];
let G = {a: 60, b: 1.18, c: 6};
// Fill line (log10 biomass) for dish n: gentle at first, then a curve that random picks keep up with and committed builds outrun.
const goalFor = n => 4 + G.c * (n - 1) + G.a * (G.b ** (n - 1) - 1);

// Mutations: picked after each dish. Rarity sets the size; later dishes give bigger ones.
const RARITY = [{id: "common", name: "Common", w: 60, mag: .4, col: "#adb5bd"}, {id: "rare", name: "Rare", w: 28, mag: 1, col: "#4dabf7"}, {id: "epic", name: "Epic", w: 10, mag: 2, col: "#cc5de8"}, {id: "legendary", name: "Legendary", w: 2.5, mag: 4, col: "#fcc419"}];
const KIND = {
  all: {mag: .8, text: m => `Every tier ×${fmtL(m)}`},
  cond: {mag: 2.5, text: (m, x) => `In ${CONDS.find(c => c.id === strainOf(x).cond).name.toLowerCase()} dishes: every tier ×${fmtL(m)}`},
  tier: {mag: 1.5, text: (m, x) => `${TIER_NAMES[x.k]}s ×${fmtL(m)}`},
  cost: {mag: 2.5, text: m => `Everything ${fmtL(m)}× cheaper`},
  tap: {mag: 4, text: m => `Taps ×${fmtL(m)}`},
  bloom: {mag: 2, text: m => `Blooms ×${fmtL(m)} stronger`},
  head: {mag: 10, raw: 1, text: m => `Start each dish with ${Math.round(m)} of tiers 1–4`},
  auto: {once: 1, text: () => "Autodivide: tiers buy themselves"},
  per10: {mag: .25, raw: 1, text: m => `Every 10 bought gives +${Math.round(m * 100)}% more`},
};
const strainOf = x => STRAINS.find(s => s.id === x.s);
const mutText = x => KIND[x.kind].text(x.m, x);
function draft(S) {
  const r = rng(S.seed * 31 + S.dish * 977 + S.rerolls * 13 + 5), luck = S.luck, out = [], D = cur(S), n = D.reward === "four" ? 4 : 3;
  while (out.length < n) {
    const c0 = counts(S.muts), wsum = STRAINS.reduce((a, z) => a + 1 + c0[z.id] * .5, 0); let ys = r() * wsum, st = STRAINS[0]; for (const z of STRAINS) if ((ys -= 1 + c0[z.id] * .5) < 0) { st = z; break; } // strains you own turn up more often
    const kind = pick(r, st.kinds);
    if (KIND[kind].once && S.muts.some(x => x.kind === kind)) continue;
    const ws = RARITY.map((q, i) => q.w * (1 + luck * .15) ** i), tot = ws.reduce((s, w) => s + w, 0); let y = r() * tot, ri = 0; while ((y -= ws[ri]) > 0) ri++;
    if (S.pity >= 9 && !out.length) ri = 3; if (KIND[kind].once) ri = Math.max(ri, 1);
    if (D.reward === "rarity") ri = Math.min(3, ri + 1); if (boss(S.dish)) ri = Math.max(ri, 2); if (D.reward === "legendary" && !out.length) ri = 3;
    const scale = 1 + .12 * (S.dish - 1), K = KIND[kind], m = K.once ? 0 : K.raw ? K.mag * RARITY[ri].mag * (kind === "head" ? 1 + S.dish / 10 : 1) : K.mag * RARITY[ri].mag * scale;
    const x = {s: st.id, kind, r: ri, m: +m.toFixed(3), k: Math.floor(r() * TIERS)};
    if (has(S, 10) && r() < .2) x.s2 = pick(r, STRAINS.filter(z => z.id !== st.id)).id;
    if (!out.some(o => o.s === x.s && o.kind === x.kind)) out.push(x);
  }
  return out;
}
const counts = (muts) => { const c = Object.fromEntries(STRAINS.map(s => [s.id, 0])); for (const x of muts) { c[x.s]++; if (x.s2) c[x.s2]++; } return c; };
const cur = S => dish(S.dish, S.seed, S.v);
// All modifiers from mutations, set bonuses and this dish's conditions, in log10.
function effects(S, D = cur(S)) {
  const Q = {tier: Array(TIERS).fill(0), per10: Math.log10(2), cost: 0, step: 1, tap: 0, bloom: 2, bloomRate: 1, head: 0, auto: 0, tiers: TIERS, conds: D.conds};
  for (const x of S.muts) { const k = x.kind, m = x.m;
    if (k === "all") Q.tier = Q.tier.map(v => v + m); else if (k === "cond") { if (D.conds.includes(strainOf(x).cond)) Q.tier = Q.tier.map(v => v + m); } else if (k === "tier") Q.tier[x.k] += m;
    else if (k === "cost") Q.cost -= m; else if (k === "tap") Q.tap += m; else if (k === "bloom") Q.bloom += m; else if (k === "head") Q.head += Math.round(m); else if (k === "auto") Q.auto = 1; else if (k === "per10") Q.per10 = Math.log10(10 ** Q.per10 + m * 2); }
  const c = counts(S.muts); for (const s in c) Q.tier = Q.tier.map(v => v + setBonus(c[s]));
  for (const id of D.conds) { if (id === "rich") Q.cost -= 3; if (id === "cold") { Q.tier = Q.tier.map(v => v - 1); Q.per10 += Math.log10(1.5); } if (id === "dense") Q.step *= 1.4; if (id === "small") Q.tiers = 5; }
  return Q;
}
const light = S => cur(S).conds.includes("light") ? (S.dishT % 30 < 15 ? 1 : -1) : 0; // 1 light, -1 dark, 0 none
// Per-second multiplier (log10) of tier k right now: mutations, every-10 bonuses, and live conditions.
function mult(S, Q, k) { let m = Q.tier[k] + Q.per10 * Math.floor(S.b[k] / 10); const c = Q.conds;
  if (c.includes("light")) m += 2 * light(S); if (c.includes("fever") && k === 0) m += Math.min(60, -6 + S.dishT / 3 * Math.log10(2));
  if (c.includes("rival")) m -= S.rivals; if (k === 0 && S.bloomT > 0) m += Q.bloom; return m; }
const price = (S, Q, k) => BASE[k] + STEP[k] * Q.step * S.b[k] + Q.cost - (light(S) === -1 ? 3 : 0);
function newState(seed = Math.floor(Math.random() * 1e9)) { return {seed, dish: 1, v: 0, E: 1, L: Array(TIERS).fill(NEG), b: Array(TIERS).fill(0), muts: [], pity: 0, luck: 0, rerolls: 0, bloomT: 0, rivals: 0, rivalT: 0, taps: 0, lastTap: -9, t: 0, dishT: 0, played: 0, best: 1, auto: true, seen: [1]}; }
function enter(S) { const Q = effects(S); S.E = START; S.L = Array(TIERS).fill(NEG); S.b = Array(TIERS).fill(0); S.bloomT = 0; S.dishT = 0; S.rivals = 0; S.rivalT = 0; S.rerolled = false;
  if (Q.head) for (let k = 0; k < 4; k++) { S.b[k] = Q.head; S.L[k] = Math.log10(Q.head); }
  // The fill line follows a fixed curve, so strong builds race ahead. It never asks more than idle play reaches in 180 s (no walls), nor less than 15 s.
  const [fast, slow] = reach(S, [FLOOR, 180]); S.goal = Math.max(fast, Math.min(slow, goalFor(S.dish))); }
let FLOOR = 15;
function reach(S, marks) { const C = {...S, L: [...S.L], b: [...S.b], bloomT: 0}, Q = effects(C), out = []; let hit = C.E;
  for (let t = 1; t <= marks.at(-1); t++) { tick(C, 1, Q); buyAll(C, Q); hit = Math.max(hit, C.E); if (marks.includes(t)) out.push(hit); } return out; }
function canBuy(S, k, Q = effects(S)) { return k < Q.tiers && (k === 0 || S.b[k - 1] > 0) && S.E >= price(S, Q, k); }
function buy(S, k, Q = effects(S)) { if (!canBuy(S, k, Q)) return false; S.E = lsub(S.E, price(S, Q, k)); S.b[k]++; S.L[k] = ladd(S.L[k], 0); return true; }
function buyMax(S, k, Q = effects(S)) { let n = 0; while (n < 5000 && buy(S, k, Q)) n++; return n; }
function buyAll(S, Q = effects(S)) { let n = 0; for (let k = TIERS - 1; k >= 0; k--) n += buyMax(S, k, Q); return n; }
const rate = (S, Q = effects(S)) => S.L[0] === NEG ? NEG : S.L[0] + mult(S, Q, 0);
function tick(S, dt, Q = effects(S)) {
  const ld = Math.log10(dt); S.E = ladd(S.E, rate(S, Q) + ld);
  for (let k = 0; k < Q.tiers - 1; k++) if (S.L[k + 1] !== NEG) S.L[k] = ladd(S.L[k], S.L[k + 1] + mult(S, Q, k + 1) + ld);
  if (Q.conds.includes("acid") && S.E > 2) S.E = Math.max(2, S.E + Math.log10(.9) * dt); // dissolves stock above 100
  if (Q.conds.includes("rival") && (S.rivalT += dt) >= 6) { S.rivalT = 0; S.rivals = Math.min(3, S.rivals + 1); }
  S.t += dt; S.dishT += dt; S.played += dt; if (S.bloomT > 0) S.bloomT = Math.max(0, S.bloomT - dt);
}
// A tap is worth one second of growth (at least 1), more with Swarm taps. Faster than a hand can tap is ignored.
const tapValue = (S, Q = effects(S)) => Math.max(0, rate(S, Q)) + Q.tap;
function tap(S) { if (S.t - S.lastTap < .06) return null; S.lastTap = S.t; S.taps++; const v = tapValue(S); S.E = ladd(S.E, v); return v; }
function popRival(S) { if (S.rivals < 1) return false; S.rivals--; return true; }
function bloom(S) { S.bloomT = 10; }
const full = S => S.E >= S.goal;
const overfill = S => Math.max(0, Math.min(10, Math.floor((S.E - S.goal) / 3))); // +1 luck per 3 powers of ten past the line
// Take a mutation, then move to the chosen route (0, 1 or 2) for the next dish.
function choose(S, mut) { if (!full(S)) return false; S.muts.push(mut); S.pity = mut.r === 3 ? 0 : S.pity + 1; S.luck = 0; S.rerolls = 0; return true; }
function go(S, v) { S.dish++; S.v = v; S.best = Math.max(S.best, S.dish); enter(S); return cur(S); }
const SUF = ["", "K", "M", "B", "T", "Qa", "Qi"];
function fmtL(l) { if (l === NEG || l < 0) return l === NEG ? "0" : (10 ** l).toFixed(2).replace(/\.?0+$/, ""); if (l < 3) { const v = 10 ** l; return v < 10 && v % 1 > .05 ? v.toFixed(1) : Math.floor(v + 1e-9).toString(); }
  const e = Math.floor(l + 1e-9); if (e < 18) { const g = Math.floor(e / 3), v = 10 ** (l - g * 3); return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + SUF[g]; }
  if (e < 1e6) return (10 ** (l - e)).toFixed(2) + "e" + e; return "e" + Math.floor(l).toLocaleString("en"); }
if (typeof module !== "undefined") module.exports = {setK: k => { SETK = k; }, setFloor: f => { FLOOR = f; }, NEG, ladd, lsub, rng, TIERS, TIER_NAMES, STRAINS, CONDS, UNLOCKS, RARITY, KIND, setBonus, dish, routes, goalFor, G, draft, counts, mutText, cur, effects, light, mult, price, newState, enter, reach, canBuy, buy, buyMax, buyAll, rate, tick, tapValue, tap, popRival, bloom, full, overfill, choose, go, fmtL, boss, has};
