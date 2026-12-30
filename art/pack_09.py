"""Menu pictures to webp. Usage: python pack_09.py RAW_DIR [HERO_DIR] [DEST]
RAW_DIR holds the output of keyart.py, cards.py and menu.py, HERO_DIR that of heroes.py. Missing files are skipped, so one picture can be replaced alone.
"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
PLAN = {'home': ('key-home', (2560, 1440), 88), 'home-tall': ('key-home-tall', (1290, 2796), 88), 'ui-hangar': ('ui-hangar', None, 88), 'ui-logo': ('ui-logo', None, 92)} | {n: (f'ui-mode-{n}', (720, 405), 88) for n in ('ranked', 'solo', 'local', 'practice', 'create', 'join', 'hunt')}

def clean_hero(im):
    """The baked shadow has to run out before the picture ends (shadow = black and not solid); sky light on oily steel turns violet around the wheels: neutral; then edge definition."""
    if im.width < 1400: im = im.resize((1400, round(1400 * im.height / im.width)), Image.LANCZOS)
    a = np.asarray(im).astype('f4'); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; al = a[..., 3] / 255; dark = np.clip(1 - a[..., :3].max(2) / 26, 0, 1) * np.clip((.985 - al) / .03, 0, 1)
    d = np.hypot((x / w - .5) / .5, (y / h - .72) / .27); fade = np.clip((1 - d) / .38, 0, 1); fade = fade * fade * (3 - 2 * fade); soft = np.clip((al - .10) / .80, 0, 1) * .92; a[..., 3] = 255 * (al * (1 - dark) + soft * fade * dark)
    low = a[int(h * .52):]; low[..., 1] = np.maximum(low[..., 1], np.minimum(low[..., 0], low[..., 2]) * .97); im = Image.fromarray(a.round().astype('u1'), 'RGBA'); k = w / 1400
    c = im.convert('RGB').filter(ImageFilter.UnsharpMask(9 * k, 32, 0)).filter(ImageFilter.UnsharpMask(1.3 * k, 90, 1)); c.putalpha(im.getchannel('A')); return c

if __name__ == '__main__':
    S = sys.argv[1]; HD = sys.argv[2] if len(sys.argv) > 2 else ''; D = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, '../apps/web/src/art'); total = 0
    def save(im, name, q):
        global total
        im.save(f'{D}/{name}.webp', quality=q, method=6, alpha_quality=95); n = os.path.getsize(f'{D}/{name}.webp'); total += n; print(name, im.size, n // 1024, 'KB')
    for src, (name, size, q) in PLAN.items():
        p = f'{S}/{src}.png'
        if not os.path.exists(p): continue
        im = Image.open(p); im = im if src == 'ui-logo' else im.convert('RGB'); save(im.resize(size, Image.LANCZOS) if size and im.size != size else im, name, q)
    for f in sorted(os.listdir(HD)) if HD else []:
        if f.startswith('hero-'): save(clean_hero(Image.open(f'{HD}/{f}').convert('RGBA')), f[:-4], 88)
    print('total', total // 1024, 'KB')
