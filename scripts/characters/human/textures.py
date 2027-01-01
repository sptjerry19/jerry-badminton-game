"""Writes the WebP textures of public/models/human from the MakeHuman asset pack. Usage: python3 -I textures.py <pack> <out>"""
import glob, os, random, sys
from PIL import Image, ImageChops, ImageFilter, ImageOps
pack, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
def find(pattern):
    hits = sorted(glob.glob(os.path.join(pack, '**', pattern), recursive=True))
    if not hits: raise SystemExit('missing ' + pattern)
    return hits[0]
only = sys.argv[3:]
def save(im, name, q=84):
    if only and name not in only: return
    # 32 steps of coverage look the same as 256 and weigh half.
    if im.mode == 'RGBA' and not name.startswith('eye-'): im.putalpha(im.getchannel('A').point([round(round(v * 31 / 255) * 255 / 31) for v in range(256)]))
    im.save(os.path.join(out, name + '.webp'), quality=q, method=6, exact=True)
def fit(im, n): return im.resize((n, n), Image.LANCZOS)
def bumps(height, k, wrap=True):
    """OpenGL normal map of a grey height picture."""
    d = lambda dx, dy: ImageChops.offset(height, dx, dy)
    return Image.merge('RGB', [ImageChops.subtract(d(1, 0), d(-1, 0), 1 / k, 128), ImageChops.subtract(d(0, -1), d(0, 1), 1 / k, 128), Image.new('L', height.size, 255)])
def over(a, b): return Image.merge('RGB', [ImageChops.add(x, y, 1, -128) for x, y in zip(a.split()[:2], b.split()[:2])] + [a.split()[2]])
def tiled(tile, n):
    im = Image.new('RGB', (n, n)); [im.paste(tile, (x, y)) for x in range(0, n, tile.width) for y in range(0, n, tile.height)]; return im
def weave(n, kind):
    """One repeat of a knit: columns of little V stitches, or the open cells of sports mesh."""
    import math
    im = Image.new('L', (n, n)); px = im.load()
    for y in range(n):
        for x in range(n):
            u, v = x / n, y / n
            px[x, y] = int(255 * (abs(math.sin(math.pi * 2 * u)) * (.55 + .45 * math.cos(2 * math.pi * (v + abs((u * 2) % 1 - .5)))) if kind == 'knit' else .5 + .25 * math.cos(2 * math.pi * u) * math.cos(2 * math.pi * v) + .25 * math.cos(4 * math.pi * v)))
    return im

skins = {'asian-male': 'young_lightskinned_male_diffuse3.png', 'caucasian-male': 'young_lightskinned_male_diffuse.png', 'asian-female': 'young_lightskinned_female_diffuse3.png'}
for name, src in skins.items():
    im = fit(Image.open(find(src)).convert('RGB'), 2048)
    # Accessories join the skin mesh with uv 0,0, where the picture has to be plain white.
    im.paste((255, 255, 255), (0, 0, 48, 48)); save(im, 'skin-' + name, 86)
grey = fit(Image.open(find(skins['asian-male'])).convert('L'), 2048)
# Pores and stubble from the fine detail, creases of lips, lids, knuckles and knees from the broader one.
pores = ImageChops.subtract(grey, grey.filter(ImageFilter.GaussianBlur(3)), .5, 128); creases = ImageChops.subtract(grey, grey.filter(ImageFilter.GaussianBlur(14)), .8, 128).filter(ImageFilter.GaussianBlur(1.5))
# Half size: the weave repeats and skin is soft, so twice the texels cost phones four times the memory for nothing visible.
save(fit(over(bumps(pores, .7), bumps(creases, .9)), 1024), 'skin-normal', 84)
# Skin is duller in its pores and creases, and moist on the lips, which are redder than the rest.
red, green, _ = fit(Image.open(find(skins['asian-male'])).convert('RGB'), 2048).split()
warm = ImageChops.subtract(red, green).filter(ImageFilter.GaussianBlur(4)); lips = warm.point(lambda v: max(0, min(70, (v - 78) * 3)))
dull = ImageChops.subtract(creases, lips, 1, 20).point(lambda v: max(70, min(215, int(150 + (v - 148) * 1.5)))); fine = pores.point(lambda v: max(0, min(255, int(128 + (128 - v) * .8))))
rough = ImageChops.add(dull, fine, 1, -128); save(fit(Image.merge('RGB', [Image.new('L', rough.size, 255), rough, Image.new('L', rough.size, 0)]), 1024), 'skin-rough', 82)
for name, src in {'shirt-male': 'male_casualsuit06', 'shirt-female': 'female_casualsuit02', 'knit': 'male_casualsuit02', 'jacket': 'male_casualsuit05'}.items():
    folds = fit(Image.open(find(src + '_normal.png')).convert('RGB'), 2048)
    # The pack photographs a slept-in shirt; sports cloth keeps only a hint of those creases.
    folds = Image.blend(Image.new('RGB', folds.size, (128, 128, 255)), folds, {'shirt-male': .35, 'knit': .6}.get(name, .8))
    stitch = bumps(weave(8, 'knit' if name == 'knit' else 'mesh'), .20 if name == 'knit' else .10)
    save(fit(over(folds, tiled(stitch, 2048)), 1024), name + '-normal', 84); save(fit(Image.open(find(src + '_ao.png')).convert('RGB'), 512), name + '-ao', 80)
save(tiled(bumps(weave(16, 'mesh'), .18), 256), 'cloth-normal', 90)
shoe = Image.open(find('shoes05_diffuse.png')).convert('L')
# The paint of the gear multiplies this, so the leather is near white and the dark parts keep their shade.
save(fit(Image.merge('RGB', [shoe.point(lambda v: min(255, int(70 + v * 1.0)))] * 3), 1024), 'shoe', 86); save(bumps(fit(shoe.filter(ImageFilter.GaussianBlur(1)), 1024), .6), 'shoe-normal', 82)
for hair in ['short01', 'short02', 'short04', 'ponytail01', 'bob02']:
    im = fit(Image.open(find(hair + '_diffuse.png')).convert('RGBA'), 1024); a = im.getchannel('A'); l = im.convert('L')
    h = l.histogram(a.point(lambda v: 255 if v > 128 else 0)); total = sum(h); mean = sum(i * n for i, n in enumerate(h)) / total
    strands = l.point(lambda v: max(0, min(255, int(128 + (v - mean) * 1.9))))
    save(Image.merge('RGBA', [strands] * 3 + [a]), 'hair-' + hair, 84)
for kind in ['eyebrow001', 'eyebrow006', 'eyebrow010', 'eyelashes01', 'eyelashes02']:
    im = fit(Image.open(find(kind + '*.png')).convert('RGBA'), 512); save(Image.merge('RGBA', [Image.new('L', im.size, 200)] * 3 + [im.getchannel('A')]), kind, 86)
for eye in ['brown', 'brownlight', 'bluegreen', 'grey']: save(fit(Image.open(find(eye + '_eye.png')).convert('RGBA'), 512), 'eye-' + eye, 90)
random.seed(7); camo = Image.new('RGB', (1024, 1024), (92, 112, 66))
for tone, size, cut in [((58, 74, 40), 40, 150), ((96, 72, 48), 30, 158), ((36, 38, 28), 22, 163)]:
    noise = Image.new('L', (1024 // 8, 1024 // 8)); noise.putdata([random.randrange(256) for _ in range(128 * 128)])
    big = Image.new('L', (384, 384)); [big.paste(noise, (x, y)) for x in (0, 128, 256) for y in (0, 128, 256)]
    blob = ImageOps.autocontrast(big.filter(ImageFilter.GaussianBlur(size / 10)).crop((128, 128, 256, 256))).resize((1024, 1024), Image.BICUBIC); camo.paste(tone, mask=blob.point(lambda v: 255 if v > cut else 0))
# Divided by the cloth's own green, 0x607042 in looks.mjs, so that a dyed uniform keeps its pattern.
linear = lambda v: (v / 255) ** 2.2
save(Image.merge('RGB', [c.point(lambda v, b=b: min(255, round((linear(v) / linear(b)) ** (1 / 2.2) * 255))) for c, b in zip(camo.split(), (0x60, 0x70, 0x42))]), 'camo', 84)

# The crowd: one picture for everybody, three skins and a pair of jeans.
crowd = Image.new('RGB', (2048, 2048)); 
for i, src in enumerate([*skins.values(), 'male_casualsuit04_diffuse.png']):
    im = fit(Image.open(find(src)).convert('RGB'), 1024); im.paste((255, 255, 255), (0, 0, 40, 40)); crowd.paste(im, (i % 2 * 1024, i // 2 * 1024))
save(crowd, 'crowd', 80)
