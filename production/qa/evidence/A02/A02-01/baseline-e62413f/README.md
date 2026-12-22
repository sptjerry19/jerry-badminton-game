# A02 Normal rally baseline
- A02-01: FAIL. Every run: 2 qualifying completed rallies, below required 15.
- Three fresh headless Chromium pages, real Normal match to 21 with both players on autoplayer, verified Game seed 314159. No synthetic serves; both game bots use ordinary serve and racket contacts.
- 180 simulated seconds (18 batches x 10s, 21,600 ticks each); one real rematch after game-over. 156 records each, no sequence gaps. 25 completed rallies and 25 points per run. Excluded the unfinished 2-hit rally.
- Hits per completed rally: 1 x 6; 2 x 14; 3 x 3; 4 x 1; 5 x 1. Calls out 11, in 12, net 2. Bot hit radius 0.20 m; reachX 0.35 m; reachY 0.30 m.
- A02-02: repeatability confirmed exactly including servers, strokes, winners and calls. Mai wins 23/25; all 11 out and 2 net calls award Mai. Six single-contact rallies also award Mai. Suspect Kai legacy autoplay interception and shot placement; detailed short-rally causality is not a passing gate.
- Reproduce: start Vite dev, set PLAYWRIGHT_MODULE to installed Playwright or Playwright Core entrypoint as needed, run node scripts/benchmark-normal-rally.mjs http://localhost:5182. Expected exit 1 until rally gate passes.