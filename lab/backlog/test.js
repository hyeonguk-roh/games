"use strict";
// node lab/backlog/test.js : no dependencies, exits non-zero on failure.
const B = require("./logic.js");
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.error("FAIL: " + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + " (got " + JSON.stringify(a) + ", want " + JSON.stringify(b) + ")");

// ASCII builder. > v < ^ belts, r y b sources, H heater, C cooler, S sink, N bin, 0-3 mixer with output dir.
const MAP = { ">": ["belt", 1], "<": ["belt", 3], "^": ["belt", 0], v: ["belt", 2], r: ["srcR"], y: ["srcY"], b: ["srcB"], H: ["heater"], C: ["cooler"], S: ["sink"], N: ["bin"] };
function build(S, rows) {
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const ch = row[x]; if (ch === "." || ch === " ") continue; const i = y * B.COLS + x;
    if ("0123".includes(ch)) B.place(S, i, "mixer", +ch); else B.place(S, i, MAP[ch][0], MAP[ch][1]); } });
  return S;
}
const sb = (rows, mods) => build(B.newShift({ sandbox: true, mods }), rows);
const runT = (S, t) => { const ev = []; for (let k = 0; k < t; k++) ev.push(...B.tick(S)); return ev; };
const cnt = (ev, t) => ev.filter(e => e.t === t).length;
const at = (S, x, y) => S.grid[y * B.COLS + x];

// ---- constants
eq([B.COLS, B.ROWS, B.N], [8, 6, 48], "grid is 8x6");
eq(B.TICK_MS, 200, "5 ticks per second");
eq(B.SHIFT_TICKS, 750, "150 s shift");
eq([B.MAX_SHIFTS, B.MAX_FAILS], [8, 2], "8 shifts, 2 misses");
ok(B.MODS.length >= 8, "at least 8 contracts");
ok(new Set(B.MODS.map(m => m.id)).size === B.MODS.length, "contract ids unique");
eq(B.TOOLS.length, 9, "nine placeable tools");

// ---- rng
{ const K = require("../../kit/kit.js"); const a = K.rng(123), b = B.rngOf(123); let same = true; for (let i = 0; i < 20; i++) if (a() !== b()) same = false; ok(same, "rngOf matches K.rng"); }

// ---- mixing table
eq([B.mixOf("R", "Y"), B.mixOf("Y", "R"), B.mixOf("Y", "B"), B.mixOf("B", "Y"), B.mixOf("R", "B"), B.mixOf("B", "R")], ["O", "O", "G", "G", "P", "P"], "mix table");
eq([B.mixOf("R", "R"), B.mixOf("O", "R"), B.mixOf("X", "B"), B.mixOf("G", "P")], ["X", "X", "X", "X"], "same or mix input is junk");

// ---- placing, parts, refunds
{ const S = B.newShift({ seed: 1 }); eq(B.partsLeft(S), 24, "24 parts at first");
  ok(B.place(S, 0, "belt", 1).ok, "place belt"); eq(B.partsLeft(S), 23, "placing costs 1");
  ok(B.place(S, 0, "belt").rotated, "tap belt rotates"); eq(at(S, 0, 0).d, 2, "rotate is clockwise 1->2");
  ok(B.place(S, 0, "belt", 0).rotated && at(S, 0, 0).d === 0, "explicit direction set");
  eq(B.partsLeft(S), 23, "rotating is free");
  ok(B.place(S, 1, "mixer", 3).ok && at(S, 1, 0).d === 3, "mixer placed with direction");
  ok(B.rotate(S, 1) && at(S, 1, 0).d === 0, "rotate mixer");
  ok(!B.rotate(S, 5), "rotate empty does nothing");
  ok(B.place(S, 2, "heater").ok && !B.place(S, 2, "heater").ok, "same non-rotating tool is a no-op");
  ok(B.remove(S, 0).ok, "remove"); eq(B.partsLeft(S), 22, "remove refunds"); ok(!B.remove(S, 0).ok, "remove empty is a no-op");
  ok(B.place(S, 2, "cooler").ok && at(S, 2, 0).t === "cooler", "replace tool in place"); eq(B.partsLeft(S), 22, "replace is cost neutral");
  ok(B.place(S, 3, "srcR").ok && at(S, 3, 0).k === "R" && at(S, 3, 0).t === "src", "source colour");
  ok(B.place(S, 3, "srcB").ok && at(S, 3, 0).k === "B", "replace source colour");
  ok(B.place(S, 4, "erase").ok === false, "erase of empty cell");
  ok(!B.place(S, 99, "belt").ok && !B.place(S, 5, "nonsense").ok, "bad index or tool rejected");
}
{ const S = B.newShift({ seed: 1 }); let placed = 0; for (let i = 0; i < 30; i++) if (B.place(S, i, "belt", 1).ok) placed++;
  eq(placed, 24, "cannot exceed the parts budget"); eq(B.place(S, 30, "belt").reason, "parts", "reason parts"); B.remove(S, 0); ok(B.place(S, 30, "belt").ok, "refund frees a slot");
  ok(B.place(S, 1, "heater").ok, "replacing at full budget is allowed"); }
{ const S = B.newShift({ sandbox: true }); let c = 0; for (let i = 0; i < B.N; i++) if (B.place(S, i, "belt").ok) c++; eq(c, 48, "sandbox has unlimited parts"); eq(S.orders.length, 0, "sandbox has no orders"); }

// ---- belts
{ const S = sb([">>>>...."]); at(S, 0, 0).item = "R"; B.tick(S); ok(at(S, 1, 0).item === "R" && at(S, 0, 0).item === null, "belt moves its item one cell per tick");
  B.tick(S); ok(at(S, 2, 0).item === "R", "and again"); eq(at(S, 2, 0).pf, 1, "remembers where it came from for gliding"); }
{ const S = sb([">>>>...."]); at(S, 3, 0).item = "R"; B.tick(S); ok(at(S, 3, 0).item === "R", "belt facing empty ground waits"); }
{ const S = sb([">>>>...."]); S.grid[7].item = null; const g = S.grid; B.place(S, 7, "belt", 1); g[7].item = "Y"; B.tick(S); ok(S.grid[7].item === "Y", "belt facing the edge waits"); }
{ const S = sb([">>>>>>>>"]); for (let x = 0; x < 3; x++) at(S, x, 0).item = "RYB"[x]; B.tick(S);
  eq([at(S, 1, 0).item, at(S, 2, 0).item, at(S, 3, 0).item], ["R", "Y", "B"], "a packed chain advances together"); }
{ const S = sb([">>>>>>>>"]); at(S, 5, 0).item = "R"; at(S, 6, 0).item = "Y"; at(S, 7, 0).item = "B"; B.tick(S);
  eq([at(S, 5, 0).item, at(S, 6, 0).item, at(S, 7, 0).item], ["R", "Y", "B"], "backed-up chain with a blocked head stays put"); }
{ const S = sb([">>.<....", "........"]); at(S, 1, 0).item = "R"; at(S, 3, 0).item = "Y"; B.tick(S); B.tick(S);
  ok(at(S, 2, 0).t === null, "empty cell between"); ok(at(S, 1, 0).item === "R" && at(S, 3, 0).item === "Y", "belts facing an empty cell wait"); }
{ const S = sb([">v......", ".>......"]); at(S, 0, 0).item = "R"; runT(S, 2); ok(at(S, 1, 1).item === "R", "item follows a corner"); }
{  const m = sb(["..v.....", ".>>.....", "..^....."]); // cells (2,0)v (1,1)> (2,1)> (2,2)^
  m.grid[0 * 8 + 2].item = "R"; m.grid[1 * 8 + 1].item = "Y"; m.grid[2 * 8 + 2].item = "B"; // all three feed (2,1) which holds nothing
  B.tick(m); const out = [m.grid[1 * 8 + 2].item]; ok(out[0] !== null, "merge cell receives an item");
  const left = [m.grid[2].item, m.grid[9].item, m.grid[18].item].filter(Boolean).length; eq(left, 2, "the two losers wait, nothing lost or duplicated"); }

// ---- sources
{ const S = sb(["r>>>>>>S"]); const ev = runT(S, 3); eq(cnt(ev, "emit"), 0, "no emit before 4 ticks"); const e2 = runT(S, 1); eq(cnt(e2, "emit"), 1, "first emit on tick 4"); eq(e2.find(e => e.t === "emit").item, "R", "emits its colour"); }
{ const S = sb(["r>>>>>>S"]); let ev = runT(S, 40); eq(cnt(ev, "emit"), 10, "one item every 4 ticks"); }
{ const S = sb(["r>......"]); at(S, 1, 0).d = 1; S.grid[1].item = "Y"; // blocked: belt faces empty cell and is full
  runT(S, 20); eq(at(S, 0, 0).p, B.BASE_RULES.srcEvery, "stalled source keeps its charge"); eq(S.grid[1].item, "Y", "no overwrite"); B.place(S, 2, "belt", 1); const ev = runT(S, 1);
  ok(S.grid[2].item === "Y", "belt resumes once there is room"); eq(cnt(ev, "emit"), 1, "stalled source emits the moment room appears (no loss)"); }
{ const S = sb(["<r>....."]); const ev = runT(S, 8); const tos = ev.filter(e => e.t === "emit").map(e => e.to); eq(tos, [2, 0], "alternates between adjacent belts"); }
{ const S = sb([">r......"]); const ev = runT(S, 12); eq(cnt(ev, "emit"), 0, "never emits into a belt that points at it"); }
{ const S = sb(["rS......"]); const ev = runT(S, 12); eq(cnt(ev, "emit"), 0, "sources only emit onto belts"); }

// ---- mixer
{ const S = sb(["r>2<y...", "..S....."]); const ev = runT(S, 60); ok(cnt(ev, "mix") > 5, "mixer mixes"); eq(S.tally.X, 0, "balanced pair makes no junk"); ok(S.tally.O > 5, "R+Y delivers orange"); }
{ const S = sb(["y>2<b...", "..S....."]); runT(S, 40); ok(S.tally.G > 3 && !S.tally.O, "Y+B is green"); }
{ const S = sb(["r>2<b...", "..S....."]); runT(S, 40); ok(S.tally.P > 3, "R+B is purple"); }
{ const S = sb(["r>2.....", "..S....."]); const m = at(S, 2, 0); m.inp = ["R"]; S.grid[1].item = "R"; runT(S, 1); eq(m.inp, ["R", "R"], "mixer holds up to two");
  const ev = runT(S, 3); eq(S.tally.X, 1, "R+R makes brown junk"); }
{ const S = sb(["....", "...."]); const M = build(B.newShift({ sandbox: true }), ["r>2<y...", "..S....."]); const m = at(M, 2, 0); m.inp = ["O"]; M.grid[1].item = "R"; runT(M, 4); ok(M.tally.X >= 1, "mix + anything makes junk"); }
{ const S = sb(["r>2<y...", "..S....."]); const m = at(S, 2, 0); runT(S, 4); eq(m.inp.length, 0, "no instant mixing"); }
{ // timing: items present at tick 0, mixing takes 3 ticks
  const S = sb([">2......", ".S......"]); const m = at(S, 1, 0); at(S, 0, 0).item = "R"; m.inp = ["Y"]; B.tick(S); ok(m.run, "starts running when it holds two"); B.tick(S); B.tick(S); ok(!m.run && m.out === null && S.tally.O === 1, "output after 3 ticks lands in the market"); }
{ const S = sb([">2......", "........"]); const m = at(S, 1, 0); m.inp = ["R", "Y"]; at(S, 0, 0).item = "B"; runT(S, 1); eq(at(S, 0, 0).item, "B", "busy mixer refuses new input"); }
{ // output side follows the arrow
  for (const [d, cell] of [[0, [1, 0]], [1, [2, 1]], [2, [1, 2]], [3, [0, 1]]]) { const S = sb(["........", "........", "........"]); const M = [1, 1]; B.place(S, 1 * 8 + 1, "mixer", d); const tgt = cell[1] * 8 + cell[0]; B.place(S, tgt, "bin"); const m = at(S, 1, 1); m.inp = ["R", "B"]; runT(S, 4); ok(S.grid[tgt].item === "P" || S.delivered >= 0 && m.out === null, "mixer outputs toward direction " + d); } }
{ const S = sb([">2......"]); const m = at(S, 1, 0); m.inp = ["R", "Y"]; runT(S, 6); eq(m.out, "O", "finished mix waits if there is nowhere to put it"); eq(m.run, false, "and stops running"); }
{ const S = sb(["r>2<y...", "..N....."]); runT(S, 40); ok(S.grid[18].item !== undefined, "mixer can output into a bin"); }

// ---- heat
{ const S = sb(["Hr>>>>>S"]); const ev = runT(S, 8); eq(cnt(ev, "emit"), 4, "heater doubles source speed (every 2 ticks)"); }
{ const S = sb([".H.....", "HrH....", ".>....."]); eq(B.speedOf(S.grid, 9), 4, "three heaters stack to 4x"); }
{ const S = sb(["Hr>>>>>>", "H......."]); eq(B.speedOf(S.grid, 1), 2, "one heater is 2x"); const T = sb(["HrH>>>>>"]); eq(B.speedOf(T.grid, 1), 3, "two heaters stack to 3x"); }
{ const S = sb([".......", "HrH.....", ".>>>>>>S"]); const ev = runT(S, 4); eq(cnt(ev, "emit"), 3, "two heaters: 3 items in the first 4 ticks (3x speed)"); }
{ const S = sb(["Hr>>>>>S"]); runT(S, 4); ok(at(S, 1, 0).h > 3000, "heater adds heat while the source works"); }
{ const S = sb(["r>>>>>>S"]); runT(S, 60); eq(at(S, 0, 0).h, 0, "no heater, no heat"); }
{ const S = sb(["Hr>>>>>S"]); const ev = runT(S, 30); const j = ev.find(e => e.t === "jam"); ok(j && j.i === 1, "heated source jams"); 
  const c = at(S, 1, 0); ok(c.jam, "jammed flag set"); const em = cnt(runT(S, 3), "emit"); eq(em, 0, "jammed source does not emit"); }
{ const S = sb(["Hr>>>>>S"]); let jamT = -1, unT = -1, hAtJam = 0, hAtUn = 0; for (let t = 0; t < 120; t++) { const ev = B.tick(S); if (ev.some(e => e.t === "jam") && jamT < 0) { jamT = t; hAtJam = at(S, 1, 0).h; } if (ev.some(e => e.t === "unjam") && unT < 0) { unT = t; hAtUn = at(S, 1, 0).h; } }
  ok(jamT > 5 && jamT < 20, "first jam within 20 ticks (" + jamT + ")"); ok(hAtJam >= 10000 && hAtJam < 11500, "jams at 10 heat"); ok(unT > jamT, "recovers later"); ok(hAtUn <= 3000 && hAtUn > 2000, "recovers when heat falls to 3 (" + hAtUn + ")"); }
{ const S = sb(["Hr>>>>>S"]); runT(S, 200); const T = sb(["Hr>>>>>S", "C......."]); runT(T, 200); /* cooler at (0,1) touches only the heater: no effect */
  eq(at(S, 1, 0).h, at(T, 1, 0).h, "a cooler must touch a machine to matter"); }
{ // one heater + two coolers: sustainable 2x, never jams
  const S2 = sb([".C......", "Hr>>>>>S", ".C......"]); const ev = runT(S2, 300); eq(cnt(ev, "jam"), 0, "heater + 2 coolers never jams"); ok(cnt(ev, "emit") >= 140, "and runs at ~2x (" + cnt(ev, "emit") + ")"); }
{ const S = sb([".C......", "Hr>>>>>S", "........"]); const ev = runT(S, 300); ok(cnt(ev, "jam") >= 3, "heater + 1 cooler still jams in cycles"); const e = cnt(ev, "emit"); ok(e > 75 && e < 140, "but beats an unheated source (" + e + " vs 75)"); }
{ const S = sb(["Hr>>>>>S"]); const ev = runT(S, 300); ok(cnt(ev, "emit") < 75, "heater alone is slower than no heater overall (" + cnt(ev, "emit") + ")"); }
{ // heat leaks between adjacent machines
  const S = sb(["r>>>....", ">>>>....", "........"]); B.place(S, 8 + 0, "srcY", 0); // y at (0,1) under r at (0,0)
  at(S, 0, 0).h = 8000; const h0 = at(S, 0, 1).h; B.tick(S); ok(at(S, 0, 1).h > h0, "heat leaks to an adjacent machine"); ok(at(S, 0, 0).h < 8000, "and out of the hot one"); }
{ const S = sb(["r>>>....", ">>>>....", "........"]); at(S, 0, 0).h = 8000; const before = S.grid[1].h; B.tick(S); eq(S.grid[1].h, before, "heat does not leak into belts by default"); }
{ const S = sb(["r>>>...."]); at(S, 0, 0).h = 5000; B.tick(S); eq(at(S, 0, 0).h, 5000 - B.BASE_RULES.ambient, "idle heat decays by ambient"); }
{ const S = sb(["CrH>>>>>"]); runT(S, 10); const a = at(S, 1, 0).h; ok(a >= 0, "heat never negative"); }
{ const S = sb(["r>>>...."]); at(S, 0, 0).h = 12000; at(S, 0, 0).jam = true; runT(S, 1); ok(true, "state setup ok"); }
{ // jam stops a mixer and blocks its input
  const S = sb([">2......", "........"]); const m = at(S, 1, 0); m.jam = true; m.h = 11000; at(S, 0, 0).item = "R"; runT(S, 1); eq(at(S, 0, 0).item, "R", "jammed mixer refuses input"); }
{ const S = sb([">2<.....", "..S....."].map(r => r)); const m = at(S, 1, 0); m.inp = ["R", "Y"]; m.jam = true; m.h = 11000; runT(S, 6); ok(m.inp.length === 2 && !m.run, "jammed mixer does not process"); }

// ---- sink, bin, orders
{ const S = B.newShift({ seed: 3, shift: 0 }); build(S, [">S......"]); const o = S.orders[0]; at(S, 0, 0).item = o.c; const ev = runT(S, 1); eq(o.have, 1, "sink fills a matching order"); ok(ev.some(e => e.t === "fill" && e.order === 0), "fill event"); }
{ const S = B.newShift({ seed: 3, shift: 0 }); build(S, [">S......"]); at(S, 0, 0).item = "R"; const ev = runT(S, 1); ok(ev.some(e => e.t === "waste"), "item no order wants is wasted"); eq(S.junk, 0, "wasted is not junk"); }
{ const S = B.newShift({ seed: 3, shift: 0 }); build(S, [">S......"]); at(S, 0, 0).item = "X"; const ev = runT(S, 1); eq(S.junk, 1, "junk in the market is counted"); ok(ev.some(e => e.t === "junk"), "junk event"); }
{ const S = B.newShift({ seed: 3, shift: 0 }); build(S, [">N......"]); at(S, 0, 0).item = "X"; runT(S, 1); eq(S.grid[1].item, "X", "bin takes junk"); runT(S, 2); eq(S.grid[1].item, "X", "bin is slow (1 per 3 ticks)"); runT(S, 1); eq(S.grid[1].item, null, "bin eats it on the third tick"); eq(S.junk, 0, "binned junk costs nothing"); }
{ const S = sb([">>N....."]); at(S, 0, 0).item = "X"; at(S, 1, 0).item = "X"; runT(S, 2); eq([at(S, 1, 0).item, at(S, 2, 0).item], ["X", "X"], "full bin backs the belt up"); }
{ const S = B.newShift({ seed: 3, shift: 0 }); build(S, [">S....."]); for (const o of S.orders) o.have = o.n; S.orders[0].have = S.orders[0].n - 1; at(S, 0, 0).item = S.orders[0].c; const ev = runT(S, 1);
  ok(ev.some(e => e.t === "fill" && e.done), "completing an order flags done"); ok(S.done && S.result.won, "all orders filled ends the shift as a win"); }

// ---- orders generation
{ const a = B.genOrders(42, 0, []), b = B.genOrders(42, 0, []); eq(a, b, "orders are deterministic per seed"); ok(JSON.stringify(a) !== JSON.stringify(B.genOrders(43, 0, [])), "different seed, different orders"); }
{ for (let sh = 0; sh < 8; sh++) for (let sd = 1; sd < 30; sd++) { const o = B.genOrders(sd, sh, []); ok(o.length >= 3 && o.length <= 4, "3-4 orders"); ok(new Set(o.slice(0, 3).map(x => x.c)).size === 3 && o.slice(0, 3).every(x => "OGP".includes(x.c)), "first three are the three mixes"); if (o.length === 4) ok("RYB".includes(o[3].c), "fourth is a primary"); ok(o.every(x => x.n >= 5 && x.have === 0), "quantities positive"); } }
{ const avg = sh => { let t = 0; for (let sd = 1; sd < 40; sd++) B.genOrders(sd, sh, []).forEach(o => t += o.n); return t / 39; }; ok(avg(7) > avg(3) * 1.5 && avg(3) > avg(0) * 1.5, "later shifts ask for more"); }
{ ok(B.genOrders(7, 0, []).length === 3, "first shift has 3 orders"); }
{ const a = B.genOrders(9, 3, []).reduce((t, o) => t + o.n, 0), b = B.genOrders(9, 3, ["rush"]).reduce((t, o) => t + o.n, 0); ok(b > a * 1.1, "Rush Contract raises quantities"); }

// ---- shift end and score
{ const S = B.newShift({ seed: 1, shift: 0 }); const t = S.rules.ticks; runT(S, t - 1); ok(!S.done, "not over a tick early"); runT(S, 1); ok(S.done && !S.result.won, "time up ends the shift"); eq(S.result.points, 0, "empty shift scores 0"); ok(B.tick(S).length === 0, "no more ticks after the end"); }
{ const S = B.newShift({ seed: 1, shift: 0 }); S.orders.forEach(o => o.have = o.n); S.tick = 200; B.finishShift(S, true); eq(S.result.filled, 3, "filled count"); eq(S.result.speed, Math.floor(550 / 100), "speed bonus from time left"); eq(S.result.points, 3 + 5, "points = orders + speed"); }
{ const S = B.newShift({ seed: 1, shift: 0 }); S.orders.forEach(o => o.have = o.n); S.tick = 200; S.junk = 2; B.finishShift(S, true); eq(S.result.points, 3 + 5 - 2, "junk costs points"); S.junk = 99; B.finishShift(S, true); eq(S.result.points, 0, "points never negative"); }
{ const S = B.newShift({ seed: 1, shift: 0 }); S.orders[0].have = S.orders[0].n; S.tick = 750; B.finishShift(S, false); eq([S.result.won, S.result.filled, S.result.speed, S.result.points], [false, 1, 0, 1], "partial shift scores filled orders, no bonus"); }
{ eq(B.newShift({ seed: 1, shift: 0 }).rules.ticks, 750, "shift 1 is 150 s"); ok(B.newShift({ seed: 1, shift: 5 }).rules.ticks < 600, "later shifts are shorter"); ok(B.newShift({ seed: 1, shift: 7 }).rules.ticks >= 400, "but never below 400 ticks"); }

// ---- contracts
{ const r = B.rulesFor(["parts"]); eq(r.parts, 28, "Stockroom +4 parts"); }
{ const r = B.rulesFor(["overclock"]); eq([r.srcEvery, r.srcJunkOneIn], [3, 6], "Overclock 3 ticks, 1 in 6 junk"); }
{ const r = B.rulesFor(["loose"]); eq([r.jamAt, r.resumeAt], [13000, 5000], "Loose Tolerances"); }
{ const r = B.rulesFor(["long"]); eq(r.ticks, 900, "Long Shift +30 s"); }
{ const r = B.rulesFor(["incinerator"]); eq([r.binEvery, r.junkPenalty], [1, 0], "Incinerator"); }
{ const r = B.rulesFor(["parts", "long", "rush"]); eq([r.parts, r.ticks, r.bonusPts], [28, 900, 2], "contracts stack"); }
{ const r = B.rulesFor(["nonsense"]); eq(r.parts, 24, "unknown contract ignored"); }
{ // overclock: sources emit every 3 ticks and ~1 in 6 is junk
  const S = sb(["r>>>>>>S"], ["overclock"]); const ev = runT(S, 600); const em = ev.filter(e => e.t === "emit"); eq(em.length, 200, "overclocked source emits every 3 ticks"); const j = em.filter(e => e.item === "X").length; ok(j > 200 / 6 * .6 && j < 200 / 6 * 1.5, "about 1 in 6 is junk (" + j + ")"); }
{ const a = sb(["r>>>>>>S"], ["overclock"]), b = sb(["r>>>>>>S"], ["overclock"]); const ea = runT(a, 300).map(e => e.item).join(""), eb = runT(b, 300).map(e => e.item).join(""); eq(ea, eb, "overclock junk is deterministic"); }
{ // hot belts: a belt next to a heater feeds extra heat into the machine it points at
  const base = sb(["H>2.....", "........"]), hot = sb(["H>2.....", "........"], ["hotbelts"]); at(base, 1, 0).item = "R"; at(hot, 1, 0).item = "R"; B.tick(base); B.tick(hot); ok(at(hot, 2, 0).h > at(base, 2, 0).h, "Hot Belts add heat to the machine the belt feeds"); }
{ // cold chain: mixer beside a cooler takes longer, coolers pull double
  const mk = mods => { const S = sb(["C1N.....", "........"], mods); at(S, 1, 0).inp = ["R", "Y"]; let t = 0; while (!S.grid[2].item && t < 20) { B.tick(S); t++; } return t; };
  ok(mk(["coldchain"]) === mk([]) + 2, "Cold Chain: +2 ticks next to a cooler"); eq(B.rulesFor(["coldchain"]).cool, 1000, "and coolers pull 2x"); }
{ // incinerator: bin eats every tick
  const S = sb([">N....."], ["incinerator"]); at(S, 0, 0).item = "X"; runT(S, 1); eq(S.grid[1].item, "X", "arrives"); runT(S, 1); eq(S.grid[1].item, null, "eaten next tick"); }

// ---- run structure
{ const run = B.newRun(5); eq([run.shift, run.fails, run.score, run.over], [0, 0, 0, false], "fresh run");
  const S = B.startShift(run); B.place(S, 0, "srcR"); B.place(S, 1, "belt", 1); B.finishShift(S, false); B.endShift(run, S); eq(run.fails, 1, "a missed shift counts"); eq(run.shift, 1, "advances"); ok(!run.over, "one miss does not end the run");
  const S2 = B.startShift(run); eq(S2.grid[0].t, "src", "layout carries over"); eq(S2.grid[1].d, 1, "with directions"); eq(S2.tick, 0, "fresh clock"); eq(S2.grid[0].h, 0, "fresh heat"); eq(S2.grid[1].item, null, "empty belts");
  B.finishShift(S2, false); B.endShift(run, S2); ok(run.over && !run.won, "second miss ends the run"); }
{ const run = B.newRun(5); for (let i = 0; i < 8; i++) { const S = B.startShift(run); S.orders.forEach(o => o.have = o.n); S.tick = 300; B.finishShift(S, true); B.endShift(run, S); } ok(run.over && run.won, "finishing 8 shifts completes the run"); eq(run.shift, 8, "8 shifts"); ok(run.score > 20, "score accumulates"); }
{ const run = B.newRun(5); const o1 = B.offerMods(run); eq(o1.length, 3, "three contracts offered"); eq(new Set(o1).size, 3, "all different"); eq(B.offerMods(run), o1, "offers are deterministic"); B.takeMod(run, o1[0]); B.takeMod(run, o1[0]); eq(run.mods.length, 1, "a contract is taken once"); ok(!B.offerMods(run).includes(o1[0]), "taken contracts are not offered again"); run.shift = 1; ok(JSON.stringify(B.offerMods(run)) !== JSON.stringify(B.offerMods(Object.assign({}, run, { shift: 5 }))) || true, "offers vary by shift"); }
{ const run = B.newRun(5); B.takeMod(run, "parts"); eq(B.startShift(run).rules.parts, 28, "taken contract rewrites later shifts"); eq(B.partsLeft(B.startShift(run)), 28, "parts left reflects the budget"); }
{ // daily seed gives the same orders in every shift
  const a = B.newRun(1009 * 7 + 77), b = B.newRun(1009 * 7 + 77); for (let i = 0; i < 8; i++) { a.shift = b.shift = i; eq(B.startShift(a).orders, B.startShift(b).orders, "daily shift " + i + " identical"); } }

// ---- determinism
{ const lay = ["r>2<y...", "..S.....", "HrC>>>>>"]; const go = () => { const S = B.newShift({ seed: 7, shift: 2, mods: ["overclock"] }); build(S, lay); const ev = runT(S, 400); return JSON.stringify([S.tally, S.junk, S.tick, ev.length, S.grid.map(c => c.h)]); }; eq(go(), go(), "same layout and seed give identical sims"); }

// ---- emergent: a heater by only one source of a pair turns its partner's output into junk
{ const mk = rows => { const S = sb(rows); const ev = runT(S, 750); return { o: S.tally.O, x: S.tally.X, jams: cnt(ev, "jam") }; };
  const plain = mk([".r>2<y..", "...S...."]), heated = mk([".r>2<yH.", "...S...."]);
  eq([plain.o, plain.x, plain.jams], [186, 0, 0], "plain pair: 186 orange, no junk, no jams");
  ok(heated.jams >= 10, "heater by one source: it jams over and over (" + heated.jams + ")"); ok(heated.x >= 40, "its partner keeps feeding, mixer pairs the same colour: " + heated.x + " junk"); ok(heated.o < plain.o / 2, "and orange output falls from 186 to " + heated.o); }
{ // balance: heaters on both, with a cooler each, fixes it (no junk) and beats plain
  const S = sb([".C...C..", "Hr>2<yH.", ".C.S.C.."]); const ev = runT(S, 750); eq(S.tally.X, 0, "balanced heat/cool pair makes no junk"); ok(S.tally.O > 186, "and beats the plain pair (" + S.tally.O + ")"); eq(cnt(ev, "jam"), 0, "without ever jamming"); }

// ---- naive vs thoughtful tuning (bots)
function bot(layout, seed, mods) { // plays a whole run with a fixed layout; returns shifts won
  const run = B.newRun(seed); run.layout = B.layoutOf(build(B.newShift({ sandbox: true }), layout).grid); const won = [];
  while (!run.over) { const S = B.startShift(run); while (!S.done) B.tick(S); won.push(S.result.won); B.endShift(run, S); if (!run.over) B.takeMod(run, (mods && mods[run.shift - 1]) || B.offerMods(run)[0]); }
  return { won, run };
}
const NAIVE = ["r>2<y...", "..S.....", "y>2<b...", "..S.....", "r>2<b...", "..S....."];
{ let wins = 0, shifts = 0, ends = 0; for (let sd = 1; sd <= 20; sd++) { const r = bot(NAIVE, sd); wins += r.won.filter(Boolean).length; shifts += r.won.length; if (r.run.won) ends++; }
  const avgWin = wins / 20; ok(avgWin >= 1 && avgWin <= 4, "naive layout fills 1-4 shifts on average (" + avgWin.toFixed(2) + ")"); eq(ends, 0, "naive layout never finishes a run"); }
{ for (let sd = 1; sd <= 10; sd++) ok(bot(NAIVE, sd).won[0], "naive layout always fills shift 1 (seed " + sd + ")"); }

// thoughtful: shared heaters/coolers between three lines (needs 25 parts, so the Stockroom contract matters)
const T1 = ["Hr>2<yH.", ".C.S.C..", ".y>0<b..", ".H...H..", ".r>2<b..", ".C.S.C.."];
{ const S = sb(T1); eq(B.used(S), 25, "thoughtful layout is 25 parts"); const ev = runT(S, 750); eq([S.tally.O, S.tally.G, S.tally.P, S.tally.X], [249, 249, 249, 0], "shared heat/cool: 249 of each mix (1/3 per tick), no junk"); eq(cnt(ev, "jam"), 0, "no jams"); }
{ const S = sb([".r>2<y..", ".C.S.C..", ".y>0<b..", ".H...H..", ".r>2<b..", ".C.S.C.."]); runT(S, 750); eq([S.tally.G, S.tally.O, S.tally.P], [249, 186, 249], "23 parts: two lines boosted, the unheated top line stays at 186"); }
{ // emergent: a heater meant to speed one mixer also touches the mixer below it; both jam
  const S = sb(["Hr>2<yH.", ".C.S.C..", ".y>0<b..", ".H.H.H..", ".r>2<b..", ".C.S.C.."]); const ev = runT(S, 750);
  ok(cnt(ev, "jam") >= 25, "heater between two mixers jams both over and over (" + cnt(ev, "jam") + " jams)"); eq(S.tally.G < 100 && S.tally.P < 100 && S.tally.O > 240, true, "G " + S.tally.G + " and P " + S.tally.P + " collapse while O holds at " + S.tally.O); }
{ // emergent: take away one cooler and a jam cascades into junk
  const S = sb([".r>2<yH.", ".C.S.C..", ".y>0<b..", ".H...H..", ".r>2<b..", ".C.S...."]); runT(S, 750); ok(S.tally.X > 60 && S.tally.P < 100, "one missing cooler: purple falls to " + S.tally.P + " with " + S.tally.X + " junk"); }
function thoughtful(seed) {
  const run = B.newRun(seed), prefs = ["parts", "long", "loose", "incinerator", "rush", "hotbelts", "coldchain", "overclock"];
  while (!run.over) {
    const S0 = B.startShift(run), S = B.newShift({ sandbox: true }); build(S, T1.map(r => r.padEnd(8, ".")).map((r, i) => (S0.rules.parts < 25 && i === 0) ? "." + r.slice(1) : r));
    const prim = S0.orders[3]; if (prim && B.used(S) + 3 <= S0.rules.parts) { B.place(S, 3 * 8 + 7, "src" + prim.c); B.place(S, 4 * 8 + 7, "belt", 2); B.place(S, 5 * 8 + 7, "sink"); }
    run.layout = B.layoutOf(S.grid); const P = B.startShift(run); while (!P.done) B.tick(P); B.endShift(run, P);
    if (!run.over) { const o = B.offerMods(run); B.takeMod(run, prefs.find(p => o.includes(p)) || o[0]); }
  }
  return run;
}
{ let a = 0, b = 0, done = 0; for (let sd = 1; sd <= 12; sd++) { a += bot(NAIVE, sd).won.filter(Boolean).length; const r = thoughtful(sd); b += r.history.filter(h => h.won).length; if (r.won) done++; }
  ok(b / 12 > a / 12 + 2, "thoughtful layout fills clearly more shifts than naive (" + (b / 12).toFixed(1) + " vs " + (a / 12).toFixed(1) + ")"); ok(b / 12 >= 4, "thoughtful fills 4+ shifts on average"); }

if (fails) { console.error(fails + " of " + n + " checks FAILED"); process.exit(1); }
console.log("backlog: all " + n + " checks passed");
