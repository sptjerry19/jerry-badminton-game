"""Blender half of blend.mjs. Usage: blender --background --factory-startup --python blend.py -- <athlete.json> <out.blend> [turntable.png]"""
import bpy, json, math, os, sys
from mathutils import Matrix, Vector
source, out, *more = sys.argv[sys.argv.index('--') + 1:]
data = json.load(open(source)); bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
up = lambda p: Vector((p[0], -p[2], p[1]))  # the game has +Y up and the model faces +Z; Blender has +Z up and its front is -Y

def collection(name):
    c = bpy.data.collections.new(name); scene.collection.children.link(c); return c
body, studio = collection('COL_' + data['id']), collection('COL_Studio')

# ---- Bones: each points to the joint that follows it.
FOLLOWS = {'hips': 'spine', 'spine': 'neck', 'torso': 'neck', 'neck': 'head'}
for s in 'LR':
    FOLLOWS.update({f'clav{s}': f'arm{s}', f'arm{s}': f'fore{s}', f'hum{s}': f'fore{s}', f'fore{s}': f'hand{s}', f'twist{s}': f'hand{s}', f'hand{s}': f'finger3-1{s}', f'leg{s}': f'knee{s}', f'knee{s}': f'ankle{s}', f'ankle{s}': f'toe{s}'})
    FOLLOWS.update({f'finger{f}-{j}{s}': f'finger{f}-{j + 1}{s}' for f in range(1, 6) for j in (1, 2)})
PARENT = {'torso': 'hips', 'spine': 'hips', 'head': 'torso', 'neck': 'torso'}
for s in 'LR':
    PARENT.update({f'clav{s}': 'torso', f'arm{s}': f'clav{s}', f'hum{s}': f'clav{s}', f'elbow{s}': f'hum{s}', f'fore{s}': f'arm{s}', f'twist{s}': f'fore{s}', f'hand{s}': f'fore{s}', f'leg{s}': 'hips', f'groin{s}': 'hips', f'knee{s}': f'leg{s}', f'shank{s}': f'leg{s}', f'ankle{s}': f'knee{s}', f'toe{s}': f'ankle{s}'})
    PARENT.update({f'finger{f}-{j}{s}': f'finger{f}-{j - 1}{s}' if j > 1 else f'hand{s}' for f in range(1, 6) for j in (1, 2, 3)})
places = {b['name']: up(b['at']) for b in data['bones']}
rig = bpy.data.objects.new('ARM_' + data['id'], bpy.data.armatures.new('ARM_' + data['id'])); body.objects.link(rig); bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for name, at in places.items():
    b = rig.data.edit_bones.new(name); b.head = at; to = places.get(FOLLOWS.get(name)); b.tail = to if to and (to - at).length > .004 else at + Vector((0, 0, .03))
for name, parent in PARENT.items(): rig.data.edit_bones[name].parent = rig.data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT'); rig.show_in_front = True

# ---- Materials, one for every look.
made = {}
def material(look):
    key = json.dumps(look, sort_keys=True)
    if key in made: return made[key]
    m = bpy.data.materials.new('MAT_' + look['name']); m.use_nodes = True; nodes, links = m.node_tree.nodes, m.node_tree.links; shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED'); shader.inputs['Roughness'].default_value = look['rough']
    def picture(slot, plain):
        n = nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(data['pictures'], look['maps'][slot] + '.webp'), check_existing=True); n.label = slot
        if plain: n.image.colorspace_settings.name = 'Non-Color'
        return n
    def times(a, b):
        n = nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = 'MULTIPLY'; n.inputs[0].default_value = 1; links.new(a, n.inputs[6])
        if isinstance(b, tuple): n.inputs[7].default_value = b
        else: links.new(b, n.inputs[7])
        return n.outputs[2]
    paint = nodes.new('ShaderNodeVertexColor'); paint.layer_name = 'paint'; colour = times(paint.outputs['Color'], (*look['colour'], 1))
    if 'map' in look['maps']:
        n = picture('map', False); colour = times(colour, n.outputs['Color'])
        if look['cut']: links.new(n.outputs['Alpha'], shader.inputs['Alpha'])
    links.new(colour, shader.inputs['Base Color'])
    if 'normalMap' in look['maps']:
        n = nodes.new('ShaderNodeNormalMap'); links.new(picture('normalMap', True).outputs['Color'], n.inputs['Color']); links.new(n.outputs['Normal'], shader.inputs['Normal'])
    if 'roughnessMap' in look['maps']:
        n = nodes.new('ShaderNodeSeparateColor'); links.new(picture('roughnessMap', True).outputs['Color'], n.inputs['Color']); links.new(n.outputs['Green'], shader.inputs['Roughness'])
    made[key] = m; return m

# ---- Meshes, in the pose in which the bones are at rest. The racket stands in the fist.
G, F, A = (Vector((-p[0], p[1], p[2])) for p in (data['rest'][k] for k in 'GFA')); Z = F.cross(A); fist = Matrix(((F.x, A.x, Z.x, G.x), (F.y, A.y, Z.y, G.y), (F.z, A.z, Z.z, G.z), (0, 0, 0, 1)))
names = [b['name'] for b in data['bones']]; faces = 0
for part in data['parts']:
    at = [Vector(part['at'][i:i + 3]) for i in range(0, len(part['at']), 3)]; held = part['group'] == 'Racket'; index = part.get('index') or list(range(len(at)))
    if held: at = [fist @ p for p in at]
    mesh = bpy.data.meshes.new(part['name']); mesh.from_pydata([up(p) for p in at], [], [index[i:i + 3] for i in range(0, len(index), 3)]); mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons)); faces += len(mesh.polygons)
    if part.get('uv'):
        layer = mesh.uv_layers.new(name='uv')
        for loop in mesh.loops: layer.data[loop.index].uv = (part['uv'][loop.vertex_index * 2], 1 - part['uv'][loop.vertex_index * 2 + 1])
    paint = mesh.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT'); c = part.get('colour')
    for i in range(len(at)): paint.data[i].color = (*c[i * 3:i * 3 + 3], 1) if c else (1, 1, 1, 1)
    mesh.materials.append(material(part['material'])); o = bpy.data.objects.new('SM_' + part['name'], mesh); body.objects.link(o)
    groups = {}
    def bind(i, bone, w):
        if w > 0: groups.setdefault(bone, o.vertex_groups.get(bone) or o.vertex_groups.new(name=bone)).add([i], w, 'ADD')
    for i in range(len(at)):
        if part.get('joints'):
            for k in range(4): bind(i, names[part['joints'][i * 4 + k]], part['weights'][i * 4 + k])
        else: bind(i, 'handR' if held else 'head', 1)
    o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig

# ---- Studio: one key, one rim, a soft sky, and a camera that four markers turn about the athlete.
def light(name, kind, power, at, size):
    l = bpy.data.lights.new('LGT_' + name, kind); l.energy = power; l.size = size; o = bpy.data.objects.new('LGT_' + name, l); studio.objects.link(o); o.location = at; o.rotation_euler = (Vector((0, 0, .5)) - o.location).to_track_quat('-Z', 'Y').to_euler()
light('Key', 'AREA', 60, (1.2, -1.8, 1.9), 1.2); light('Rim', 'AREA', 30, (-1.4, 1.5, 1.6), .8)
world = bpy.data.worlds.new('Sky'); scene.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .58, .68, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .5
turn = bpy.data.objects.new('EMPTY_CamTarget', None); studio.objects.link(turn); camera = bpy.data.objects.new('CAM_Turntable', bpy.data.cameras.new('CAM_Turntable')); studio.objects.link(camera); camera.parent = turn; camera.data.lens = 85
turn.location = (0, 0, .5); camera.location = (0, -3.1, .1); camera.rotation_euler = (math.radians(88), 0, 0); scene.camera = camera
for frame, angle in ((1, 0), (2, 45), (3, 90), (4, 180)): turn.rotation_euler.z = math.radians(angle); turn.keyframe_insert('rotation_euler', frame=frame); scene.timeline_markers.new(f'{angle}', frame=frame)
scene.frame_start, scene.frame_end = 1, 4; scene.render.resolution_x, scene.render.resolution_y = 720, 800; scene.view_settings.view_transform = 'AgX'
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=out, compress=True); print(f"saved {out} {os.path.getsize(out) // 1024} KB"); print(f"parts {len(data['parts'])} triangles {faces} bones {len(rig.data.bones)}")
if more and more[0]:
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 48; scene.cycles.device = 'CPU'; scene.render.filepath = more[0].replace('.png', '-'); scene.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(animation=True); print('render', more[0])
