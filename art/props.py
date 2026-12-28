"""Scenery that stands on the ground, drawn as 2D illustration: no renderer, only numpy and PIL.
Usage: python props.py OUT all|NAME[,NAME-1...]     PNG at PX pixels per game pixel (PROP_SCALE in textures.ts); pack_08.py turns them into webp.
Every object is put together from parts. A part knows its outline (signed distance, so edges are exact) and which way its surface
looks; the light falls from the upper left in three tones with narrow borders, like a painter lays them, and each part gets a
contour in its own darker colour and throws a small shadow on what is behind it. Units are game px, y goes up from the ground."""
import sys, os, zlib
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw

PX, SS = 6, 2
S = PX * SS
# game px of each picture (width, height) and the number of variants
SIZES = dict(tree=(104, 112, 3), pine=(70, 116, 3), bush=(56, 32, 3), rock=(64, 40, 3), sandrock=(66, 44, 3), icerock=(62, 46, 3), lavarock=(62, 44, 3), moonrock=(64, 36, 3),
             cactus=(56, 72, 3), bones=(66, 40, 2), deadtree=(84, 92, 3), lamp=(52, 88, 2), wreck=(88, 40, 2), rubble=(80, 48, 3), dome=(112, 62, 2), dish=(66, 72, 1), pod=(62, 40, 3),
             sandbag=(64, 28, 2), crates=(56, 36, 2), trap=(48, 34, 2), banner=(14, 80, 1), cloth=(56, 100 / 3, 1))
L = np.array((-.56, .62, .55)); L /= np.linalg.norm(L)
hx = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
mixc = lambda a, b, t: a + (b - a) * t
step = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def lattice(seed): return np.random.default_rng(seed).random((128, 128))
def noise(x, y, f, seed=0, o=4, g=.5):
    """Fractal value noise, 0..1."""
    r = t = 0; a = 1
    for i in range(o):
        G = lattice(seed * 31 + i); u, v = x * f + 40 + i * 7.3, y * f + 40 + i * 3.1; i0, j0 = np.floor(u).astype(int), np.floor(v).astype(int); p, q = u - i0, v - j0; p, q = p * p * (3 - 2 * p), q * q * (3 - 2 * q); k = lambda a, b: G[(j0 + b) & 127, (i0 + a) & 127]
        r = r + a * ((k(0, 0) * (1 - p) + k(1, 0) * p) * (1 - q) + (k(0, 1) * (1 - p) + k(1, 1) * p) * q); t += a; a *= g; f *= 2.03
    return r / t


# ------------------------------------------------------------------ outlines: each gives (box, f), f(x, y) -> distance inside, normal x, normal y
def flat(d, dx, dy, bev):
    """A plate that faces us, with a bevelled rim."""
    k = np.clip(1 - d / bev, 0, 1) * .85 if bev else 0; return d, dx * k, dy * k
def poly(pts, bev=.5):
    P = np.array(pts, float); Q = np.roll(P, -1, 0)
    def f(x, y):
        best = np.full(x.shape, 1e9); nx = np.zeros_like(best); ny = nx.copy(); inside = np.zeros(x.shape, bool)
        for (ax, ay), (bx, by) in zip(P, Q):
            ex, ey = bx - ax, by - ay; t = np.clip(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey + 1e-9), 0, 1); vx, vy = x - ax - ex * t, y - ay - ey * t; d = np.hypot(vx, vy); m = d < best; best = np.where(m, d, best); nx = np.where(m, vx, nx); ny = np.where(m, vy, ny)
            inside ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay + 1e-12) + ax)
        n = np.maximum(best, 1e-6); s = np.where(inside, 1, -1); return flat(best * s, -nx / n * s, -ny / n * s, bev)
    return (*P.min(0), *P.max(0)), f
def box(x0, y0, x1, y1, r=.6, bev=.6, a=0.0):
    cx, cy, w, h = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2; c, s = np.cos(a), np.sin(a); R = abs(w * c) + abs(h * s), abs(w * s) + abs(h * c)
    def f(x, y):
        u, v = (x - cx) * c + (y - cy) * s, -(x - cx) * s + (y - cy) * c; p, q = np.abs(u) - w + r, np.abs(v) - h + r; d = r - np.hypot(np.maximum(p, 0), np.maximum(q, 0)) - np.minimum(np.maximum(p, q), 0); m = p > q; nx, ny = np.sign(u) * m, np.sign(v) * ~m; D, a1, b1 = flat(d, nx, ny, bev); return D, a1 * c - b1 * s, a1 * s + b1 * c
    return (cx - R[0], cy - R[1], cx + R[0], cy + R[1]), f
def ball(cx, cy, rx, ry=None, a=0.0, full=.95):
    ry = ry or rx; c, s = np.cos(a), np.sin(a); R = max(rx, ry)
    def f(x, y): u, v = ((x - cx) * c + (y - cy) * s) / rx, (-(x - cx) * s + (y - cy) * c) / ry; r = np.hypot(u, v); return (1 - r) * min(rx, ry), (u * c - v * s) * full, (u * s + v * c) * full
    return (cx - R, cy - R, cx + R, cy + R), f
def limb(pts, rad):
    """A round branch, pipe or bone through several points."""
    P = np.array(pts, float); r = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(rad)), rad); m = r.max()
    def f(x, y):
        d = np.full(x.shape, -1e9); nx = np.zeros_like(d); ny = nx.copy()
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]; e = b - a; t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e + 1e-9), 0, 1); vx, vy = x - a[0] - e[0] * t, y - a[1] - e[1] * t; R = r[i] + (r[i + 1] - r[i]) * t; q = R - np.hypot(vx, vy); k = q > d; d = np.where(k, q, d); nx = np.where(k, vx / R, nx); ny = np.where(k, vy / R, ny)
        return d, nx, ny
    return (*(P.min(0) - m), *(P.max(0) + m)), f
def boulder(cx, y0, w, h, seed, n=22, flatten=.62):
    """A broken stone: the convex body between random planes, so every face is one clean tone."""
    r = np.random.default_rng(seed); cy = y0 + h * .46; pl = []
    for i in range(n): a = i * 2.39996 + r.uniform(-.4, .4); z = 1 - (i + .5) / n * .98; q = np.sqrt(max(0, 1 - z * z)); v = np.array((np.cos(a) * q, np.sin(a) * q, z)) + r.normal(0, .10, 3); v /= np.linalg.norm(v); pl.append((*v, r.uniform(.80, 1.0)))
    for a in np.linspace(0, 6.283, 9)[:-1] + r.uniform(0, .7): pl.append((np.cos(a), np.sin(a), .10, r.uniform(.86, 1.0)))
    def f(x, y):
        u, v = (x - cx) / (w / 2), (y - cy) / (h * .54); Z = np.full(x.shape, 1e9); d = Z.copy(); nx = np.zeros_like(Z); ny = nx.copy(); s = Z.copy()
        for a, b, c, k in pl: z = (k - a * u - b * v) / max(c, .02) * flatten; m = z < Z; s = np.where(m, Z - z, np.minimum(s, z - Z)); Z = np.where(m, z, Z); nx = np.where(m, a, nx); ny = np.where(m, b, ny); d = np.minimum(d, (k - a * u - b * v + c * .0) / np.hypot(a, b).clip(.25))
        f.ridge = s * min(w, h) * .5; return np.minimum(d * min(w, h) / 2, y - y0 + 1), nx, ny
    return (cx - w * .62, y0 - 1, cx + w * .62, y0 + h * 1.12), f


class Pic:
    def __init__(p, w, h): p.w, p.h = w, h; p.W, p.H = round(w * S), round(h * S); p.rgb = np.zeros((p.H, p.W, 3)); p.a = np.zeros((p.H, p.W))
    def win(p, b, m=2.0):
        x0, x1 = max(0, int((b[0] - m + p.w / 2) * S)), min(p.W, int((b[2] + m + p.w / 2) * S) + 1); y0, y1 = max(0, int((p.h - b[3] - m) * S)), min(p.H, int((p.h - b[1] + m) * S) + 1); x1, y1 = max(x0, x1), max(y0, y1); y, x = np.mgrid[y0:y1, x0:x1]; return (slice(y0, y1), slice(x0, x1)), (x + .5) / S - p.w / 2, p.h - (y + .5) / S
    def part(p, shape, col, tex=None, line=.42, edge=.62, shade=1.4, spec=0.0, seed=0, grain=.10, soft=.10, lift=0.0, glow=None, cut=None):
        """col: colour or f(x, y) -> colours. tex(x, y, nx, ny) -> change of brightness. shade: length of the shadow on what is behind. glow: colour that shines by itself."""
        b, f = shape; W, x, y = p.win(b, 2 + shade)
        if not x.size: return
        if shade:
            d, _, _ = f(x - shade * .55, y + shade * .8); p.rgb[W] *= (1 - .42 * step(d, -.5, shade * .6))[..., None] * (1, 1, 1) + (.42 * step(d, -.5, shade * .6))[..., None] * np.array((.02, .04, .09))
        d, nx, ny = f(x, y)
        if cut is not None: d = np.minimum(d, cut(x, y))
        if d.max() <= 0: return
        c = np.broadcast_to(col(x, y) if callable(col) else (hx(col) if isinstance(col, str) else col), (*d.shape, 3)).astype(float); nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1)); g = noise(x, y, .55, seed + 3, 4) - .5
        k = nx * L[0] + ny * L[1] + nz * L[2] + g * grain * 1.6 + lift
        if tex is not None: k = k + tex(x, y, nx, ny)
        # three tones with narrow borders, and a little of the smooth light so large faces are not empty
        tone = .40 + .33 * step(k, .20 - soft, .20 + soft) + .27 * step(k, .56 - soft, .56 + soft) + .16 * step(k, .84 - soft * .6, .84 + soft * .6); tone = tone * .74 + (.42 + .62 * np.clip(k, 0, 1.1)) * .26
        cool, warm = np.array((.80, .92, 1.16)), np.array((1.06, 1.0, .90)); c = c * tone[..., None] * mixc(cool, warm, step(tone, .45, 1.0)[..., None])
        if hasattr(f, 'ridge'): q = (1 - step(f.ridge, .0, .34)) * step(d, .3, .8); up = step(k, .35, .75); c = c * (1 + q * (.30 * up - .20 * (1 - up)))[..., None]
        if spec: c = c + (np.clip(k - .9, 0, 1)[..., None] * 6 * spec * 255).clip(0, 120)
        rim = 1 - step(d, line * .55, line * 1.3) if line else 0; lit = step(nx * L[0] + ny * L[1], .1, .5)
        if line: c = c * (1 - rim * edge * (1 - .25 * lit))[..., None]
        # light catches the inside of the edge that looks up to the sun
        hl = step(d, line * 1.1, line * 1.5) * (1 - step(d, line * 1.9, line * 2.7)) * lit if line else 0; c = c + (255 - c) * np.asarray(hl * .20)[..., None]
        if glow is not None: c = np.maximum(c, hx(glow) if isinstance(glow, str) else glow)
        A = np.clip(d * S + .5, 0, 1); o = p.a[W]; na = A + o * (1 - A); p.rgb[W] = np.where(na[..., None] > 0, (np.clip(c, 0, 255) * A[..., None] + p.rgb[W] * (o * (1 - A))[..., None]) / np.maximum(na, 1e-6)[..., None], 0); p.a[W] = na
    def ink(p, draw):
        """Things too small for a part are drawn straight on: draw(line, fill) with game px coordinates."""
        im = Image.new('RGBA', (p.W, p.H)); D = ImageDraw.Draw(im); T = lambda q: [((x + p.w / 2) * S, (p.h - y) * S) for x, y in q]; C = lambda c, a=255: (*[int(min(255, max(0, v))) for v in (hx(c) if isinstance(c, str) else c)], a)
        draw(lambda q, c, w=.4, a=255: D.line(T(q), C(c, a), max(1, round(w * S)), 'curve'), lambda q, c, a=255: D.polygon(T(q), C(c, a))); n = np.asarray(im).astype(float); A = n[..., 3] / 255; o = p.a; na = A + o * (1 - A); p.rgb = np.where(na[..., None] > 0, (n[..., :3] * A[..., None] + p.rgb * (o * (1 - A))[..., None]) / np.maximum(na, 1e-6)[..., None], 0); p.a = na
    def on(p, f, m=None):
        """Changes the colour of what is there: f(x, y, rgb) -> rgb."""
        _, x, y = p.win((-p.w, 0, p.w, p.h)); p.rgb = np.clip(f(x, y, p.rgb), 0, 255)
    def foot(p, k=.35, h=5): p.on(lambda x, y, c: c * (1 - k * (1 - step(y, 0, h)))[..., None])  # it stands on something: darker towards the ground
    def image(p):
        im = Image.fromarray(np.dstack([np.clip(p.rgb, 0, 255) * p.a[..., None], p.a * 255]).astype(np.uint8), 'RGBA').resize((round(p.w * PX), round(p.h * PX)), Image.BOX); n = np.asarray(im).astype(float); a = np.maximum(n[..., 3:], 1) / 255; return Image.fromarray(np.dstack([np.clip(n[..., :3] / a, 0, 255), n[..., 3]]).astype(np.uint8), 'RGBA')


# ------------------------------------------------------------------ plants
def leaf(x, y, a, l, w): c, s = np.cos(a), np.sin(a); return [(x + c * u * l - s * v * w, y + s * u * l + c * v * w) for u, v in ((-.5, 0), (-.18, .42), (.16, .36), (.5, 0), (.16, -.36), (-.18, -.42))]
def crown(p, clumps, pal, r, size=2.7, dens=1.5, low=0.0):
    """Leaves in clumps, each clump lit like a ball: dark leaves first, the bright ones of the lit side on top."""
    pal = [hx(c) for c in pal]; X = np.array([c[0] for c in clumps]); Y = np.array([c[1] for c in clumps]); mx, my, sx, sy = X.mean(), Y.mean(), np.ptp(X) / 2 + 8, np.ptp(Y) / 2 + 8
    def draw(line, fill):
        for cx, cy, R in clumps:  # the dark inside
            for _ in range(int(R * R * .9)): a, q = r.uniform(0, 6.28), R * np.sqrt(r.random()) * .98; fill(leaf(cx + np.cos(a) * q, cy + np.sin(a) * q * .86, r.uniform(0, 6.28), size * 1.35, size * .8), pal[0] * r.uniform(.8, 1.1))
        for cx, cy, R in sorted(clumps, key=lambda c: -c[1] + c[2] * .2):
            out = []
            for _ in range(int(R * R * dens)):
                a, q = r.uniform(0, 6.28), np.sqrt(r.random()); u, v = np.cos(a) * q, np.sin(a) * q; k = (u * L[0] + v * L[1] + np.sqrt(1 - q * q) * L[2]) * .72 + ((cx - mx) / sx * L[0] + (cy - my) / sy * L[1]) * .42 + .10 + r.normal(0, .09); out.append((k, cx + u * R, cy + v * R * .86, np.arctan2(v - .5, u) + r.normal(0, .7)))
            for k, x, y, a in sorted(out):
                if y < low: continue
                i = int(np.clip(k * 5.4 + .2, 0, len(pal) - 1)); c = pal[i] * r.uniform(.93, 1.07); l = size * r.uniform(.75, 1.15); fill([(x_ + .22, y_ - .26) for x_, y_ in leaf(x, y, a, l * 1.08, l * .62)], pal[max(0, i - 2)] * .82); fill(leaf(x, y, a, l, l * .56), c)
                if i > 2 and l > size * .9: line([(x - np.cos(a) * l * .36, y - np.sin(a) * l * .36), (x + np.cos(a) * l * .32, y + np.sin(a) * l * .32)], c * .84, .12)
    p.ink(draw)
def bark(col, seed): return dict(col=col, seed=seed, grain=.25, tex=lambda x, y, nx, ny: (noise(x * 2.6 + noise(x, y, .2, seed) * 6, y * .35, .55, seed + 1, 3) - .5) * 1.3)
GREENS = [('#16331c', '#245427', '#3a7a2c', '#5b9f33', '#8cc541', '#c3e264'), ('#123428', '#1d5636', '#2f7d42', '#4fa24d', '#7fc65d', '#b9e583'), ('#3b2a12', '#6b4a17', '#9a7220', '#c39a2d', '#e3c044', '#f7e17d')]
def tree(p, v, r):
    lean = (3, -4, 2)[v]; top = (56, 50, 54)[v]; T = [(0, -2), (lean * .2 - 1, 14), (lean * .8, 28), (lean * 1.6, 44)]; b = bark('#7c5a3c', v)
    ends = [(-24, top + 4), (-12, top + 24), (6, top + 32), (22, top + 16), (28, top - 2), (-32, top - 8)]
    for x, y in ends: p.part(limb([(lean * .7, 26 + r.uniform(0, 8)), (x * .45, y * .6 + 12), (x, y)], [2.5, 1.7, .8]), **b)
    p.part(limb(T, [4.8, 3.6, 3.2, 2.6]), **b)
    for s, l in ((-1, 8), (1, 9), (-.3, 5)): p.part(limb([(s * 1.5, 5), (s * 4, 1.6), (s * l, -1)], [2.4, 1.8, 1]), shade=.5, **b)
    C = [(x + r.uniform(-2, 2), y + r.uniform(-1, 3), r.uniform(11, 14)) for x, y in ends] + [(lean, top + 14, 17), (-15, top + 8, 13), (15, top + 6, 13), (r.uniform(-8, 8), top + 36, 10), (36, top + 4, 9), (-38, top - 2, 8), (4, top - 6, 9)]
    crown(p, [(np.clip(x, -51 + q, 51 - q), min(y, 110 - q), q) for x, y, q in C], GREENS[v], r); p.foot(.25)
def bush(p, v, r):
    C = [(-17, 9, 9), (-6, 15, 12), (8, 14, 11), (18, 8, 8.5), (0, 7, 11), (-23, 5, 6), (24, 4.5, 5)]; crown(p, [(x + r.uniform(-1.5, 1.5), y + r.uniform(-1, 1), q) for x, y, q in C], [GREENS[0], GREENS[1], ('#26371a', '#3f5a22', '#62802c', '#8aa53a', '#b2c653', '#dbe489')][v], r, 2.5, 1.6)
    if v != 1:
        def berries(line, fill):
            for _ in range(13): x = r.uniform(-19, 19); y = r.uniform(5, 23 - abs(x) * .5); c = ('#ff6f7d', '', '#fff3d0')[v]; o = [(np.cos(a), np.sin(a)) for a in np.linspace(0, 6.28, 9)]; fill([(x + a * .95 + .2, y + b * .95 - .25) for a, b in o], '#1c2a14'); fill([(x + a * .85, y + b * .85) for a, b in o], c); fill([(x + a * .28 - .25, y + b * .28 + .3) for a, b in o], '#ffffff')
        p.ink(berries)
    p.foot(.3, 4)
def pine(p, v, r):
    p.part(limb([(0, -2), (0, 30), (0, 108)], [3.0, 2.2, .5]), **bark('#5d4636', 5)); H = (112, 104, 108)[v]; wide = (31, 33, 27)[v]; N = 13; pal = [hx(c) for c in ('#0c2430', '#143a3f', '#1f5450', '#317064', '#52917d')]; snow = [hx(c) for c in ('#7f9cc9', '#b4cdea', '#e4f1fd', '#ffffff')]
    def draw(line, fill):
        fill([(-wide * .62, 12), (wide * .62, 12), (1.6, H - 6), (-1.6, H - 6)], pal[0])
        for i in range(N):
            t = i / (N - 1); y0 = 13 + (H - 19) * t; R = wide * (1 - t) ** .82 + 2.2; n = max(3, int(11 * (1 - t) + 4)); us = np.linspace(-1, 1, n) + r.normal(0, .05, n)
            for u in sorted(us, key=lambda q: -abs(q)):
                l = R * (1 - .30 * (1 - abs(u))) * r.uniform(.88, 1.06); dx = u * l; dy = -(4.5 + 6.5 * (1 - abs(u)) * (1 - t * .5)) - abs(u) * 4.6 * (1 - t) + r.normal(0, 1.1); lit = .50 - u * .34 + t * .1; m = max(5, int(np.hypot(dx, dy) / .55)); P = lambda q: (dx * q, y0 + 6 + dy * q ** 1.25 - 0 + 1.6 * q ** 4)
                for q in np.linspace(.12, 1, m):
                    x, y = P(q); s = (1 - q * .55) * 3.3 * (.6 + .4 * (1 - t))
                    for sd in (-1, 1): a = np.arctan2(dy, dx) + sd * r.uniform(.55, .95); k = int(np.clip((lit + (.22 if sd * np.sign(u + 1e-3) > 0 else -.12) + r.normal(0, .12)) * 4, 0, 4)); line([(x, y), (x + np.cos(a) * s, y + np.sin(a) * s)], pal[k], .34)
                # snow lies on the back of the branch, blue below, white where the sun is
                if r.random() < (.95, .75, .88)[v]:
                    q0, q1 = r.uniform(.2, .45), r.uniform(.85, 1.02); Q = np.linspace(q0, q1, 9); top = [(P(q)[0], P(q)[1] + .5 + 1.7 * max(0, np.sin(np.pi * (q - q0) / (q1 - q0))) ** .6 * r.uniform(.7, 1.1)) for q in Q]; bot = [(P(q)[0], P(q)[1] - .5 - r.uniform(0, 1.0)) for q in Q[::-1]]
                    fill([(x, y - .6) for x, y in top + bot], snow[0]); fill(top + [(x, y + .4) for x, y in bot], snow[1] if u > .25 else snow[2]); fill([(x - .1, y) for x, y in top] + [(x, y - .75) for x, y in top[::-1]], snow[2] if u > .25 else snow[3])
        fill([(-1.6, H - 6), (0, H + 1), (1.4, H - 6), (0, H - 7.5)], snow[3]); fill([(0, H + 1), (1.4, H - 6), (0, H - 7.5)], snow[1])
    p.ink(draw); p.foot(.12, 4)
def deadtree(p, v, r):
    b = bark(('#6d625c', '#75685c', '#665a56')[v], 7 + v); todo = []
    def grow(x, y, a, l, w, n):
        P = [(x, y)]
        for _ in range(3): a += r.normal(0, .17); x += np.cos(a) * l / 3; x = np.clip(x, -41, 41); y += np.sin(a) * l / 3; P.append((x, y))
        if n and abs(x) < 36:
            for s in ((-1, 1) if n > 1 or r.random() < .7 else (r.choice((-1, 1)),)): grow(x, y, np.clip(a + s * r.uniform(.32, .72), -.1, 3.24), l * r.uniform(.62, .80), w * .66, n - 1)
            if n > 1 and r.random() < .6: m = P[2]; grow(*m, np.clip(a + r.choice((-1, 1)) * r.uniform(.7, 1.1), -.1, 3.24), l * .5, w * .42, n - 2)
        todo.append((n, P, w))
    grow((2, -3, 5)[v], -1, (1.65, 1.42, 1.8)[v], 25, 4.4, 5)
    for n, P, w in sorted(todo, key=lambda q: q[0]): p.part(limb(P, [w, w * .66]), shade=.8, line=.34, **b)
    for s, l in ((-1, 9), (1, 8), (.35, 5)): p.part(limb([((2, -3, 5)[v] + s, 6), ((2, -3, 5)[v] + s * 4, 1.6), ((2, -3, 5)[v] + s * l, -1)], [2.6, 1.7, .8]), shade=.5, **b)
    p.foot(.3)
def cactus(p, v, r):
    def stem(P, w):
        P = np.array(P, float)
        def ribs(x, y, nx, ny): d = P[1] - P[0]; u = nx if len(P) < 3 or True else ny; q = np.where(np.abs(nx) > np.abs(ny) * .25, nx, ny); return -.42 * step(np.abs(np.sin(np.arcsin(np.clip(q, -1, 1)) * 3.6)), .72, .97)
        p.part(limb(P, [w, w * .96]), '#5d9a46', tex=ribs, seed=v, grain=.08); s = P[:-1] + (P[1:] - P[:-1]) * 0
        def spines(line, fill):
            for i in range(len(P) - 1):
                a, e = P[i], P[i + 1] - P[i]; l = np.hypot(*e); n = np.array((-e[1], e[0])) / l
                for t in np.arange(.6, l, 1.9):
                    for q in (-.98, -.52, 0, .5, .98): c = a + e * t / l + n * w * q * .97; o = n * (q * 1.1); line([c, c + o + (.35, .55)], '#fbf3cf', .15); line([c, c + o + (-.4, .3)], '#d8cf98', .15)
        p.ink(spines)
    def bloom(x, y, k=1):
        for a in (-.9, .9, -.45, .45, 0): p.part(ball(x + a * 1.7 * k, y + .9 * k - abs(a) * .5, .85 * k, 1.7 * k, -a * .8), '#ff6f91' if abs(a) > .5 else '#ff9db1', shade=0, line=.25)
    arc = lambda x, y, s, h, q=8: [(x, y), (x + s * q * .55, y + .4), (x + s * q * .92, y + 2.6), (x + s * q, y + 6), (x + s * q, y + h)]
    if v == 0: stem(arc(0, 27, -1, 20, 16), 4.3); stem(arc(0, 21, 1, 26, 16.5), 4.4); stem([(0, -3), (0, 63)], 7); bloom(0, 69.4, 1.2); bloom(-16, 50.6, .8)
    elif v == 1: stem(arc(-6, 20, 1, 20, 15), 4.1); stem([(-6, -3), (-6, 50)], 6.4); bloom(9, 43.4, .8); p.part(ball(17, 6, 8.6, 9), '#5d9a46', tex=lambda x, y, nx, ny: -.4 * step(np.abs(np.sin(nx * 6)), .75, .97)); bloom(17, 14.6, .9)
    else:
        for x, y, a, b_, t in ((-3, 9, 7, 10, 0), (-11, 23, 5.6, 7.6, .5), (4, 25, 6, 8.4, -.3), (-17, 34, 4.4, 5.6, .5), (-6, 36, 4.6, 6.2, -.1), (11, 37, 4.8, 6, -.5), (17, 7, 5.4, 7.6, -.1), (22, 18, 4.2, 5.6, -.5), (12, 19, 3.8, 5, .4)):
            p.part(ball(x, y, a, b_, t, .75), '#69a552', seed=v)
            def dots(line, fill):
                for i in np.arange(-1, 1.1, .42):
                    for j in np.arange(-1, 1.1, .34):
                        if i * i + j * j < .74: c, s = np.cos(t), np.sin(t); X, Y = x + (i * a * c - j * b_ * s), y + (i * a * s + j * b_ * c); line([(X - .5, Y + .6), (X, Y), (X + .5, Y + .7)], '#fbf3cf', .16)
            p.ink(dots)
        for x, y in ((-19, 40), (-6, 42.6), (13.5, 42.4), (24.5, 23.4)): bloom(x, y, .75)
    for _ in range(6): x = r.uniform(-24, 24); p.part(boulder(x, -1.2, r.uniform(2.5, 5), r.uniform(2, 3.4), int(r.integers(99)), 9), '#c58d56', shade=.4, line=.3)
    p.foot(.25)


# ------------------------------------------------------------------ stones
def cracks(p, r, n, col='#000000', a=95, w=.24):
    """Fine broken lines, with a lit lip on their lower side."""
    def draw(line, fill):
        for _ in range(n):
            x, y = r.uniform(-p.w * .4, p.w * .4), r.uniform(3, p.h * .8); d = r.uniform(3.6, 5.6); P = [(x, y)]
            for _ in range(int(r.integers(3, 6))): d += r.normal(0, .6); x += np.cos(d) * 1.9; y += np.sin(d) * 1.9; P.append((x, y))
            line([(u + .22, v - .22) for u, v in P], '#ffffff', w, 60); line(P, col, w, a)
    m = p.a.copy(); p.ink(draw); p.a = m; p.rgb *= (m > 0)[..., None]
def stones(p, spec, col, r, tex=None, top=None, pebbles=5):
    for i, (x, w, h, s) in enumerate(spec):
        c0 = hx(col) * r.uniform(.94, 1.06)
        def c(x_, y_, c0=c0, s=s): n = noise(x_, y_, .13, s, 4); f = noise(x_, y_, .9, s + 5, 3); return c0 * (1 + (n - .5) * .5)[..., None] * (1 - .20 * step(f, .60, .66) + .12 * step(f, .30, .34) * 0)[..., None]
        p.part(boulder(x, -2, w, h + 2, s, 20), c, tex=tex, seed=s, grain=.13, soft=.05, line=.40)
    for _ in range(pebbles): x = r.uniform(-p.w * .46, p.w * .46); w = r.uniform(2.4, 5.4); p.part(boulder(x, -1.2, w, w * .72, int(r.integers(999)), 9), hx(col) * r.uniform(.85, 1.1), shade=.5, line=.3)
def cover(p, col, amount, seed, dark=.62, drip=2.2):
    """Moss, snow or sand on everything that looks up: follows the upper outline and the ledges, with a hard torn edge."""
    a = p.a > .5; lum = p.rgb.mean(2); n = max(1, int(amount * S)); _, x, y = p.win((-p.w, 0, p.w, p.h)); top = np.zeros(a.shape, bool); reach = (amount * (.35 + 1.3 * noise(x, y * .4, .30, seed, 3)) + drip * (noise(x, y * .1, .8, seed + 2, 2) - .5)); up = np.zeros(a.shape)
    run = np.zeros(p.W); prev = np.zeros(p.W, bool); pl = np.zeros(p.W)
    for j in range(p.H):  # how far below the nearest upward edge each pixel lies
        new = a[j] & (~prev | (lum[j] - pl > 70)); run = np.where(new, 0, run + 1); prev = a[j]; pl = lum[j]; up[j] = run
    up = up / S; m = step(reach - up, 0, .16) * a; body = hx(col); e = step(reach - up, 0, .9); c = body * (dark + (1.08 - dark) * e)[..., None] * (1 + .14 * (noise(x, y, 1.1, seed + 4, 2) - .5))[..., None]; shadow = step(reach + 1.0 - up, 0, .5) * a * (1 - m); p.rgb = p.rgb * (1 - .38 * shadow)[..., None]; p.rgb = p.rgb * (1 - m[..., None]) + np.clip(c, 0, 255) * m[..., None]
def rock(p, v, r):
    stones(p, ([(17, 24, 17, 12), (-8, 36, 32, 4), (-24, 15, 11, 9)], [(-14, 28, 22, 31), (8, 36, 27, 22), (25, 13, 9, 5)], [(4, 26, 35, 42), (-14, 28, 22, 17), (21, 20, 14, 8)])[v], '#9a9c96', r); cracks(p, r, 9)
    cover(p, '#6f9f3a', 2.2, 5 + v)
    def tufts(line, fill):
        for _ in range(34): x = r.choice((-1, 1)) * r.uniform(4, 30); h = r.uniform(2.5, 6); b = r.uniform(-1.6, 1.6); fill([(x - .45, -1), (x + b * .4, h * .6), (x + b, h), (x + .45, -1)], r.choice(('#3d6f2a', '#5c9336', '#8dbb4a')))
    p.ink(tufts); p.foot(.3)
def sandrock(p, v, r):
    bands = lambda x, y, nx, ny: .34 * (step(np.sin(y * 1.35 + noise(x, y, .12, 4, 2) * 5), -.15, .12) - .55)
    stones(p, ([(16, 28, 20, 14), (-9, 34, 37, 3), (-26, 13, 9, 8)], [(-12, 34, 24, 26), (13, 30, 33, 7), (28, 11, 8, 4)], [(0, 42, 26, 19), (-20, 20, 34, 11), (22, 20, 15, 2)])[v], '#d08a4c', r, tex=bands); cracks(p, r, 8, '#4a2210', 130); cover(p, '#f3cf8e', 1.0, 9 + v, .74, 1); p.foot(.25)
def crystal(p, x, h, w, a, col='#8fdcf5'):
    c, s = np.cos(a), np.sin(a); T = lambda q: [(x + u * c - v_ * s, v_ * c + u * s) for u, v_ in q]; b = hx(col); t = h * .74
    p.part(poly(T([(-w, -3), (-w, t), (-w * .1, h), (w, t * .92), (w, -3)]), 0), b, line=.34, grain=.02, shade=1.2)
    p.ink(lambda line, fill: (fill(T([(-w * .92, -3), (-w * .92, t), (-w * .1, h * .985), (-w * .30, t * .86), (-w * .30, -3)]), '#dff8ff'), fill(T([(-w * .30, -3), (-w * .30, t * .86), (-w * .1, h * .985), (w * .42, t * .82), (w * .42, -3)]), b * .92), fill(T([(w * .42, -3), (w * .42, t * .82), (-w * .1, h * .985), (w * .94, t * .90), (w * .94, -3)]), '#3b86bd'),
        line(T([(-w * .30, 0), (-w * .30, t * .86), (-w * .1, h * .985)]), '#ffffff', .22), line(T([(w * .42, 0), (w * .42, t * .82)]), '#c4f0ff', .16), fill(T([(-w * .15, t * .25), (-w * .15, t * .6), (w * .1, t * .52), (w * .1, t * .18)]), '#b9eeff')))
def icerock(p, v, r):
    C = ([(20, 24, 4, -.10), (24, 14, 3, -.26)], [(-21, 22, 3.6, .12), (-24.5, 13, 2.8, .26)], [(12, 42, 5, -.06), (20, 28, 4, -.20), (4, 26, 3.4, .16)])[v]
    for q in C: crystal(p, *q)
    stones(p, ([(-7, 34, 33, 6), (11, 20, 16, 15), (-25, 12, 9, 3)], [(10, 36, 25, 23), (-12, 24, 28, 10), (27, 9, 8, 4)], [(-15, 24, 36, 9), (0, 18, 14, 2), (24, 13, 10, 6)])[v], '#74859f', r, pebbles=3); cracks(p, r, 7, '#16233c', 120); cover(p, '#f4faff', 3.6, 3 + v, .70); p.foot(.12)
def lavarock(p, v, r):
    if v == 2:
        for i, x in enumerate(np.linspace(-23, 23, 13)[np.argsort(-np.abs(np.linspace(-1, 1, 13)) + 0)[::1]]):
            h = (41 - abs(x - 2) * 1.25) * r.uniform(.78, 1.05); w = 3.1; k = hx('#5b4c4c') * r.uniform(.85, 1.12); p.part(poly([(x - w, -2), (x - w, h - 1.2), (x - w * .4, h), (x + w * .7, h - .2), (x + w, h - 1.4), (x + w, -2)], .5), k, line=.36, seed=i, grain=.22)
            p.ink(lambda line, fill: (fill([(x - w * .92, -2), (x - w * .92, h - 1.3), (x - w * .42, h - 1.6), (x - w * .42, -2)], k * 1.25), fill([(x + w * .42, -2), (x + w * .42, h - 1.8), (x + w * .92, h - 1.6), (x + w * .92, -2)], k * .50), fill([(x - w * .9, h - 1.2), (x - w * .4, h - .2), (x + w * .7, h - .4), (x + w * .9, h - 1.5), (x, h - 2.0)], k * 1.6), *[line([(x - w * .9, y), (x + r.uniform(-.5, .5), y - .4), (x + w * .9, y + .1)], k * .45, .2) for y in np.arange(5, h - 3, r.uniform(4, 7))]))
    else: stones(p, ([(-8, 34, 31, 6), (15, 26, 19, 15), (-25, 13, 11, 3)], [(9, 38, 25, 23), (-15, 27, 21, 10), (28, 10, 8, 4)])[v], '#5e4e4d', r)
    _, x, y = p.win((-p.w, 0, p.w, p.h)); wx, wy = x + (noise(x, y, .16, 3) - .5) * 7, y + (noise(x, y, .16, 8) - .5) * 7; q = np.random.default_rng(v + 5).random((40, 40, 2)); f = .17; u, w = wx * f + 20, wy * f + 5; i, j = np.floor(u).astype(int), np.floor(w).astype(int); a = np.full(x.shape, 9.); b = a.copy()
    for m in (-1, 0, 1):
        for n in (-1, 0, 1): d = np.hypot(i + m + q[(j + n) % 40, (i + m) % 40, 0] - u, j + n + q[(j + n) % 40, (i + m) % 40, 1] - w); k = d < a; b = np.where(k, a, np.minimum(b, d)); a = np.where(k, d, a)
    e = (b - a) / f; w = (1.25 * (1 - step(y, 3, 20)) + .02) * (p.a > .5) * step(noise(x, y, .1, 12), .34, .46); hot = step(w - e, 0, .14); core = step(w * .45 - e, 0, .14); halo = np.clip(1 - e / (w * 3.2 + 1e-3), 0, 1) * (w > .1) * .55; p.rgb = p.rgb * (1 - halo[..., None]) + np.maximum(p.rgb, hx('#c23a0c')) * halo[..., None]; p.rgb = p.rgb * (1 - hot[..., None]) + hx('#ff7a1a') * hot[..., None]; p.rgb = p.rgb * (1 - core[..., None]) + hx('#ffe08a') * core[..., None]
def moonrock(p, v, r):
    stones(p, ([(-6, 36, 28, 6), (18, 22, 15, 15), (-25, 12, 9, 3)], [(4, 42, 30, 27), (-20, 20, 15, 10), (26, 12, 10, 4)], [(-10, 26, 33, 9), (12, 30, 20, 12), (28, 9, 7, 6)])[v], '#b4b6c2', r, pebbles=6)
    m = p.a.copy()
    for _ in range(11): x, y, q = r.uniform(-24, 22), r.uniform(4, 22), r.uniform(.8, 2.5); b, f = ball(x, y, q, q * .8); p.part((b, lambda X, Y, f=f: (lambda t: (t[0], -t[1], -t[2]))(f(X, Y))), '#9a9ca9', shade=0, line=.22, edge=.3)
    p.a = m; p.rgb *= (m > 0)[..., None]; cracks(p, r, 5); p.foot(.4)


# ------------------------------------------------------------------ made by people
def wear(p, seed, col='#7a4a2a', k=.5, f=.35):
    """Chipped paint with a dark lower lip."""
    _, x, y = p.win((-p.w, 0, p.w, p.h)); n = noise(x, y, f, seed, 5, .6); m = step(n, .66 - k * .1, .67 - k * .1); lip = step(noise(x, y - .3, f, seed, 5, .6), .66 - k * .1, .67 - k * .1) * (1 - m); lum = (p.rgb.mean(2) / 150).clip(.25, 1.25); p.rgb = p.rgb * (1 - m[..., None] * .85) + hx(col) * lum[..., None] * m[..., None] * .85; p.rgb *= (1 - .35 * lip)[..., None]
def crate(p, x, y, w, h, col, seed):
    k = hx(col); p.part(box(x, y, x + w, y + h, .5, .4), k * .55); n = 3; q = (h - 2.4) / n
    for i in range(n): p.part(box(x + 1, y + 1.2 + i * q, x + w - 1, y + 1.2 + (i + 1) * q - .3, .3, .35), k * (1 + .1 * ((i * 7 + seed) % 3 - 1)), seed=seed + i, shade=.3, line=.26, tex=lambda X, Y, nx, ny: (noise(X * .3, Y * 3, .7, seed + 1, 3) - .5) * .9)
    for a in (x, x + w - 3): p.part(box(a, y, a + 3, y + h, .4, .5), k * 1.12, seed=seed, shade=.7, line=.34)
    for b in (y, y + h - 2.6): p.part(box(x, b, x + w, b + 2.6, .4, .5), k * 1.18, seed=seed + 2, shade=.7, line=.34)
    for a in (x + 1.5, x + w - 1.5):
        for b in (y + 1.3, y + h - 1.3): p.part(ball(a, b, .62), '#c9ccd0', shade=.3, line=.18)
    p.part(box(x + w * .30, y + h * .36, x + w * .70, y + h * .62, .3, .2), '#e6dcbc', shade=.3, line=.2); p.ink(lambda line, fill: [line([(x + w * .35, y + h * b), (x + w * c, y + h * b)], '#4a4436', .3) for b, c in ((.54, .64), (.45, .55))])
def barrel(p, x, y, w, h, col):
    p.part(limb([(x, y + 1), (x, y + h - 1)], [w / 2, w / 2]), col, line=.4, seed=3, cut=lambda X, Y: np.minimum(Y - y, y + h - Y))
    for q in (.02, .34, .66, .93): b, f = limb([(x, 0), (x, 99)], [w / 2 + .35] * 2); p.part((b[:1] + (y + h * q,) + b[2:3] + (y + h * q + 1.5,), f), hx(col) * 1.12, shade=.6, line=.28, cut=lambda X, Y: np.minimum(Y - y - h * q, y + h * q + 1.5 - Y))
def crates(p, v, r):
    if v == 0: crate(p, 3, -1, 23, 14, '#7f8c52', 5); crate(p, -27, -1, 28, 17, '#9b7146', 2); crate(p, -20, 16.2, 22, 13, '#7f8c52', 8)
    else: barrel(p, 10, -1, 11.6, 20.5, '#b8402c'); barrel(p, 21.6, -1, 11.4, 20, '#75854c'); crate(p, -27, -1, 26, 16, '#7f8c52', 3); p.part(box(-20, 15.2, -9.5, 24.8, 1.6, 1.3), '#8a9556', seed=4); p.part(box(-17, 25, -12.5, 26.2, .5, .4), '#5c653a', shade=0); p.ink(lambda line, fill: (line([(-18, 17), (-11.5, 23)], '#5c653a', .5), line([(-18, 23), (-11.5, 17)], '#5c653a', .5)))
    wear(p, 21 + v, k=.25); p.foot(.35, 4)
def sandbag(p, v, r):
    rows = (((0, 5, 0), (1, 4, 0), (2, 3, 0)), ((0, 5, 0), (1, 4, 3), (2, 2, -6)))[v]
    for j, n, o in rows:
        for i in range(n):
            x = (i - (n - 1) / 2) * 12.2 + o + r.uniform(-.4, .4); y = 3.7 + j * 7; t = r.uniform(-.05, .05); W, H = 6.7, 4.4
            def bag(X, Y, x=x, y=y, t=t, W=W, H=H): u, q = (X - x) * np.cos(t) + (Y - y) * np.sin(t), (Y - y) * np.cos(t) - (X - x) * np.sin(t); a, b = np.abs(u) / W, np.abs(q) / H; e = (a ** 3.4 + b ** 2.6) ** (1 / 2.9); return (1 - e) * H, np.sign(u) * a ** 3 * .9, np.sign(q) * b ** 1.5 * .95
            p.part(((x - W - .5, y - H - .5, x + W + .5, y + H + .5), bag), hx('#c6a876') * r.uniform(.9, 1.07), seed=i + j * 7, line=.45, tex=lambda X, Y, nx, ny: .10 * (np.sin(X * 6) * np.sin(Y * 6)) - .30 * step(noise(X * .8, Y * 2.6, .3, i * 3 + j, 2), .62, .70))
            p.ink(lambda line, fill: (line([(x - W * .80, y - H * .55), (x - W * .72, y), (x - W * .80, y + H * .55)], '#6d5530', .34), *[line([(x - W * .86, y + k), (x - W * .64, y + k + .3)], '#f0dcae', .2) for k in (-1.6, -.5, .6, 1.7)]))
    p.foot(.35, 5)
def trap(p, v, r):
    if v == 0:
        beam = lambda a, b, c: (p.part(limb([a, b], [2.5, 2.5]), c, line=.42, seed=4, tex=lambda X, Y, nx, ny: 0), p.ink(lambda line, fill: line([(a[0] - .5, a[1] + .7), (b[0] - .5, b[1] + .7)], hx(c) * 1.45, .5)))
        beam((-3, 32), (4, -1), '#6f6259'); beam((-21, 0), (19, 28), '#7d6e63'); beam((-18, 29), (21, -1), '#8b7a6c')
        p.part(ball(0, 14.4, 5.2, 5, 0, .4), '#9b8a7b', line=.4)
        for a in np.linspace(.3, 6.58, 7)[:-1]: p.part(ball(np.cos(a) * 3.2, 14.4 + np.sin(a) * 3.2, .85), '#d2c7b8', shade=.4, line=.2)
        wear(p, 5, '#a8552a', .9)
    else:
        for x, h in ((9.5, 25), (-9.5, 28)):
            p.part(poly([(x - 11, -1), (x - 11, 4), (x - 4.5, h), (x + 4.5, h), (x + 11, 4), (x + 11, -1)], .8), '#aeb0ac', seed=int(h), line=.45, tex=lambda X, Y, nx, ny: .32 * step(x - X, 1, 1.4) * step(Y, 4, 5) - .1); p.ink(lambda line, fill: (fill([(x - 8.2, 8), (x - 6.9, 13), (x + 6.9, 13), (x + 8.2, 8)], '#d9a02c'), *[fill([(x + q, 8), (x + q + 2.3, 13), (x + q + 4.2, 13), (x + q + 1.9, 8)], '#2a2723') for q in (-7.4, -3.2, 1, 4.2)]))
        wear(p, 8, '#7d7f7c', .4); cracks(p, r, 7)
    p.foot(.35, 5)
def lamp(p, v, r):
    k = dict(col='#66707a', line=.36, spec=.1); H = 80; lean = (.16, .02)[v]; T = lambda y: ((-17, -14)[v] + y * lean + (y / 80) ** 3 * (4 if v == 0 else 0), y)
    p.part(box(T(4)[0] - 6, -1, T(4)[0] + 6, 5, .8, .7), '#a3a39c', seed=2); p.part(limb([T(4), T(17)], [2.5, 2.2]), **k); p.part(limb([T(q) for q in np.linspace(12, H - 4, 9)], [1.6, 1.1]), **k); e = T(H - 4); b = [e, (e[0] + 3, H + 2), (e[0] + 7, H + 4), (e[0] + (19 if v else 11), H + (1 if v else -3))]; p.part(limb(b, [1.1, .9]), **k)
    x, y = b[-1]; a = (-.35, -.04)[v]; p.part(box(x - 3, y - 1.6, x + 9, y + 1.8, 1.2, .9, a), '#8b959e', line=.36); p.part(box(x - 1.5, y - 2.4, x + 8, y - 1.0, .5, .3, a), '#fff2b8' if v else '#40464c', line=.2, shade=0, glow='#fff0b0' if v else None)
    p.part(box(T(13)[0] - 1.7, 8, T(13)[0] + 1.7, 14, .4, .4), '#4a5259', shade=.3)
    if v: p.part(box(T(48)[0] + 1, 41, T(48)[0] + 14, 54, .8, .6), '#2f62ad', seed=5); p.ink(lambda line, fill: (line([(-10, 50.4), (-1.5, 50.4)], '#ffffff', 1.1), line([(-10, 47), (-4, 47)], '#cfe0ff', .8), line([(-10, 44.4), (-2.5, 44.4)], '#cfe0ff', .8)))
    else: p.part(box(T(26)[0] - 3.4, 21, T(26)[0] + 3.4, 30, .3, .3, -.08), '#e4d3a2', seed=5); p.ink(lambda line, fill: [line([(T(26)[0] - 2, y), (T(26)[0] + q, y + .1)], '#7a4b32', .5) for y, q in ((28, 2.2), (26, 1.4), (24, 2))]); p.ink(lambda line, fill: (line([(x + 4, y - 3), (x + 5.5, y - 9), (x + 4.4, y - 12)], '#2b2f33', .35),))
    for q, w in ((-7, 4.2),): p.part(boulder(q, -1.2, w, w * .8, int(w * 9), 9), '#8d8a84', shade=.5, line=.3)
    wear(p, 14 + v, '#8a5232', .5); p.foot(.3, 5)
def wheel(p, x, y, q, burnt=False): p.part(ball(x, y, q, None, 0, .5), '#3a3b40', line=.4, tex=lambda X, Y, nx, ny: .22 * (np.sin(np.arctan2(Y - y, X - x) * 26) > 0) * (np.hypot(X - x, Y - y) > q * .84)); p.part(ball(x, y, q * .60, None, 0, .6), '#9a8f88' if not burnt else '#74594b', line=.34); p.part(ball(x, y, q * .22), '#c8c4be', line=.2, shade=.4); p.ink(lambda line, fill: [fill([(x + np.cos(a) * q * .42 + np.cos(b) * q * .09, y + np.sin(a) * q * .42 + np.sin(b) * q * .09) for b in np.linspace(0, 6.3, 9)], '#26262a') for a in np.linspace(0, 6.28, 7)[:-1]])
def wreck(p, v, r):
    if v == 0:  # a burnt-out saloon car, nose to the left
        c = '#9c5a3c'; p.part(poly([(-40, 5), (-42, 12), (-40, 17), (-24, 20.5), (-15, 31), (-9, 33.5), (12, 33.5), (19, 31), (27, 21.5), (39, 20), (42, 14), (41, 5)], 1.4), c, seed=3, line=.45, grain=.25)
        for q in ([(-21, 21), (-13.2, 30.4), (-4, 31.2), (-4, 21)], [(-1.6, 21), (-1.6, 31.2), (11, 31.2), (16.4, 29.4), (22.6, 21)]): p.part(poly(q, .1), '#1f242b', shade=0, line=.5, lift=-.1)
        p.ink(lambda line, fill: (fill([(-21, 21), (-17.5, 25.2), (-15, 22.6), (-13, 23.4), (-12, 21)], '#a9d3df'), fill([(22.6, 21), (18, 27), (16.6, 23), (14.2, 22.8), (13, 21)], '#86b5c4'), line([(-3, 7), (-3.4, 20.6)], '#4c2718', .4), line([(20, 8), (22.4, 20)], '#4c2718', .4), line([(-24, 8), (-22.6, 20)], '#4c2718', .4), line([(-39, 14.2), (40, 16)], '#d08a62', .45), line([(1, 17.4), (5, 17.4)], '#e0c0a8', .7)))
        p.part(box(-43.5, 4, -34, 7.6, .8, .6), '#8d9298'); p.part(box(34, 4, 43.5, 7.6, .8, .6), '#8d9298'); p.part(ball(-38.6, 14, 2.2, 2.4), '#e8e2c4', shade=.4); p.part(box(38, 12.6, 41.6, 16.4, .5, .4), '#c23b2d', shade=.4)
        for x in (-25, 26): p.part(ball(x, 7, 9.4, 9.2, 0, .1), '#17171a', shade=0, line=0, lift=-.5, cut=lambda X, Y: Y - 4); wheel(p, x, 5.4 if x < 0 else 6.2, 7.0, True)
        wear(p, 4, '#4a3029', 1.0, .22); wear(p, 9, '#d8d2c6', .1, .5)
    else:  # a lorry that lost its load
        p.part(box(-38, 8, 42, 12.5, .8, .7), '#5b5e63', seed=2); p.part(poly([(-42, 9), (-42, 20), (-39, 23), (-36, 34), (-33, 36), (-18, 36), (-17, 9)], 1.3), '#5f7f8d', seed=5, line=.45); p.part(poly([(-38, 23), (-35.4, 33), (-26, 33), (-26, 23)], .1), '#1f242b', shade=0, line=.4); p.ink(lambda line, fill: (fill([(-38, 23), (-36.4, 29), (-33, 25.4), (-31, 26), (-30, 23)], '#a9d3df'), line([(-24.6, 11), (-24.6, 34.4)], '#2f434c', .4), line([(-23.4, 21), (-20.6, 21)], '#dfe6ea', .7), line([(-41, 17), (-25.4, 17)], '#d4b25c', .9)))
        for x in np.arange(-14, 41, 6.6): p.part(box(x, 12, x + 1.7, 27 - (x > 18) * r.uniform(2, 9), .3, .4, r.uniform(-.05, .05)), '#8b6a48')
        for y, e in ((13, 41), (17.6, 37), (22.2, 20)): p.part(box(-15, y, e, y + 3.7, .3, .4), hx('#a57c50') * r.uniform(.9, 1.08), seed=int(y), line=.3, shade=.8, tex=lambda X, Y, nx, ny: (noise(X * .25, Y * 3, .6, 6, 3) - .5) * 1.0)
        for x in (-29, 16, 31): wheel(p, x, 6.0, 7.0)
        p.part(ball(-40.4, 13.6, 1.9, 2.1), '#e8e2c4', shade=.4); wear(p, 6, '#8a4c2c', .9, .26)
    p.foot(.4, 6)
def rubble(p, v, r):
    slab = lambda x, y, w, h, a, c='#a9a49b': p.part(box(x - w / 2, y - h / 2, x + w / 2, y + h / 2, .3, .8, a), c, seed=int(x + 60), line=.45, grain=.3)
    bars = lambda P: [p.part(limb(q, [.55, .45]), '#a55b34', line=.2, shade=.5) for q in P]
    if v == 0:
        p.part(poly([(-30, -2), (-30, 38), (-26, 44), (-20, 39), (-15, 41), (-11, 30), (-6, 26), (-5, -2)], .8), '#b3a496', seed=3, line=.45, grain=.3); p.part(poly([(-25.5, 14), (-25.5, 28), (-17, 28), (-17, 14)], .1), '#3a3b45', shade=0, line=.5, lift=-.2); p.part(box(-27, 11.6, -15.6, 14, .3, .5), '#cfc4b4'); bars([[(-20, 38), (-19.4, 45), (-17, 47)], [(-12, 32), (-9, 38), (-9.6, 41)]]); slab(12, 12, 34, 5, .42); slab(24, 6, 26, 5.4, -.22, '#98938c')
    elif v == 1: slab(-14, 15, 42, 6, .62); slab(12, 14, 38, 6, -.55, '#9b968e'); bars([[(3, 27), (8, 32), (13, 32)], [(1, 29), (3, 36), (7, 38)], [(27, 5), (34, 9), (35, 13)]]); slab(0, 5, 34, 6, .05, '#b7b0a4')
    else:
        for x, h in ((-20, 36), (-2, 25)): p.part(box(x - 4, -2, x + 4, h, .3, .9), '#aca79e', seed=int(h), line=.45, grain=.3); bars([[(x + q, h - 1), (x + q * 1.3, h + 5), (x + q * 2 + 1, h + 8)] for q in (-2.4, 0, 2.4)])
        slab(-10, 24, 36, 5, -.12, '#bdb6aa'); slab(20, 9, 34, 5.6, .30, '#98938c')
    for _ in range(17): x = r.normal(0, 17); w = r.uniform(4, 10) * (1 - abs(x) / 70); y = max(-1.4, 6 - abs(x) * .3 + r.uniform(-7, 1)); p.part(boulder(np.clip(x, -34, 34), y, w, w * .75, int(r.integers(999)), 11), r.choice(('#a9a49b', '#8f8a83', '#a7583d', '#b9b0a2')), shade=.9, line=.34)
    cracks(p, r, 12); p.foot(.35, 6)
def bones(p, v, r):
    b = dict(col='#efe2c2', line=.36, grain=.2)
    if v == 0:
        spine = [(-29, 6), (-22, 20), (-11, 28), (2, 29), (13, 22), (20, 11)]
        for i, t in enumerate(np.linspace(.12, .92, 9)): x = -29 + 49 * t; y = 6 + 23.5 * np.sin(np.pi * min(1, t * 1.02)) ** .7; h = y; p.part(limb([(x, y), (x - 3.4, y * .66), (x - 2.0, y * .3), (x + .8, -1)], [1.25, .75]), **b)
        for t in (1 - np.cos(np.linspace(0, np.pi, 21))) / 2: x = -30 + 51 * t; y = 5 + 24 * np.sin(np.pi * t) ** .72; p.part(ball(x, y, 2.3, 1.8, np.cos(np.pi * t) * .9), shade=.6, **b)
        skull(p, 25, 5.4, .62, b)
    else:
        skull(p, 4, 11, 1.2, b); p.part(limb([(-31, 2), (-17, 3.4)], [1.7, 1.5]), **b); [p.part(ball(x, y, 2.1), shade=.4, **b) for x, y in ((-32, 3.4), (-32, .8), (-16, 4.8), (-16, 2))]; p.part(limb([(23, 0), (29, 3), (31, 10)], [1.9, .8]), **b)
    for _ in range(6): x = r.uniform(-28, 28); w = r.uniform(2.4, 4.6); p.part(boulder(x, -1.2, w, w * .7, int(r.integers(99)), 9), '#c58d56', shade=.4, line=.3)
    p.foot(.25, 4)
def skull(p, x, y, k, b):
    """A bare cattle skull lying on its side, without the lower jaw."""
    T = lambda q: [(x + a * k, y + c * k) for a, c in q]
    for o, c in ((2.2, '#a98f66'), (0, '#cdb58a')): p.part(limb(T([(-3.4 + o, 4.4), (-7 + o, 6.4), (-9.6 + o, 10), (-9.2 + o, 14.6)]), [1.7 * k, 1.35 * k, .35 * k]), c, line=.32, grain=.25)
    p.part(poly(T([(-6.4, .4), (-6.6, 3.8), (-3.6, 6.0), (.6, 5.2), (4.4, 2.6), (10.4, -.8), (13.2, -3.4), (12.6, -5.4), (8.4, -5.0), (4.4, -4.0), (1.4, -4.4), (-2.4, -3.4)]), 2.2 * k), **b); p.part(limb(T([(-4.6, .2), (0, -1.6), (5.4, -2.2)]), [.75 * k, .5 * k]), shade=.5, **b)
    p.part(ball(*T([(-.4, 1.6)])[0], 1.55 * k, 1.35 * k, -.4, .2), '#4a3626', shade=0, line=.2, lift=-.35); p.part(ball(*T([(10.2, -2.4)])[0], 1.7 * k, .5 * k, -.6, .2), '#4a3626', shade=0, line=.15, lift=-.35); p.ink(lambda line, fill: line(T([(3.6, 1.4), (6.6, -.2), (8.6, -1.6)]), '#a08a66', .22))
def panel(p, x, y, n=5, c='#6b7078'):
    p.ink(lambda line, fill: [line([(x + i * 1.6, y), (x + i * 1.6, y + 3)], c, .5) for i in range(n)])
def window(p, x, y, q, on=True): p.part(ball(x, y, q + 1.1, None, 0, .7), '#7f8794', line=.3, shade=.4); p.part(ball(x, y, q, None, 0, .1), '#ffd98a' if on else '#294766', shade=0, line=.24, glow='#ffdc8c' if on else None); p.ink(lambda line, fill: (line([(x - q * .5, y + q * .1), (x - q * .05, y + q * .6)], '#ffffff', q * .22), *[fill([(x + np.cos(a) * (q + .55) + np.cos(b) * .2, y + np.sin(a) * (q + .55) + np.sin(b) * .2) for b in np.linspace(0, 6.3, 7)], '#dfe4ea') for a in np.linspace(.4, 6.68, 7)[:-1]]))
def dome(p, v, r):
    R = 46 if v == 0 else 40; HH = 52 if v == 0 else 46; glass = ('#4f8fc4', '#c9ced8')[v]
    def shell(x, y): u, w = x / R, y / HH; d = 1 - np.hypot(u, w); return d * HH, u * .95, w * .95
    b = (-R, 0, R, HH); lon = lambda x, y: np.arcsin(np.clip(x / R / np.sqrt(np.clip(1 - (y / HH) ** 2, 1e-4, 1)), -1, 1)) / (np.pi / 2); lat = lambda x, y: np.arcsin(np.clip(y / HH, 0, 1)) / (np.pi / 2)
    grid = lambda x, y: np.minimum(np.abs((lon(x, y) * 4 + .5) % 1 - .5) * np.sqrt(np.clip(1 - (x / R) ** 2, .04, 1)) * R * .39 * np.clip(np.cos(lat(x, y) * 1.57), .15, 1), np.abs((lat(x, y) * 4 + .5) % 1 - .5) * HH * .39)
    if v == 0:
        def inside(x, y):  # a garden and lamps behind the glass
            c = np.broadcast_to(hx(glass), (*x.shape, 3)).copy(); h = 13 + 9 * noise(x, y * 0, .16, 4, 3); g = step(h - y, 0, .3); t = noise(x, y, .5, 7, 3); c = c * (1 - g[..., None]) + np.where(t[..., None] > .52, hx('#5fae6a'), hx('#2f7857')) * g[..., None]; return c * (1 + .5 * step(-x * .7 + y - 30 - 3 * np.sin(x * .1), 0, .4) * (1 - g))[..., None]
        p.part((b, shell), inside, line=.5, grain=.04, spec=.2); p.ink(lambda line, fill: (fill([(-30, 30), (-20, 42), (-15, 42), (-27, 27)], '#e6f6ff', 150), fill([(-34, 22), (-31.5, 26), (-29, 24), (-32, 19.5)], '#e6f6ff', 130)))
        b2, f2 = b, lambda x, y: (np.minimum(.95 - grid(x, y), shell(x, y)[0]), x / R * .8, y / HH * .8); p.part((b2, f2), '#e9edf3', line=.30, shade=.7)
    else: p.part((b, shell), glass, line=.5, grain=.12, tex=lambda x, y, nx, ny: -.34 * (grid(x, y) < .34) + .10 * ((np.floor(lon(x, y) * 4 + 40) + np.floor(lat(x, y) * 4)) % 2)); [window(p, x, y, q, on) for x, y, q, on in ((-28, 15, 2.4, 1), (-20.4, 15, 2.4, 1), (21, 27, 2, 0))]; p.part(box(17, 12, 27, 19, .8, .6), '#a9b0bd', shade=.6); panel(p, 18.8, 14); p.part(box(-2, 45, 2, 52, .6, .5), '#8b93a2'); p.part(ball(0, 53.4, 2), '#ff5a4a', glow='#ff6a50')
    p.part(box(-R - 5, -1, R + 5, 7, 1.4, 1), '#c3c8d2', seed=2); p.ink(lambda line, fill: [fill([(x, 1), (x + 2.6, 5.4), (x + 5, 5.4), (x + 2.4, 1)], '#e58a2a') for x in np.arange(-R - 1, R - 2, 9.4) if abs(x + 2) > 13])
    p.part(box(-10, -1, 10, 19, 3.4, 1.4), '#dfe3ea', seed=3); p.part(box(-6.4, -1, 6.4, 15.4, 2, .6), '#3a4454', shade=0); p.part(box(-5.4, 0, -.3, 14.4, .8, .5), '#8a95a8', shade=0); p.part(box(.3, 0, 5.4, 14.4, .8, .5), '#8a95a8', shade=0); p.part(box(-4, 8, -1.6, 12, .4, .1), '#ffdc8c', glow='#ffdc8c', shade=0, line=.2); p.part(box(1.6, 8, 4, 12, .4, .1), '#ffdc8c', glow='#ffdc8c', shade=0, line=.2)
    p.part(limb([(-R - 1, 6), (-R - 1, 16)], [.8, .6]), '#8b93a2'); p.part(ball(-R - 1, 17, 1.6), '#6ad0ff', glow='#7fdcff'); p.part(box(R - 8, 6, R + 3, 14, 1, .8), '#a9b0bd'); panel(p, R - 6, 8.4); p.foot(.35, 4)
def dish(p, v, r):
    m = dict(col='#aab1bd', line=.36, spec=.1)
    for x in (-15, 15): p.part(limb([(x, 0), (0, 32)], [1.5, 1.2]), **m)
    p.part(limb([(-10.6, 9), (10.6, 9)], [.8, .8]), **m); p.part(limb([(-6, 19), (6, 19)], [.7, .7]), **m); p.part(box(-21, -1, 21, 3, .8, .7), '#8b93a2'); p.part(limb([(0, 2), (0, 34)], [2.6, 2.2]), **m); p.part(box(-5, 28, 5, 37, 1.4, 1), '#c3c8d2')
    a = .72; c, s = np.cos(a), np.sin(a); O = (3, 44); T = lambda u, w: (O[0] - u * s * 1 + w * c, O[1] + u * c + w * s)
    p.part(ball(O[0] - 1.5, O[1] - 1.6, 9.5, 25, a), '#7e8695', line=.45); f0 = ball(O[0], O[1], 8.4, 25, a); p.part((f0[0], lambda x, y: (lambda t: (t[0], -t[1] * .8, -t[2] * .8))(f0[1](x, y))), '#eef1f6', line=.5, soft=.05, lift=.16, tex=lambda x, y, nx, ny: -.16 * (np.abs(np.hypot(nx, ny) - .42) < .022) - .16 * (np.abs(np.hypot(nx, ny) - .62) < .018) - .13 * (np.abs(np.sin(np.arctan2(((x - O[0]) * c + (y - O[1]) * s) / 8.4, (-(x - O[0]) * s + (y - O[1]) * c) / 25) * 4)) < .05), shade=0)
    e = T(0, 22); [p.part(limb([T(q, z), e], [.65, .5]), '#6d7583', line=.24, shade=.9) for q, z in ((18, 1), (-18, 1), (0, -6))]; p.part(ball(*e, 2.6), '#e9a13c', line=.34); p.part(ball(e[0] + 1.6, e[1] + 1.2, 1.1), '#ff5a4a', glow='#ff6a50', shade=0); p.part(box(9, 2.6, 19, 13, 1, .8), '#c3c8d2'); panel(p, 11, 6); p.ink(lambda line, fill: line([(9, 8), (4, 5), (1, 12)], '#3b414c', .6)); wear(p, 4, '#7d8494', -.7); p.foot(.35, 4)
def pod(p, v, r):
    def tank(x, y, l, q):
        p.part(((x - l, y - q, x + l, y + q), lambda X, Y: (np.minimum(q - np.abs(Y - y), l + q * .45 * np.sqrt(np.clip(1 - ((Y - y) / q) ** 2, 0, 1)) - np.abs(X - x)), np.sign(X - x) * np.clip((np.abs(X - x) - l) / (q * .5), 0, 1) * .8, (Y - y) / q * .97)), '#d3d7df', seed=3, line=.46, spec=.12)
        for u in (-.86, -.30, .30, .86): p.part(((x + u * l - 1, y - q - .7, x + u * l + 1, y + q + .7), lambda X, Y, u=u: (np.minimum(q + .7 - np.abs(Y - y), 1.1 - np.abs(X - x - u * l)), X * 0, (Y - y) / (q + .7) * .97)), '#8f97a5', line=.3, shade=.8)
        p.part(((x - 1, y - q, x + 1, y + q), lambda X, Y: (np.minimum(q - .1 - np.abs(Y - y), 1.5 - np.abs(X - x)), X * 0, (Y - y) / q * .97)), '#e58a2a', line=.24, shade=0); [window(p, x + u * l, y + q * .22, q * .17, on) for u, on in (((-.70, 1), (-.45, 1)) if v == 0 else ((.45, 1), (.70, 0)))]; g = .6 if v == 0 else -.58; p.part(box(x + g * l - 4, y - q * .45, x + g * l + 4, y + q * .35, .8, .6), '#a9b0bd', shade=.6); panel(p, x + g * l - 2.8, y - q * .2)
    if v == 0: tank(0, 13, 22, 12); p.part(box(-8, 23.4, 4, 29, 1, .8), '#a9b0bd'); panel(p, -6, 25)
    elif v == 1: tank(-1, 13, 23, 11.6); p.part(limb([(17, 24), (17, 38)], [.6, .5]), '#8b93a2'); p.part(limb([(13, 33), (21, 33)], [.4, .4]), '#8b93a2', shade=0); p.part(ball(17, 38.4, 1.3), '#ff5a4a', glow='#ff6a50')
    else:
        p.part(box(-22, 0, 22, 25, 5, 2.4), '#d3d7df', seed=6, line=.46); p.part(box(-22, 17.4, 22, 20, .2, .3), '#e58a2a', shade=0, line=.24); p.part(box(-18, 0, -7, 16, 2, .7), '#4b5566', shade=.4); p.part(box(-16.6, 0, -8.4, 14.4, 1.2, .8), '#98a2b3', shade=0); p.part(box(-1, 7, 15, 13.4, 1.4, .8), '#5b6474', shade=.4); [p.part(box(a, 8.2, a + 4.2, 12.2, .6, .3), c, shade=0, line=.2, glow=c if a < 9 else None) for a, c in ((0, '#ffdc8c'), (5, '#ffdc8c'), (10, '#294766'))]; p.part(box(6, 24.6, 17, 31, 1, .8), '#a9b0bd'); panel(p, 8, 26); p.part(limb([(-14, 25), (-14, 35)], [.7, .5]), '#8b93a2'); p.part(ball(-14, 36, 1.4), '#6ad0ff', glow='#7fdcff')
    for x in (-18, 18): p.part(poly([(x - 4.4, -1), (x - 2.2, 4), (x + 2.2, 4), (x + 4.4, -1)], .6), '#6d7583')
    p.on(lambda x, y, c: c * (1 - .34 * step(x, 9, 13) * (p.w > 0))[..., None] if v == 2 else c * (1 - .22 * step(x, 14, 22))[..., None])  # the side away from the sun
    wear(p, 3 + v, '#7d8494', -.6); p.foot(.35, 4)
def banner(p, v, r):
    p.part(boulder(0, -1.4, 13, 6.4, 8, 11), '#8f8d86', line=.36); p.part(limb([(0, 2), (0, 75)], [1.15, .95]), '#8c6a45', line=.34, tex=lambda x, y, nx, ny: (noise(x * 3, y * .2, .6, 2, 3) - .5) * .9)
    for y in (73, 48.4): p.part(box(-1.7, y, 1.7, y + 1.9, .4, .6), '#d6a743', shade=.5, line=.3)
    p.part(poly([(-1.6, 75), (-2.1, 77), (0, 80), (2.1, 77), (1.6, 75)], .9), '#efc55c', line=.34)
def cloth(p, v, r):
    """Flat torn banner; the game bends and shades it. The left edge is tied to the pole, the right end is in shreds."""
    W, H = p.w, p.h; _, x, y = p.win((-W, 0, W, H)); u, w = x / W + .5, 1 - y / H; n, f = noise(x, y, .12, 1), noise(x, y, .9, 2); end = np.full(x.shape, .955)
    for q, a, l in zip((.10, .27, .46, .63, .83, .96), (.05, .035, .06, .04, .05, .05), (.10, .28, .17, .32, .13, .22)): end = np.minimum(end, .955 - l * np.clip(1 - np.abs(w - q) / a, 0, 1) ** .8)
    d = np.minimum((end - u) * W, np.minimum(w, 1 - w) * H - .3)
    for a, b, q in ((.70, .30, 1.0), (.60, .74, .8), (.80, .58, .7)): d = np.minimum(d, np.hypot(x - (a - .5) * W, y - (1 - b) * H) - q * (.8 + .5 * n))
    c = hx('#cf3b2a') * (.94 + .14 * (n > .52))[..., None]; e = np.abs(w - .5); c = np.where(((e > .385) & (e < .445))[..., None], hx('#f2bf55'), c); g = u - .36 + e * .5; ch = ((g > 0) & (g < .085) | (g > .15) & (g < .235)) & (e < .27); c = np.where(ch[..., None], hx('#fbe9c4'), c)
    c = c * (1 + .035 * np.sign(np.sin(y * 9)) + .03 * np.sign(np.sin(x * 9)))[..., None]; c = c * (1 - .30 * step(f, .66, .68))[..., None]; c = c * np.where(u < .04, .62, 1)[..., None]; c = c * (1 - .45 * (1 - step(d, .25, .6)))[..., None]; p.rgb = np.clip(c, 0, 255); p.a = np.clip(d * S + .5, 0, 1)


def make(job):
    out, name, v = job; w, h, _ = SIZES[name]; p = Pic(w, h); globals()[name](p, v, np.random.default_rng(zlib.crc32(name.encode()) + v * 13)); p.image().save(f'{out}/prop-{name}-{v}.png'); return f'{name}-{v}'
if __name__ == '__main__':
    out, want = sys.argv[1], sys.argv[2].split(','); os.makedirs(out, exist_ok=True)
    with Pool(3) as q:
        for n in q.imap_unordered(make, [(out, k, v) for k, (_, _, n) in SIZES.items() for v in range(n) if {'all', k, f'{k}-{v}'} & set(want)]): print(n, flush=True)
