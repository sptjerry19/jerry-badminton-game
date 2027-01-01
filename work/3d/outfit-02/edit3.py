exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'build.mjs',[
("  if (hangs) { const f = finer({ ...pants,","  if (hangs) { const sleek = iron(pants, 8); pants = { ...sleek, at: sleek.at.map((p, i) => p[1] > .5 ? pants.at[i] : p) }; const f = finer({ ...pants,"),
("? .476 : .456;","? .478 : .466;"),
("const even = iron(finer(rough), 10), sleeve = i => even.bind[i]","const even = iron(finer(iron(rough, 14)), 10), sleeve = i => even.bind[i]"),
("shirt = over(level(letOut(even, shirtCut({ seed, arm: sleeve })), hemOf, tail, .60), pants, .0032, p => p[1] < .56);",
 "shirt = letOut(fall(even, .540), shirtCut({ seed, arm: sleeve })); shirt = over(level(shirt, hemOf, tail, .60), pants, .0036, p => p[1] < .56);\n    shirt.bind = spread(shirt, 10, i => sleeve(i) > .001 || shirt.at[i][1] > .60 && shirt.at[i][1] < .74);"),
("const close = lap.map(q => [dist(pants.at[q], p), q]).sort((x, y) => x[0] - y[0]).slice(0, 6), sum = close.reduce((t, [d]) => t + 1 / (d + .002), 0);",
 "const close = lap.map(q => [Math.exp(-((dist(pants.at[q], p) / .024) ** 2)), q]).filter(([w]) => w > .02), sum = close.reduce((t, [w]) => t + w, 0) || 1;"),
("k * close.reduce((t, [d, q]) => t + pants.bind[q][b] / (d + .002), 0) / sum","k * close.reduce((t, [w, q]) => t + pants.bind[q][b] * w, 0) / sum"),
("(.505 + .024 * Math.sin(","(.514 + .021 * Math.sin("),
("import { finer, iron, letOut, level, openings, over, shirtCut, shortsCut, turnedIn }","import { fall, finer, iron, letOut, level, openings, over, shirtCut, shortsCut, spread, turnedIn }"),
("mesh(on(body, (d, p) => arm(d) && (!hangs || p[1] < .728)), skin, 'SkinArm')","mesh(on(body, (d, p) => arm(d) && bareArm(p)), skin, 'SkinArm')"),
("  const body = neat(skinOf(open)),","  // A sleeve hides the arm but for the last centimetres before its end.\n  const bareArm = p => !hangs || ends.every(({ mid }) => { if (Math.abs(mid[0]) < .10 || mid[0] * p[0] < 0) return true; const from = REST_ARM(mid), way = unit(mid.map((x, i) => x - from[i])); return p.reduce((s, x, i) => s + (x - mid[i]) * way[i], 0) > -.022; });\n  const body = neat(skinOf(open)),"),
])
edit(H+'hair.mjs',[("(seam && a < 0 ? 1 : 0)) * 3, .752","(seam && a < 0 ? 1 : 0)) * 7, .752")])
