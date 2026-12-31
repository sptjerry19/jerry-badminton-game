"""Tiling surfaces for the courts, from CC0 textures of polyhaven.com.

python3 -I scripts/courts/surfaces.py <folder with <id>-diff.jpg and <id>-nor.jpg at 1k> public/textures
"""
import sys
from PIL import Image, ImageFilter, ImageChops

source, out = sys.argv[1:3]
# name: Poly Haven id, size, whether the picture keeps its colour (else grey, tinted by the material)
SURFACES = {'track': ('rubberized_track', 512, False), 'wood': ('laminate_floor_02', 1024, True), 'concrete': ('concrete_floor_02', 512, False)}
for name, (asset, size, coloured) in SURFACES.items():
    picture = Image.open(f'{source}/{asset}-diff.jpg').convert('RGB')
    if not coloured:
        grey = picture.convert('L')
        # Broad stains repeat visibly on a large floor, so only the fine detail stays.
        broad = grey.filter(ImageFilter.GaussianBlur(60))
        grey = ImageChops.add(ImageChops.subtract(grey, broad, 1, 128), Image.new('L', grey.size, 84))
        picture = Image.merge('RGB', [grey] * 3)
    picture.resize((size, size), Image.LANCZOS).save(f'{out}/{name}.webp', quality=80)
    Image.open(f'{source}/{asset}-nor.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{out}/{name}-normal.webp', quality=82)
