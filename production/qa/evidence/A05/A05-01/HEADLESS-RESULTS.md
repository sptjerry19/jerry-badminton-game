# A05 exported headless match checkpoint

The final Live Vite Game delegates to the real SimulationFigure, AdvanceFigure, MatchTick and SinglesLifecycle shared by the headless runtime. The final browser recorder again reproduced the immutable legacy Browser trace exactly (SHA-256: 2116EB4C33A27A5E906C107903CB3284D5484B2DF13EE50769F2CB063CE593ED).

From the repo root, with project dependencies installed:

```text
node production/qa/evidence/A05/A05-01/replay-headless-singles.mjs
node production/qa/evidence/A05/A05-01/check-shared-tick-02-03.mjs
```

- **A05-01:** the first command loads the exported HeadlessSingles class and the real athlete GLB in Node; no DOM/WebGL globals, injected outcomes or duplicated Game lifecycle. Starts a real match, re-computes and checks real bot intents before consuming recorded commands, compares service and swing inputs, authoritative RNG values and all ordered events/snapshots. Seed 314159, 7900 ticks, 10 rallies, 10 serve hits, 10 returns, net on rally 7. Exact score/winners/server/shot/ticks/event ordering, terminal 0–10 and far serving, exact 14,183 random draws. Maximum coordinate difference 1.5765166949677223e-14 metres, below 0.001 metres.
- **A05-02:** the second command runs real GameLoop + MatchTick. 30/60/144 FPS each 240 steps, one launch, one landing at tick 95 with near hitter and far position [0, 0.0125, -6.304575696946132], exact cross-FPS coordinates.
- **A05-03:** same intent injected via keyboard vs bot adapter branches, with equal options and seed. Real block, good grade, tick 15, stamina 100, velocity [0.522199889720382, 4.6244813758616745, -8.85342953329329] m/s on both, delta zero. Separate out-of-range trial with both adapter branches and effects enabled/disabled missed at tick 20, no hit, identical actual MatchFlow score near 1–0. This checks adapter-boundary equivalence, not physical keystrokes.
- The full unchanged Vitest suite and TypeScript checks passed: 291 tests in 43 files. No protected case, plan or spec files modified.

