"""Start screen picture: the detailed hero tank on lit ground, in front of the painted battle, which is out of focus like the back of a photo.
Usage: python keyart.py BACK_DIR GROUND_DIR DEST   BACK_DIR holds the painted battles wide.webp and tall.webp (key-home*.webp of commit 102178b), GROUND_DIR the tiles of relief.py.
Needs opencv, numpy and Pillow, and hero-*-a/b.webp in DEST."""
import sys
import cv2, numpy as np
from PIL import Image
B, G, D = sys.argv[1:4]
lin = lambda v: (v.astype('f4') / 255) ** 2.2
out8 = lambda v: (np.clip(v, 0, 1) ** (1 / 2.2) * 255).round().astype('u1')
def hero(name, paint, w):
    a, b = (np.asarray(Image.open(f'{D}/hero-{name}-{q}.webp').convert('RGBA')) for q in 'ab'); p = np.array([int(paint[i:i + 2], 16) for i in (0, 2, 4)]); la, lb = lin(a[..., :3]), lin(b[..., :3])
    c = np.clip((la + (lb - la) * 2 * lin(p)) * 2, 0, 1.6); al = a[..., 3:].astype('f4') / 255; im = np.concatenate([c * al, al], -1); k = w / im.shape[1]; return cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_LANCZOS4)
def over(dst, im, x, y, grade=(1, 1, 1)):
    h, w = im.shape[:2]; x0, y0, x1, y1 = max(0, x), max(0, y), min(dst.shape[1], x + w), min(dst.shape[0], y + h); s = im[y0 - y:y1 - y, x0 - x:x1 - x]; a = np.clip(s[..., 3:], 0, 1); dst[y0:y1, x0:x1] = dst[y0:y1, x0:x1] * (1 - a) + np.clip(s[..., :3], 0, None) * np.array(grade, 'f4')
def make(src, dest, horizon, old, tank, others, focus):
    im = np.asarray(Image.open(f'{B}/{src}.webp').convert('RGB')); H, W = im.shape[:2]
    m = np.zeros((H, W), 'u1'); cv2.fillPoly(m, [np.array(old, int)], 255); small = cv2.resize(im, (W // 4, H // 4), interpolation=cv2.INTER_AREA); hole = cv2.dilate(cv2.resize(m, (W // 4, H // 4)), np.ones((5, 5), 'u1')); small = cv2.inpaint(small, hole, 9, cv2.INPAINT_TELEA); fill = cv2.resize(small, (W, H), interpolation=cv2.INTER_CUBIC); im = np.where(m[..., None] > 0, fill, im)
    c = lin(im); far = cv2.GaussianBlur(c, (0, 0), focus); glow = cv2.GaussianBlur(np.clip(c - .45, 0, 1), (0, 0), focus * 7); c = far * .92 + glow * .9  # out of focus, bright parts bloom
    y = np.arange(H)[:, None, None]; haze = np.exp(-((y - horizon) / (H * .085)) ** 2); c = c * (1 - .38 * haze) + np.array((.62, .30, .13), 'f4') * .38 * haze
    # ground: a flat tile seen in perspective
    t = np.concatenate([lin(np.asarray(Image.open(f'{G}/tile-{n}.png').convert('RGB')))[None] for n in ('GREEN_soil', 'CITY_soil')]); t = t[0] * .45 + t[1] * .55; N = t.shape[0]; pyr = [t]
    for _ in range(6): pyr.append(cv2.resize(pyr[-1], None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
    yy, xx = np.mgrid[0:H, 0:W].astype('f4'); d = np.maximum(yy - horizon, 1.) / H; z = .30 / d; near = (xx - W * .5) / W; u = near * z * 1.05 * W / 1290; v = z * .9; g = np.zeros((H, W, 3), 'f4'); lod = np.clip(np.log2(z * 1.05 * N / 1290 * 2.2), 0, 5.99)
    for i, p in enumerate(pyr):
        n = p.shape[0]; s = cv2.remap(np.tile(p, (2, 2, 1)), (u % 1) * n, ((-v) % 1) * n, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); g += s * np.clip(1 - abs(lod - i), 0, 1)[..., None]
    far_k = np.exp(-d * 9)[..., None]; lum = g.mean(-1, keepdims=True); g = (g * 1.5 + (lum - cv2.GaussianBlur(lum, (0, 0), 24)[..., None]) * .9) * np.array((1.05, .80, .60), 'f4') * (1 - .45 * np.clip(d * 1.7, 0, 1))[..., None]; g = g * (1 - far_k * .75) + np.array((.60, .28, .12), 'f4') * far_k * .75
    edge = horizon + 7 * np.sin(xx / W * 17) + 5 * np.sin(xx / W * 41 + 1); k = np.clip((yy - edge) / 5, 0, 1)[..., None]; c = c * (1 - k) + np.clip(g, 0, 1.5) * k
    for name, paint, w, x, yb, dim in others: h = hero(name, paint, w); h = cv2.GaussianBlur(h, (0, 0), focus * .28); over(c, h, x, yb - h.shape[0], dim)
    name, paint, w, x, yb = tank; h = hero(name, paint, w); hh, hw = h.shape[:2]; a = h[..., 3]
    # warm light of the sunset on edges that face right and up, taken from the slope of the outline and of the picture itself
    b = cv2.GaussianBlur(a, (0, 0), w / 300); rim = np.clip(cv2.Sobel(b, cv2.CV_32F, 1, 0, ksize=5) * -.10 + cv2.Sobel(b, cv2.CV_32F, 0, 1, ksize=5) * .05, 0, 1) * np.clip(a - .97, 0, .03) / .03; h[..., :3] *= np.array((1.22, 1.06, .90), 'f4'); h[..., :3] += rim[..., None] * np.array((1.0, .48, .14), 'f4') * .9
    sh = np.zeros((hh + hw // 6, hw), 'f4'); cv2.ellipse(sh, (int(hw * .50), int(hh * .84)), (int(hw * .46), int(hh * .13)), 5, 0, 360, 1., -1); sh = cv2.GaussianBlur(sh, (0, 0), w / 28); s4 = np.dstack([sh * 0] * 3 + [sh * .8]); over(c, s4, x, yb - hh); over(c, h, x, yb - hh)
    r = np.random.default_rng(3)  # sparks in the air, some near the lens
    sp = np.zeros((H, W), 'f4')
    for i in range(W * H // 14000):
        px, py = r.integers(0, W), int(horizon * 1.25 - abs(r.normal()) * H * .30); q = r.random() ** 4; ln = 3 + 22 * q; an = -.5 + r.normal() * .5; cv2.line(sp, (int(px), py), (int(px + ln * np.cos(an)), int(py + ln * np.sin(an))), float(.35 + .65 * r.random()), 1 + int(3 * q), cv2.LINE_AA)
    c = c + sp[..., None] * np.array((1.3, .62, .18), 'f4') + cv2.GaussianBlur(sp, (0, 0), 7)[..., None] * np.array((1.4, .5, .1), 'f4')
    vg = 1 - .42 * np.clip(np.hypot((xx / W - .5) * 1.2, (yy / H - .5) * 1.25) * 1.5 - .45, 0, 1); c = c * vg[..., None]; c = c * 1.06 / (1 + np.maximum(c - .7, 0) * .8); Image.fromarray(out8(c)).save(f'{D}/{dest}.webp', quality=90, method=6); print(dest, im.shape)
make('wide', 'key-home', 905, [(990, 900), (1040, 800), (1130, 700), (1300, 640), (1490, 560), (1730, 560), (1760, 650), (2130, 610), (2150, 860), (2140, 1010), (1700, 1240), (1050, 1070)], ('RANGER', '5f7f3a', 1600, 850, 1395), [('THUNDER', '4f78a8', 470, 60, 985, (.80, .66, .56))], 5)
make('tall', 'key-home-tall', 1500, [(0, 1500), (0, 1340), (200, 1240), (560, 1240), (700, 1290), (1010, 1290), (1020, 1660), (600, 1860), (0, 1760)], ('RANGER', '5f7f3a', 1560, -150, 2010), [], 5)
