"""The painter's half of the key art, at final size, without Blender: sky, cumulus, smoke, fire and the hand finish of a render.
Everything soft is built from lumps: small lit balls with a ragged but sharp edge, laid over each other from back to front, the way clouds and
explosions are painted. Colours are plain display colours (sRGB 0..1).  python paint.py  is not a program; keyart.py and cards.py import it."""
import math
import numpy as np
from PIL import Image, ImageFilter

def lattice(seed): return np.random.default_rng(seed).random((256, 256)).astype('f4')
def value(x, y, L):
    i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); g = lambda a, b: L[b & 255, a & 255]
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
def fbm(x, y, seed, octaves=5, gain=.5):
    s = 0; a = 1; t = 0; x, y = np.asarray(x, 'f4'), np.asarray(y, 'f4')
    for o in range(octaves): s = s + a * value(x + o * 17.3, y + o * 9.1, lattice(seed + o)); t += a; a *= gain; x, y = x * 1.62 + y * 1.18, y * 1.62 - x * 1.18
    return s / t
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], 'f4')
def soft(a, r):
    """Gaussian blur of a float picture."""
    f = lambda c: np.asarray(Image.fromarray((np.clip(c, 0, 1) * 65535).astype('i4').astype('f4'), 'F').resize((max(1, int(c.shape[1] / max(1, r / 2))), max(1, int(c.shape[0] / max(1, r / 2)))), Image.BOX), 'f4') / 65535
    def g(c):
        s = f(c); k = r / max(1, r / 2); n = int(k * 3) + 1; w = np.exp(-(np.arange(-n, n + 1) / k) ** 2 / 2).astype('f4'); w /= w.sum(); s = np.pad(s, n, 'edge')
        s = sum(w[i] * s[i:i + s.shape[0] - 2 * n] for i in range(2 * n + 1)); s = sum(w[i] * s[:, i:i + s.shape[1] - 2 * n] for i in range(2 * n + 1)); return np.asarray(Image.fromarray(s, 'F').resize((c.shape[1], c.shape[0]), Image.BICUBIC))
    return g(a) if a.ndim == 2 else np.stack([g(a[..., i]) for i in range(a.shape[2])], -1)

# one sheet of billowy relief that all lumps are cut from: height and its slopes
_N = 1024
def _cells(n, seed):
    """Round heads side by side (distance to the nearest of n x n loose points), seamless."""
    q = np.random.default_rng(seed); g = _N / n; gy, gx = np.mgrid[0:n, 0:n]; px, py = (gx + q.random((n, n))) * g, (gy + q.random((n, n))) * g; Y, X = np.mgrid[0:_N, 0:_N].astype('f4'); ci, cj = (Y // g).astype(int), (X // g).astype(int); best = np.full((_N, _N), 1e9, 'f4')
    for a in range(-2, 3):
        for b in range(-2, 3): i, j = ci + a, cj + b; best = np.minimum(best, (px[i % n, j % n] + (j // n) * _N - X) ** 2 + (py[i % n, j % n] + (i // n) * _N - Y) ** 2)
    return np.sqrt(np.clip(1 - best / (g * .95) ** 2, 0, 1)).astype('f4')
def _sheet():
    n = _cells(9, 1) * .62 + _cells(21, 2) * .30 + _cells(47, 3) * .08; f = np.pad(n, 16, 'wrap'); return np.asarray(Image.fromarray(f, 'F').resize((f.shape[1] // 2, f.shape[0] // 2), Image.BOX).resize(f.shape[::-1], Image.BICUBIC))[16:-16, 16:-16].astype('f4')
RELIEF = _sheet(); GY, GX = np.gradient(RELIEF); GX, GY = GX * 60, GY * 60; _ALL = np.stack([RELIEF, GX, GY], -1)

class Canvas:
    def __init__(s, c, depth=None): s.c = c.astype('f4'); s.H, s.W = c.shape[:2]; s.z = depth
    def lump(s, x, y, r, light, tones, z=None, alpha=1.0, seed=0, rough=.30, rim=0.0, squash=1.0):
        """tones: shadow, middle, lit. light: direction to the lamp, x right, y down, z to the viewer."""
        R = r * 1.35; x0, y0, x1, y1 = max(0, int(x - R)), max(0, int(y - R)), min(s.W, int(x + R) + 2), min(s.H, int(y + R) + 2)
        if x1 <= x0 or y1 <= y0 or r < .6: return
        Y, X = np.mgrid[y0:y1, x0:x1].astype('f4'); u, v = (X - x) / r, (Y - y) / r / squash; k = 150.0; ox, oy = (seed * 379) % 1024, (seed * 613) % 1024
        fy, fx = v * k + oy, u * k + ox; i, j = np.floor(fy).astype(int), np.floor(fx).astype(int); fy, fx = (fy - i)[..., None], (fx - j)[..., None]
        T = lambda a, b: _ALL[(i + a) & 1023, (j + b) & 1023]
        T = (T(0, 0) * (1 - fx) + T(0, 1) * fx) * (1 - fy) + (T(1, 0) * (1 - fx) + T(1, 1) * fx) * fy; n = T[..., 0]; d = np.hypot(u, v); e = 1 + (n - .72) * rough * 2.2
        a = np.clip((e - d) * r / 1.3 + .5, 0, 1) * alpha
        if z is not None and s.z is not None: a = a * np.clip((s.z[y0:y1, x0:x1] - z) * 2 + .5, 0, 1)
        q = d / np.maximum(e, .2); nz = np.sqrt(np.clip(1 - q * q, .02, 1)); nx, ny = u - T[..., 1] * rough * 1.6, v - T[..., 2] * rough * 1.6; L = (nx * light[0] + ny * light[1] + nz * light[2]) / np.sqrt(nx * nx + ny * ny + nz * nz)
        t = L * .5 + .5; m1 = step(.30, .60, t)[..., None]; m2 = step(.66, .88, t)[..., None]; c = tones[0] * (1 - m1) + tones[1] * m1; c = c * (1 - m2) + tones[2] * m2
        if rim: w = (step(.80, .97, q) * step(.45, .8, t))[..., None] * rim; c = c * (1 - w) + (tones[2] * .4 + .6) * w
        a = a[..., None]; s.c[y0:y1, x0:x1] = s.c[y0:y1, x0:x1] * (1 - a) + c * a
    def glow(s, x, y, r, col, k=1.0, z=None):
        x0, y0, x1, y1 = max(0, int(x - r)), max(0, int(y - r)), min(s.W, int(x + r) + 1), min(s.H, int(y + r) + 1)
        if x1 <= x0 or y1 <= y0: return
        Y, X = np.mgrid[y0:y1, x0:x1].astype('f4'); g = np.clip(1 - np.hypot(X - x, Y - y) / r, 0, 1) ** 2 * k
        if z is not None: g = g * np.clip((s.z[y0:y1, x0:x1] - z) * 2 + .5, 0, 1)
        p = s.c[y0:y1, x0:x1]; s.c[y0:y1, x0:x1] = 1 - (1 - p) * (1 - g[..., None] * col)  # screen, so that nothing burns out
    def shape(s, pts, col, z=None, alpha=1.0):
        """A sharp polygon, four times oversampled."""
        from PIL import ImageDraw
        p = np.array(pts, 'f4'); x0, y0 = np.floor(p.min(0)).astype(int) - 1; x1, y1 = np.ceil(p.max(0)).astype(int) + 2; x0, y0, x1, y1 = max(0, x0), max(0, y0), min(s.W, x1), min(s.H, y1)
        if x1 <= x0 or y1 <= y0: return
        im = Image.new('L', ((x1 - x0) * 4, (y1 - y0) * 4)); ImageDraw.Draw(im).polygon([((a - x0) * 4, (b - y0) * 4) for a, b in pts], fill=255); a = np.asarray(im.resize((x1 - x0, y1 - y0), Image.BOX), 'f4') / 255 * alpha
        if z is not None: a = a * np.clip((s.z[y0:y1, x0:x1] - z) * 2 + .5, 0, 1)
        s.c[y0:y1, x0:x1] = s.c[y0:y1, x0:x1] * (1 - a[..., None]) + np.array(col) * a[..., None]


def to_sun(x, y, sun, z=.35): dx, dy = sun[0] - x, sun[1] - y; q = math.hypot(dx, dy) + 1e-6; k = math.sqrt(1 - z * z); return dx / q * k, dy / q * k, z

def cumulus(cv, x, y, w, h, sun, tones, seed, n=170, z=None, lean=0):
    """A heap cloud with a flat foot at y: big lumps first, small ones along the crown, front rows last."""
    q = np.random.default_rng(seed); towers = [(q.uniform(-.36, .36), q.uniform(.45, 1), q.uniform(.12, .22)) for _ in range(5)] + [(q.uniform(-.1, .1), 1, .2)]
    crown = lambda u: max(.16 * (1 - (2 * u) ** 2), max(b * math.exp(-((u - a) / c) ** 2) for a, b, c in towers)); L = []
    for i in range(n): u = q.uniform(-.5, .5); t = q.random() ** .7; H = crown(u) * h; r = w * q.uniform(.045, .095) * (1.15 - .55 * t) * (1 - 1.1 * abs(u)); L.append((-t * H - q.uniform(0, 1) * r, x + u * w + lean * t * H, y - t * H + r * .3, r))
    for yy, a, b, r in sorted(L): cv.lump(a, b, r, to_sun(a, b, sun), tones, z, 1, int(q.integers(1e6)), .30, .35)
    for i in range(n // 5): u = q.uniform(-.55, .55); r = w * q.uniform(.03, .06); cv.lump(x + u * w, y + r * .2, r * 1.5, to_sun(x, y, sun), (tones[0], tones[0] * .6 + tones[1] * .4, tones[1]), z, .9, int(q.integers(1e6)), .3, 0, .45)

def plume(cv, x, y, h, w, sun, tones, seed, z=None, wind=.35, fire=None):
    """A column of smoke from a fire at x, y: dense and lit from below at the foot, wide and torn at the top."""
    q = np.random.default_rng(seed); n = 130; L = []
    for i in range(n): t = (i / n) ** .85; r = w * (.16 + .62 * t) * q.uniform(.55, 1); sx = (wind * t ** 1.6 + math.sin(t * 5 + seed) * .05) * h; L.append((t, x + sx + q.normal(0, .30) * w * (.25 + t), y - t * h, r))
    for t, a, b, r in L[::-1]:
        g = max(0, 1 - t * 4.2); tn = [c * (1 - g * .6) + f * g * .6 for c, f in zip(tones, (rgb('#7a1c08'), rgb('#e2560f'), rgb('#ffb13d')))] if fire else tones
        cv.lump(a, b, r, to_sun(a, b, sun), tn, z, 1 - .35 * step(.7, 1, np.float32(t)), int(q.integers(1e6)), .34, .25)

FIRE = [(rgb('#3a1510'), rgb('#7c2a12'), rgb('#c2521a')), (rgb('#a52c08'), rgb('#ec6410'), rgb('#ff9a26')), (rgb('#f07a10'), rgb('#ffb02c'), rgb('#ffe07a')), (rgb('#ffc23c'), rgb('#ffe88e'), rgb('#fffbe2'))]
def blast(cv, x, y, r, seed, z=None, smoke=(rgb('#1c1518'), rgb('#43312d'), rgb('#9a6241')), up=.55, streaks=16):
    """An explosion: smoke behind, then shells of flame from dark red to white, thrown splinters with short tails."""
    q = np.random.default_rng(seed); cv.glow(x, y, r * 3.0, rgb('#ff7a1c'), .60, z)
    for i in range(streaks):
        a = q.uniform(-math.pi * 1.02, .02); d0, d1 = r * q.uniform(.8, 1.1), r * q.uniform(1.4, 2.5); w = r * q.uniform(.012, .034); c, s = math.cos(a), math.sin(a); p0, p1 = (x + c * d0, y + s * d0), (x + c * d1, y + s * d1 + (d1 / r) ** 2 * r * .06)
        cv.shape([p0, (p1[0] - s * w, p1[1] + c * w), (p1[0] + c * w * 2, p1[1] + s * w * 2), (p1[0] + s * w, p1[1] - c * w)], rgb('#ffb648'), z, .95)
        k = w * 2.1; cv.shape([(p1[0] + math.cos(g + a) * k * q.uniform(.6, 1.2), p1[1] + math.sin(g + a) * k * q.uniform(.6, 1.2)) for g in np.linspace(0, 5.3, 6)], rgb('#2a1a16') if i % 3 else rgb('#fff0b8'), z)
    for tone, R, k, n, s0 in ((smoke, 1.12, .42, 34, -.18), (FIRE[0], .98, .36, 30, -.08), (FIRE[1], .80, .32, 34, 0), (FIRE[2], .56, .27, 28, .06), (FIRE[3], .32, .20, 18, .10)):
        pts = sorted((q.uniform(0, 6.283), q.random() ** .5, q.uniform(.6, 1)) for _ in range(n)); q.shuffle(pts)
        for a, d, e in pts: X, Y = x + math.cos(a) * d * R * r, y + math.sin(a) * d * R * r * .88 - (up * r * (1 - s0) * .35 if tone is smoke else 0) + s0 * r; cv.lump(X, Y, r * k * e, (0 if tone is not smoke else (x - X) / r * .6, (y - Y) / r * .6 if tone is smoke else -.55, .55), tone, z, 1, int(q.integers(1e6)), .38, .3)

def sparks(cv, n, seed, area, size, wind=(-.9, .43), z=None):
    q = np.random.default_rng(seed)
    for i in range(n):
        x, y = q.uniform(area[0], area[2]), q.uniform(area[1], area[3]); r = size * q.uniform(.5, 1.5) ** 1.5; L = r * q.uniform(2, 6); a = math.atan2(wind[1], wind[0]) + q.normal(0, .35); c, s = math.cos(a), math.sin(a)
        cv.shape([(x, y), (x + c * L * .7 - s * r * .5, y + s * L * .7 + c * r * .5), (x + c * L, y + s * L), (x + c * L * .7 + s * r * .5, y + s * L * .7 - c * r * .5)], rgb('#ffd98a') if i % 3 else rgb('#ff8a2a'), z)

def skyline(cv, hor, seed, h, col, lit, sun, step_=1.0, z=None):
    """Broken town far away: sharp silhouettes with a lit edge and rows of empty windows."""
    q = np.random.default_rng(seed); x = -q.uniform(0, h * .3)
    while x < cv.W:
        w = h * q.uniform(.22, .55) * step_; H = h * q.uniform(.25, 1) ** 1.3; top = []; n = int(q.integers(4, 9))
        for i in range(n + 1): top += [(x + w * i / n, hor - H * (1 - q.uniform(0, .34) * (i in (0, n) or q.random() < .5)))]
        top = [p for a, b in zip(top, top[1:]) for p in (a, (b[0], a[1]))] + [top[-1]]  # broken off in steps, never a gable
        cv.shape([(x, hor + h * .1), *top, (x + w, hor + h * .1)], col, z); side = 1 if sun[0] > x + w / 2 else -1; e = w * .07
        for (a, b), (c, d) in zip(top, top[1:]): cv.shape([(a, b), (c, d), (c, d + h * .012), (a, b + h * .012)], lit, z, .85)
        ex = x + w if side > 0 else x; ty = top[-1][1] if side > 0 else top[0][1]; cv.shape([(ex, ty), (ex - side * e, ty + e), (ex - side * e, hor), (ex, hor)], lit, z, .55)
        m = max(2, int(w / (h * .075))); f = max(2, int(H / (h * .10)))
        for i in range(m):
            for j in range(f):
                yy = hor - H * .62 * (j + .3) / f - h * .02
                if q.random() < .72: a = x + w * (i + .25) / m; cv.shape([(a, yy), (a + w * .5 / m, yy), (a + w * .5 / m, yy - h * .05), (a, yy - h * .05)], lit * .92 if q.random() < .5 else col * .55, z, .8)
        if q.random() < .5: a = x + w * q.uniform(.2, .8); cv.shape([(a, hor - H * .7), (a + h * .008, hor - H * .7), (a + h * .02, hor - H * 1.35), (a + h * .014, hor - H * 1.35)], col, z)
        x += w * q.uniform(.85, 1.5)

def ranges(cv, hor, seed, h, col, lit, rough=1.6):
    """A mountain line: clean edge, planes that face the sun lighter."""
    H, W = cv.H, cv.W; x = np.arange(W) / max(W, H); top = hor - h * (.25 + (1 - abs(fbm(x * rough * 3 + seed, np.full(W, seed * .37), seed, 6) * 2 - 1)) ** 1.6); y = np.arange(H)[:, None].astype('f4'); a = np.clip(y - top[None] + .5, 0, 1)
    X = np.arange(W)[None] / h; n = fbm(X * 1.6 + (y - top[None]) / h * 1.1, (y - top[None]) / h * .8 + seed, seed + 9, 5); k = step(.50, .56, n)[..., None] * np.clip(1 - (y - top[None]) / h * .9, 0, 1)[..., None]; c = col * (1 - k) + lit * k; cv.c = cv.c * (1 - a[..., None]) + c * a[..., None]


def film(c, exposure=1.0, sat=1.12):
    """Linear light to display colours."""
    c = np.clip(c * exposure, 0, None); c = np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1); L = (c @ np.array((.2126, .7152, .0722), 'f4'))[..., None]; return np.clip(L + (c - L) * sat, 0, 1) ** (1 / 2.2)

def calm(c, r, eps=.0012):
    """Edge-keeping smoothing (guided filter): noise and mush turn into quiet painted planes, edges stay."""
    g = c.mean(-1); m = soft(g, r); v = np.maximum(soft(g * g, r) - m * m, 0); out = np.empty_like(c)
    for i in range(3): p = c[..., i]; mp = soft(p, r); a = (soft(g * p, r) - m * mp) / (v + eps); out[..., i] = soft(np.clip(a, 0, 8) / 8, r) * 8 * g + (mp - m * np.clip(a, 0, 8))
    return np.clip(out, 0, 1)

def punch(c, r, k, a=1.0): L = c.mean(-1); d = (L - soft(L, r)) * k; return np.clip(c + np.clip(d, -.22, .22)[..., None] * (c * .7 + .3) * 1.6 * (a if np.isscalar(a) else a[..., None]), 0, 1)

def outline(c, alpha, normal=None, depth=None, unit=1.0, dark=.62, light=.42):
    """Hand-drawn definition. Where planes meet, the upper left side catches light and the fold gets darker in its own colour; the outer contour is darkest."""
    H, W = alpha.shape; e = np.zeros((H, W), 'f4'); hi = np.zeros((H, W), 'f4'); s = max(1, round(unit)); sh = lambda a, x, y: np.roll(np.roll(a, y, 0), x, 1)
    if normal is not None:
        d = sum(np.abs(sh(normal, a, b) - sh(normal, -a, -b)).sum(-1) for a, b in ((s, 0), (0, s))); e = np.maximum(e, step(.25, .9, d) * .75)
        up = normal[..., 1] * .75 - normal[..., 0] * .35; k = up - np.minimum(sh(up, 0, -2 * s), sh(up, 2 * s, 0)); hi = step(.18, .7, k)
    if depth is not None: z = np.log(np.clip(depth, .1, 1e4)); d = np.maximum(sh(z, s, 0), np.maximum(sh(z, -s, 0), np.maximum(sh(z, 0, s), sh(z, 0, -s)))) - z; e = np.maximum(e, step(.03, .12, d) * .9)
    e = soft(e, .7) * alpha; hi = soft(hi, .6) * alpha * (1 - e * .6); c = c * (1 - (e * dark)[..., None]) ; return np.clip(c + (hi * light)[..., None] * (c * .9 + .12), 0, 1)


SKY = [(0, '#081a30'), (.30, '#12395a'), (.55, '#3a6f86'), (.72, '#d9925a'), (.86, '#ffb85c'), (1, '#ffd98c')]
def sky(W, H, hor, sun, stops=SKY):
    y = np.clip(np.arange(H) / hor, 0, 1); c = np.stack([np.interp(y, [s[0] for s in stops], [rgb(s[1])[i] for s in stops]) for i in range(3)], -1)[:, None].repeat(W, 1).astype('f4'); cv = Canvas(c)
    U = min(W, H); cv.glow(*sun, U * 1.1, rgb('#ff8c3a'), .55); cv.glow(*sun, U * .45, rgb('#ffd27a'), .8); return cv
