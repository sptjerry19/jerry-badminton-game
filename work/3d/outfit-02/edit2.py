exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'build.mjs',[
("if (!camo) cloth = cut(cloth, (x, y, z) => hem([x, y, z]));","if (!camo) cloth = cut(cloth, (x, y, z) => hem([x, y, z]));\n  // Hem, cuffs and collar are turned in, so their edges have thickness.\n  if (hangs) cloth = join(cloth, turnedIn(cloth, p => hem(p) > .0083 || Math.abs(p[1] - tail) < 1e-5, p => {\n    const side = Math.abs(p[0]) > .10 && p[1] > .6 ? Math.sign(p[0]) : 0, up = p[1] > .775 ? [0, -.005, 0] : side ? [-side * .0035, .0045, 0] : [0, .006, 0]; return up.map((u, k) => p[k] + u - p[3 + k] * .0026);\n  }));"),
("  let shirt = rough;\n","  let shirt = rough; const tail = look.top.startsWith('female') ? .476 : .456;\n"),
("hemOf, look.top.startsWith('female') ? .476 : .456, .60)","hemOf, tail, .60)"),
("    // The hem is folded under, so its edge has thickness.\n","    // The hem is folded under too.\n"),
])
raw=open(H+'build.mjs',encoding='utf8',newline='').read(); nl='\r\n' if '\r\n' in raw else '\n'; s=raw.replace('\r\n','\n')
i=s.index("    const once = new Map(), lip = { v: [], f: [] };"); j=s.index("    legs = join(legs, lip);\n")
s=s[:i]+"    legs = join(legs, turnedIn(legs, p => Math.abs(p[1] - hemY) < 1e-5, p => { const cx = Math.sign(p[0]) * .056; return [cx + (p[0] - cx) * .93, p[1] + .006, p[2] * .93]; }));\n"+s[j+len("    legs = join(legs, lip);\n"):]
open(H+'build.mjs','w',encoding='utf8',newline='').write(s.replace('\n',nl))
