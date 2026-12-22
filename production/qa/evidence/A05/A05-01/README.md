# A05-01 — Browser baseline and figure-factory checkpoint (not final gate)

- Local Vite, actual Game, fixed 1/120 s explicit calls, seeded default 314159, normal match with both sides on autopilot. Started from a newly initialized game and retained entry events and live RNG draws.
- Exact replay from tick 1 through 7900: 10 completed rallies, 10 serve hits, 10 return hits, one net hit in rally 7, terminal score 0–10.
- Point ticks: 929, 1697, 2379, 3138, 3954, 4526, 5420, 6221, 6950, 7900.
- Legacy browser, browser temporary factory substitution, and browser live Game.makeFigure delegation produced byte-identical gzip archives. One shared artifact is retained. SHA-256 for all three: 2116EB4C33A27A5E906C107903CB3284D5484B2DF13EE50769F2CB063CE593ED.
- Dirty checkout base revision: e62413f2eb1b14ae0ab105b6143404642b3dede6. This is the Git base, not the modified source snapshot. Exact legacy Game.ts bytes were not independently hashed before extraction; source-sha256.txt records the working sources at evidence collection.
- Factory-level Node smoke loaded the real athlete GLB from its bytes, produced finite face coordinates for five poses, and had no native document or window. Full Node replay across all 10 rallies is still required.
- Existing regression suite after factory wiring: typecheck passed, 291/291 tests in 43 files. No test case files changed by this checkpoint.
- Record again by starting the local Vite repo server on port 5182 and running record-browser-trace.mjs with Node and environment variable PLAYWRIGHT_MODULE pointing to a local installed Playwright-core index.mjs (as path or import specifier). Output is written to your OS temp directory; compare with the immutable archive via Get-FileHash or another local file comparator.
- Trace records actual source-level commands and actual delivered queued events; raw input and effective swing/serve intent are distinct. The browser interception wraps the seeded PRNG to log successful draws while returning each original value unchanged. No external calls, account data or machine paths are included in the compressed trace.
