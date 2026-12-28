"""Skies, the painter's finish and packing for DESERT_WAR and DESTROYED_CITY (no Blender needed here).

python pack_05.py finish RAW MAP 1,2,3,fore   the painted layers from the renders of scene_desert.py / scene_city.py
python pack_05.py sky  RAW MAP          clouds, sun, far range -> RAW/sky-MAP.png
python pack_05.py look RAW MAP          the planes put together like backdrop.ts on an upright phone
python pack_05.py pack RAW DEST         the webp files the game ships
"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter

RANGES = [(.86, .62), (.96, .56), (1.06, .48)]  # base, height: same numbers as apps/web/src/game/art.ts
SIZE = {1: 700, 2: 620, 3: 560, 'fore': 420}
CACHE = '/tmp/s/ag/05/noise.npz'


# ------------------------------------------------------------------ noise volumes, periodic
def _worley(rng, n, cells):
    p = rng.random((cells, cells, cells, 3)); g = (np.arange(n) + .5) / n * cells; i = g.astype(int); f = (g - i).astype(np.float32); d = np.full((n, n, n), 9., np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                q = p[((i + a) % cells)[:, None, None], ((i + b) % cells)[None, :, None], ((i + c) % cells)[None, None, :]].astype(np.float32)
                d = np.minimum(d, (q[..., 0] + a - f[:, None, None]) ** 2 + (q[..., 1] + b - f[None, :, None]) ** 2 + (q[..., 2] + c - f[None, None, :]) ** 2)
    return 1 - np.clip(np.sqrt(d), 0, 1)
def _value(rng, n, cells):
    g = rng.random((cells,) * 3).astype(np.float32); t = np.arange(n) / n * cells; i = t.astype(int); f = t - i; f = (f ** 3 * (f * (f * 6 - 15) + 10)).astype(np.float32)
    for ax in range(3): sh = [1, 1, 1]; sh[ax] = n; k = f.reshape(sh); g = np.take(g, i % cells, ax) * (1 - k) + np.take(g, (i + 1) % cells, ax) * k
    return g
_tex = None
def tex():
    """(soft fractal, billows, fine billows): three 128^3 volumes that repeat."""
    global _tex
    if _tex is None:
        if os.path.exists(CACHE): z = np.load(CACHE); _tex = z['a'], z['b'], z['c']
        else:
            r = np.random.default_rng(5); n = 128; a = sum(_value(r, n, 4 * 2 ** o) * .5 ** o for o in range(5)) / 1.94
            b = (_worley(r, n, 5) * .55 + _worley(r, n, 10) * .30 + _worley(r, n, 20) * .15); c = (_worley(r, n, 12) * .6 + _worley(r, n, 26) * .4)
            nm = lambda q: ((q - q.min()) / (q.max() - q.min())).astype(np.float32); _tex = nm(a), nm(b), nm(c); os.makedirs(os.path.dirname(CACHE), exist_ok=True); np.savez(CACHE, a=_tex[0], b=_tex[1], c=_tex[2])
    return _tex
def tri(T, x, y, z):
    n = T.shape[0]; T = T.ravel(); s = 0; X, Y, Z = (np.floor(q).astype(np.int32) for q in (x, y, z)); fx, fy, fz = (x - X).astype(np.float32), (y - Y).astype(np.float32), (z - Z).astype(np.float32)
    for a in (0, 1):
        wa = fx if a else 1 - fx; ia = ((X + a) % n) * n * n
        for b in (0, 1):
            wb = wa * (fy if b else 1 - fy); ib = ia + ((Y + b) % n) * n
            for c in (0, 1): s = s + T[ib + (Z + c) % n] * wb * (fz if c else 1 - fz)
    return s


# ------------------------------------------------------------------ small picture helpers
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grad(v, stops):
    p = [s[0] for s in stops]; return np.stack([np.interp(v, p, [s[1][k] for s in stops]) for k in range(3)], -1)
def hexc(s): return tuple(int(s[i:i + 2], 16) / 255 for i in (1, 3, 5))
def blur(a, r, wrap=False):
    """Gaussian blur of a float picture (H, W, C); wrap joins the left and right edge."""
    p = int(r * 3) if wrap else 0; q = np.concatenate([a[:, -p:], a, a[:, :p]], 1) if p else a
    k = np.exp(-np.linspace(-3, 3, int(r * 6) | 1) ** 2 / 2); k /= k.sum(); m = len(k) // 2
    def one(c, ax):
        pad = [(0, 0), (0, 0)]; pad[ax] = (m, m); c = np.pad(c, pad, mode='edge'); n = c.shape[ax] + len(k); n = 2 ** int(np.ceil(np.log2(n))); sh = [1, 1]; sh[ax] = -1
        o = np.fft.irfft(np.fft.rfft(c, n, axis=ax) * np.fft.rfft(k, n).reshape(sh), n, axis=ax); return np.take(o, range(2 * m, o.shape[ax] if False else c.shape[ax]), ax)
    o = np.stack([one(one(q[..., i], 1), 0) for i in range(q.shape[2])], -1); return o[:, p:-p] if p else o
def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def save(a, p): Image.fromarray((np.clip(a, 0, 1) * 255 + np.random.default_rng(1).random(a.shape[:2] + (1,)) * .99).clip(0, 255).astype(np.uint8)).save(p)
def over(b, f): return b * (1 - f[..., 3:]) + f[..., :3] * f[..., 3:]
def lum(c): return c @ np.array((.3, .59, .11), np.float32)
def roll(a, dx, dy):
    """Neighbour picture: x goes round, y stops at the edge."""
    a = np.roll(a, dx, 1) if dx else a
    if dy: a = np.concatenate([np.repeat(a[:1], dy, 0), a[:-dy]], 0) if dy > 0 else np.concatenate([a[-dy:], np.repeat(a[-1:], -dy, 0)], 0)
    return a


# ------------------------------------------------------------------ the brush
def brush(c, a, r, sharp=10.):
    """Paint strokes with clean borders: every pixel takes the colour of the calmest of the eight round dabs that touch it."""
    l = lum(c); q = blur(np.concatenate([c * a[..., None], (l * l * a)[..., None], (l * a)[..., None], a[..., None]], -1), r * .5, True).astype(np.float32); o = 0; t = 0
    for i in range(8):
        b = roll(q, round(r * .95 * np.cos(i * np.pi / 4)), round(r * .95 * np.sin(i * np.pi / 4))); m = np.maximum(b[..., 5], 1e-3); v = np.maximum(b[..., 3] / m - (b[..., 4] / m) ** 2, 0); k = np.exp(-np.minimum(np.sqrt(v) * 10 * sharp, 60)) + 1e-9; k = np.where(b[..., 5] < .4, 1e-12, k)[..., None]; o = o + b[..., :3] / m[..., None] * k; t = t + k
    return o / t
def crisp(c, a, r, amt):
    """Local contrast that knows about the cut-out edge."""
    p = blur(np.concatenate([c * a[..., None], a[..., None]], -1), r, True); m = p[..., :3] / np.maximum(p[..., 3:], 1e-3); d = lum(c - m); return c * (1 + np.clip(d * amt, -.35, .35) / np.maximum(lum(c), .12))[..., None]


# ------------------------------------------------------------------ clouds and smoke: a billowed relief, lit from the sun's place in the picture, painted in a few tones
def relief(im, box, env, size, sun, tones, seed, rough=1.3, steps=6, alpha=1., fade=None, depth=1.0, bite=1.0, flat=0, detail=1.):
    """env lists the round masses (x, y, z, radius) that make up the cloud; billows of the width size (px) swell out of them."""
    H, W = im.shape[:2]; x0, y0, x1, y1 = (int(q) for q in box); x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H); v, u = np.mgrid[y0:y1, x0:x1].astype(np.float32); A, B, C = tex(); q = 25.6 / size; cy = np.float32(box[3]); v = cy + (v - cy) * (flat or 1); Y = lambda y: cy + (y - cy) / (flat or 1)  # flat squashes the heap to a long bank
    z = lambda k: np.float32(seed * 7.7 + k) + 0 * u
    wx = (tri(A, u * q * .8, v * q * .8, z(1)) - .5) * size * .9; wy = (tri(A, u * q * .8, v * q * .8, z(50)) - .5) * size * .9; U, V = u + wx, v + wy; e = np.full(u.shape, -9., np.float32); dome = np.zeros_like(e)
    for x, y, k, r in env:
        g = r + size; s = np.s_[max(int(Y(y - g)) - y0, 0):max(int(Y(y + g)) - y0, 0), max(int(x - g) - x0, 0):max(int(x + g) - x0, 0)]; d = np.hypot(u[s] + wx[s] * .5 - x, v[s] + wy[s] * .5 - y); e[s] = np.maximum(e[s], (r - d) / size); dome[s] = np.maximum(dome[s], k + np.sqrt(np.clip(r * r - d * d, 0, None)))
    f = lambda T, k, o: 1 - (1 - tri(T, U * q * k, V * q * k, z(o))) ** 2; big, mid, fine = f(B, .8, 3), f(B, 1.9, 9), f(C, 2.2, 20); nm = lambda a: (a - a.mean()) / (a.std() + 1e-6); n = np.clip(nm(big) * .60 + nm(mid) * .34 * detail + nm(fine) * .20 * detail, -2, 2)
    E = e + n * .20 * rough; m = blur((E > 0).astype(np.float32)[..., None], .8)[..., 0]; h = (np.sqrt(np.clip(E, 0, .5) * 2) * .5 + n * .22 * rough) * size * depth + blur(dome[..., None], size * .12)[..., 0] * .8
    lx, ly = sun[0] - u, sun[1] - v; l = np.hypot(lx, ly) + 1; lx /= l; ly /= l; li = 0
    for r, k in ((size * .02 + 1, .34), (size * .09, .40), (size * .35, .40)): b = blur(h[..., None], r)[..., 0]; gy, gx = np.gradient(b); n_ = np.sqrt(gx * gx + gy * gy + .55); li = li + k * (-gx * lx - gy * ly + .30) / n_
    sh = 0
    for t in (.10, .22, .45): dx, dy = lx * size * t, ly * size * t; iy = np.clip(np.arange(h.shape[0])[:, None] + dy / (flat or 1), 0, h.shape[0] - 1).astype(int); ix = np.clip(u - x0 + dx, 0, h.shape[1] - 1).astype(int); sh = np.maximum(sh, np.clip((h[iy, ix] - h) / size - t * .35, 0, .3))
    t = np.clip(.30 + li * .62 - sh * 1.3 * bite + n * .05, 0, 1) if fade is None else np.clip(.30 + li * .62 - sh * 1.3 * bite + n * .05 - fade(u, v), 0, 1)
    t = t * (steps - 1); i = np.floor(t); t = (i + ss(.22, .78, t - i)) / (steps - 1); c = brush(grad(t, tones).astype(np.float32), np.ones_like(t), 3); al = (m * (ss(0, 1, (cy - v) / (size * .5) + .9 - 1.8 * tri(A, u * q * 1.1, v * 0 + seed, z(70))) if flat else 1) * (alpha(u, v) if callable(alpha) else alpha))[..., None]; s = np.s_[y0:y1, x0:x1]; im[s] = im[s] * (1 - al) + c * al
def bell(rng, cx, base, width, height, n=9):
    """Heap with several towers over a nearly flat base."""
    S = []
    for i in range(n):
        a = (i + .5) / n * 2 - 1; top = height * (1 - abs(a) ** 1.5) * rng.uniform(.55, 1.05) + height * .12; r0 = height * .24 * (1 - .45 * abs(a)); y = r0 * .7; x = cx + a * width * .5
        while y < max(top - r0 * .8, r0 * .8): r = r0 * rng.uniform(.8, 1.2); S.append((x + rng.normal(0, r * .3), base - y, rng.uniform(-.5, .5) * r, r)); y += r * .9
    return S


# ------------------------------------------------------------------ the two maps
MAPS = {
    # air: colour that distance adds; for every range (amount near, amount far away)
    'DESERT_WAR': dict(sun=(.30, .235), sky=[(0, (.055, .27, .47)), (.20, (.13, .44, .60)), (.38, (.45, .66, .66)), (.50, (.90, .78, .57)), (.60, (.99, .74, .45)), (1, (.95, .66, .40))],
                       air=(.80, .62, .60), amount={0: (.50, .62), 1: (.04, .50), 2: (.02, .20), 3: (0, .10)}),
    'DESTROYED_CITY': dict(sun=(.27, .43), sky=[(0, (.10, .17, .28)), (.20, (.23, .32, .44)), (.34, (.55, .50, .52)), (.46, (.97, .68, .42)), (.58, (.98, .60, .33)), (1, (.72, .45, .34))],
                           air=(.57, .55, .66), amount={0: (.62, .74), 1: (.40, .62), 2: (.12, .36), 3: (.0, .15)}),
}


def sky(raw, name, w=2560, h=1600):
    M = MAPS[name]; rng = np.random.default_rng(7); v, u = np.mgrid[0:h, 0:w].astype(np.float32); u /= w; v /= h; sx, sy = M['sun']; S = (sx * w, sy * h); d = np.hypot((u - sx) * w / h, v - sy); im = grad(v, M['sky']).astype(np.float32); A = tex()[0]
    if name == 'DESERT_WAR':
        im += (np.exp(-d / .13) * .50)[..., None] * np.array((.75, .52, .20))
        im = np.minimum(im, .97); r = (ss(.045, .0435, d) * .35)[..., None]; im = im * (1 - r) + np.array((1., .93, .66)) * r; r = ss(.0300, .0290, d)[..., None]; im = im * (1 - r) + np.array((1., .985, .90)) * r
        T = [(0, (.60, .50, .55)), (.25, (.74, .60, .60)), (.5, (.90, .74, .64)), (.75, (.99, .87, .70)), (1, (1., .97, .87))]
        for k, (cx, b, wd, ht, z, a) in enumerate([(.90, .585, .46, .36, 150, .92), (.50, .585, .36, .22, 110, .88), (.06, .585, .36, .20, 105, .88)]): f = lambda q, y, b=b, ht=ht: ss(b - ht * .62, b, y / h) * .30; relief(im, ((cx - wd) * w, (b - ht * 1.5) * h, (cx + wd) * w, b * h), bell(rng, cx * w, b * h, wd * w, ht * h), z, S, T, k + 1, fade=f, alpha=lambda q, y, b=b, a=a: a * ss(b, b - .07, y / h))
        for k, (cx, b, wd, ht, q, a) in enumerate([(.47, .335, .15, .12, 3.2, .95), (.10, .30, .13, .11, 3.6, .9), (.70, .20, .20, .17, 3.2, .95), (.33, .075, .30, .13, 4.5, .7), (.93, .09, .16, .10, 4, .8), (.03, .13, .14, .10, 4.5, .7)]): relief(im, ((cx - wd) * w, (b - ht * 1.6 / q) * h, (cx + wd) * w, b * h), bell(rng, cx * w, b * h, wd * w * 1.3, ht * h, 12), 62, S, T, k + 9, alpha=a, flat=q)
    else:
        im += (np.exp(-d / .10) * .55)[..., None] * np.array((.55, .42, .18)); r = ss(.0295, .0285, d)[..., None]; im = np.minimum(im, .97); im = im * (1 - r) + np.array((1., .95, .76)) * r
        T2 = [(0, (.45, .36, .42)), (.35, (.66, .46, .43)), (.7, (.93, .63, .43)), (1, (1., .84, .58))]; T = [(0, (.13, .17, .25)), (.25, (.19, .23, .32)), (.5, (.32, .33, .41)), (.72, (.60, .46, .45)), (.88, (.93, .62, .42)), (1, (1., .83, .56))]
        for k, (cx, b, wd, ht) in enumerate([(.47, .485, .20, .13), (.10, .47, .16, .12), (.78, .50, .28, .16), (.33, .385, .10, .07)]): relief(im, ((cx - wd) * w, (b - ht * .5) * h, (cx + wd) * w, b * h), bell(rng, cx * w, b * h, wd * w * 1.3, ht * h, 12), 62, S, T2, k + 31, alpha=.85, flat=3.6)
        # storm clouds in three rows: lit tops, flat dark bellies, and a gap left open round the sun
        T = [(0, (.15, .185, .275)), (.25, (.23, .265, .37)), (.5, (.40, .39, .47)), (.75, (.70, .58, .57)), (1, (.98, .82, .67))]; up = (.20 * w, -.35 * h)
        for k, (cx, b, wd, ht, z, a) in enumerate([(.62, .385, .22, .11, 74, .92), (.02, .36, .20, .12, 74, .92), (.95, .40, .22, .14, 80, .95), (.41, .285, .20, .13, 90, .96), (.80, .27, .28, .17, 100, .97), (.13, .235, .26, .16, 100, .97), (.56, .15, .32, .15, 110, .98), (.98, .13, .26, .15, 110, .98), (.24, .09, .34, .15, 110, .98)]): f = lambda q, y, b=b, ht=ht: ss(b - ht * .55, b - ht * .05, y / h) * .42; relief(im, ((cx - wd) * w, (b - ht * 1.5) * h, (cx + wd) * w, b * h), bell(rng, cx * w, b * h, wd * w * 1.5, ht * h * 1.45, 11), z * 1.2, up, T, k + 4, fade=f, alpha=a, flat=1.5)
        F = [(0, (.09, .09, .12)), (.25, (.145, .14, .175)), (.5, (.225, .195, .215)), (.75, (.32, .25, .245)), (1, (.52, .355, .285))]
        for k, (x, y, q) in enumerate([(.60, .60, 1.), (.90, .61, .8), (.075, .60, .62)]):  # smoke columns behind the skyline, bent by one wind
            env = []
            for i in range(30): t = i / 30; r = h * q * (.012 + .066 * t ** .85); env += [(x * w + h * q * .34 * t ** 1.6 + rng.normal(0, r * .4), y * h - h * q * .60 * t, rng.normal(0, r * .4), r * rng.uniform(.75, 1.1)) for _ in range(2)]
            relief(im, ((x - .08) * w, (y - .62 * q) * h, (x + .36 * q) * w, y * h), env, 62 * q, S, F, 50 + k, rough=.8, detail=.8, bite=.7, alpha=lambda a, b, y=y, q=q: .96 * ss(y - .62 * q, y - .40 * q, b / h))
    p = f'{raw}/{name}-0'
    if os.path.exists(p + '.png'):
        r = finish(raw, name, 0); y = int(h * .665) - r.shape[0]; full = np.zeros((h, w, 4), np.float32); full[y:y + r.shape[0], :min(w, r.shape[1])] = r[:, :w]; full[y + r.shape[0]:] = np.append(r[-1, :, :3].mean(0), 1); im = over(im, full)
    save(im, f'{raw}/sky-{name}.png')


def grade(c, name):
    """More colour and bite than AgX gives; shade leans cool, light leans warm."""
    l = lum(c)[..., None]; D = name == 'DESERT_WAR'; c = l + (c - l) * (1.30 if D else 1.25); c = np.clip(c, 0, 1); s = c * c * (3 - 2 * c); c = c + (s - c) * (.55 if D else .35); t = ss(.10, .62, l)
    if not D: f = (np.clip((c[..., 0] - c[..., 2] - .22) * 5, 0, 1) * ss(.55, .8, c[..., 0]))[..., None]; c = c * (1 - f) + np.stack([np.clip(l[..., 0] * 1.9, 0, 1), l[..., 0] ** 1.5 * 1.15, l[..., 0] ** 3 * .6], -1) * f  # flames stay orange
    return np.clip(c * (np.array((.80, .84, 1.16) if D else (.84, .95, 1.22)) * (1 - t) + np.array((1.07, 1.0, .90) if D else (1.12, 1.02, .88)) * t) + np.array((.035, .012, .05) if D else (.02, .03, .065)) * (1 - t), 0, 1)


def finish(raw, name, layer):
    """The painter's finish: grade, brush strokes with clean borders, lit and shaded edges taken from the form, a contour in the object's own colour, distance as colour only."""
    p = f'{raw}/{name}-{layer}'; im = load(p + '.png'); a = im[..., 3]; g = np.load(p + '.npy').astype(np.float32); c = grade(im[..., :3], name).astype(np.float32); D = name == 'DESERT_WAR'; M = MAPS[name]; hard = a > .5
    nx, nz, dp = g[..., 0] * 2 - 1, g[..., 1] * 2 - 1, np.where(hard, g[..., 2], 1.6)
    soft = lambda q, k: blur(q.astype(np.float32)[..., None], k, True)[..., 0]; cur = 0; c0 = im[..., :3]
    for q, k in ((2, .7), (6, .8)): cur = cur + ((roll(nx, -q, 0) - roll(nx, q, 0)) - (roll(nz, 0, -q) - roll(nz, 0, q))) * k
    r, k = (4, .9) if layer in (3, 'fore') and not D else (2, .5); c = c * (1 - k) + brush(c, a, r) * k  # broad strokes on the heaps of rubble nearest to the viewer
    if D:  # the ripples of open sand are quietened, its crests and shadows stay
        sand = ss(.57, .49, (c0[..., 0] - c0[..., 2]) / np.maximum(c0[..., 0], .05)) * ss(.16, .07, soft(np.abs(cur) * hard, 7)); sand = (soft(sand * hard, 3) * .85)[..., None]; c = c * (1 - sand) + brush(brush(c, a, 9, 6), a, 5) * sand
    near = np.maximum.reduce([dp, *[roll(dp, x, y) for x, y in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))]]); wide = np.maximum.reduce([near, *[roll(near, x, y) for x, y in ((3, 0), (-3, 0), (0, 3), (0, -3), (6, 0), (-6, 0), (0, 6), (0, -6))]])
    cut = np.clip(soft(ss(.05, .20, near - dp) * hard, .8) * 1.3, 0, 1); low = np.where(hard, dp, 9); low = np.minimum.reduce([low, *[roll(low, x, y) for x, y in ((3, 0), (-3, 0), (0, 3), (0, -3), (7, 0), (-7, 0), (0, 7), (0, -7), (5, 5), (-5, 5), (5, -5), (-5, -5))]]); cur = np.where((wide - dp < .03) & (dp - low < .03) & hard, cur, 0); cur = soft(cur, .8)
    # a lit and a shaded side: the facing, smoothed to broad planes, decides
    m = np.maximum(soft(a, 5), .02); li = (soft((nx * -.80 + nz * .30 + np.sqrt(np.clip(1 - nx * nx - nz * nz, 0, 1)) * .30) * a, 5) / m); t = ss(.02, .42, li)[..., None]
    if D: k = (soft(ss(.60, .52, (c0[..., 0] - c0[..., 2]) / np.maximum(c0[..., 0], .05)) * ss(.5, .75, nz), 1.5))[..., None]; t = t * (1 - k) + .9 * k  # not on the sand round a stone
    if layer != 0 and np.ptp(nx) > .1: c = c * ((np.array((.72, .70, .84)) if D else np.array((.80, .84, .96))) * (1 - t) + np.array((1.07, 1.04, .98)) * t)
    lit = ss(.18, .55, lum(c)); c = c * (1 - np.clip(-cur * .22, 0, .34))[..., None]; c = c + (np.array((1., .88, .66) if D else (1., .86, .66)) - c) * (np.clip(cur * .20, 0, .38) * lit * t[..., 0])[..., None]
    c = crisp(c, a, 18, .35); c = crisp(c, a, 1.2, .55); c = c * (1 - cut * (.34 if layer != 0 else .2))[..., None]
    lo, far = M['amount'].get(layer, (0, 0)); f = (lo + (far - lo) * np.clip(g[..., 2], 0, 1))[..., None]; c = c * (1 - f) + np.array(M['air']) * f
    if D and layer == 1:  # the long shadow of the arch runs over the right edge: let it die out on the left one
        q = c[445:470, -4:].mean((0, 1)) / c[445:470, :12].mean((0, 1)); y, x = np.mgrid[:c.shape[0], :260].astype(np.float32); top = 438 + 40 * (x / 190) ** .8 + 2.5 * np.sin(x / 13) * np.minimum(x / 40, 1); k = (ss(-1.2, 1.2, y - top) * ss(1.2, -1.2, y - 476 - x * .02) * (x < 235))[..., None]; c[:, :260] = c[:, :260] * (1 - k + k * q)
    if layer == 'fore': c = c * np.array((.40, .36, .40) if D else (.34, .37, .42))
    return np.concatenate([np.clip(c, 0, 1), np.clip((a - .5) * 1.35 + .5, 0, 1)[..., None]], -1)


def look(raw, name, out=None, w=1179, h=2134, ground=.58, off=0., x=None):
    """The upright phone at its real pixels: the same placing as Backdrop.update; a dark band stands in for the terrain."""
    s = Image.open(f'{raw}/sky-{name}.png').convert('RGB'); k = h / s.height * 1.06; s = s.resize((round(s.width * k), round(s.height * k)), Image.BICUBIC); u = int(MAPS[name]['sun'][0] * s.width - w * .44 + off * w); im = s.crop((u, int(h * .03), u + w, int(h * .03) + h)).convert('RGBA')
    for i, (base, hgt) in enumerate(RANGES):
        p = f'{raw}/land-{name}-{i + 1}.png'
        if not os.path.exists(p): continue
        a = Image.open(p); H = round(h * hgt); W = round(a.width * H / a.height); a = a.resize((W, H), Image.BICUBIC); y = round(h * base + h * .06) - H; x0 = round(w / 2 - W / 2 + (.25 + off) * w * (1 + i)) % W - W
        for q in range(x0, w, W): lay = Image.new('RGBA', (w, h)); lay.paste(a, (q, y)); im.alpha_composite(lay)
    if ground: im.paste((74, 48, 30) if name == 'DESERT_WAR' else (48, 46, 48), (0, int(h * ground), w, h))
    im.convert('RGB').save(out or f'{raw}/look-{name}.png')


def small(raw, name, w=800, h=450):
    """Picture for the map list: the layers as in a battle on a wide screen."""
    s = Image.open(f'{raw}/sky-{name}.png').convert('RGB'); k = w / s.width; im = s.resize((w, round(s.height * k)), Image.LANCZOS); t = (im.height - h) // 2; im = im.crop((0, t, w, t + h)).convert('RGBA')
    for i, (base, hgt) in enumerate(RANGES): a = Image.open(f'{raw}/land-{name}-{i + 1}.png'); H = round(h * hgt * 1.06); W = round(a.width * H / a.height); a = a.resize((W, H), Image.LANCZOS); lay = Image.new('RGBA', (w, h)); x0 = -int(.12 * W) if W >= w * 1.12 else 0; [lay.paste(a, (q, round(h * (base + .07)) - H)) for q in range(x0, w, W)]; im.alpha_composite(lay)
    return im.convert('RGB').filter(ImageFilter.UnsharpMask(.6, 30, 0))


if __name__ == '__main__':
    cmd, raw = sys.argv[1:3]
    if cmd == 'sky': sky(raw, sys.argv[3])
    elif cmd == 'finish':
        for l in sys.argv[4].split(','): l = l if l == 'fore' else int(l); save(finish(raw, sys.argv[3], l), f'{raw}/' + (f'fore-{sys.argv[3]}' if l == 'fore' else f'land-{sys.argv[3]}-{l}') + '.png')
    elif cmd == 'look': look(raw, sys.argv[3])
    elif cmd == 'pack':
        for name in MAPS:
            t = 0
            for n, q in [(f'sky-{name}', 88), *[(f'land-{name}-{i}', 88) for i in (1, 2, 3)], (f'fore-{name}', 88), (f'map-{name}', 88)]:
                p = f'{raw}/{n}.png'
                if n[0] == 'm': im = small(raw, name)
                elif os.path.exists(p): im = Image.open(p); im = im.convert('RGB') if n[0] == 's' else im
                else: continue
                if n == 'land-DESTROYED_CITY-3': im = im.resize((2432, 665), Image.LANCZOS)  # nearly all of it lies behind the ground
                o = f'{sys.argv[3]}/{n}.webp'; im.save(o, quality=q, method=6, alpha_quality=90); t += os.path.getsize(o); print(n, im.size, os.path.getsize(o) // 1024, 'KB', flush=True)
            print(name, t // 1024, 'KB')
