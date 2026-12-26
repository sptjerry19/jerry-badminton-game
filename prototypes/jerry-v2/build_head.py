# PROTOTYPE - NOT FOR PRODUCTION
"""Jerry v2 trial: models the head, face and hair in Blender and exports them as head.glb.

blender --background --factory-startup --python build_head.py
Units while modelling are the game's millimetres with Y up and Z forward, like scripts/athlete.mjs.
"""
import bpy, math, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sin, cos, pi, exp = math.sin, math.cos, math.pi, math.exp
bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(hex_):
    """sRGB hex to linear RGB."""
    def f(c):
        c /= 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f((hex_ >> s) & 255) for s in (16, 8, 0))


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def spline(rows, x):
    """Monotone-ish Catmull-Rom through rows keyed by their first column."""
    x = max(rows[0][0], min(rows[-1][0], x))
    i = next(k for k in range(1, len(rows)) if rows[k][0] >= x)
    a, b = rows[i - 1], rows[i]
    p, n = rows[max(0, i - 2)], rows[min(len(rows) - 1, i + 1)]
    h = b[0] - a[0]
    t = (x - a[0]) / h
    out = []
    for k in range(1, len(a)):
        ma = (b[k] - p[k]) / (b[0] - p[0]) * h
        mb = (n[k] - a[k]) / (n[0] - a[0]) * h
        out.append((2*t**3 - 3*t*t + 1) * a[k] + (t**3 - 2*t*t + t) * ma + (3*t*t - 2*t**3) * b[k] + (t**3 - t*t) * mb)
    return out


class Shape:
    """Vertices, faces and linear vertex colours collected before they become one Blender mesh."""
    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def grid(self, rows, colors, wrap=True, toward=None):
        """Skin rows of points. Faces turn towards `toward`, or away from each row's middle for a tube."""
        n, base = len(rows[0]), len(self.v)
        turn_ = 0
        for a, b in zip(rows, rows[1:]):
            mid = sum((Vector(p) for p in (*a, *b)), Vector()) / (2 * n)
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                p, q, t, u = (Vector(x) for x in (a[j], a[k], b[k], b[j]))
                turn_ += (t - p).cross(u - q).dot(toward or (p + q + t + u) / 4 - mid)
        flip = turn_ < 0
        self.flipped = flip
        for r, c in zip(rows, colors):
            self.v += [tuple(p) for p in r]
            self.c += c
        for i in range(len(rows) - 1):
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                q = (base+i*n+j, base+i*n+k, base+(i+1)*n+k, base+(i+1)*n+j)
                self.f.append(q[::-1] if flip else q)

    def cap(self, ring_start, n, flip=False):
        q = tuple(range(ring_start, ring_start + n))
        self.f.append(q[::-1] if flip != self.flipped else q)

    def build(self, name, material, color=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x / 1000, -z / 1000, y / 1000) for x, y, z in self.v], [], self.f)
        me.validate()
        me.shade_smooth()
        if color:
            a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            for d, c in zip(a.data, self.c):
                d.color = (*c, 1)
            me.color_attributes.active_color = a
        ob = bpy.data.objects.new(name, me)
        me.materials.append(material)
        COL.objects.link(ob)
        return ob


COL = bpy.data.collections.new('COL_Export')
bpy.context.scene.collection.children.link(COL)


def material(name, color, rough, vertex=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    if vertex:
        n = m.node_tree.nodes.new('ShaderNodeVertexColor')
        n.layer_name = 'Color'
        m.node_tree.links.new(n.outputs[0], b.inputs['Base Color'])
    return m


SKIN, SHADE = lin(0xf4b17c), lin(0xc97a54)
LINE, HAIR, STRAND, TIP = lin(0x2a1c1c), lin(0x2b2124), lin(0x453430), lin(0x6e5042)

# ---------------------------------------------------------------- skull and face
# height, half width, half depth, depth offset
SKULL = [[804, 6, 8, 27], [807, 24, 26, 25], [814, 38, 40, 20], [825, 50, 53, 14], [840, 61, 65, 9], [858, 68.5, 73, 6],
         [876, 72, 77, 3], [895, 73, 79, 1], [915, 71.5, 78, 0], [935, 64, 71, 0], [952, 49, 55, 0], [963, 27, 31, 0], [967, 3, 3, 0]]
BUMPS = [  # x (mirrored), y, spread x, spread y, push outwards
    (29, 873, 15, 11, -4.2),   # eye sockets
    (24, 896, 20, 6, 1.6),     # brow ridge
    (41, 848, 15, 12, 3.4),    # cheeks
    (0, 868, 6, 11, 3.2),    # nose bridge
    (0, 854, 6.4, 5.6, 7.2),  # nose tip
    (6.5, 851, 4, 3.4, 2.6),   # nostril wings
    (0, 836, 16, 11, 2.4),      # muzzle
    (0, 824.5, 11, 3, -1.5),   # crease under the lip
    (0, 814, 14, 7, 4.0),      # chin
]


def skull(y, a):
    """Point on the skin at height y and angle a (0 = straight ahead, +pi/2 = his left)."""
    w, d, z0 = spline(SKULL, y)
    s, c = sin(a), cos(a)
    # A slightly squarer outline than an ellipse gives the face a front plane.
    e = 2.25
    r = (abs(s) ** e + abs(c) ** e) ** (-1 / e)
    p = Vector((w * r * s, y, z0 + d * r * c))
    if c > 0:
        out = Vector((s * .55, 0, 1)).normalized()
        for bx, by, sx, sy, push in BUMPS:
            for side in ((1, -1) if bx else (1,)):
                k = exp(-.5 * (((p.x - side * bx) / sx) ** 2 + ((y - by) / sy) ** 2)) * push * smooth(0, .35, c)
                p += out * k if bx else Vector((0, 0, k))
    return p


face = Shape()
heights = [804 + 163 * (.5 - .5 * cos(pi * i / 13)) for i in range(14)]
heights = sorted(set([round(h, 1) for h in heights if h < 818 or h > 905] + list(range(818, 905, 4)) + [849.5, 851.5, 853.5, 855.5, 857.5]))
heights[0] = 804
N = 60


def turn(j):
    """Columns bunch up around the nose, where the shape changes fastest."""
    u = 2 * pi * j / N
    return u - .62 * sin(u)


rows = [[skull(y, turn(j)) for j in range(N)] for y in heights]
face.grid(rows, [[SKIN] * N for _ in rows])
face.cap(0, N, True)
face.cap((len(rows) - 1) * N, N)

tree = BVHTree.FromPolygons([Vector(p) for p in face.v], face.f)


def on_face(x, y, lift=0.):
    hit, normal, _, _ = tree.ray_cast(Vector((x, y, 200)), Vector((0, 0, -1)))
    if hit is None:
        raise ValueError((x, y))
    n = Vector((normal.x, normal.y, abs(normal.z)))
    return hit + n.normalized() * lift


AHEAD = Vector((0, 0, 1))
detail = Shape()  # ears' inner shade, eyes, brows and mouth share one mesh
for s in (1, -1):
    # Outer ear: a tilted dish with a rolled rim and a lobe.
    M = 20
    fwd, up = Vector((-s * .42, .10, .90)).normalized(), Vector((s * .10, 1, -.16)).normalized()
    out = up.cross(fwd).normalized() * 1
    if out.x * s < 0:
        out = -out
    centre = Vector((s * 71.5, 862, -3))

    def ear(q, a, h):
        w = 11.5 * (1 + .16 * cos(a)) * (1 - .10 * sin(a))
        return centre + up * (19 * q * cos(a) - 1) + fwd * (-w * q * sin(a)) + out * h
    prof = [(.55, -7), (.86, -4), (1, 1.5), (.98, 4.8), (.88, 6.2), (.76, 5), (.64, 2.2), (.35, .8), (.02, .8)]
    rows = [[ear(q, 2 * pi * j / M, h) for j in range(M)] for q, h in prof]
    face.grid(rows, [[SKIN] * M for _ in rows], toward=out)
    rows = [[ear(q, 2 * pi * j / M, h) for j in range(M)] for q, h in [(.64, 2.5), (.42, 1.6), (.02, 1.5)]]
    detail.grid(rows, [[mix(SKIN, SHADE, k)] * M for k in (.35, .9, 1)], toward=out)

# ---------------------------------------------------------------- eyes, brows, mouth


def lens(x):
    """Upper and lower lid height for x in -1..1 (inner to outer corner)."""
    k = max(0, 1 - abs(x) ** 2.3)
    return 11.2 * k ** .62 * (1 + .10 * x) + 1.6 * x, -8.6 * k ** .6 * (1 - .06 * x) + 1.6 * x


EX, EY, EW = 29.5, 872.5, 15.6


def eye_point(s, x, y, lift):
    return on_face(s * (EX + x), EY + y, lift)


def disc(s, cx, cy, rx, ry, lift, inner, outer, clip=True, top=None):
    """A filled ellipse on the eye, cut off by the lids; colour runs from its centre outwards."""
    K, rings = 24, (.02, .55, 1)
    rows, cols = [], []
    for q in rings:
        r, c = [], []
        for j in range(K):
            a = 2 * pi * j / K
            x, y = cx + rx * q * sin(a), cy + ry * q * cos(a)
            if clip:
                u = max(-.999, min(.999, x / EW))
                hi, lo = lens(u)
                x, y = u * EW, max(lo + .2, min(hi - .2, y))
            r.append(eye_point(s, x, y, lift))
            tone = mix(inner, outer, q)
            c.append(mix(tone, top, smooth(cy - ry * .2, cy + ry, y)) if top else tone)
        rows.append(r)
        cols.append(c)
    detail.grid(rows, cols, toward=AHEAD)


def ribbon(points, widths, color, lift, thick=1.0, steps=18, color2=None):
    """A tapered stroke laid on the skin through 2D points."""
    pts = [[i / (len(points) - 1), *p] for i, p in enumerate(points)]
    wid = [[i / (len(widths) - 1), w] for i, w in enumerate(widths)]
    rows, cols = [], []
    at = [spline(pts, i / steps) for i in range(steps + 1)]
    for i, (x, y) in enumerate(at):
        (xa, ya), (xb, yb) = at[max(0, i - 1)], at[min(steps, i + 1)]
        d = math.hypot(xb - xa, yb - ya)
        nx, ny = -(yb - ya) / d, (xb - xa) / d
        w = spline(wid, i / steps)[0]
        rows.append([on_face(x + nx * w * k, y + ny * w * k, lift + thick * (1 - k * k) - .5 * (abs(k) == 1)) for k in (-1, -.5, 0, .5, 1)])
        cols.append([mix(color, color2 or color, i / steps)] * 5)
    detail.grid(rows, cols, wrap=False, toward=AHEAD)


WHITE, IRIS, IRIS_LOW, PUPIL = lin(0xfffaf3), lin(0x6b3f22), lin(0xb87a3e), lin(0x140d10)
for s in (1, -1):
    K = 32
    rows, cols = [], []
    for q in (0, .5, .85, 1):  # white of the eye, shaded by the upper lid
        r, c = [], []
        for j in range(K):
            a = 2 * pi * j / K
            u = sin(a) * .999
            hi, lo = lens(u)
            mid = (hi + lo) / 2
            y = mid + ((hi if cos(a) > 0 else lo) - mid) * q
            r.append(eye_point(s, u * EW * (q * .999 + .001), y, .7))
            c.append(mix(WHITE, lin(0xb9a7ad), smooth(2.5, 10, y)))
        rows.append(r)
        cols.append(c)
    detail.grid(rows, cols, toward=AHEAD)
    cx = -1.2
    disc(s, cx, 1.2, 9.2, 10.4, 1.2, IRIS, LINE)
    disc(s, cx, .9, 8.0, 9.2, 1.6, IRIS_LOW, IRIS, top=LINE)
    disc(s, cx, 1.4, 4.4, 5.4, 2.0, PUPIL, PUPIL)
    disc(s, cx - 3.2 * s, 5.2, 2.7, 2.9, 2.5, lin(0xffffff), lin(0xffffff))
    disc(s, cx + 3.4 * s, -3.6, 1.4, 1.5, 2.5, lin(0xffe9cf), lin(0xffe9cf))
    lid = [(s * (EX + u * EW), EY + lens(u)[0] + .3) for u in (-.985, -.8, -.45, 0, .45, .8, .985)]
    ribbon(lid, [.5, 1.3, 1.7, 1.8, 1.8, 1.5, .5], LINE, 2.4, .8, 22)
    low = [(s * (EX + u * EW), EY + lens(u)[1] - .1) for u in (-.55, 0, .5, .97)]
    ribbon(low, [.15, .45, .7, .9], lin(0x8a4f3c), 1.6, .4, 16)
    ribbon([(s * (EX + u * 14), EY + 15.6 - 3.4 * u * u + 1.2 * u) for u in (-.75, 0, .9)], [.1, .55, .1], SHADE, .5, .3, 12)
    # Straight, confident brow with a tapered tail.
    ribbon([(s * 12, 891.5), (s * 24, 894), (s * 37, 895.6), (s * 50, 890)], [2.6, 3.8, 3.3, .5], LINE, 1.0, 1.7, 20, HAIR)

MOUTH = lin(0x7c2f2c)
ribbon([(-15.5, 836.6), (-9, 832.4), (0, 830.6), (9, 832.6), (17, 838.6)], [.3, 1.0, 1.35, 1.15, .35], MOUTH, .5, .7, 26)
ribbon([(15.6, 840.6), (17.6, 838.6), (18, 836.0)], [.15, .6, .15], SHADE, .5, .3, 8)
ribbon([(-6, 823.6), (0, 822.8), (6, 823.8)], [.1, .75, .1], SHADE, .4, .3, 10)
for s in (1, -1):
    ribbon([(s * 2.6, 848.6), (s * 4.6, 848.0), (s * 6.6, 849.2)], [.2, .75, .2], SHADE, .5, .2, 8)

# ---------------------------------------------------------------- hair
hair = Shape()
EDGE = [[a * pi / 180, y] for a, y in [(0, 941), (22, 943), (40, 937), (52, 922), (64, 908), (74, 884), (80, 870), (88, 872),
                                      (95, 886), (108, 884), (120, 866), (140, 852), (165, 846), (180, 845)]]
FADE = lin(0x6f4d3e)


def cap(u, a):
    """Close-cropped base: thin at the shaved sides, fuller on top."""
    edge = spline(EDGE, min(pi, abs(a)))[0]
    y = edge + (966.5 - edge) * u
    p = skull(y, a)
    n = Vector((p.x, (y - 885) * .9, p.z)).normalized()
    side = smooth(.6, 1.1, abs(a))
    thick = (1.2 + 6.5 * smooth(0, .75, u)) if abs(a) > .6 else 1.2 + 6.5 * smooth(0, .4, u)
    thick += 10 * smooth(944, 962, y) * smooth(-45, 5, p.z) * (1 - .5 * smooth(20, 55, abs(p.x)))  # body under the quiff
    return p + n * (thick * min(1, u * 14 + .02) - .8 * (u == 0)), y - edge, side


S = 64
rows, cols = [], []
for u in (0, .025, .08, .16, .26, .38, .5, .62, .74, .85, .93, .98, 1):
    r, c = [], []
    for j in range(S):
        a = 2 * pi * j / S
        a = a if a <= pi else a - 2 * pi
        p, above, side = cap(u, a)
        r.append(p)
        c.append(mix(HAIR, mix(FADE, HAIR, smooth(0, 38, above)), side))
    rows.append(r)
    cols.append(c)
hair.grid(rows, cols)
hair.cap(len(hair.v) - S, S)
CAP_VERTS = len(hair.v)


def clump(points, width, thick, light=0., sides=8, steps=9, root=.6, blunt=.0):
    """One lock: an almond section with a soft ridge, swept along a curve and tapering to a point."""
    pts = [[i / (len(points) - 1), *p] for i, p in enumerate(points)]
    at = [Vector(spline(pts, i / steps)) for i in range(steps + 1)]
    rows, cols = [], []
    for i, p in enumerate(at):
        t = i / steps
        along = (at[min(steps, i + 1)] - at[max(0, i - 1)]).normalized()
        out = p - Vector((0, 890, -6))
        out = (out - along * out.dot(along)).normalized()
        lat = along.cross(out)
        k = (root + (1 - root) * sin(min(1, t / .45) * pi / 2)) * (1 - max(0, (t - .45) / .55) ** 1.9 * (1 - blunt)) + .012
        r, c = [], []
        for j in range(sides):
            a = 2 * pi * j / sides
            h = cos(a)
            ridge = (abs(h) ** 1.7) * (1 if h > 0 else -.5)
            r.append(p + lat * ((sin(a) + .38 * max(0, h)) * width * k) + out * (ridge * thick * k))
            tone = mix(HAIR, STRAND, .25 + .75 * smooth(.1, .9, t) * (.6 + light))
            c.append(mix(tone, TIP, smooth(.55, 1, t) * (.25 + light) + .12 * max(0, h)))
        rows.append(r)
        cols.append(c)
    hair.grid(rows, cols)
    hair.cap(len(hair.v) - sides * (steps + 1), sides)


def wob(i, k=1.):
    """Repeatable variation so neighbouring locks never match."""
    return sin(i * 12.9898 + 4.1) * k


# Back of the head: broad layered locks that follow the skull down to the nape.
for ring, (y0, y1, count, spread, w) in enumerate([(938, 872, 7, 1.9, 19), (962, 904, 7, 2.3, 20)]):
    for i in range(count):
        a = pi + (i / (count - 1) - .5) * spread + (ring % 2) * .13
        q = a - 2 * pi if a > pi else a
        line = []
        for t in (0, .33, .66, 1):
            y = y0 + (y1 + wob(i + ring * 7, 4) - y0) * t
            p = skull(min(y, 962), q + .16 * t)
            n = Vector((p.x, (y - 885) * .8, p.z)).normalized()
            line.append(p + n * (4 + ring * 3 + 2.5 * sin(t * pi) - 2.5 * t))
        clump(line, w, 6, .10 * (i % 3 == 0))

# Upper sides: locks combed back over the fade.
for s in (1, -1):
    for i in range(3):
        z = 40 - i * 26
        line = []
        for t in (0, .35, .7, 1):
            zz, yy = z - 62 * t, 945 + i * 2 - 17 * t
            p = skull(yy, math.atan2(s * 70, zz))
            line.append(p + Vector((s, .4, 0)).normalized() * (1.5 + 5.5 * sin(t * pi) + 2 * t))
        clump(line, 12, 4.5, .1 * (i == 1), root=.15)

# Top: rows of locks swept back and towards his left, front rows riding over the ones behind.
for r, (z, y, lift, count, half) in enumerate([(-22, 966, 11, 5, 44), (14, 969, 25, 6, 50)]):
    for i in range(count):
        x = (i / (count - 1) - .5) * 2 * half + wob(i + r * 5, 2)
        drop = (x / 62) ** 2
        yy = y - 24 * drop
        k = 1 - .4 * abs(x) / half
        clump([(x, yy, z), (x + 3, yy + lift * k, z - 14), (x + 9, yy + lift * k * .8 - 2, z - 40), (x + 13 + wob(i, 3), yy - 12 - 12 * drop, z - 66)],
              18, 7.5, .15 * ((i + r) % 3 == 0))

# Quiff: the signature shape. Rises off the hairline, rolls back and leans to his left.
QUIFF = [  # x at the hairline, height, width, how far the tip travels sideways, highlight
    (-51, 25, 13, 8, .0), (-37, 38, 17, 15, .1), (-20, 47, 18, 20, .3), (-1, 50, 18, 22, .0), (18, 46, 18, 21, .25), (36, 37, 16, 15, .05), (50, 25, 12, 7, .0)]
for i, (x, h, w, lean, light) in enumerate(QUIFF):
    root = skull(944 - 9 * (abs(x) / 51) ** 2.4, math.atan2(x, 62))
    clump([(root.x, root.y - 2, root.z - 5), (root.x * 1.02 + lean * .05, root.y + h * .45, root.z + 8 * h / 50),
           (root.x + lean * .35, root.y + h * .95, root.z), (root.x + lean * .75, root.y + h * 1.08, root.z - 25),
           (root.x + lean + wob(i, 3), root.y + h * .62, root.z - 64)], w, 8.5, light, steps=11, root=.85)
# Narrow strands over the quiff break up the even rhythm.
for x, h, lean in [(-29, 45, 24), (9, 52, 28), (28, 43, 24)]:
    root = skull(945, math.atan2(x, 62))
    clump([(root.x, root.y + 3, root.z + 1), (root.x + 1, root.y + h * .5, root.z + 12), (root.x + lean * .5, root.y + h * 1.04, root.z + 3),
           (root.x + lean, root.y + h * 1.14, root.z - 24), (root.x + lean * 1.3, root.y + h * .96, root.z - 48)], 6, 5, .45, sides=6)

# Contact shading baked into the hair colours.
bvh = BVHTree.FromPolygons([Vector(p) for p in hair.v], hair.f)
ob = hair.build('RosterHair', material('RosterHair', (1, 1, 1), .52, True))
normals = [Vector((n.vector.x, n.vector.z, -n.vector.y)) for n in ob.data.vertex_normals]
RAYS = []
for i in range(28):
    h, a = 1 - (i + .5) / 28, i * 2.39996
    RAYS.append(Vector((math.sqrt(1 - h * h) * cos(a), h, math.sqrt(1 - h * h) * sin(a))))
attr = ob.data.color_attributes['Color']
for i, (p, n) in enumerate(zip(hair.v, normals)):
    quat = Vector((0, 1, 0)).rotation_difference(n)
    blocked = 0
    for d in RAYS:
        d = quat @ d
        hit = bvh.ray_cast(Vector(p) + n * .6, d, 26)
        if hit[0] is not None:
            blocked += 1 - hit[3] / 26
    k = 1 - .55 * min(1, 1.25 * blocked / len(RAYS))
    attr.data[i].color = (*[c * k for c in hair.c[i]], 1)

face.build('RosterSkin', material('RosterSkin', SKIN, .72), False)
detail.build('RosterFace', material('RosterFace', (1, 1, 1), .38, True))

import bmesh
for o in COL.objects:  # consistent outward normals and no hidden duplicates
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bad = sum(1 for f in bm.faces if f.calc_area() < 1e-12)
    bm.to_mesh(o.data)
    print('PART', o.name, 'tris', sum(len(f.verts) - 2 for f in bm.faces), 'zero-area', bad)
    bm.free()

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'jerry-head.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'head.glb'), export_format='GLB', export_yup=True, export_texcoords=False,
                          export_normals=True, export_vertex_color='ACTIVE', export_animations=False)
