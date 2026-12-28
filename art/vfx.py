"""Paints the battle effects as flat 2D illustration: lumps with hard value steps, creases and a darker contour in their own colour.
No renderer and no blur. Usage: python vfx.py OUT [boom dirt smoke mush nova muzzle flame stills bits]; then pack_vfx.py OUT DEST"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw
OUT = sys.argv[1]; ONLY = sys.argv[2:]
os.makedirs(OUT, exist_ok=True)
SS = 2; L = np.array([-.56, -.66, .5]); TAU = np.pi * 2
hx = lambda s: np.array([[int(c[i:i + 2], 16) for i in (0, 2, 4)] for c in s.split()], float)
FIRE = hx('5a1512 a82a10 e2520f ff8a1c ffc13c ffe98a fffbe6')
SMOKE = hx('221c20 372f33 524748 74665f 9a897b')
SOIL = hx('484848 6b6b6b 919191 bcbcbc ececec'); PUFF = hx('8a8a8a a6a6a6 c4c4c4 e2e2e2 ffffff')
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def noise(h, w, cell, seed, ox=0., oy=0.):
    """smooth noise -1..1; ox, oy slide it"""
    g = np.random.default_rng(seed).uniform(-1, 1, (64, 64)); y = np.arange(h) / cell + oy; x = np.arange(w) / cell + ox
    yi, xi = np.floor(y).astype(int), np.floor(x).astype(int); fy, fx = y - yi, x - xi; fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None]
    p = lambda a, b: g[np.ix_((yi + a) % 64, (xi + b) % 64)]
    return (p(0, 0) * (1 - fx) + p(0, 1) * fx) * (1 - fy) + (p(1, 0) * (1 - fx) + p(1, 1) * fx) * fy


def shift(a, dy, dx, fill):
    b = np.full_like(a, fill); h, w = a.shape
    b[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = a[max(0, -dy):h - max(0, dy), max(0, -dx):w - max(0, dx)]; return b


def erode(m, r):
    o = m.copy()
    for k in range(12): o &= shift(m, round(np.sin(k * TAU / 12) * r), round(np.cos(k * TAU / 12) * r), False)
    return o


class Pic:
    """Lumps in a height buffer. All numbers in pixels of the finished cell."""
    def __init__(s, w, h, cx, cy, size, seed, warp=1., rough=1.):
        s.w, s.h = w, h; H, W = h * SS, w * SS; s.cx, s.cy, s.size = cx, cy, max(size, 4.)
        y, x = np.mgrid[0:H, 0:W].astype(float); s.y0, s.x0 = y / SS, x / SS; c = s.size * SS
        # the wobble of the edges is glued to the blast, so it grows with it and does not boil
        n = lambda k, sd: noise(H, W, c * k, sd, 20 - cx * SS / (c * k), 20 - cy * SS / (c * k))
        s.X = s.x0 + warp * s.size * (.05 * n(.3, seed) + .028 * rough * n(.11, seed + 1) + .012 * rough * n(.045, seed + 6)); s.Y = s.y0 + warp * s.size * (.05 * n(.3, seed + 2) + .028 * rough * n(.11, seed + 3) + .012 * rough * n(.045, seed + 7))
        s.j = n(.09, seed + 4) * .6 + n(.035, seed + 5) * .4
        s.z = np.full((H, W), -1e9); s.n = np.zeros((H, W, 3)); s.big = np.zeros((H, W, 3)); s.heat = np.full((H, W), -9.)
    def ball(s, x, y, r, z, heat, big, sx=1., sy=1., a=0.):
        if r < .6: return
        e = r * max(sx, sy) * 1.12 + 3; i0, i1, j0, j1 = [int(max(0, v * SS)) for v in (y - e, y + e, x - e, x + e)]
        if i1 <= i0 or j1 <= j0: return
        q = np.s_[i0:i1, j0:j1]; dx, dy = s.X[q] - x, s.Y[q] - y
        if not dx.size: return
        if a: dx, dy = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        dx, dy = dx / (r * sx), dy / (r * sy); d = dx * dx + dy * dy; nz = np.sqrt(np.clip(1 - d, 0, 1)); z1 = z + nz * r; m = (d < 1) & (z1 > s.z[q])
        if a: dx, dy = dx * np.cos(a) - dy * np.sin(a), dx * np.sin(a) + dy * np.cos(a)
        s.z[q][m] = z1[m]; s.heat[q][m] = heat; s.n[q][m] = np.stack([dx, dy, nz], -1)[m]; s.big[q][m] = big
    def lump(s, x, y, r, z, heat, seed, kids=9, sx=1., sy=1., a=0., big=None, gone=0.):
        """a ball that carries smaller balls: cauliflower. gone: it falls apart into its small ones, which shrink one after the other"""
        g = np.random.default_rng(seed); G = np.array([(x - s.cx) / s.size, (y - s.cy) / s.size, .5]) if big is None else np.array(big); G = G / max(1, np.linalg.norm(G))
        if gone >= 1: return
        s.ball(x, y, r * (1 - min(1, gone * 1.5)) ** .5, z, heat, G, sx, sy, a)
        for k in range(kids):
            t = (k + g.uniform(-.3, .3)) / kids * TAU * 1.618 * 2; f = g.uniform(.3, .98); u, v, q = np.cos(t) * f, np.sin(t) * f, np.sqrt(1 - f * f); w = r * (.8 + .5 * gone); c, d = u * w * sx, v * w * sy; l = g.uniform(0, .45)
            if a: c, d = c * np.cos(a) - d * np.sin(a), c * np.sin(a) + d * np.cos(a)
            s.ball(x + c, y + d, r * g.uniform(.34, .58) * (1 - np.clip((gone - l) / .55, 0, 1)) ** .6, z + q * r * .72, heat + g.uniform(-.1, .1), G * .6 + np.array([u, v, q]) * .4)
    def paint(s, ramp, fire=None, crease=.05, line=1.3, core=None):
        """value steps -> colour. fire: second ramp for hot lumps. Returns RGBA at full (doubled) size"""
        on = s.z > -1e8; N = s.n * .52 + s.big * .62; t = N @ L * .62 + .43 + s.j * .06
        h, w = on.shape; occ = np.zeros((h, w))
        for k in range(8):
            r = SS * 2.6; zz = shift(s.z, round(np.sin(k * TAU / 8) * r), round(np.cos(k * TAU / 8) * r), -1e9); occ = np.maximum(occ, zz - s.z)
        deep = on & (occ > s.size * crease)
        n = len(ramp); i = np.clip(np.floor(t * n), 0, n - 1).astype(int); i = np.where(deep, np.maximum(0, i - 1), i); rgb = ramp[i]
        if fire is not None:
            cx, cy = core or (s.cx, s.cy); d = np.hypot(s.x0 - cx, s.y0 - cy) / s.size; tow = -(s.n[..., 0] * (s.x0 - cx) + s.n[..., 1] * (s.y0 - cy)) / (s.size * np.maximum(d, .08))
            v = s.heat - .5 * d * d + .2 * tow + .16 * s.n[..., 2] + .06 * (t - .5) + s.j * .07; v = np.where(deep, v - .13, v)
            m = len(fire); q = np.clip(np.floor(v * m), 0, m - 1).astype(int); rgb = np.where((v > .06)[..., None], fire[q], rgb)
        if line:
            rim = on & ~erode(on, line * SS); rgb = np.where(rim[..., None], rgb * .6 + (ramp[0] if fire is None else fire[0]) * .12, rgb)
        return np.dstack([rgb, on * 255.])


def down(a, w=None, h=None):
    """premultiplied box reduction: clean edges, no ringing"""
    H, W = a.shape[:2]; h, w = h or H // SS, w or W // SS; k = H // h; al = a[..., 3:] / 255; p = np.dstack([a[..., :3] * al, a[..., 3:]]).reshape(h, k, w, k, 4).mean((1, 3))
    p[..., :3] /= np.maximum(p[..., 3:] / 255, 1e-3); return Image.fromarray(np.clip(p + .5, 0, 255).astype(np.uint8), 'RGBA')


def over(a, b):
    al = b[..., 3:] / 255; out = a.copy(); A = a[..., 3:] / 255; o = al + A * (1 - al); out[..., :3] = (b[..., :3] * al + a[..., :3] * A * (1 - al)) / np.maximum(o, 1e-6); out[..., 3:] = o * 255; return out


def layer(w, h): im = Image.new('RGBA', (w * SS, h * SS)); return im, ImageDraw.Draw(im)
rgbt = lambda c: tuple(int(v) for v in c) + (255,)
arr = lambda im: np.array(im).astype(float)


def star(d, x, y, n, r0, r1, seed, cols, scales, spin=0., aim=None, squeeze=1.):
    """a burst of blades, drawn as nested shapes so every value has a clean edge"""
    g = np.random.default_rng(seed); th = [(k + g.uniform(-.32, .32)) / n * TAU + spin for k in range(n)]; ln = [g.uniform(.5, 1) if k % 2 else g.uniform(.24, .55) for k in range(n)]
    if aim is not None: ln = [l * (.35 + .65 * max(0, np.cos(t - aim)) ** 2) for l, t in zip(ln, th)]
    for c, s in zip(cols, scales):
        p = []
        for k in range(n):
            t, u = th[k], (th[k] + (th[(k + 1) % n] + (TAU if k == n - 1 else 0))) / 2; R = r0 + (r1 - r0) * ln[k] * (s if s < 1 else 1) + (s - 1 if s > 1 else 0) * 0; q = r0 * (.62 + .38 * s)
            p += [(x + np.cos(t) * R * (1 if s >= 1 else .35 + .65 * s), y + np.sin(t) * R * (1 if s >= 1 else .35 + .65 * s) * squeeze), (x + np.cos(u) * q * s, y + np.sin(u) * q * s * squeeze)]
        d.polygon([(a * SS, b * SS) for a, b in p], fill=c)


def dash(d, x, y, a, l, w, c):
    """a drop with a pointed tail"""
    u, v = np.cos(a), np.sin(a); d.polygon([(px * SS, py * SS) for px, py in [(x - u * l, y - v * l), (x - v * w, y + u * w), (x + u * w * 1.6, y + v * w * 1.6), (x + v * w, y - u * w)]], fill=c)


def shard(d, x, y, r, a, seed, cols):
    """an angular splinter with three planes"""
    g = np.random.default_rng(seed); n = 6; p = [(x + np.cos(a + k * TAU / n) * r * q, y + np.sin(a + k * TAU / n) * r * q) for k, q in enumerate(g.uniform(.62, 1.15, n))]; m = (x + r * g.uniform(-.2, .2), y + r * g.uniform(-.25, .1))
    for k in range(n):
        A, B = p[k], p[(k + 1) % n]; nx, ny = (A[0] + B[0]) / 2 - x, (A[1] + B[1]) / 2 - y; l = (nx * L[0] + ny * L[1]) / max(1e-6, np.hypot(nx, ny)); d.polygon([(q[0] * SS, q[1] * SS) for q in (A, B, m)], fill=cols[min(len(cols) - 1, int((l * .5 + .5) * len(cols)))])


def save(n, i, a): (a if isinstance(a, Image.Image) else down(a)).save(f'{OUT}/{n}-{i:02d}.png')


def boom():
    S, N = 448, 16; c = S / 2; g = np.random.default_rng(11); K = 15
    th = [k / (K - 1) * TAU + g.uniform(-.25, .25) for k in range(K - 1)]; ra = g.uniform(.5, .78, K); rr = g.uniform(.27, .42, K); ht = g.uniform(-.12, .16, K); die = g.uniform(.62, .84, K); zz = g.uniform(-.3, .35, K)
    bits = [(g.uniform(0, TAU), g.uniform(.75, 1.2), g.uniform(3, 8), g.integers(999)) for _ in range(16)]; drops = [(g.uniform(0, TAU), g.uniform(.8, 1.25), g.uniform(1.6, 3.6)) for _ in range(26)]
    for f in range(N):
        t = f / (N - 1); im, d = layer(S, S); e = 1 - (1 - t) ** 3.4; R = 40 + 128 * e; up = 20 * t
        if f < 2: star(d, c, c, 22, [62, 88][f], [150, 214][f], 5, [rgbt(FIRE[k]) for k in (2, 3, 4, 6)], [1, .86, .7, .5], .1 * f); save('boom', f, arr(im)); continue
        P = Pic(S, S, c, c - up, R, 31, 1, 1 - .75 * sm(.25, .6, t))
        heat = 1.18 - 1.62 * sm(.05, .92, t)
        P.lump(c, c - up, R * .62, 0, heat + .12, 77, 11, gone=sm(.62, .98, t))
        for k in range(K - 1):
            q = sm(die[k] - .06, min(1.03, die[k] + .3), t); dist = ra[k] * R * (1 + .16 * sm(.5, 1, t)); r = rr[k] * R * (1.06 + .1 * t)
            P.lump(c + np.cos(th[k]) * dist, c - up + np.sin(th[k]) * dist * .86 - 16 * sm(.4, 1, t), r, zz[k] * R, heat + ht[k] - .1, 100 + k, 10, gone=q)
        a = P.paint(SMOKE, FIRE)
        if f < 5: star(d, c, c, 26, R * .7, 150 + 26 * f, 5, [rgbt(FIRE[3]), rgbt(FIRE[5])], [1, .8], .1)
        for th0, v, w in drops:
            u = R * .55 + (214 - R * .3) * v * e * .92; l = 34 * (1 - t) * v
            if f < 10 and u < 206: dash(d, c + np.cos(th0) * u, c + np.sin(th0) * u + 40 * t * t, th0, l, w * (1 - t * .9), rgbt(FIRE[5 if f < 5 else 4 if f < 8 else 3]))
        for th0, v, s, sd in bits:
            u = R * .5 + 190 * v * e * .8; x, y = c + np.cos(th0) * u, c + np.sin(th0) * u + 90 * t * t
            if 2 < f < 12 and np.hypot(x - c, y - c) < 212: shard(d, x, y, s * (1 - t * .5), th0 + t * 9, sd, [rgbt(q) for q in (SMOKE[0], SMOKE[1], SMOKE[2], FIRE[2] if f < 7 else SMOKE[3])])
        save('boom', f, over(arr(im), a) if f < 7 else over(a, arr(im)))


def dirt():
    W, H, N = 384, 448, 16; c = W / 2; base = H - 10; g = np.random.default_rng(14); J = 13
    an = np.linspace(-1, 1, J) * .86 + g.uniform(-.07, .07, J); ln = (1 - np.abs(an) ** 1.5 * .45) * np.where(np.arange(J) % 2, g.uniform(.5, .74, J), g.uniform(.82, 1.05, J)); wd = g.uniform(.8, 1.3, J)
    clods = [(g.uniform(-1.05, 1.05), g.uniform(.45, 1.12), g.uniform(3, 11), g.integers(999)) for _ in range(46)]
    for f in range(N):
        t = (f + .7) / N; im, d = layer(W, H); up = 1 - (1 - min(1, t / .4)) ** 2.6; fall = max(0, t - .36) / .64; P = Pic(W, H, c, base - 90, 130, 8, .9, 1.7)
        for j in range(J):  # jets: long drawn-out lumps that get thin and tear at the tip
            A, h = an[j], ln[j] * 385 * up; M = 9
            for k in range(M):
                q = (k + .6) / M; hh = h * q; y = base - hh * np.cos(A) + fall ** 1.6 * 300 * q ** 1.3; x = c + np.sin(A) * hh * (1 + .35 * t) + an[j] * 22; r = (25 * (1 - q) ** .8 + 3.5) * wd[j] * (.6 + .5 * up)
                if y < base + 4: P.lump(x, min(y, base - r * .3), r, 30 * (1 - abs(an[j])) - 90 * q - (j % 2) * 26, -9, j * 20 + k, 7, 2.3 - .9 * fall, .8, A - np.pi / 2 + .5 * fall * np.sign(A), [an[j] * .9 - .1, .55 - q * .9, .4], sm(.52 - .3 * q, 1.04 - .34 * q, t))
        for s in (-1, 1):  # heaps and dust at the foot, uneven on purpose
            for k in range(5): P.lump(c + s * (14 + (18 + 33 * k) * (.3 + .85 * up)), base - 8 - 9 * ((k * 3 + (s > 0)) % 3), (36 - 5 * k) * (.4 + .6 * up) * [.8, 1.15, .95][(k + (s > 0)) % 3], 64 - k, -9, 300 + k * 2 + s, 9, 1.25, .85, 0, [s * k * .18, .1, .5], sm(.6 + .04 * (4 - k), 1.03, t))
        a = P.paint(SOIL, None, .035); a[int((base + 3) * SS):, :, 3] = 0
        for A, v, s, sd in clods:
            x = c + np.sin(A) * v * 215 * (t ** .7); y = base - np.cos(A) * v * 1080 * t + 1080 * t * t * .92
            if y < base - 4 and 12 < x < W - 12 and y > 14:
                if f < 7: dash(d, x, y, np.arctan2(-np.cos(A) * v * 1080 + 1990 * t, np.sin(A) * v * 215), 5 * s * (1 - t), s * .5, rgbt(SOIL[1]))
                shard(d, x, y, s * (1 - .3 * t), A * 5 + t * 8, sd, [rgbt(q) for q in SOIL[[0, 1, 2, 4]]])
        save('dirt', f, over(a, arr(im)))


def smoke():
    S, N = 192, 12; c = S / 2
    for v in (0, 1):
        g = np.random.default_rng(60 + v); K = 7; th = [k / K * TAU + g.uniform(-.4, .4) for k in range(K)]; ra = g.uniform(.42, .72, K); rr = g.uniform(.3, .47, K); die = g.uniform(.35, .7, K)
        for f in range(N):
            t = f / (N - 1); R = 52 + 26 * (1 - (1 - t) ** 2); P = Pic(S, S, c, c, R, 40 + v * 9, 1, .15)
            P.lump(c, c, R * .6, 0, -9, 5 + v, 9, gone=sm(.4, 1.02, t))
            for k in range(K):
                q = sm(die[k] - .1, die[k] + .36, t); u = ra[k] * R * (1 + .22 * t); P.lump(c + np.cos(th[k]) * u, c + np.sin(th[k]) * u * .82, rr[k] * R, (k % 3 - 1) * 8, -9, 10 * v + k, 7, gone=q)
            save('smoke', v * N + f, P.paint(PUFF, None, .06, 1))


def mush():
    W, H, N = 480, 540, 20; c = W / 2; base = H - 16
    for f in range(N):
        t = (f + .4) / N; e = 1 - (1 - t) ** 2.3; top = 66 + 290 * e; R = 52 + 104 * e; cy = base - top; im, d = layer(W, H); heat = 1.2 - 1.42 * sm(0, .74, t); gone = sm(.74, 1.03, t)
        P = Pic(W, H, c, cy, R * 1.05, 91, 1, 1 - .75 * sm(.2, .5, t)); g = np.random.default_rng(3)
        for k in range(11):  # stem
            q = (k + .5) / 11; r = (27 + 92 * abs(q - .5) ** 2) * (.5 + .7 * e)
            P.lump(c + np.sin(k * 2.1 + t * 2) * 6, base - top * q * .95, r, -40 + k, heat * .8 - .12 + .34 * q * (1 - t), 500 + k, 8, 1.15, .95, 0, [0, .15, .5], sm(.7 + .12 * q, 1.02, t))
        for ring, (rad, n, zc) in enumerate([(1, 13, -8), (.62, 10, 30), (.25, 5, 52)]):  # rolling cap: upper side goes out and down, lower side goes in
            for k in range(n):
                a = (k + .5 * (ring % 2)) / n * TAU; x = np.cos(a) * rad; y = np.sin(a) * rad * .62 - (.26 if ring else .02); r = R * (.34 - .02 * ring) * g.uniform(.8, 1.2); die = sm(.68 + g.uniform(0, .14), 1.02, t); roll = t * 1.1
                P.lump(c + x * R * (1 + .05 * np.sin(roll + k)), cy + y * R + 6 * np.sin(k * 1.7 + roll * 3), r, zc + np.sin(a) * 26, heat + g.uniform(-.13, .13) + (.16 if y > .1 else -.04), 700 + ring * 40 + k, 10, gone=die)
        for s in (-1, 1):  # dust collar at the foot
            for k in range(6): P.lump(c + s * (16 + 34 * k * (.25 + .85 * e)), base - 12 - 5 * (k % 2), (38 - 4 * k) * (.5 + .6 * e) * g.uniform(.75, 1.2), 70 - k * 3, heat - .55, 900 + k * 2 + s, 8, 1.3, .85, 0, [s * k * .13, .05, .5], sm(.68 + .03 * (5 - k), 1.02, t))
        a = P.paint(SMOKE, FIRE, .04, 1.5, (c, cy + R * .25)); a[int((base + 6) * SS):, :, 3] = 0
        if f < 3: star(d, c, cy, 28, R * .9, R * 2.1, 9, [rgbt(FIRE[k]) for k in (3, 5)], [1, .8])
        save('mush', f, over(arr(im), a))


def nova():
    """torn crown of energy in greys; the game maps the greys to violet, teal and electric blue"""
    S, N = 320, 12; c = S / 2; G = hx('303030 5c5c5c 8c8c8c bebebe e6e6e6 ffffff'); g = np.random.default_rng(21); y, x = np.mgrid[0:S * SS, 0:S * SS] / SS - c; rho = np.hypot(x, y); K = 19
    pk = [(k / K * TAU + g.uniform(-.13, .13), g.uniform(.35, 1), g.uniform(.13, .24), g.uniform(.55, 1)) for k in range(K)]; n1, n2 = noise(S * SS, S * SS, 34, 3), noise(S * SS, S * SS, 13, 4)
    for f in range(N):
        t = (f + .5) / N; e = 1 - (1 - t) ** 2.8; R = 22 + 82 * e; th = np.arctan2(y, x) + .55 * rho / 150 + n1 * .05 * (rho > 8); out = np.zeros_like(rho)
        for a, l, w, _ in pk: dd = np.abs((th - a + np.pi) % TAU - np.pi); out = np.maximum(out, l * np.clip(1 - dd / w, 0, 1) ** 1.35)
        edge = R * (1 + .12 * n1 + .05 * n2) + out * 78 * np.sin(np.pi * min(1, .25 + t * .8)) ; hole = np.where(t > .3, (R * 1.42 + 34 * t) * sm(.26, 1.02, t) * (1 + .2 * n1 + .1 * n2), -1); on = (rho < edge) & (rho > hole)
        q = np.clip((rho - np.maximum(hole, 0)) / np.maximum(edge - np.maximum(hole, 0), 1), 0, 1) + n2 * .06; v = (1.12 - q * 1.05) if t < .3 else (1.05 - np.abs(q - .3) * 1.35); v = v - .25 * t
        i = np.clip(np.floor(v * 6), 0, 5).astype(int); rim = on & ~erode(on, 1.4 * SS); rgb = G[np.where(rim, 0, i)]; im, d = layer(S, S)
        for a, l, w, v0 in pk:
            u = R + 60 * v0 * e
            if 2 < f < 10 and u < 148: dash(d, c + np.cos(a - .5) * u, c + np.sin(a - .5) * u, a - .5, 18 * (1 - t), 4 * v0 * (1.1 - t), rgbt(G[4])); 
        save('nova', f, over(np.dstack([rgb, on * 255.]), arr(im)))


def muzzle():
    W, H = 320, 200; y0 = H / 2; x0 = 14
    for f in range(6):
        im, d = layer(W, H); t = f / 5
        def tongue(l, w, a, c, off=0.):
            u, v = np.cos(a), np.sin(a); p = [(0, -.32), (.16, -.8), (.36, -1), (.5, -.72), (.6, -.8), (.74, -.42), (.83, -.4), (1, 0), (.86, .3), (.72, .38), (.64, .74), (.5, .66), (.34, .96), (.15, .78), (0, .32)]
            d.polygon([((x0 + (off + q * l) * u - r * w * v) * SS, (y0 + (off + q * l) * v + r * w * u) * SS) for q, r in p], fill=rgbt(FIRE[c]))
        if f < 4:
            l, w = [(120, 30), (286, 54), (300, 48), (250, 34)][f]; k = [1, 1, .84, .5][f]
            for c, s in [(1, 1), (2, .93), (3, .8), (4, .62), (6, .42)][0 if f else 2:]:
                if f == 3 and c == 6: continue
                off = [0, 0, 18, 70][f]
                for a, q in [(-.5, .46), (.5, .46), (-.24, .66), (.24, .7)]: tongue(l * q * s * (.7 + .3 * k), w * .34 * s, a, c, off)
                tongue(l * s * (.98 if off < 50 else .72), w * s, 0, c, off)
            for k2, (a, u, q) in enumerate([(-.3, 200, 3.4), (.26, 230, 3), (-.12, 276, 3), (.1, 262, 2.6), (.42, 170, 3), (-.46, 180, 2.6)]):
                if f in (1, 2): u += 22 * (f - 1); dash(d, x0 + np.cos(a) * u, y0 + np.sin(a) * u, a, 30, q, rgbt(FIRE[4]))
            a = arr(im)
        if f >= 4:  # the jet tears off into slivers
            for a0, u, l, w in [(0, 120, 120, 16), (-.2, 90, 80, 10), (.22, 100, 84, 10), (-.36, 60, 50, 7), (.4, 66, 50, 7)]:
                for c, q in [(1, 1), (3, .66)] if f == 4 else [(2, .55)]: tongue(l * q, w * q, a0, c, u + 40 * (f - 4) + l * (1 - q) * .3)
            a = arr(im)
        save('muzzle', f, a)


def flame():
    W, H, N = 160, 240, 12; h, w = H * SS, W * SS; y, x = np.mgrid[0:h, 0:w] / SS; u = (x - W / 2) / (W / 2); v = 1 - y / (H - 6)
    def loop(cell, seed, t, sp):  # slides up by whole periods in one loop
        g = np.random.default_rng(seed).uniform(-1, 1, (sp * 2, 16)); yy = y / cell + t * sp; xx = x / cell + 3; yi, xi = np.floor(yy).astype(int), np.floor(xx).astype(int); fy, fx = yy - yi, xx - xi; fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx); p = lambda a, b: g[(yi + a) % sp, (xi + b) % 16]
        return (p(0, 0) * (1 - fx) + p(0, 1) * fx) * (1 - fy) + (p(1, 0) * (1 - fx) + p(1, 1) * fx) * fy
    for f in range(N):
        t = f / N; a, b, c = loop(62, 1, t, 3), loop(30, 2, t, 6), loop(15, 5, t, 10); uu = u + (a * .42 + b * .16) * np.clip(v, 0, 1) ** .8
        foot = np.clip(v * 9, 0, 1) ** .5; q = np.full_like(v, -9.)
        for x0, hh, ww in [(0, .97, .5), (-.4, .62, .34), (.42, .7, .33), (-.68, .36, .22), (.7, .4, .22)]:  # one tall tongue and four lower ones
            k = np.clip(1 - v / (hh * (1 + .1 * np.sin(TAU * (t + x0)))), 0, 1); q = np.maximum(q, (1 - np.abs(uu - x0 * (1 - v * .4)) / (ww * k ** .75 * (.55 + .45 * foot) + 1e-3)) * .85 + .1 * k + b * .2 * (v + .15) + c * .1 - .06 - (1 - foot) * .55 - 9 * (k <= 0))
        on = (q > 0) & (v > 0); i = np.clip(np.floor(q * 7.4), 0, 5).astype(int); i = np.clip(i, 0, 5 if f >= 0 else 0); rim = on & ~erode(on, 1.2 * SS)
        # small leftovers in the lowest strip would show as a straight cut
        save('flame', f, np.dstack([FIRE[np.where(rim, 1, np.maximum(i, 1))], on * 255.]))


def stills():
    S = 512; c = S / 2; names = []; Wt = lambda v: (v, v, v, 255)
    def put(i, a): save('still', i, a)
    im, d = layer(S, S)  # 0 bubble
    for r, v in [(236, 90), (226, 205)]: d.ellipse([(c - r) * SS, (c - r) * SS, (c + r) * SS, (c + r) * SS], fill=Wt(v))
    d.ellipse([(c - 200) * SS, (c - 212) * SS, (c + 208) * SS, (c + 196) * SS], fill=(150, 150, 150, 255)); d.ellipse([(c - 150) * SS, (c - 176) * SS, (c - 30) * SS, (c - 82) * SS], fill=Wt(255)); d.ellipse([(c + 80) * SS, (c + 90) * SS, (c + 130) * SS, (c + 130) * SS], fill=Wt(225)); put(0, arr(im))
    im, d = layer(S, S); star(d, c, c, 26, 86, 250, 12, [Wt(150), Wt(205), Wt(255)], [1, .84, .62]); put(1, arr(im))
    # 2 ring of current: jagged closed lines with forks
    im, d = layer(S, S); g = np.random.default_rng(8)
    def jag(R, amp, n, w, col, a0=0., a1=TAU):
        p = []; q = 0.
        for k in range(n + 1): a = a0 + (a1 - a0) * k / n; q = g.uniform(-amp, amp); p.append(((c + np.cos(a) * (R + q)) * SS, (c + np.sin(a) * (R + q)) * SS))
        if a1 - a0 > 6.2: p[-1] = p[0]
        return p
    lines = [(jag(204, 22, 46, 0, 0), 1.), (jag(190, 30, 34, 0, 0), .7)] + [(jag(R, 16, 9, 0, 0, a, a + g.uniform(.5, 1)), .6) for R, a in [(236, .4), (232, 2), (160, 3), (150, 5), (238, 4.4), (164, 1)]]
    for w, v in [(13, 95), (7, 175), (3.2, 255)]:
        for p, k in lines: d.line(p, fill=Wt(v), width=max(1, round(w * k * SS)), joint='curve')
    put(2, arr(im))
    # 3 swirl: blades that curl into the middle
    im, d = layer(S, S)
    for k in range(15):
        a0 = k / 15 * TAU + g.uniform(-.12, .12); r1 = g.uniform(190, 252); w0 = g.uniform(.1, .2)
        for s, v in [(1, 110), (.66, 180), (.32, 255)]:
            q = np.linspace(0, 1, 34); r = 66 + (r1 - 66) * q; a = a0 + 2.5 * (1 - q) ** 1.25; ww = w0 * s * np.sin(np.pi * np.clip(q * .93 + .05, 0, 1)) ** .8; d.polygon([((c + np.cos(b) * e) * SS, (c + np.sin(b) * e) * SS) for b, e in [*zip(a - ww, r), *zip((a + ww)[::-1], r[::-1])]], fill=Wt(v))
    put(3, arr(im))
    # 4 black hole: disc of light in steps, black ball, the ring in front
    y, x = np.mgrid[0:S * SS, 0:S * SS] / SS - c; r = np.hypot(x, y); ra = np.hypot(x, y * 4.6); n = noise(S * SS, S * SS, 40, 5) ; V = hx('3a1080 6a28d8 a45cff dcb0ff ffffff'); a = np.zeros((S * SS, S * SS, 4)); an = np.arctan2(y * 4.6, x)
    streak = .5 * np.sin(an * 5 + ra * .09) + .5 * np.sin(an * 3 - ra * .21 + 1)
    disc = (ra > 128) & (ra < 246 + 8 * n); q = np.clip(np.floor((1.08 - (ra - 128) / 120 + streak * .16) * 5), 0, 4).astype(int); a[disc] = np.dstack([V[q], np.full(q.shape, 255.)])[disc]
    for R, k in [(136, 1), (129, 2), (123, 4)]: m = r < R; a[m] = [*V[k], 255]
    a[r < 116] = [6, 2, 14, 255]; m = (r < 116) & (np.hypot(x + 14, y + 16) > 112); a[m & (x > 0)] = [40, 14, 84, 255]; m = disc & (y > 0); a[m] = np.dstack([V[q], np.full(q.shape, 255.)])[m]; put(4, a)
    # 5 plain disc: the dark mouth of a portal
    im, d = layer(S, S); d.ellipse([12 * SS, 12 * SS, (S - 12) * SS, (S - 12) * SS], fill=Wt(255)); put(5, arr(im))


def bits():
    """rocks and ice are cut from planes; metal keeps its old picture with harder light"""
    S = 160; old = Image.open('/tmp/s/ag/03/final/bits.png').convert('RGBA') if os.path.exists('/tmp/s/ag/03/final/bits.png') else None; RO = hx('565656 7a7a7a a0a0a0 c8c8c8 f2f2f2')
    for i in range(8):
        g = np.random.default_rng(70 + i); im, d = layer(S, S); n = 9; c = 80; R = 66; P = [(c + np.cos(k * TAU / n) * R * q * .98, c + np.sin(k * TAU / n) * R * q * (.72 + .05 * (i % 4))) for k, q in enumerate(g.uniform(.78, 1.08, n))]
        In = [(c - 7 + (x - c) * q, c - 9 + (y - c) * q) for (x, y), q in zip(P, g.uniform(.42, .66, n))]
        def tone(x, y, z=.0): m = np.hypot(x, y) or 1; return np.clip((x * L[0] + y * L[1]) / m * .5 + .5 + z, 0, .999)
        for k in range(n):
            A, B, C, D = P[k], P[(k + 1) % n], In[(k + 1) % n], In[k]; x, y = (A[0] + B[0]) / 2 - c, (A[1] + B[1]) / 2 - c; q = tone(x, y); d.polygon([(a * SS, b * SS) for a, b in (A, B, C, D)], fill=rgbt(RO[int(q * 5)])); d.polygon([(a * SS, b * SS) for a, b in (B, C, D)], fill=rgbt(RO[int(tone(x, y, g.uniform(-.14, .1)) * 5)]))
        d.polygon([(a * SS, b * SS) for a, b in In], fill=rgbt(RO[3])); k = i % n; d.polygon([(a * SS, b * SS) for a, b in (In[k], In[(k + 3) % n], In[(k + 5) % n])], fill=rgbt(RO[4]))
        for k in range(3): x, y = c + g.uniform(-26, 18), c + g.uniform(-22, 14); d.line([x * SS, y * SS, (x + g.uniform(8, 26)) * SS, (y + g.uniform(-6, 18)) * SS], fill=rgbt(RO[1]), width=3)
        d.line([(a * SS, b * SS) for a, b in P + P[:1]], fill=rgbt(RO[0] * .7), width=5, joint='curve'); save('bit', i, arr(im))
        if old:
            m = arr(old.crop((i * 128, 128, i * 128 + 128, 256)).resize((S, S), Image.LANCZOS)); l = m[..., :3].mean(-1) / 255; v = np.clip((l ** .7) * 1.25, 0, 1); q = (np.floor(v * 7) / 6 * .7 + v * .3).clip(0, 1); T = np.stack([.16 + q * .82, .17 + q * .82, .2 + q * .8], -1); al = np.clip((m[..., 3] - 90) * 2.4, 0, 255); save('bit', 8 + i, Image.fromarray(np.dstack([T * 255, al]).clip(0, 255).astype(np.uint8), 'RGBA'))
        IC = hx('1f6fae 4aa9de 8fd6f5 d3f4ff ffffff'); im, d = layer(S, S)
        def crys(x, y, a, l, w):  # a six sided prism seen from the side: dark, middle, light plane and a white edge
            u, v = np.sin(a), -np.cos(a); p = lambda q, r: ((x + u * q * l - v * r * w) * SS, (y + v * q * l + u * r * w) * SS)
            d.polygon([p(0, -.8), p(.76, -1), p(1, .05), p(.7, 1), p(0, .8)], fill=rgbt(IC[1])); d.polygon([p(0, -.8), p(.76, -1), p(1, .05), p(.72, -.25), p(0, -.3)], fill=rgbt(IC[3])); d.polygon([p(0, .3), p(.7, .42), p(1, .05), p(.7, 1), p(0, .8)], fill=rgbt(IC[0])); d.polygon([p(.72, -.25), p(1, .05), p(.7, .42)], fill=rgbt(IC[2])); d.line([p(0, -.3), p(.72, -.25), p(1, .05)], fill=rgbt(IC[4]), width=4); d.line([p(.12, -.6), p(.5, -.7)], fill=rgbt(IC[4]), width=6); d.line([p(0, .8), p(.7, 1), p(1, .05), p(.76, -1), p(0, -.8)], fill=rgbt(hx('155587')[0]), width=4, joint='curve')
        if i < 4: a = [.9, 1.9, 1.2, .3][i]; l = [130, 120, 136, 104][i]; crys(80 - np.sin(a) * l / 2, 80 + np.cos(a) * l / 2, a, l, [22, 27, 19, 34][i])
        else:
            for a, l, w in [[(0, 154, 17)], [(-.42, 104, 13), (.4, 112, 13), (0, 152, 18)], [(.3, 116, 14), (-.12, 150, 19)], [(-.5, 84, 12), (-.2, 124, 14), (.46, 96, 12), (.1, 150, 17)]][i - 4]: crys(80, 158, a, l, w)
        save('bit', 16 + i, arr(im))


if __name__ == '__main__':
    A = dict(boom=boom, dirt=dirt, smoke=smoke, mush=mush, nova=nova, muzzle=muzzle, flame=flame, stills=stills, bits=bits)
    for k in ONLY or A: A[k](); print(k, flush=True)
