"""Raw tank renders to the webp files of the game. Usage: python pack_tanks.py IN DEST. Works for battle parts and heroes."""
import sys, glob, os
import numpy as np
from PIL import Image, ImageFilter
S, D = sys.argv[1:3]; os.makedirs(D, exist_ok=True); tot = {}
for f in sorted(glob.glob(S + '/tank-*.png') + glob.glob(S + '/hero-*.png')):
    n = os.path.basename(f)[:-4]; hero = n[0] == 'h'; im = Image.open(f).convert('RGBA')
    if hero:  # the baked shadow has to run out before the picture ends; shadow = black and not solid
        a = np.asarray(im).astype(float); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; al = a[..., 3] / 255; dark = np.clip(1 - a[..., :3].max(2) / 26, 0, 1) * np.clip((.985 - al) / .03, 0, 1)
        d = np.hypot((x / w - .5) / .5, (y / h - .72) / .27); fade = np.clip((1 - d) / .38, 0, 1); fade = fade * fade * (3 - 2 * fade); soft = np.clip((al - .10) / .80, 0, 1) * .92
        a[..., 3] = 255 * (al * (1 - dark) + soft * fade * dark); im = Image.fromarray(a.round().astype('uint8'), 'RGBA')
    if 'PHANTOM' not in n and 'barrel' not in n:  # sky light on oily steel turns violet around the wheels: make it neutral
        a = np.asarray(im).copy(); low = a[int(a.shape[0] * .52):]; low[..., 1] = np.maximum(low[..., 1], (np.minimum(low[..., 0], low[..., 2]) * .97).astype('uint8')); im = Image.fromarray(a, 'RGBA')
    if not hero: im = Image.merge('RGBA', [c.point(lambda v: min(255, round(v * 1.09))) for c in im.split()[:3]] + [im.getchannel('A')])  # small on a bright map: a little more light
    # a touch of sharpening: the battle shows these at a quarter of their size; alpha stays as rendered
    rgb = im.convert('RGB').filter(ImageFilter.UnsharpMask(1.2, 45 if hero else 70, 1)); rgb.putalpha(im.getchannel('A'))
    rgb.save(f'{D}/{n}.webp', quality=84 if hero else 82 if 'track' not in n else 76, method=6, alpha_quality=80)
    k = 'hero' if hero else 'tank'; tot[k] = tot.get(k, 0) + os.path.getsize(f'{D}/{n}.webp')
print({k: f'{v // 1024} KB' for k, v in tot.items()})
