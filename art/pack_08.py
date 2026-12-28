"""Props, liquids, clouds and the small map pictures as webp. Usage: python pack_08.py RENDERS_DIR DEST   or   python pack_08.py maps DEST
'maps' puts the finished sky-*, land-* and cloud-* files in DEST together into map-<MAP>.webp; run it last, after every change of the scenery."""
import sys, os, re, glob
import numpy as np
from PIL import Image

SRC, D = sys.argv[1:3]
THEMES = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../packages/assets/src/themes.ts')).read()
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def put(im, name, q=90, aq=95): p = f'{D}/{name}.webp'; im.save(p, quality=q, method=6, alpha_quality=aq, exact=False); print(name, im.size, os.path.getsize(p))


LIQ = dict(water='GREEN_VALLEY', quicksand='DESERT_WAR', icewater='FROZEN_MOUNTAIN', lava='VOLCANO_ISLAND', toxic='DESTROYED_CITY', void='MOON_BASE')
def theme(m): return re.search(m + r': theme\(\{(.*?)\n  \}\)', THEMES, re.S).group(1)

def small(m, w=800, h=450):
    """What paintMap in apps/web/src/game/art.ts draws, once and for all, at the size of a menu card."""
    t = theme(m); L = lambda n: Image.open(f'{D}/{n}.webp').convert('RGBA'); S = 2; W, H = w * S, h * S; sky = L(f'sky-{m}'); k = max(W / sky.width, H / sky.height); sky = sky.resize((round(sky.width * k), round(sky.height * k)), Image.LANCZOS); x, y = (sky.width - W) // 2, (sky.height - H) // 2; out = sky.crop((x, y, x + W, y + H))
    cl = re.search(r"cloud: \{ light: '(#\w+)', shade: '(#\w+)', alpha: ([\d.]+), count: (\d+)", t); A, B = rgb(cl.group(2)), rgb(cl.group(1)); r = np.random.default_rng(5)
    for i in range(int(cl.group(4))):
        im = np.asarray(L(f'cloud-{i % 3}')).astype(float); v = np.clip((im[..., 1:2] - 70) / 175, 0, 1); im = Image.fromarray(np.dstack([A + (B - A) * v, im[..., 3] * float(cl.group(3)) * .85]).astype(np.uint8), 'RGBA'); s = H * r.uniform(.13, .27) / im.height; im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); out.alpha_composite(im.crop((0, 0, min(im.width, W), im.height)), (int(np.clip((i + r.uniform(0, .8)) / int(cl.group(4)) * W - W * .1, 0, max(0, W - im.width))), int(H * r.uniform(.03, .28))))
    for i, (base, hg) in enumerate(((.86, .62), (.96, .56), (1.06, .48))):
        im = L(f'land-{m}-{i + 1}'); s = H * hg / im.height; im = im.resize((round(im.width * s), round(H * hg)), Image.LANCZOS); top = round(H * (base + .06) - im.height); x = -int((.32 if m == 'VOLCANO_ISLAND' else .1) * (i + 1) * im.width) % im.width - im.width
        while x < W:
            a = max(0, -x); c = im.crop((a, 0, min(im.width, W - x), min(im.height, H - top))); 
            if c.width > 0: out.alpha_composite(c, (max(0, x), top))
            x += im.width
    return out.convert('RGB').resize((w, h), Image.LANCZOS)


if SRC == 'maps':
    for m in LIQ.values():
        if os.path.exists(f'{D}/sky-{m}.webp'): put(small(m), f'map-{m}', 88)
        else: print('no sky yet for', m)
else:
    for f in sorted(glob.glob(f'{SRC}/*.png')): put(Image.open(f), os.path.basename(f)[:-4])
for g in ('prop', 'cloud', 'map'): print(g, sum(os.path.getsize(f) for f in glob.glob(f'{D}/{g}-*.webp')) // 1024, 'KB')
