"""Skies, haze, smoke and packing for DESERT_WAR and DESTROYED_CITY (no Blender needed here).

python pack_05.py sky  RAW MAP          clouds, sun, far range -> RAW/sky-MAP.png
python pack_05.py look RAW MAP [out]    the five planes put together like backdrop.ts, 1366x768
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
def resize(a, w, h): return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32)).resize((w, h), Image.BICUBIC)) for i in range(a.shape[2])], -1)


# ------------------------------------------------------------------ ray marched clouds and smoke
def clouds(w, h, horizon, sun, cover, warm, cool, base=1.0, top=2.1, scale=9., steps=44, seed=0., thick=2.6, fov=1.7, wisp=.24):
    """Cloud deck seen from the ground, lit by the low sun at picture point sun. cover(u, v) says how much cloud to allow."""
    A, B, C = tex(); v, u = np.mgrid[0:h, 0:w].astype(np.float32); u = (u + .5) / w; v = (v + .5) / h
    dx = (u - .5) * fov; dy = np.maximum((horizon - v) * fov * h / w, .012) + .02; n = np.sqrt(dx * dx + dy * dy + 1); dx, dy, dz = dx / n, dy / n, 1 / n
    S = np.array([(sun[0] - .5) * fov, max((horizon - sun[1]) * fov * h / w, .06), 1.]); S /= np.linalg.norm(S); cv = cover(u, v).astype(np.float32)
    def dens(x, y, z, c, fine=True):
        hh = np.clip((y - base) / (top - base), 0, 1); prof = ss(0, .12, hh) * (1 - hh) ** .55
        q = tri(A, x * scale * .55 + seed, y * scale * .8, z * scale * .55) * .45 + tri(B, x * scale + seed, y * scale * 1.3, z * scale) * .55
        d = q * prof - (1 - c); 
        if fine: d = d - (1 - tri(C, x * scale * 4.3, y * scale * 4.6 + seed, z * scale * 4.3)) * wisp * (1 - .7 * np.clip(d * 2.2, 0, 1))
        return np.clip(d, 0, 1) * 5
    T = np.ones((h, w), np.float32); L = np.zeros((h, w), np.float32); Am = np.zeros((h, w), np.float32); t0, t1 = base / dy, np.minimum(top / dy, 60); t0 = np.minimum(t0, 55); dt = (t1 - t0) / steps; mu = dx * S[0] + dy * S[1] + dz * S[2]
    hg = lambda g: (1 - g * g) / (1 + g * g - 2 * g * mu) ** 1.5; ph = .30 * hg(.78) + .55 * hg(.2) + .35; ph = 2.6 * np.tanh(ph / 2.6)
    jit = np.random.default_rng(2).random((h, w)).astype(np.float32)
    for i in range(steps):
        t = t0 + (i + jit) * dt; m = (T > .02) & (cv > .02)
        if not m.any(): break
        x, y, z, c = dx[m] * t[m], dy[m] * t[m], dz[m] * t[m], cv[m]; d = dens(x, y, z, c); k = d > .001; a = np.zeros_like(d)
        if k.any():
            xx, yy, zz, cc = x[k], y[k], z[k], c[k]; od = 0
            for j in range(5): s = .05 * 1.9 ** j; od = od + dens(xx + S[0] * s, yy + S[1] * s + s * .22, zz + S[2] * s * .5, cc, j < 2) * s * 1.6
            a[k] = np.exp(-od * thick) * .75 + np.exp(-od * thick * .22) * .25
        # far clouds are crossed in long steps, so the optical depth per step has a ceiling
        q = 1 - np.exp(-d * np.minimum(dt[m], .16) * 6 * thick); hh = np.clip((y - base) / (top - base), 0, 1)
        L[m] += T[m] * q * a * ph[m]; Am[m] += T[m] * q * (.35 + .65 * hh); T[m] *= 1 - q
    tx = t0 * scale * .16; Am *= .62 + .85 * ss(.30, .75, tri(B, dx * tx * 2.2 + 3, dy * 0 + .3, dz * tx * 2.2) * .6 + tri(C, dx * tx * 3.1, dy * 0 + .7, dz * tx * 3.1) * .4)  # lighter bellies between the dark ones
    al = 1 - T; far = np.exp(-np.clip(t0 - 4, 0, None) * .055)[..., None]; col = (L[..., None] * np.array(warm) + Am[..., None] * np.array(cool)) / np.maximum(al, 1e-3)[..., None]
    return np.clip(col, 0, 1.6), al * (.25 + .75 * far[..., 0])


def plume(w, h, path, rad, seed=0., light=(-.75, -.5, -.35), warm=(1., .72, .45), cool=(.20, .20, .23), fire=(1., .36, .08), glow=.0, steps=26, dense=3.2, scale=.42, rough=1.0):
    """A smoke column. path(t) -> x in px, rad(t) -> radius in px, t = 0 at the bottom of the picture and 1 at its top."""
    A, B, C = tex(); v, u = np.mgrid[0:h, 0:w].astype(np.float32); t = 1 - v / h; cx, r = path(t), rad(t); R = float(np.max(r)); q = scale
    def dens(x, y, z, cx, r, t):
        e = 1 - np.sqrt((x - cx) ** 2 + z * z) / r; k = .55 + .45 * np.clip(r / R, 0, 1); n = tri(B, x * q / k + seed, y * q / k + seed * 3, z * q / k + 40) * .62 + tri(C, x * q * 1.7 / k + seed, y * q * 1.7 / k, z * q * 1.7 / k) * .38
        return np.clip(e * 1.25 + (n - .62) * 1.75 * rough, 0, 1)
    T = np.ones((h, w), np.float32); L = np.zeros_like(T); Am = np.zeros_like(T); near = np.abs(u - cx) < r * 1.7; ld = np.array(light); ld = ld / np.linalg.norm(ld)
    for i in range(steps):
        z = (i + .5) / steps * 2.4 - 1.2; m = near & (T > .02)
        x, y, c, rr, tt = u[m], v[m], cx[m], r[m], t[m]; zz = z * rr; d = dens(x, y, zz, c, rr, tt); a = np.zeros_like(d); k = d > .004
        if k.any():
            od = 0
            for j in range(4): s = rr[k] * .13 * 1.8 ** j; od = od + dens(x[k] + ld[0] * s, y[k] + ld[1] * s, zz[k] + ld[2] * s, c[k], rr[k], tt[k]) * .13 * 1.8 ** j
            a[k] = np.exp(-od * 4.2)
        b = 1 - np.exp(-d * dense * 2.4 / steps * 4); L[m] += T[m] * b * a; Am[m] += T[m] * b * (.55 + .45 * np.exp(-1.2 * d)); T[m] *= 1 - b
    al = 1 - T; ia = 1 / np.maximum(al, 1e-3)[..., None]; g = (glow * np.exp(-t * 9))[..., None] * (al[..., None] * .4 + L[..., None] * .6) * np.array(fire)
    return np.concatenate([np.clip((L[..., None] * np.array(warm) + Am[..., None] * np.array(cool) + g) * ia, 0, 1), al[..., None]], -1)


def bank(w, h, top, seed=0., light=(-.80, -.52, -.30), warm=(.92, .66, .42), cool=(.44, .47, .50), steps=30, q=.16):
    """Heaped clouds seen from the side. top(x) is their height in px above the lower edge."""
    A, B, C = tex(); v, u = np.mgrid[0:h, 0:w].astype(np.float32); y0 = h - v; D = h * .5; ld = np.array(light) / np.linalg.norm(light)
    def dens(x, y, z):
        e = 1 - (y / np.maximum(top(x), 1)) - (z / D) ** 2 * .55; n = tri(B, x * q + seed, y * q * 1.15, z * q + 9) * .6 + tri(C, x * q * 1.5, y * q * 1.6 + seed, z * q * 1.5) * .28 + tri(A, x * q * .3, y * q * .3, z * q * .3 + seed) * .35; return np.clip(e * 1.15 + (n - .72) * 1.7 - 6 * np.clip(-e + .06, 0, None), 0, 1)
    T = np.ones((h, w), np.float32); L = np.zeros_like(T); Am = np.zeros_like(T)
    for i in range(steps):
        z = ((i + .5) / steps * 2 - 1) * D; m = T > .02; x, y = u[m], y0[m]; d = dens(x, y, z); a = np.zeros_like(d); k = d > .004
        if k.any():
            od = 0
            for j in range(5): s = 3. * 1.8 ** j; od = od + dens(x[k] + ld[0] * s, y[k] - ld[1] * s, z + ld[2] * s) * s * .10
            a[k] = np.exp(-od * 1.6) * .8 + np.exp(-od * .35) * .2
        b = 1 - np.exp(-d * D * 2 / steps * .30); L[m] += T[m] * b * a; Am[m] += T[m] * b * (.6 + .4 * y / h); T[m] *= 1 - b
    al = 1 - T; return np.concatenate([(L[..., None] * np.array(warm) + Am[..., None] * np.array(cool)) / np.maximum(al, 1e-3)[..., None], al[..., None]], -1)


# ------------------------------------------------------------------ the two maps
MAPS = {
    # haze: colour close to the ground, colour higher up; (amount at the foot, amount at the top) for range 1, 2, 3
    'DESERT_WAR': dict(sun=(.30, .235), horizon=.60, sky=[(0, (.16, .36, .52)), (.22, (.33, .53, .62)), (.42, (.72, .72, .62)), (.56, (.97, .80, .53)), (1, (.98, .78, .48))],
                       haze=((.98, .79, .51), (.93, .80, .62)), amount={0: (.86, .60), 1: (.74, .30), 2: (.42, .10), 3: (.20, .02)}),
    'DESTROYED_CITY': dict(sun=(.27, .43), horizon=.62, sky=[(0, (.20, .28, .38)), (.22, (.36, .43, .50)), (.38, (.62, .57, .53)), (.50, (.89, .67, .47)), (1, (.84, .60, .43))],
                           haze=((.82, .60, .44), (.56, .52, .52)), amount={0: (.88, .62), 1: (.80, .44), 2: (.60, .22), 3: (.45, .14)}),
}


def sky(raw, name, w=1920, h=1080):
    M = MAPS[name]; v, u = np.mgrid[0:h, 0:w].astype(np.float32); u /= w; v /= h; sx, sy = M['sun']; d = np.hypot((u - sx) * w / h, (v - sy) * 1.0); im = grad(v, M['sky']).astype(np.float32)
    if name == 'DESERT_WAR':
        im += np.exp(-d / .26)[..., None] * np.array((.46, .30, .12))
        bh = 420; heap = lambda x: 90 + 250 * np.exp(-((x - 1560) / 210) ** 2) + 130 * np.exp(-((x - 1820) / 130) ** 2) + 150 * np.exp(-((x - 1330) / 120) ** 2) + 90 * np.exp(-((x - 1000) / 170) ** 2) + 190 * np.exp(-((x - 40) / 170) ** 2)
        b = bank(w // 2, bh // 2, lambda x: heap(x * 2) / 2, seed=2.); b = resize(np.concatenate([b[..., :3] * b[..., 3:], b[..., 3:]], -1), w, bh); f0 = np.zeros((h, w, 4), np.float32); y1 = int(h * .56); f0[y1 - bh:y1] = b * (ss(0, .60, 1 - np.linspace(0, 1, bh)) * .80)[:, None, None]; im = im * (1 - f0[..., 3:]) + f0[..., :3]; c = np.zeros((h // 2, w // 2, 3), np.float32); a = c[..., 0]; streak = 0
        A = tex()[0]; ci = tri(A, u * 9 + v * 6, v * 70 + u * 14 + 5 * tri(A, u * 14, v * 20, 3 + 0 * u), 9 + 0 * u); ci = ss(.50, .85, ci) * ss(.42, .20, v) * ss(-.05, .10, v) * (.35 + .65 * ss(.3, .8, u)) * .42  # thin high streaks
        im = im * (1 - ci[..., None]) + np.array((1., .90, .74)) * ci[..., None]
    else:
        smoke = [(1290, 620, 1.0, 5., 230), (1770, 640, .85, 9., 170), (150, 610, .75, 14., 150)]
        im += np.exp(-d / .17)[..., None] * np.array((.48, .30, .13)) + np.exp(-(d / .05) ** 2)[..., None] * np.array((.5, .42, .25))
        cov = lambda u, v: (.77 - .50 * np.exp(-(((u - .30) / .30) ** 2 + ((v - .46) / .10) ** 2)) - .12 * np.exp(-(((u - .52) / .22) ** 2 + ((v - .12) / .16) ** 2))) * ss(.64, .54, v)
        c, a = clouds(w // 2, h // 2, M['horizon'], M['sun'], cov, (.92, .58, .36), (.36, .40, .47), scale=13, seed=31., thick=2.2); streak = 1
    f = np.concatenate([c * a[..., None], a[..., None]], -1); f = resize(blur(f, .9) if streak else f, w, h); im = im * (1 - f[..., 3:] * streak) + f[..., :3] * streak
    im = np.clip(im, 0, None)
    if name == 'DESERT_WAR': im += (np.exp(-(d / .060) ** 2) * .5)[..., None] * np.array((1., .85, .55)); q = ss(.034, .029, d)[..., None]; im = im * (1 - q) + np.array((1.6, 1.55, 1.40)) * q
    # light shafts: brightness smeared away from the sun
    lum = np.clip(im.max(-1) - .72, 0, 1) * np.exp(-d / .5); lum = resize(lum[..., None], w // 4, h // 4)[..., 0]; acc = np.zeros_like(lum); vv, uu = np.mgrid[0:h // 4, 0:w // 4]; cx, cy = sx * w / 4, sy * h / 4
    for i in range(40): k = 1 - i / 40 * .55; acc += lum[np.clip(cy + (vv - cy) * k, 0, h // 4 - 1).astype(int), np.clip(cx + (uu - cx) * k, 0, w // 4 - 1).astype(int)] * (1 - i / 40)
    sh = resize(blur(acc[..., None] / 20, 2), w, h); im = im + sh * np.array((.55, .38, .18)) * (.8 if name == 'DESERT_WAR' else 1.3)
    if name == 'DESTROYED_CITY':  # smoke columns behind the skyline, bent by the same wind
        for x, y, k, sd, wide in smoke:
            pw, ph = 900, 620; pl = plume(pw // 2, ph // 2, lambda t: 80 + 190 * t ** 1.4, lambda t: (22 + wide * t ** .85) / 2, seed=sd, warm=(.50, .31, .20), cool=(.155, .155, .18), glow=.9, dense=2.9, scale=.17); pl = resize(np.concatenate([pl[..., :3] * pl[..., 3:], pl[..., 3:]], -1), pw, ph) * (k * ss(0, .28, np.linspace(0, 1, ph))[:, None] * ss(1, .8, np.linspace(0, 1, pw))[None])[..., None]
            x0 = x - 160; q = max(0, -x0); n = min(pw, w - x0) - q; y0 = y - ph; o0 = max(0, -y0); b = im[y0 + o0:y, x0 + q:x0 + q + n]; f = pl[o0:, q:q + n]; im[y0 + o0:y, x0 + q:x0 + q + n] = b * (1 - f[..., 3:]) + f[..., :3]
    p = f'{raw}/{name}-0.png'
    if os.path.exists(p):
        r = load(p); r = haze(np.concatenate([grade(r[..., :3], name), r[..., 3:]], -1), name, 0, np.load(p[:-4] + '.npy').astype(np.float32)); r = resize(r, w, round(r.shape[0] * w / r.shape[1])); y = int(h * .665) - r.shape[0]; full = np.zeros((h, w, 4), np.float32); full[y:y + r.shape[0]] = r; full[y + r.shape[0]:] = np.append(np.array(M['haze'][0]), 1); im = over(im, full); k = ss(.545, .625, v)[..., None] * .9; im = im * (1 - k) + np.array(M['haze'][0]) * k
        if name == 'DESERT_WAR':  # a dust column behind the far mesas, leaning with the wind
            pw, ph = 820, 400; pl = plume(pw, ph, lambda t: 170 + 210 * t ** 1.5, lambda t: 44 + 100 * t ** .8, seed=4., warm=(.50, .37, .25), cool=(.62, .50, .37), dense=1.5, scale=.10); pl[..., 3] *= .70 * ss(0, .40, np.linspace(0, 1, ph))[:, None] * ss(1.02, .72, np.linspace(0, 1, pw))[None]; x0 = int(w * .50); y0 = int(h * .575) - ph; back = im[y0:y0 + ph, x0:x0 + pw]; m = 1 - full[y0:y0 + ph, x0:x0 + pw, 3:]; im[y0:y0 + ph, x0:x0 + pw] = back * (1 - m) + over(back, pl) * m
        im = im + np.exp(-d / .20)[..., None] * np.array((.30, .18, .06)) * full[..., 3:]
    im = tone(im); save(im, f'{raw}/sky-{name}.png')


def tone(im): k = .82; return np.where(im > k, k + (1 - k) * np.tanh((im - k) / (1 - k)), im)


def grade(c, name):
    """More colour and bite than AgX gives; shadows lean cool, lights lean warm."""
    l = (c @ np.array((.3, .59, .11)))[..., None]; c = l + (c - l) * (1.24 if name == 'DESERT_WAR' else 1.12); s = c * c * (3 - 2 * c); c = c + (s - c) * .35
    return np.clip(c * (1 + (np.array((1.04, 1.0, .92)) - 1) * ss(.25, .7, l)) + np.array((-.012, .0, .028)) * (1 - ss(.05, .35, l)), 0, 1)
def haze(im, name, layer, depth=None):
    """Air between the viewer and the range: more of it low down and far away. depth is 0 near .. 1 far."""
    M = MAPS[name]; H, W = im.shape[:2]; v = np.linspace(0, 1, H)[:, None]; lo, hi = M['amount'][layer]; f = hi + (lo - hi) * v ** 1.3
    if depth is not None: f = np.clip(f * (.55 + .9 * depth), 0, .95)
    col = np.array(M['haze'][1]) + (np.array(M['haze'][0]) - np.array(M['haze'][1])) * np.clip(v * 1.5, 0, 1)[..., None]; f = np.broadcast_to(f, (H, W))[..., None]
    return np.concatenate([im[..., :3] * (1 - f) + col * f, im[..., 3:]], -1)


def finish(raw, name, layer):
    """Haze, a little grading and an alpha edge without a halo."""
    p = f'{raw}/{name}-{layer}'; im = load(p + '.png'); im = np.concatenate([grade(im[..., :3], name), im[..., 3:]], -1); d = np.load(p + '.npy').astype(np.float32); rgb = im[..., :3]
    if layer == 'fore': im = np.concatenate([rgb * ((.36, .32, .36) if name == 'DESERT_WAR' else (.26, .29, .34)), im[..., 3:]], -1); pm = np.concatenate([im[..., :3] * im[..., 3:], im[..., 3:]], -1); pm = blur(pm, 3.2, True); return np.concatenate([pm[..., :3] / np.maximum(pm[..., 3:], 1e-3), pm[..., 3:]], -1)
    if name == 'DESTROYED_CITY':  # flames glow into the air around them
        g = np.clip(rgb[..., :1] - rgb[..., 2:] * 1.15 - .52, 0, 1) * np.clip(rgb[..., :1] - .8, 0, 1) * 9 * im[..., 3:]; k = im.shape[1] / 2048; g = blur(g, 5 * k, True) * .7 + blur(g, 22 * k, True) * .9; im[..., :3] = im[..., :3] + g * np.array((1., .36, .08))
    return haze(im, name, layer, d)


def look(raw, name, out=None, w=1366, h=768, ground=.58, off=0.):
    """The battle view: same placing as Backdrop.update at the middle of the world; a dark band stands in for the terrain."""
    im = Image.open(f'{raw}/sky-{name}.png').convert('RGB').resize((w, round(w * 9 / 16)), Image.LANCZOS).crop((0, 0, w, h)).convert('RGBA')
    for i, (base, hgt) in enumerate(RANGES):
        p = f'{raw}/land-{name}-{i + 1}.png'
        if not os.path.exists(p): continue
        a = Image.open(p); s = h * hgt / a.height; W = round(a.width * s); a = a.resize((W, round(h * hgt)), Image.LANCZOS); y = round(h * base + h * .06 - h * hgt); x0 = round(w / 2 - W / 2 + off * W * (i + 1) * .3) % W - W
        for x in range(x0, w, W): im.alpha_composite(a, (max(x, 0), y), (max(-x, 0), 0, min(W, w - x) if x >= 0 else min(W, w - x), min(a.height, h - y)))
    if ground:
        u = np.arange(w); g = h * ground + 16 * np.sin(u / 190) + 9 * np.sin(u / 73); m = np.arange(h)[:, None] > g; o = np.array(im).astype(float); c = np.array((105, 66, 34) if name == 'DESERT_WAR' else (58, 51, 48)); o[..., :3] = np.where(m[..., None], c * np.clip(1.15 - (np.arange(h)[:, None] - g) / h * 1.6, .3, 1.2)[..., None], o[..., :3]); im = Image.fromarray(o.clip(0, 255).astype(np.uint8), 'RGBA')
        p = f'{raw}/fore-{name}.png'
        if os.path.exists(p): a = Image.open(p); s = h * .30 / a.height; a = a.resize((round(a.width * s), round(a.height * s)), Image.LANCZOS); [im.alpha_composite(a, (x, h - a.height)) for x in range(0, w, a.width)]
    im.convert('RGB').save(out or f'{raw}/look-{name}.png')


if __name__ == '__main__':
    cmd, raw = sys.argv[1:3]
    if cmd == 'sky': sky(raw, sys.argv[3])
    elif cmd == 'finish':
        for l in sys.argv[4].split(','): l = l if l == 'fore' else int(l); save(finish(raw, sys.argv[3], l), f'{raw}/' + (f'fore-{sys.argv[3]}' if l == 'fore' else f'land-{sys.argv[3]}-{l}') + '.png')
    elif cmd == 'look': look(raw, sys.argv[3]); look(raw, sys.argv[3], f'{raw}/look-{sys.argv[3]}-open.png', ground=0, off=.5)
    elif cmd == 'pack':
        t = 0
        for name in MAPS:
            for n, q in [(f'sky-{name}', 92), *[(f'land-{name}-{i}', ((76, 74, 68) if name == 'DESERT_WAR' else (66, 62, 48))[i - 1]) for i in (1, 2, 3)], (f'fore-{name}', 60)]:
                p = f'{raw}/{n}.png'
                if os.path.exists(p): im = Image.open(p); im = im.convert('RGB') if n[0] == 's' else im; o = f'{sys.argv[3]}/{n}.webp'; im.save(o, quality=q, method=6, alpha_quality=80); t += os.path.getsize(o); print(n, im.size, os.path.getsize(o) // 1024, 'KB')
        print(t // 1024, 'KB')
