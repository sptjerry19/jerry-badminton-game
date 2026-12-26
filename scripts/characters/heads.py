"""The four heads. One face construction with per-character proportions, and a hair builder for each."""
from kit import *

SKIN, SHADE = lin(0xf4b17c), lin(0xc97a54)
WHITE, LID_SHADE, PUPIL = lin(0xfffaf3), lin(0xb9a7ad), lin(0x140d10)

# height, half width, half depth, depth offset
SKULL = [[804, 6, 8, 27], [807, 24, 26, 25], [814, 38, 40, 20], [825, 50, 53, 14], [840, 61, 65, 9], [858, 68.5, 73, 6],
         [876, 72, 77, 3], [895, 73, 79, 1], [915, 71.5, 78, 0], [935, 64, 71, 0], [952, 49, 55, 0], [963, 27, 31, 0], [967, 3, 3, 0]]
N = 52


def column(j):
    """Columns bunch up around the nose, where the shape changes fastest."""
    u = 2 * pi * j / N
    return u - .62 * sin(u)


def signed(a):
    a %= 2 * pi
    return a - 2 * pi if a > pi else a


# Per-character looks. `eye` is (centre x, centre y, half width, upper lid, lower lid, outer tilt).
STYLES = {
    'Kai': dict(jaw=1.0, chin=4.0, cheek=3.2, nose=7.2, eye=(29.5, 872, 16.2, 11.0, 8.6, 2.6), lash=1.0, flick=.6,
                iris=(0x0c4fae, 0x2f9bf2), line=0x161a2c, brow=([(11, 889.5), (24, 893.5), (37, 897), (50, 893)], [2.6, 4.0, 3.5, .5]),
                mouth=([(-14, 834.4), (-7, 831.4), (1, 830.6), (10, 833), (17, 838.4)], 0x7c2f2c, 1.2),
                hair=(0x12172b, 0x1e2745, 0x3a4c80), fade=0x33323f),
    'Mai': dict(jaw=.93, chin=2.6, cheek=3.8, nose=5.8, eye=(29, 871.5, 16.4, 12.4, 9.2, 2.2), lash=1.15, flick=1,
                iris=(0x5a3324, 0xb0703f), line=0x2c1a22, brow=([(13, 894.5), (24, 898), (36, 898.6), (47, 893.6)], [1.3, 2.1, 1.9, .3]),
                mouth=([(-13.5, 836.6), (-7, 832.4), (0, 831), (7, 832.4), (13.5, 836.6)], 0xb4454f, 1.45),
                hair=(0x2a1d25, 0x46303a, 0x6e4a50), fade=0x2a1d25, accent=0xe66d87),
    'Jerry': dict(jaw=1.0, chin=4.0, cheek=3.4, nose=7.2, eye=(29.5, 872.5, 15.6, 11.2, 8.6, 1.6), lash=1.0, flick=0,
                  iris=(0x6b3f22, 0xb87a3e), line=0x2a1c1c, brow=([(12, 891.5), (24, 894), (37, 895.6), (50, 890)], [2.6, 3.8, 3.3, .5]),
                  mouth=([(-15.5, 836.6), (-9, 832.4), (0, 830.6), (9, 832.6), (17, 838.6)], 0x7c2f2c, 1.35),
                  hair=(0x2b2124, 0x453430, 0x6e5042), fade=0x6f4d3e),
    'Bona': dict(jaw=.95, chin=3.0, cheek=3.6, nose=6.0, eye=(29, 871.5, 16.2, 11.8, 9.2, .8), lash=1.05, flick=.55,
                 iris=(0x4a3596, 0x9a82e6), line=0x293650, brow=([(13, 893.5), (24, 896), (36, 896.4), (47, 892.6)], [1.5, 2.4, 2.1, .35]),
                 mouth=([(-11, 834.6), (-5, 831.6), (1, 831), (8, 833), (13, 836.8)], 0xa3444c, 1.25),
                 hair=(0x4f6390, 0x7a90bd, 0xb6c8e6), fade=0x4f6390, accent=0x35c9c0),
}


class Head:
    def __init__(self, name):
        self.name, self.s = name, STYLES[name]
        self.face, self.detail, self.hair, self.band = Shape(), Shape(), Shape(), None
        self.HAIR, self.STRAND, self.TIP = (lin(h) for h in self.s['hair'])
        self.skin()
        self.features()
        getattr(self, 'hair_' + name.lower())()

    # ------------------------------------------------------------ skin
    def skull(self, y, a):
        """Point on the skin at height y and angle a (0 = straight ahead, +pi/2 = the left ear)."""
        s = self.s
        w, d, z0 = spline(SKULL, y)
        w *= s['jaw'] + (1 - s['jaw']) * smooth(826, 884, y)
        sa, ca = sin(a), cos(a)
        r = (abs(sa) ** 2.25 + abs(ca) ** 2.25) ** (-1 / 2.25)
        p = Vector((w * r * sa, y, z0 + d * r * ca))
        if ca > 0:
            ex, ey = s['eye'][:2]
            bumps = [(ex, ey + .5, 15, 11, -4.2), (24, 896, 20, 6, 1.6), (41, 848, 15, 12, s['cheek']), (0, 868, 6, 11, s['nose'] * .44),
                     (0, 854, 6.4, 5.6, s['nose']), (6.5, 851, 4, 3.4, 2.6), (0, 836, 16, 11, 2.4), (0, 824.5, 11, 3, -1.5), (0, 814, 14, 7, s['chin'])]
            out = Vector((sa * .55, 0, 1)).normalized()
            for bx, by, sx, sy, push in bumps:
                for side in ((1, -1) if bx else (1,)):
                    k = math.exp(-.5 * (((p.x - side * bx) / sx) ** 2 + ((y - by) / sy) ** 2)) * push * smooth(0, .35, ca)
                    p += out * k if bx else Vector((0, 0, k))
        return p

    def skin(self):
        heights = [804 + 163 * (.5 - .5 * cos(pi * i / 13)) for i in range(14)]
        heights = sorted(set([round(h, 1) for h in heights if h < 818 or h > 905] + list(range(818, 905, 4)) + [849.5, 851.5, 853.5, 855.5, 857.5]))
        rows = [[self.skull(y, column(j)) for j in range(N)] for y in heights]
        self.face.grid(rows, SKIN)
        self.face.cap(0, N, True)
        self.face.cap((len(rows) - 1) * N, N)
        self.tree = self.face.tree()
        for s in (1, -1):  # a tilted dish with a rolled rim
            fwd, up = Vector((-s * .42, .10, .90)).normalized(), Vector((s * .10, 1, -.16)).normalized()
            out = up.cross(fwd).normalized()
            out = -out if out.x * s < 0 else out
            centre = Vector((s * 71.5, 862, -3))
            def ear(q, a, h):
                w = 11.5 * (1 + .16 * cos(a)) * (1 - .10 * sin(a))
                return centre + up * (19 * q * cos(a) - 1) + fwd * (-w * q * sin(a)) + out * h
            ring = lambda prof: [[ear(q, 2 * pi * j / 20, h) for j in range(20)] for q, h in prof]
            self.face.grid(ring([(.55, -7), (.86, -4), (1, 1.5), (.98, 4.8), (.88, 6.2), (.76, 5), (.64, 2.2), (.35, .8), (.02, .8)]), SKIN, toward=out)
            self.detail.grid(ring([(.64, 2.5), (.42, 1.6), (.02, 1.5)]), [[mix(SKIN, SHADE, k)] * 20 for k in (.35, .9, 1)], toward=out)

    # ------------------------------------------------------------ eyes, brows, mouth
    def on_face(self, x, y, lift=0.):
        hit, normal, _, _ = self.tree.ray_cast(Vector((x, y, 200)), Vector((0, 0, -1)))
        return hit + Vector((normal.x, normal.y, abs(normal.z))).normalized() * lift

    def lens(self, x):
        """Upper and lower lid height for x in -1..1 (inner to outer corner)."""
        _, _, _, hi, lo, tilt = self.s['eye']
        k = max(0, 1 - abs(x) ** 2.3)
        return hi * k ** .62 * (1 + .10 * x) + tilt * x, -lo * k ** .6 * (1 - .06 * x) + tilt * x

    def stroke(self, points, widths, color, lift, thick=1.0, steps=18, color2=None):
        self.detail.ribbon(self.tree, lambda x, y: ((x, y, 200), (0, 0, -1)), points, widths, color, lift, thick, steps, color2)

    def disc(self, side, cx, cy, rx, ry, lift, inner, outer, top=None):
        """A filled ellipse on the eye, cut off by the lids; colour runs from its centre outwards."""
        ex, ey, ew = self.s['eye'][:3]
        rows, cols = [], []
        for q in (.02, .55, 1):
            r, c = [], []
            for j in range(24):
                a = 2 * pi * j / 24
                x, y = cx + rx * q * sin(a), cy + ry * q * cos(a)
                u = max(-.999, min(.999, x / ew))
                hi, lo = self.lens(u)
                y = max(lo + .2, min(hi - .2, y))
                r.append(self.on_face(side * (ex + u * ew), ey + y, lift))
                tone = mix(inner, outer, q)
                c.append(mix(tone, top, smooth(cy - ry * .2, cy + ry, y)) if top else tone)
            rows.append(r)
            cols.append(c)
        self.detail.grid(rows, cols, toward=AHEAD)

    def features(self):
        s = self.s
        ex, ey, ew = s['eye'][:3]
        line, (dark, light) = lin(s['line']), (lin(c) for c in s['iris'])
        for side in (1, -1):
            rows, cols = [], []
            for q in (0, .5, .85, 1):  # white of the eye, shaded by the upper lid
                r, c = [], []
                for j in range(32):
                    a = 2 * pi * j / 32
                    u = sin(a) * .999
                    hi, lo = self.lens(u)
                    mid = (hi + lo) / 2
                    y = mid + ((hi if cos(a) > 0 else lo) - mid) * q
                    r.append(self.on_face(side * (ex + u * ew * (q * .999 + .001)), ey + y, .7))
                    c.append(mix(WHITE, LID_SHADE, smooth(2.5, 10, y)))
                rows.append(r)
                cols.append(c)
            self.detail.grid(rows, cols, toward=AHEAD)
            cx, big = -1.2, s['eye'][3] / 11.2
            self.disc(side, cx, 1.2, 9.2 * big, 10.4 * big, 1.2, dark, line)
            self.disc(side, cx, .9, 8 * big, 9.2 * big, 1.6, light, dark, top=line)
            self.disc(side, cx, 1.4, 4.4 * big, 5.4 * big, 2.0, PUPIL, PUPIL)
            self.disc(side, cx - 3.2 * side, 5.2, 2.7 * big, 2.9 * big, 2.5, lin(0xffffff), lin(0xffffff))
            self.disc(side, cx + 3.4 * side, -3.6, 1.4 * big, 1.5 * big, 2.5, mix(light, (1, 1, 1), .75), mix(light, (1, 1, 1), .75))
            lid = [(side * (ex + u * ew), ey + self.lens(u)[0] + .3) for u in (-.985, -.8, -.45, 0, .45, .8, .985)]
            w = [k * s['lash'] for k in (.5, 1.3, 1.7, 1.8, 1.8, 1.5, .5)]
            if s['flick']:
                k = s['flick']
                lid.append((side * (ex + ew + 1 + 3.2 * k), ey + s['eye'][5] + 1 + 3.4 * k))
                w = w[:-1] + [1.5 * s['lash'], .2]
            self.stroke(lid, w, line, 2.4, .8, 22)
            low = [(side * (ex + u * ew), ey + self.lens(u)[1] - .1) for u in (-.55, 0, .5, .97)]
            self.stroke(low, [.15, .45, .7, .9], lin(0x8a4f3c), 1.6, .4, 16)
            crease = ey + s['eye'][3] + 4.4
            self.stroke([(side * (ex + u * 14), crease - 3.4 * u * u + 1.2 * u) for u in (-.75, 0, .9)], [.1, .55, .1], SHADE, .5, .3, 12)
            pts, wid = s['brow']
            self.stroke([(side * x, y) for x, y in pts], wid, line, 1.0, 1.7, 20, self.HAIR)
            self.stroke([(side * 2.6, 848.6), (side * 4.6, 848.0), (side * 6.6, 849.2)], [.2, .75, .2], SHADE, .5, .2, 8)
        pts, color, w = s['mouth']
        self.stroke(pts, [.3, w * .75, w, w * .85, .35], lin(color), .5, .7, 26)
        x, y = pts[-1]
        self.stroke([(x - 1.4, y + 2), (x + .6, y), (x + 1, y - 2.6)], [.15, .6, .15], SHADE, .5, .3, 8)
        self.stroke([(-6, 823.6), (0, 822.8), (6, 823.8)], [.1, .75, .1], SHADE, .4, .3, 10)

    def tint(self, x0, x1, y0, y1, color, amount):
        """A patch of skin that blends towards `color`; `amount(x, y)` must fall to nothing at its edges."""
        rows, cols = [], []
        for i in range(9):
            y = y0 + (y1 - y0) * i / 8
            xs = [x0 + (x1 - x0) * j / 20 for j in range(21)]
            rows.append([self.on_face(x, y, .35) for x in xs])
            cols.append([mix(SKIN, color, amount(x, y)) for x in xs])
        self.detail.grid(rows, cols, wrap=False, toward=AHEAD)

    def wire(self, points, radius, color, closed=False):
        """Thin metal wire along 3D points."""
        n, rows = len(points), []
        for i, p in enumerate(points):
            a = points[(i - 1) % n] if closed or i else p
            b = points[(i + 1) % n] if closed or i < n - 1 else p
            way = (b - a).normalized()
            u = way.cross(Vector((0, 0, 1)) if abs(way.z) < .9 else Vector((0, 1, 0))).normalized()
            v = way.cross(u)
            rows.append([p + (u * cos(2 * pi * j / 6) + v * sin(2 * pi * j / 6)) * radius for j in range(6)])
        self.detail.grid(rows + rows[:1] if closed else rows, color)

    # ------------------------------------------------------------ hair
    def crop(self, edge, base=1.2, top=6.5, quiff=False, fade=38, sides=True):
        """Close-cropped base. `edge` lists [angle in degrees, height] of the hairline."""
        edge = [[a * pi / 180, y] for a, y in edge]
        FADE, S = lin(self.s['fade']), 64
        rows, cols = [], []
        for u in (0, .025, .08, .16, .26, .38, .5, .62, .74, .85, .93, .98, 1):
            r, c = [], []
            for j in range(S):
                a = signed(2 * pi * j / S)
                low = spline(edge, min(pi, abs(a)))[0]
                y = low + (966.5 - low) * u
                p = self.skull(y, a)
                n = Vector((p.x, (y - 885) * .9, p.z)).normalized()
                thick = base + top * smooth(0, .75 if abs(a) > .6 else .4, u)
                if quiff:
                    thick += 10 * smooth(944, 962, y) * smooth(-45, 5, p.z) * (1 - .5 * smooth(20, 55, abs(p.x)))
                r.append(p + n * (thick * min(1, u * 14 + .02) - .8 * (u == 0)))
                c.append(mix(self.HAIR, mix(FADE, self.HAIR, smooth(0, fade, y - low)), smooth(.6, 1.1, abs(a)) if sides else 0))
            rows.append(r)
            cols.append(c)
        self.hair.grid(rows, cols)
        self.hair.cap(len(self.hair.v) - S, S)

    def lock(self, points, width, thick, light=0., sides=8, steps=9, root=.6, blunt=0., lean=.38):
        """One lock: an almond section with a leaning ridge, swept along a curve and tapering to a point."""
        at = [Vector(along(points, i / steps)) for i in range(steps + 1)]
        rows, cols, last = [], [], None
        for i, p in enumerate(at):
            t = i / steps
            way = (at[min(steps, i + 1)] - at[max(0, i - 1)]).normalized()
            out = p - Vector((0, 890, -6))
            flat = (out - way * out.dot(way)) / out.length
            out = flat.normalized()
            if last:  # a tip pointing straight away from the head keeps the turn it had
                keep = smooth(.15, .6, flat.length)
                out = (out * keep + (last - way * last.dot(way)).normalized() * (1 - keep)).normalized()
            last = out
            lat = way.cross(out)
            k = (root + (1 - root) * sin(min(1, t / .45) * pi / 2)) * (1 - max(0, (t - .45) / .55) ** 1.9 * (1 - blunt)) + .012
            r, c = [], []
            for j in range(sides):
                a = 2 * pi * j / sides
                h = cos(a)
                ridge = (abs(h) ** 1.7) * (1 if h > 0 else -.5)
                r.append(p + lat * ((sin(a) + lean * max(0, h)) * width * k) + out * (ridge * thick * k))
                tone = mix(self.HAIR, self.STRAND, .25 + .75 * smooth(.1, .9, t) * (.6 + light))
                c.append(mix(tone, self.TIP, smooth(.55, 1, t) * (.25 + light) + .12 * max(0, h)))
            rows.append(r)
            cols.append(c)
        self.hair.grid(rows, cols)
        self.hair.cap(len(self.hair.v) - sides, sides)

    def on_scalp(self, y, a, lift):
        p = self.skull(min(y, 963), signed(a))
        return p + Vector((p.x, (y - 885) * .8, p.z)).normalized() * lift

    def nape(self, rows):
        """Layered locks down the back: (top, bottom, count, spread, width)."""
        for ring, (y0, y1, count, spread, w) in enumerate(rows):
            for i in range(count):
                a = pi + (i / (count - 1) - .5) * spread + (ring % 2) * .13
                line = []
                for t in (0, .33, .66, 1):
                    y = y0 + (y1 + wob(i + ring * 7, 4) - y0) * t
                    line.append(self.on_scalp(y, a + .16 * t, 4 + ring * 3 + 2.5 * sin(t * pi) - 2.5 * t))
                self.lock(line, w, 6, .10 * (i % 3 == 0))

    def hair_jerry(self):
        self.crop([(0, 941), (22, 943), (40, 937), (52, 922), (64, 908), (74, 884), (80, 870), (88, 872), (95, 886), (108, 884), (120, 866),
                   (140, 852), (165, 846), (180, 845)], quiff=True)
        self.nape([(938, 872, 7, 1.9, 19), (962, 904, 7, 2.3, 20)])
        for s in (1, -1):  # upper sides combed back over the fade
            for i in range(3):
                z = 40 - i * 26
                line = []
                for t in (0, .35, .7, 1):
                    zz, yy = z - 62 * t, 945 + i * 2 - 17 * t
                    line.append(self.skull(yy, math.atan2(s * 70, zz)) + Vector((s, .4, 0)).normalized() * (1.5 + 5.5 * sin(t * pi) + 2 * t))
                self.lock(line, 12, 4.5, .1 * (i == 1), root=.15)
        for r, (z, y, lift, count, half) in enumerate([(-22, 966, 11, 5, 44), (14, 969, 25, 6, 50)]):  # top, swept back
            for i in range(count):
                x = (i / (count - 1) - .5) * 2 * half + wob(i + r * 5, 2)
                drop = (x / 62) ** 2
                yy, k = y - 24 * drop, 1 - .4 * abs(x) / half
                self.lock([(x, yy, z), (x + 3, yy + lift * k, z - 14), (x + 9, yy + lift * k * .8 - 2, z - 40), (x + 13 + wob(i, 3), yy - 12 - 12 * drop, z - 66)],
                          18, 7.5, .15 * ((i + r) % 3 == 0))
        for i, (x, h, w, lean, light) in enumerate([(-51, 25, 13, 8, .0), (-37, 38, 17, 15, .1), (-20, 47, 18, 20, .3), (-1, 50, 18, 22, .0),
                                                    (18, 46, 18, 21, .25), (36, 37, 16, 15, .05), (50, 25, 12, 7, .0)]):  # the quiff
            root = self.skull(944 - 9 * (abs(x) / 51) ** 2.4, math.atan2(x, 62))
            self.lock([(root.x, root.y - 2, root.z - 5), (root.x * 1.02 + lean * .05, root.y + h * .45, root.z + 8 * h / 50),
                       (root.x + lean * .35, root.y + h * .95, root.z), (root.x + lean * .75, root.y + h * 1.08, root.z - 25),
                       (root.x + lean + wob(i, 3), root.y + h * .62, root.z - 64)], w, 8.5, light, steps=11, root=.85)
        for x, h, lean in [(-29, 45, 24), (9, 52, 28), (28, 43, 24)]:
            root = self.skull(945, math.atan2(x, 62))
            self.lock([(root.x, root.y + 3, root.z + 1), (root.x + 1, root.y + h * .5, root.z + 12), (root.x + lean * .5, root.y + h * 1.04, root.z + 3),
                       (root.x + lean, root.y + h * 1.14, root.z - 24), (root.x + lean * 1.3, root.y + h * .96, root.z - 48)], 6, 5, .45, sides=6)

    def hair_kai(self):
        """Wild hair swept over a striped headband, cropped underneath it."""
        self.crop([(0, 934), (40, 930), (56, 914), (68, 892), (78, 868), (86, 870), (95, 886), (108, 884), (122, 864), (142, 850), (180, 844)], top=9, fade=30)
        def spike(turn, start, reach, height, tip, swirl, width, thick, light=0.):
            """From near the crown outwards at `turn` degrees (0 = ahead, 90 = his left), arching up and flicking out over the band."""
            line = []
            for t, k, y in ((0, start, 960), (.3, start + (reach - start) * .33, 960 + height), (.65, start + (reach - start) * .72, 958 + height * .72), (.88, reach * .97, tip + 1), (1, reach * 1.06, tip + 5)):
                a = (turn + swirl * t) * pi / 180
                line.append((76 * k * sin(a), y, -6 + 86 * k * cos(a)))
            self.lock(line, width, thick, light, steps=12, root=.42)
        for i in range(12):  # tips flicking up just above the band, all the way round
            a = (48 + i * 24) * pi / 180
            reach, tip, turn = 1.16 + .07 * wob(i), 944 + 4 * wob(i * 3), .16 + .1 * wob(i + 4)
            line = [(76 * k * sin(a + turn * t), y, -6 + 86 * k * cos(a + turn * t))
                    for t, k, y in ((0, .35, 966), (.3, .8, 974), (.62, 1.04, tip + 9), (.84, reach, tip), (1, reach + .13, tip + 5))]
            self.lock(line, 22, 10, .3 * (i % 3 == 1), steps=14, root=.6)
        # The mass on top: thick locks rising from his right and falling towards his left.
        for i, (z, x0, high, end, light) in enumerate([(48, -50, 984, (62, 962, 46), .1), (26, -58, 995, (84, 968, 22), .3), (2, -60, 1000, (90, 972, -8), .0),
                                                       (-24, -58, 995, (80, 968, -40), .25), (-48, -46, 983, (54, 955, -78), .05)]):
            self.lock([(x0, 952, z), (x0 * .72, high - 12, z + 4), (-6, high, z + 3), (end[0] * .55, high - 9, (z + end[2]) / 2 + 2), (end[0] * .88, end[1] - 1, end[2]), end],
                      19, 12, light, steps=13, root=.55)
        for x0, high, z, tip, light in [(8, 992, 38, (-70, 975, 50), .35), (12, 1002, 8, (-86, 978, 10), .1), (8, 998, -22, (-76, 975, -44), .3), (4, 988, -46, (-34, 968, -94), .0),
                                        (-20, 1004, 14, (34, 1009, 22), .35), (-22, 1000, -16, (36, 1004, -30), .15)]:
            self.lock([(x0, high - 16, z), ((x0 * 2 + tip[0]) / 3, high, z), ((x0 + tip[0] * 2) / 3, high - 5, (z + tip[2]) / 2), (tip[0] * .92, tip[1] - 4, tip[2]), tip], 15, 9, light, steps=11, root=.6)
        # Heavy fringe falling across the band towards his left eye.
        for x, tip, w, light in [(-46, (-52, 938, 74), 14, .0), (-34, (-16, 930, 93), 17, .1), (-18, (12, 922, 97), 18, .35), (0, (42, 915, 88), 18, .1), (18, (66, 922, 66), 16, .3), (32, (84, 938, 40), 15, .0)]:
            self.lock([(x, 966, 22), (x + 3, 990, 50), (x * .6 + tip[0] * .4, 980, 80), ((x + tip[0] * 3) / 4, tip[1] + 20, tip[2] + 4), tip], w, 10, light, steps=12, root=.6)
        # His own headband with a knot and two tails at the back.
        band = self.band = Shape()
        navy, blue, white = lin(0x17264f), lin(0x2468dd), lin(0xf4f9ff)
        def ring(paint, y, h, over):
            band.lathe([[y - h / 2, 73 + over, 82 + over, 0, -3], [y - h / 2, 78 + over, 87 + over, 0, -3], [y - h / 2 + 3, 80 + over, 89 + over, 0, -3],
                        [y + h / 2 - 3, 80 + over, 89 + over, 0, -3], [y + h / 2, 78 + over, 87 + over, 0, -3], [y + h / 2, 73 + over, 82 + over, 0, -3]], paint, 48, close=False)
        ring(navy, 917.5, 33, 0)
        ring(blue, 918.5, 16, .8)
        ring(white, 921, 4.5, 1.4)
        band.lathe([[900 + 24 * u, 17 * r, 10 * r, -6, -92] for u, r in [(0, .1), (.12, .65), (.35, .97), (.65, .97), (.88, .65), (1, .1)]], navy, 14)
        for s in (1, -1):
            rows = []
            for t in (0, .35, .7, .95, 1):
                w = (8 + 3 * sin(pi * t)) * (.15 if t == 1 else 1)
                c = Vector((-6 + s * 23 * t, 911 - (31 if s == 1 else 48) * t + 5 * sin(pi * t), -90 - 42 * t))
                rows.append([c + Vector((w * sin(2 * pi * j / 10), 0, 4 * cos(2 * pi * j / 10))) for j in range(10)])
            band.grid(rows, blue)

    def hair_mai(self):
        """Pulled back into a high ponytail, with a side-swept fringe."""
        self.crop([(0, 940), (25, 941), (42, 934), (56, 916), (70, 896), (80, 880), (92, 884), (106, 884), (122, 866), (145, 852), (180, 847)], base=2.4, top=7, sides=False)
        tie = Vector((0, 944, -88))
        for s in (1, -1):  # combed back to the tie
            for i, (deg, y) in enumerate([(24, 951), (44, 938), (60, 921), (74, 902), (100, 889), (124, 872), (150, 858)]):
                a = deg * pi / 180
                line = [self.on_scalp(y - 1, s * a, 1.5)]
                for t in (.35, .7):
                    aa = a + (pi * .97 - a) * t
                    yy = y + (941 - y) * t ** 1.2 + 16 * sin(pi * t) * (deg < 70)
                    line.append(self.on_scalp(min(yy, 960), s * aa, 6.5))
                line.append(tie + Vector((s * 7, 3 - i * 2.2, 3)))
                self.lock(line, 14, 5, .22 * (i % 3 == 1), root=.45, blunt=.35, lean=.2 * s)
        for x, y in [(-15, 962), (15, 962), (-40, 953), (40, 953)]:  # crown
            self.lock([(x, y, 34), (x * 1.1, y + 14, 0), (x * .85, y + 9, -46), (x * .2, 949, -86)], 18, 6, .12 + .2 * (x == 40), root=.5, blunt=.4)
        # Fringe from a parting over her right eye.
        for x0, tip, w, light in [(-14, (62, 899, 47), 13, .1), (-13, (46, 908, 72), 14, .35), (-14, (24, 921, 85), 13, .12), (-17, (-46, 910, 69), 12, .25), (-18, (-63, 897, 43), 11, .05)]:
            sx = 1 if tip[0] > 0 else -1
            self.lock([(x0, 966, 36), (x0 + 7 * sx, 972, 54), ((x0 + tip[0]) / 2, 953, tip[2] * .5 + 41), (tip[0] * .92, tip[1] + 18, tip[2] + 6), tip], w, 5.5, light, steps=11, root=.5)
        for s in (1, -1):  # loose strands in front of the ears
            self.lock([(s * 61, 916, 42), (s * 73, 897, 39), (s * 77, 874, 36), (s * 70, 849, 40)], 6, 3.6, .3, steps=9, root=.5)
        for i, (dx, dz, w, light) in enumerate([(0, 0, 17, .0), (-8, 9, 14, .3), (8, 9, 14, .1), (-5, -9, 14, .15), (6, -8, 13, .35)]):  # tail
            self.lock([tie + Vector((0, 2, -4)), (dx * .7, 962, -116 + dz * .3), (dx, 942, -143 + dz), (dx * 1.2, 900, -148 + dz), (dx * .9 + 6, 852 + 5 * wob(i), -124 + dz * .6)],
                      w, 12, light, sides=10, steps=13, root=.5)
        accent = lin(self.s['accent'])
        self.torus(tie + Vector((0, 3, -9)), 13.5, 6, Vector((0, .35, -1)), accent)
        for s in (1, -1):  # ear studs
            self.detail.lathe([[850 + 3 * sin(b), 3 * cos(b) + .02, 3 * cos(b) + .02, s * 77.5, 3] for b in (-pi / 2, -.8, 0, .8, pi / 2)], accent, 10)

    def torus(self, centre, radius, tube, axis, color):
        axis = axis.normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        rings = []
        for i in range(20):
            d = u * cos(2 * pi * i / 20) + v * sin(2 * pi * i / 20)
            rings.append([centre + d * (radius + tube * cos(2 * pi * j / 8)) + axis * (tube * sin(2 * pi * j / 8)) for j in range(8)])
        self.hair.grid(rings + [rings[0]], color)

    def room_for_headband(self):
        """Draw the hair in a little at the forehead, so that the headband from the shop can press it flat (AccessoryShapes.ts)."""
        for i, (x, y, z) in enumerate(self.hair.v):
            out = math.hypot(x / 83, (z + 3) / 92)
            if out > 1.07:
                k = 1 + ((1.07 + (out - 1.07) * .15) / out - 1) * (1 - smooth(16, 40, abs(y - 917.5)))
                self.hair.v[i] = (x * k, y, (z + 3) * k - 3)

    def hair_bona(self):
        """Silver-blue bob that covers the ears, longer on one side, with a teal clip."""
        self.crop([(0, 942), (40, 936), (56, 908), (66, 876), (76, 858), (100, 852), (130, 844), (180, 838)], base=3, top=8, sides=False)
        def bob(y, a):
            """Distance of the bob from the skin: full at the jaw, close enough at the forehead for a headband."""
            return 9.5 + 8.5 * smooth(905, 872, y) * (1 - .25 * smooth(850, 832, y))
        for ring, (low, count, start, w, lift) in enumerate([(836, 13, 58, 21, 0), (843, 14, 50, 20, 4)]):  # from the crown to the jaw in one sweep
            for i in range(count):
                deg = start + (360 - 2 * start) * i / (count - 1)
                a, side = deg * pi / 180, 1 if deg < 180 else -1
                tip = low - 5 * (side > 0) * smooth(0, 1, abs(deg - 180) / 110) + wob(i + 9 * ring, 2.5)
                line = [Vector((-6 + 14 * sin(a), 972 + lift, 2 + 14 * cos(a)))]
                for t in (0, .14, .3, .5, .75, 1):
                    y = 962 + (tip - 962) * t
                    p = self.skull(max(y, 842), signed(a))
                    n = Vector((p.x, (y - 885) * .9 if y > 885 else 0, p.z)).normalized()
                    q = p + n * (bob(y, a) + lift - 7 * smooth(.75, 1, t))
                    q.y = q.y if y > 885 else y
                    line.append(q)
                self.lock(line, w, 5, .1 + .3 * ((i + 2 * ring) % 4 == 1), steps=14, root=.3, blunt=.22, lean=.15)
        for x0, tip, w, light in [(-8, (66, 868, 45), 14, .15), (-9, (54, 899, 64), 14, .4), (-9, (33, 905, 80), 14, .1), (-10, (10, 909, 87), 13, .3),
                                  (-12, (-15, 908, 87), 12, .05), (-13, (-37, 904, 78), 13, .3), (-13, (-58, 886, 58), 13, .1), (-13, (-68, 862, 42), 12, .2)]:
            self.lock([(x0, 966, 34), (x0 + tip[0] * .12, 975, 54), ((x0 + tip[0]) / 2, 957, 44 + tip[2] * .5), (tip[0] * .97, tip[1] + 18, tip[2] + 5), tip], w, 5.5, light, steps=11, root=.5, blunt=.2)
        self.room_for_headband()
        accent = lin(self.s['accent'])
        tree = self.hair.tree()
        for d in (0, 7):
            at = [(30, 944 - d), (41, 939 - d), (52, 931 - d)]
            self.detail.ribbon(tree, lambda x, y: ((x + 60, y + 20, 260), Vector((-60, -20, -260)).normalized()), at, [2, 2.8, 2], accent, 2, 2, 5)

    def export(self, collection, skin, face, hair):
        obs = [self.face.build(self.name + '_Skin', collection, skin, False), self.detail.build(self.name + '_Face', collection, face),
               self.hair.build(self.name + '_Hair', collection, hair)]
        shade([obs[2]], [self.hair], 26, .55, 1.25)
        if self.band:
            shade([self.band.build(self.name + '_Band', collection, hair)], [self.band], 14, .4, 1)
