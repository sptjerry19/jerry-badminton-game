#!/usr/bin/env bash
# PROTOTYPE - NOT FOR PRODUCTION. Rebuilds so-10.blend and so-10.glb.
set -euo pipefail
cd "$(dirname "$0")"
blender="${BLENDER:-$(command -v blender || echo /e/blender.exe)}"
trap 'rm -f parts.glb build.log' EXIT
"$blender" --background --factory-startup --python-exit-code 1 --python build.py -- parts.glb so-10.blend >build.log 2>&1 || { tail -30 build.log; exit 1; }
node assemble.mjs parts.glb
