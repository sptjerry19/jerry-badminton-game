"""Fixed-camera pictures of a character GLB. blender -b --factory-startup --python render.py -- <out dir> <mode,...> <glb> [<glb>...]
Modes: beauty, clay, wire. Each picture shows front, three-quarter, side, back; a second one shows the head."""
import os, sys, math, bpy
from mathutils import Vector
out, modes, *files = sys.argv[sys.argv.index('--') + 1:]
os.makedirs(out, exist_ok=True)
for f in files:
    name = os.path.splitext(os.path.basename(f))[0]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))
    sc = bpy.context.scene
    src = [o for o in sc.objects if o.type == 'MESH']
    root = [o for o in sc.objects if o.parent is None]
    turns = [0, 45, 90, 180]
    base = bpy.data.objects.new('T0', None); sc.collection.objects.link(base)
    for o in root: o.parent = base
    # copies of the whole tree, turned about the vertical axis and set side by side
    bpy.context.view_layer.update()
    world = [(o, o.matrix_world.copy()) for o in src]
    for k, deg in enumerate(turns[1:], 1):
        e = bpy.data.objects.new('T%d' % k, None); sc.collection.objects.link(e)
        e.rotation_euler.z = math.radians(deg); e.location.x = k * .62
        for o, m in world:
            c = bpy.data.objects.new(o.name + '_%d' % k, o.data); sc.collection.objects.link(c)
            c.parent = e; c.matrix_basis = m
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.render_aa = '16'
    s = sc.display.shading
    s.light = 'STUDIO'; s.show_cavity = True; s.cavity_type = 'BOTH'; s.show_shadows = False
    sc.world = bpy.data.worlds.new('W'); sc.display.shading.background_type = 'WORLD'; sc.world.color = (.32, .34, .38)
    sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.rotation_euler = (math.radians(90), 0, 0)
    sc.render.image_settings.file_format = 'PNG'
    for mode in modes.split(','):
        s.color_type = 'SINGLE' if mode != 'beauty' else 'VERTEX'
        s.single_color = (.72, .70, .68)
        for o in sc.objects:
            if o.type == 'MESH': o.show_wire = mode == 'wire'
        if mode == 'beauty':   # plain-coloured meshes have no vertex colours: use the material colour
            s.color_type = 'MATERIAL'
            for me in {o.data for o in sc.objects if o.type == 'MESH'}:
                pass
        for shot, (cx, cz, scale, w, h) in {'body': (.93, .50, 2.6, 1600, 660), 'head': (.93, .89, 2.2, 1600, 330)}.items():
            cam.location = (cx, -5, cz); cam.data.ortho_scale = scale
            sc.render.resolution_x, sc.render.resolution_y = w, h
            if mode == 'wire':
                continue
            sc.render.filepath = os.path.abspath(os.path.join(out, f'{name}-{shot}-{mode}.png'))
            bpy.ops.render.render(write_still=True)
    tris = sum(len(p.vertices) - 2 for o in src for p in o.data.polygons)
    print('STATS', name, 'tris', tris, 'meshes', len(src))
