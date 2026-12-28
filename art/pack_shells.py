"""Bloom, painted effects and webp for the renders of shells.py. Usage: python pack_shells.py RAW_DIR DEST_DIR [contact-sheet.png]"""
import sys, glob, os, numpy as np
from PIL import Image, ImageFilter
RAW, DEST = sys.argv[1:3]; os.makedirs(DEST, exist_ok=True)
SIZE = {'shell': (160, 104), 'icon': (128, 128), 'gear-crate': (192, 192), 'gear-chute': (320, 260), 'gear-plane': (960, 300)}
load = lambda p: np.asarray(Image.open(p).convert('RGBA'), np.float32) / 255
def gm(n, r): d = np.arange(n); m = np.exp(-((d[:, None] - d) ** 2) / (2 * max(r, .3) ** 2)); return (m / m[n // 2].sum()).astype(np.float32)
def blur(a, r): return np.einsum('ij,jkc->ikc', gm(a.shape[0], r), np.einsum('ijc,jk->ikc', a, gm(a.shape[1], r)))
def over(top, bot): return top + bot * (1 - top[..., 3:4])  # both premultiplied


def bloom(im, g, k):
    """Light that spills over the edge: near white core, wide coloured halo."""
    w = im.shape[1]; e = g[..., :3] * g[..., 3:4]; h = sum(blur(e, w * r) * q for r, q in ((.008, .55), (.025, .50), (.07, .42))) * k; h = np.minimum(h, 1)
    rgb = 1 - (1 - im[..., :3]) * (1 - h * (.35 + .65 * (1 - im[..., 3:4]))); a = 1 - (1 - im[..., 3:4]) * (1 - np.clip(h.max(2, keepdims=True) * 1.05, 0, 1)); return np.concatenate([np.minimum(rgb, a), a], 2)
def finish(f):
    n = os.path.basename(f)[:-4]; im = load(f); im[..., :3] *= im[..., 3:4]; gp = f[:-4] + '.g.png'; size = SIZE.get(n) or SIZE.get(n.split('-')[0])
    if n.startswith('icon'): import shell_fx; im = shell_fx.apply(n, im, over, blur)
    if os.path.exists(gp): im = bloom(im, load(gp), 1.0)
    a = np.maximum(im[..., 3:4], 1e-4); im = np.concatenate([np.clip(im[..., :3] / a, 0, 1), im[..., 3:4]], 2); y = im[..., :3] @ [.3, .59, .11]
    im[..., :3] = np.clip(y[..., None] + (im[..., :3] - y[..., None]) * 1.08, 0, 1); im[..., :3] = im[..., :3] + (im[..., :3] - .5) * im[..., :3] * (1 - im[..., :3]) * .35  # a touch of colour and contrast
    p = Image.fromarray((np.clip(np.concatenate([im[..., :3] * im[..., 3:4], im[..., 3:4]], 2), 0, 1) * 255 + .5).astype('uint8'), 'RGBa').resize(size, Image.LANCZOS)
    p = p.filter(ImageFilter.UnsharpMask(.8, 45, 0)); q = np.asarray(p).copy(); q[..., :3] = np.minimum(q[..., :3], q[..., 3:4]); return n, Image.fromarray(q, 'RGBa').convert('RGBA')


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); done = []; total = 0
    for f in sorted(glob.glob(RAW + '/*.png')):
        if f.endswith('.g.png'): continue
        n, p = finish(f); done.append((n, p)); q = f'{DEST}/{n}.webp'; p.save(q, quality=80 if n[0] == 'i' else 84, method=6, alpha_quality=80); total += os.path.getsize(q)
    print(len(done), 'files', total // 1024, 'KB')
    if len(sys.argv) > 3:  # everything large, and again at the size the player sees, over a light and a dark ground
        W = 1500; x = y = row = 0; S = Image.new('RGB', (W, 2600), (84, 104, 122)); S.paste((24, 28, 36), (0, 1300, W, 2600))
        for z in (1, 0):
            for n, p in done:
                q = p if z else p.resize((max(1, round(p.width * .34)), max(1, round(p.height * .34))), Image.LANCZOS)
                if q.width > 480: q = q.resize((480, 150))
                if x + q.width > W: x = 0; y += row; row = 0
                S.paste(q, (x, y), q)
                if y + 1300 + q.height < 2600: S.paste(q, (x, y + 1300), q)
                x += q.width + 6; row = max(row, q.height + 4)
            x = 0; y += row + 8; row = 0
        c = S.crop((0, 0, W, min(y, 1300))); d = S.crop((0, 1300, W, 1300 + min(y, 1300))); o = Image.new('RGB', (W, c.height * 2)); o.paste(c, (0, 0)); o.paste(d, (0, c.height)); o.save(sys.argv[3])
