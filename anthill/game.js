// Anthill economy. Pure functions so it can be tested in Node.
const UNITS = {
  worker: {base: 10, grow: 1.15, unlock: 0},
  nurse: {base: 150, grow: 1.2, unlock: 100},
  queen: {base: 4000, grow: 1.3, unlock: 2500},
};
const UPGRADES = [
  {id: "trails", name: "Scent trails", text: "Workers gather twice as fast.", cost: 400, unlock: 250},
  {id: "nursery", name: "Warm nursery", text: "Nurses raise twice as many workers.", cost: 6000, unlock: 3000},
  {id: "fungus", name: "Fungus gardens", text: "Workers gather 3× as fast.", cost: 60000, unlock: 30000},
  {id: "royal", name: "Royal jelly", text: "Queens lay twice as many nurses.", cost: 400000, unlock: 200000},
  {id: "leafcut", name: "Leafcutter caste", text: "Workers gather 5× as fast.", cost: 8e6, unlock: 4e6},
  {id: "super", name: "Supercolony scent", text: "Nurses and queens work twice as fast.", cost: 1.5e8, unlock: 7e7},
];
const SWARM_AT = 2e10;
function fresh(colonies = 0) { return {food: 0, total: 0, worker: 0, nurse: 0, queen: 0, ups: [], colonies, seen: []}; }
function cost(s, u) { return Math.ceil(UNITS[u].base * UNITS[u].grow ** Math.floor(s[u])); }
function mult(s) { return 1 + 0.5 * s.colonies; }
function rates(s) {
  const has = id => s.ups.includes(id);
  return {
    food: s.worker * (has("trails") ? 2 : 1) * (has("fungus") ? 3 : 1) * (has("leafcut") ? 5 : 1) * mult(s),
    worker: s.nurse * 0.05 * (has("nursery") ? 2 : 1) * (has("super") ? 2 : 1),
    nurse: s.queen * 0.02 * (has("royal") ? 2 : 1) * (has("super") ? 2 : 1),
  };
}
function step(s, dt) {
  const r = rates(s);
  s.nurse += r.nurse * dt; s.worker += r.worker * dt;
  const f = rates(s).food * dt; s.food += f; s.total += f;
}
function buy(s, u) { const c = cost(s, u); if (s.food < c) return false; s.food -= c; s[u] = Math.floor(s[u]) + 1; return true; }
function buyUp(s, id) { const u = UPGRADES.find(x => x.id === id); if (s.ups.includes(id) || s.food < u.cost) return false; s.food -= u.cost; s.ups.push(id); return true; }
function swarm(s) { return s.total >= SWARM_AT ? fresh(s.colonies + 1) : null; }
if (typeof module !== "undefined") module.exports = {UNITS, UPGRADES, SWARM_AT, fresh, cost, rates, step, buy, buyUp, swarm};
