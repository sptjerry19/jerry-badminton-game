#!/usr/bin/env bash
# Models the characters in Blender and writes them to public/models (or to the folder given).
# Blender is looked for in $BLENDER, then on the PATH, then in E:\.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:-$here/../../public/models}"
work="$(mktemp -d)"
trap 'rm -f "$work/parts.glb" "$work/log"; rmdir "$work"' EXIT
blender="${BLENDER:-$(command -v blender || echo /e/blender.exe)}"
native() { command -v cygpath >/dev/null && cygpath -m "$1" || echo "$1"; }
if ! "$blender" --background --factory-startup --python-exit-code 1 --python "$(native "$here/build.py")" -- \
    "$(native "$work/parts.glb")" "$(native "$here/../../assets/reference-models/characters.blend")" >"$work/log" 2>&1; then
  tail -30 "$work/log"; exit 1
fi
node "$here/assemble.mjs" "$(native "$work/parts.glb")" "$(native "$out")"
