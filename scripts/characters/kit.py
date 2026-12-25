"""Shared modelling helpers. Everything is modelled in the game's millimetres: Y up, Z forward, +X the player's left."""
import math
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sin, cos, pi = math.sin, math.cos, math.pi
AHEAD = Vector((0, 0, 1))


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


def wob(i, k=1.):
    """Repeatable variation so neighbouring shapes never match."""
    return sin(i * 12.9898 + 4.1) * k


def spline(rows, x):
    """Catmull-Rom through rows keyed by their first column."""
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


def along(points, t):
    """Point at t in 0..1 on a smooth curve through evenly spaced points."""
    return spline([[i / (len(points) - 1), *p] for i, p in enumerate(points)], t)


RAYS = []
for _i in range(28):
    _h, _a = 1 - (_i + .5) / 28, _i * 2.39996
    RAYS.append(Vector((math.sqrt(1 - _h * _h) * cos(_a), _h, math.sqrt(1 - _h * _h) * sin(_a))))


class Shape:
    """Vertices, faces and linear vertex colours collected before they become one Blender mesh."""
    def __init__(self):
        self.v, self.f, self.c = [], [], []
        self.flipped = False

    def grid(self, rows, colors, wrap=True, toward=None):
        """Skin rows of points. Faces turn towards `toward`, or away from each row's middle for a tube."""
        n, base = len(rows[0]), len(self.v)
        if not isinstance(colors, list):
            colors = [[colors] * n for _ in rows]
        turn = 0
        for a, b in zip(rows, rows[1:]):
            mid = sum((Vector(p) for p in (*a, *b)), Vector()) / (2 * n)
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                p, q, t, u = (Vector(x) for x in (a[j], a[k], b[k], b[j]))
                turn += (t - p).cross(u - q).dot(toward or (p + q + t + u) / 4 - mid)
        flip = self.flipped = turn < 0
        for r, c in zip(rows, colors):
            self.v += [tuple(p) for p in r]
            self.c += c
        for i in range(len(rows) - 1):
            for j in range(n if wrap else n - 1):
                k = (j + 1) % n
                q = (base+i*n+j, base+i*n+k, base+(i+1)*n+k, base+(i+1)*n+j)
                self.f.append(q[::-1] if flip else q)

    def cap(self, start, n, flip=False):
        """Close the ring of n points at `start` of the grid added last; `flip` for its first ring."""
        q = tuple(range(start, start + n))
        self.f.append(q[::-1] if flip != self.flipped else q)

    def lathe(self, rows, color, n=24, x=0, close=True):
        """Rings of [height, radius x, radius z, centre x, centre z]."""
        start = len(self.v)
        pts = []
        for r in rows:
            y, a, b, cx, cz = (*r, *(0,) * (5 - len(r)))
            pts.append([(x + cx + a * sin(2 * pi * j / n), y, cz + b * cos(2 * pi * j / n)) for j in range(n)])
        self.grid(pts, color)
        if close:
            self.cap(start, n, True)
            self.cap(len(self.v) - n, n)

    def tree(self):
        return BVHTree.FromPolygons([Vector(p) for p in self.v], self.f)

    def ribbon(self, tree, origin, points, widths, color, lift, thick=1.0, steps=18, color2=None):
        """A tapered stroke laid on a surface. `origin(u, v)` gives the ray (start, direction) for each 2D point."""
        at = [along(points, i / steps) for i in range(steps + 1)]
        wid = [[i / (len(widths) - 1), w] for i, w in enumerate(widths)]
        rows, cols, facing = [], [], Vector()
        for i, (x, y) in enumerate(at):
            (xa, ya), (xb, yb) = at[max(0, i - 1)], at[min(steps, i + 1)]
            d = math.hypot(xb - xa, yb - ya)
            nx, ny = -(yb - ya) / d, (xb - xa) / d
            w = max(.02, spline(wid, i / steps)[0])
            row = []
            for k in (-1, -.5, 0, .5, 1):
                start, ray = origin(x + nx * w * k, y + ny * w * k)
                hit, normal, _, _ = tree.ray_cast(Vector(start), Vector(ray))
                if hit is None:
                    raise ValueError(('stroke misses the surface', x, y))
                if normal.dot(ray) > 0:
                    normal = -normal
                facing -= Vector(ray)
                row.append(hit + normal * (lift + thick * (1 - k * k) - .5 * (abs(k) == 1)))
            rows.append(row)
            cols.append([mix(color, color2 or color, i / steps)] * 5)
        self.grid(rows, cols, wrap=False, toward=facing.normalized())

    def mirrored(self):
        out = Shape()
        out.v, out.c = [(-x, y, z) for x, y, z in self.v], list(self.c)
        out.f = [f[::-1] for f in self.f]
        return out

    def build(self, name, collection, material, color=True):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x / 1000, -z / 1000, y / 1000) for x, y, z in self.v], [], self.f)
        if me.validate():
            raise ValueError(name + ' has broken faces')
        me.shade_smooth()
        if color:
            a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            for d, c in zip(a.data, self.c):
                d.color = (*c, 1)
            me.color_attributes.active_color = a
        ob = bpy.data.objects.new(name, me)
        me.materials.append(material)
        collection.objects.link(ob)
        ob['tris'] = sum(len(f) - 2 for f in self.f)
        return ob


def shade(objects, shapes, reach, strength, gain, cloth=False):
    """Bake contact shading into the colours of `objects`, made from the first `shapes`; the other shapes only cast it. Cloth also dims where it faces up, like the body."""
    v, f = [], []
    for s in shapes:
        f += [tuple(i + len(v) for i in q) for q in s.f]
        v += [Vector(p) for p in s.v]
    tree = BVHTree.FromPolygons(v, f)
    for ob, s in zip(objects, shapes):
        attr = ob.data.color_attributes['Color']
        normals = [Vector((n.vector.x, n.vector.z, -n.vector.y)) for n in ob.data.vertex_normals]
        for i, (p, n) in enumerate(zip(s.v, normals)):
            quat = Vector((0, 1, 0)).rotation_difference(n)
            blocked = 0
            for d in RAYS:
                hit = tree.ray_cast(Vector(p) + n * .6, quat @ d, reach)
                if hit[0] is not None:
                    blocked += 1 - hit[3] / reach
            k = 1 - strength * min(1, gain * blocked / len(RAYS))
            if cloth:
                k *= 1 - .26 * max(0, n.y)
            attr.data[i].color = (*[c * k for c in s.c[i]], 1)


def material(name, color, rough, vertex=True):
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
