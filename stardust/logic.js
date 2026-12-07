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
  {id: "pulsar", name: "Pulsar", cost: 3e10, rate: 4e6, color: "#63e6be", need: "pulsar"},
  {id: "hole", name: "Black Hole", cost: 6e11, rate: 3.5e7, color: "#868e96", need: "c:small"},
  {id: "web", name: "Cosmic Web", cost: 1.5e13, rate: 3e8, color: "#ffa8a8", need: "web"},
  {id: "multi", name: "Multiverse", cost: 4e14, rate: 2.8e9, color: "#e599f7", need: "c:cold"},
];
const MILESTONES = [10, 25, 50, 100, 150, 200, 300, 400, 500];
const END = 2e25; // stardust in one universe that lights a new one: the ending
// Upgrades: unlocked by a condition, bought once.
const UPGRADES = [];
GENS.forEach((g, i) => [10, 25, 50, 100].forEach((n, k) => UPGRADES.push({id: `${g.id}${n}`, name: `${["Polished", "Bright", "Radiant", "Brilliant"][k]} ${g.name}s`, text: `${g.name}s make ×${k < 3 ? 2 : 3}`,
  cost: g.cost * [12, 60, 600, 9000][k], when: S => S.owned[i] >= n, apply: E => { E.gen[i] *= k < 3 ? 2 : 3; }})));
GENS.forEach((g, i) => i && UPGRADES.push({id: `syn${i}`, name: `${g.name} wake`, text: `${GENS[i - 1].name}s +2% for each ${g.name}`, cost: g.cost * 40, when: S => S.owned[i] >= 15,
  apply: (E, S) => { E.gen[i - 1] *= 1 + .02 * S.owned[i]; }}));
[[1, 25], [2, 500], [3, 3e4], [4, 2e6], [5, 2e8]].forEach(([k, c], j) => UPGRADES.push({id: `hand${k}`, name: ["Warm hands", "Steady hands", "Star touch", "Gravity well", "Big bang touch"][j],
  text: j < 2 ? "Taps ×2" : `Taps also give ${[1, 3, 8][j - 2]}% of your per-second rate`, cost: c, when: S => S.clicks >= [20, 150, 600, 1500, 3000][j],
  apply: E => { if (j < 2) E.click *= 2; else E.clickPct += [1, 3, 8][j - 2] / 100; }}));
["Starlight", "Cosmic tide", "Event horizon", "Dark energy", "Inflation", "Vacuum bloom", "Hawking glow", "Planck light"].forEach((n, j) => { const c = 10 ** (4 + 2 * j);
  UPGRADES.push({id: `all${j}`, name: n, text: "Everything makes +50%", cost: c * 5, when: S => S.total >= c, apply: E => { E.all *= 1.5; }}); });
UPGRADES.push({id: "lucky", name: "Lucky sky", text: "Shooting stars come twice as often", cost: 5e4, when: S => S.caught >= 3, apply: E => { E.starRate *= 2; }});
UPGRADES.push({id: "lucky2", name: "Wishing", text: "Shooting stars give twice as much", cost: 5e6, when: S => S.caught >= 10, apply: E => { E.starPow *= 2; }});

const UP = Object.fromEntries(UPGRADES.map(u => [u.id, u]));
// Constellations: bought with novas. Unspent novas each add about +10% to everything, so spending is a choice.
const TREE = [
  {id: "h1", col: 0, name: "Spark fingers", text: "Taps ×3", cost: 1, apply: E => { E.click *= 3; }},
  {id: "h2", col: 0, name: "Rhythm", text: "Tapping fast builds a combo, up to ×3 per tap", cost: 3, req: "h1", apply: E => { E.combo = 1; }},
  {id: "h3", col: 0, name: "Starfall", text: "Taps also give 5% of your per-second rate", cost: 20, req: "h2", apply: E => { E.clickPct += .05; }},
  {id: "h4", col: 0, name: "Golden hour", text: "Frenzies last twice as long and are ×10", cost: 150, req: "h3", apply: E => { E.frenzyT *= 2; E.frenzyMul = 10; }},
  {id: "h5", col: 0, name: "Burst", text: "Every 100th tap releases 2 minutes of output", cost: 3000, req: "h4", apply: E => { E.burst = 1; }},
  {id: "o1", col: 1, name: "Head start", text: "Begin each universe with 10 motes, comets and moons", cost: 1, apply: E => { E.head = 1; }},
  {id: "o2", col: 1, name: "Autopilot", text: "Generators buy themselves (switch in Build)", cost: 4, req: "o1", apply: E => { E.auto = 1; }},
  {id: "o3", col: 1, name: "Gravity", text: "Every generator +1% for each of the next one up", cost: 25, req: "o2", apply: E => { E.gravity = .01; }},
  {id: "o4", col: 1, name: "Long night", text: "Earn while away for up to 24 hours", cost: 400, req: "o3", apply: E => { E.away = 24; }},
  {id: "o5", col: 1, name: "Memory", text: "Keep your upgrades through supernovas", cost: 5000, req: "o4", apply: E => { E.keepUps = 1; }},
  {id: "s1", col: 2, name: "Clear skies", text: "Shooting stars come twice as often", cost: 2, apply: E => { E.starRate *= 2; }},
  {id: "s2", col: 2, name: "Wishes", text: "Shooting stars give 3× as much", cost: 6, req: "s1", apply: E => { E.starPow *= 3; }},
  {id: "s3", col: 2, name: "Meteor shower", text: "Some skies bring three stars at once", cost: 40, req: "s2", apply: E => { E.shower = 1; }},
  {id: "s4", col: 2, name: "Golden star", text: "1 in 8 shooting stars is golden: ×77 for 7 seconds", cost: 800, req: "s3", apply: E => { E.golden = 1; }},
  {id: "s5", col: 2, name: "Wish upon", text: "Each star caught adds +1% to everything, this universe", cost: 12000, req: "s4", apply: E => { E.wishPct = .01; }},
  {id: "pulsar", col: 3, name: "Pulsar", text: "A new generator, beyond quasars", cost: 4, apply: () => {}},
  {id: "trials", col: 3, name: "Trials", text: "Unlock trials: harder universes with lasting rewards", cost: 8, req: "pulsar", apply: () => {}},
  {id: "web", col: 3, name: "Cosmic web", text: "A new generator, beyond black holes", cost: 1500, req: "trials", apply: () => {}},
  {id: "dark", col: 3, name: "Dark matter", text: "Unspent novas count for 50% more", cost: 30000, req: "web", apply: E => { E.novaPct = .15; }},
];
// Trials: a universe with a rule. Reach the goal to win a lasting reward.
const TRIALS = [
  {id: "dark", name: "Dark sky", rule: "Tapping does nothing.", goal: 1e11, reward: "Generator prices rise slower (×1.14 instead of ×1.15)", apply: E => { E.growth = 1.14; }},
  {id: "small", name: "Small universe", rule: "Only the first 4 generators.", goal: 1e10, reward: "Unlocks the Black Hole generator", apply: () => {}},
  {id: "entropy", name: "Entropy", rule: "Unspent stardust fades 3% every second.", goal: 1e15, reward: "Every 'owned' milestone gives ×2.5 instead of ×2", apply: E => { E.milestone = 2.5; }},
  {id: "silence", name: "Silence", rule: "No upgrades.", goal: 1e17, reward: "Upgrades cost 90% less", apply: E => { E.upCost = .1; }},
  {id: "cold", name: "Cold", rule: "Everything makes 100× less.", goal: 1e19, reward: "Unlocks the Multiverse generator", apply: () => {}},
  {id: "rush", name: "Rush", rule: "A race against the clock.", goal: 1e22, limit: 480, reward: "Everything makes ×5", apply: E => { E.all *= 5; }},
];
function newState() { return {dust: 0, total: 0, life: 0, owned: GENS.map(() => 0), ups: [], clicks: 0, caught: 0, runCaught: 0, novas: 0, novasEver: 0, tree: [], trial: null, trialT: 0, done: [], auto: true, frenzy: 0, fm: 7, combo: 0, lastTap: -9, t: 0, played: 0, runs: 0, ach: [], story: [], ended: false}; }
const has = (S, need) => !need || (need.startsWith("c:") ? S.done.includes(need.slice(2)) : S.tree.includes(need));
const unlocked = (S, i) => has(S, GENS[i].need) && !(S.trial === "small" && i >= 4);
function effects(S) {
  const E = {gen: GENS.map(() => 1), click: 1, clickPct: 0, all: 1, starRate: 1, starPow: 1, frenzyT: 15, frenzyMul: 7, growth: 1.15, milestone: 2, upCost: 1, novaPct: .1, away: 8};
  for (const id of S.tree) TREE.find(n => n.id === id).apply(E);
  for (const id of S.done) TRIALS.find(t => t.id === id).apply(E);
  if (S.trial !== "silence") for (const id of S.ups) UP[id]?.apply(E, S);
  E.all *= novaMul(S.novas, E.novaPct) * (1 + (E.wishPct || 0) * S.runCaught) * (S.trial === "cold" ? .01 : 1);
  S.owned.forEach((n, i) => { E.gen[i] *= E.milestone ** MILESTONES.filter(m => n >= m).length * (1 + (E.gravity || 0) * (S.owned[i + 1] || 0)); });
  return E;
}
// Novas: +10% each up to 100, then the boost grows with the square root (keeps late runs from snowballing).
const novaMul = (n, p) => n <= 100 ? 1 + p * n : (1 + p * 100) * (n / 100) ** NOVA_EXP;
const perGen = (S, E, i) => GENS[i].rate * S.owned[i] * E.gen[i] * E.all * (S.frenzy > 0 ? S.fm : 1);
const rate = (S, E = effects(S)) => GENS.reduce((s, _, i) => s + perGen(S, E, i), 0);
const comboMul = (S, E) => E.combo ? 1 + Math.min(2, S.combo / 30) : 1;
const clickValue = (S, E = effects(S)) => S.trial === "dark" ? 0 : (E.click * E.all * (S.frenzy > 0 ? S.fm : 1) + rate(S, E) * E.clickPct) * comboMul(S, E);
// Cost of buying n more of generator i (geometric series).
const growth = S => effects(S).growth;
const cost = (S, i, n = 1, g = growth(S)) => GENS[i].cost * g ** S.owned[i] * (g ** n - 1) / (g - 1);
const maxAfford = (S, i, g = growth(S)) => { const c0 = GENS[i].cost * g ** S.owned[i]; return Math.max(0, Math.floor(Math.log(S.dust * (g - 1) / c0 + 1) / Math.log(g) + 1e-9)); };
function buy(S, i, n = 1) { if (n < 1 || !unlocked(S, i)) return false; const c = cost(S, i, n); if (c > S.dust * (1 + 1e-12)) return false; S.dust = Math.max(0, S.dust - c); S.owned[i] += n; return true; }
const upCost = (S, u) => u.cost * effects(S).upCost;
const available = S => S.trial === "silence" ? [] : UPGRADES.filter(u => !S.ups.includes(u.id) && u.when(S));
function buyUp(S, id) { const u = UPGRADES.find(x => x.id === id); if (!u || S.ups.includes(id) || !available(S).includes(u)) return false; const c = upCost(S, u); if (c > S.dust) return false; S.dust -= c; S.ups.push(id); return true; }
// Autopilot: from the top generator down, buy as many as you can afford.
function autobuy(S) { if (!S.auto || !effects(S).auto) return 0; let n = 0; for (let i = GENS.length - 1; i >= 0; i--) { const k = maxAfford(S, i); if (k && buy(S, i, k)) n += k; } return n; }
function gain(S, v) { S.dust += v; S.total += v; S.life += v; }
function click(S) {
  const E = effects(S); if (S.trial === "dark") return 0;
  if (S.t - S.lastTap < .06) return null; // faster than a hand can tap (autoclickers): ignored
  S.combo = S.t - S.lastTap < .6 ? S.combo + 1 : 0; S.lastTap = S.t;
  let v = clickValue(S, E); S.clicks++; if (E.burst && S.clicks % 100 === 0) v += rate(S, E) * 120; gain(S, v); return v;
}
function tick(S, dt) {
  gain(S, rate(S) * dt); S.t += dt; S.played += dt;
  if (S.trial === "entropy") S.dust *= .97 ** dt;
  if (S.trial) S.trialT += dt;
  if (S.frenzy > 0) S.frenzy = Math.max(0, S.frenzy - dt);
  if (S.t - S.lastTap > .6) S.combo = 0;
}
// Shooting star: a lump (60 s of output, at least 30 taps), or a frenzy. Golden stars are a ×77 frenzy.
function catchStar(S, r = Math.random, golden = false) {
  const E = effects(S); S.caught++; S.runCaught++;
  if (golden) { S.frenzy = 7; S.fm = 77; return {kind: "golden"}; }
  if (r() < .3 && rate(S, E) > 0) { S.frenzy = E.frenzyT; S.fm = E.frenzyMul; return {kind: "frenzy", mul: E.frenzyMul, t: E.frenzyT}; }
  const v = Math.max(rate(S, E) * 60, E.click * E.all * 30) * E.starPow; gain(S, v); return {kind: "lump", v};
}
// Supernova: reset this universe for novas.
const NOVA_AT = 2e8;
// Novas grow slowly with stardust: each new generator tier multiplies output so much that a faster formula snowballs.
const novasFor = total => Math.floor(3 * (total / NOVA_AT) ** NOVA_POW);
let NOVA_POW = .3, NOVA_EXP = .5;
const totalFor = n => NOVA_AT * (n / 3) ** (1 / NOVA_POW); // stardust needed for n novas
function reset(S) {
  const E = effects(S), keep = {}; for (const k of ["novas", "novasEver", "tree", "done", "auto", "clicks", "caught", "life", "ach", "story", "played", "runs", "ended"]) keep[k] = S[k];
  if (E.keepUps) keep.ups = S.ups; Object.assign(S, newState(), keep);
  if (E.head) for (const i of [0, 1, 2]) S.owned[i] = 10;
}
function supernova(S) { const n = novasFor(S.total); if (n < 1) return 0; S.novas += n; S.novasEver += n; S.runs++; reset(S); return n; }
function buyNode(S, id) { const n = TREE.find(x => x.id === id); if (!n || S.tree.includes(id) || (n.req && !S.tree.includes(n.req)) || S.novas < n.cost) return false; S.novas -= n.cost; S.tree.push(id); return true; }
// Starting a trial goes supernova first (you keep what you earned), then the universe has the trial's rule.
function startTrial(S, id) { if (!S.tree.includes("trials") || S.done.includes(id)) return false; if (!supernova(S)) reset(S); S.trial = id; S.trialT = 0; return true; }
function trialCheck(S) { const T = TRIALS.find(t => t.id === S.trial); if (!T) return null;
  if (S.total >= T.goal) { S.done.push(T.id); S.trial = null; return "won"; }
  if (T.limit && S.trialT > T.limit) { S.trial = null; return "failed"; } return null; }
const STORY = [
  [S => S.total > 0, "In the cold dark, one spark is left. You."],
  [S => S.owned[1] > 0, "Something answers your light. A comet, drawn in."],
  [S => S.owned[2] > 0, "Your light catches stone. A moon begins to turn."],
  [S => S.owned[3] > 0, "A world. There will be rain on it, someday."],
  [S => S.owned[4] > 0, "Another star wakes. You are not alone any more."],
  [S => S.owned[5] > 0, "Clouds of gas glow like breath on glass."],
  [S => S.owned[6] > 0, "A spiral of a hundred billion lights, all from one spark."],
  [S => S.owned[7] > 0, "A quasar: the brightest thing there is. Still not bright enough."],
  [S => S.total >= NOVA_AT || S.runs > 0, "You are too full of light. You want to burst."],
  [S => S.runs > 0, "You burst, and fall back to a spark. But the sky remembers."],
  [S => S.tree.length >= 3, "Lines form between the stars: constellations of what you've learned."],
  [S => S.owned[8] > 0, "A pulsar ticks like a clock. Time has started counting."],
  [S => S.tree.includes("trials"), "The sky offers trials. Harder universes, deeper lessons."],
  [S => S.owned[9] > 0, "A black hole. Even light falls into it. You are not afraid."],
  [S => S.owned[10] > 0, "Threads of galaxies cross the dark. The universe has a shape now."],
  [S => S.owned[11] > 0, "Other universes, faint, just behind this one."],
  [S => S.total >= END / 1e4, "Almost enough light to begin everything again."],
  [S => S.ended, "Enough. You let it all go at once. A new universe begins, and it remembers you."],
];
const newStory = S => STORY.map(([f, line], i) => [f, line, i]).filter(([f, , i]) => !S.story.includes(i) && f(S)).map(([, line, i]) => (S.story.push(i), line));
const ACH = [
  ["First spark", S => S.clicks >= 1], ["Hundred taps", S => S.clicks >= 100], ["Thousand taps", S => S.clicks >= 1000], ["Ten thousand taps", S => S.clicks >= 1e4],
  ["Your first comet", S => S.owned[1] >= 1], ["Moonrise", S => S.owned[2] >= 1], ["World builder", S => S.owned[3] >= 1], ["Starmaker", S => S.owned[4] >= 1],
  ["Nebulous", S => S.owned[5] >= 1], ["Galactic", S => S.owned[6] >= 1], ["Quasar", S => S.owned[7] >= 1], ["Tick tock", S => S.owned[8] >= 1],
  ["Event horizon", S => S.owned[9] >= 1], ["Woven", S => S.owned[10] >= 1], ["Many worlds", S => S.owned[11] >= 1], ["Hundred motes", S => S.owned[0] >= 100],
  ["Make a wish", S => S.caught >= 1], ["Star catcher", S => S.caught >= 25], ["Star hoarder", S => S.caught >= 150], ["Combo ×3", S => S.combo >= 60],
  ["Million", S => S.total >= 1e6], ["Billion", S => S.total >= 1e9], ["Trillion", S => S.total >= 1e12], ["Quintillion", S => S.total >= 1e18],
  ["Supernova", S => S.runs >= 1], ["Ten novas", S => S.runs >= 10], ["First constellation", S => S.tree.length >= 1], ["Whole sky", S => S.tree.length >= TREE.length],
  ...TRIALS.map(t => [`Trial: ${t.name}`, S => S.done.includes(t.id)]), ["New universe", S => S.ended],
];
const newAch = S => ACH.filter(([n, f]) => !S.ach.includes(n) && f(S)).map(([n]) => (S.ach.push(n), n));
const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
function fmt(n) { if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString(); const e = Math.floor(Math.log10(n) / 3); if (e >= SUF.length) return n.toExponential(2); const v = n / 1000 ** e; return (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)) + SUF[e]; }
if (typeof module !== "undefined") module.exports = {novaMul, set: (a, b) => { NOVA_POW = a; NOVA_EXP = b; }, ACH, GENS, UPGRADES, TREE, TRIALS, STORY, MILESTONES, END, NOVA_AT, newState, effects, unlocked, rate, clickValue, cost, maxAfford, buy, upCost, available, buyUp, autobuy, click, tick, catchStar, novasFor, totalFor, supernova, buyNode, startTrial, trialCheck, newStory, newAch, fmt, gain, growth};
