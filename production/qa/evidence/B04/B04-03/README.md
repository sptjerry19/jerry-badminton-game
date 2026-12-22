# B04-03 — rig independence

Current athlete geometry was loaded into two actual CharacterLoader copies. Shoulder/elbow/wrist edits affected only near; far joints/material and source jersey were unchanged. Swapping blue/orange changed only the selected clones. Existing CharacterAsset.test.ts remained untouched and passed 3/3. See palette-readback.json.
