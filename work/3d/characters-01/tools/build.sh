#!/usr/bin/env bash
# Trial build into work/3d/characters-01/export; public/ and assets/ stay as they are.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
w=work/3d/characters-01
/e/blender.exe --background --factory-startup --python-exit-code 1 --python scripts/characters/build.py -- "$(cygpath -m "$PWD/$w/export/parts.glb")" "$(cygpath -m "$PWD/$w/export/characters.blend")" > $w/export/build.log 2>&1 || { tail -25 $w/export/build.log; exit 1; }
grep '^PART' $w/export/build.log | grep -v "Body_F" | awk '{print $2,$3}' | paste -sd' ' | cut -c1-2500
node scripts/characters/assemble.mjs $w/export/parts.glb $w/export
