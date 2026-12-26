"""The starter outfit and racket, shaped after the pictures in the shop (public/ui/items.webp).

Each area has a base paint of its own, listed in src/wardrobe/GearPaint.ts. The wardrobe finds an area by that
paint and gives it the colour of the item worn, so the two lists must match (tests/GearPaint.test.ts checks).
"""
from kit import *

TRIM, TICK, INNER = lin(0xf4f9ff), lin(0xf6f0ff), lin(0x0c3a94)
PRINT, PRINT2 = lin(0xfffbf2), lin(0xff822d)
SHORTS, SIDE, SIDE_EDGE = lin(0x22306b), lin(0xff8a1e), lin(0xecf4ff)
UPPER, ACCENT, HEEL = lin(0xe9ecff), lin(0x1c55d8), lin(0xff7a1c)
FRAME, FRAME2, GRIP = lin(0xf4611c), lin(0x2b3550), lin(0x2a2428)
CLOTH = (1, 1, 1)

SHIRT = [[473, 90, 61], [476, 97.5, 69], [482, 99, 71], [492, 97.5, 69.5], [512, 93, 66], [540, 89, 63], [570, 87.5, 62.5], [604, 90, 65],
         [645, 100, 69], [693, 109.5, 74], [735, 112, 70.5], [757, 104, 64], [771, 82, 56], [780, 56, 47], [784, 46, 42]]


def shirt(y, a):
    """Shirt surface at height y and angle a, with a few soft folds at the waist."""
    w, d = spline(SHIRT, y)
    fold = 1.5 * sin(3 * a + y * .055) * smooth(478, 505, y) * (1 - smooth(560, 640, y))
    fold += 1.1 * sin(5 * a - y * .04 + 1) * (1 - smooth(500, 560, y)) * smooth(474, 480, y)
    return Vector(((w + fold) * sin(a), y, (d + fold) * cos(a)))


def outward(a, y):
    """A ray that reaches the shirt from outside."""
    return (300 * sin(a), y, 300 * cos(a)), (-sin(a), 0, -cos(a))


def torso():
    body, trim = Shape(), Shape()
    rows = [473, 474.5, 476, 479, 482, 487, 494, 503, 514, 526, 540, 555, 572, 590, 610, 635, 660, 685, 710, 730, 744, 755, 763, 770, 776, 781, 784]
    n = 52
    body.grid([[shirt(y, 2 * pi * j / n) for j in range(n)] for y in rows], CLOTH)
    tree = body.tree()
    # Ribbed white collar standing on the neckline, darker inside.
    ring = [(780, 1.10), (781, 1.17), (785, 1.19), (790, 1.12), (792.5, 1.02), (791, .95)]
    trim.lathe([[y, 44 * k, 40.5 * k] for y, k in ring], TRIM, 36, close=False)
    trim.lathe([[791, 41.8, 38.5], [780, 40.5, 37]], INNER, 36, close=False)
    trim.f[-36:] = [f[::-1] for f in trim.f[-36:]]
    # Two bands that start behind his left hip, wrap the back at the hem and sweep up across the front.
    def sweep(low, rise, width, color, lift):
        pts, wid = [], []
        for i in range(25):
            t = i / 24
            a = (-248 + 352 * t) * pi / 180
            front = max(0, (t - .42) / .58)
            pts.append((a * 100, low + rise * front ** 1.75))
            wid.append(width * (smooth(0, .3, t) * (1 - .82 * smooth(.55, 1, t))) + .3)
        trim.ribbon(tree, lambda u, y: outward(u / 100, max(476.5, y)), pts, wid, color, lift, .5, 84)
    sweep(506, 96, 9.5, PRINT, .7)
    sweep(488, 88, 7, PRINT2, .8)
    # Tick on the chest.
    front = lambda x, y: ((x, y, 300), (0, 0, -1))
    trim.ribbon(tree, front, [(37, 722), (43.5, 716), (49, 712)], [2.6, 3.2, 3.4], TICK, .7, .7, 6)
    trim.ribbon(tree, front, [(46.4, 711.5), (55, 722), (65, 736)], [3.4, 3.3, 2.4], TICK, .75, .7, 8)
    return {'Torso_Jacket': body, 'Torso_Cloth': trim}


def collar(tree, s=1):
    """One half of a folded shirt collar, as rows from the back to the point; `s` is 1 for his left. It lies on `tree`."""
    rows = []
    for i in range(25):
        t = 1 - (1 - i / 24) ** 1.5  # closer together towards the point
        a, w = pi - (pi - .17) * t, pi - (pi - .43) * t
        fold = Vector((s * 43 * sin(a), 795 - 10 * smooth(.4, 1, t), 41 * cos(a)))
        foot = Vector((fold.x * .92, fold.y - 11, fold.z * .92))
        start, ray = outward(s * w, 778.5 - 41 * max(0, (1.25 - w) / .82) ** 1.1)
        hit, normal, _, _ = tree.ray_cast(Vector(start), Vector(ray))
        edge = hit + (normal if normal.dot(ray) < 0 else -normal) * 4
        row = [foot, fold]
        for q in (.12, .25, .38, .5, .62, .75, .88):
            p = fold.lerp(edge, q) + Vector((s * sin(a), .7, cos(a))).normalized() * (2.6 * sin(q * pi))
            over = tree.ray_cast(Vector((p.x, 900, p.z)), Vector((0, -1, 0)))[0]  # keep it above the cloth
            ahead = tree.ray_cast(Vector((p.x, p.y, 300)), Vector((0, 0, -1)))[0] if cos(w) > .5 else None
            if ahead and p.z < ahead.z + 4.2:
                p.z = ahead.z + 4.2
            elif not ahead and over and p.y < over.y + 4:
                p.y = over.y + 4
            row.append(p)
        rows.append([*row, edge, edge - Vector((s * sin(w), .3, cos(w))) * 3.8])
    return rows


def sleeve():
    """His left sleeve; short and wide like the shop's, over a rounded shoulder that stays closed when the arm lifts."""
    body, trim = Shape(), Shape()
    rows = [[668, 34, 128], [667, 38.5, 128.2], [672, 40.5, 127], [682, 40.8, 124.5], [700, 40.6, 119.5], [720, 41.2, 112.5], [741, 41.2, 105], [755, 38, 102],
            [767, 31.5, 100], [776, 24, 98.5], [782, 13, 97], [784, 2, 97]]
    body.lathe([[y, r, r, x, 0] for y, r, x in rows], CLOTH, 26)
    trim.lathe([[y, r, r, x, 0] for y, r, x in [(664.5, 33, 129), (663, 39.5, 129.2), (664.5, 41.6, 128.8), (675, 42.4, 126.4), (677, 41, 126)]], TRIM, 26, close=False)
    return {'Arm_L_Jacket': body, 'Arm_L_Cloth': trim}


def hips():
    body = Shape()
    body.lathe([[401, 2, 2], [404, 30, 26], [412, 58, 44], [424, 80, 56], [440, 93, 62.5], [465, 95, 64.5], [482, 88, 60], [495, 83, 57], [504, 65, 48]], SHORTS, 32)
    return {'ShortsHip_Cloth': body}


LEG = [[312, 46, 52, 54, 0], [310, 52, 59, 54, 0], [312, 54.5, 62, 54, 0], [318, 54.6, 62, 54, 0], [321, 53.6, 61, 54, 0], [324, 54.4, 61.8, 54, 0], [345, 53.6, 61, 53.6, 0],
       [375, 53, 62, 52, 0], [402, 53.2, 63.5, 50, 0], [442, 50, 64, 48, 0], [466, 44, 55, 47, 0], [479, 15, 20, 45, 0]]


def shorts_leg(flip):
    """Left leg of the shorts; the tick sits on the left leg only, so the right one is built with its x mirrored."""
    body = Shape()
    # Squarer than a tube, so that both legs meet along the middle.
    se = lambda v, e: math.copysign(abs(v) ** e, v)
    body.grid([[(x + w * se(sin(2 * pi * j / 28), .8), y, z + d * se(cos(2 * pi * j / 28), .8)) for j in range(28)] for y, w, d, x, z in LEG], SHORTS)
    tree = body.tree()
    def side(u, y):
        a = pi / 2 + u / 60
        return (52 + 200 * sin(a), y, 200 * cos(a)), (-sin(a), 0, -cos(a))
    def panel(u0, u1, color, lift):
        ys = [311.5, 316, 322, 335, 352, 372, 395, 420, 445, 462]
        us = [u0 + (u1 - u0) * i / 4 for i in range(5)]
        rows = []
        for y in ys:
            k = 1 - .35 * smooth(330, 462, y)
            row = []
            for u in us:
                start, ray = side(u * k, y)
                hit, normal, _, _ = tree.ray_cast(Vector(start), Vector(ray))
                row.append(hit + (normal if normal.dot(ray) < 0 else -normal) * lift)
            rows.append(row)
        body.grid(rows, color, wrap=False, toward=Vector((1, 0, 0)))
    panel(-16, 16, SIDE_EDGE, .6)
    panel(-11.5, 11.5, SIDE, 1.1)
    if not flip:
        front = lambda x, y: ((x, y, 300), (0, 0, -1))
        body.ribbon(tree, front, [(60, 341), (65, 336), (69, 333)], [1.9, 2.4, 2.5], TICK, .7, .6, 6)
        body.ribbon(tree, front, [(67, 332.6), (73, 340), (81, 351)], [2.5, 2.4, 1.7], TICK, .75, .6, 8)
    return body


def dim(c, k):
    """The same paint in a deeper tone; `GearPaint.ts` still recognises it."""
    return tuple(v * k for v in c)


def shoe():
    """Left court shoe: stacked sole, laced vamp, padded coloured collar and heel panel."""
    s = Shape()
    def se(v, e=.78):
        return math.copysign(abs(v) ** e, v)
    WIDE = [[-50, 27], [-25, 29.5], [5, 30.5], [35, 35.5], [60, 38], [85, 35], [104, 28]]
    lean = lambda z: 62 - 3.5 * smooth(20, 95, z)
    def outline(y, k, n=30):
        row = []
        for j in range(n):
            a = 2 * pi * j / n
            z = 27 + 75 * k * se(cos(a))
            row.append(Vector((lean(z) + spline(WIDE, z)[0] * k * se(sin(a)), y, z)))
        return row
    # Coloured outsole with a heel block in the second colour, then a chunky pale midsole.
    start = len(s.v)
    rows = [outline(y, k) for y, k in [(0, .90), (0, .955), (2, .985), (7, .985)]]
    s.grid(rows, [[HEEL if p.z < -14 else ACCENT for p in r] for r in rows])
    s.cap(start, 30, True)
    levels = [(6, .97), (6.5, 1.0), (10, 1.018), (15, 1.012), (16, 1.012), (20.5, .985), (22, .95), (22, .86)]
    rows = [outline(y, k) for y, k in levels]
    s.grid(rows, [[HEEL if p.z < -20 and p.y <= 15 else dim(UPPER, .8) for p in r] for r in rows])
    # Upper: arches from toe to heel.
    TOP = [[-46, 3, 26], [-44, 14, 40], [-39, 22.5, 48], [-28, 27, 50], [-8, 28, 48], [12, 29, 46.5], [28, 31.5, 41], [44, 34, 32.5], [60, 34.5, 26],
           [76, 32, 21], [88, 25.5, 16.5], [95, 16, 11], [98.5, 3, 5]]
    def arch(z, b):
        w, h = spline(TOP, z)
        return Vector((lean(z) + w * se(cos(b), .84), 18 + h * se(sin(b), .84), z))
    zs = [-46, -44, -40, -34, -25, -12, 2, 15, 28, 40, 52, 65, 77, 86, 92, 96, 98.5]
    up = Shape()
    rows = [[arch(z, pi * j / 14) for j in range(15)] for z in zs]
    up.grid(rows, [[dim(UPPER, .74 if p.z > 62 and p.y > 24 else .5) for p in r] for r in rows], wrap=False, toward=None)
    base = len(s.v)
    s.v += up.v; s.c += up.c; s.f += [tuple(i + base for i in q) for q in up.f]
    tree = up.tree()
    # Heel panel and a rising wave along each side.
    for side in (1, -1):
        ray = lambda z, y, side=side: ((62 + side * 200, y, z), (-side, 0, 0))
        s.ribbon(tree, ray, [(-37, 30), (-31, 44), (-22, 56)], [8, 8.5, 5.5], ACCENT, .5, .5, 10)
        s.ribbon(tree, ray, [(-30, 30), (-8, 31.5), (14, 33), (34, 27.5)], [6, 6.5, 3.6, .4], ACCENT, .45, .5, 16)
    top = lambda x, z: ((x, 200, z), (0, -1, 0))
    # Toe cap seam, tongue strip and crossing laces.
    s.ribbon(tree, top, [(35, 63), (47, 74), (60, 78), (73, 74), (86, 63)], [.4, .9, 1, .9, .4], dim(UPPER, .34), .3, .4, 18)
    for d in (1, -1):  # eyelet strips
        s.ribbon(tree, top, [(61 + 17 * d, 14), (61 + 16 * d, 34), (61 + 12 * d, 57)], [4.5, 4, 3], dim(UPPER, .8), .5, .7, 8)
    for i in range(4):
        z = 50 - i * 9.5
        for d in (1, -1):
            s.ribbon(tree, top, [(61 - 13 * d, z - 4.5), (61, z), (61 + 13 * d, z + 4.5)], [1.9, 2.1, 1.9], ACCENT, .8 + .5 * (d > 0), 1.4, 6)
    # Tongue and padded collar around the sock.
    tongue = []
    for t in (0, .3, .65, .9, 1):
        c = Vector((61.5, 61 + 14 * t, 24 - 9 * t))
        w = 15 * (1 - .25 * t) * (1 if t < 1 else .7)
        tongue.append([c + Vector((w * sin(a), 0, 0)) + Vector((0, .55, .83)) * (3.6 * cos(a) * (1 if t < 1 else .4)) for a in [2 * pi * j / 14 for j in range(14)]])
    s.grid(tongue, dim(UPPER, .8))
    s.cap(len(s.v) - 14, 14)
    rows = []
    for out, y, sink in [(-5.5, 58, 0), (-5, 65, 0), (-2, 68.5, 0), (1.5, 67.5, 0), (3.2, 63, 0), (2.8, 58, 0), (3.2, 50, .5), (2.5, 38, 1)]:
        row = []
        for j in range(26):  # rises at the heel, where it runs down into the upper
            a = 2 * pi * j / 26
            back = max(0, -cos(a))
            row.append(Vector((62 + (24 + out) * sin(a), y + (9 * back ** 1.5 - 2 * max(0, cos(a))) * (1 - sink), -9 + (28 + out - (3 * sink if back else 0)) * cos(a))))
        rows.append(row)
    s.grid(rows[:6], ACCENT)
    for part, paint in ((range(9, 18), ACCENT), (range(17, 36), dim(UPPER, .5))):  # heel, then both sides
        s.grid([[r[j % 26] for j in part] for r in rows[5:]], paint, wrap=False, toward=Vector((0, 0, -1)) if paint == ACCENT else None)
    return s


def racket():
    """In the racket's own space: the origin is inside the palm."""
    handle, frame = Shape(), Shape()
    handle.lathe([[-84, 2, 2], [-84, 18, 18], [-81, 21, 21], [-73, 21, 21], [-70, 18.5, 18.5], [-40, 17, 17], [30, 16.2, 16.2], [70, 16, 16], [78, 14.5, 14.5], [86, 10, 10], [89, 5, 5]], GRIP, 16)
    for y in (-62, 60):
        handle.lathe([[y - 6, 15, 15], [y - 5.5, 19.4, 19.4], [y + 5.5, 19.2, 19.2], [y + 6, 15, 15]], FRAME, 16, close=False)
    for i in range(7):  # overgrip turns
        y = -48 + i * 14.5
        handle.lathe([[y - 1.6, 16.4, 16.4], [y, 18, 18], [y + 1.6, 16.4, 16.4]], GRIP, 16, close=False)
    # Shaft flowing into a flared throat.
    handle.lathe([[84, 7, 7], [90, 6.4, 6.4], [205, 6, 6], [228, 7, 6.6], [246, 11.5, 7.4], [258, 19, 7.8], [267, 29, 7.4], [274, 33, 4]], FRAME, 14)
    def hoop(a, b):
        c, q = cos(a), sin(a)
        mid = Vector((75 * c, 365 + 95 * q, 0))
        out = Vector((c / 75, q / 95, 0)).normalized()
        return mid + out * (8.5 * cos(b)) + Vector((0, 0, 8.5 * sin(b)))
    # Dark inserts low on both sides, as on the pictured frame.
    cuts = [-150, -30, 14, 166, 210]
    for (a0, a1), color in zip(zip(cuts, cuts[1:]), (FRAME, FRAME2, FRAME, FRAME2)):
        steps = max(4, round((a1 - a0) / 5))
        frame.grid([[hoop((a0 + (a1 - a0) * i / steps) * pi / 180, 2 * pi * j / 12) for j in range(12)] for i in range(steps + 1)], color)
    return {'Handle_Cloth': handle, 'RacketFrame_Cloth': frame}


def build(collection, cloth, jacket, prefix='', shirt=None, arm=None, own=None, legs=None):
    """Every rigid part of the outfit, shaded on its own so that moving limbs leave no shadows behind.

    A character with a kit of his own passes a prefix for the part names, his shirt and left sleeve, his hips and
    left leg if they are not the shop's shorts, and
    his paints by their names in this file; the shop's tick is left off his shorts."""
    shop = {name: globals()[name] for name in own or ()}
    globals().update(own or {})
    seat, left_leg = legs or (hips(), None)
    parts = [shirt or torso(), seat, racket()]
    left = arm or sleeve()
    parts += [left, {k.replace('_L_', '_R_'): v.mirrored() for k, v in left.items()}]
    for k, v in (left_leg or {}).items():
        parts += [{k: v}, {k.replace('_L_', '_R_'): v.mirrored()}]
    if not left_leg:
        parts += [{'Leg_L_Cloth': shorts_leg(bool(own))}, {'Leg_R_Cloth': shorts_leg(True).mirrored()}]
    pair = shoe()
    parts += [{'Shoe_L_Cloth': pair}, {'Shoe_R_Cloth': pair.mirrored()}]
    for group in parts:
        obs = [s.build(prefix + name, collection, jacket if name.endswith('Jacket') else cloth) for name, s in group.items()]
        for ob, s in zip(obs, group.values()):
            # Prints can be swapped, so a shirt is shaded without them.
            shade([ob], [s] if ob.name.endswith('Jacket') else [s, *(o for o in group.values() if o is not s)], 22, .5, 1.2, cloth=True)
    globals().update(shop)
