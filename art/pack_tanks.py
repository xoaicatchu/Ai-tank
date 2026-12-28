"""Raw renders of tanks.py (menu and battle) to the webp files of the game. Usage: python pack_tanks.py IN DEST"""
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

# Battle layers. They are mixed with the player's paint in linear light (art.ts repaint), so every step here is linear too and the two pictures of a pair stay in step.
lin = lambda s: np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4); srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.clip(v, 1e-9, None) ** (1 / 2.4) - .055)
def soft(a, r):
    k = np.exp(-np.arange(-3 * r, 3 * r + 1) ** 2 / (2. * r * r)); k /= k.sum(); a = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, a); return np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, a)
for f in sorted(glob.glob(S + '/tank-*.png')):
    n = os.path.basename(f)[:-4]; a = np.asarray(Image.open(f).convert('RGBA')).astype(float) / 255; al = a[..., 3]; c = lin(a[..., :3])
    if 'PHANTOM' not in n: g = np.minimum(c[..., 0], c[..., 2]) * .97; c[..., 1] = np.maximum(c[..., 1], g); c[..., 2] = np.where(g >= c[..., 1] - 1e-6, np.minimum(c[..., 2], c[..., 1] * 1.12), c[..., 2])  # no violet on bare steel
    c = c * (1.55 if 'track' in n else 1.32) + .004  # sunlit; dark steel still shows its shape on a phone
    p = c * al[..., None]; w = np.maximum(np.stack([soft(al, 2)] * 3, -1), 1e-3); blur = np.stack([soft(p[..., i], 2) for i in range(3)], -1) / w; c = np.clip(c + (c - blur) * .55, 0, 1)
    rim = np.clip((soft(al, 2) - .5) / .42, 0, 1); c = c * (.30 + .70 * rim)[..., None]  # the outline turns away from the light: parts stand off each other without a drawn line
    out = np.concatenate([np.clip(srgb(c), 0, 1), al[..., None]], -1); Image.fromarray((out * 255).round().astype('uint8'), 'RGBA').save(f'{D}/{n}.webp', quality=94, method=6, alpha_quality=100); tot['battle'] = tot.get('battle', 0) + os.path.getsize(f'{D}/{n}.webp')
    if n.endswith('barrel-b'): x = np.nonzero(al[50] > .5)[0]; print(n, 'muzzle at', (x.max() - 20) / 5, 'game px')
print({k: f'{v // 1024} KB' for k, v in tot.items()})
