"""Xemesis: a round, smiling face under a pith helmet, and a camouflage uniform cut for a broad body.

His base paints differ from gear.py; assemble.mjs lists them (`OWN_KITS`) with the colour of the jacket itself, and how much
shorter he is drawn. The jacket's vertex colours are shares of its lightest green, so that a dye or the far team's orange
keeps the pattern.
"""
from mathutils import noise
import gear
import heads
import so10
from kit import *

LIGHT, GREEN, BROWN = lin(0x6cc08a), lin(0x2c6048), lin(0x5b3d2e)
DARK = tuple(v * .38 for v in GREEN)
CANVAS, SOLE = lin(0x5c7350), lin(0x2a5a44)
RED, GOLD, SNOW, HELMET, STRAP = lin(0xd2232a), lin(0xf2c230), lin(0xf4f2f8), lin(0x1d7a55), lin(0x4a3428)

STYLE = dict(
    jaw=1.0, chin=3.4, cheek=4.6, nose=7.2, eye=(28, 872.5, 14.2, 7.6, 5.6, .5), lash=.75, flick=0,
    iris=(0x1f1310, 0x4e3226), line=0x1b1516, brow=([(11, 889.4), (23, 893), (37, 894.2), (50, 888.4)], [3.0, 4.4, 3.6, .6]),
    mouth=([(-19, 836.4), (-10, 831.6), (0, 829.8), (10, 831.6), (19, 836.8)], 0x8a3f3a, 1.25),
    hair=(0x0f0d0f, 0x211d1f, 0x443c3e), fade=0x1c1718)


def pattern(p):
    """How far a point is inside a light, a dark and a brown patch; below zero is outside."""
    n = lambda k, dx: noise.noise(Vector((p.x * .015 * k + dx, p.y * .027 * k, p.z * .015 * k - dx)))
    return (LIGHT, n(1.7, 41.3) - .27), (DARK, n(1.35, 23.7) - .24), (BROWN, n(1, 7.1) - .07)


def camo(p):
    """The colour of the pattern at a point, with hard edges: the shop recolours the trousers by exact paint."""
    return next((c for c, inside in pattern(p) if inside > 0), GREEN)


def share(color):
    return tuple(c / l for c, l in zip(color, LIGHT))


def dyed(rows, k=1.):
    """Colours for a part of the jacket, optionally in a deeper tone."""
    def at(p):
        color = share(GREEN)
        for c, inside in reversed(pattern(p)):
            color = mix(color, share(c), smooth(-.045, .045, inside))
        return tuple(v * k for v in color)
    return [[at(Vector(p)) for p in r] for r in rows]


class Player(so10.Player):
    def skull(self, y, a):
        p = super().skull(y, a)
        full = 1 / .95 + .17 * math.exp(-((y - 838) / 24) ** 2)  # full cheeks and jaw, the usual forehead
        p.x *= full
        if cos(a) < 0:
            p.z *= 1 + .05 * math.exp(-((y - 836) / 20) ** 2)
        return p

    def features(self):
        super().features()
        for s in (1, -1):
            self.tint(*sorted((s * 24, s * 58)), 840, 864, lin(0xf08a6c), lambda x, y: .42 * math.exp(-((abs(x) - 41) / 8.5) ** 2 - ((y - 852) / 5.6) ** 2))

    def hair_xemesis(self):
        """Thick spiky hair that fits inside the helmet, with short sideburns."""
        self.crop([(0, 938), (18, 940), (32, 938), (44, 926), (53, 908), (62, 896), (72, 880), (80, 865), (87, 867), (95, 886), (108, 884),
                   (122, 868), (142, 856), (165, 849), (180, 847)], base=1.2, top=6.5, fade=20)
        self.nape([(936, 884, 9, 2.3, 15), (958, 906, 8, 2.5, 18)])
        for i, (z, xs) in enumerate([(-46, (-30, -10, 12, 32)), (-28, (-42, -21, 1, 22, 43)), (-10, (-47, -31, -11, 10, 30, 47)), (8, (-48, -28, -8, 12, 31, 48)), (26, (-46, -30, -12, 7, 25, 45)),
                                     (42, (-38, -22, -5, 12, 28, 40)), (55, (-31, -17, -3, 11, 25))]):
            for j, x in enumerate(xs):
                foot, lean = self.top(x, z, 1), Vector((x * .16 + wob(i * 7 + j, 5), 0, wob(i + j * 5, 5) + z * .06))
                h = 25 + wob(i * 3 + j, 4)
                self.lock([foot - Vector((0, 4, 0)), foot + Vector((0, h * .3, 0)) + lean * .2, foot + Vector((0, h * .65, 0)) + lean * .6, foot + Vector((0, h, 0)) + lean * 1.3], 8.5, 8.5, .3 * ((i + j) % 3 == 0), sides=6, steps=7, root=1)
        for i in range(len(self.hair.v)):  # nothing may poke through the helmet
            x, y, z = self.hair.v[i]
            if y > 905:
                q = math.sqrt((x / 90) ** 2 + ((z + 3) / 99) ** 2 + (max(0, y - 917) / 82) ** 2)
                if q > 1:
                    self.hair.v[i] = (x / q, 917 + (y - 917) / q if y > 917 else y, (z + 3) / q - 3)
        self.hat = self.helmet()

    def helmet(self):
        """Pith helmet: a deep dome with a sloping brim, a red star badge and a chin strap."""
        s, n = Shape(), 48
        deep, inside = tuple(v * .62 for v in HELMET), tuple(v * .3 for v in HELMET)
        def ring(y, rx, rz, dip=0.):
            return [Vector((rx * sin(2 * pi * j / n), y + dip * cos(2 * pi * j / n), rz * cos(2 * pi * j / n) - 3)) for j in range(n)]
        rows, cols = [], []
        for k in range(10):
            b = (k + .06) / 9.06 * pi / 2
            rows.append(ring(921 + 81 * cos(b), 93 * sin(b) ** .94, 102 * sin(b) ** .94))
            cols.append(HELMET)
        for y, rx, rz, dip, c in [(920, 94.5, 103.5, 0, deep), (919, 96, 105, 0, deep), (912, 96.8, 106, 0, deep), (911, 95.6, 104.8, 0, HELMET), (906, 106, 117, 2, HELMET), (900, 119, 132, 4, HELMET), (896, 126, 140, 5, HELMET),
                                  (893.6, 127, 141, 5, deep), (893.4, 125, 139, 5, inside), (899, 113, 126, 3, inside), (906, 99, 109, 0, inside), (914, 90.5, 99.5, 0, inside)]:
            rows.append(ring(y, rx, rz, dip))
            cols.append(c)
        s.grid(rows, [[c] * n for c in cols])
        s.lathe([[1000, 9, 9, 0, -3], [1003.5, 8.6, 8.6, 0, -3], [1005.5, 5, 5, 0, -3]], deep, 14)
        tree = s.tree()
        front = lambda x, y: Vector(tree.ray_cast(Vector((x, y, 300)), Vector((0, 0, -1)))[0])
        def disc(r, color, lift):
            s.grid([[front(q * r * sin(2 * pi * j / 20), 946 + q * r * cos(2 * pi * j / 20)) + Vector((0, .3, 1)) * lift for j in range(20)] for q in (.03, 1)], color, toward=heads.AHEAD)
        disc(12, GOLD, 1.0)
        disc(10.3, RED, 1.5)
        start = len(s.v)
        star = [(0, 0)] + [((7.6 if j % 2 == 0 else 3) * sin(pi * j / 5), (7.6 if j % 2 == 0 else 3) * cos(pi * j / 5)) for j in range(10)]
        s.v += [tuple(front(x, 946 + y) + Vector((0, .3, 1)) * 2.1) for x, y in star]
        s.c += [GOLD] * 11
        s.f += [(start, start + 1 + (j + 1) % 10, start + 1 + j) for j in range(10)]
        # Strap from the brim, down over the cheeks and under the chin.
        rows, line = [], []
        for i in range(29):
            u = -1 + 2 * i / 28
            a, y = (90 - 46 * (1 - abs(u)) ** .8) * pi / 180, 806.5 + 100 * abs(u) ** 1.5
            p = self.skull(y, math.copysign(a, u) if u else 0) if abs(u) > .12 else self.skull(806.5, u * 6)
            line.append(p + Vector((p.x, (y - 850) * .5, p.z - 10)).normalized() * 2.2)
        for i, p in enumerate(line):
            way = (line[min(28, i + 1)] - line[max(0, i - 1)]).normalized()
            out = Vector((p.x, (p.y - 850) * .5, p.z - 10)).normalized()
            out = (out - way * out.dot(way)).normalized()
            across = way.cross(out)
            rows.append([p + across * (2.4 * cos(2 * pi * j / 6)) + out * (1.1 * sin(2 * pi * j / 6)) for j in range(6)])
        s.grid(rows, STRAP)
        return s

    def export(self, collection, skin, face, hair):
        super().export(collection, skin, face, hair)
        shade([self.hat.build(self.name + '_Hat', collection, hair)], [self.hat], 16, .35, 1)


COAT = [[430, 115, 88], [433, 123, 96], [438, 126, 100], [470, 131, 111], [515, 134, 121], [560, 132, 121], [610, 126, 111], [655, 119, 96], [700, 116.5, 84], [735, 116, 76.5],
        [757, 106, 67], [771, 83, 57], [780, 57, 47], [784, 46, 42]]


def coat(y, a):
    """Jacket surface: a belly in front, flatter behind, soft folds at the sides."""
    w, d = spline(COAT, y)
    d *= 1 if cos(a) > 0 else .9
    fold = 1.6 * sin(4 * a + y * .05) * smooth(436, 460, y) * (1 - smooth(560, 640, y)) * abs(sin(a))
    return Vector(((w + fold) * sin(a), y, (d + fold) * cos(a)))


def jacket_parts():
    body, trim, n = Shape(), Shape(), 100
    levels = [430, 431, 433, 438, 446] + list(range(454, 750, 8)) + [752, 758, 764, 770, 776, 781, 784]
    rows = [[coat(y, 2 * pi * j / n) for j in range(n)] for y in levels]
    body.grid(rows, dyed(rows))
    tree, front = body.tree(), lambda x, y: ((x, y, 300), (0, 0, -1))
    def lay(x, y, lift):
        hit, normal, _, _ = tree.ray_cast(*(Vector(v) for v in front(x, y)))
        return hit + (normal if normal.z > 0 else -normal) * lift
    def patch(x0, x1, y0, y1, lift, k):
        """A sewn-on piece of the same cloth with darker edges."""
        nx, ny = max(3, round(abs(x1 - x0) / 6)), max(2, round(abs(y1 - y0) / 6))
        inner = [[lay(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, lift) for i in range(nx + 1)] for j in range(ny + 1)]
        shades = dyed(inner, k)
        for j, r in enumerate(shades):
            for i in range(nx + 1):
                if i in (0, nx) or j in (0, ny):
                    r[i] = tuple(v * .35 for v in share(GREEN))
        rim = lambda j: [lay(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, 0) for i in range(nx + 1)]
        body.grid([rim(0), *inner, rim(ny)], [shades[0], *shades, shades[-1]], wrap=False, toward=heads.AHEAD)
    for s in (1, -1):  # chest and waist pockets, each under a flap
        patch(s * 25, s * 71, 640, 690, .5, .9)
        patch(s * 23.5, s * 72.5, 684, 703, 1.1, 1)
        patch(s * 27, s * 82, 482, 545, .5, .9)
        patch(s * 25.5, s * 83.5, 538, 559, 1.1, 1)
    patch(-8, 8, 436, 752, .7, 1)  # placket
    for y in (712, 652, 592, 532, 472):
        trim.ribbon(tree, front, [(-2.6, y), (0, y), (2.6, y)], [2.2, 3.1, 2.2], CANVAS, 1.4, .6, 6)
    for s in (1, -1):
        half = gear.collar(tree, s)
        body.grid(half, dyed(half, .92), wrap=False, toward=Vector((0, 1, .6)))
    over = body.tree()
    for s in (1, -1):  # red tabs near the points of the collar
        trim.ribbon(over, front, [(s * 25.5, 773), (s * 30, 761), (s * 34.5, 749)], [6.2, 6.2, 6.2], RED, 1.0, .5, 10)
        trim.ribbon(over, front, [(s * 28, 766), (s * 32, 756)], [1.1, 1.1], GOLD, 1.9, .4, 4)
    trim.ribbon(over, front, [(-71, 713), (-48, 714), (-25, 714)], [4.6, 4.6, 4.6], SOLE, 1.0, .4, 12)  # name strip and badge
    trim.ribbon(over, front, [(-66, 713.4), (-48, 714), (-30, 714)], [1.2, 1.2, 1.2], SNOW, 1.8, .3, 12)
    trim.ribbon(over, front, [(32, 714), (48, 715), (64, 713)], [2.2, 5.6, 2.2], GOLD, 1.0, .5, 14)
    trim.ribbon(over, front, [(41, 714.6), (48, 715), (55, 714.2)], [2, 3.8, 2], RED, 1.8, .4, 8)
    trim.grid([[Vector((w * i / 4, 0, 0)) + lay(0, y, 2.6) - Vector((0, 0, .0016 * (w * i) ** 2 / 16)) for i in range(-4, 5)] for y, w in ((757, .5), (765, 6), (774, 11), (783.5, 15))],
              heads.SKIN, wrap=False, toward=Vector((0, .3, 1)))  # open at the throat
    return {'Torso_Jacket': body, 'Torso_Cloth': trim}


def tube(rows, n, squash=1.):
    return [[Vector((x + r * sin(2 * pi * j / n), y, z + r * squash * cos(2 * pi * j / n))) for j in range(n)] for y, r, x, z in rows]


def ball(at, r, degrees):
    return [(at[1] + r * sin(b * pi / 180), max(.6, r * cos(b * pi / 180)), at[0], at[2]) for b in degrees]


def sleeves():
    """His left sleeve in two parts that meet in a ball at the elbow; the cuff ends above the wristband."""
    elbow, arm, fore = (142, 603, -4), Shape(), Shape()
    rows = tube(ball(elbow, 37, (-88, -62, -38, -16)) + [(608, 37.4, 140.8, -3.8), (618, 38.4, 138.6, -3.4), (629, 39.6, 136.2, -2.8), (640, 40.8, 133.8, -2), (652, 42, 131.2, -1.4), (664, 43, 128.6, -.8), (676, 43.8, 125.6, 0), (688, 44, 122.4, 0),
                 (700, 44, 119, 0), (712, 43.8, 115.6, 0), (726, 43.6, 111, 0), (741, 42.8, 105.6, 0), (755, 39.4, 102, 0), (767, 32.6, 100, 0), (776, 24.6, 98.5, 0), (782, 13, 97, 0), (784, 2, 97, 0)], 34)
    arm.grid(rows, dyed(rows))
    arm.cap(len(arm.v) - 34, 34)
    rows = tube([(543.5, 27, 153, 11), (542.5, 32.4, 153.2, 11.2), (545, 33.6, 152.8, 10.6), (557, 33.8, 150.8, 6.8), (558.5, 35.6, 150.6, 6.4), (566, 37.6, 149, 4), (576, 38.2, 147, 1), (587, 37.8, 145, -1.6), (597, 37, 143, -3.4)]
                + ball(elbow, 36.6, (6, 28, 55, 88)), 34)
    shades = dyed(rows)
    for r in (0, 1, 4):
        shades[r] = [tuple(v * .5 for v in c) for c in shades[r]]
    fore.grid(rows, shades)
    return {'Arm_L_Jacket': arm, 'Forearm_L_Jacket': fore}


def trousers():
    """Seat and left leg. The leg meets the shin in a ball at the knee and ends above the socks."""
    knee, seat, leg, shin = (58, 240, 6), Shape(), Shape(), Shape()
    plain = lambda rows: [[camo(p) for p in r] for r in rows]
    n = 40
    rows = [[Vector((w * sin(2 * pi * j / n), y, d * cos(2 * pi * j / n))) for j in range(n)] for y, w, d in
            [(396, 3, 3), (399, 34, 30), (406, 66, 52), (416, 90, 68), (428, 104, 78), (441, 110, 83), (454, 110, 84), (468, 105, 80), (482, 92, 70), (494, 66, 50)]]
    seat.grid(rows, plain(rows))
    seat.cap(0, n, True)
    rows = tube(ball(knee, 49, (-88, -62, -38, -14)) + [(246, 49.3, 57.6, 5.6), (257, 50.2, 57.2, 5), (268, 51.6, 57, 4.2), (280, 53, 56.6, 3.4), (293, 54.4, 56.2, 2.6), (306, 55.6, 56, 2), (320, 56.8, 56, 1.4), (334, 57.8, 56, 1), (348, 58.4, 56, .6),
                 (362, 58.8, 56, .4), (376, 59, 55.6, 0), (390, 58.8, 55, 0), (404, 58, 54, 0), (420, 56, 52, 0), (438, 52, 50, 0), (456, 44, 48, 0), (472, 30, 46, 0), (480, 12, 45, 0)], 38, 1.06)
    leg.grid(rows, plain(rows))
    rows = tube([(121, 38, 61.6, -4.6), (119.5, 46, 61.6, -4.6), (122, 48.4, 61.6, -4.6), (129, 48.6, 61.4, -4.6), (131, 47.4, 61.4, -4.6), (140, 48.6, 61.2, -4.4), (150, 49.4, 61, -4), (161, 50, 60.6, -3.2), (172, 50.4, 60.2, -2), (184, 50.4, 59.8, -.6),
                 (196, 50.2, 59.4, 1), (208, 49.8, 59, 2.8), (220, 49.4, 58.5, 4.4), (232, 48.9, 58.2, 5.6)] + ball(knee, 48.6, (4, 26, 52, 88)), 36, 1.05)
    shin.grid(rows, plain(rows))
    return {'ShortsHip_Cloth': seat}, {'Leg_L_Cloth': leg, 'Shin_L_Cloth': shin}


def build(collection, cloth, jacket, skin, face, hair):
    """His parts, named Xemesis_*."""
    own = dict(UPPER=CANVAS, ACCENT=SOLE, HEEL=BROWN, FRAME=RED, FRAME2=GOLD)
    gear.build(collection('COL_Xemesis_Gear'), cloth, jacket, 'Xemesis_', jacket_parts(), sleeves(), own, trousers())
    heads.STYLES['Xemesis'] = STYLE
    Player('Xemesis').export(collection('COL_Xemesis'), skin, face, hair)
