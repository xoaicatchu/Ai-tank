"""Raw tank renders to the webp files of the game. Usage: python pack_tanks.py IN DEST. Works for battle parts and heroes."""
import sys, glob, os
from PIL import Image, ImageFilter
S, D = sys.argv[1:3]; os.makedirs(D, exist_ok=True); tot = {}
for f in sorted(glob.glob(S + '/tank-*.png') + glob.glob(S + '/hero-*.png')):
    n = os.path.basename(f)[:-4]; hero = n[0] == 'h'; im = Image.open(f).convert('RGBA')
    # a touch of sharpening: the battle shows these at a quarter of their size; alpha stays as rendered
    rgb = im.convert('RGB').filter(ImageFilter.UnsharpMask(1.2, 45 if hero else 70, 1)); rgb.putalpha(im.getchannel('A'))
    rgb.save(f'{D}/{n}.webp', quality=80 if hero else 78 if 'track' not in n else 72, method=6, alpha_quality=80)
    k = 'hero' if hero else 'tank'; tot[k] = tot.get(k, 0) + os.path.getsize(f'{D}/{n}.webp')
print({k: f'{v // 1024} KB' for k, v in tot.items()})
