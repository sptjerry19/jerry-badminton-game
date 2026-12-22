# B04-02 — scoped stationary landing correction

Status: stationary subset improved and verified in Chrome. Full B04-02 remains OPEN: held planar inputs and run-to-stop still exhibit the legacy sink/slide, and the 10 diagnostic pose frames do not independently establish physical contact in each stroke.

The source correction applies only to descending jumps with no planar input, no lunge and negligible actual planar speed. It prepares the two lower legs for the existing neutral stance and plants them after touchdown. It does not edit actor/root, upper pose, character asset, shot or collision. All five moving fixture leg sequences and six body/racket/swept-capsule sequences are exact versus the same source with only this correction bypassed.

Measured through 28 touchdown ticks: legacy measured sink 23.91 mm, max continuous on-floor slip 74.87 mm; current zero meaningful sink, max on-floor slip 0.149 mm, no both-air frames under the diagnostic 1 mm sole-height threshold. Visual side and rear: corrected-landing-{0,7,28}.png. Measured touchdown feet 0.731 mm above numeric floor (plant solve reach), then float-epsilon at 7 and 28 ticks. Diagnostic values are not changed test-case requirements.

The generalized moving-foot experiment is retained in isolated-overlay-observed.json, not production. It is not acceptable for long directional handoff.

All 291 existing tests and typecheck passed unmodified. The independent A05 current browser replay matched every one of 7,900 tick records for positions, commands, RNG draws and actual events. Archive hashes differ because overall RNG construction metadata (530/49) is reported in a different order across the working checkout; a05-7900-parity.json records this instead of claiming byte equality with the old archive.