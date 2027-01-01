exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'build.mjs',[
("shortsCut({ seed, hem: hemY, waist: .47 })); }","shortsCut({ seed, hem: hemY, waist: .47 })); pants = over(pants, { at: open.at, faces: bodyFaces.filter(({ c }) => c.every(([i]) => open.at[i][1] < .39 && open.at[i][1] > .29)) }, .0045, p => p[1] < .365); }"),
("letOut(fall(even, .540), shirtCut","letOut(fall(sheet(even, .50, .655), .540), shirtCut"),
("pants, .0036, p => p[1] < .56);\n    shirt.bind = eased(shirt, 10, i => sleeve(i) > .001 || shirt.at[i][1] > .60 && shirt.at[i][1] < .74);","pants, .0050, p => p[1] < .56);\n    shirt.bind = eased(shirt, 16, i => sleeve(i) > .001 || shirt.at[i][1] < .74);"),
("hung = fewer(hung, 7000, p => hem(p) > -.007);","hung = fewer(hung, 7600, p => hem(p) > -.007 || p[1] < .60 && p[1] > .46 && Math.abs(wave(p) - .002) < .017);"),
("hangs ? fewer(whole(pants), 4200) : whole(pants);","hangs ? fewer(whole(pants), 4600, p => outer(p) && stripe(p) < .010) : whole(pants);"),
("import { fall, finer,","import { sheet, fall, finer,"),
])
raw=open(H+'build.mjs',encoding='utf8',newline='').read(); nl='\r\n' if '\r\n' in raw else '\n'; s=raw.replace('\r\n','\n')
# definitions have to come before their first use
a="const wave = p => p[1] - (.514 + .021 * Math.sin(Math.atan2(p[0], p[2]) + .5)); "; assert s.count(a)==1; s=s.replace(a,""); t="  const hem = p => .0085"; assert s.count(t)==1; s=s.replace(t,"  "+a.strip()+"\n"+t)
a="const stripe = p => Math.abs(p[7] + .002) - .0125, outer = p => !look.trousers && Math.abs(p[6]) > .060, "; assert s.count(a)==1; s=s.replace(a,"const "); t="  let legs = hangs ?"; s=s.replace(t,"  "+a.rstrip(', ')+";\n"+t)
open(H+'build.mjs','w',encoding='utf8',newline='').write(s.replace('\n',nl))
