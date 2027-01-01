exec(open('work/3d/outfit-02/edit1.py',encoding='utf8').read().split("H='scripts")[0]); H='scripts/characters/human/'
edit(H+'tailor.mjs',[
("export function sheet(piece, low, high) {","export function sheet(piece, low, high, body) {"),
("torso = i => used.has(i) && abs(piece.at[i][0]) < .125;","torso = i => used.has(i) && body(i);"),
("export function fall(piece, from) {","export function fall(piece, from, body) {"),
("deep = piece.at.filter(p => p[1] > from - .012 && p[1] < from + .012)","deep = piece.at.filter((p, i) => body(i) && p[1] > from - .012 && p[1] < from + .012)"),
("piece.at.map(p => { if (p[1] >= from) return p; const r = hypot","piece.at.map((p, i) => { if (p[1] >= from || !body(i)) return p; const r = hypot"),
("export function level(piece, loop, y, from) {","export function level(piece, loop, y, from, body) {"),
("if (p[1] >= from) return p; const h = height","if (p[1] >= from || !body(i)) return p; const h = height"),
("return { ...piece, at: piece.at.map(p => {\n    if (!where(p)) return p;","return { ...piece, at: piece.at.map((p, i) => {\n    if (!where(p, i)) return p;"),
("s(3 + side))) * .0026","s(3 + side))) * .0020"),
("round the body: the creases","round the body: the creases"),
("/** Between heights `low`","/** `body(i)` tells the shirt's body from its sleeves, here and below. Between heights `low`"),
])
edit(H+'build.mjs',[
("hemOf = openings(even)","trunk = i => sleeve(i) < .3, hemOf = openings(even)"),
("sheet(even, .50, .655), .540)","sheet(even, .50, .655, trunk), .540, trunk)"),
("hemOf, tail, .60), pants, .0050, p => p[1] < .56)","hemOf, tail, .60, trunk), pants, .0050, (p, i) => p[1] < .56 && trunk(i))"),
("const sleek = iron(pants, 8)","const sleek = iron(pants, 30)"),
("(p[1] - .47) / .035)","(p[1] - .47) / .055)"),
])
