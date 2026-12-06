// Horde: numbers that shape a run. Pure so they can be tested.
const UPGRADES = [
  {id: "dmg", name: "Sharper shots", text: "+30% damage", apply: p => p.dmg *= 1.3},
  {id: "rate", name: "Quick trigger", text: "Shoot 20% faster", apply: p => p.cooldown *= 0.8},
  {id: "multi", name: "Split shot", text: "+1 bullet per shot", apply: p => p.shots++, max: 5},
  {id: "pierce", name: "Piercing", text: "Bullets pass through +1 enemy", apply: p => p.pierce++, max: 4},
  {id: "speed", name: "Light feet", text: "+12% move speed", apply: p => p.speed *= 1.12, max: 5},
  {id: "magnet", name: "Magnet", text: "Pick up gems from further away", apply: p => p.magnet *= 1.4, max: 4},
  {id: "orbit", name: "Orbiting blade", text: "+1 blade circling you", apply: p => p.blades++, max: 6},
  {id: "heart", name: "Big heart", text: "+20 max health and heal fully", apply: p => { p.maxHp += 20; p.hp = p.maxHp; }},
];
function player() { return {x: 0, y: 0, hp: 100, maxHp: 100, speed: 220, dmg: 10, cooldown: 0.6, shots: 1, pierce: 0, magnet: 70, blades: 0, level: 1, xp: 0, taken: {}}; }
const xpNeed = level => Math.round(5 + level * 4 + level * level * 0.6);
// Enemies per second, and how tough they get, by minutes survived.
const spawnRate = t => 0.8 + t / 60 * 1.6 + (t / 60) ** 2 * 0.25;
const enemyHp = t => 12 * (1 + t / 60 * 0.6);
// Three different upgrades the player hasn't maxed out.
function choices(p, r = Math.random) {
  const ok = UPGRADES.filter(u => !u.max || (p.taken[u.id] || 0) < u.max);
  return K.shuffle(ok.slice(), r).slice(0, 3);
}
function take(p, u) { u.apply(p); p.taken[u.id] = (p.taken[u.id] || 0) + 1; }
if (typeof module !== "undefined") { global.K = require("../kit/kit.js"); module.exports = {UPGRADES, player, xpNeed, spawnRate, enemyHp, choices, take}; }
