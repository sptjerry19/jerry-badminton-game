"""Quick clay look at modelled parts. blender -b --factory-startup --python part.py -- <out.png> <what>"""
import sys, os, math
sys.path.insert(0, os.path.abspath('scripts/characters'))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import body
from kit import *
out, what = sys.argv[sys.argv.index('--') + 1:][:2]
sc = bpy.context.scene
m = material('Skin', (1, 1, 1), .62)
if what == 'hands':
    items = [('free', body.free_hand(False), (157, 475, 30)), ('grip', body.grip(False), (0, 0, 0))]
    span = 100
elif what == 'limbs':
    items = [(n, getattr(body, n)(False), None) for n in ('upper_arm', 'lower_arm', 'thigh', 'shin', 'neck')]
    span = 260
turns, i = (0, 60, 120, 180, 240, 300), 0
for r, (n, s, mid) in enumerate(items):
    if mid is None:
        mid = tuple((min(p[k] for p in s.v) + max(p[k] for p in s.v)) / 2 for k in range(3))
    s.v = [tuple(a - b for a, b in zip(p, mid)) for p in s.v]
    ob = s.build(n, sc.collection, m); shade([ob], [s], 14, .42, 1.1)
    print('PART', n, ob['tris'])
    for k, d in enumerate(turns):
        c = ob if k == 0 else bpy.data.objects.new(n + str(k), ob.data)
        if k: sc.collection.objects.link(c)
        c.rotation_euler.z = math.radians(d); c.location = (k * span / 1000, 0, -r * span / 1000)
sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading
sh.light = 'STUDIO'; sh.show_cavity = True; sh.color_type = 'VERTEX' if 'color' in sys.argv else 'SINGLE'; sh.single_color = (.72, .7, .68)
sc.view_settings.view_transform = 'Standard'
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
w, h = 6 * span, len(items) * span
cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(w, h) / 1000; cam.rotation_euler = (math.radians(90), 0, 0)
cam.location = (2.5 * span / 1000, -3, -(len(items) - 1) / 2 * span / 1000)
sc.render.resolution_x, sc.render.resolution_y = 1500, int(1500 * h / w); sc.render.filepath = os.path.abspath(out)
bpy.ops.render.render(write_still=True)
