const {dailyPuzzles, apply} = require("./puzzle.js"), assert = require("assert");
// Brute-force: every generated target must be reachable.
function solvable(nums, t) {
  if (nums.includes(t)) return true;
  for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) if (i !== j)
    for (const op of ["+", "−", "×", "÷"]) { const v = apply(nums[i], op, nums[j]); if (v && solvable([v, ...nums.filter((_, k) => k !== i && k !== j)], t)) return true; }
  return false;
}
for (let d = 1; d <= 40; d++) for (const p of dailyPuzzles(d)) assert(solvable(p.nums, p.target), JSON.stringify(p));
assert.deepEqual(dailyPuzzles(3), dailyPuzzles(3));
console.log("ok", JSON.stringify(dailyPuzzles(1)));
