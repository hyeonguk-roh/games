// Shadow: guess a word from its outline. Letters are tall (b d f h k l t), deep (g j p q y) or short (the rest).
// Every guess must be a real word with the same outline. Only letters in the right place are revealed.
const shapeOf = w => [...w].map(c => "bdfhklt".includes(c) ? "t" : "gjpqy".includes(c) ? "d" : "s").join("");
const fits = (g, answer) => shapeOf(g) === shapeOf(answer);
const marks = (g, answer) => [...g].map((c, i) => c === answer[i]);
// Day 1 = 2026-12-05 (kit's day). Answers are shuffled with a fixed seed so the order isn't alphabetical.
function daily(day, A, rng) { const order = K.shuffle(A.slice(), rng(424242)); return order[(day - 1) % order.length]; }
const GUESSES = 5;
// Streak to show on a given day: it ends if yesterday's daily was missed (stats.last is the last day a daily was finished).
const liveStreak = (st, day) => st && st.last && st.last >= day - 1 ? st.streak || 0 : 0;
if (typeof module !== "undefined") module.exports = {shapeOf, fits, marks, daily, GUESSES, liveStreak};
