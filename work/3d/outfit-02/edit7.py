exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'build.mjs',[
("k = 1.07 + .36 * t ** .7;","k = 1.07 + (look.hips ?? .38) * t ** .7;"),
("k = 1 - .10 * Math.min(1, (p[1] - .300) / .018)","k = 1 - .13 * Math.min(1, (p[1] - .300) / .018)"),
("/^(torso|head|clav)/.test(d) && p[1] > .6)","/^(torso|head|clav)/.test(d) && p[1] > (hangs ? .765 : .6))"),
("  let shirt = rough; const tail","  // The long jacket is one piece with its shirt; it only needs an even pull at the armpits.\n  let shirt = camo ? finer(rough) : rough; if (camo) shirt.bind = eased(shirt, 14, i => shirt.at[i][1] > .56 && shirt.at[i][1] < .78);\n  const tail"),
("  let hung = whole(shirt);","  let hung = camo ? fewer(whole(shirt), 11000) : whole(shirt);"),
])
edit(H+'looks.mjs',[("const WOMAN = { ...MAN,","const WOMAN = { ...MAN, hips: .54,")])
s=open('work/3d/outfit-02/try.sh').read().replace('for id in','cd /d/jerry/jerry-badminton-game; for id in') 
