# A06-01 supplemental automated menu workflow

From repository root on this Windows host with pinned Vite dependencies, Chrome, and the existing Playwright Core installation:

```powershell
node production/qa/evidence/A06/A06-01/replay.mjs
```

Original run observations: original.json (no screenshots from that first run). The replay checks the same menu assertions and records a result screenshot per configuration plus rerun.json after all checks complete. All runs use loopback 127.0.0.1:5197, current unchanged dev-served game source, and genuine in-game rules and rally/score lifecycle. The only DevHooks used to alter execution are forceRun, autoplayer and runSimulation: both sides are automated and simulation time is accelerated. No score, contact or outcome injection. HEAD is a checkout anchor, not a claim about cleanliness of the working tree.

Supporting evidence only: no human gameplay, no production bundle check, no postgame control lock/reset stamina/stats/asset count checks; A06 not accepted and dependency A02 remains open.
