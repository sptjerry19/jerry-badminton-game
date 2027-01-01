#!/usr/bin/env bash
# Clay pictures of the trial build: clay.sh kai mai ...
cd "$(dirname "$0")/../../../.."; S=work/3d/characters-01; f=()
for n in "$@"; do [ $n = kai ] && f+=($S/export/athlete.glb) || f+=($S/export/roster/$n.glb); done
/e/blender.exe -b --factory-startup --python $S/tools/render.py -- $S/after/clay clay "${f[@]}" > $S/after/clay.log 2>&1 || tail -5 $S/after/clay.log
