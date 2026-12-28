"""Painter's finish and webp for the renders of shells.py. Usage: python pack_shells.py RAW_DIR DEST_DIR [name-part]"""
import sys, glob, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import shell_fx
SIZE = {'shell': (200, 130), 'shell-fly': (320, 208), 'icon': (256, 256), 'gear-crate': (192, 192), 'gear-chute': (240, 195), 'gear-plane': (720, 225)}
load = lambda p: np.asarray(Image.open(p).convert('RGBA'), np.float32) / 255
def over(top, bot): return top + bot * (1 - top[..., 3:4])  # both premultiplied


def fill(im, share=.94, round_=1.06):
    """Square crop that lets the drawing fill a round button: its box takes `share` of the picture, its smallest circle at most `round_`."""
    ys, xs = np.nonzero(im[..., 3] > .4); P = np.stack([xs, ys], 1)[::7].astype(float); c = np.array([(xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2]); b = max(np.ptp(xs), np.ptp(ys)) + 1
    for i in range(300): d = P - c; q = np.hypot(*d.T); j = q.argmax(); c = c + d[j] * .5 / (i + 2)
    r = np.hypot(*(P - c).T).max(); s = max(b / share, 2 * r / round_); lo = np.array([xs.min(), ys.min()]); hi = np.array([xs.max(), ys.max()]); m = s * (1 - share) / 2; c = np.clip(c, hi + m - s / 2, np.maximum(lo - m + s / 2, hi + m - s / 2)); return c, s
def finish(f):
    n = os.path.basename(f)[:-4]; im = load(f); icon = n.startswith('icon'); im[..., :3] *= im[..., 3:4]
    gp = f[:-4] + '.g.png'; size = SIZE.get(n) or SIZE.get(n.split('-')[0])
    if os.path.exists(gp): g = load(gp); lum = (g[..., :3] * g[..., 3:4]); glow = np.clip(shell_fx.gauss(lum.max(2), 1.5) * 1.6, 0, 1)
    else: glow = np.zeros(im.shape[:2], np.float32); lum = im[..., :3] * 0
    k = im.shape[1] / size[0] if not icon else 2
    if n == 'gear-crate': im, lum, glow = (np.pad(q, ((12, 12), (12, 12), (0, 0))[:q.ndim]) for q in (im, lum, glow))  # room for its contour
    if icon: m = ((round(im.shape[0] * shell_fx.PAD),) * 2,) * 2; im, lum, glow = np.pad(im, (*m, (0, 0))), np.pad(lum, (*m, (0, 0))), np.pad(glow, m)
    im = shell_fx.paint_over(im, glow, w=(1.6 if icon else 1.9) * k, smooth=.20 if n in ('icon-w-ICE', 'icon-w-BLACK_HOLE', 'shell-ice') else .09)
    if icon:
        im = shell_fx.apply(n, im, over); im = shell_fx.contour(im, 2.5, .22); c, s = fill(im)
    h = np.minimum(shell_fx.gauss(lum, 4 * k / 2) * .5 + shell_fx.gauss(lum, 9 * k / 2) * .35, 1) * (1 - im[..., 3:4]) * (.75 if icon else .5); im = np.concatenate([im[..., :3] + h, np.clip(im[..., 3:4] + h.max(2, keepdims=True), 0, 1)], 2)  # a tight rim of light, no veil
    im = np.clip(im, 0, 1); im[..., :3] = np.minimum(im[..., :3], im[..., 3:4]); p = Image.fromarray((im * 255 + .5).astype('uint8'), 'RGBa')
    if icon: q = 200; P = Image.new('RGBa', (p.width + 2 * q, p.height + 2 * q)); P.paste(p, (q, q)); x, y = c + q - s / 2; p = P.resize(size, Image.LANCZOS, box=(x, y, x + s, y + s))
    else: p = p.resize(size, Image.LANCZOS)
    a = np.asarray(p.convert('RGBA'), np.float32) / 255; o = a[..., 3:4]; b = shell_fx.gauss(np.concatenate([a[..., :3] * o, o], 2), .9); a[..., :3] = np.clip(a[..., :3] + (a[..., :3] - b[..., :3] / np.maximum(b[..., 3:4], .01)) * .55 * (o > .3), 0, 1)
    return n, Image.fromarray((a * 255 + .5).astype('uint8'), 'RGBA')


if __name__ == '__main__':
    RAW, DEST = sys.argv[1:3]; part = sys.argv[3] if len(sys.argv) > 3 else ''; os.makedirs(DEST, exist_ok=True); total = n_ = 0
    for f in sorted(glob.glob(RAW + '/*.png')):
        if f.endswith('.g.png') or part not in f: continue
        n, p = finish(f); q = f'{DEST}/{n}.webp'; p.save(q, quality=90, method=6, alpha_quality=95); total += os.path.getsize(q); n_ += 1
    print(n_, 'files', total // 1024, 'KB')
