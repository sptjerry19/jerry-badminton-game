"""Paints the faces of the players, each in the picture of its own head. Usage: python3 heads.py <pack> <folder> <out> [id…]

<folder> holds <id>.json from build.mjs (HEADS set) and <id>-sky.png from head-bake.py. The skin is the CC0 skin of the
pack; what is added here is drawn by this file from the shape of the head: hair roots, brows, beard shadow, lids, lips, blush.
Also writes head-normal and head-rough, which all heads share, when no id is given.
"""
import glob, json, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

pack, folder, out = sys.argv[1:4]; only = sys.argv[4:]; N = 1024
find = lambda p: sorted(glob.glob(os.path.join(pack, '**', p), recursive=True))[0]
SKINS = {'asian-male': 'young_lightskinned_male_diffuse3.png', 'caucasian-male': 'young_lightskinned_male_diffuse.png', 'asian-female': 'young_lightskinned_female_diffuse3.png', 'caucasian-female': 'young_lightskinned_female_diffuse.png', 'african-male': 'young_darkskinned_male_diffuse.png', 'caucasian-male2': 'young_lightskinned_male_diffuse2.png', 'caucasian-female2': 'young_lightskinned_female_diffuse2.png', 'older-asian-male': 'middleage_lightskinned_male_diffuse2.png', 'older-caucasian-male': 'middleage_lightskinned_male_diffuse.png'}
linear = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
gamma = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - .055)
hexed = lambda h: linear(np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255)
ramp = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mixed = lambda a, b, k: a + (b - a) * k[..., None]
skins = {}
def skin(name):
    if name not in skins: skins[name] = linear(np.asarray(Image.open(find(SKINS[name])).convert('RGB'), np.float32) / 255)
    return skins[name]
def sample(im, u, v):
    """Bicubic look-up, v up."""
    at = [(1 - v) * im.shape[0] - .5, u * im.shape[1] - .5]
    return np.stack([ndi.map_coordinates(im[..., k], at, order=3, mode='nearest', prefilter=False) for k in range(im.shape[2])], -1)

def raster(x, y, index, values, w, h):
    """Every triangle's `values` spread over the pixels it covers; also which pixels are covered."""
    grid = np.zeros((h, w, values.shape[1]), np.float32); seen = np.zeros((h, w), bool)
    for a, b, c in index:
        xs, ys = x[[a, b, c]], y[[a, b, c]]; x0, x1, y0, y1 = max(0, int(xs.min() - 1)), min(w - 1, int(xs.max() + 2)), max(0, int(ys.min() - 1)), min(h - 1, int(ys.max() + 2))
        det = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
        if x1 < x0 or y1 < y0 or abs(det) < 1e-9: continue
        px, py = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        k0 = ((ys[1] - ys[2]) * (px - xs[2]) + (xs[2] - xs[1]) * (py - ys[2])) / det; k1 = ((ys[2] - ys[0]) * (px - xs[2]) + (xs[0] - xs[2]) * (py - ys[2])) / det; k2 = 1 - k0 - k1
        e = -.02; inside = (k0 >= e) & (k1 >= e) & (k2 >= e); part = grid[y0:y1 + 1, x0:x1 + 1]
        part[inside] = k0[inside, None] * values[a] + k1[inside, None] * values[b] + k2[inside, None] * values[c]; seen[y0:y1 + 1, x0:x1 + 1] |= inside
    return grid, seen
def spread(im, seen):
    """Carries the colours on under the clear parts."""
    i = ndi.distance_transform_edt(~seen, return_distances=False, return_indices=True); return im[tuple(i)]
def noise(seed, size, stretch=(1, 1)):
    n = ndi.gaussian_filter(np.random.default_rng(seed).standard_normal((N, N)), [size * stretch[0], size * stretch[1]], mode='wrap'); return n / n.std()
def save(im, name, q): Image.fromarray(np.uint8(np.clip(np.round(im * 255), 0, 255))).save(os.path.join(out, name + '.webp'), quality=q, method=6)

def paint(data):
    """The picture of one head, without the tint its material adds."""
    h, face = data['head'], {'lips': [0, 0, 0, 0], 'blush': .42, 'beard': .35, 'liner': .5, 'brows': .9, 'thick': 1, 'calm': .06, 'browLift': 0, 'freckles': 0, 'mix': {}, **data['face']}
    at, uv, old, normal = (np.array(h[k], np.float32).reshape(-1, n) for k, n in (('at', 3), ('uv', 2), ('old', 2), ('normal', 3))); index = np.array(h['index']).reshape(-1, 3)
    values = np.hstack([at, old, normal, np.array(h['depth'], np.float32)[:, None]])
    grid, seen = raster(uv[:, 0] * N, (1 - uv[:, 1]) * N, index, values, N, N); grid = spread(grid, seen)
    P, u, v, n, depth = grid[..., :3], grid[..., 3], grid[..., 4], grid[..., 5:8], grid[..., 8]; x, y, z = P[..., 0], P[..., 1], P[..., 2]; brow = data['brow']
    c = sample(skin(data['skin']), u, v); plain = c.copy()
    # Where the head meets the neck, which wears the plain skin, nothing is painted.
    key = np.round(at * 2e5).astype(int); _, same = np.unique(key, axis=0, return_inverse=True); same = same.ravel(); pairs = np.sort(np.vstack([same[index[:, [0, 1]]], same[index[:, [1, 2]]], same[index[:, [2, 0]]]]), axis=1)
    one, count = np.unique(pairs, axis=0, return_counts=True); rim = np.unique(one[count == 1]); first = np.zeros(same.max() + 1, int); first[same] = np.arange(len(same)); rim = at[first[rim]]; rim = rim[rim[:, 1] < brow - .045]
    inner = ramp(.001, .016, cKDTree(rim).query(P.reshape(-1, 3))[0].reshape(N, N))
    for other, k in face['mix'].items(): c = c * (1 - k) + sample(skin(other), u, v) * k
    if face['mix']: c *= np.median(plain[seen], 0) / np.median(c[seen], 0)
    # Redness of the source tells the lips from the skin.
    mouthy = np.exp(-((x / .020) ** 2 + ((y - brow + .047) / .012) ** 2)) * ramp(.02, .04, z); warm = (c[..., 0] - c[..., 1]) / (c.sum(-1) + 1e-3); local = warm[(mouthy > .5)]; lips = ramp(np.percentile(local, 45), np.percentile(local, 80), ndi.gaussian_filter(warm, 1.5)) * ramp(.25, .6, mouthy)
    # The scalp of the source is a shaved head: even it out to the skin below the hairline, the hair of this head comes after.
    bare = ramp(-.012, .004, depth); near = (depth < -.006) & (depth > -.030) & (z < .055) & seen; c = mixed(c, np.broadcast_to(np.median(c[near], 0), c.shape) * (.9 + .1 * (c.mean(-1, keepdims=True) / ndi.gaussian_filter(c.mean(-1), 20)[..., None])), bare * .85)
    sky = np.asarray(Image.open(os.path.join(folder, data['id'] + '-sky.png')).convert('L'), np.float32) / 255; sky = ndi.gaussian_filter(spread(sky, seen), 1.2)
    # Blood shows at cheeks, nose, ears and round the eyes.
    cheeks = np.exp(-(((np.abs(x) - .026) / .012) ** 2 + ((y - brow + .030) / .010) ** 2)) * ramp(.01, .035, z); nose = np.exp(-((x / .009) ** 2 + ((y - brow + .031) / .008) ** 2)) * ramp(.05, .062, z); ears = ramp(.040, .046, np.abs(x)) * (y < brow + .012) * (y > brow - .045)
    red = np.clip(cheeks + .7 * nose + .6 * ears, 0, 1) * face['blush']; c = c * mixed(np.ones(3), np.array([1.03, .80, .80]), red)
    c = mixed(c, c * np.array([.86, .78, .80]), np.clip(1 - sky, 0, 1) * .5)
    # Beard shadow: cool and darker over jaw, chin and lip.
    jaw = ramp(brow - .034, brow - .046, y) * ramp(-.012, .012, z) * (1 - ramp(.0, .5, lips)) * ramp(-.62, -.35, n[..., 1]) ; lipward = np.exp(-((x / .016) ** 2 + ((y - brow + .0395) / .0035) ** 2)) * (1 - lips); hairs = .8 + .35 * np.clip(noise(5, .7), -1, 1.5)
    c = mixed(c, c * np.array([.62, .64, .70]), np.clip((jaw + lipward) * face['beard'] * hairs * .8, 0, 1))
    r, g, b, k = face['lips']; c = mixed(c, c * np.array([.95, .80, .82]), lips * .5); c = mixed(c, np.array([r, g, b]) * (c.mean(-1, keepdims=True) / (c[lips > .5].mean() + 1e-3)), lips * k)
    if face['freckles']: c *= 1 - (face['freckles'] * ramp(1.9, 2.6, noise(11, 1.5)) * np.clip(cheeks * 1.4 + nose, 0, 1))[..., None] * np.array([.25, .4, .5])
    # Lids: a dark line where the lashes root, a soft shade in the crease above.
    for eye in data['eyes']:
        ball = np.array(data['around'][3]['at']).reshape(-1, 3); ball = ball[np.sign(ball[:, 0]) == np.sign(eye[0])]; middle = (ball.min(0) + ball.max(0)) / 2; R = (ball[:, 1].max() - ball[:, 1].min()) / 2
        d = np.linalg.norm(P - middle, axis=-1) - R; front = ramp(0, .3 * R, z - middle[2]) * (np.sign(x) == np.sign(eye[0])); rim = ramp(.00125, .0002, d) * front; upper = ramp(-.0012, .0008, y - middle[1])
        c = mixed(c, c * .18, np.clip(rim * (.35 + .65 * upper) * face['liner'] * 1.2, 0, .95)); crease = np.exp(-((d - .0024) / .0012) ** 2) * front * upper; c = mixed(c, c * np.array([.66, .56, .55]), crease * .45 * (1 + face['liner']) * .6)
        bag = np.exp(-(((x - middle[0]) / .011) ** 2 + ((y - middle[1] + .0105) / .004) ** 2)) * ramp(.03, .045, z); c = mixed(c, c * np.array([.88, .84, .86]), bag * .35)
    hair = hexed(data['hairColor']); roots = hair * .32
    # Brows, laid from the front on the skin they stand on.
    b = data['brows']; ba, bt, bi = np.array(b['at'], np.float32).reshape(-1, 3), np.array(b['uv'], np.float32).reshape(-1, 2), np.array(b['index']).reshape(-1, 3); scale = 9000; W, H = 1000, 500; ox, oy = .0555, brow + .0277
    flat, on = raster((ba[:, 0] + ox) * scale, (oy - ba[:, 1]) * scale, bi, bt, W, H); card = np.asarray(Image.open(find(b['card'] + '.png')).convert('RGBA'), np.float32)[..., 3] / 255; cover = ndi.map_coordinates(card, [(1 - flat[..., 1]) * card.shape[0] - .5, flat[..., 0] * card.shape[1] - .5], order=1) * on
    thick = face['thick']; cover = np.max([ndi.shift(cover, (dy, dx), order=1) * k for dy, dx, k in ((0, 0, 1), (5 * thick, 3, .95), (-5 * thick, -3, .9), (10 * thick, -4, .8), (-10 * thick, 4, .65))], 0); px, py = (x + ox) * scale, (oy - y + face['browLift'] + face['calm'] * (.030 - np.abs(x))) * scale; brows = ndi.map_coordinates(cover, [py - .5, px - .5], order=1, mode='constant') * ramp(.02, .035, z) * (y < brow + .02); soft = ndi.gaussian_filter(brows, 2.6) * 1.5
    tint = hexed(data['browColor']) if data['browColor'] is not None else np.minimum(roots * .8, .05)
    c = mixed(c, c * .55 + tint * .25, np.clip(soft * .75 * face['brows'], 0, 1)); c = mixed(c, np.broadcast_to(tint * .6, c.shape), np.clip(brows * 1.9 * face['brows'], 0, .95))
    # Roots of the hair: single hairs at the hairline, closed further in. They run the way the locks are combed.
    tie = np.array(data['tie']); way = np.arctan2(x - tie[0], (y - tie[1]) + 1e-6) if data['cut'] == 'tail' else None
    grain = np.interp(np.mod(way * 260 + 6 * noise(3, 9), 512) % 1, [0, .5, 1], [-1, 1, -1]) if way is not None else noise(3, .9, (1, 2.4))
    edge = depth + .0022 * noise(9, 3) + .0016 * grain; hide = np.clip(ramp(-.0035, .0085, edge) * (.78 + .22 * ramp(.004, .016, depth)) + .10 * grain * ramp(-.003, .004, depth), 0, 1) * (1 - .93 * ears * (depth < .004))
    c = mixed(c, np.broadcast_to(roots * .85, c.shape) * (1 + .35 * np.clip(grain, -1, 1))[..., None], hide * .96)
    c *= (1 - .48 * (1 - np.clip(sky * 1.12, 0, 1)) * (1 - .75 * hide))[..., None] ** np.array([.8, 1, 1])
    c = np.clip(mixed(plain, c, inner), 0, 1); im = gamma(spread(c, seen)); im[-10:, -10:] = [.22, .07, .065]; im[:10, :10] = 1
    return im, dict(seen=seen, lips=lips, depth=depth, x=x, y=y, z=z, brow=brow, u=u, v=v, brows=brows, n=n)

def shared(m):
    """Pores, creases and lines of the lips, and where the face shines: the same for all, as the heads share one layout."""
    grey = sample(skin('asian-male'), m['u'], m['v']).mean(-1) ** .45; lips, x, y, z, brow = (m[k] for k in ('lips', 'x', 'y', 'z', 'brow')); fine = grey - ndi.gaussian_filter(grey, 4); broad = ndi.gaussian_filter(grey, 1.5) - ndi.gaussian_filter(grey, 18)
    pores = -np.clip(noise(21, 1.0) - .9, 0, 2) * .022 - np.clip(noise(22, 2.2) - 1.1, 0, 2) * .02; lines = .03 * np.sin(x * 9000 + 1.5 * noise(23, 5)) * lips
    height = fine * .55 + broad * .5 + pores * (1 - lips) * ramp(.004, -.006, m['depth']) * ramp(-.01, .03, z) + lines; height = spread(height, m['seen']); k = 26
    dx, dy = ndi.sobel(height, 1) / 8 * k, ndi.sobel(height, 0) / 8 * k; l = np.sqrt(dx * dx + dy * dy + 1); save(np.stack([-dx / l, dy / l, 1 / l], -1) * .5 + .5, 'head-normal', 82)
    # Forehead, nose and cheekbones are oily, lips moist, roots and brows dull.
    oil = np.exp(-((x / .020) ** 2 + ((y - brow - .018) / .012) ** 2)) + np.exp(-((x / .007) ** 2 + ((y - brow + .022) / .014) ** 2)) + .8 * np.exp(-(((np.abs(x) - .028) / .009) ** 2 + ((y - brow + .020) / .007) ** 2)); oil = np.clip(oil * ramp(.02, .045, z), 0, 1)
    rough = .60 - .14 * oil - .24 * lips + .25 * ramp(0, .008, m['depth']) + .15 * np.clip(m['brows'], 0, 1) + .05 * np.clip(noise(24, 1.2), -1, 1); rough = np.clip(spread(rough, m['seen']), .2, .95)
    save(np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)[::2, ::2], 'head-rough', 80)

for file in sorted(glob.glob(os.path.join(folder, '*.json'))):
    data = json.load(open(file))
    if only and data['id'] not in only: continue
    im, maps = paint(data); save(im, 'head-' + data['id'], 86); print(data['id'])
    if data['id'] == 'kai': shared(maps)
