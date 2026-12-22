# Lab agency reports

Newest last. Each run: trend candidates, the three picks and why, QA results, what was not verified.

## 2026-12-16 (first run)

No owner ratings or past reports existed yet, so picks were made on trend evidence alone. The scout's search was thin: only the Poki homepage was first-hand; Reddit, CrazyGames and itch.io charts returned nothing, and Steam/TikTok items are secondary roundups.

**Six candidates**
1. Level Devil (troll-trap platformer): betrayal comedy plus instant retry. Poki Trending #1.
2. Blocky Blast Puzzle (block-drop puzzle): calm clears, combo dopamine. Poki Trending #4.
3. Drive Mad / Drift Boss (one-touch driving): single-input tension, near-miss. Poki Trending #5 and Popular this week.
4. Smash Karts (.io kart combat): chaotic short sessions. Poki Trending #2. Multiplayer, not feasible client-only.
5. Bongo Cat (idle ambient toy): passive progress. dlcompare reports a 210k Steam peak (secondary, unverified).
6. Bracelet Maker: DIY ASMR (hypercasual craft): sensory crafting, no fail state. 5M+ downloads (summer 2026, secondary).

**Why these three:** three different genres (puzzle-troll, calm puzzle, reflex arcade) with direct Poki evidence and a single polishable verb each. Smash Karts needs multiplayer; idle and craft are deferred (the owner's `loop` lab game already covers idle).
- **Fibber** (from 1): one or two tiles per grid lie; deaths teach you which, via epitaphs and "known liar" outlines.
- **Slab** (from 2): consecutive clears climb a pentatonic pitch ladder; clear juice scales with lines cleared; no timer.
- **Hairpin** (from 3): one flip input with an 80ms cap; the near-miss margin drives pitch and shake.

**QA** (separate subagent per game, headless Chromium, desktop 1280x800 and phone 390x844 touch, real inputs):
- Hairpin: first pass found Enter/Space could not toggle Sound from the keyboard and the death text was hard to read; both fixed, re-check pass.
- Slab: first pass found touch tap-preview-then-place never placed (pointerleave cleared the preview), quick arrow-then-Enter dropped placements, a teal tap-highlight, and desktop scroll; all fixed, re-check pass.
- Fibber: first pass found the win bloom widened the page on phone and clipped the results card, and level-select regressed saved progress (plus an undefined bump keyframe); all fixed, re-check pass.
- All three: `node test.js` pass (Hairpin 630, Slab 42, Fibber 189 checks), no console errors, noindex present, mute toggle and persistence checked.

**Not verified:** audio output (only mute state), real devices and iOS Safari, subjective feel (shake, bloom, sound balance never judged by a person), Slab real game-over on phone (dialog fit checked only by forcing it open), Slab multi-line clears only on a prepared board, Fibber swipe was checked in the first pass only, Hairpin bot flips were synthetic keyboard events.

## 2026-12-16 (second run)

No owner ratings exist yet (`lab/FEEDBACK.md` is empty), so picks again rest on trend evidence. The scout's coverage was partial: Poki and CrazyGames homepages and the itch.io web list were reachable; Reddit, TikTok and Steam were not. Candidates 5 and 6 are the weakest.

**Six candidates**
1. Level Devil (troll platformer): betrayal and instant retry. Poki Trending #1. Too close to Fibber.
2. Blocky Blast Puzzle (block clears): Poki Trending #4. Too close to Slab.
3. Minato (roguelike minesweeper): deduction under risk plus run upgrades. itch.io New & Popular web, first in list order.
4. Every Castle Needs a Wizard (pachinko roguelite): drop, cascade, snowballing build. itch.io New & Popular web, #11 in list order.
5. Drive Mad (physics driving): Poki Trending #5. Close to Hairpin's lane.
6. Rhythm lane (Friday Night Funkin', Geometry Dash): perfect-streak satisfaction. All-time lists, not this week (secondary).

**Why these three:** logic, physics toy and rhythm are three new genres, none overlapping the six games already built, and each has a single polishable verb.
- **Seam** (from 3): two clues per tile (near and two-steps-out), generator verifies the board is solvable by pure logic from the free opening.
- **Plink** (from 4): own deterministic physics, drop rate capped, each peg climbs a pentatonic ladder and adds to the multiplier.
- **Offbeat** (from 6): synthesized loop, every hit note plays the melody, no fail state, spam and key repeat gain nothing.

**QA** (separate subagent per game, headless Chromium, desktop 1280x800 and phone 390x844 touch, real inputs):
- Seam: pass first time. Full 5-board run on both sizes, flagging by right-click, long-press, F and flag mode, keyboard, peek, game over and restart; `node test.js` 25 checks.
- Plink: pass first time. Rate cap confirmed (about 4 drops per second when holding), lose screen reached by play, perks by click and keys; `node test.js` 19 checks.
- Offbeat: one bug, Esc opened then immediately closed the pause dialog (native dialog cancel). Fixed with preventDefault on Esc; I re-checked it myself with a Playwright script (Esc pauses, P resumes), not a separate QA agent. Perfect run gave S grade; spam gave D; `node test.js` passes.

**Not verified:** audio output of all three (only mute state), feel and timing judged by a person, real devices and iOS Safari, Plink natural win (win screen reached by setting the score), Seam Mend/Lantern/Brace perk effects and best-score persistence across reload, Offbeat steady difficulty, tab-hidden auto-pause, reduced-motion visuals. Known cosmetic: Offbeat's combo counter sits where notes spawn and can be overlapped; header buttons wrap on a 390px phone.

## 2026-12-16 (third run: Reagent)

Owner ratings existed (fun: discovery, tension, being fooled, open systems; meh: one-tap arcade, block puzzles, compulsion loops), so the pick leans to discovery. Scout evidence was thin: Reddit blocked, Poki not checked, CrazyGames and itch.io gave listing order only.

**Candidates**
1. Von Neumann (itch.io web New & popular, #8): self-replicating probes, growth and competition.
2. Powder Lab Sandbox (CrazyGames /new, #5 of first 20): falling-sand materials that react.
3. DeCube (itch.io, #7): mining with compounding upgrades; drifts to idle.
4. itch.io physics-sandbox cluster (DustSim, fluid sandboxes): particle emergence.

**Why Reagent (from 2/4):** richest interacting system, open play that is satisfying with nothing unlocked, and it fits the "discovery" rating. Idle (3) is covered by Loop/Pegworks; 1 is a larger build.

**Interacting parts:** 12 poured materials plus sludge, 15 reactions. Water+fire makes steam, which condenses to rain at cool surfaces; oil floats on water and carries fire; seeds sprout in water or sludge; plant burns to ash; ash soaks water into sludge; acid eats sand, stone and plant; lava+water makes stone, lava+sand glass, lava ignites plant and oil.
**Core action with nothing unlocked:** pouring is the whole toy, all materials free from the start. **Self-made goals/resets:** Codex of 15 discoveries, optional seeded Commissions (7 kinds) on fresh grids with 4 wall layouts, Flask counter, sandbox mode.
**Emergent moment (builder, headless):** in a pond with a grown forest (about 55 plants), igniting one plant burned the forest to ash in 2 of 3 seeds; the ash fell into the pond and soaked it (water about 68 to 42, about 26 sludge); in the third a gap acted as a firebreak. Only the individual rules were designed.

**QA** (separate subagent, headless Chromium, 1280x800 and 390x844 touch): pass. No console errors or 404s, noindex, mute, no horizontal scroll, hold equals drag on touch, keys, Codex 6/15 in one run (10 in another) and persists across reload, plant commission completed on desktop and glass on phone, reduced motion, about 60 fps heavy pour, `node test.js` 22 checks. One cosmetic fix applied after QA (progress text capped at the target), not re-run in a browser.
**Not verified:** audio output, real iOS/Android, multi-touch, lava+plant, acid+stone, acid+plant and mud sprout reactions in browser (tests only), rain/quench/steam/ash/sludge commissions in browser, completion toast, landscape and rotation. Known UX: on a phone the palette sits below the canvas, so changing material means scrolling.

## 2026-12-17 (fourth run: Swarmwright)

Owner ratings favour discovery and open systems; the pick leans to a system toy. Scout evidence was thin (Reddit, Poki and CrazyGames ranks unreachable; itch.io list order and roundups only).

**Candidates**
1. Automation-as-puzzle idle (The Farmer Was Replaced, Steam incremental wave): build rules, watch emergent behaviour. Gamesradar/roundups, no ranks.
2. Von Neumann self-replicating probes (itch.io New & Popular web, #12): replication creates its own bottlenecks. https://itch.io/games/new-and-popular/platform-web
3. Roguelike plus old puzzle ruleset (Dragonsweeper top-rated #13, Minato #2): too close to Seam.
4. Sort-and-decree management (Sort the Court!, top-rated #9, 11,220 ratings): shared meters; weaker systems.

**Why Swarmwright (from 1 and 2):** richest interacting system, no menus of content, runs reset on a new seed.
**Interacting parts:** (1) probes follow lure scent and lay trail when loaded, so successful routes reinforce; (2) ore nodes regrow only when untouched for 10s, so over-trailing starves them; (3) crowding slows harvest at a node; (4) blight spreads faster along strong lure, so highways feed it; (5) ward scent repels probes and blocks blight; (6) replication cost rises with population, probes live ~90s.
**Core action with nothing unlocked:** painting scent with a rechargeable ink bar; everything available from the start. **Resets/self-made goals:** each run is a new seed (daily seed too), score and best, 8 Field Notes to discover.
**Emergent moments (builder, headless, unpainted):** stale "ghost trails" outliving drained nodes pull idle probes into clusters (Mill note fired in several seeds with no painting); cheap rebuilds at low population produced Phoenix recoveries in 3 of 20 runs. Neither was designed directly.
**Tuning (builder, scripted painter, 10 seeds):** no paint ~650s survival, ~1680 ore; roads only ~330s (blight punishes highways, Feast 20/20); roads plus wards ~860s, ~2780 ore.

**QA** (separate subagent, headless Chromium, 1280x800 and 390x844 touch): pass. No console errors, noindex, mute persists, no horizontal scroll, drag/right-click/Ward button/two-finger ward/keyboard, hold equals tap, pause on hidden tab (simulated), reduced motion, end dialog, best persists across reload, daily seed stable, mechanics (lure, ward, blight bias, fallow regrowth, replication) confirmed headless; `node test.js` 60 checks.
**Not verified / known:** audio output, feel judged by a person, Field Notes unlock and persistence in the browser, real hidden tab, real devices, a full human minute of play. Minor: Sound button is 38px tall on phone (kit button). QA noted that with no input the colony outscored one crude scripted lure line and never died in 10 idle minutes, so painting may not be rewarding enough early; worth the owner's judgement.

## 2026-12-18 (fifth run: Cleave)

Scout data was thin (foundplay.io, incrementalgames.org, SteamDB; Reddit, Poki and CrazyGames charts unreachable).

**Candidates**
1. Marugori (foundplay.io best-new, #16, about 19 plays/7d): chipping an ice cube toward a target; irreversible subtractive shaping. https://foundplay.io/best-new-games
2. Block Puzzle Torture clones (6 clone domains in foundplay top 20): cut-and-commit, but a block puzzle.
3. IGTAP / Rejected Draft (incrementalgames.org/new, 4.4 and 4.2 stars): upgrades change movement and level; large build.
4. Desktop-companion idles (Bongo Cat, about 201K players on SteamDB incremental tag): bare compulsion loop.

**Why Cleave (from 1):** the feeling of committing cuts, but with a physical system around it instead of a fixed puzzle.
**Interacting parts:** (1) chisel chips add stress that runs along a seeded grain; over threshold, cracks run along it; ice cut off from the main body falls as a shard, and landing shards add stress; (2) exposed ice melts into water that falls, spreads and pools in cavities and cracks; (3) cold snap (3 charges, recharges) freezes water: it refills over-cuts with carvable ice and heals cracks, but freezing in a one-cell slit wedges the walls and splits the block; (4) heat tool melts spots to make water on purpose.
**Core action with nothing unlocked:** chiseling, with a free-play mode and no target. **Resets/self-made goals:** each block is a new seed (daily seed too), score is live IoU against a dashed target, with ratings and bests.
**Emergent moments (builder, headless):** a one-cell wall melted through and everything above it fell as a shard; in 56 of 300 bot runs, a wedge split a piece off during a no-chisel phase after a cold snap; refreeze healed over-cuts and cracks. None were designed directly.
**QA** (separate subagent, headless Chromium, 1280x800 and 390x844 touch): found Enter after a button click flashed the end modal shut (fixed), wedging never split in real play (WEDGE 0.3 to 0.6, splits 17 of 20 seeds), and added a hint line. Re-check was done by me, not a fresh QA agent: `node test.js` 69 checks pass, Enter leaves the end modal open, no console errors. Passed otherwise: no console errors, noindex, no horizontal scroll, touch drag and heat, mute and bests persist, reduced motion.
**Not verified:** audio output, feel judged by a person, 60fps on a real phone, a shard visibly mid-fall, wedge split by real pointer input in the browser after the fix, real devices. Fonts load via CSS @import from jsdelivr.

## 2026-12-19 (sixth run: Rent Day)

Scout evidence was thin (Poki homepage snapshot, Wikipedia, itch.io top-rated without a date window, December incremental roundups; Reddit, CrazyGames and Steam charts unreachable). Owner ratings favour systems, discovery and tension.

**Candidates**
1. Debt-deadline reel-engine roguelikes (CloverPit lineage, secondary evidence: 680k demo downloads in 2025). https://en.wikipedia.org/wiki/CloverPit
2. Level Devil (Poki trending top 5): troll platformer, already built as Fibber; the Monkey Mart shop-loop was noted instead.
3. Dig-descend-sell-upgrade (Serenitrove, itch.io top rated #3, no time window).
4. Incremental with micro-systems (One Mote, Steam Dec 17, roundups only).

**Why Rent Day (from 1):** richest interacting system with resets and a deadline for tension. Rebuilt without any gambling look: abstract glyphs, no chance purchases, no money.
**Interacting parts:** 10 glyphs on a 5x4 board that rewrite neighbours in a fixed, logged order. Bell doubles neighbours; Ember burns Seeds to Ash and itself out; Root turns Ash into Seeds; Seeds grow while held and ripen beside Lantern or Bell; Frost gives free holds; Moth eats the best neighbour into Ash; Magnet pulls pairs together; Mirror copies the strongest neighbour's rule.
**Core action with nothing unlocked:** spin and hold two tiles; Sandbox has every glyph and no rent. **Resets:** each run starts from 10 Pebbles and builds a pool by picking or removing a glyph after each rent; rent 70 x 1.3^n every 6 spins; daily seed too.
**Emergent moments (builder, headless):** Moth eats Ember, leaving Ash that Root drinks and replants as a Seed, all in one spin (215 points, 25 rules); Magnet clusters Bells so they double each other (235 points); Bell-Ember-Bell stacks Ember 7 to 56; Mirror-as-Ember burning Seeds. None scripted.
**Tuning (bots):** no-thought bot (no holds, first offer) pays 3+ rents 98% and 6+ rents 10%, average 3.9; thoughtful bot reaches 8+ in 67% of 18 runs. Rent 1 is nearly free.
**QA** (separate subagent, headless Chromium, 1280x800 and 390x844 touch): pass, no functional bugs. Spin cap held (30 Space repeats gave 1 spin), holds, rent cycle, offers, run-end dialog, persistence, daily seed, reduced motion, and every glyph interaction seen in the log; `node test.js` 117 checks. Polish: I added tap-highlight transparent after QA saw a possible blue flash (not re-run in a browser).
**Not verified:** audio output, real devices, daily seed across days, exact points of isolated interactions in the browser (covered by tests), a human full run. Known: several phone controls are under 44px (sound, pool chips, sandbox brush, +/-), and log rows repeat the gain.

## 2026-12-20 (seventh run: Backlog)

Scout evidence was thin and mostly secondary (WebFetch got 403s; Poki top-5 snapshot, Steam idle-trend roundups; no Reddit, itch.io or TikTok data).

**Candidates**
1. Level Devil-style lying levels (Poki top 5): too close to Fibber.
2. Colony/territory swarm (Anthill Wars, Poki listing): too close to Swarmwright.
3. Idle plus automation hybrids (Steam idle surge, Bongo Cat 210,857 peak, 54 idle releases in one week): the pick. https://www.dlcompare.com/gaming-news/bongo-cat-hits-210k-players-as-idle-games-take-over-steam
4. Roguelite synergy-stacking (roguelikes about $500M on Steam in 2026, secondary).

**Why Backlog (from 3):** the feeling of building a machine and tuning bottlenecks, without a bare click loop. Fits the fun ratings (open systems, tension).
**Interacting parts:** belts back up when blocked and stall sources; sources feed mixers (R+Y=O, Y+B=G, R+B=P; same colour or mix makes junk); heaters double neighbour speed but add heat, which jams machines at 10 until 3; coolers drain heat; bins eat junk slowly; 8 contracts rewrite rules between shifts.
**Core action with nothing unlocked:** placing and rewiring live, Sandbox has every tool, unlimited parts and step/speed. **Resets:** each run is seeded shifts with a limited parts budget; a contract pick after each shift makes a different machine; run ends after 2 failed shifts or 8; daily seed too.
**Emergent moment (builder, headless):** a heater beside one source of an R+Y pair jams it about every 45 ticks, so its partner keeps feeding the mixer same-colour pairs: over 750 ticks the plain pair gave 186 orange and 0 junk, the heated pair 48 orange, 83 junk, 17 jams. Also: a heater boosting one mixer also heats its neighbour and both jam (green and purple 249 to 78). Not designed directly.
**Tuning (bots):** naive three-line layout wins shift 1 in 40 of 40 seeds, averages about 2 shifts and never finishes; hand-designed shared-heater layout averaged 5.3 shifts, finished 8 in 6 of 30.
**QA** (separate subagent, headless Chromium, 1280x800 and 390x844 touch): no console errors, noindex, mute persists, no horizontal scroll, all tools by mouse, touch and keyboard, sandbox, daily, shift cycle, best persistence, reduced motion, heater/jam/cooler/mixer/junk/bin/backpressure/order banner all seen in play; `node test.js` 1076 checks. Bugs found and fixed by the builder: key repeat acted as multiple taps, Space after Resume reopened Menu, small phone tap targets, a 0-score run showed New best, first arrow press did not move the cursor. My re-check after fixes (not a fresh QA agent): loads clean at both sizes with no errors or horizontal scroll, held Space no crash; the five fixes themselves were not individually re-driven in a browser.
**Not verified:** audio output, feel judged by a person, real devices and iOS Safari, Cold Chain and Incinerator contracts in play, winning all 8 shifts by a human, the five fixes in a real page.

## 2026-12-21 (eighth run: Tidewrights)

Scout evidence was thin (Reddit and itch.io blocked; Poki/GameBrief listings and a GamesRadar Steam trends piece, no ranks).

**Candidates**
1. Siegeward (Poki new, GameBrief Nov 2026): run-to-merge-tech-tree siege army. https://poki.com/en/g/siegeward
2. Anthill Wars (Poki): worker/army/territory economy; too close to Swarmwright.
3. Layered-reset island incrementals (Little Incrementisle, Steam idle surge; 54 idle releases in a week): the pick. https://gamesradar.com/games/steam-in-2026-the-top-new-games-on-valves-store-are-a-shotgun-blast-of-dominant-trends-and-tropes-from-incrementals-to-roguelikes
4. Momentum/terrain runners (Poki December list, listicle): overlaps Hairpin, weak system.

**Why Tidewrights (from 3):** a new island each run, but the system is a physical tide that every part reacts to, rather than a number-goes-up loop.
**Interacting parts:** a 30 s tide floods from the sea edge by flood fill; walls block flow and breach under announced surges; low ground cut off keeps trapped pools; pans soak brine when wet and crystallise salt when dry (touching pans share brine); pumps drain pools and hold nearby ground dry for upkeep; sluices pass the tide one way, so they can trap a basin; huts need ground above the coming peak and boost adjacent pans but raise the levy; mills earn from changing water depth at the shoreline; 12 charters rewrite rules after each levy.
**Core action with nothing unlocked:** placing and removing parts live; Sandbox has all parts free with tide speed and a Storm button. **Resets:** each run is a seeded island with a levy every 3 tides and a charter pick after each; daily seed too.
**Emergent moment (builder, headless):** a sealed pan polder behind a ridge earns 0 salt on ordinary tides, but each surge that overtops it floods it and pays (0 surges 0 salt; 2-3 surges 40-60 salt over 10 cycles), so storms are both threat and harvest. Also a pump helps a sluice-fed polder on ground 4 (7 to 17 per cycle) but hurts on ground 2 (17 vs 20). Not designed directly.
**Tuning (bots, 20-30 seeds):** random 1.2-1.4 levies; pans only 5.5 (first version reached 9-10, so brine sharing, a steeper levy and lower start salt were added after QA); best scripted combo about 6.7. No bot uses walls, sluices or pumps, so their ceiling is unmeasured.
**QA** (two separate subagents, headless Chromium, 1280x800 and 390x844 touch): first pass found Enter key repeat flicker, huts placed on ground about to flood, unexplained sluice and a dominant pan spam strategy, plus legend gaps; all fixed. Re-check: no console errors, no horizontal scroll, noindex, 173 test checks, key repeat, hut refusal, sluice reset, legend, levy/charter/game over/best persistence, all six parts placing, surge breach. Cosmetic top-edge "SEA" label overlap fixed by me afterwards (not re-run in a browser).
**Not verified:** audio output, real devices, wall block / pump / sluice trap / pan / mill in the browser after the fixes (covered by test.js and the first QA), multiple levies by a human, daily mode, reduced motion after fixes, outward sluice drain, most charters. No hit-stop, no mid-run save. Desktop page now scrolls vertically because of the legend.

## 2026-12-22 (ninth run: Maw)

Scout evidence was thin (Poki, CrazyGames, Steam, itch and Reddit blocked; GameBrief Nov-2026 roundup and IncrementalDB listings, no dated ranks).

**Candidates**
1. Swallow-to-grow short lives (Mass Consumption, IncrementalDB): the pick.
2. Failure-funded automation defense (Your Presence Is Delaying Progress; Bunker Empire, CrazyGames 9.0): overlaps Backlog.
3. Tool-and-terrain winch traversal (Ridgebound, CrazyGames 9.4, 576 likes): good fit but heavier physics.
4. Body-part deck autobattler (NOSFER-A-TOOTH, itch 4.7/55 ratings): overlaps Rent Day.

**Why Maw (from 1):** snowballing is a feeling, but the system is that the snowball creates its own threat and its own comeback.
**Interacting parts:** mass sets edibility (under 0.8x yours), pull radius and damage; pulled bodies merge, so a crowd becomes a fat prize or a wall; embers add heat (wider pull, more speed, burns mass) up to a Flare blast that shrinks big bodies; ice cools; ember+ice makes steam; ice+ice goes frozen and shatters when hit fast; volatile bodies burst and chain; Exhale repels (1.2s cooldown, holding equals tapping); spawns bias toward what you ate least; a Hunter grows from absorbed matter as your mass rises. 7 appetites (rule modifiers) offered 3 at a time after each run.
**Core action with nothing unlocked:** steering and pulling; Sandbox has every body type, tap to spawn, speed slider. **Resets:** 90 s runs, appetite pick after each, daily seed, best in localStorage.
**Emergent moment (builder, headless, seed 15 greedy bot):** a Hunter that absorbed bodies reached mass 268 and took the bot from 233 to 49; a Flare at 51 s shrank it to 162, under the edible line; the bot ate it at 55 s and hit 364. Not designed directly.
**Tuning (60 runs, peak mass, start 20):** random bot median 78, 63% starved; greedy bot median 494, 5% starved. Run may be easy for good humans; Hunters are the pressure.
**QA** (separate subagent, headless Chromium, 1280x800 and 390x844 touch): pass. No console errors, no horizontal scroll, noindex, mute persists, mouse/keyboard/touch movement, Exhale cap, all five spawn types, merge/ice/steam/frozen/shatter/volatile chain/ember heat/hunter via state, run end, appetite dialog, best and daily persistence, reduced motion, 44px buttons; `node test.js` 50/50. One finding: bodies and the maw were tiny dots on phones; I added a minimum drawn radius and label size and re-checked the phone start screen for errors only.
**Not verified:** audio output, real devices, a full minute of touch play, Flare in the browser (tests and bot only), Hunter chase feel, the phone fix during actual play, Thick Ice appetite only removes chill and adds mass.
