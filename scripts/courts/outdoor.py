"""Panoramas and prop pictures of the outdoor courts, from CC0 files of polyhaven.com.

python3 -I scripts/courts/outdoor.py panoramas <folder with <id>_4k.png>
python3 -I scripts/courts/outdoor.py props <folder with <id>/textures at 1k> <folder with leaves-colour.png and leaves-alpha.png>
"""
import math
import sys
from PIL import Image, ImageChops

kind, source = sys.argv[1:3]
def light(court):
    """Brightness of public/env/<court>.hdr, 512 x 256, as env.mjs writes it: RGBE, packed row by row and channel by channel."""
    data = open(f'public/env/{court}.hdr', 'rb').read()
    at, rows = data.index(b'+X 512\n') + 7, []
    for _ in range(256):
        at += 4; row = b''
        while len(row) < 2048:
            n = data[at]
            if n > 128: row += data[at + 1:at + 2] * (n - 128); at += 2
            else: row += data[at + 1:at + 1 + n]; at += 1 + n
        rows.append([math.log(1e-3 + sum(row[c * 512 + x] for c in range(3)) * 2.0 ** (row[1536 + x] - 128)) for x in range(512)])
    return rows

def turn(picture, court):
    """How far, in 512ths, the picture must turn to lie on the light picture. The two downloads need not start at the same side."""
    small, target, rows = picture.convert('L').resize((512, 256), Image.BOX), light(court), range(40, 150, 5)
    score = [0.0] * 512
    for y in rows:
        a, b = [math.log(1 + small.getpixel((x, y))) for x in range(512)], target[y]
        for line in (a, b):
            mean = sum(line) / 512; size = math.sqrt(sum((v - mean) ** 2 for v in line)) or 1
            line[:] = [(v - mean) / size for v in line]
        for t in range(512): score[t] += sum(a[x - t] * b[x] for x in range(512))
    best = max(range(512), key=score.__getitem__)
    if score[best] < .6 * len(rows): raise SystemExit(f'{court}: picture and light do not match ({score[best] / len(rows):.2f})')
    print(court, 'turn', best, 'match', round(score[best] / len(rows), 2))
    return best

def bare(picture):
    """One colour where the paving always hides the photo: it reaches 10 m out, and lower than 15 degrees is nearer than 9 m at the heights in Venues.ts."""
    top, end = 1195, 1240
    mask = Image.new('L', (1, 2048))
    mask.putdata([min(255, max(0, (y - top) * 255 // (end - top))) for y in range(2048)])
    colour = picture.crop((0, top, 4096, 2048)).resize((1, 1), Image.BOX).resize(picture.size)
    return Image.composite(colour, picture, mask.resize(picture.size))

if kind == 'panoramas':
    # Run scripts/courts/env.mjs first: the pictures follow its light.
    for court, asset in {'jerry-outdoor': 'green_point_park', 'school-court': 'quadrangle_sunny', 'sunset-park': 'rosendal_park_sunset', 'rooftop-court': 'sunset_jhbcentral'}.items():
        picture = Image.open(f'{source}/{asset}_4k.png').convert('RGB').resize((4096, 2048), Image.LANCZOS)
        turned = ImageChops.offset(picture, turn(picture, court) * 8, 0)
        # Clouds and glow stay below the white of the shuttle, or it vanishes in front of them.
        dim = turned.convert('L').point([255 if v < 150 else round(255 * (150 + (v - 150) * .4) / v) for v in range(256)])
        done = ImageChops.multiply(turned, Image.merge('RGB', [dim] * 3))
        done, quality = (done, 66) if court == 'rooftop-court' else (bare(done), 74)
        done.save(f'public/env/{court}.webp', quality=quality, method=6)
else:
    leaves = Image.open(f'{sys.argv[3]}/leaves-colour.png').convert('RGB')
    leaves.putalpha(Image.open(f'{sys.argv[3]}/leaves-alpha.png').convert('L'))
    # Colour under the clear pixels stays, else every leaf gets a dark rim.
    leaves = leaves.resize((768, 768), Image.LANCZOS)
    # 32 steps of coverage look the same as 256 and weigh half.
    leaves.putalpha(leaves.getchannel('A').point([round(round(v * 31 / 255) * 255 / 31) for v in range(256)]))
    leaves.save('public/models/props/leaves.webp', quality=80, exact=True)
    for name, path in {'bark': 'tree_small_02/textures/tree_small_02_diff_1k.jpg', 'lamp': 'street_lamp_01/textures/street_lamp_01_diff_1k.jpg', 'timber': 'modular_street_seating/textures/modular_street_seating_timber_diff_1k.jpg',
                       'aircon': 'exterior_aircon_unit/textures/exterior_aircon_unit_01_diff_1k.jpg', 'planter': 'planter_box_01/textures/planter_box_01_diff_1k.jpg'}.items():
        Image.open(f'{source}/{path}').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'public/models/props/{name}.webp', quality=78)
