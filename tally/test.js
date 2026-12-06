const {dailyPuzzles, apply, updateStreak} = require("./puzzle.js"), assert = require("assert");
// Brute-force: every generated target must be reachable.
function solvable(nums, t) {
  if (nums.includes(t)) return true;
  for (let i = 0; i < nums.length; i++) for (let j = 0; j < nums.length; j++) if (i !== j)
    for (const op of ["+", "−", "×", "÷"]) { const v = apply(nums[i], op, nums[j]); if (v && solvable([v, ...nums.filter((_, k) => k !== i && k !== j)], t)) return true; }
  return false;
}
for (let d = 1; d <= 40; d++) for (const p of dailyPuzzles(d)) assert(solvable(p.nums, p.target), JSON.stringify(p));
assert.deepEqual(dailyPuzzles(3), dailyPuzzles(3));
let s = updateStreak(null, 5); assert.equal(s.streak, 1);
s = updateStreak(s, 5); assert.equal(s.played, 1);
s = updateStreak(s, 6); s = updateStreak(s, 7); assert.equal(s.streak, 3);
s = updateStreak(s, 9); assert.equal(s.streak, 1); assert.equal(s.best, 3);
assert.equal(updateStreak({last: 1, streak: "x"}, 2).streak, 1);
console.log("ok", JSON.stringify(dailyPuzzles(1)));
