exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'textures.py',[
("    stitch = bumps(weave(8,","    # The pack photographs a slept-in shirt; sports cloth keeps only a hint of those creases.\n    folds = Image.blend(Image.new('RGB', folds.size, (128, 128, 255)), folds, {'shirt-male': .35, 'knit': .6}.get(name, .8))\n    stitch = bumps(weave(8,"),
("save(over(bumps(pores, 1.5), bumps(creases, 1.6)), 'skin-normal', 80)","save(over(bumps(pores, .7), bumps(creases, .9)), 'skin-normal', 80)"),
])
s=open(H+'build.mjs',encoding='utf8',newline='').read()
a=s.index(" pants = over(pants, { at: open.at"); b=s.index("p => p[1] < .365);",a)+len("p => p[1] < .365);"); s=s[:a]+s[b:]
open(H+'build.mjs','w',encoding='utf8',newline='').write(s)
edit(H+'build.mjs',[
("cut(cut(cut(m, (x, y) => y - .337), (x, y) => y - .320), (x, y)","cut([.300, .306, .312, .318, .337].reduce((c, h) => cut(c, (x, y) => y - h), m), (x, y)"),
("if (p[1] < .3201 || p[1] > .3371) return p; const q = [...p], cx = Math.sign(p[0]) * .056; q[0] = cx + (p[0] - cx) * .9; q[2] *= .9; return q;","if (p[1] < .3001 || p[1] > .3371) return p; const q = [...p], cx = Math.sign(p[0]) * .056, k = 1 - .10 * Math.min(1, (p[1] - .300) / .018); q[0] = cx + (p[0] - cx) * k; q[2] *= k; return q;"),
])
