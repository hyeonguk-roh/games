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
