"""Brings a captured stroke onto an athlete: import, retarget, clean up, and keys for src/player/motion/Strokes.ts.

  blender --background <athlete.blend> --python retarget.py -- <capture.json> <out folder>
  blender --background <athlete.blend> --python retarget.py -- --self-test <out folder>

<athlete.blend> comes from blend.mjs. capture.json is the manifest of one recording (example: capture.example.json); without
its source, owner, licence and a written yes to use in a published game nothing is read. The self-test moves the athlete by
a formula, writes that as a BVH file with other names and another size, and brings it back: it proves the way, it is no capture.
"""
import bpy, json, math, os, sys
from mathutils import Matrix, Quaternion, Vector
args = sys.argv[sys.argv.index('--') + 1:]; out = os.path.abspath(args[1]); os.makedirs(out, exist_ok=True)
scene = bpy.context.scene; rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); RATE = 60
# Joint of the athlete -> the joint after it, which says where the part points.
CHAIN = {'hips': 'spine', 'torso': 'neck', 'head': None, 'armL': 'foreL', 'foreL': 'handL', 'handL': 'finger3-1L', 'armR': 'foreR', 'foreR': 'handR', 'handR': 'finger3-1R', 'legL': 'kneeL', 'kneeL': 'ankleL', 'ankleL': 'toeL', 'legR': 'kneeR', 'kneeR': 'ankleR', 'ankleR': 'toeR'}
rest = {b.name: b.head_local.copy() for b in rig.data.bones}

def check(m):
    need = [k for k in ('source', 'owner', 'licence', 'file', 'bones', 'contact') if not m.get(k)]
    if need or m.get('commercialUse') is not True or m.get('consentOfPerformer') is not True: raise SystemExit(f'refused: {need or "commercialUse and consentOfPerformer have to be true"}')
    missing = [b for b in CHAIN if b not in m['bones']]
    if missing: raise SystemExit(f'refused: no source joint for {missing}')

def bring(path, m):
    before = set(bpy.data.objects); kind = path.lower().rsplit('.', 1)[-1]
    if kind == 'bvh': bpy.ops.import_anim.bvh(filepath=path, axis_up=m.get('up', 'Y'), axis_forward=m.get('forward', '-Z'), update_scene_fps=True, update_scene_duration=True)
    elif kind == 'fbx': bpy.ops.import_scene.fbx(filepath=path)
    elif kind in ('glb', 'gltf'): bpy.ops.import_scene.gltf(filepath=path)
    else: raise SystemExit('refused: only bvh, fbx, glb')
    return next(o for o in set(bpy.data.objects) - before if o.type == 'ARMATURE')

def smooth(rows, width):
    """Gaussian over `width` seconds; turns are kept on one side of the sphere first."""
    n = max(1, round(width * RATE)); w = [math.exp(-2 * (i / n) ** 2) for i in range(-n, n + 1)]; result = []
    for i in range(1, len(rows)):
        if len(rows[0]) == 4 and rows[i].dot(rows[i - 1]) < 0: rows[i] = -rows[i]
    for i in range(len(rows)):
        total, s = rows[0] * 0, 0
        for k, g in enumerate(w):
            j = i + k - n
            if 0 <= j < len(rows): total = total + rows[j] * g; s += g
        v = total * (1 / s); result.append(v.normalized() if len(v) == 4 else v)
    return result

def retarget(m, source):
    """World turns of the athlete's joints for every picture between `from` and `to` seconds."""
    names = m['bones']; to_world = source.matrix_world; bones = source.data.bones; fps = scene.render.fps / scene.render.fps_base; first = source.animation_data.action.frame_range[0] if source.animation_data else 1
    turn = to_world.to_quaternion(); head = lambda b: to_world @ bones[names[b]].head_local
    # The recording may look anywhere: turn it until its hips face the athlete's way (-Y).
    across = head('legL') - head('legR'); yaw = Quaternion((0, 0, 1), -math.atan2(across.y, across.x)); size = (rest['legL'] - rest['ankleL']).length / (head('legL') - head('ankleL')).length
    fit = {}
    for b, after in CHAIN.items():  # rest pose to rest pose: point every limb the way the recording's own rest pose has it
        if after in names: a, t = (head(after) - head(b)), rest[after] - rest[b]; fit[b] = t.rotation_difference(yaw @ a)
        else: fit[b] = Quaternion()
    for b in ('hips', 'torso', 'head'): fit[b] = Quaternion()
    turns, hips = {b: [] for b in CHAIN}, []; start, end = m.get('from', 0), m.get('to') or (source.animation_data.action.frame_range[1] - first) / fps; rows = int((end - start) * RATE) + 1
    for i in range(rows):
        f = first + (start + i / RATE) * fps; scene.frame_set(int(f), subframe=f % 1); posed = source.evaluated_get(bpy.context.evaluated_depsgraph_get()).pose.bones
        for b in CHAIN:
            p, r = (to_world @ posed[names[b]].matrix).to_quaternion(), turn @ bones[names[b]].matrix_local.to_quaternion()
            turns[b].append(yaw @ (p @ r.inverted()) @ yaw.inverted() @ fit[b])
        hips.append(yaw @ (to_world @ posed[names['hips']].head - head('hips')) * size + rest['hips'])
    return {b: smooth(t, m.get('smooth', .02)) for b, t in turns.items()}, smooth(hips, m.get('smooth', .02))

def body(turns, hips, i):
    """Places of the joints at picture `i`."""
    at = {'hips': hips[i]}; q = lambda b: turns[b][i]
    for b, parent in (('torso', 'hips'), ('head', 'torso'), ('legL', 'hips'), ('legR', 'hips'), ('kneeL', 'legL'), ('kneeR', 'legR'), ('ankleL', 'kneeL'), ('ankleR', 'kneeR'), ('armL', 'torso'), ('armR', 'torso'), ('foreL', 'armL'), ('foreR', 'armR'), ('handL', 'foreL'), ('handR', 'foreR')):
        at[b] = at[parent] + q(parent) @ (rest[b] - rest[parent])
    return at

def plant(places):
    """Seconds in which each ankle stands: low and slow for at least a tenth of a second; it is then held where it stood on average."""
    feet = {}
    for side in 'LR':
        track = [p['ankle' + side] for p in places]; low = min(t.z for t in track); stands = []; begin = None
        for i, t in enumerate(track + [None]):
            still = t is not None and t.z < low + .03 and (i == 0 or (t - track[i - 1]).length * RATE < .22)
            if still and begin is None: begin = i
            if not still and begin is not None:
                if i - begin >= RATE // 10: mean = sum(track[begin:i], Vector()) / (i - begin); stands.append({'from': begin / RATE, 'to': (i - 1) / RATE, 'at': [mean.x, mean.y], 'slip': max((t2 - mean).xy.length for t2 in track[begin:i])})
                begin = None
        feet[side] = stands
    return feet

# The frame of Controls: racket side +x, up +y, forward -z.
own = lambda v: Vector((-v.x, v.z, v.y))
def own_turn(q): return Quaternion((q.w, -q.x, q.z, q.y))
def angles(q):
    """x, y, z of three's Euler order XYZ."""
    r = q.to_matrix(); y = math.asin(max(-1, min(1, r[0][2]))); return [round(a, 3) for a in (math.atan2(-r[1][2], r[2][2]), y, math.atan2(-r[0][1], r[0][0]))]
def keys(turns, hips, m):
    """Every picture as a Key of Strokes.ts; then only as many of them as the curve needs."""
    rows = []; grip = Vector(m['grip']) if m.get('grip') else rest['finger3-1R'] - rest['handR']; palm = rest['finger3-1L'] - rest['handL']; n = lambda v: [round(x, 3) for x in v]
    for i in range(len(hips)):
        at = body(turns, hips, i); h, c, e = (own_turn(turns[b][i]) for b in ('hips', 'torso', 'head')); feet = (at['ankleL'] + at['ankleR']) / 2; waist = at['torso']; inside = lambda p: (lambda v: [v.x, v.y, -v.z])(c.inverted() @ own(p - waist)); moved = own(at['hips'] - Vector((feet.x, feet.y, rest['hips'].z)))
        hand = turns['handR'][i]; shaft, face = own(hand @ Vector((0, -1, 0))), own(hand @ Vector((1, 0, 0)))
        rows.append({'t': round(i / RATE + m.get('from', 0) - m['contact'], 3), 'hips': angles(h), 'at': n([moved.x, -moved.y, -moved.z]), 'chest': angles(h.inverted() @ c), 'grip': n(inside(at['handR'] + hand @ grip)), 'racket': n([shaft.x, shaft.y, -shaft.z, face.x, face.y, -face.z]), 'free': n(inside(at['handL'] + turns['handL'][i] @ palm)), 'head': angles(c.inverted() @ e)})
    flat = lambda k: [x for c in ('hips', 'at', 'chest', 'grip', 'racket', 'free', 'head') for x in k[c]]; keep = [0, len(rows) - 1]; zero = min(range(len(rows)), key=lambda i: abs(rows[i]['t'])); keep = sorted({*keep, zero})
    while True:
        worst, where = m.get('tolerance', .03), None
        for a, b in zip(keep, keep[1:]):
            A, B = flat(rows[a]), flat(rows[b])
            for i in range(a + 1, b):
                u = (i - a) / (b - a); off = max(abs(x - (p + (q - p) * u)) for x, p, q in zip(flat(rows[i]), A, B))
                if off > worst: worst, where = off, i
        if where is None: return rows, [rows[i] for i in keep]
        keep = sorted({*keep, where})

def finish(m, source, name):
    turns, hips = retarget(m, source); places = [body(turns, hips, i) for i in range(len(hips))]; rows, few = keys(turns, hips, m); feet = plant(places); drop = min(min(p['ankleL'].z, p['ankleR'].z) for p in places) - rest['ankleL'].z
    result = {'name': name, 'capture': {k: m.get(k) for k in ('source', 'owner', 'licence', 'file', 'commercialUse', 'consentOfPerformer')}, 'pictures': len(rows), 'keys': few, 'feet': feet, 'floor': round(drop, 4)}
    json.dump(result, open(os.path.join(out, name + '.json'), 'w'), indent=1); print(f"retargeted {name}: {len(rows)} pictures, {len(few)} keys, stands {sum(map(len, feet.values()))}"); return turns, places

if args[0] != '--self-test':
    m = json.load(open(args[0])); check(m); m['file'] = os.path.join(os.path.dirname(os.path.abspath(args[0])), m['file']); finish(m, bring(m['file'], m), os.path.splitext(os.path.basename(args[0]))[0])
else:
    # A copy of the skeleton in another size and with other names, swung by a formula for a second and a half.
    scene.render.fps = 60; seconds, scale, other = 1.5, 100, {b: 'src_' + b for b in CHAIN}; data = bpy.data.armatures.new('src'); copy = bpy.data.objects.new('src', data); scene.collection.objects.link(copy); bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = copy; copy.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
    above = {'torso': 'hips', 'head': 'torso', 'armL': 'torso', 'armR': 'torso', 'foreL': 'armL', 'foreR': 'armR', 'handL': 'foreL', 'handR': 'foreR', 'legL': 'hips', 'legR': 'hips', 'kneeL': 'legL', 'kneeR': 'legR', 'ankleL': 'kneeL', 'ankleR': 'kneeR'}
    for b in CHAIN: e = data.edit_bones.new(other[b]); e.head = rest[b] * scale; e.tail = e.head + Vector((0, 0, 4)) if not CHAIN[b] else rest[CHAIN[b]] * scale
    for b, p in above.items(): data.edit_bones[other[b]].parent = data.edit_bones[other[p]]
    bpy.ops.object.mode_set(mode='POSE'); wanted = {b: [] for b in CHAIN}; swing = {'armR': (1.1, .5, 0), 'foreR': (.9, 0, .6), 'armL': (-.5, .2, .1), 'foreL': (-.6, 0, 0), 'torso': (.25, 0, .5), 'hips': (.1, 0, .35), 'head': (.1, 0, -.3), 'legR': (-.3, 0, 0), 'kneeR': (.4, 0, 0), 'handR': (.3, .2, 0)}
    for i in range(int(seconds * 60) + 1):
        scene.frame_set(i + 1); world = {}
        for b in CHAIN:
            x, y, z = (a * math.sin(i / 60 * 4 + k) for k, a in enumerate(swing.get(b, (0, 0, 0)))); q = (Quaternion((1, 0, 0), x) @ Quaternion((0, 1, 0), y) @ Quaternion((0, 0, 1), z)); world[b] = (world[above[b]] if b in above else Quaternion()) @ q; wanted[b].append(world[b])
            p, r = copy.pose.bones[other[b]], data.bones[other[b]].matrix_local.to_quaternion(); p.rotation_mode = 'QUATERNION'; p.rotation_quaternion = r.inverted() @ q @ r; p.keyframe_insert('rotation_quaternion', frame=i + 1)
            if b == 'hips': p.location = r.inverted() @ Vector((6 * math.sin(i / 20), 0, 3 * math.cos(i / 12) - 3)); p.keyframe_insert('location', frame=i + 1)
    bpy.ops.object.mode_set(mode='OBJECT'); scene.frame_start, scene.frame_end = 1, int(seconds * 60) + 1; path = os.path.join(out, 'self-test.bvh'); bpy.ops.export_anim.bvh(filepath=path, frame_start=1, frame_end=scene.frame_end, root_transform_only=False); bpy.data.objects.remove(copy)
    m = {'source': 'formula in retarget.py', 'owner': 'this project', 'licence': 'none needed', 'file': path, 'commercialUse': True, 'consentOfPerformer': True, 'contact': .7, 'smooth': .0001, 'up': 'Z', 'forward': 'Y', 'bones': other}; check(m); turns, places = finish(m, bring(path, m), 'self-test')
    worst = max((math.degrees(min(a.rotation_difference(b).angle, 2 * math.pi - a.rotation_difference(b).angle)), b0, i) for b0 in CHAIN for i, (a, b) in enumerate(zip(turns[b0], wanted[b0]))); print('self-test: worst turn off by %.2f degrees at %s, picture %d' % worst)
    if worst[0] > 1.5: raise SystemExit('self-test failed')
