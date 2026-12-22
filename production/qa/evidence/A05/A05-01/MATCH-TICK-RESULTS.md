# A05 shared MatchTick checkpoint

Run from repo root:
```text
node production/qa/evidence/A05/A05-01/replay-node-trace.mjs
node production/qa/evidence/A05/A05-01/check-shared-tick-02-03.mjs
```

The actual Game after implementing shared MatchTick (and separately AdvanceFigure) replayed exactly the preserved browser archive, SHA-256 2116EB4C33A27A5E906C107903CB3284D5484B2DF13EE50769F2CB063CE593ED. No second archive retained. Reason for cross-runtime floating tolerances: browser vs Node libm first differed in bot yaw at tick 12 by 4.44e-16; discrete game values and seed stream are exact.

- A05-01 Node: same real MatchTick, AdvanceFigure, model-derived factory, Swing/Serve/MatchFlow/Bot/physics modules. 7900 fixed steps, 10 scored rallies, 0–10, far server at end; 14,183 authoritative RNG draws exactly matched; ordered events and identifiers matched; maximum per-axis position delta 1.5765166949677223e-14 m, maximum other numeric delta 9.379164112033322e-13. No document or WebGLRenderingContext. It recreates the singles lifecycle for evidence and then regenerates bot intents before feeding the recorded ones; it is not a production server or an independent real-time keyboard recording.
- A05-02: 30/60/144 FPS each exactly 240 fixed steps, one launch, one far-side landing (tick 95, [0, 0.0125, -6.304575696946132]), near last hitter, zero position delta.
- A05-03: same PlayerIntent, seed, player and swing options at keyboard/bot adapter boundary. Real block in both at tick 15, stamina 100, velocity [0.522199889720382, 4.6244813758616745, -8.85342953329329] m/s, zero delta. With out-of-range shuttle, both paths miss once on tick 20, no hits and unchanged 0–0 score, effects enabled or disabled. This checks the simulation interface, not hardware pointer/keyboard.
- Typecheck and 291 unchanged tests passed. No case or specification files edited.

