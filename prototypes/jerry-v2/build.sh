#!/usr/bin/env bash
# PROTOTYPE - NOT FOR PRODUCTION. Rebuilds jerry.glb from build_head.py.
set -e
cd "$(dirname "$0")"
"${BLENDER:-/e/blender.exe}" --background --factory-startup --python-exit-code 1 --python build_head.py 2>&1 | grep -E 'PART|Error|line ' || true
node assemble.mjs
