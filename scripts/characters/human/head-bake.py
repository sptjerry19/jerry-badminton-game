"""Bakes how much open sky every place of the players' heads sees. Usage: blender --background --factory-startup --python head-bake.py -- <folder>

Reads <folder>/<id>.json, written by build.mjs with HEADS set, and writes <folder>/<id>-sky.png in the picture of the head.
"""
import bpy, glob, json, os, sys
folder = sys.argv[sys.argv.index('--') + 1]
SIZE = 1024

def add(name, part, uv=False):
    mesh = bpy.data.meshes.new(name); at, index = part['at'], part['index']
    mesh.from_pydata([(at[i], -at[i + 2], at[i + 1]) for i in range(0, len(at), 3)], [], [index[i:i + 3] for i in range(0, len(index), 3)])
    if uv:
        layer = mesh.uv_layers.new(name='head')
        for loop in mesh.loops: layer.data[loop.index].uv = (part['uv'][loop.vertex_index * 2], part['uv'][loop.vertex_index * 2 + 1])
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    o = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(o); return o

for file in sorted(glob.glob(os.path.join(folder, '*.json'))):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene; data = json.load(open(file)); scene.render.engine = 'CYCLES'; scene.cycles.samples = 96; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = False
    world = bpy.data.worlds.new('sky'); scene.world = world; world.light_settings.distance = .045
    head = add('head', data['head'], True)
    for i, part in enumerate(data['around']): add(f'around{i}', part)
    picture = bpy.data.images.new('sky', SIZE, SIZE, float_buffer=False); material = bpy.data.materials.new('head'); material.use_nodes = True
    node = material.node_tree.nodes.new('ShaderNodeTexImage'); node.image = picture; material.node_tree.nodes.active = node; head.data.materials.append(material)
    bpy.context.view_layer.objects.active = head; head.select_set(True)
    bpy.ops.object.bake(type='AO', margin=8, use_clear=True)
    picture.filepath_raw = os.path.join(folder, data['id'] + '-sky.png'); picture.file_format = 'PNG'; picture.save(); print('baked', data['id'])
