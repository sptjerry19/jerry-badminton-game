# B04-02 — real pose and contact frames

The isolated Chrome pass (2:10:00.797 to 2:10:02.255 ICT) used the actual loaded athlete GLB plus real fixed-step figure, player, shot, serve and body modules. It captured the same live figure from side and rear. Five movement inputs plus idle gave six actual pre-contact poses. Computer-generated engine inputs and fixed initial shuttle state, not manually set rig rotations or injected events.

Actual serve (tick 68), clear (26), drop (26) and jump smash (41) used the unscaled swept probe, mathematically matched event positions (scale=1, no keyboard-hit fallback). The fixed-tick ankle, wrist and shoe geometry was independently recomputed in Node with ancestor matrices updated, for matching Chrome tick, contact point, scale and grip. The cyan marker is the event point at sub-tick contact; red shows end-of-tick face center, so the two need not coincide visually.

All sampled grip/wrist distances were zero to numerical precision. The named support shoe was on floor in each of six motion poses; all three ground strokes supported both feet. Jump smash player elevation was 1.093364 m at real contact. Actual stationary touchdown at tick 82 followed for 29 ticks: no meaningful floor penetration; maximum horizontal stationary support drift 0.149 mm. Broader moving touchdown handoff remains open; this packet does not claim the moving path is fixed.

One dedicated browser only after B02. D01 20-room original run had already ended, and no D01 A/B window overlapped. No product changes in this evidence pass.