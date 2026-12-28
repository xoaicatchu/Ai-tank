"""Soil and rock with real relief: a seamless height field that is lit, instead of flat painted planes.
Usage: python relief.py OUT [NAME,...]   Needs only numpy and Pillow; then pack_07.py. A tile is 512 game px wide, worked at 4 px per game px and reduced to 2.
Light from the upper left like the tanks: warm key, cool sky in the shade, dark hollows, a dull shine on edges."""
import sys, os, math
import numpy as np
from PIL import Image
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); M = 2048
Y, X = np.mgrid[0:M, 0:M].astype('f4') / M
A = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], 'f4') ** 2.2
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def value(r, u, v, nx, ny):
    g = r.random((ny, nx)).astype('f4'); i = np.floor(u).astype(int); j = np.floor(v).astype(int); f = u - i; h = v - j; f = f * f * f * (f * (f * 6 - 15) + 10); h = h * h * h * (h * (h * 6 - 15) + 10)
    return (g[j % ny, i % nx] * (1 - f) + g[j % ny, (i + 1) % nx] * f) * (1 - h) + (g[(j + 1) % ny, i % nx] * (1 - f) + g[(j + 1) % ny, (i + 1) % nx] * f) * h
def fbm(r, fx, fy=None, o=6, gain=.5, x=X, y=Y, ridge=False):
    fy = fy or fx; s = 0; a = 1; t = 0
    for k in range(o):
        n = value(r, x * fx * 2 ** k, y * fy * 2 ** k, fx * 2 ** k, fy * 2 ** k); n = 1 - abs(n * 2 - 1) if ridge else n; s = s + a * n; t += a; a *= gain
    return s / t
def cells(r, nx, ny, x, y):
    """Distance to the nearest point, to the border with the next cell, and a tilted plane and a number of the cell."""
    u, v = x * nx, y * ny; i0, j0 = np.floor(u).astype(int), np.floor(v).astype(int); px, py, val, tx, ty = (r.random((ny, nx)).astype('f4') for _ in range(5)); d1 = np.full(X.shape, 9., 'f4'); d2 = d1.copy(); pl = d1 * 0; num = pl.copy()
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            a, b = (i0 + di) % nx, (j0 + dj) % ny; dx = u - i0 - di - .15 - .7 * px[b, a]; dy = v - j0 - dj - .15 - .7 * py[b, a]; d = np.hypot(dx, dy); q = d < d1; d2 = np.where(q, d1, np.minimum(d2, d)); d1 = np.where(q, d, d1); pl = np.where(q, dx * (tx[b, a] - .5) + dy * (ty[b, a] - .5) + val[b, a] * .55, pl); num = np.where(q, val[b, a], num)
    return d1, d2 - d1, pl, num
def blur(a, s):
    f = np.fft.rfft2(a); fy = np.fft.fftfreq(M)[:, None]; fx = np.fft.rfftfreq(M)[None]; return np.fft.irfft2(f * np.exp(-2 * (math.pi * s) ** 2 * (fx * fx + fy * fy)), a.shape).astype('f4')
def light(h, col, depth, key=(1.0, .92, .80), sky=(.62, .74, 1.0), gloss=.10, amb=.42):
    """h in units of the tile, depth scales the relief."""
    k = depth * M; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k / 2; n = 1 / np.sqrt(gx * gx + gy * gy + 1); L = np.array((-.52, -.62, .59)); d = np.clip((-gx * L[0] - gy * L[1] + L[2]) * n, 0, 1.2)
    # hollows are dark, ridges catch light: the height against its own surroundings at three sizes
    occ = 1; 
    for s, w in ((5, .9), (18, 1.0), (60, .8)): c = (h - blur(h, s)) * depth * M / s; occ = occ * np.clip(1 + w * np.where(c < 0, c * .55, c * .16), .22, 1.35)
    spec = np.clip((-gx * -.32 - gy * -.38 + .87) * n, 0, 1) ** 24 * gloss
    return col * ((d * 1.25)[..., None] * np.array(key, 'f4') * (.35 + .65 * np.clip(occ, 0, 1))[..., None] + amb * (.5 + .5 * n)[..., None] * np.array(sky, 'f4') * occ[..., None]) + (spec * occ)[..., None]
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def stones(r, h, col, n, r0, r1, tones, craters=0):
    """Stones half buried in the ground: lumpy domes with broken faces that join the height field."""
    for i in range(n):
        R = r0 + (r1 - r0) * r.random() ** 3.5; cx, cy = r.random(2); a = r.random() * 6.28; sq = r.uniform(.62, .95); w = int(R * M * 1.7) + 4; ix = (np.arange(int(cx * M) - w, int(cx * M) + w)) % M; iy = (np.arange(int(cy * M) - w, int(cy * M) + w)) % M; I = np.ix_(iy, ix)
        yy, xx = np.mgrid[-w:w, -w:w].astype('f4') / (R * M); u = xx * math.cos(a) + yy * math.sin(a); v = (yy * math.cos(a) - xx * math.sin(a)) / sq; dome = 1 - (u * u + v * v)
        m = r.integers(6, 9); f = np.full(xx.shape, 9., 'f4')
        for t in np.linspace(0, 6.28, m, False) + r.uniform(-.25, .25, m): f = np.minimum(f, r.uniform(.72, .95) - (u * math.cos(t) + v * math.sin(t)) * r.uniform(.75, 1.05))
        top = r.uniform(.42, .62); body = np.minimum(np.minimum(f, top + .12 * (u * r.uniform(-1, 1) + v * r.uniform(-1, 1))), np.sqrt(np.clip(dome + .45, 0, 2))) + (fine[I] - .5) * .16; e = ss(-.02, .06, body); z = body * R * .55; base = h[I].min() * .3 + h[I].mean() * .7
        ring = np.clip(1.25 - np.hypot(u, v), 0, 1); col[I] = col[I] * (1 - .45 * ss(0, .3, ring) * (1 - e))[..., None]; h[I] = h[I] * (1 - e) + (base + z) * e; t = tones[r.integers(len(tones))] * r.uniform(.8, 1.15) * (.82 + .36 * fine[I])[..., None]; col[I] = col[I] * (1 - e)[..., None] + t * e[..., None]
def pits(r, h, col, n, r0, r1):
    for i in range(n):
        R = r0 + (r1 - r0) * r.random() ** 2.5; cx, cy = r.random(2); w = int(R * M * 2.2); ix = np.arange(int(cx * M) - w, int(cx * M) + w) % M; iy = np.arange(int(cy * M) - w, int(cy * M) + w) % M; I = np.ix_(iy, ix); yy, xx = np.mgrid[-w:w, -w:w].astype('f4') / (R * M); d = np.hypot(xx, yy / .82) * (1 + (fine[I] - .5) * .3); h[I] += R * .42 * np.where(d < 1, d ** 3 * 1.25 - 1, .25 * np.exp(-(d - 1) * 4)); col[I] = col[I] * (1 + .28 * np.exp(-((d - 1.05) / .16) ** 2) - .16 * (d < .9))[..., None]
fine = None
def setup(seed):
    global fine; r = np.random.default_rng(seed); fine = fbm(r, 48, o=5, gain=.62); return r

def soil(seed, dark, base, lite, tones, n=150, big=.030, strata=.5, clod=1.0, craters=0, ice=0):
    r = setup(seed); wx, wy = X + (fbm(r, 5, o=4) - .5) * .10, Y + (fbm(r, 5, o=4) - .5) * .10; w2x, w2y = X + (fbm(r, 24, o=3) - .5) * .03, Y + (fbm(r, 24, o=3) - .5) * .03
    band = fbm(r, 2, 9, 5, .5, wx, wy); lump = fbm(r, 7, 10, 7, .56, wx, wy); d1, e, pl, num = cells(r, 46, 60, w2x, w2y); d1b, eb, plb, numb = cells(r, 120, 140, w2x, w2y)
    h = lump * .055 + band * .02 * strata + clod * (np.clip(1 - d1 * 1.25, 0, 1) ** .7 * .0050 * ss(.35, .65, num) + np.clip(1 - d1b * 1.2, 0, 1) * .0020 * ss(.3, .7, numb)) + fine * .0045
    col = mix(mix(dark, base, ss(.30, .52, band)), lite, ss(.50, .74, band) * .8); col = col * (.72 + .56 * fbm(r, 9, o=6, gain=.6))[..., None] * (.86 + .28 * num * ss(.35, .65, num) + .10 * fine)[..., None]
    if craters: pits(r, h, col, craters, .010, .060)
    stones(r, h, col, n, .0035, big, tones); return h, col, .95
def rock(seed, dark, base, lite, nx=5, ny=7, stretch=1.0, warp=.10, strata=0, moss=None, veins=False, crack=1.0):
    r = setup(seed); wx, wy = X + (fbm(r, 4, o=5) - .5) * warp, Y + (fbm(r, 4, o=5) - .5) * warp; sx, sy = X + (fbm(r, 12, o=5, gain=.55) - .5) * .045, Y + (fbm(r, 12, o=5, gain=.55) - .5) * .045
    d, e, p, n = cells(r, nx, ny, wx, wy); d2, e2, p2, n2 = cells(r, nx * 3, ny * 3, sx * .5 + wx * .5, sy * .5 + wy * .5); d3, e3, p3, n3 = cells(r, nx * 9, ny * 9, sx, sy); big = fbm(r, 3, o=6, gain=.52); rough = fbm(r, 16, o=6, gain=.6, ridge=True)
    c0, s0 = X * 2 + Y, Y * 2 - X  # both repeat across the tile, so the grain can run on a slant
    face = fbm(r, 2, 5, 7, .52, c0 + (fbm(r, 5, o=4) - .5) * .30, s0 + (fbm(r, 5, o=4) - .5) * .22, ridge=True); chip = fbm(r, 5, 13, 5, .58, c0 + big * .3, s0 + big * .2, ridge=True)
    h = p * .075 + p2 * .030 + p3 * .004 + big * .05 + face * .085 + chip * .022 + rough * .006 + fine * .004
    if strata: q = Y * strata + (fbm(r, 3, 2, 5) - .5) * 1.6; q = q - np.floor(q); h = h * .55 + (ss(.0, .16, q) * (1 - ss(.72, 1., q))) * .020 + fbm(r, 3, 60, 4, .6, wx, wy) * .012
    open_ = fbm(r, 4, o=4); gap = (1 - ss(.0, .045, e)) * crack * ss(.44, .60, open_); g2 = (1 - ss(0, .06, e2)) * .5 * crack * ss(.50, .66, fbm(r, 6, o=4)); h = h - gap * .022 - g2 * .008
    t = .28 * n + .16 * n2 + .36 * np.clip(face * 1.5 - .45, 0, 1) + .20 * big; col = mix(mix(dark, base, ss(.15, .5, t)), lite, ss(.5, .85, t)); col = col * (.70 + .60 * fbm(r, 7, o=7, gain=.6))[..., None] * (1 - .55 * gap - .25 * g2)[..., None]
    if strata: col = col * (.80 + .40 * fbm(r, 2, 34, 4, .55, wx, wy))[..., None]
    if moss is not None: k = ss(.60, .72, fbm(r, 5, 4, 6, .55)) * ss(.42, .56, fine + big * .2); col = mix(col, moss * (.5 + .7 * fine)[..., None], k * .75); h = h + k * fine * .006
    glow = None
    if veins: dv, ev, *_ = cells(r, 4, 3, wx, wy); a = ss(.42, .60, fbm(r, 3, o=3)); w = .018 + .03 * fbm(r, 8, o=3); v = np.clip(1 - ev / w, 0, 1) * a; h = h - ss(0, .4, np.clip(1 - ev / (w * 2.6), 0, 1) * a) * .016; glow = v
    return h, col, 1.0, glow

def brick(seed):
    r = setup(seed); rows = 20; wx, wy = X + (fbm(r, 20, o=4) - .5) * .008, Y + (fbm(r, 20, o=4) - .5) * .008; v = wy * rows; j = np.floor(v).astype(int) % rows; f = v - np.floor(v); cuts = []
    for q in range(rows): w = r.uniform(.7, 1.4, 11); c = np.cumsum(w) / w.sum(); cuts.append((c + r.random()) % 1)
    cuts = np.sort(np.array(cuts, 'f4'), 1); edge = np.full(X.shape, 9., 'f4'); num = np.zeros(X.shape, 'f4'); tilt = num.copy(); val = r.random((rows, 11)).astype('f4'); tx = r.uniform(-1, 1, (rows, 11)).astype('f4')
    for q in range(rows):
        m = j == q; x = wx[m] % 1; i = np.searchsorted(cuts[q], x) % 11; hi = (cuts[q][i] - x) % 1; lo = (x - cuts[q][i - 1]) % 1; edge[m] = np.minimum(hi, lo) * M; num[m] = val[q, i]; tilt[m] = (lo - hi) * tx[q, i]
    edge = np.minimum(edge, np.minimum(f, 1 - f) * M / rows) - 1 - 5 * fbm(r, 30, o=4); up = ss(0, 16, edge); lump = fbm(r, 26, o=6, gain=.6)
    h = up * (.0085 + .004 * num) + up * tilt * .05 + lump * .012 * (.4 + .6 * up) + fine * .0035; stone = mix(mix(A('6f6a62'), A('a09784'), num), A('bfb49a'), ss(.75, 1, num)) * (.62 + .76 * lump)[..., None]; k = ss(.62, .74, fbm(r, 5, o=6)) * .35
    return h, mix(mix(A('3c352c') * (.6 + .8 * fine)[..., None], stone, ss(0, 5, edge)), A('4d5a30') * (.5 + fine)[..., None], k), 1.0
def ice(seed):
    h, col, dep, _ = rock(seed, A('2f7fb8'), A('63b4dd'), A('b4e4f4'), 4, 5, crack=.55); r = np.random.default_rng(seed + 9); d, e, *_ = cells(r, 5, 4, X + (fbm(r, 5, o=5) - .5) * .12, Y + (fbm(r, 5, o=5) - .5) * .12)
    vein = (1 - ss(0, .035, e)) * ss(.4, .6, fbm(r, 4, o=4)); deep = ss(.35, .7, fbm(r, 3, o=5)); col = mix(mix(col, A('1c62a4'), deep * .55), A('eafaff'), vein * .75 + ss(.66, .8, fbm(r, 9, o=6)) * .3); return h * .55, col, 1.0

T = [A('a49a8b'), A('8b8378'), A('b9a88c'), A('77746f')]
MAKE = {
    'brick': lambda: brick(71), 'ice': lambda: ice(72),
    'GREEN_soil': lambda: soil(11, A('4a2c18'), A('7a4b28'), A('9a6638'), T), 'GREEN_rock': lambda: rock(12, A('45454c'), A('6d6a68'), A('918a7e'), moss=A('4f5a34')),
    'DESERT_soil': lambda: soil(21, A('a8693a'), A('cf9556'), A('e6b878'), [A('b98458'), A('d8ac78'), A('9c6844')], n=90, clod=.55, strata=1.6), 'DESERT_rock': lambda: rock(22, A('7c3a20'), A('b05c33'), A('d18a54'), 4, 7, strata=9),
    'FROZEN_soil': lambda: soil(31, A('52749c'), A('7fa4c8'), A('aecbe2'), [A('8fa3b8'), A('c8e2f0'), A('6d7f95')], n=110, clod=.6), 'FROZEN_rock': lambda: rock(32, A('3c5270'), A('5f7d9f'), A('8fb0cc')),
    'VOLCANO_soil': lambda: soil(41, A('2c2224'), A('493a39'), A('6b5450'), [A('5d5050'), A('3c3436'), A('7b6660')], n=170, clod=1.1), 'VOLCANO_rock': lambda: rock(42, A('2b252c'), A('4a4048'), A('6b5d62'), 6, 5, veins=True),
    'CITY_soil': lambda: soil(51, A('3f3730'), A('62564a'), A('82725f'), [A('8d8a84'), A('a8a298'), A('9a5a40'), A('6b6a69')], n=230), 'CITY_rock': lambda: rock(52, A('3a3a40'), A('5b5a5c'), A('7d7872')),
    'MOON_soil': lambda: soil(61, A('75777f'), A('9fa1a8'), A('c6c7ca'), [A('b0b1b6'), A('8c8e96'), A('d0d0d2')], n=130, clod=.5, craters=34), 'MOON_rock': lambda: rock(62, A('4b4d58'), A('74767f'), A('a0a2a8')),
}
for name in (sys.argv[2].split(',') if len(sys.argv) > 2 else MAKE):
    h, col, dep, *g = MAKE[name](); c = light(h, col, dep); lum = blur(c.mean(-1), 260); c = c * (c.mean() / lum)[..., None] ** .8  # no bright and dark patches that show the repeat
    c = c * (float(col.mean()) * 1.02 / c.mean()); c = c / (1 + np.maximum(c - .75, 0)); c = np.clip(c, 0, 1) ** (1 / 2.2)
    if g and g[0] is not None: v = g[0]; halo = np.clip(blur(v, 9) * 1.6, 0, 1); c = 1 - (1 - c) * (1 - halo[..., None] * np.array((.55, .13, .02))); hot = np.array((1., .34, .05), 'f4') * (1 - ss(.35, .9, v)[..., None]) + np.array((1., .84, .38), 'f4') * ss(.35, .9, v)[..., None]; k = ss(.02, .22, v)[..., None]; c = c * (1 - k) + hot * k
    c = np.clip(c, 0, 1).reshape(M // 2, 2, M // 2, 2, 3).mean((1, 3)); s = c + (c - np.stack([np.asarray(Image.fromarray(c[..., i]).resize((M // 4, M // 4), Image.BOX).resize((M // 2, M // 2), Image.BICUBIC)) for i in range(3)], -1)) * .35
    Image.fromarray((np.clip(s, 0, 1) * 255).round().astype('u1')).save(f'{OUT}/tile-{name}.png'); print(name, flush=True)
