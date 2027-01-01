# Eight characters in four processes, then one plain manifest pass is left to the final build.
cd /d/jerry/jerry-badminton-game; . work/3d/td-001/tools/env.sh
for g in "kai mai" "jerry bona" "so10 so9" "pewpew xemesis"; do node scripts/characters/human/build.mjs $g & done; wait
