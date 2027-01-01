exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'build.mjs',[
("trunk = i => sleeve(i) < .3, hemOf","trunk = i => sleeve(i) < .3, soft = smooth(even.at.map(p => [...p]), even.faces, 16, .6), hemOf"),
("    shirt = letOut(","    // A sharp crease in the armpit would turn inside out as the arm goes up.\n    even.at.forEach((p, i) => { const arm = sleeve(i), k = Math.min(1, arm / .06) * Math.min(1, Math.max(0, (.85 - arm) / .3)) * Math.min(1, Math.max(0, (.775 - p[1]) / .03)); soft[i].forEach((q, a) => { p[a] += (q - p[a]) * k; }); });\n    shirt = letOut("),
("pants, .0050, (p, i)","pants, .0062, (p, i)"),
])
