"""PROTOTYPE - NOT FOR PRODUCTION. A stylised number 10 player: head and black jersey after two reference photos.

blender --background --factory-startup --python build.py -- <parts.glb> <so-10.blend>
"""
import os
import sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, '../../scripts/characters'))
sys.dont_write_bytecode = True
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import gear
import heads
from kit import *

glb, blend = sys.argv[sys.argv.index('--') + 1:]
BLACK, TONE, PINK, SNOW = lin(0x17161d), lin(0x37323f), lin(0xe0357f), lin(0xf4f2f8)

heads.STYLES['So10'] = dict(
    jaw=1.07, chin=5.5, cheek=1.0, nose=6.6, eye=(28, 872, 14.2, 7.6, 6.0, .3), lash=.7, flick=0,
    iris=(0x24150f, 0x5a3a28), line=0x1c1516, brow=([(11.5, 890.2), (24, 892), (37, 891.6), (49, 886.6)], [2.5, 3.7, 3.0, .5]),
    mouth=([(-17.5, 831.2), (-8, 830.8), (0, 829.8), (8, 830.8), (17.5, 831.6)], 0x5e2a28, 1.0),
    hair=(0x0e0d11, 0x1c1a20, 0x3a363f), fade=0x2b2524)


class Player(heads.Head):
    def skull(self, y, a):
        p = super().skull(y, a)
        p.x *= .95  # a longer face than the other four
        p.y -= 7 * smooth(846, 808, y)
        if cos(a) > 0:  # broader nose wings and a fuller mouth
            for side in (1, -1):
                p.z += 2.6 * math.exp(-.5 * (((p.x - side * 8.6) / 3.8) ** 2 + ((y - 851.5) / 3.6) ** 2))
            p.z += 1.6 * math.exp(-.5 * ((p.x / 11) ** 2 + ((y - 830) / 5.5) ** 2))
        return p

    def features(self):
        upper, lower = lin(0xb56c55), lin(0xcb8262)
        self.stroke([(-16, 831.4), (-5, 832.9), (0, 832.2), (5, 832.9), (16, 831.8)], [.3, 1.5, 1.3, 1.5, .3], upper, .3, .7, 24)
        self.stroke([(-13, 828.8), (0, 826.8), (13, 829)], [.3, 2.0, .3], lower, .3, .9, 22)
        super().features()

    def top(self, x, z, lift):
        k = 1
        while (hit := self.tree.ray_cast(Vector((x * k, 1200, z * k)), Vector((0, -1, 0)))[0]) is None or hit.y < 915:
            k -= .03  # past the edge of the skull: come back in
        return hit + Vector((x * .004, 1, 0)).normalized() * lift

    def hair_so10(self):
        """Short black hair, clean at the sides, combed over from a parting on his right."""
        self.crop([(0, 943), (18, 945), (32, 943), (43, 930), (52, 911), (62, 899), (72, 884), (80, 869), (87, 870), (95, 886), (108, 884),
                   (122, 868), (142, 855), (165, 848), (180, 847)], base=1.4, top=6.5, fade=26)
        self.nape([(936, 884, 9, 2.3, 15), (958, 908, 8, 2.5, 18)])
        for s in (1, -1):  # upper sides, brushed back
            for i in range(4):
                line = []
                for t in (0, .35, .7, 1):
                    zz, yy = 46 - i * 24 - 50 * t, 940 + i * 2 - 12 * t
                    line.append(self.skull(yy, math.atan2(s * 70, zz)) + Vector((s, .4, 0)).normalized() * (2 + 4.5 * sin(t * pi) + 2 * t))
                self.lock(line, 13, 2.6, .1 * (i == 1), root=.3, blunt=.1)
        for i, z in enumerate((-54, -40, -26, -12, 2, 16)):  # combed over, back rows first
            x0 = -46 + 3 * wob(i)
            self.lock([self.top(x0, z + 6, 3), self.top(x0 + 22, z + 4, 8.5), self.top(4, z, 10), self.top(30, z - 5, 8.5), self.top(52, z - 12, 4)],
                      14, 5, .25 * (i % 3 == 1), steps=12, root=.5, blunt=.15, lean=.15)
        for i, (x, h, light) in enumerate([(-43, 8, .0), (-31, 14, .15), (-18, 18, .0), (-4, 20, .25), (10, 20, .05), (24, 17, .2), (37, 12, .0)]):  # front, lifted and brushed back to his left
            root = self.skull(944 - 7 * (abs(x) / 44) ** 3, math.atan2(x, 64))
            self.lock([(root.x, root.y - 3, root.z - 4), (root.x + 1, root.y + h * .7, root.z + 3), (root.x + 6, root.y + h * 1.12, root.z - 9),
                       (root.x + 13, root.y + h * 1.15, root.z - 30), (root.x + 19 - .2 * max(0, x), root.y + h * .8 + 3, root.z - 54)], 14, 5.5, light, steps=12, root=.85, lean=.12, blunt=.1)
        root = self.skull(946, math.atan2(22, 64))  # a tuft that stands up at the front
        self.lock([(root.x - 4, root.y + 8, root.z - 4), (root.x + 4, root.y + 22, root.z - 7), (root.x + 16, root.y + 25, root.z - 14), (root.x + 27, root.y + 19, root.z - 24)], 5, 4, .5, sides=6, root=.5)


def jersey():
    parts = gear.torso()
    body, tree = parts['Torso_Jacket'], parts['Torso_Jacket'].tree()
    trim = Shape()
    ring = [(779, 1.10), (781, 1.17), (785, 1.18), (789, 1.10), (790.5, 1.02), (789, .95)]
    trim.lathe([[y, 44 * k, 40.5 * k] for y, k in ring], BLACK, 36, close=False)
    trim.lathe([[789, 41.8, 38.5], [780, 40.5, 37]], BLACK, 36, close=False)
    trim.f[-36:] = [f[::-1] for f in trim.f[-36:]]
    front = lambda x, y: ((x, y, 300), (0, 0, -1))
    back = lambda x, y: ((x, y, -300), (0, 0, 1))
    def draw(points, widths, color, lift=.6, steps=14, side=front):
        trim.ribbon(tree, side, points, widths, color, lift, .35, steps)
    # Large tone-on-tone feathers across the belly.
    for pts, w in [([(-30, 706), (6, 690), (44, 650), (58, 588)], [.4, 13, 17, .4]), ([(-52, 672), (-14, 656), (22, 616), (34, 548)], [.4, 14, 18, .4]),
                   ([(-66, 628), (-36, 612), (-4, 574), (6, 508)], [.4, 13, 17, .4])]:
        draw(pts, w, TONE, .35, 26)
    # White stripe from his right shoulder to the middle.
    draw([(-79, 756), (-44, 684), (-8, 610)], [4.6, 4.6, 4.6], SNOW, 1.0, 26)
    # Three claw marks under his left shoulder.
    for (a, b), color in zip([((57, 763), (35, 736)), ((69, 757), (47, 729)), ((80, 749), (59, 721))], (SNOW, PINK, PINK)):
        mid = ((a[0] + b[0]) / 2 + 3.5, (a[1] + b[1]) / 2 - 3.5)
        draw([a, mid, b], [2.6, 2.2, .2], color, 1.0, 14)
    # A simple winged bird on the chest: three feathers, a body, a head with a comb and a beak.
    for a, m, b, w in [((26, 713), (39, 703), (55, 697), 2.6), ((29, 704), (41, 695), (55, 690), 2.4), ((33, 696), (44, 688), (55, 684), 2.1)]:
        draw([a, m, b], [.2, w, w * .5], SNOW, 1.0, 14)
    draw([(56, 679), (60, 690), (60, 700), (65, 709)], [.3, 3.6, 4.2, 3.4], SNOW, 1.1, 16)
    draw([(66, 707), (70, 706), (74.5, 703)], [2.6, 1.6, .2], SNOW, 1.15, 8)
    for x in (60.5, 64.5, 68.5):
        draw([(x, 709), (x - .6, 713), (x - 2.4, 716.5)], [1.7, 1.3, .2], SNOW, 1.1, 6)
    # Number 10 on the back; seen from behind, his left (+x) comes first.
    def lay(rows, color, lift):
        out = []
        for row in rows:
            r = []
            for x, y in row:
                hit, n, _, _ = tree.ray_cast(Vector((x, y, -300)), Vector((0, 0, 1)))
                r.append(hit + (n if n.z < 0 else -n) * lift)
            out.append(r)
        trim.grid(out, color, wrap=False, toward=Vector((0, 0, -1)))
    def digits(grow, color, lift):
        g, lo, hi = grow, 596, 702
        ys = [lo - g + (hi - lo + 2 * g) * i / 16 for i in range(17)]
        lay([[(x, y) for x in (36 + g, 29.5, 23 - g)] for y in ys], color, lift)  # stem of the 1
        lay([[(35 + t * (16 + g), hi + g - t * 15 + 0), (35 + t * (16 + g), hi - 17 - g - t * 11 + t * g)] for t in (0, .5, 1)], color, lift)  # its flag
        def oval(k):
            rx, ry = 27.5 + g - k * (13.5 + 2 * g), 53 + g - k * (14 + 2 * g)
            sq = lambda v: math.copysign(abs(v) ** .72, v)
            return [(-19 + rx * sq(sin(2 * pi * j / 48)), 649 + ry * sq(cos(2 * pi * j / 48))) for j in range(49)]
        lay([oval(k) for k in (0, .5, 1)], color, lift)
    digits(3.2, PINK, .8)
    digits(0, SNOW, 1.5)
    return {'Torso_Jacket': body, 'Torso_Cloth': trim}


def sleeve():
    parts = gear.sleeve()
    body, trim = parts['Arm_L_Jacket'], Shape()
    trim.lathe([[y, r, r, x, 0] for y, r, x in [(664.5, 33, 129), (663, 39.5, 129.2), (664.5, 41.8, 128.8), (680, 42.4, 125.4), (681.5, 41, 125)]], PINK, 26, close=False)
    for y in (685, 691, 697):
        c = 124.5 - (y - 682) * 5 / 18
        trim.lathe([[y - 1.5, 40.2, 40.2, c, 0], [y - 1.2, 41.6, 41.6, c, 0], [y + 1.2, 41.6, 41.6, c, 0], [y + 1.5, 40.2, 40.2, c, 0]], SNOW, 26, close=False)
    return {'Arm_L_Jacket': body, 'Arm_L_Cloth': trim}


# The photos end at the chest: shorts, shoes and racket follow the jersey's colours.
gear.SHORTS, gear.TICK, gear.SIDE, gear.SIDE_EDGE = BLACK, BLACK, PINK, SNOW
shorts_leg = gear.shorts_leg
gear.shorts_leg = lambda flip: shorts_leg(True)  # without the shop's tick
gear.UPPER, gear.ACCENT, gear.HEEL = lin(0xe9ecff), PINK, BLACK
gear.FRAME, gear.FRAME2 = PINK, BLACK
plain = jersey()
gear.torso, gear_sleeve = (lambda: plain), sleeve()
gear.sleeve = lambda: gear_sleeve


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


gear.build(collection('COL_Gear'), material('Cloth', (1, 1, 1), .75), material('Jacket', (1, 1, 1), .75))
Player('So10').export(collection('COL_So10'), material('RosterSkin', heads.SKIN, .72, False), material('RosterFace', (1, 1, 1), .38), material('RosterHair', (1, 1, 1), .52))
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True, export_texcoords=False, export_normals=True,
                          export_vertex_color='ACTIVE', export_animations=False)
