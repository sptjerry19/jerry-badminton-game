import re
def edit(p, pairs):
    raw=open(p,encoding='utf8',newline='').read(); crlf='\r\n' in raw; s=raw.replace('\r\n','\n')
    for a,b in pairs:
        assert s.count(a)==1,(p,s.count(a),a[:80]); s=s.replace(a,b)
    open(p,'w',encoding='utf8',newline='').write(s.replace('\n','\r\n') if crlf else s)
H='scripts/characters/human/'
edit(H+'racket.mjs',[
("// A racket of real build on the reach the game plays with: the face keeps its centre (0, .365, 0) and outline.","// A racket of real size on court: 69 cm long, face 21 by 26 cm. Its face keeps the centre (0, .365, 0), where the game meets the shuttle."),
("W = .0831, H = .1031, N = 72","W = .0704, H = .0885, BUTT = -.034, N = 72"),
("(((y + .078) / .0155","(((y - BUTT) / .0155"),
("(y < -.066 ? 1 + (-.066 - y) * 14 : 1)","(y < BUTT + .016 ? 1 + (BUTT + .016 - y) * 12 : 1)"),
("round(.246, .0026), round(.252, .0044, 10, .8), round(.2625, .0058, 10, .7)]","round(.260, .0026), round(.266, .0042, 10, .8), round(CY - H + .0006, .0054, 10, .7)]"),
("lap(-.078 + i / 60 * .144)","lap(BUTT + .0055 + i / 60 * (.0605 - BUTT))"),
("[round(-.0835, .0001, 16), round(-.0835, .0118, 16), round(-.078, .0132, 16), round(-.070, .0098, 16)]","[round(BUTT, .0001, 16), round(BUTT, .0112, 16), round(BUTT + .0050, .0126, 16), round(BUTT + .0125, .0098, 16)]"),
("(i - 10.5) * .00685","(i - 10.5) * .0058"),("(i - 11) * .0081","(i - 11) * .00695"),
])
s=open(H+'tailor.mjs',encoding='utf8').read().replace('export function press(','export function iron(')
s=s.replace("const mixed = (body, sleeve, ease) => body + (1 - body) * sleeve / ease;\n","")
s=s.replace("return ease * mixed(body, .0036, ease) + body * (waves + fan) + sleeve * .0010;","return ease * body + .0036 * (1 - body) + body * (waves + fan);")
s+='''/** The open edges of a garment, each as its points and pairs of neighbours. */
export function openings({ at, faces }) {
  const uses = new Map(), up = new Map(), find = i => { while (up.has(i) && up.get(i) !== i) i = up.get(i); return i; }, loops = new Map();
  for (const { c } of faces) c.forEach(([a], i) => { const b = c[(i + 1) % 3][0], key = min(a, b) + '_' + max(a, b); uses.set(key, (uses.get(key) ?? 0) + 1); });
  const pairs = [...uses].filter(([, n]) => n === 1).map(([k]) => k.split('_').map(Number));
  for (const [a, b] of pairs) { const x = find(a), y = find(b); up.set(x, x); up.set(y, y); up.set(x, y); }
  for (const e of pairs) { const r = find(e[0]); (loops.get(r) ?? loops.set(r, []).get(r)).push(e); }
  return [...loops.values()].map(pairs => { const pts = [...new Set(pairs.flat())].map(i => at[i]), mid = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length); return { pairs, mid }; });
}
/** Let the lower edge `loop` fall level at height `y`; the cloth below `from` stretches with it, so the pattern on it stays whole. */
export function level(piece, loop, y, from) {
  const turn = p => atan2(p[0], p[2]), rim = [...new Set(loop.pairs.flat())].map(i => [turn(piece.at[i]), piece.at[i][1]]).sort((a, b) => a[0] - b[0]), ids = new Set(loop.pairs.flat());
  const height = a => { let i = rim.findIndex(r => r[0] >= a); const n = rim.length, hi = rim[i < 0 ? 0 : i], lo = rim[i <= 0 ? n - 1 : i - 1], span = (hi[0] - lo[0] + 2 * Math.PI) % (2 * Math.PI) || 1; return lo[1] + (hi[1] - lo[1]) * ((a - lo[0] + 2 * Math.PI) % (2 * Math.PI)) / span; };
  return { ...piece, at: piece.at.map((p, i) => { if (ids.has(i)) return [p[0], y, p[2]]; if (p[1] >= from) return p; const h = height(turn(p)); return [p[0], max(y, from - (from - p[1]) / (from - h) * (from - y)), p[2]]; }) };
}
'''
open(H+'tailor.mjs','w',encoding='utf8',newline='').write(s)
edit(H+'build.mjs',[
("import { drape, finer, ground } from './drape.mjs';\n",""),
("import { racket } from './racket.mjs';\n","import { racket } from './racket.mjs';\nimport { finer, iron, letOut, level, openings, over, shirtCut, shortsCut, turnedIn } from './tailor.mjs';\n"),
("  // Shirt. A garment cut close hangs off the body a little, more towards the hem.\n","  // Clothes: the close garments of the pack, let out to a sports cut. `hangs` are the ones the players wear.\n"),
("hangs = !camo && !look.plain, skinAll = { at: open.at, faces: bodyFaces };","hangs = !camo && !look.plain, seed = Object.keys(LOOKS).indexOf(id) + 1;"),
("pants = drape({ ...f, faces: f.faces.filter(({ c }) => c.some(([i]) => f.at[i][1] > hemY - .02)) }, ground(skinAll), { loose: .10, drop: .16, bend: .2, held: p => p[1] > .488 }); }",
 "pants = letOut(iron({ ...f, faces: f.faces.filter(({ c }) => c.some(([i]) => f.at[i][1] > hemY - .02)) }, 6), shortsCut({ seed, hem: hemY, waist: .47 })); }"),
])
raw=open(H+'build.mjs',encoding='utf8',newline='').read(); crlf='\r\n' in raw; s=raw.replace('\r\n','\n')
i=s.index("  const collar = p => p[1] > .775"); j=s.index("  // A raised thigh pushes")
s=s[:i]+'''  let shirt = rough;
  if (hangs) {
    const even = iron(finer(rough), 10), sleeve = i => even.bind[i].reduce((t, w, b) => /^(arm|fore|twist|hand)/.test(BONES[b]) ? t + w : t, 0), hemOf = openings(even).sort((a, b) => a.mid[1] - b.mid[1])[0];
    shirt = over(level(letOut(even, shirtCut({ seed, arm: sleeve })), hemOf, look.top.startsWith('female') ? .476 : .456, .60), pants, .0032, p => p[1] < .56);
  }
'''+s[j:]
i=s.index("  // Where the sleeve leaves the body a tight fold"); j=s.index("  let hung = whole(shirt);")
s=s[:i]+s[j:]
i=s.index("  const edge = new Map(); for (const { c } of shirt.faces)"); j=s.index("  const near = (p, [a, b])")
s=s[:i]+'''  // Trim runs round the collar and the ends of the sleeves.
  const ends = openings(shirt).filter(({ mid }) => mid[1] > .775 || Math.abs(mid[0]) > .10), rim = ends.flatMap(({ pairs }) => pairs.map(e => e.map(i => shirt.at[i])));
'''+s[j:]
open(H+'build.mjs','w',encoding='utf8',newline='').write(s.replace('\n','\r\n') if crlf else s)
