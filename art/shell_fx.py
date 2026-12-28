"""The painter's part of shells and icons: flames, clouds, bolts and bursts in clean steps of colour, and the finish that gives a render its
planes of light, drawn edges and contour. Coordinates 0..1, y down."""
import numpy as np
DUST = ((0, (70, 44, 26)), (.5, (150, 104, 64)), (1, (214, 172, 122)))


PAD = .20  # room around the frame, so that no flame is cut off
def grid(n): v = (np.arange(n) + .5) / n * (1 + 2 * PAD) - PAD; return np.meshgrid(v, v)
def noise(x, y, seed):
    L = np.random.default_rng(seed).random((64, 64)); i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); g = lambda a, b: L[(j + b) & 63, (i + a) & 63]; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v
def fbm(x, y, seed, o=4): return sum(noise(x * 2 ** i, y * 2 ** i, seed + i) * .5 ** i for i in range(o)) / (2 - .5 ** (o - 1))
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def tint(t, a, pal): p = [q for q, _ in pal]; rgb = np.stack([np.interp(t, p, [c[i] / 255 for _, c in pal]) for i in range(3)], 2); return np.concatenate([rgb * a[..., None], a[..., None]], 2).astype(np.float32)


def bands(t, k=4, soft=.10):
    """Smooth values to k flat planes with a narrow edge between them, the way a painter lays colour down."""
    f = np.clip(t, 0, 1) * k; i = np.floor(f); return np.clip((i + step(.5 - soft * 1.5, .5 + soft * 1.5, f - i)) / k, 0, 1)
def main(i):
    """Keeps the largest connected piece: loose scraps read as dirt at 42 px."""
    m = i > 0; q = np.where(m, np.arange(i.size).reshape(i.shape) + 1, 0)
    while True:
        o = q
        for ax in (0, 1):
            for back in (0, 1):  # runs along each line take the largest label in one sweep
                r = np.flip(q, ax) if back else q; r = np.moveaxis(r, ax, 0).copy()
                for a in range(1, len(r)): r[a] = np.where(r[a] > 0, np.maximum(r[a], r[a - 1]), 0)
                r = np.moveaxis(r, 0, ax); q = np.flip(r, ax) if back else r
        if (q == o).all(): break
    n = np.bincount(q.ravel()); n[0] = 0; return np.where(m & (q != n.argmax()), -1, i) if m.any() else i
def flame(b, tip, w, seed=1, pal=DUST, ragged=1.0, lick=1.5):
    """A ragged plume (dust) from b to tip, w wide."""
    def go(n):
        X, Y = grid(n); d = np.subtract(tip, b); L = np.hypot(*d); d = d / L; s = ((X - b[0]) * d[0] + (Y - b[1]) * d[1]) / L; q = (-(X - b[0]) * d[1] + (Y - b[1]) * d[0]) / w; q = q + (fbm(s * 2.2 + 9, q * .6 + 5, seed, 2) - .5) * 1.0 * np.clip(s, 0, 1) * ragged
        m = fbm(s * 1.1 - 3 + 9, q * lick + 20, seed + 7, 2); W = np.sqrt(np.clip(s * 5 + .30, 0, 1)) * np.clip(1.02 - s, 0, 1) ** .55; i = W - np.abs(q) - (m - .36) * 2.2 * np.clip(s + .12, 0, 1) * ragged; i = np.where(s < -.12, -1, i) - np.clip(-s, 0, 1) * 4 - np.clip(s - .62, 0, 1) * 2.2
        i = main(i)
        return tint(bands(np.clip(i * 1.25 + .10 - .20 * np.clip(s, 0, 1), 0, 1), 5), step(0, .05, i), pal)
    return go
def lumps(balls, pal, seed=1, rough=.05, freq=9, glow=None, k=6):
    """A billowing cloud: round heads (x, y, radius, nearness) lit from the upper left and laid down in planes. glow = (y0, y1, palette) from below."""
    def go(n):
        X, Y = grid(n); X, Y = X + (fbm(X * freq, Y * freq, seed, 2) - .5) * rough * 2, Y + (fbm(X * freq + 30, Y * freq, seed + 3, 2) - .5) * rough * 2; H = np.full((n, n), -9.); N = np.zeros((n, n, 3)); R0 = np.full((n, n), -9.)
        for x, y, r, z in balls: u, v = (X - x) / r, (Y - y) / r; q = 1 - u * u - v * v; h = np.sqrt(np.clip(q, 0, 1)); d = np.where(q > 0, h * r + z, -9); t = d > H; H = np.where(t, d, H); N[t] = np.stack([u, v, h], 2)[t]; R0 = np.maximum(R0, q * r * n / 2 / (1 + 2 * PAD))
        e = np.clip(R0 / 1.5, 0, 1); li = np.clip((N @ np.array([-.50, -.72, .48])) * .62 + .40, 0, 1); hb = np.stack([np.roll(H, (a, b), (0, 1)) for a, b in ((-3, 0), (3, 0), (0, 3), (0, -3))]).max(0); li = li * (1 - .55 * step(.02, .09, hb - H)); c = tint(bands(li, k), e, pal)
        if glow: g = step(*glow[:2], Y + N[..., 1] * .10)[..., None]; c = c * (1 - g) + tint(bands(np.clip(1.15 - li * .75, 0, 1), k), e, glow[2]) * g
        return c
    return go
def poly(pts, col, edge=None, w=.02):
    """A flat shape with a contour, antialiased by its own size."""
    def go(n):
        from PIL import Image, ImageDraw; k = 3; o = np.zeros((n, n, 4), np.float32)
        for c, g in ((edge, w), (col, 0)):
            if c is None: continue
            im = Image.new('L', (n * k, n * k)); d = ImageDraw.Draw(im); q = [((x + PAD) / (1 + 2 * PAD) * n * k, (y + PAD) / (1 + 2 * PAD) * n * k) for x, y in pts]; d.polygon(q, fill=255)
            if g: d.line(q + q[:2], fill=255, width=int(2 * g * n * k / (1 + 2 * PAD)), joint='curve')
            a = np.asarray(im.resize((n, n), Image.BOX), np.float32)[..., None] / 255; o = np.concatenate([np.array(c, np.float32) / 255 * a, a], 2) + o * (1 - a)
        return o
    return go
def forged(pts, pal, round_=.016, edge=None):
    """A solid part from its outline: rounded rim lit from the upper left, flat face with a soft fall of light, in planes."""
    def go(n):
        m = poly(pts, (255, 255, 255))(n)[..., 3]; h = gauss(m, round_ * n / (1 + 2 * PAD)); gy, gx = np.gradient(h); k = round_ * n / (1 + 2 * PAD) * 2.2; X, Y = grid(n)
        li = .66 + (gx * .60 + gy * .80) * k * .62 - (X + Y - 1) * .16; return contour(tint(bands(li, 6), m, pal), 4, .16)
    return go
STEEL = ((0, (44, 54, 72)), (.3, (92, 106, 130)), (.55, (156, 172, 196)), (.8, (220, 232, 246)), (1, (255, 255, 255))); LEAF = ((0, (4, 84, 30)), (.3, (12, 146, 48)), (.55, (40, 206, 78)), (.8, (142, 250, 150)), (1, (236, 255, 226)))
def spanner(c, s, ang):
    """Outline of an open-ended spanner, 3.4 s long."""
    u = [(1.72, .46), (1.62, .60), (1.44, .70), (1.22, .74), (1.02, .69), (.86, .56), (.66, .33)]; o = [(1.66, .20)] + u + [(-x, z) for x, z in u[::-1]] + [(-1.66, .20), (-1.22, .24), (-1.06, 0), (-1.22, -.24), (-1.66, -.20)] + [(-x, -z) for x, z in u] + [(x, -z) for x, z in u[::-1]] + [(1.66, -.20), (1.22, -.24), (1.06, 0), (1.22, .24)]
    a, b = np.cos(np.radians(ang)), np.sin(np.radians(ang)); return [(c[0] + (x * a - z * b) * s, c[1] - (x * b + z * a) * s) for x, z in o]
def cross(c, a, b): return [(c[0] + x, c[1] + y) for x, y in ((-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b))]
def burst(c, r0, r1, k, seed, cols=((214, 44, 6), (255, 138, 16), (255, 222, 90))):
    """A jagged star of fire in three flat planes."""
    g = np.random.default_rng(seed); q = [(i * np.pi / k + g.uniform(-.05, .05), (r1 * g.uniform(.80, 1.0) if i % 2 else r0 * g.uniform(.9, 1.1))) for i in range(2 * k)]
    fs = [poly([(c[0] + np.cos(a) * r * z, c[1] + np.sin(a) * r * z) for a, r in q], col, (110, 14, 4) if j == 0 else None, .010) for j, (z, col) in enumerate(zip((1, .78, .52), cols))]
    def go(n):
        o = 0
        for f in fs: t = f(n); o = t + o * (1 - t[..., 3:4])
        return o
    return go
def zap(p, q, w=.05, seed=0, col=(236, 250, 255), edge=(24, 104, 255)):
    """A forked bolt as a drawn shape: thick at p, a point at q."""
    d = np.subtract(q, p); m = np.array([-d[1], d[0]]) / np.hypot(*d); g = 1 if seed % 2 else -1; at = lambda t, o: tuple(np.array(p) + d * t + m * o * w * g)
    return poly([at(0, -.7), at(.42, -1.5), at(.38, -.35), at(.75, -1.0), at(.70, -.1), at(1, 0), at(.58, 1.0), at(.62, .30), at(.24, 1.0), at(.28, .25), at(0, .8)], col, edge, .014)
def star(x, y, s, col=(190, 235, 255)):
    def go(n): X, Y = grid(n); u, v = np.abs(X - x) / s, np.abs(Y - y) / s; k = np.clip(1 - (np.sqrt(u) + np.sqrt(v)), 0, 1); k = np.clip(k * 5, 0, 1); return tint(k, k, ((0, col), (1, (255, 255, 255))))
    return go
def path(pts, w0, w1, col, a0=.0, a1=.9):
    """A ribbon through the points that widens and brightens to its end."""
    def go(n):
        X, Y = grid(n); P = np.array(pts); out = np.zeros((n, n)); c = np.zeros((n, n))
        for i, (x, y) in enumerate(P): t = i / (len(P) - 1); w = w0 + (w1 - w0) * t; d = np.hypot(X - x, Y - y) / w; k = np.clip((1 - d) * 9, 0, 1) * (a0 + (a1 - a0) * t); c = np.where(k > out, np.clip(1 - d * .9, 0, 1), c); out = np.maximum(out, k)
        return tint(c, out, ((0, col), (.55, tuple(min(255, int(v + (255 - v) * .35)) for v in col)), (1, (245, 255, 250))))
    return go
def ellipse(c, rx, ry, w, col, a=1):
    def go(n): X, Y = grid(n); d = np.abs(np.hypot((X - c[0]) / rx, (Y - c[1]) / ry) - 1) * ry; k = np.clip((1.2 - d / w) * 4, 0, 1) * a; return tint(k, k, ((0, col), (1, (170, 255, 215))))
    return go
def hop(x0, x1, y, h, n=90): return [(x0 + (x1 - x0) * t, y - 4 * h * t * (1 - t)) for t in np.linspace(0, 1, n)]
HOT = ((206, 40, 6), (255, 118, 12), (255, 200, 50), (255, 246, 190)); COLD = ((16, 60, 214), (34, 138, 255), (120, 214, 255), (240, 252, 255))
def fire(*tongues, cols=HOT, edge=(96, 12, 4)):
    """Drawn fire: tongues (root, tip, width, bend) that swing to a point, laid over each other plane by plane, so that they melt into one flame."""
    def shape(b, tip, w, bend, z):
        d = np.subtract(tip, b); m = np.array([-d[1], d[0]]) / np.hypot(*d); t = np.linspace(0, 1, 40); q = w * z ** 1.15 * np.minimum(1, (t * 5 + .18)) ** .5 * (1 - t) ** .72 * (1 + .25 * np.sin(t * 5)); c = np.array(b) + np.outer(t * (.35 + .65 * z), d) + np.outer(bend * np.sin(t * 4.4) * t, m)
        return [tuple(v) for v in np.concatenate([c + q[:, None] * m, (c - q[:, None] * m)[::-1]])]
    fs = [poly(shape(*g, 1), edge, edge, .010) for g in tongues] + [poly(shape(*g, z), col) for z, col in zip((1, .76, .52, .30), cols) for g in tongues]
    def go(n):
        o = 0
        for f in fs: t = f(n); o = t + o * (1 - t[..., 3:4])
        return o
    return go
STORM = ((0, (30, 38, 74)), (.35, (62, 78, 128)), (.65, (112, 136, 188)), (1, (206, 222, 246))); TOXIC = ((0, (22, 66, 6)), (.35, (58, 134, 10)), (.65, (126, 206, 26)), (1, (222, 255, 120)))
ASH = ((0, (58, 18, 16)), (.30, (116, 42, 26)), (.55, (186, 80, 34)), (.8, (238, 144, 64)), (1, (255, 214, 142))); EMBER = ((0, (206, 40, 4)), (.35, (250, 104, 8)), (.7, (255, 190, 36)), (1, (255, 248, 170)))
CAP = [(.50, .20, .20, .10), (.27, .30, .17, .04), (.73, .30, .17, .04), (.14, .40, .12, 0), (.86, .40, .12, 0), (.37, .40, .13, .12), (.63, .40, .13, .12), (.50, .43, .13, .14)]; STEM = [(.50, .56, .10, 0), (.49, .66, .105, .01), (.51, .76, .12, .0)]; FOOT = [(.50, .90, .13, .06), (.33, .91, .11, .04), (.67, .91, .11, .04), (.19, .93, .08, 0), (.81, .93, .08, 0)]
FX = {  # name: (behind, in front)
    'icon-w-STANDARD': ([fire(((.38, .62), (.10, .66), .09, -.03), ((.38, .62), (.34, .92), .09, .03), ((.40, .60), (.05, .97), .115, .03))], []),
    'icon-w-HEAVY': ([fire(((.38, .60), (.04, .62), .12, -.04), ((.42, .64), (.38, .98), .12, .04), ((.41, .60), (.02, 1.0), .16, .04))], []),
    'icon-w-TRIPLE': ([fire(((.24, .55), (.02, .80), .055, .02), ((.29, .67), (.03, .99), .065, .02), ((.36, .76), (.18, 1.02), .055, -.02))], []),
    'icon-w-CLUSTER_BOMB': ([burst((.52, .48), .26, .47, 9, 4)], []),
    'icon-w-NAPALM': ([fire(((.30, .86), (.12, .22), .15, .05), ((.70, .86), (.95, .28), .15, -.05), ((.40, .88), (.36, -.03), .17, .06), ((.62, .88), (.74, .02), .16, -.06), ((.50, .84), (.02, .62), .12, .05), ((.52, .84), (1.02, .60), .12, -.05))], [fire(((.34, .97), (.22, .66), .10, .03), ((.70, .97), (.84, .64), .10, -.03), ((.53, .99), (.54, .70), .13, .03))]),
    'icon-w-ICE': ([], [star(.84, .16, .13), star(.14, .28, .09)]),
    'icon-w-EMP': ([zap((.5 + .20 * np.cos(np.radians(a)), .5 - .20 * np.sin(np.radians(a))), (.5 + r * np.cos(np.radians(a)), .5 - r * np.sin(np.radians(a))), .055, i) for i, (a, r) in enumerate(((8, .54), (78, .50), (128, .56), (188, .54), (258, .50), (308, .56)))], []),
    'icon-w-DRILL': ([flame((.72, .80), (1.04, .34), .15, 8, DUST), flame((.60, .82), (.06, .70), .15, 8, DUST)], []),
    'icon-w-BOUNCE': ([ellipse((.25, .90), .22, .070, .016, (70, 255, 180), 1), path([(.25 + .36 * t, .88 - .52 * (2 * t - t * t) ** .9) for t in np.linspace(0, 1, 90)], .03, .15, (24, 200, 132), .55, .95), path(hop(-.12, .25, .88, .34)[40:], .05, .03, (24, 200, 132), .3, .6)], []),
    'icon-w-BLACK_HOLE': ([], [star(.80, .28, .10, (230, 190, 255))]),
    'icon-w-NUKE': ([lumps(STEM, ASH, 4, .018, 9, (.60, .86, EMBER)), lumps(FOOT, ASH, 6, .016, 10, (.80, 1.02, EMBER)), lumps(CAP, ASH, 3, .020, 8, (.38, .56, EMBER))], []),
    'icon-w-AIR_STRIKE': ([], []),
    'icon-w-LIGHTNING': ([lumps([(.50, .23, .20, .10), (.28, .31, .17, .04), (.73, .31, .17, .04), (.14, .39, .11, 0), (.87, .39, .11, 0), (.38, .39, .13, .10), (.62, .40, .13, .10)], STORM, 7, .016, 9)], []),
    'icon-w-POISON': ([lumps([(.60, .20, .19, .05), (.36, .27, .15, .02), (.80, .36, .15, .06), (.92, .54, .09, .02), (.20, .44, .13, .05), (.10, .60, .08, 0), (.24, .66, .13, .02), (.40, .82, .15, .05), (.22, .84, .09, .03), (.64, .80, .16, .03), (.83, .70, .12, .05), (.46, .10, .08, .06), (.78, .17, .07, .06)], TOXIC, 5, .024, 9)], []),
    'icon-w-METEOR': ([fire(((.52, .74), (.0, .44), .14, -.04), ((.76, .52), (.46, .0), .14, .04), ((.62, .62), (.02, .02), .25, .05), ((.56, .68), (.01, .24), .15, -.03), ((.70, .56), (.26, .01), .15, .03))], []),
    'icon-i-REPAIR': ([forged(spanner((.45, .45), .30, 45), STEEL)], [forged(cross((.75, .75), .22, .085), LEAF, .012)]), 'icon-i-SHIELD': ([], [star(.70, .22, .11)]), 'icon-i-DOUBLE': ([], []), 'icon-i-FUEL': ([], []), 'icon-i-AMMO': ([], []),
    'icon-s-OVERDRIVE': ([fire(((.50, .34), (.04, .22), .10, .03), ((.50, .68), (.04, .80), .10, -.03), ((.56, .5), (-.06, .52), .20, .04))], []),
    'icon-s-FLAME_LINE': ([], [fire(((.44, .57), (.70, .04), .11, -.04), ((.47, .60), (1.02, .40), .11, .04), ((.43, .58), (1.02, .02), .20, .05))]),
    'icon-fly': ([fire(((.36, .62), (.02, .90), .055, .02), ((.44, .66), (.10, .99), .055, -.02), cols=COLD, edge=(8, 24, 110))], [])}


def apply(n, im, over):
    N = im.shape[0]; back, front = FX.get(n, ([], [])); out = np.zeros_like(im)
    for f in back: out = over(contour(f(N), 2.2, .42), out)
    out = over(im, out)
    for f in front: out = over(contour(f(N), 2.2, .42), out)
    return out.astype(np.float32)


# ------------------------------------------------------------------ the finish; im is premultiplied, sizes in pixels of the render
def gauss(a, r):
    k = np.arange(-int(3 * r + 1), int(3 * r + 1) + 1); w = np.exp(-k * k / (2 * r * r)); w /= w.sum()
    for ax in (0, 1): p = [(len(k) // 2,) * 2 if i == ax else (0, 0) for i in range(a.ndim)]; b = np.pad(a, p); a = sum(v * np.take(b, np.arange(i, i + a.shape[ax]), ax) for i, v in enumerate(w))
    return a.astype(np.float32)
def shift(a, d):
    """Moves a picture by (dy, dx); what comes in from outside is empty."""
    o = np.zeros_like(a); (y, x), (h, w) = d, a.shape[:2]; o[max(y, 0):h + min(y, 0), max(x, 0):w + min(x, 0)] = a[max(-y, 0):h + min(-y, 0), max(-x, 0):w + min(-x, 0)]; return o
def flatten(rgb, a, r=2, s=.09, times=2):
    """Bilateral: takes the grain out of a surface and leaves its edges."""
    for _ in range(times):
        o = np.zeros_like(rgb); W = np.zeros(a.shape, np.float32)
        for i in range(-r, r + 1):
            for j in range(-r, r + 1): q = shift(rgb, (i, j)); w = shift(a, (i, j)) * np.exp(-((q - rgb) ** 2).sum(2, keepdims=True) / (2 * s * s)) + 1e-5; o += q * w; W += w
        rgb = o / W
    return rgb
def contour(im, w=3.0, dark=.30):
    """Grows the shape by w pixels in a deep tone of its own colour."""
    a = im[..., 3:4]; r = int(w + 1); g = a.copy()
    for i in range(-r, r + 1):
        for j in range(-r, r + 1): g = np.maximum(g, shift(a, (i, j)) * np.clip(w + .5 - np.hypot(i, j), 0, 1))
    b = gauss(im, 3); c = b[..., :3] / np.maximum(b[..., 3:4], 1e-3); y = c.mean(2, keepdims=True); c = np.clip(y + (c - y) * 1.35, 0, 1) * dark; return im + np.concatenate([c * g, g], 2) * (1 - a)
def paint_over(im, glow, planes=7, w=3.0, smooth=.09):
    """im as rendered, glow = 0..1 where it shines by itself."""
    a = np.maximum(im[..., 3:4], 1e-3); rgb = flatten(np.clip(im[..., :3] / a, 0, 1), im[..., 3:4], 2, smooth, 2 if smooth < .1 else 5); A = im[..., 3]
    y = rgb @ np.array([.3, .59, .11], np.float32); f = gauss(np.stack([y * A, A], 2), 5); f1 = gauss(np.stack([y * A, A], 2), 1.3); lo, hi = f[..., 0] / np.maximum(f[..., 1], .02), f1[..., 0] / np.maximum(f1[..., 1], .02)
    t = y * .45 + bands(y, planes, .22) * .55; t = t + (hi - lo) * .75 * (1 - .6 * glow) + (y - hi) * .6; t = np.clip(t, 0, 1); t = t + (t - .42) * t * (1 - t) * 1.1; t = np.clip(t * 1.10 + .015, 0, 1)  # planes, then creases and ridges, then punch
    c = rgb * (np.clip(t, .0, 1) / np.maximum(y, .03))[..., None]; g = t[..., None]; G = glow[..., None]; g = g * (1 - .10 * G); c = g + (c * (1 - .10 * G) - g) * (1.22 + .45 * G); over = np.maximum(c.max(2, keepdims=True) - 1, 0); c = np.clip(c, 0, 1) + over * .30
    # a drawn edge inside the shape: light where the sun comes from, cool from the back right
    lit = lambda dx, dy: np.clip(A - shift(A, (dy, dx)), 0, 1); k = (1 - glow)[..., None]
    c = c + (np.array([1, .95, .82]) - c) * (gauss(lit(4, 4), .8) * .62)[..., None] * k; c = c + (np.array([.50, .74, 1]) - c) * (gauss(lit(-3, -3), .8) * .45)[..., None] * k
    return contour(np.concatenate([np.clip(c, 0, 1) * im[..., 3:4], im[..., 3:4]], 2).astype(np.float32), w)
