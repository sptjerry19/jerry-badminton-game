# B07 court switching: Edge browser evidence

Microsoft Edge 159.0.4402.55 at 1440×900, WebGL on local Vite desktop. The three reference pictures and picker thumbnails are actual renders; not placeholders. Jerry Outdoor uses the existing park, park structures and outdoor tournament props; Training Center uses bright Hall and ceiling strips; Professional Arena adds darker competition lighting, Hall and the spectator/tournament setup.

## Product menu and matches

The isolated test host instantiated the real Game class and used the actual picker, actual Match button and pause/back-to-menu actions. Picking a radio alone did not change the active scene. Starting a game committed the selection. Each preview decoded at 480×300 with the matching name and a distinct image. The default is Jerry Outdoor.

Across each of the three games, production gameplay code scored the near player from x=2.59,z=-4 and the far player from x=2.70,z=-4, with 1–1 then confirmed both in the live HUD and the 3D scoreboard. Each court's low near-side shot actually touched the net mesh, landed back near-side and scored far exactly once. This is a deterministic development fixture: it seeds trajectory while real Game handles collision, events, adjudication and score; it does not force score, replace simulation or claim freehand completion. Three product screenshots show 1–1. See product-checks.json for raw trace order.

Ten actual menu transitions followed Outdoor → Training → Arena → Outdoor and repeated until the tenth change. A single shared net, two lights, one scoreboard and one target scene remained on every switch. Scene-root objects were Outdoor 60, Training 26, Arena 51. Visible textures remained 17, 6, 9 respectively. Whole-renderer geometry counts varied with warm/render visibility state, not with switch accumulation: Outdoor 84–88 then 87/87; Training 57 throughout; Arena 80 then 79/79. No page errors. These are Three.js resource counts, not physical GPU memory bytes.

## Isolated registry control

Independent render-only testing compared all 10 returns against the exact same-venue baselines in isolated-checks.json. Objects (including outer scene): 61/27/52; geometries: 47/16/39; textures: 17/6/9. Prior scenes were detached and the shared net and mat retained identity. After final disposal, zero objects/geometries and the one shared Toon gradient texture remained; environment background was restored. The same 3 × 3 verdicts also passed in the direct unchanged physics/controller overlay.

Existing test suite: 291 passed in 43 files. Typecheck passed. No test cases, roadmap or spec modifications.