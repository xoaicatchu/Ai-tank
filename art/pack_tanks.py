"""Raw hero renders to the webp files of the game. Usage: python pack_tanks.py IN DEST. The battle parts are painted by tank_paint.py, not packed here."""
import sys, glob, os
import numpy as np
from PIL import Image, ImageFilter
S, D = sys.argv[1:3]; os.makedirs(D, exist_ok=True); tot = {}
for f in sorted(glob.glob(S + '/hero-*.png')):
    n = os.path.basename(f)[:-4]; im = Image.open(f).convert('RGBA')
    # the baked shadow has to run out before the picture ends; shadow = black and not solid
    a = np.asarray(im).astype(float); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; al = a[..., 3] / 255; dark = np.clip(1 - a[..., :3].max(2) / 26, 0, 1) * np.clip((.985 - al) / .03, 0, 1)
    d = np.hypot((x / w - .5) / .5, (y / h - .72) / .27); fade = np.clip((1 - d) / .38, 0, 1); fade = fade * fade * (3 - 2 * fade); soft = np.clip((al - .10) / .80, 0, 1) * .92
    a[..., 3] = 255 * (al * (1 - dark) + soft * fade * dark); im = Image.fromarray(a.round().astype('uint8'), 'RGBA')
    if 'PHANTOM' not in n:  # sky light on oily steel turns violet around the wheels: make it neutral
        a = np.asarray(im).copy(); low = a[int(a.shape[0] * .52):]; low[..., 1] = np.maximum(low[..., 1], (np.minimum(low[..., 0], low[..., 2]) * .97).astype('uint8')); im = Image.fromarray(a, 'RGBA')
    # a touch of sharpening; alpha stays as rendered
    rgb = im.convert('RGB').filter(ImageFilter.UnsharpMask(1.2, 45, 1)); rgb.putalpha(im.getchannel('A'))
    rgb.save(f'{D}/{n}.webp', quality=88, method=6, alpha_quality=80)
    tot['hero'] = tot.get('hero', 0) + os.path.getsize(f'{D}/{n}.webp')
print({k: f'{v // 1024} KB' for k, v in tot.items()})
