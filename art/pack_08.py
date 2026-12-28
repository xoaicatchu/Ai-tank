"""Props, liquids, clouds and the small map pictures as webp. Usage: python pack_08.py RENDERS_DIR DEST   or   python pack_08.py maps DEST
'maps' puts the finished sky-*, land-* and cloud-* files in DEST together into map-<MAP>.webp; run it last, after every change of the scenery."""
import sys, os, re, glob, io
import numpy as np
from PIL import Image, ImageEnhance

SRC, D = sys.argv[1:3]
THEMES = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../packages/assets/src/themes.ts')).read()
Q = dict(tree=66, pine=62, bush=68, cloud=72)
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)
def put(im, name, q=74, aq=82): p = f'{D}/{name}.webp'; im.save(p, quality=q, method=6, alpha_quality=aq); print(name, im.size, os.path.getsize(p))


def noise(w, h, f, seed):
    r = np.random.default_rng(seed); o = np.zeros((h, w)); a = 1; t = 0
    for i in range(4): n = Image.fromarray((r.random((max(2, int(h / f * 2 ** i)) + 2, max(2, int(w / f * 2 ** i)) + 2)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC); o += np.asarray(n) / 255 * a; t += a; a *= .55
    return o / t
def cloth():
    """Flat torn banner; the game bends and shades it. The left edge is tied to the pole, the right end is in shreds."""
    k = 3; W, H = 168 * k, 100 * k; v, u = np.mgrid[0:H, 0:W]; u = u / W; v = v / H; n, f = noise(W, H, 90, 1), noise(W, H, 14, 2); weave = 1 + .05 * np.sin(v * H * 1.05) + .04 * np.sin(u * W * 1.05)
    c = np.array((186, 52, 26.)) * (.70 + .52 * n)[..., None]; band = (np.abs(v - .5) > .40) & (np.abs(v - .5) < .455); c[band] = np.array((226, 176, 84)) * (.72 + .4 * n[band])[:, None]
    x = u - .40 + np.abs(v - .5) * .55; ch = ((x > .0) & (x < .085) | (x > .15) & (x < .235)) & (np.abs(v - .5) < .27); c[ch] = np.array((236, 214, 168)) * (.70 + .42 * f[ch])[:, None]
    c *= weave[..., None]; c *= (1 - .45 * np.clip((f - .56) * 5, 0, 1) * np.clip(u * 1.6, .2, 1))[..., None]; c[u < .035] *= .55
    # shreds: long tears that run in from the free end
    r = np.random.default_rng(4); end = np.full(H, .93)
    for y, w, l in zip((.10, .27, .46, .63, .83, .96), (.05, .035, .06, .04, .05, .05), (.10, .30, .17, .34, .13, .24)): end = np.minimum(end, .95 - l * np.clip(1 - np.abs(v[:, 0] - y) / w, 0, 1) ** .7)
    end = end + (noise(H, 4, 12, 7)[0] - .5) * .09; a = np.clip((end[:, None] - u + (f - .5) * .05) * 60, 0, 1); edge = np.minimum(v, 1 - v); a *= np.clip((edge - .010 - .035 * np.clip(noise(W, 4, 30, 9)[1] - .45, 0, 1)) * 90, 0, 1)
    for x0, y0, q in ((.70, .30, .030), (.60, .74, .022), (.80, .58, .020)): a *= np.clip((np.hypot((u - x0) * 1.68, v - y0) - q * (.6 + n)) * 120, 0, 1)
    c *= (1 - .5 * np.exp(-np.clip(end[:, None] - u, 0, 1) * 26))[..., None]; return Image.fromarray(np.dstack([np.clip(c, 0, 255), a * 255]).astype(np.uint8), 'RGBA').resize((168, 100), Image.LANCZOS)


LIFT = dict(tree=.76, bush=.80, pine=.86, deadtree=.88)  # foliage has to hold its own against bright skies
def lift(im, g): a = im.getchannel('A'); r, gg, b = ImageEnhance.Color(im.convert('RGB')).enhance(1 + (1 - g) * 1.6).split(); t = [round(255 * (i / 255) ** g) for i in range(256)]; return Image.merge('RGBA', (r.point(t), gg.point(t), b.point(t), a))
LIQ = dict(water='GREEN_VALLEY', quicksand='DESERT_WAR', icewater='FROZEN_MOUNTAIN', lava='VOLCANO_ISLAND', toxic='DESTROYED_CITY', void='MOON_BASE')
def theme(m): return re.search(m + r': theme\(\{(.*?)\n  \}\)', THEMES, re.S).group(1)
def sea(f, kind):
    """The surface sinks into the deep colour, so the plain area under the strip joins without a seam."""
    im = np.asarray(Image.open(f).convert('RGBA')).astype(float); H = im.shape[0]; hz = re.search(r"deep: '(#\w+)'.*?alpha: ([\d.]+)", theme(LIQ[kind])); deep = rgb(hz.group(1)); a0 = float(hz.group(2)); rows = np.where(im[..., 3].mean(1) > 128)[0][0]; low = np.arange(H) > H * .6; cover = im[..., 3:] / 255; im[..., :3] = np.where(low[:, None, None], im[..., :3] * cover + deep * (1 - cover), im[..., :3]); im[low, :, 3] = 255; t = np.clip((np.arange(H) - rows) / (H - 1 - rows), 0, 1); k = np.clip((t - .22) / .70, 0, 1) ** .9; k = (k * k * (3 - 2 * k))[:, None, None]
    c = im[..., :3] * (1 - k) + deep * k; al = im[..., 3] * np.clip(a0 + (1 - a0) * np.clip(t * 2.5, 0, 1), 0, 1)[:, None]; return Image.fromarray(np.dstack([c, al]).astype(np.uint8), 'RGBA')


def smooth(t): return t * t * (3 - 2 * t)
def small(m, w=800, h=450):
    """What paintMap in apps/web/src/game/art.ts draws, once and for all, at the size of a menu card."""
    t = theme(m); L = lambda n: Image.open(f'{D}/{n}.webp').convert('RGBA'); S = 2; W, H = w * S, h * S; sky = L(f'sky-{m}'); k = max(W / sky.width, H / sky.height); sky = sky.resize((round(sky.width * k), round(sky.height * k)), Image.LANCZOS); x, y = (sky.width - W) // 2, (sky.height - H) // 2; out = sky.crop((x, y, x + W, y + H))
    cl = re.search(r"cloud: \{ light: '(#\w+)', shade: '(#\w+)', alpha: ([\d.]+), count: (\d+)", t); A, B = rgb(cl.group(2)), rgb(cl.group(1)); r = np.random.default_rng(5)
    for i in range(int(cl.group(4))):
        im = np.asarray(L(f'cloud-{i % 3}')).astype(float); v = np.clip((im[..., 1:2] - 70) / 175, 0, 1); im = Image.fromarray(np.dstack([A + (B - A) * v, im[..., 3] * float(cl.group(3)) * .85]).astype(np.uint8), 'RGBA'); s = H * r.uniform(.13, .27) / im.height; im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); out.alpha_composite(im.crop((0, 0, min(im.width, W), im.height)), (int(np.clip((i + r.uniform(0, .8)) / int(cl.group(4)) * W - W * .1, 0, max(0, W - im.width))), int(H * r.uniform(.03, .28))))
    haze = re.findall(r"\['(#\w+)', ([\d.]+)\]", re.search(r'haze: (\[\[.*?\]\])', t).group(1)); yy = np.arange(H) / H
    for i, (base, hg) in enumerate(((.86, .62), (.96, .56), (1.06, .48))):
        im = L(f'land-{m}-{i + 1}'); s = H * hg / im.height; im = im.resize((round(im.width * s), round(H * hg)), Image.LANCZOS); top = round(H * (base + .06) - im.height); x = -int((.32 if m == 'VOLCANO_ISLAND' else .1) * (i + 1) * im.width) % im.width - im.width
        while x < W:
            a = max(0, -x); c = im.crop((a, 0, min(im.width, W - x), min(im.height, H - top))); 
            if c.width > 0: out.alpha_composite(c, (max(0, x), top))
            x += im.width
        if i < 2: a = smooth(np.clip((yy - (base + .06 - .42)) / .37, 0, 1)) * float(haze[i][1]); out.alpha_composite(Image.fromarray(np.broadcast_to(np.dstack([np.full((H, 1), c) for c in rgb(haze[i][0])] + [a[:, None] * 255]), (H, W, 4)).astype(np.uint8), 'RGBA'))
    s = re.search(r"sun: \{ x: ([\d.]+), y: ([\d.]+), r: ([\d.]+), color: '(#\w+)', bloom: ([\d.]+)", t); Y, X = np.mgrid[0:H, 0:W]; d = np.clip(1 - np.hypot(X - W * float(s.group(1)), Y - H * float(s.group(2))) / (H * float(s.group(3))), 0, 1) ** 2.4 * float(s.group(5)); o = np.asarray(out.convert('RGB')).astype(float) + d[..., None] * rgb(s.group(4))
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)


if SRC == 'maps':
    for m in LIQ.values():
        if os.path.exists(f'{D}/sky-{m}.webp'): put(small(m), f'map-{m}', 64)
        else: print('no sky yet for', m)
else:
    for f in sorted(glob.glob(f'{SRC}/*.png')):
        n = os.path.basename(f)[:-4]; kind = n.split('-')[1]
        if kind in LIQ: put(sea(f, kind), n, 62, 80)
        else: put(lift(Image.open(f).convert('RGBA'), LIFT.get(kind, 1)), n, Q.get(kind, Q.get(n.split('-')[0], 72)))
    if glob.glob(f'{SRC}/prop-banner*'): put(cloth(), 'prop-cloth-0', 80)
for g in ('prop', 'cloud', 'map'): print(g, sum(os.path.getsize(f) for f in glob.glob(f'{D}/{g}-*.webp')) // 1024, 'KB')
