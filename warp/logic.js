// Warp: an endless idle game across procedurally generated worlds.
// Every number is stored as its log10 so it can grow without limit (energy 1e500 is stored as 500).
const NEG = -Infinity;
const ladd = (a, b) => a === NEG ? b : b === NEG ? a : Math.max(a, b) + Math.log10(1 + 10 ** -Math.abs(a - b));
const lsub = (a, b) => b >= a ? NEG : b === NEG ? a : a + Math.log10(1 - 10 ** (b - a));
// Seeded random numbers, so a world is the same every time you load it.
function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const TIERS = 8;
const BASE = [1, 2, 4, 6, 9, 13, 18, 24], STEP = [.3, .4, .5, .6, .8, 1, 1.2, 1.5]; // log10 price, log10 price rise per unit
const BIOMES = [
  {id: "ember", name: "Ember", hue: 18, tiers: ["Spark", "Cinder", "Flare", "Magma Pool", "Lava Vent", "Fire Geyser", "Ash Titan", "Sun Forge"]},
  {id: "tide", name: "Tide", hue: 200, tiers: ["Droplet", "Ripple", "Current", "Reef", "Whirlpool", "Abyss Pump", "Leviathan", "Moon Tide"]},
  {id: "grove", name: "Grove", hue: 120, tiers: ["Seed", "Sprout", "Vine", "Thicket", "Elder Tree", "Spore Tower", "World Root", "Bloom Heart"]},
  {id: "frost", name: "Frost", hue: 190, tiers: ["Flake", "Icicle", "Drift", "Glacier", "Ice Spire", "Frost Engine", "Cold Titan", "Winter Core"]},
  {id: "volt", name: "Volt", hue: 52, tiers: ["Charge", "Coil", "Dynamo", "Tesla Spire", "Storm Cell", "Ion Lake", "Arc Titan", "Thunder Engine"]},
  {id: "crystal", name: "Crystal", hue: 285, tiers: ["Shard", "Prism", "Geode", "Crystal Field", "Resonator", "Lattice", "Monolith", "Star Crystal"]},
  {id: "void", name: "Void", hue: 260, tiers: ["Mote", "Shade", "Rift", "Echo", "Hollow", "Singularity", "Null Engine", "Eclipse"]},
];
const SYL = ["ka", "vel", "mar", "o", "thi", "ra", "zu", "len", "dor", "is", "qua", "bel", "nyx", "or", "sa", "tel", "um", "rho", "ix", "an"];
const QUIRKS = [
  {id: "fertile", name: "Fertile", text: "Tier 1 makes ×1,000", apply: Q => { Q.tier[0] += 3; }},
  {id: "deep", name: "Deep core", text: "Tier 8 makes ×1M", apply: Q => { Q.tier[7] += 6; }},
  {id: "echo", name: "Echo", text: "Every 10 bought gives ×3 instead of ×2", apply: Q => { Q.per10 += Math.log10(1.5); }},
  {id: "stormy", name: "Stormy", text: "Surges come 3× as often", apply: Q => { Q.surgeRate *= 3; }},
  {id: "rich", name: "Rich veins", text: "Everything costs ÷1,000", apply: Q => { Q.cost -= 3; }},
  {id: "bright", name: "Bright", text: "Taps are ×1,000", apply: Q => { Q.tap += 3; }},
  {id: "dense", name: "Dense", text: "Prices rise 40% faster", hard: 1, apply: Q => { Q.step *= 1.4; }},
  {id: "thin", name: "Thin air", text: "Energy ÷10,000", hard: 1, apply: Q => { Q.all -= 4; }},
  {id: "small", name: "Small world", text: "Only 6 tiers", hard: 1, apply: Q => { Q.tiers = 6; }},
  {id: "slow", name: "Heavy", text: "Every tier makes ÷10", hard: 1, apply: Q => { for (let k = 0; k < TIERS; k++) Q.tier[k] -= 1; }},
];
const boss = n => n % 5 === 0;
function world(n, seed) {
  const r = rng(seed * 7919 + n * 104729); r(); r();
  const b = pick(r, BIOMES), name = (pick(r, SYL) + pick(r, SYL) + (r() < .5 ? pick(r, SYL) : "")).replace(/^./, c => c.toUpperCase()) + " " + ["I", "II", "III", "IV", "V", "VI", "VII"][Math.floor(r() * 7)];
  const good = QUIRKS.filter(q => !q.hard), hard = QUIRKS.filter(q => q.hard), quirks = [];
  if (n > 1) quirks.push(pick(r, boss(n) ? hard : r() < .7 ? good : hard).id);
  if (boss(n)) { let q; do q = pick(r, good).id; while (quirks.includes(q)); quirks.push(q); }
  return {n, name, biome: b, quirks, hue: b.hue + Math.floor(r() * 30 - 15), rings: r() < .4, moons: 1 + Math.floor(r() * 3)};
}
// Gate goal (log10 energy) for world n. Grows a little faster than artifacts do, so worlds keep taking a few minutes.
let G = {a: 8, b: 1.2, c: 6};
const goalFor = n => G.a * G.b ** (n - 1) + G.c * (n - 1);

// Artifacts: one picked from three after each world. Rarity sets the size; later worlds give bigger ones.
const RARITY = [{id: "common", name: "Common", w: 60, mag: .4, col: "#adb5bd"}, {id: "rare", name: "Rare", w: 28, mag: 1, col: "#4dabf7"}, {id: "epic", name: "Epic", w: 10, mag: 2, col: "#cc5de8"}, {id: "legendary", name: "Legendary", w: 2.5, mag: 4, col: "#fcc419"}];
const ART = [
  {id: "all", w: 4, name: "Amplifier", text: m => `Every tier ×${fmtL(m)}`, mag: 1},
  {id: "tier", w: 3, name: "Focus", text: (m, k, S) => `${tierName(S, k)} (tier ${k + 1}) ×${fmtL(m)}`, mag: 1.5},
  {id: "per10", w: 1.2, name: "Resonance", text: m => `Every 10 bought gives +${(m * 100).toFixed(0)}% more`, mag: .25, raw: 1},
  {id: "cost", w: 1.5, name: "Discount", text: m => `Everything costs ÷${fmtL(m)}`, mag: 3},
  {id: "tap", w: 1, name: "Hand", text: m => `Taps ×${fmtL(m)}`, mag: 4},
  {id: "surge", w: 1, name: "Lightning rod", text: m => `Surges ×${fmtL(m)} stronger`, mag: 2},
  {id: "head", w: 1, name: "Seedbank", text: m => `Start each world with ${Math.round(m)} of tiers 1–4`, mag: 10, raw: 1},
  {id: "auto", w: .7, name: "Autobuilder", text: () => "Tiers buy themselves, top first", once: 1},
  {id: "luck", w: .6, name: "Four-leaf", text: m => `Rarer artifacts (+${Math.round(m)} luck)`, mag: 3, raw: 1},
];
const tierName = (S, k) => world(S.world, S.seed).biome.tiers[k];
function draft(S) {
  const r = rng(S.seed * 31 + S.world * 977 + S.rerolls * 13), luck = S.luck + effects(S).luck, out = [];
  while (out.length < 3) {
    const pool = ART.filter(a => !(a.once && S.arts.some(x => x.id === a.id)) && !out.some(x => x.id === a.id));
    let x = r() * pool.reduce((s, a) => s + a.w, 0), a = pool[0]; for (const p of pool) if ((x -= p.w) < 0) { a = p; break; }
    const ws = RARITY.map((q, i) => q.w * (1 + luck * .15) ** i), tot = ws.reduce((s, w) => s + w, 0); let y = r() * tot, ri = 0; while ((y -= ws[ri]) > 0) ri++;
    if (S.pity >= 9 && out.length === 0) ri = 3;
    if (a.once && ri < 1) ri = 1;
    const scale = 1 + .12 * (S.world - 1), m = a.raw ? a.mag * RARITY[ri].mag * (a.id === "head" ? 1 + S.world / 10 : 1) : a.mag * RARITY[ri].mag * scale;
    out.push({id: a.id, r: ri, m: +m.toFixed(3), k: a.id === "tier" ? Math.floor(r() * TIERS) : 0});
  }
  return out;
}
const artText = (S, x) => ART.find(a => a.id === x.id).text(x.m, x.k, S);
// All modifiers from artifacts and this world's quirks, in log10.
function effects(S) {
  const Q = {tier: Array(TIERS).fill(0), all: 0, per10: Math.log10(2), cost: 0, step: 1, tap: 0, surge: 2, surgeRate: 1, head: 0, auto: 0, luck: 0, tiers: TIERS};
  for (const x of S.arts) { if (x.id === "all") for (let k = 0; k < TIERS; k++) Q.tier[k] += x.m; else if (x.id === "tier") Q.tier[x.k] += x.m; else if (x.id === "per10") Q.per10 = Math.log10(10 ** Q.per10 + x.m * 2);
    else if (x.id === "cost") Q.cost -= x.m; else if (x.id === "tap") Q.tap += x.m; else if (x.id === "surge") Q.surge += x.m; else if (x.id === "head") Q.head += Math.round(x.m); else if (x.id === "auto") Q.auto = 1; else if (x.id === "luck") Q.luck += x.m; }
  for (const id of world(S.world, S.seed).quirks) QUIRKS.find(q => q.id === id).apply(Q);
  return Q;
}
const mult = (S, Q, k) => Q.tier[k] + Q.per10 * Math.floor(S.b[k] / 10) + (k === 0 ? Q.all : 0) + (S.surgeT > 0 ? Q.surge / TIERS * (k === 0 ? TIERS : 0) : 0);
const price = (S, Q, k) => BASE[k] + STEP[k] * Q.step * S.b[k] + Q.cost;
function newState(seed = Math.floor(Math.random() * 1e9)) { return {seed, world: 1, E: 1, L: Array(TIERS).fill(NEG), b: Array(TIERS).fill(0), arts: [], pity: 0, luck: 0, rerolls: 0, surgeT: 0, taps: 0, lastTap: -9, t: 0, worldT: 0, played: 0, best: 1, fastest: {}, auto: true}; }
function enter(S) { const Q = effects(S); S.E = 1; S.L = Array(TIERS).fill(NEG); S.b = Array(TIERS).fill(0); S.surgeT = 0; S.worldT = 0;
  if (Q.head) for (let k = 0; k < 4; k++) { S.b[k] = Q.head; S.L[k] = Math.log10(Q.head); }
  // The gate follows a fixed curve, kept between what idle play reaches in 45 s and in 180 s: strong picks let you race ahead, and no world is a wall.
  const [fast, slow] = reach(S, [45, 180]); S.goal = Math.max(fast, Math.min(slow, goalFor(S.world))); }
// log10 energy that buying everything each second (no taps) reaches by each of the given seconds in this world.
function reach(S, marks) { const C = {...S, L: [...S.L], b: [...S.b], surgeT: 0}, Q = effects(C), out = []; let hit = C.E;
  for (let t = 1; t <= marks.at(-1); t++) { tick(C, 1, Q); buyAll(C, Q); hit = Math.max(hit, C.E); if (marks.includes(t)) out.push(hit); } return out; }
function canBuy(S, k, Q = effects(S)) { return k < Q.tiers && (k === 0 || S.b[k - 1] > 0) && S.E >= price(S, Q, k); }
function buy(S, k, Q = effects(S)) { if (!canBuy(S, k, Q)) return false; S.E = lsub(S.E, price(S, Q, k)); if (S.E < 0) S.E = Math.max(S.E, NEG); S.b[k]++; S.L[k] = ladd(S.L[k], 0); return true; }
function buyMax(S, k, Q = effects(S)) { let n = 0; while (n < 5000 && buy(S, k, Q)) n++; return n; }
function buyAll(S, Q = effects(S)) { let n = 0; for (let k = TIERS - 1; k >= 0; k--) n += buyMax(S, k, Q); return n; }
// Energy per second (log10), and the rate each tier grows the one below.
const rate = (S, Q = effects(S)) => S.L[0] === NEG ? NEG : S.L[0] + mult(S, Q, 0);
function tick(S, dt, Q = effects(S)) {
  const ld = Math.log10(dt); S.E = ladd(S.E, rate(S, Q) + ld);
  for (let k = 0; k < Q.tiers - 1; k++) if (S.L[k + 1] !== NEG) S.L[k] = ladd(S.L[k], S.L[k + 1] + mult(S, Q, k + 1) + ld);
  S.t += dt; S.worldT += dt; S.played += dt; if (S.surgeT > 0) S.surgeT = Math.max(0, S.surgeT - dt);
}
// A tap is worth one second of energy (at least 1), more with Hand artifacts. Taps faster than a hand can manage are ignored.
const tapValue = (S, Q = effects(S)) => Math.max(0, rate(S, Q)) + Q.tap;
function tap(S) { if (S.t - S.lastTap < .06) return null; S.lastTap = S.t; S.taps++; const v = tapValue(S); S.E = ladd(S.E, v); return v; }
function surge(S) { S.surgeT = 10; }
const charged = S => S.E >= S.goal;
const overcharge = S => Math.max(0, Math.min(10, Math.floor((S.E - S.goal) / 3))); // +1 luck per 3 orders past the goal
function warp(S, choice) {
  if (!charged(S)) return false; const w = world(S.world, S.seed), f = S.fastest[S.world];
  if (!f || S.worldT < f) S.fastest[S.world] = Math.round(S.worldT);
  S.arts.push(choice); S.pity = choice.r === 3 ? 0 : S.pity + 1; S.luck = 0; S.rerolls = 0; S.world++; S.best = Math.max(S.best, S.world); enter(S); return w;
}
// Number formatting from log10: 1234 -> 1.23K, 1e45 -> 1.00e45, 1e12345 -> e12,345
const SUF = ["", "K", "M", "B", "T", "Qa", "Qi"];
function fmtL(l) { if (l === NEG || l < 0) return l === NEG ? "0" : (10 ** l).toFixed(2).replace(/\.?0+$/, ""); if (l < 3) { const v = 10 ** l; return v < 10 && v % 1 > .05 ? v.toFixed(1) : Math.floor(v + 1e-9).toString(); }
  const e = Math.floor(l + 1e-9); if (e < 18) { const g = Math.floor(e / 3), v = 10 ** (l - g * 3); return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + SUF[g]; }
  if (e < 1e6) return (10 ** (l - e)).toFixed(2) + "e" + e; return "e" + Math.floor(l).toLocaleString("en"); }
if (typeof module !== "undefined") module.exports = {NEG, ladd, lsub, rng, TIERS, BIOMES, QUIRKS, RARITY, ART, world, goalFor, G, draft, artText, effects, mult, price, newState, enter, canBuy, buy, buyMax, buyAll, rate, tick, tapValue, tap, surge, charged, overcharge, reach, warp, fmtL, boss};
