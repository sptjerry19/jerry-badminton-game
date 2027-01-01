"""Edges of each character over grey, front and three-quarter. blender -b --factory-startup --python wire.py -- <out dir> <glb> ..."""
import os, sys, math, bpy
out, *files = sys.argv[sys.argv.index('--') + 1:]
os.makedirs(out, exist_ok=True)
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(f))
    sc = bpy.context.scene
    meshes = [(o.data, o.matrix_world.copy()) for o in sc.objects if o.type == 'MESH']
    for o in list(sc.objects): bpy.data.objects.remove(o)
    def mat(n, c):
        m = bpy.data.materials.new(n); m.diffuse_color = (*c, 1); return m
    grey, black = mat('g', (.75, .75, .75)), mat('b', (.03, .05, .12))
    for k, deg in enumerate((0, 45)):
        e = bpy.data.objects.new('T%d' % k, None); sc.collection.objects.link(e)
        e.rotation_euler.z = math.radians(deg); e.location.x = k * .62
        for me, m in meshes:
            for wire in (False, True):
                d = me.copy(); d.materials.clear(); d.materials.append(black if wire else grey)
                o = bpy.data.objects.new('o', d); sc.collection.objects.link(o); o.parent = e; o.matrix_basis = m
                if wire:
                    w = o.modifiers.new('w', 'WIREFRAME'); w.thickness = .0007; w.offset = 1; w.use_even_offset = False
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'FLAT'; sc.display.shading.color_type = 'MATERIAL'
    sc.view_settings.view_transform = 'Standard'; sc.display.shading.background_type = 'WORLD'
    sc.world = bpy.data.worlds.new('W'); sc.world.color = (1, 1, 1)
    cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.rotation_euler = (math.radians(90), 0, 0); cam.location = (.31, -5, .5); cam.data.ortho_scale = 1.3
    sc.render.resolution_x, sc.render.resolution_y = 1300, 1080
    sc.render.filepath = os.path.abspath(os.path.join(out, os.path.splitext(os.path.basename(f))[0] + '-wire.png'))
    bpy.ops.render.render(write_still=True)
