"""Ground pictures, painted in 2D: seamless soil and rock, masonry, and the strips that cover the surface.
Usage: python ground.py OUT NAME[,NAME]   (NAME as in FNS below, or `all`). Needs only numpy and Pillow; then pack_07.py.
A tile is 512 game px wide, painted at 4 px per game px and reduced to 2, so every edge is clean. Light from the upper left.
Planes have flat tones with clear edges; nothing is blurred."""
import sys, os, math
import numpy as np
from PIL import Image, ImageDraw
OUT = sys.argv[1]; NAMES = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
M = 2048; S = 4; tau = math.tau
Y, X = np.mgrid[0:M, 0:M].astype(np.float32) + .5
A = lambda *c: np.array(c, np.float32)


# ---------------------------------------------------------------- repeating noise, broken planes
def value(rng, u, v, nx, ny):
    g = rng.random((ny, nx)).astype(np.float32); i = np.floor(u).astype(int); j = np.floor(v).astype(int); f = u - i; h = v - j; f = f * f * (3 - 2 * f); h = h * h * (3 - 2 * h)
    a, b, c, d = g[j % ny, i % nx], g[j % ny, (i + 1) % nx], g[(j + 1) % ny, i % nx], g[(j + 1) % ny, (i + 1) % nx]; return (a + (b - a) * f) * (1 - h) + (c + (d - c) * f) * h
def fbm(rng, fx, fy=None, octv=4, gain=.5, X=X, Y=Y, w=M, h=M):
    fy = fy or fx; s = 0; a = 1; t = 0
    for o in range(octv): s = s + a * value(rng, X / w * fx * 2 ** o, Y / h * fy * 2 ** o, fx * 2 ** o, fy * 2 ** o); t += a; a *= gain
    return s / t
L = A(-.56, -.66, .52)
def planes(rng, n, m, wx, wy, k=5, steep=(.35, 1.1)):
    """Broken rock: every chunk is a small polyhedron. Returns the flat tone of each plane, the distance to the next chunk, the distance to the next plane, a number per chunk."""
    u = (X + wx) / M * n; v = (Y + wy) / M * m; i0 = np.floor(u).astype(int); j0 = np.floor(v).astype(int); px, py, val = (rng.random((m, n)).astype(np.float32) for _ in range(3)); d1 = np.full(X.shape, 9., np.float32); d2 = d1.copy(); I = np.zeros(X.shape, int); J = I.copy(); DX = np.zeros(X.shape, np.float32); DY = DX.copy()
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            i, j = i0 + di, j0 + dj; a, b = i % n, j % m; dx = u - i - .1 - px[b, a] * .8; dy = v - j - .1 - py[b, a] * .8; d = np.abs(dx) * .5 + np.abs(dy) * .5 + .5 * np.hypot(dx, dy); q = d < d1
            d2 = np.where(q, d1, np.minimum(d2, d)); d1 = np.where(q, d, d1); I = np.where(q, a, I); J = np.where(q, b, J); DX = np.where(q, dx, DX); DY = np.where(q, dy, DY)
    ph = (rng.random((k, m, n)) * .8 + np.arange(k)[:, None, None]) / k * tau + rng.random((m, n)) * tau; st = rng.uniform(*steep, (k, m, n)); c = rng.uniform(0, .16, (k, m, n)); h1 = np.full(X.shape, 9., np.float32); h2 = h1.copy(); K = np.zeros(X.shape, int)
    for q in range(k):
        h = c[q][J, I] - st[q][J, I] * (np.cos(ph[q])[J, I] * DX + np.sin(ph[q])[J, I] * DY); w = h < h1; h2 = np.where(w, h1, np.minimum(h2, h)); h1 = np.where(w, h, h1); K = np.where(w, q, K)
    s, f = st[K, J, I], ph[K, J, I]; nx, ny = np.cos(f) * s, np.sin(f) * s; return ((nx * L[0] + ny * L[1] + L[2]) / np.sqrt(1 + s * s)).astype(np.float32), (d2 - d1) * M / max(n, m), (h2 - h1) * M / max(n, m), val[J, I]
def ramp(t, *cols):
    """Tone 0..1 to colour: cool shadow, body colour, warm light."""
    t = np.clip(t, 0, 1) * (len(cols) - 1); i = np.minimum(t.astype(int), len(cols) - 2); f = (t - i)[..., None]; c = np.array(cols, np.float32); return c[i] * (1 - f) + c[i + 1] * f
def step(t, n, soft=.12):
    """Turns a gradient into n flat tones with a thin, clean border."""
    q = t * n; i = np.floor(q); f = q - i; return (i + np.clip((f - 1 + soft) / soft, 0, 1)) / n
def mixin(c, col, k): return c + (A(*col) - c) * (k[..., None] if np.ndim(k) else k)


# ---------------------------------------------------------------- drawn things
def stone(c, rng, x, y, r, cols, flat=.75, sides=None, rot=None, shadow=.55, box=None):
    """A broken stone with a contour, lit planes, bright ridges and a hard shadow on the ground. `box` = (w, h) makes a brick or slab."""
    R = int(r * 1.7) + 8; ix = np.arange(int(x) - R, int(x) + R); iy = np.arange(int(y) - R, int(y) + R); gx, gy = np.meshgrid(ix - x, iy - y); w = c.shape[1]; h = c.shape[0]; sel = np.ix_(iy % h, ix % w)
    k = sides or rng.integers(6, 9)
    if box: rot = rng.uniform(-.6, .6) if rot is None else rot; a = np.arange(4) / 4 * tau + rot; d = np.array([box[0], box[1]] * 2) * .5; k = 4; chip = rng.uniform(0, tau); a = np.append(a, chip); d = np.append(d, np.hypot(*box) * .5 * rng.uniform(.62, .95)); k = 5
    else: a = (np.arange(k) + rng.uniform(-.32, .32, k)) / k * tau + rng.random() * tau; d = r * rng.uniform(.78, 1.05, k)
    ff = 1 if box else 1 / flat; D = np.stack([d[q] - (np.cos(a[q]) * gx + np.sin(a[q]) * gy * ff) for q in range(k)]); lo = D.min(0)
    def shade_at(ox, oy): return np.min(np.stack([d[q] - (np.cos(a[q]) * (gx - ox) + np.sin(a[q]) * (gy - oy) * ff) for q in range(k)]), 0)
    e = max(3.2, min(r * .075, 7)); p = c[sel]; sh = np.clip(shade_at(r * .14 + 3, r * .22 + 4) / 2 + .5, 0, 1) * shadow; p = p * (1 - sh[..., None] * A(.9, .95, .85))
    sl = rng.uniform(.5, 1.1, k); top = r * rng.uniform(.18, .42); tx, ty = rng.uniform(-.25, .25, 2); H = np.concatenate([D * sl[:, None, None], (top + gx * tx + gy * ty)[None]]); o = np.sort(H, 0); q = H.argmin(0); nx = np.append(np.cos(a) * sl, -tx); ny = np.append(np.sin(a) * sl, -ty); s = (nx * L[0] + ny * L[1] + L[2]) / np.sqrt(1 + nx ** 2 + ny ** 2)
    t = .5 + s[q] * .5 + (value(rng, (gx + R) / 14, (gy + R) / 9, 64, 64) > .72) * -.07; t = np.where((o[1] - o[0] < e * .8) & (s[q] > .15), t + .22, t); body = ramp(t, *cols); edge = np.clip((e - lo) / 1.5, 0, 1); body = body * (1 - edge * .55)[..., None]; al = np.clip(lo + .5, 0, 1)[..., None]; c[sel] = p + (body - p) * al
def scatter(c, rng, n, r, cols, dens=None, taken=None, gap=1.1, **kw):
    """Big ones first, none on top of another."""
    taken = taken if taken is not None else []; done = 0; w, h = c.shape[1], c.shape[0]; sizes = sorted((r[0] + (r[1] - r[0]) * rng.random(n) ** 2.4), reverse=True)
    for s in sizes:
        for _ in range(30):
            x, y = rng.uniform(0, w), rng.uniform(0, h)
            if dens is not None and rng.random() > dens[int(y), int(x)]: continue
            if any(abs(b - y) < 400 and math.hypot((x - a + w / 2) % w - w / 2, (y - b + h / 2) % h - h / 2) < (s + q) * gap for a, b, q in taken): continue
            taken.append((x, y, s)); col = cols[rng.integers(0, len(cols))]; stone(c, rng, x, y, s, col, **kw); break
    return taken
def lines(c, paths):
    """Tapering strokes [(points, width0, width1, colour)], repeated over the border."""
    h, w = c.shape[:2]; im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
    for pts, w0, w1, col in paths:
        P = np.array(pts, np.float32); n = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-6; W = np.linspace(w0, w1, n)[:, None] / 2; N = np.stack([-T[:, 1], T[:, 0]], 1) * W; poly = np.concatenate([P + N, (P - N)[::-1]])
        for ox in (-w, 0, w):
            for oy in (-h, 0, h):
                q = poly + (ox, oy)
                if q[:, 0].max() > 0 and q[:, 0].min() < w and q[:, 1].max() > 0 and q[:, 1].min() < h: d.polygon([tuple(a) for a in q], fill=tuple(int(max(0, min(255, a))) for a in col))
    return np.asarray(im).astype(np.float32)
def walk(rng, x, y, a, n, stepl, bend, pull=None, k=.05):
    p = [(x, y)]
    for _ in range(n): a += rng.normal(0, bend) + ((pull - a) * k if pull is not None else 0); x += math.cos(a) * stepl; y += math.sin(a) * stepl; p.append((x, y))
    return p
def roots(c, rng, n, dark, body, light, w=(9, 20)):
    P = []
    for _ in range(n):
        x, y = rng.uniform(0, M, 2); t = rng.uniform(*w); main = walk(rng, x, y, rng.uniform(.6, 2.5), int(rng.integers(12, 30)), 13, .2, 1.57); todo = [(main, t)]
        for _ in range(3): i = rng.integers(2, len(main) - 3); todo.append((walk(rng, *main[i], rng.choice([.5, 2.6]) + rng.normal(0, .2), int(rng.integers(5, 13)), 11, .22, 1.57), t * .5))
        P += [([(a + 4, b + 5) for a, b in p], q + 7, 3, dark) for p, q in todo] + [(p, q + 4, 2, tuple(v * .62 for v in body)) for p, q in todo] + [(p, q, .5, body) for p, q in todo] + [([(a - q * .2, b - q * .12) for a, b in p[:-2]], q * .3, .5, light) for p, q in todo]
    return lines(c, P)
def cracks(c, rng, n, dark, light, w=(4, 11), size=(6, 18), a0=None):
    P = []
    for _ in range(n):
        x, y = rng.uniform(0, M, 2); p = walk(rng, x, y, rng.uniform(0, tau) if a0 is None else a0 + rng.normal(0, .5), int(rng.integers(*size)), 22, .55); t = rng.uniform(*w); br = walk(rng, *p[len(p) // 2], rng.uniform(0, tau), 4, 18, .5)
        P += [([(a + 3, b + 4) for a, b in q], k, 1, light) for q, k in ((p, t), (br, t * .6))] + [(q, k, 1, dark) for q, k in ((p, t), (br, t * .6))]
    return lines(c, P)
def chips(c, rng, n, dark, light, s=(5, 15), dens=None):
    """Crumbs: small lit wedges with a dark foot. They give the ground its grain without noise."""
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA')
    for _ in range(n):
        x, y = rng.uniform(0, M, 2); r = s[0] + (s[1] - s[0]) * rng.random() ** 2
        if dens is not None and rng.random() > dens[int(y), int(x)]: continue
        a = np.sort(rng.uniform(0, tau, 5)); p = np.stack([np.cos(a) * r, np.sin(a) * r * .65], 1) + (x, y); f = rng.random() < .6; g = tuple(int(v) for v in (light if f else dark))
        for ox in (-M, 0, M):
            for oy in (-M, 0, M):
                if -20 < x + ox < M + 20 and -20 < y + oy < M + 20:
                    if f: d.polygon([tuple(q) for q in p + (ox + r * .2, oy + r * .45)], fill=tuple(int(v) for v in dark) + (210,))
                    d.polygon([tuple(q) for q in p + (ox, oy)], fill=g + (235 if f else 150,))
    return np.asarray(im).astype(np.float32)
def save(name, c, size=(1024, 1024)):
    c = np.clip(c, 0, 255).astype(np.uint8); Image.fromarray(c).resize(size, Image.LANCZOS if c.shape[2] == 3 else Image.BOX).save(f'{OUT}/{name}.png')


# ---------------------------------------------------------------- soil and rock
def earth(rng, dark, body, light, beds=7, clod=.5, wave=60):
    """Layers with a wavy, clean border, each with its own tone, broken into flat clods."""
    wx = (fbm(rng, 6) - .5) * 150; wy = (fbm(rng, 6) - .5) * 150; b = (Y + (fbm(rng, 3, 3) - .5) * wave * 6 + (fbm(rng, 18, 12) - .5) * wave * .5) / M * beds; i = np.floor(b).astype(int); f = b - i; tone = rng.permutation(np.linspace(.28, .62, beds)).astype(np.float32)[i % beds]
    a, e, r, v = planes(rng, 11, 17, wx, wy); a2, e2, r2, v2 = planes(rng, 27, 40, wx, wy)
    t = tone + (a - .5) * .30 * clod + (a2 - .5) * .22 * clod + (v - .5) * .10; line = np.clip((.045 - f) / .012, 0, 1) * .16; t = t - line + np.clip(1 - np.abs(f - .065) / .02, 0, 1) * .10
    return ramp(t, dark, body, light), t
def GREEN_soil(rng):
    c, t = earth(rng, (74, 44, 30), (134, 87, 49), (190, 135, 80)); c = chips(c, rng, 2600, (76, 46, 30), (184, 132, 84)); c = roots(c, rng, 13, (62, 36, 26), (150, 104, 62), (214, 168, 112))
    G = ((70, 62, 66), (128, 116, 106), (196, 182, 160)); W = ((84, 62, 52), (152, 122, 92), (222, 192, 148)); tk = scatter(c, rng, 24, (46, 118), (G, W)); scatter(c, rng, 210, (10, 34), (G, W, G), taken=tk); return c
def rock(rng, cols, n=(5, 8), sub=(13, 19), warp=170, crack=16, dark=(30, 28, 36), light=None, gain=1., layers=0, small=.2, open_=1.):
    """Bed rock. Its joints open and close along their way, so the chunks do not look like paving."""
    wx = (fbm(rng, 5, octv=6, gain=.6) - .5) * warp; wy = (fbm(rng, 5, octv=6, gain=.6) - .5) * warp; wide = np.clip((fbm(rng, 7, octv=3) - .40) * 5, 0, 1) * open_; a, e, r, v = planes(rng, *n, wx, wy, 6); a2, e2, r2, v2 = planes(rng, *sub, wx * .7, wy * .7); a3, *_ = planes(rng, sub[0] * 3, sub[1] * 3, wx, wy)
    t = .44 + ((a - .5) * .62 + (a2 - .5) * .36 + (a3 - .5) * small * .6 + (v - .5) * .14) * gain
    if layers: b = (Y + wy * .8 + (fbm(rng, 3) - .5) * 130) / M * layers; i = np.floor(b).astype(int); f = b - i; t = t + rng.uniform(-.17, .17, layers)[i % layers] - np.clip((.10 - f) / .03, 0, 1) * .16 + np.clip(1 - np.abs(f - .14) / .035, 0, 1) * .13
    t = np.where((r < 5.5) & (a > .45), t + .17, t); t = np.where((r2 < 3.5) & (a2 > .55), t + .09, t); gap = np.clip((wide * (6 + v * 11) + .5 - e) / 2, 0, 1); t = np.where(e2 < 3.2, t - .12, t); lip = np.clip((wide * (6 + v * 11) + 11 - e) / 3, 0, 1) * (a > .55) * (1 - gap); t = t + lip * .15
    c = ramp(t, *cols); c = c + (A(*dark) - c) * (gap * .82)[..., None]; c = cracks(c, rng, crack, dark, light or tuple(q * .9 for q in cols[-1])); return c, a, e, v
def GREEN_rock(rng):
    c, a, e, v = rock(rng, ((66, 65, 80), (102, 98, 102), (146, 137, 125), (208, 196, 168)), dark=(42, 39, 50)); m = np.clip((fbm(rng, 5, octv=6) - .69) * 170, 0, 1) * (a > .42); g = ramp(fbm(rng, 60, octv=2) * .7 + (a - .5) * .7 + .1, (58, 70, 40), (104, 122, 56), (150, 164, 80)); c = c + (g - c) * (m * .75)[..., None]; return chips(c, rng, 700, (52, 50, 60), (190, 178, 154), (4, 11))
def DESERT_soil(rng):
    c, t = earth(rng, (150, 82, 46), (212, 142, 78), (252, 210, 140), 11, .34, 60); rip = (Y + (fbm(rng, 4) - .5) * 200) / M * 46; f = rip % 1; c = c * (1 - .11 * np.clip((.16 - f) / .04, 0, 1) + .06 * (np.abs(f - .24) < .06))[..., None]; c = chips(c, rng, 1700, (146, 86, 48), (248, 208, 142), (4, 12)); R = ((110, 54, 38), (184, 102, 62), (244, 174, 110)); Q = ((132, 82, 56), (206, 146, 94), (252, 218, 160)); tk = scatter(c, rng, 17, (34, 100), (R, Q)); scatter(c, rng, 170, (8, 28), (R, Q), taken=tk); return c
def DESERT_rock(rng): c, *_ = rock(rng, ((116, 54, 46), (162, 84, 56), (208, 124, 76), (250, 190, 122)), (3, 9), (9, 24), 150, 12, (74, 32, 32), layers=11, gain=.8); return chips(c, rng, 500, (98, 46, 40), (240, 180, 116), (4, 11))
def FROZEN_soil(rng):
    c, t = earth(rng, (66, 98, 146), (122, 160, 200), (206, 228, 244), 8, .7, 80); c = chips(c, rng, 1400, (76, 108, 154), (226, 240, 250), (4, 13)); c = cracks(c, rng, 16, (66, 104, 156), (230, 243, 252), (3, 8)); R = ((44, 54, 78), (92, 108, 136), (166, 184, 206)); I = ((92, 148, 194), (156, 206, 232), (238, 250, 255)); tk = scatter(c, rng, 22, (38, 110), (R, I, R)); scatter(c, rng, 150, (9, 30), (R, I), taken=tk); return c
def FROZEN_rock(rng):
    c, a, e, v = rock(rng, ((58, 78, 118), (90, 114, 154), (134, 162, 196), (208, 228, 244)), (4, 6), (11, 15), 130, 10, (40, 66, 112), open_=.55); q = np.abs(fbm(rng, 4, octv=5) - .5) * 100; k = np.clip((np.clip(fbm(rng, 3) - .50, 0, 1) * 13 - q) * 6, 0, 1); ice = ramp(a * .8 + .1, (92, 156, 204), (156, 212, 238), (238, 250, 255)); c = c + (ice - c) * (k * .9)[..., None]; return chips(c, rng, 500, (44, 56, 84), (206, 224, 240), (4, 11))
def VOLCANO_soil(rng):
    c, t = earth(rng, (44, 30, 36), (86, 60, 60), (138, 100, 90), 7, .7); c = chips(c, rng, 2600, (42, 28, 34), (146, 106, 94)); D = ((34, 28, 38), (74, 62, 70), (142, 122, 122)); R = ((66, 30, 32), (122, 60, 50), (190, 112, 84)); tk = scatter(c, rng, 28, (40, 112), (D, D, R)); scatter(c, rng, 220, (10, 32), (D, R), taken=tk); return c
def VOLCANO_rock(rng):
    c, a, e, v = rock(rng, ((46, 37, 50), (76, 64, 78), (110, 93, 101), (172, 146, 142)), (9, 4), (17, 13), 110, 4, (22, 16, 24), small=.16); w = np.clip((fbm(rng, 3, octv=3) - .54) * 7, 0, 1) * 17; c = mixin(c, (150, 44, 28), np.clip((w * 1.7 - e) / 2, 0, 1) * (w > 0)); c = mixin(c, (236, 92, 24), np.clip((w - e) / 2, 0, 1) * (w > 0)); return mixin(c, (255, 208, 92), np.clip((w * .5 - 1 - e) / 2, 0, 1))  # few glowing joints that taper off
BRICK = ((104, 42, 34), (176, 78, 52), (232, 142, 98)); CONC = ((82, 78, 82), (142, 136, 130), (208, 200, 184)); CONC2 = ((66, 64, 72), (116, 112, 112), (178, 172, 162))
def CITY_soil(rng):
    c, t = earth(rng, (58, 48, 46), (110, 92, 78), (166, 144, 118), 6, .6); c = chips(c, rng, 2600, (56, 46, 46), (172, 152, 128)); P = []
    for _ in range(9): p = walk(rng, *rng.uniform(0, M, 2), rng.uniform(0, tau), 12, 16, .13); P += [([(x + 4, y + 6) for x, y in p], 13, 13, (48, 38, 38)), (p, 11, 11, (112, 58, 38)), ([(x - 1, y - 2) for x, y in p], 3.5, 3.5, (206, 128, 84))]
    c = lines(c, P); tk = scatter(c, rng, 15, (52, 120), (CONC, CONC2)); 
    for _ in range(40):
        for _ in range(20):
            x, y = rng.uniform(0, M, 2)
            if all(math.hypot((x - a + 1024) % M - 1024, (y - b + 1024) % M - 1024) > q + 44 for a, b, q in tk): tk.append((x, y, 34)); s = rng.uniform(.8, 1); stone(c, rng, x, y, 46, BRICK, box=(76 * s * rng.choice([1, .6]), 36 * s), rot=rng.uniform(-1.2, 1.2)); break
    scatter(c, rng, 170, (9, 30), (CONC, CONC2, BRICK), taken=tk); return c
def CITY_rock(rng): c, *_ = rock(rng, ((66, 61, 70), (100, 94, 94), (142, 132, 124), (198, 186, 166)), dark=(44, 39, 48), gain=.9); tk = scatter(c, rng, 9, (44, 100), (CONC, CONC2)); return chips(c, rng, 700, (54, 50, 56), (186, 174, 156), (4, 11))
def pits(c, rng, n, r, dark, light):
    for _ in range(n):
        x, y = rng.uniform(0, M, 2); q = r[0] + (r[1] - r[0]) * rng.random() ** 2.5; R = int(q * 1.5) + 4; ix = np.arange(int(x) - R, int(x) + R); iy = np.arange(int(y) - R, int(y) + R); gx, gy = np.meshgrid(ix - x, iy - y); s = np.ix_(iy % M, ix % M); an = np.arctan2(gy, gx); d = np.hypot(gx, gy / .8) / q * (1 + .05 * np.sin(an * 5 + x) + .03 * np.sin(an * 11 + y)); side = (gx * -.62 + gy * -.78) / (np.hypot(gx, gy) + 1e-3); p = c[s]
        ed = 3 / q; inn = np.clip((1 - d) / ed, 0, 1); rim = np.clip((1.2 - d) / ed, 0, 1) * (1 - inn); p = mixin(p, light, rim * np.clip(side * 1.4 + .35, 0, 1) * .85); p = p * (1 - rim * np.clip(-side - .1, 0, 1) * .4)[..., None]; p = mixin(p, dark, inn * np.where(side * d > .18, .8, .32)); p = mixin(p, light, inn * (side * d < -.62) * .65); c[s] = p
    return c
def MOON_soil(rng):
    c, t = earth(rng, (98, 100, 118), (156, 157, 168), (216, 216, 220), 6, .4, 80); c = chips(c, rng, 1900, (98, 100, 116), (226, 226, 230), (4, 12)); c = pits(c, rng, 34, (20, 100), (82, 84, 104), (240, 240, 242)); G = ((74, 76, 94), (136, 138, 150), (222, 222, 226)); tk = scatter(c, rng, 18, (32, 96), (G,)); scatter(c, rng, 170, (8, 28), (G,), taken=tk); return c
def MOON_rock(rng): c, *_ = rock(rng, ((72, 75, 98), (110, 113, 132), (152, 154, 168), (216, 217, 224)), (5, 6), (12, 14), dark=(48, 50, 70)); c = pits(c, rng, 12, (18, 60), (56, 58, 80), (214, 215, 222)); return chips(c, rng, 600, (58, 60, 80), (206, 207, 216), (4, 11))
def ice(rng):
    wx = (fbm(rng, 4) - .5) * 160; wy = (fbm(rng, 4) - .5) * 160; a, e, r, v = planes(rng, 4, 5, wx, wy, 6); a2, e2, r2, v2 = planes(rng, 11, 13, wx, wy); t = .46 + (a - .5) * .62 + (a2 - .5) * .24 + (v - .5) * .12; t = np.where((r < 5) & (a > .4), t + .24, t); c = ramp(t, (44, 112, 176), (92, 172, 218), (160, 218, 240), (240, 252, 255)); c = mixin(c, (240, 252, 255), np.clip((5 - e) / 2, 0, 1) * .75); c = cracks(c, rng, 14, (236, 250, 255), (60, 130, 190), (3, 7)); 
    for _ in range(90): x, y = rng.uniform(0, M, 2); q = rng.uniform(4, 13); R = int(q) + 3; ix = np.arange(int(x) - R, int(x) + R); iy = np.arange(int(y) - R, int(y) + R); d = np.hypot(*np.meshgrid(ix - x, iy - y)); s = np.ix_(iy % M, ix % M); c[s] = mixin(c[s], (226, 246, 255), np.clip(1.5 - np.abs(d - q + 2) , 0, 1) * .8)
    return c


# ---------------------------------------------------------------- masonry
def brick(rng):
    """Dressed stone blocks in courses, chipped, with worn joints."""
    c = np.zeros((M, M, 3), np.float32) + A(100, 88, 80); c = c * (.85 + .3 * (fbm(rng, 90, octv=2) > .5))[..., None]; rows = 20; H = M / rows
    for j in range(rows):
        cut = (np.arange(11) + rng.uniform(-.22, .22, 11)) / 11 * M + rng.uniform(0, M)
        for i in range(11):
            x0, x1 = cut[i], cut[(i + 1) % 11] + (M if i == 10 else 0); w, h = x1 - x0 - 9, H - 9; X0, Y0 = x0 + 4.5, j * H + 4.5; ix = np.arange(int(X0) - 1, int(X0 + w) + 2); iy = np.arange(int(Y0) - 1, int(Y0 + h) + 2); gx, gy = np.meshgrid(ix - X0, iy - Y0); sx, sy = rng.uniform(0, 99, 2); n = value(rng, gx / 13 + 2, gy / 13 + 2, 64, 64); n2 = value(rng, gx / 44 + 2, gy / 44 + 2, 64, 64); wob = (n - .5) * 5
            ch = rng.uniform(6, 26, 4); d = np.minimum.reduce([gx + wob, w - gx + wob, gy + wob, h - gy + wob, (gx + gy - ch[0]) * .7, (w - gx + gy - ch[1]) * .7, (gx + h - gy - ch[2]) * .7, (w - gx + h - gy - ch[3]) * .7]); lit = np.minimum(gx, gy) < np.minimum(w - gx, h - gy); b = 11 + 5 * n2; tone = .5 + rng.uniform(-.15, .15); t = np.where(d > b, tone + (step(n2, 4) - .4) * .16, np.where(lit, tone + .27, tone - .24)); t = np.where((n > .84) & (d > b), t - .16, t); body = ramp(t, (78, 72, 78), (142, 136, 130), (206, 200, 184), (240, 234, 214)); body = body * (1 - np.clip((3 - d) / 1.5, 0, 1) * .4)[..., None]; s = np.ix_(iy % M, ix % M); al = np.clip(d + .5, 0, 1)[..., None]; c[s] = c[s] + (body - c[s]) * al
    return cracks(c, rng, 13, (64, 58, 60), (222, 214, 196), (3, 7), (4, 10))
def concrete(rng, c0, w, h, streaks=1.):
    gx, gy = X[:h, :w], Y[:h, :w]; n = fbm(rng, 7, octv=5)[:h, :w]; f = fbm(rng, 120, octv=2)[:h, :w]; run = fbm(rng, 46, 3, 4)[:h, :w]; t = step(n, 7) * .36 + .32 + (f > .66) * -.10 + (f < .30) * .06; c = ramp(t, *c0); return c * (1 - .24 * streaks * (run > .60) - .14 * streaks * (run > .68))[..., None]
def CITY_span(rng):
    c = concrete(rng, ((92, 86, 86), (150, 142, 132), (204, 196, 178)), M, M); n = fbm(rng, 5, octv=6); hole = np.clip((n - .63) * 160, 0, 1); inside = ramp(fbm(rng, 60, octv=3), (56, 48, 50), (112, 98, 88), (160, 142, 122)); c = c + (inside - c) * hole[..., None]; up = np.roll(n, (8, 6), (0, 1)); c = mixin(c, (48, 42, 46), np.clip((n - .63) * 160, 0, 1) * (up < .63)); dn = np.roll(n, (-7, -5), (0, 1)); c = mixin(c, (232, 222, 200), np.clip((.63 - n) * 160, 0, 1) * (up > .63) * .8); P = []
    for k in range(14):
        y = M * (k + .5) / 14; row = n[int(y)] > .645; i = 0
        while i < M:
            if row[i]:
                j = i
                while j < M and row[j]: j += 1
                if j - i > 40: P += [([(i, y + 5), (j, y + 5)], 11, 11, (44, 32, 32)), ([(i, y), (j, y)], 11, 11, (126, 62, 38)), ([(i, y - 2.5), (j, y - 2.5)], 3, 3, (218, 134, 84))]
                i = j
            i += 1
    c = lines(c, P); seam = lambda q, n: np.abs((q / M * n + .5) % 1 - .5) * M / n; s = np.minimum(seam(X, 4), seam(Y, 6)) ; c = np.where((s < 3.5)[..., None] & (hole < .5)[..., None], c * .52, c); l = np.minimum(seam(X - 6, 4), seam(Y - 6, 6)); c = np.where(((l < 2.6) & (s >= 3.5) & (hole < .5))[..., None], c * 1.18, c); bx, by = (X / M * 8 + .0) % 1 - .5, (Y / M * 12) % 1 - .5; d = np.hypot(bx * M / 8, by * M / 12); c = np.where((d < 12)[..., None], c * .42, c); c = np.where(((d >= 12) & (d < 16) & (by > 0))[..., None], c * 1.18, c); return cracks(c, rng, 12, (66, 58, 58), (216, 206, 188), (3, 7), (6, 14))
def CITY_house(rng):
    """8 bays x 10 floors, 64 x 48 game px each, and a cornice strip of 32 px below."""
    wall = concrete(rng, ((114, 100, 90), (172, 152, 130), (218, 200, 172)), M, M); n = fbm(rng, 5, octv=5); c = wall.copy()
    # plaster fallen off: courses of brick show
    by = Y / 26; bx = X / 60 + (np.floor(by) % 2) * .5; mort = ((by % 1) < .16) | ((bx % 1) < .07); hv = np.random.default_rng(3).random((80, 40))[np.floor(by).astype(int) % 80, np.floor(bx).astype(int) % 35 % 40]; bk = ramp(.3 + hv * .45 + ((by % 1) < .3) * .16, *BRICK); bk = np.where(mort[..., None], A(94, 82, 76), bk); hole = n > .615; c = np.where(hole[..., None], bk, c); c = np.where((hole & (np.roll(n, (7, 6), (0, 1)) <= .615))[..., None], c * .5, c); c = np.where((~hole & (np.roll(n, (6, 5), (0, 1)) > .615))[..., None], c * 1.2, c)
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); q = lambda x0, y0, x1, y1, f: d.rectangle((x0, y0, x1 - 1, y1 - 1), fill=f)
    for j in range(10):
        y = j * 192; q(0, y + 172, M, y + 192, (150, 138, 122)); q(0, y + 172, M, y + 177, (216, 204, 180)); q(0, y + 187, M, y + 192, (86, 76, 72)); q(0, y, M, y + 9, (104, 90, 82))
        for i in range(8):
            x = i * 256; r = rng.random(6); a, b, t, u = x + 58, x + 206, y + 38, y + 142
            q(a - 9, t - 9, b + 9, u + 7, (196, 180, 154)); q(a - 9, t - 9, b + 9, t - 5, (230, 216, 188)); q(b, t, b + 9, u, (128, 112, 100)); q(a - 16, u + 5, b + 16, u + 16, (206, 194, 170)); q(a - 16, u + 13, b + 16, u + 17, (100, 88, 80)); q(a - 12, u + 17, b + 12, u + 24, (112, 98, 88)); q(a, t, b, u, (34, 32, 42))
            if r[0] < .3:  # burnt out
                q(a, u - 26, b, u, (62, 50, 48)); q(a, t, a + 12, u, (22, 20, 28)); q(a, t, b, t + 14, (20, 18, 26))
                for k in range(5): z = a + 8 + k * 26 + rng.uniform(-6, 6); g = rng.uniform(10, 26); d.polygon([(z, u), (z + 6, u - g), (z + 20, u - g * .8), (z + 28, u)], fill=(116, 98, 86)); d.line([(z + 6, u - g), (z + 20, u - g * .8)], fill=(190, 168, 142), width=3)
                zs = np.linspace(a - 6, b + 6, 9); d.polygon([(a - 6, t - 9)] + [(z + rng.uniform(-6, 6), t - 12 - 17 * math.sin((k + .5) / 9 * math.pi) * rng.uniform(.5, 1.1)) for k, z in enumerate(zs)] + [(b + 6, t - 9)], fill=(92, 80, 76))  # soot over the opening
            else:
                lamp = r[0] > .93; g0, g1 = ((206, 130, 58), (252, 204, 116)) if lamp else ((62, 84, 104), (126, 160, 180)); q(a, t, b, u, g0); q(a, t, b, t + 12, tuple(int(v * .6) for v in g0))
                for k in range(2): z = a + 20 + k * 74; d.polygon([(z + 34, t + 12), (z + 54, t + 12), (z + 14, u), (z - 6, u)], fill=g1)
                if r[1] < .35: z = a + (6 if r[2] < .5 else 80); m = (z + 30, (t + u) / 2 + 10); an = np.arange(11) / 11 * tau; d.polygon([(m[0] + math.cos(k) * 30 * g, m[1] + math.sin(k) * 38 * g) for k, g in zip(an, rng.uniform(.45, 1, 11))], fill=(24, 24, 34))
                for z in (a, (a + b) // 2 - 4, b - 7): q(z, t, z + 8, u, (92, 82, 76)); q(z, t, z + 3, u, (168, 152, 132))
                q(a, t + 34, b, t + 41, (92, 82, 76)); q(a, t + 34, b, t + 37, (168, 152, 132)); q(a, t, b, t + 7, (52, 46, 50))
                if .35 < r[1] < .5:
                    for k in range(3): z = t + 14 + k * 34; o = rng.uniform(-9, 9); d.polygon([(a - 8, z + o), (b + 8, z - o), (b + 8, z - o + 20), (a - 8, z + o + 20)], fill=(138, 94, 58)); d.line([(a - 8, z + o), (b + 8, z - o)], fill=(208, 158, 104), width=4); d.line([(a - 8, z + o + 20), (b + 8, z - o + 20)], fill=(70, 46, 36), width=4)
            if r[3] < .24:  # balcony
                q(x + 34, u + 2, x + 226, u + 18, (178, 166, 146)); q(x + 34, u + 2, x + 226, u + 6, (228, 216, 192)); q(x + 34, u + 16, x + 226, u + 26, (74, 64, 62)); q(x + 38, u - 44, x + 222, u - 38, (70, 62, 66)); q(x + 38, u - 44, x + 222, u - 42, (158, 146, 134))
                for k in range(12): z = x + 40 + k * 16; q(z, u - 40, z + 5, u + 2, (70, 62, 66))
    for y0, h, f in ((1920, 48, (188, 174, 150)), (1968, 28, (148, 132, 116)), (1996, 52, (166, 148, 128))): q(0, y0, M, y0 + h, f); q(0, y0, M, y0 + 6, tuple(min(255, int(v * 1.24)) for v in f)); q(0, y0 + h - 7, M, y0 + h, tuple(int(v * .55) for v in f))
    c = np.asarray(im).astype(np.float32); f = fbm(rng, 130, octv=2); return cracks(c * (.96 + .06 * (f > .5) - .10 * (f > .7))[..., None], rng, 9, (70, 58, 56), (226, 210, 182), (3, 6), (5, 12))


# ---------------------------------------------------------------- strips: 512 x 48 game px, 16 of them above the surface, at 8 px per game px
CW, CH, U = 4096, 384, 8; G0 = 16 * U
cY, cX = np.mgrid[0:CH, 0:CW].astype(np.float32) + .5
n1 = lambda rng, f, o=4: fbm(rng, f, 2, o, X=np.arange(CW, dtype=np.float32)[None] + .5, Y=np.zeros((1, CW), np.float32), w=CW, h=CH)[0]
class Strip:
    def __init__(s): s.c = np.zeros((CH, CW, 3), np.float32); s.a = np.zeros((CH, CW), np.float32)
    def over(s, col, al):
        o = al + s.a * (1 - al); w = np.where(o > 0, al / np.maximum(o, 1e-4), 0)[..., None]; s.c = s.c * (1 - w) + np.asarray(col, np.float32) * w; s.a = o
    def draw(s, f):
        im = Image.new('RGBA', (CW + 800, CH)); d = ImageDraw.Draw(im); f(lambda p, col: [d.polygon([(x + 400 + o, y) for x, y in p], fill=tuple(int(max(0, min(255, v))) for v in col) + (255,)) for o in (-CW, 0, CW) if max(x for x, _ in p) + o > -400 and min(x for x, _ in p) + o < CW + 400]); q = np.asarray(im).astype(np.float32)[:, 400:400 + CW]; s.over(q[..., :3], q[..., 3] / 255)
    def out(s, name): im = np.concatenate([s.c, s.a[..., None] * 255], -1); save(name, im, (2048, 192))
    def band(s, top, bot, colf):
        al = np.clip(np.minimum(cY - top[None], bot[None] - cY) + .5, 0, 1); s.over(colf(np.clip((cY - top[None]) / (bot - top)[None], 0, 1), cY - top[None], bot[None] - cY), al)
def blade(put, rng, x, y, h, w, lean, col, dark=.5):
    """One blade: a bent wedge, dark at the foot, body, bright tip and a lit left edge."""
    f = lambda t: (x + lean * h * t ** 1.7, y - h * (t - .12 * abs(lean) * t * t)); half = lambda t: w * (1 - t) ** .75 * .5; seg = np.linspace(0, 1, 8); L0 = [(f(t)[0] - half(t), f(t)[1]) for t in seg]; R0 = [(f(t)[0] + half(t), f(t)[1]) for t in seg]
    for a, b, k in ((0, 3, dark), (2, 5, .8), (4, 7, 1.12)): put(L0[a:b + 1] + R0[a:b + 1][::-1], tuple(v * k for v in col))
    put([L0[2], L0[4], L0[6], f(.8), (f(.5)[0] - half(.5) * .3, f(.5)[1])], tuple(v * 1.32 + 10 for v in col))
def bits(put, rng, n, y, r, cols):
    """Loose stones: a contour, a lit top plane and a dark side."""
    for _ in range(n):
        s = (r[0] + (r[1] - r[0]) * rng.random() ** 2.2) * U; x = rng.uniform(0, CW); y0 = G0 + rng.uniform(*y) * U; k = cols[rng.integers(0, len(cols))]; a = (np.arange(7) + rng.uniform(-.3, .3, 7)) / 7 * tau; p = np.stack([np.cos(a) * s, np.sin(a) * s * .72], 1) * rng.uniform(.85, 1.1, (7, 1)); put([(x + u * 1.16 + 1, y0 + v * 1.16 + 2) for u, v in p], tuple(v * .55 for v in k[0])); put([(x + u, y0 + v) for u, v in p], k[1]); m = (-s * .1, s * .05)
        for i in range(7):
            nrm = math.cos((a[i] + a[(i + 1) % 7]) / 2 if i < 6 else a[6] + .4) * L[0] + math.sin((a[i] + a[(i + 1) % 7]) / 2 if i < 6 else a[6] + .4) * L[1]; put([(x + p[i][0], y0 + p[i][1]), (x + p[(i + 1) % 7][0], y0 + p[(i + 1) % 7][1]), (x + m[0], y0 + m[1])], k[2] if nrm > .3 else k[0] if nrm < -.3 else k[1])
def cap_GREEN_VALLEY(rng):
    s = Strip(); low = n1(rng, 20, 3); bot = G0 + (10 + 9 * low) * U
    s.band(np.full(CW, G0 - 1. * U), bot, lambda v, a, b: np.where((b < 14)[..., None], A(44, 40, 22), ramp(1 - v, (46, 62, 24), (62, 96, 30))))
    C = ((66, 122, 30), (88, 150, 36), (116, 176, 44), (150, 198, 58)); tuft = lambda k: rng.choice(np.linspace(0, CW, k, endpoint=False)) + rng.normal(0, 26)
    def hang(put):  # blades that fall over the edge, longest first
        for q in range(620): x = rng.uniform(0, CW); h = (5 + 14 * low[int(x) % CW] * rng.random() + 3 * rng.random()) * U; blade(put, rng, x, G0 + rng.uniform(1, 5) * U, -h, rng.uniform(1.7, 2.8) * U, rng.normal(0, .3), C[rng.integers(0, 2 + (q > 350))], .62)
        for q in range(430): x = rng.uniform(0, CW); blade(put, rng, x, G0 + rng.uniform(-1, 2) * U, -rng.uniform(4, 9) * U, rng.uniform(1.6, 2.5) * U, rng.normal(0, .45), C[rng.integers(1, 4)], .7)
    def up(put):
        for q in range(520): blade(put, rng, rng.uniform(0, CW), G0 + rng.uniform(0, 2) * U, rng.uniform(5, 11) * U, rng.uniform(1.5, 2.4) * U, rng.normal(.05, .35), tuple(v * .72 for v in C[rng.integers(0, 3)]))
        for q in range(560): blade(put, rng, tuft(64), G0 + rng.uniform(1, 4) * U, rng.uniform(6, 14.5) * U, rng.uniform(1.6, 2.7) * U, rng.normal(.05, .42), C[rng.integers(0, 4)])
        for q in range(420): blade(put, rng, rng.uniform(0, CW), G0 + rng.uniform(3, 7) * U, rng.uniform(4, 9) * U, rng.uniform(1.6, 2.4) * U, rng.normal(0, .5), C[rng.integers(1, 4)], .6)
        for q in range(17):
            x = rng.uniform(0, CW); y = G0 - rng.uniform(4, 9) * U; col = (250, 246, 232) if q % 3 else (252, 206, 60); put([(x - 3, G0), (x + 3, G0), (x + 2, y), (x - 2, y)], (74, 120, 34))
            for k in range(5): a = k / 5 * tau + .3; put([(x, y), (x + math.cos(a - .5) * 13, y + math.sin(a - .5) * 11), (x + math.cos(a) * 19, y + math.sin(a) * 15), (x + math.cos(a + .5) * 13, y + math.sin(a + .5) * 11)], tuple(v * (.84 if math.sin(a) > .3 else 1) for v in col))
            put([(x - 5, y - 4), (x + 5, y - 4), (x + 5, y + 5), (x - 5, y + 5)], (226, 150, 30))
    s.draw(hang); s.draw(up); s.out('cap-GREEN_VALLEY')
def cap_FROZEN_MOUNTAIN(rng):
    s = Strip(); top = G0 - (3 + 5 * n1(rng, 7, 3)) * U; u = np.arange(CW) / CW; nn = 46; k = np.floor(u * nn).astype(int); f = u * nn - k; ln = rng.random(nn); lob = np.sqrt(np.clip(1 - (2 * f - 1) ** 2, 0, 1)); bot = G0 + (4 + (3 + 12 * ln[k] ** 1.6) * lob) * U
    def icicles(put):
        for q in range(66): x = rng.uniform(0, CW); y = G0 + 5 * U; h = rng.uniform(9, 25) * U; w = rng.uniform(1.6, 3) * U; put([(x - w / 2 - 4, y), (x + w / 2 + 4, y), (x + 2, y + h + 6)], (62, 118, 172)); put([(x - w / 2, y), (x + w / 2, y), (x, y + h)], (134, 194, 230)); put([(x - w / 2 + 2, y), (x - w * .05, y), (x - 1, y + h * .82)], (236, 250, 255))
    s.band(np.full(CW, G0 * 1.), G0 + (12 + 7 * n1(rng, 34, 3)) * U, lambda v, a, b: np.where((b < 10)[..., None], A(66, 112, 162), ramp(1 - v, (92, 144, 190), (150, 196, 226)))); s.draw(icicles)
    sh = n1(rng, 26, 3) * 2.4 * U; s.band(top, bot + 8, lambda v, a, b: np.where((b < 9)[..., None], A(84, 124, 176), np.where((b < 9 + 3.4 * U + sh)[..., None], A(172, 200, 230), np.where((a < 1.1 * U)[..., None], A(255, 255, 255), A(236, 243, 250)))))
    def spark(put):
        for q in range(70): x = rng.uniform(0, CW); y = G0 + rng.uniform(-1, 6) * U; r = rng.uniform(4, 9); put([(x - r, y), (x, y - r), (x + r, y), (x, y + r)], (255, 255, 255) if q % 2 else (196, 216, 240))
    s.draw(spark); s.a *= (cY < np.maximum(bot, G0 + 40 * U)[None] + 9); s.out('cap-FROZEN_MOUNTAIN')
def cap_DESERT_WAR(rng):
    s = Strip(); top = G0 - (1 + 3 * n1(rng, 6, 3)) * U; bot = G0 + (9 + 13 * n1(rng, 15, 4)) * U; wob = (n1(rng, 9, 3) - .5) * 6 * U
    def col(v, a, b): rp = ((a + wob[None]) / (3.1 * U)) % 1; c = np.where((rp < .22)[..., None], A(214, 150, 84), A(238, 184, 112)); c = np.where((a < 1.5 * U)[..., None], A(255, 226, 160), c); c = np.where((b < 2.6 * U)[..., None], A(196, 128, 72), c); return np.where((b < 8)[..., None], A(118, 66, 42), c)
    s.band(top, bot, col); K = (((108, 56, 40), (176, 98, 60), (244, 180, 116)), ((132, 86, 58), (204, 146, 96), (252, 220, 164)))
    def f(put):
        bits(put, rng, 70, (-1, 4), (.8, 3.6), K)
        for q in range(26):
            x = rng.uniform(0, CW)
            for k in range(11): blade(put, rng, x + rng.normal(0, 9), G0 + 1 * U, rng.uniform(5, 13) * U, 1.4 * U, rng.normal(0, .6), ((168, 138, 62), (204, 172, 84), (134, 112, 54))[k % 3])
    s.draw(f); s.out('cap-DESERT_WAR')
def cap_VOLCANO_ISLAND(rng):
    s = Strip(); top = G0 - (1 + 4 * n1(rng, 24, 4)) * U; bot = G0 + (9 + 13 * n1(rng, 19, 5)) * U; cut = np.sort(rng.uniform(0, CW, 58)); ed = np.min(np.abs((cX[0][:, None] - cut[None] + CW / 2) % CW - CW / 2), 1); idx = np.searchsorted(cut, cX[0]) % 58; tone = rng.uniform(-.16, .16, 58)[idx]
    def col(v, a, b):
        e = ed[None] + (value(rng, cX / 32, cY / 32, 128, 12) - .5) * 24; c = ramp(np.where(a < 1.8 * U, .92, np.where(v < .5, .5, .3)) + tone[None], (40, 31, 40), (82, 68, 76), (158, 134, 132)); c = np.where((e < 5.5)[..., None], A(26, 18, 26), c); return np.where((b < 8)[..., None], A(24, 17, 24), c)
    def veins(put):  # a few glowing cracks that run down and taper off
        for q in range(9):
            x = (q + rng.uniform(.1, .8)) / 9 * CW; y = G0 + 1.2 * U; n = 7; pts = [(x, y)]; lean = rng.choice([-1, 1]) * rng.uniform(.4, 1.5)
            for k in range(n): pts.append((pts[-1][0] + (lean + rng.uniform(-1.3, 1.3)) * 1.6 * U, pts[-1][1] + rng.uniform(.9, 2) * U))
            for w, c in ((2.6, (120, 36, 26)), (1.7, (238, 96, 26)), (.75, (255, 212, 100))): put([(p[0] - w * U / 2 * (1 - k / n), p[1]) for k, p in enumerate(pts)] + [(p[0] + w * U / 2 * (1 - k / n), p[1]) for k, p in enumerate(pts)][::-1], c)
    s.band(top, bot, col); s.draw(veins); D = ((36, 29, 38), (76, 63, 70), (152, 130, 128)); R = ((62, 30, 32), (112, 56, 48), (182, 108, 82)); s.draw(lambda put: bits(put, rng, 130, (-2, 6), (1, 4.6), (D, D, R))); s.out('cap-VOLCANO_ISLAND')
def cap_MOON_BASE(rng):
    s = Strip(); top = G0 - (1 + 2.6 * n1(rng, 10, 3)) * U; bot = G0 + (8 + 13 * n1(rng, 16, 4)) * U; w = (n1(rng, 12, 3) - .5) * 4 * U
    def col(v, a, b): c = np.where((a + w[None] < 5.5 * U)[..., None], A(206, 207, 214), A(170, 172, 184)); c = np.where((a < 1.4 * U)[..., None], A(246, 246, 248), c); c = np.where((b < 2.6 * U)[..., None], A(126, 128, 146), c); return np.where((b < 8)[..., None], A(68, 70, 92), c)
    s.band(top, bot, col); K = ((76, 78, 98), (144, 146, 158), (236, 236, 240))
    def f(put):
        for q in range(34):  # small craters seen from the side: a dark dish with a bright far lip
            x = rng.uniform(0, CW); y = G0 + rng.uniform(2.5, 7) * U; r = rng.uniform(1.5, 5) * U; el = lambda k, dy, z: [(x + math.cos(t) * r * k, y + dy + math.sin(t) * r * k * z) for t in np.linspace(0, tau, 22)]; put(el(1.22, 2, .4), (240, 240, 244)); put(el(1, 0, .34), (92, 94, 114)); put(el(.72, r * .09, .2), (140, 142, 156))
        bits(put, rng, 100, (-1, 5), (.7, 4), (K,))
    s.draw(f); s.out('cap-MOON_BASE')
def cap_DESTROYED_CITY(rng):
    s = Strip(); bot = G0 + (11 + 9 * n1(rng, 30, 4)) * U
    s.band(np.full(CW, G0 * 1.), bot, lambda v, a, b: np.where((b < 8)[..., None], A(46, 38, 40), A(112, 98, 86))); GR = (((70, 62, 62), (126, 114, 104), (190, 178, 160)), ((60, 54, 56), (104, 94, 90), (164, 150, 136)), BRICK)
    s.draw(lambda put: bits(put, rng, 420, (7, 16), (.8, 2.6), GR)); s.a *= cY < bot[None] + 10
    def f(put):
        x = 0; T = -.6 * U
        while x < CW:
            w = rng.uniform(26, 92) * U; w = CW - x if CW - x - w < 26 * U else w; kerb = rng.random() < .2; b = (164, 156, 144) if kerb else (78, 78, 88); g = .9 * U; t0, t1 = rng.uniform(-.9, .9, 2) * U; x0, x1 = x + g / 2, x + w - g / 2; n = max(3, int(w / 60)); top = [(x0 + (x1 - x0) * i / n, G0 + T + t0 + (t1 - t0) * i / n + (0 if 0 < i < n else 4)) for i in range(n + 1)]; low = [(p[0] + (rng.uniform(-9, 9) if 0 < i < n else 0), p[1] + (8.6 + rng.uniform(-.9, .9)) * U) for i, p in enumerate(top)]; at = lambda k: [(p[0], p[1] + k * U) for p in top]
            put([(p[0], p[1] - 3) for p in top] + [(p[0], p[1] + 5) for p in low[::-1]], tuple(v * .42 for v in b)); put(top + low[::-1], b); put(at(5.4) + low[::-1], tuple(v * .72 for v in b)); put(top + at(1.5)[::-1], tuple(v * 1.62 + 8 for v in b))
            if not kerb and rng.random() < .5 and w > 40 * U: a = top[0][0] + w * .25; put([(a, G0 + T), (a + 16 * U, G0 + T), (a + 15.4 * U, G0 + T + 1.7 * U), (a + .6 * U, G0 + T + 1.7 * U)], (240, 186, 62))
            for _ in range(int(w / 40)): a = rng.uniform(x0 + 20, x1 - 20); c = G0 + rng.uniform(2.4, 6.8) * U; r = rng.uniform(4, 9); put([(a - r, c), (a, c - r * .7), (a + r, c), (a, c + r * .7)], tuple(v * rng.choice([.62, 1.35]) for v in b))
            if rng.random() < .55: a = rng.uniform(x0 + w * .2, x1 - w * .2); y = G0 + T; put([(a, y), (a + 14, y), (a + 2, y + 2.6 * U), (a + 15, y + 5 * U), (a + 6, y + 8 * U), (a + 1, y + 5 * U), (a - 10, y + 2.6 * U)], tuple(v * .34 for v in b))
            x += w
        bits(put, rng, 95, (-1.8, .2), (.7, 3.2), GR)
    s.draw(f); s.out('cap-DESTROYED_CITY')


TILES = 'GREEN_soil GREEN_rock DESERT_soil DESERT_rock FROZEN_soil FROZEN_rock VOLCANO_soil VOLCANO_rock CITY_soil CITY_rock CITY_span CITY_house MOON_soil MOON_rock brick ice'.split(); CAPS = 'GREEN_VALLEY DESERT_WAR FROZEN_MOUNTAIN VOLCANO_ISLAND DESTROYED_CITY MOON_BASE'.split()
if __name__ == '__main__':
    for q in (TILES + CAPS if NAMES == 'all' else NAMES.split(',')):
        rng = np.random.default_rng(sum(map(ord, q)) * 13)
        if q in CAPS: globals()['cap_' + q](rng)
        else:
            c = globals()[q](rng)
            if q.endswith('_rock'):  # bed rock stays calmer than the ground above it, so tanks and buttons stand out
                k = c.mean((0, 1)); hot = (c[..., 0] > 140) & (c[..., 0] - c[..., 2] > 95) & (q == 'VOLCANO_rock'); c = np.where(hot[..., None], c, k + (c - k) * .62)
            save('tile-' + q, c)
        print('done', q, flush=True)
