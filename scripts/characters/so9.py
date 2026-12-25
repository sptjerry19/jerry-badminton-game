"""Number 9: his head and his own crimson kit fading to plum, on the same body, joints and patterns as the others.

His base paints differ from gear.py; assemble.mjs lists them (`OWN_KITS`) with the colour of the shirt itself.
"""
import gear
import heads
import so10
from kit import *

CRIMSON, PLUM, SNOW = lin(0xe23a63), lin(0x2a1a22), lin(0xf4f2f8)
SIDE, SIDE_EDGE = lin(0x4a2436), lin(0x5a2a3a)
FADED = (.075, .1, .12)  # what is left of the shirt's crimson in its dark parts

STYLE = dict(
    jaw=1.03, chin=5.0, cheek=1.4, nose=7.0, eye=(28.5, 872, 14.8, 8.6, 6.6, .9), lash=.75, flick=0,
    iris=(0x1d1210, 0x4a3024), line=0x1c1516, brow=([(12, 888.6), (24, 892.4), (38, 894), (51, 888.2)], [2.3, 3.6, 2.8, .4]),
    mouth=([(-16.5, 831), (-8, 831.2), (0, 830), (8, 831.2), (16.5, 831.4)], 0x5e2a28, 1.0),
    hair=(0x0f0d0e, 0x211c1d, 0x453b3a), fade=0x54423a)


class Player(so10.Player):
    def features(self):
        super().features()
        # A mole on his left cheek, level with the mouth.
        self.stroke([(30.4, 832.6), (31.6, 832.6), (32.8, 832.6)], [.5, 1.2, .5], lin(0x3a211d), .3, .6, 6)

    def hair_so9(self):
        """Slicked back over faded sides."""
        self.crop([(0, 946), (20, 947), (33, 944), (45, 929), (54, 909), (63, 893), (72, 880), (80, 867), (87, 868), (95, 886), (108, 886),
                   (122, 870), (142, 858), (165, 850), (180, 848)], base=1.0, top=6.5, fade=46)
        self.nape([(948, 896, 8, 2.0, 17), (962, 918, 7, 2.2, 19)])
        for s in (1, -1):  # upper sides, brushed straight back
            for i in range(3):
                line = []
                for t in (0, .35, .7, 1):
                    zz, yy = 44 - i * 26 - 64 * t, 943 + i - 9 * t
                    line.append(self.skull(yy, math.atan2(s * 70, zz)) + Vector((s, .5, 0)).normalized() * (3 + 5 * sin(t * pi) + 2 * t))
                self.lock(line, 14, 4, .12 * (i == 1), root=.3, lean=.1)
        for i in range(9):  # from the hairline over the top to the back, close together so that no cap shows
            x = -46 + i * 92 / 8
            h = 19 - 9 * (abs(x) / 46) ** 2
            root = self.skull(946 - 8 * (abs(x) / 44) ** 3, math.atan2(x, 64))
            self.lock([(root.x, root.y - 2, root.z - 3), (root.x + 1, root.y + h * .75, root.z + 3), self.top(x + 2, 40, 11), self.top(x + 3, 14, 11.5),
                       self.top(x * .97 + 3, -14, 10.5), self.top(x * .9 + 2, -42, 9), self.top(x * .75 + 1, -64, 4)],
                      15, 6.5, .3 * (i % 3 == 1), steps=20, root=.85, lean=.1, blunt=.2)
        for x, h in ((-22, 24), (-4, 26), (13, 26), (29, 21)):  # combed strands
            root = self.skull(946, math.atan2(x, 64))
            self.lock([(root.x, root.y + 5, root.z), (root.x + 1, root.y + h * .95, root.z - 3), (root.x + 2, root.y + h * 1.16, root.z - 22), (root.x + 2, root.y + h * 1.0, root.z - 52)],
                      3.4, 2.6, .55, sides=6, root=.6)


def fade(x, y):
    """How much of the crimson is left: most down the middle, a little wider at the hem."""
    return 1 - smooth(14, 104 + 8 * (1 - smooth(480, 600, y)), abs(x + 2))


# Strokes of the name on his back, in millimetres to the right and up: points, width, closed.
def _o(cx=4.0):
    return [(cx + 2.7 * sin(2 * pi * j / 16), 5.5 + 4 * cos(2 * pi * j / 16)) for j in range(16)]


NAME = [
    (10.2, [([(1.5, 0), (1.5, 17)], 3, False), ([(1.5, 15.5), (5.2, 15.5), (7, 13.8), (7, 10.8), (5.2, 9), (1.5, 9)], 3, False), ([(4.3, 9), (7.6, 0)], 3, False)]),  # R
    (9.0, [(_o(), 2.9, True)]),  # o
    (10.8, [([(1.5, 0), (1.5, 17)], 3, False), ([(1.6, 16.4), (7.6, .6)], 3, False), ([(7.7, 0), (7.7, 17)], 3, False)]),  # N
    (9.6, [(_o(3.9), 2.9, True), ([(6.9, 0), (6.9, 11)], 2.8, False)]),  # a
    (5.4, [([(1.5, 0), (1.5, 17)], 3, False)]),  # l
    (10.8, [([(1.8, 0), (1.8, 17)], 3, False), ([(1.8, 15.5), (4.8, 15.5), (7.6, 12.6), (7.6, 4.4), (4.8, 1.5), (1.8, 1.5)], 3, False), ([(-.6, 8.5), (4.6, 8.5)], 2.4, False)]),  # D with a bar
    (8.0, [(_o(), 2.9, True), ([(1.4, 12.4), (4, 15.6), (6.6, 12.4)], 1.8, False), ([(2.8, -3.6), (5.2, -3.6)], 2.4, False)]),  # o with a circumflex and a dot below
]


def jersey():
    parts = gear.torso()
    body = parts['Torso_Jacket']
    body.c = [mix(FADED, (1, 1, 1), fade(x, y)) for x, y, z in body.v]
    tree, trim = body.tree(), Shape()
    ring = [(780, 1.10), (781, 1.17), (785, 1.18), (789, 1.10), (790.5, 1.02), (789, .95)]
    trim.lathe([[y, 44 * k, 40.5 * k] for y, k in ring], CRIMSON, 36, close=False)
    trim.lathe([[789, 41.8, 38.5], [780, 40.5, 37]], PLUM, 36, close=False)
    trim.f[-36:] = [f[::-1] for f in trim.f[-36:]]

    def stroke(points, width, closed=False, shift=0., lift=1.1):
        """A flat line of even width on the back; `shift` moves it sideways, for double lines."""
        fine = []
        ends = list(zip(points, points[1:] + points[:1] if closed else points[1:]))
        for (xa, ya), (xb, yb) in ends:
            n = max(1, math.ceil(math.hypot(xb - xa, yb - ya) / 6))
            fine += [(xa + (xb - xa) * i / n, ya + (yb - ya) * i / n) for i in range(n)]
        fine.append(points[0] if closed else points[-1])
        rows, last = [], len(fine) - 1
        for i, (x, y) in enumerate(fine):
            a = fine[i - 1] if i else fine[-2] if closed else None
            b = fine[i + 1] if i < last else fine[1] if closed else None
            ways = [Vector((q[0] - p[0], q[1] - p[1], 0)).normalized() for p, q in ((a, (x, y)), ((x, y), b)) if p and q]
            way = sum(ways, Vector()).normalized()
            k = 1 / max(.6, way.dot(ways[0]))  # keep the width through a corner
            row = []
            for side in (-.5, 0, .5):
                d = (shift + side * width) * k
                hit, n, _, _ = tree.ray_cast(Vector((x + way.y * d, y - way.x * d, -300)), Vector((0, 0, 1)))
                row.append(hit + (n if n.z < 0 else -n) * lift)
            rows.append(row)
        trim.grid(rows, SNOW, wrap=False, toward=Vector((0, 0, -1)))

    # Seen from behind, his left (+x) comes first.
    scale, u = 1.62, sum(w for w, _ in NAME) * 1.62 / 2
    for w, strokes in NAME:
        for i, (points, width, closed) in enumerate(strokes):
            stroke([(u - x * scale, 712 + y * scale) for x, y in points], width * scale, closed, lift=1.0 + .12 * i)
        u -= w * scale
    # The 9 is drawn with double lines.
    loop = [(23 * sin(2 * pi * j / 36), 664 + 29 * cos(2 * pi * j / 36)) for j in range(36)]
    tail = [(-23, 661), (-22.4, 644), (-19.5, 625), (-14, 602), (-6.5, 576)]
    for shift in (-5.4, 5.4):
        stroke(loop, 6.2, True, shift)
        stroke(tail, 6.2, False, shift, 1.2)
    return {'Torso_Jacket': body, 'Torso_Cloth': trim}


def sleeve():
    parts = gear.sleeve()
    body, trim = parts['Arm_L_Jacket'], Shape()
    body.c = [FADED] * len(body.v)
    trim.lathe([[y, r, r, x, 0] for y, r, x in [(664.5, 33, 129), (663, 39.5, 129.2), (664.5, 41.4, 128.8), (671, 41.7, 127.4), (672, 40.6, 127.2)]], PLUM, 26, close=False)
    trim.ribbon(body.tree(), lambda z, y: ((300, y, z), (-1, 0, 0)), [(-12, 682), (0, 682), (12, 682)], [1.7, 1.7, 1.7], SNOW, .7, .3, 8)  # the small print at the cuff
    return {'Arm_L_Jacket': body, 'Arm_L_Cloth': trim}


def build(collection, cloth, jacket, skin, face, hair):
    """His parts, named So9_*."""
    own = dict(SHORTS=PLUM, SIDE=SIDE, SIDE_EDGE=SIDE_EDGE, ACCENT=CRIMSON, HEEL=PLUM, FRAME=SNOW, FRAME2=CRIMSON)
    gear.build(collection('COL_So9_Gear'), cloth, jacket, 'So9_', jersey(), sleeve(), own)
    heads.STYLES['So9'] = STYLE
    Player('So9').export(collection('COL_So9'), skin, face, hair)
