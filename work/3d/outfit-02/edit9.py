exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'build.mjs',[
("const even = iron(finer(iron(rough, 14)), 10), sleeve","const all = iron(finer(iron(rough, 14)), 10), even = { ...all, faces: all.faces.filter(({ c }) => c.some(([i]) => all.at[i][1] > .478 || Math.abs(all.at[i][0]) > .13)) }, sleeve"),
("    // A sharp crease in the armpit","    // The source folds its hem up inside; that flap is left out and the new hem falls straight.\n    // A sharp crease in the armpit"),
])
