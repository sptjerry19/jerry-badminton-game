"""Draws public/models/human/hair-strands.webp: the locks and the scalp that hair.mjs lays its hair on. Usage: python3 hair-strands.py <out>

Everything here is drawn by this file; no outside picture is used. Eight locks fill the top three quarters, root at the
top. The last quarter is the scalp: its upper edge is the hairline, thin there and closed further in; it repeats sideways.
"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

N, S, LOCKS = 1024, 2, 8
random.seed(23)
grey, cover = Image.new('L', (N * S, N * S), 104), Image.new('L', (N * S, N * S), 0)
ink, mask = ImageDraw.Draw(grey), ImageDraw.Draw(cover)

def strand(points, shade, width):
    """One hair: lighter in the middle of its length, where the light lies."""
    last = len(points) - 1
    for i in range(last):
        t = i / last; w = max(1, round(width * (1 - .55 * t)))
        ink.line([points[i], points[i + 1]], fill=int(max(30, min(250, shade + 26 * math.sin(math.pi * t)))), width=w)
        mask.line([points[i], points[i + 1]], fill=255, width=w)

cell, tall = N * S / LOCKS, N * S * .75
for lock in range(LOCKS):
    # Locks 0-3 are full, 4-5 looser, 6-7 thin wisps for the outline.
    count, spread, gather = [(150, .40, .45), (150, .40, .60), (135, .38, .35), (140, .41, .70), (80, .41, .5), (70, .40, .75), (30, .34, .5), (22, .30, .8)][lock]
    x0 = (lock + .5) * cell; bend, phase = random.uniform(-.10, .10), random.uniform(0, 6)
    # Every lock falls apart into a few strands, each with a tip of its own.
    parts = [5, 6, 5, 6, 4, 4, 2, 2][lock]; tips = [(random.uniform(-.06, .06) + 2 * (p + .5) / parts - 1, random.uniform(.74, 1)) for p in range(parts)]
    hairs = sorted(((random.uniform(-1, 1), random.random()) for _ in range(count)), key=lambda h: h[1])
    for place, depth in hairs:
        home, long = tips[min(parts - 1, int((place + 1) / 2 * parts))]
        # Hairs near the edge of the lock end sooner, so that its tip is pointed and ragged.
        end = tall * min(.985, long * random.uniform(.80, 1.0) * (1 - .12 * abs(place) ** 1.5) * (1 - .35 * min(1, abs(place - home) * parts / 2) ** 2)); start = tall * random.uniform(.004, .035)
        wander, turn = random.uniform(-.05, .05), random.uniform(0, 6); pts = []
        for i in range(25):
            t = i / 24; own = place + (home - place) * .92 * max(0, (t - .30) / .70) ** 1.3; q = own * spread * (1 - gather * .55 * t ** 1.4) + bend * math.sin(math.pi * t + phase * .2) * t + wander * math.sin(t * 4 + turn) * t
            pts.append((x0 + max(-.47, min(.47, q)) * cell, start + (end - start) * t))
        strand(pts, 96 + 84 * depth + random.uniform(-20, 20), random.uniform(1.8, 3.6) * S / 2)

top, deep = N * S * .75, N * S * .25
for _ in range(5200):
    depth = random.random(); x = random.uniform(0, N * S); y = top + deep * (depth ** .75) * .96 + 3
    if depth < .10 and random.random() < .55: continue
    long, lean = deep * random.uniform(.10, .30), random.uniform(-14, 14)
    shade = 112 + random.uniform(-38, 60)
    for shift in (-N * S, 0, N * S):
        pts = [(x + shift + lean * t / 4, max(top + 2, min(N * S - 1, y + long * t / 4))) for t in range(5)]
        if -40 < pts[0][0] < N * S + 40: strand(pts, shade, random.uniform(1.6, 3.2) * S / 2)
# Closed from a third of the way in.
mask.rectangle([0, top + deep * .36, N * S, N * S], fill=255)

grey = grey.resize((N, N), Image.LANCZOS); cover = cover.resize((N, N), Image.LANCZOS)
# The colour runs on under the clear parts, so that small copies of the picture get no pale rims.
wide = grey.copy()
solid = cover.point(lambda v: 255 if v > 60 else 0)
for r in (6,):
    blur, seen = Image.composite(grey, Image.new('L', grey.size, 0), solid).filter(ImageFilter.GaussianBlur(r)), solid.filter(ImageFilter.GaussianBlur(r))
    wide = Image.merge('L', [Image.frombytes('L', grey.size, bytes(min(255, b * 255 // s) if s > 8 else w for b, s, w in zip(blur.tobytes(), seen.tobytes(), wide.tobytes())))])
picture = Image.composite(grey, wide, solid)
Image.merge('RGBA', [picture] * 3 + [cover.point([round(round(v * 31 / 255) * 255 / 31) for v in range(256)])]).save(os.path.join(sys.argv[1], 'hair-strands.webp'), quality=84, method=6, exact=True)
