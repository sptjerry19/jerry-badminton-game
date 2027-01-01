cd /d/jerry/jerry-badminton-game; . work/3d/td-001/tools/env.sh; export PLAYWRIGHT_CORE=C:/Users/Admin/AppData/Local/npm-cache/_npx/9833c18b2d85bc59/node_modules/playwright-core/index.mjs
for id in "$@"; do node scripts/characters/human/build.mjs $id & done; wait
node work/3d/outfit-02/zoom.mjs "$@"
