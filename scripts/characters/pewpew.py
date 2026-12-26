"""PewPew: his head with thin wire glasses, and a camel knitted jumper with long sleeves over a white shirt collar.

His base paints differ from gear.py; assemble.mjs lists them (`OWN_KITS`) with the colour of the jumper itself.
"""
import gear
import heads
import so10
from kit import *

CHARCOAL, CAMEL, CREAM, SNOW = lin(0x2a2f3c), lin(0x9c7552), lin(0xf0dfc6), lin(0xf4f2f8)
STEEL = lin(0xa39d95)

STYLE = dict(
    jaw=1.0, chin=5.0, cheek=1.6, nose=7.0, eye=(28.5, 871.5, 14.6, 8.4, 6.2, 1.0), lash=.75, flick=0,
    iris=(0x1f1310, 0x54362a), line=0x1b1516, brow=([(12, 890.8), (24, 893.4), (38, 894.6), (51, 889)], [2.6, 3.8, 3.1, .5]),
    mouth=([(-16.5, 833), (-8, 831), (0, 830), (8, 831), (16.5, 833.4)], 0x7a3a36, 1.1),
    hair=(0x100e10, 0x231e20, 0x4a4040), fade=0x2f2624)


class Player(so10.Player):
    def features(self):
        super().features()
        self.stubble()
        self.glasses()

    def stubble(self):
        """A faint moustache and chin patch that fade into the skin."""
        shadow = lin(0x8a6450)
        # Thinner in the groove under the nose, following the lip down at the corners.
        self.tint(-23, 23, 833.4, 847, shadow, lambda x, y: .62 * math.exp(-((y - 840.4 + .012 * x * x) / 3.0) ** 2) * (1 - smooth(13, 22, abs(x))) * (.55 + .45 * smooth(0, 5, abs(x))))
        self.tint(-14, 14, 807, 823, shadow, lambda x, y: .5 * math.exp(-((y - 815.5) / 3.6) ** 2) * (1 - smooth(5, 13, abs(x))))

    def glasses(self):
        """Round wire frames with a straight bar over the bridge."""
        cx, cy, rx, ry = 28.5, 868.8, 20.2, 17.6
        def rim(a):
            c, s = cos(a), sin(a)
            return cx + rx * math.copysign(abs(c) ** .9, c), cy + ry * math.copysign(abs(s) ** .9, s)
        bow = lambda x: -.0045 * x * x  # the frame wraps a little around the face
        ring = [rim(2 * pi * i / 32) for i in range(32)]
        z0 = max(self.on_face(x, y).z - bow(x) for x, y in ring) + 2.6
        at = lambda x, y, out=0: Vector((x, y, z0 + bow(x) + out))
        for s in (1, -1):
            self.wire([at(s * x, y) for x, y in ring], 1.75, STEEL, True)
            hinge = at(s * (cx + rx), cy + 6)
            side = [hinge]
            for i in range(9):
                a, y = (54 + 48 * i / 8) * pi / 180, 875.5 - .3 * i
                p = self.skull(y, s * a)
                side.append(p + Vector((p.x, 0, p.z)).normalized() * 3.4)
            self.wire(side, 1.75, STEEL)
            self.wire([at(s * 9.4, 863), at(s * 8.6, 861, -2.5), at(s * 7.6, 858.5, -3.6)], 1.1, STEEL)  # nose pads
        self.wire([at(x, 884.2 + .6 * cos(x / 14 * pi / 2)) for x in (-19, -14, -7, 0, 7, 14, 19)], 1.5, STEEL)
        self.wire([at(x, 872.5 + 3.2 * cos(x / 8.6 * pi / 2), .8) for x in (-8.6, -6, -3, 0, 3, 6, 8.6)], 1.5, STEEL)

    def hair_pewpew(self):
        """Full on top, swept up and over to his right with loose ends; short sides."""
        self.crop([(0, 944), (18, 946), (32, 943), (44, 929), (53, 910), (62, 897), (72, 882), (80, 867), (87, 868), (95, 886), (108, 885),
                   (122, 869), (142, 856), (165, 849), (180, 847)], base=1.2, top=6.5, fade=30)
        self.nape([(938, 885, 9, 2.3, 15), (958, 908, 8, 2.5, 18)])
        for s in (1, -1):  # upper sides, brushed back
            for i in range(4):
                line = []
                for t in (0, .35, .7, 1):
                    zz, yy = 46 - i * 24 - 50 * t, 941 + i * 2 - 10 * t
                    line.append(self.skull(yy, math.atan2(s * 70, zz)) + Vector((s, .5, 0)).normalized() * (2.5 + 5 * sin(t * pi) + 2.5 * t))
                self.lock(line, 13, 3, .1 * (i == 1), root=.3, blunt=.1)
        for i, z in enumerate((-56, -41, -26, -11, 4, 18)):  # combed over to his right, back rows first; the ends lift off
            x0, up = 47 + 3 * wob(i), 4 * smooth(-60, 10, z)
            self.lock([self.top(x0, z + 5, 3), self.top(x0 - 22, z + 5, 9 + up), self.top(-3, z + 2, 12 + up), self.top(-28, z - 3, 13 + up), self.top(-47, z - 9 + wob(i, 5), 15 + up)],
                      14, 6, .3 * (i % 3 == 1), steps=12, root=.5, lean=.2)
        for i, (x, h, light) in enumerate([(41, 9, 0), (31, 14, .2), (21, 18, 0), (11, 19, .3), (1, 22, .05), (-9, 20, .3), (-19, 22, .1), (-28, 17, .3), (-37, 13, 0)]):  # front, standing up and falling to his right
            root = self.skull(945 - 8 * (abs(x) / 44) ** 3, math.atan2(x, 64))
            self.lock([(root.x + 2, root.y - 3, root.z - 4), (root.x + 1, root.y + h * .65, root.z + 1), (root.x - 4, root.y + h * 1.2, root.z - 5),
                       (root.x - 12, root.y + h * 1.65 + wob(i, 2), root.z - 13), (root.x - 22, root.y + h * 1.9 + wob(i, 4), root.z - 21)], 12, 6.5, light, steps=13, root=.9, lean=.3)
        for x, z, w in ((22, 46, 4.5), (4, 48, 5), (-14, 44, 4.5), (-30, 30, 5), (12, 22, 4.5), (-22, 8, 5)):  # loose ends
            foot = self.top(x, z, 13)
            self.lock([foot, foot + Vector((-5, 9, 1)), foot + Vector((-14, 15, -4)), foot + Vector((-25, 15, -10))], w, 4, .5, sides=6, root=.7)


def knit(p, j):
    """Soft ribs and the flecked wool of the jumper, as shades of its colour."""
    fleck = sin(p.x * 1.7 + p.y * 2.3) * sin(p.y * .9 - p.z * 1.9 + 1)
    k = (1 if j % 2 else .84) * (1 + .09 * fleck)
    return (k, k, k)


def ribbed(shape, rows, n):
    """Skin rows of n points, pushed in at every second column."""
    shape.grid(rows, [[knit(p, j) for j, p in enumerate(r)] for r in rows])


def neckline(a):
    """Height of the round neck at angle a: lower in front, where the shirt shows."""
    return 780 - 25 * max(0, cos(a)) ** 1.6


def jumper():
    body, trim, n = Shape(), Shape(), 104
    base = Shape()
    levels = [473, 475, 478, 484, 490, 494, 497, 503, 514, 526, 540, 555, 572, 590, 610, 635, 660, 685, 710, 730, 744, 755, 763, 770, 776, 781, 784]
    def point(y, j):
        a = 2 * pi * j / n
        p = gear.shirt(y, a)
        band = 1 - smooth(493, 497, y)  # the welt pulls in and the wool blouses over it
        out = 2.6 * smooth(494, 512, y) * (1 - smooth(560, 660, y)) - .6 * band - (.9 if band > .5 else .35) * (j % 2 == 0)
        return p + Vector((sin(a), 0, cos(a))) * out
    ribbed(body, [[point(y, j) for j in range(n)] for y in levels], n)
    tree = body.tree()
    def lay(a, y, lift):
        start, ray = gear.outward(a, y)
        hit, normal, _, _ = tree.ray_cast(Vector(start), Vector(ray))
        return hit + (normal if normal.dot(ray) < 0 else -normal) * lift
    # Rolled neck rib.
    m, rows = 64, []
    for k in range(7):
        b = pi * k / 6
        rows.append([lay(2 * pi * j / m, neckline(2 * pi * j / m) + (1.6 + 3.2 * max(0, cos(2 * pi * j / m))) * cos(b), .3 + 3.8 * sin(b) - .5 * (j % 2)) for j in range(m)])
    ribbed(body, rows, m)
    # White shirt inside the neck, open at the throat.
    front, white = [(-62 + 124 * i / 30) * pi / 180 for i in range(31)], []
    for t in (0, .33, .66, 1):
        white.append([lay(a, neckline(a) + (783.5 - neckline(a)) * t, .8) for a in front])
    trim.grid(white, SNOW, wrap=False, toward=Vector((0, .3, 1)))
    throat = []
    for t in (0, .3, .6, 1):
        y, w = 763 + 20.5 * t, .5 + 13 * t
        throat.append([lay(math.atan2(x, 46), y, 2.6) for x in [w * i / 4 for i in range(-4, 5)]])
    trim.grid(throat, heads.SKIN, wrap=False, toward=Vector((0, .3, 1)))
    tree, shades = body.tree(), [mix(SNOW, (0, 0, 0), .5), *[SNOW] * 8, mix(SNOW, (0, 0, 0), .3), mix(SNOW, (0, 0, 0), .5)]
    for side in (1, -1):
        trim.grid(gear.collar(tree, side), [shades] * 25, wrap=False, toward=Vector((0, 1, .6)))
    return {'Torso_Jacket': body, 'Torso_Cloth': trim}


def sleeves():
    """His left sleeve in two parts that meet in a ball at the elbow; it ends above the wristband."""
    n, arm, fore = 44, Shape(), Shape()
    elbow = Vector((142, 603, -4))
    def tube(rows):
        out = []
        for y, r, x, z, dip in rows:
            out.append([Vector((x + (r - dip * (j % 2)) * sin(2 * pi * j / n), y, z + (r - dip * (j % 2)) * cos(2 * pi * j / n))) for j in range(n)])
        return out
    ball = lambda r, lows: [(elbow.y + r * sin(b), max(.6, r * cos(b)), elbow.x, elbow.z, .3) for b in [k * pi / 180 for k in lows]]
    ribbed(arm, tube(ball(33, (-88, -65, -40, -18)) + [(604, 33.2, 141.6, -4, .5), (622, 34.4, 138, -3.4, .5), (645, 37, 132.6, -2, .5), (668, 39.6, 127.6, -.8, .5), (684, 41, 124, 0, .5),
                              (700, 41.4, 119.5, 0, .5), (720, 41.8, 112.5, 0, .5), (741, 41.6, 105, 0, .5), (755, 38.4, 102, 0, .5), (767, 31.8, 100, 0, .4), (776, 24.2, 98.5, 0, .3), (782, 13, 97, 0, .2), (784, 2, 97, 0, 0)]), n)
    arm.cap(len(arm.v) - n, n)
    ribbed(fore, tube([(543.5, 26, 153, 11, 0), (542.5, 29.6, 153.2, 11.2, .8), (544, 31.2, 153, 10.8, 1), (550, 31.4, 152, 9, 1), (556, 31.2, 151, 7, 1), (558, 32.6, 150.6, 6.4, .5), (563, 34.6, 149.6, 4.8, .5),
                       (572, 35, 147.8, 2, .5), (584, 34.4, 145.4, -1, .5), (596, 33.4, 143, -3.2, .5)] + ball(32.6, (8, 30, 55, 88))), n)
    return {'Arm_L_Jacket': arm, 'Forearm_L_Jacket': fore}


def build(collection, cloth, jacket, skin, face, hair):
    """His parts, named PewPew_*."""
    own = dict(SHORTS=CHARCOAL, SIDE=CAMEL, SIDE_EDGE=CREAM, ACCENT=CAMEL, HEEL=CHARCOAL, FRAME=CREAM, FRAME2=CAMEL)
    gear.build(collection('COL_PewPew_Gear'), cloth, jacket, 'PewPew_', jumper(), sleeves(), own)
    heads.STYLES['PewPew'] = STYLE
    Player('PewPew').export(collection('COL_PewPew'), skin, face, hair)
