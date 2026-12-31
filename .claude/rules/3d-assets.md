---
paths:
  - "src/court/**"
  - "src/shuttle/**/*View*"
  - "src/player/{CharacterLoader,CharacterCatalog,ChibiRig,Athlete,Stature}.ts"
  - "src/ui/NightStage.ts"
  - "scripts/characters/**"
  - "scripts/{build-naruto,athlete,roster-athletes,bake-occlusion,sync-models}.mjs"
  - "work/3d/**"
---

# 3D Asset Rules

For work whose goal is how the 3D looks. The full process is Workflow V3,
`.claude/skills/workflow/references/workflow.md`. A bug fix or a gameplay change
in these files does not need it, but the "Never change" list still holds.

- **Geometry first.** Rebuild the shape before materials, light or post. New
  colours, lights, more polygons or subdivision alone are not an upgrade.
- **KEEP needs evidence.** A mesh does not stay because it already exists.
- **Edit the source**, not only the exported GLB: `scripts/characters/` and the
  other build scripts make `public/models/`. Then prove the game loads the new
  file and not a fallback.
- **Final main assets are not bare primitives** stuck together. LODs and
  impostors are fine where the gameplay camera cannot tell.
- **Never change** court size and lines, collision, rules, racket and shuttle
  contact points, public asset paths, rig names the game reads, or how well the
  shuttle, net and lines can be seen. Never edit a test to hide a regression.
- **Look at real in-game screenshots**, before and after, same camera and pose.
  A Blender render, a passing build or a polygon count does not replace them.
- **Shadows on the mat:** thin shadows near the sidelines read as court lines.
  Check from both ends of the court.
- **Verdict:** a known failure is CHƯA ĐẠT; anything that could not be checked is
  CHƯA XÁC MINH, with the reason; ĐẠT needs evidence for every gate. One finished
  milestone, or a polish pass, is not a finished reconstruction.
- **Outside assets and photos:** record the source and the licence.
