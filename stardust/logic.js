// Stardust economy. Pure functions so the pacing can be tested.
const GENS = [
  {id: "mote", name: "Dust Mote", cost: 10, rate: .2, color: "#a5d8ff"},
  {id: "comet", name: "Comet", cost: 120, rate: 1.5, color: "#74c0fc"},
  {id: "moon", name: "Moon", cost: 1500, rate: 12, color: "#dee2e6"},
  {id: "planet", name: "Planet", cost: 2e4, rate: 90, color: "#69db7c"},
  {id: "star", name: "Star", cost: 3e5, rate: 700, color: "#ffd43b"},
  {id: "nebula", name: "Nebula", cost: 5e6, rate: 6e3, color: "#f783ac"},
  {id: "galaxy", name: "Galaxy", cost: 8e7, rate: 5e4, color: "#b197fc"},
  {id: "quasar", name: "Quasar", cost: 1.5e9, rate: 4.5e5, color: "#ff8787"},
];
const GROWTH = 1.15, MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400, 500];
// Upgrades: unlocked by a condition, bought once.
const UPGRADES = [];
GENS.forEach((g, i) => [10, 25, 50, 100].forEach((n, k) => UPGRADES.push({id: `${g.id}${n}`, name: `${["Polished", "Bright", "Radiant", "Brilliant"][k]} ${g.name}s`, text: `${g.name}s make ×${k < 3 ? 2 : 3}`,
  cost: g.cost * [12, 60, 600, 9000][k], when: S => S.owned[i] >= n, apply: E => { E.gen[i] *= k < 3 ? 2 : 3; }})));
[[1, 25], [2, 500], [3, 3e4], [4, 2e6], [5, 2e8]].forEach(([k, c], j) => UPGRADES.push({id: `hand${k}`, name: ["Warm hands", "Steady hands", "Star touch", "Gravity well", "Big bang touch"][j],
  text: j < 2 ? "Clicks ×2" : `Clicks also give ${[1, 3, 8][j - 2]}% of your per-second rate`, cost: c, when: S => S.clicks >= [20, 150, 600, 1500, 3000][j],
  apply: E => { if (j < 2) E.click *= 2; else E.clickPct += [1, 3, 8][j - 2] / 100; }}));
[[1e4, "Starlight"], [1e6, "Cosmic tide"], [1e8, "Event horizon"], [1e10, "Dark energy"]].forEach(([c, n], j) => UPGRADES.push({id: `all${j}`, name: n, text: "Everything makes +50%", cost: c * 5,
  when: S => S.total >= c, apply: E => { E.all *= 1.5; }}));
UPGRADES.push({id: "lucky", name: "Lucky sky", text: "Shooting stars come twice as often", cost: 5e4, when: S => S.caught >= 3, apply: E => { E.starRate *= 2; }});
UPGRADES.push({id: "lucky2", name: "Wishing", text: "Shooting stars give twice as much", cost: 5e6, when: S => S.caught >= 10, apply: E => { E.starPow *= 2; }});

function newState() { return {dust: 0, total: 0, life: 0, owned: GENS.map(() => 0), ups: [], clicks: 0, caught: 0, novas: 0, frenzy: 0, t: 0, ach: []}; }
// Combined multipliers from upgrades, milestones and novas.
function effects(S) {
  const E = {gen: GENS.map(() => 1), click: 1, clickPct: 0, all: 1 + S.novas * .1, starRate: 1, starPow: 1};
  for (const id of S.ups) UPGRADES.find(u => u.id === id)?.apply(E);
  S.owned.forEach((n, i) => { E.gen[i] *= 2 ** MILESTONES.filter(m => n >= m).length; });
  return E;
}
const perGen = (S, E, i) => GENS[i].rate * S.owned[i] * E.gen[i] * E.all * (S.frenzy > 0 ? 7 : 1);
const rate = (S, E = effects(S)) => GENS.reduce((s, _, i) => s + perGen(S, E, i), 0);
const clickValue = (S, E = effects(S)) => (E.click * E.all + rate(S, E) * E.clickPct) * (S.frenzy > 0 ? 7 : 1);
// Cost of buying n more of generator i (geometric series).
const cost = (S, i, n = 1) => GENS[i].cost * GROWTH ** S.owned[i] * (GROWTH ** n - 1) / (GROWTH - 1);
const maxAfford = (S, i) => { const c0 = GENS[i].cost * GROWTH ** S.owned[i]; return Math.max(0, Math.floor(Math.log(S.dust * (GROWTH - 1) / c0 + 1) / Math.log(GROWTH))); };
function buy(S, i, n = 1) { const c = cost(S, i, n); if (n < 1 || c > S.dust + 1e-9) return false; S.dust -= c; S.owned[i] += n; return true; }
const available = S => UPGRADES.filter(u => !S.ups.includes(u.id) && u.when(S));
function buyUp(S, id) { const u = UPGRADES.find(x => x.id === id); if (!u || S.ups.includes(id) || !u.when(S) || u.cost > S.dust) return false; S.dust -= u.cost; S.ups.push(id); return true; }
function gain(S, v) { S.dust += v; S.total += v; S.life += v; }
function click(S) { const v = clickValue(S); gain(S, v); S.clicks++; return v; }
function tick(S, dt) { gain(S, rate(S) * dt); S.t += dt; if (S.frenzy > 0) S.frenzy = Math.max(0, S.frenzy - dt); }
// Shooting star reward: either a lump (60 s of output, at least 30 clicks) or a 7× frenzy for 15 s.
function catchStar(S, r = Math.random) {
  const E = effects(S); S.caught++;
  if (r() < .3 && rate(S, E) > 0) { S.frenzy = 15; return {kind: "frenzy"}; }
  const v = Math.max(rate(S, E) * 60, clickValue(S, E) * 30) * E.starPow; gain(S, v); return {kind: "lump", v};
}
// Supernova: reset this run for novas (each +10% to everything, forever).
const NOVA_AT = 1e9;
const novasFor = total => Math.floor(Math.sqrt(total / NOVA_AT) * 2);
function supernova(S) { const n = novasFor(S.total); if (n < 1) return 0; const keep = {novas: S.novas + n, life: S.life, ach: S.ach, caught: S.caught}; Object.assign(S, newState(), keep); return n; }
const ACH = [
  ["First spark", S => S.clicks >= 1], ["Hundred taps", S => S.clicks >= 100], ["Thousand taps", S => S.clicks >= 1000],
  ["Your first comet", S => S.owned[1] >= 1], ["Moonrise", S => S.owned[2] >= 1], ["World builder", S => S.owned[3] >= 1], ["Starmaker", S => S.owned[4] >= 1],
  ["Nebulous", S => S.owned[5] >= 1], ["Galactic", S => S.owned[6] >= 1], ["Quasar", S => S.owned[7] >= 1],
  ["Make a wish", S => S.caught >= 1], ["Star catcher", S => S.caught >= 25], ["Million", S => S.total >= 1e6], ["Billion", S => S.total >= 1e9],
  ["Supernova", S => S.novas >= 1], ["Hundred motes", S => S.owned[0] >= 100],
];
const newAch = S => ACH.filter(([n, f]) => !S.ach.includes(n) && f(S)).map(([n]) => (S.ach.push(n), n));
const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
function fmt(n) { if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString(); const e = Math.floor(Math.log10(n) / 3); if (e >= SUF.length) return n.toExponential(2); const v = n / 1000 ** e; return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + SUF[e]; }
if (typeof module !== "undefined") module.exports = {ACH, GENS, UPGRADES, MILESTONES, newState, effects, rate, clickValue, cost, maxAfford, buy, available, buyUp, click, tick, catchStar, novasFor, supernova, newAch, fmt, gain};
