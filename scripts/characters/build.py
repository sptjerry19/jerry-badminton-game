"""Models the heads, the outfits and the racket. Run through build.sh.

blender --background --factory-startup --python build.py -- <parts.glb> <characters.blend>
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
import gear
import heads
import pewpew
import so10
import so9
import xemesis
from kit import lin, material

glb, blend = sys.argv[sys.argv.index('--') + 1:]


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


skin = material('RosterSkin', heads.SKIN, .72, False)
face, hair = material('RosterFace', (1, 1, 1), .38), material('RosterHair', (1, 1, 1), .52)
cloth, jacket = material('Cloth', (1, 1, 1), .75), material('Jacket', (1, 1, 1), .75)
gear.build(collection('COL_Gear'), cloth, jacket)
for name in heads.STYLES:
    heads.Head(name).export(collection('COL_' + name), skin, face, hair)
for player in (so10, so9, pewpew, xemesis):
    player.build(collection, cloth, jacket, skin, face, hair)
for o in bpy.data.objects:
    print('PART', o.name, o['tris'])
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_yup=True, export_texcoords=False, export_normals=True,
                          export_vertex_color='ACTIVE', export_animations=False)
