"""Flames, sparks, trails and halos painted with noise behind and in front of an icon. Coordinates 0..1, y down."""
import numpy as np
FIRE = ((0, (150, 12, 0)), (.30, (232, 52, 4)), (.55, (255, 132, 14)), (.80, (255, 210, 70)), (1, (255, 246, 205)))
BLUE = ((0, (0, 40, 190)), (.4, (20, 120, 255)), (.75, (110, 215, 255)), (1, (240, 252, 255))); DUST = ((0, (70, 44, 26)), (.5, (150, 104, 64)), (1, (214, 172, 122)))


def grid(n): v = (np.arange(n) + .5) / n; return np.meshgrid(v, v)
def noise(x, y, seed):
    L = np.random.default_rng(seed).random((64, 64)); i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); g = lambda a, b: L[(j + b) & 63, (i + a) & 63]; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v
def fbm(x, y, seed, o=4): return sum(noise(x * 2 ** i, y * 2 ** i, seed + i) * .5 ** i for i in range(o)) / (2 - .5 ** (o - 1))
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def tint(t, a, pal): p = [q for q, _ in pal]; rgb = np.stack([np.interp(t, p, [c[i] / 255 for _, c in pal]) for i in range(3)], 2); return np.concatenate([rgb * a[..., None], a[..., None]], 2).astype(np.float32)


def flame(b, tip, w, seed=1, pal=FIRE, ragged=1.0, lick=2.6):
    """A tongue of fire from b to tip, w wide."""
    def go(n):
        X, Y = grid(n); d = np.subtract(tip, b); L = np.hypot(*d); d = d / L; s = ((X - b[0]) * d[0] + (Y - b[1]) * d[1]) / L; q = (-(X - b[0]) * d[1] + (Y - b[1]) * d[0]) / w; q = q + (fbm(s * 2.6 + 9, q * .8 + 5, seed) - .5) * 1.15 * np.clip(s, 0, 1) * ragged
        m = fbm(s * 1.5 - 3 + 9, q * lick + 20, seed + 7); W = np.sqrt(np.clip(s * 5 + .30, 0, 1)) * np.clip(1.02 - s, 0, 1) ** .55; i = W - np.abs(q) - (m - .36) * 2.0 * np.clip(s + .12, 0, 1) * ragged; i = np.where(s < -.12, -1, i) - np.clip(-s, 0, 1) * 4
        return tint(np.clip(i * 1.15 + .12 - .22 * np.clip(s, 0, 1), 0, 1), step(0, .22, i), pal)
    return go
def halo(c, r, col, a=.5, p=1.6):
    def go(n): X, Y = grid(n); k = np.clip(1 - np.hypot(X - c[0], Y - c[1]) / r, 0, 1) ** p * a; return tint(k, k, ((0, col), (1, col)))
    return go
def sparks(c, r0, r1, k, col, seed=2, size=.010, arc=(0, 360), tail=2.2):
    def go(n):
        X, Y = grid(n); g = np.random.default_rng(seed); out = np.zeros((n, n))
        for _ in range(k): a = np.radians(g.uniform(*arc)); r = g.uniform(r0, r1); s = size * g.uniform(.45, 1.25); u, v = X - c[0] - r * np.cos(a), Y - c[1] - r * np.sin(a); l, t = (u * np.cos(a) + v * np.sin(a)) / tail, -u * np.sin(a) + v * np.cos(a); out = np.maximum(out, np.clip(1.5 - np.hypot(l, t) / s, 0, 1))
        return tint(out, out, ((0, col), (.6, col), (1, (255, 255, 235))))
    return go
def star(x, y, s, col=(190, 235, 255)):
    def go(n): X, Y = grid(n); u, v = np.abs(X - x) / s, np.abs(Y - y) / s; k = np.clip(1 - (np.sqrt(u) + np.sqrt(v)), 0, 1); k = np.clip(k * 2.6, 0, 1); return tint(k, k, ((0, col), (1, (255, 255, 255))))
    return go
def path(pts, w0, w1, col, a0=.0, a1=.9):
    """A ribbon through the points that widens and brightens to its end."""
    def go(n):
        X, Y = grid(n); P = np.array(pts); out = np.zeros((n, n)); c = np.zeros((n, n))
        for i, (x, y) in enumerate(P): t = i / (len(P) - 1); w = w0 + (w1 - w0) * t; d = np.hypot(X - x, Y - y) / w; k = np.clip((1 - d) * 3, 0, 1) * (a0 + (a1 - a0) * t); c = np.where(k > out, np.clip(1 - d * .9, 0, 1), c); out = np.maximum(out, k)
        return tint(c, out, ((0, col), (.55, tuple(min(255, int(v + (255 - v) * .35)) for v in col)), (1, (245, 255, 250))))
    return go
def ellipse(c, rx, ry, w, col, a=1):
    def go(n): X, Y = grid(n); d = np.abs(np.hypot((X - c[0]) / rx, (Y - c[1]) / ry) - 1) * ry; k = np.clip(1.6 - d / w, 0, 1) * a; return tint(k, k, ((0, col), (1, (235, 255, 245))))
    return go
def hop(x0, x1, y, h, n=90): return [(x0 + (x1 - x0) * t, y - 4 * h * t * (1 - t)) for t in np.linspace(0, 1, n)]
def cup(fx):
    """Rounds a wall of fire off at the bottom."""
    def go(n): X, Y = grid(n); return (fx(n) * step(.0, .05, .985 - 1.5 * (X - .5) ** 2 - Y)[..., None]).astype(np.float32)
    go.__qualname__ = 'flame-cup'; return go


F = (255, 110, 20)
SHADE = ((0, (30, 6, 70)), (.6, (96, 34, 200)), (1, (180, 120, 255)))
FX = {  # name: (behind, in front)
    'icon-w-STANDARD': ([halo((.5, .5), .5, F, .30), flame((.34, .66), (.0, 1.0), .16, 3)], [sparks((.3, .7), .05, .34, 12, (255, 170, 60), 4, .008, (95, 175))]),
    'icon-w-HEAVY': ([halo((.5, .5), .52, (255, 60, 10), .36), flame((.36, .64), (-.03, 1.03), .24, 5)], [sparks((.3, .7), .05, .36, 14, (255, 150, 50), 8, .009, (90, 180))]),
    'icon-w-TRIPLE': ([halo((.45, .55), .5, (255, 170, 30), .30), flame((.22, .57), (.0, .98), .07, 3), flame((.27, .68), (.02, 1.0), .08, 9), flame((.34, .75), (-.02, .93), .07, 5)], []),
    'icon-w-CLUSTER_BOMB': ([halo((.56, .46), .5, (255, 150, 30), .42), flame((.46, .54), (.98, .02), .30, 11, ragged=1.2)], [sparks((.52, .5), .10, .48, 20, (255, 190, 70), 3, .010, (-95, 5))]),
    'icon-w-NAPALM': ([halo((.5, .5), .52, F, .40), cup(flame((.42, .92), (.32, .0), .30, 14)), cup(flame((.60, .92), (.74, .10), .27, 21)), cup(flame((.27, .86), (.06, .34), .16, 4)), cup(flame((.76, .86), (.95, .36), .15, 6))], [cup(flame((.34, .97), (.24, .62), .15, 31)), cup(flame((.56, 1.0), (.58, .68), .19, 33)), cup(flame((.74, .95), (.82, .62), .12, 35)), sparks((.5, .5), .2, .48, 12, (255, 200, 90), 5, .008, (200, 340))]),
    'icon-w-ICE': ([halo((.5, .5), .52, (60, 160, 255), .50)], [star(.86, .16, .13), star(.16, .24, .09), star(.80, .82, .08), sparks((.5, .5), .30, .48, 16, (190, 235, 255), 6, .007, tail=1)]),
    'icon-w-EMP': ([halo((.5, .5), .52, (40, 110, 255), .62)], []),
    'icon-w-DRILL': ([halo((.66, .70), .42, (214, 150, 80), .55), flame((.68, .78), (.98, .28), .20, 6, DUST), flame((.62, .82), (.08, .74), .15, 8, DUST)], [sparks((.70, .74), .06, .32, 16, (255, 190, 80), 9, .008, (170, 370))]),
    'icon-w-BOUNCE': ([halo((.6, .4), .45, (60, 240, 160), .32), ellipse((.27, .90), .20, .055, .012, (70, 255, 180), .9), ellipse((.27, .90), .11, .028, .010, (70, 255, 180), .9), path([(.27 + .36 * t, .90 - .54 * (2 * t - t * t) ** .9) for t in np.linspace(0, 1, 60)], .03, .15, (24, 200, 132), .10, .62), path(hop(-.12, .27, .90, .34)[40:], .05, .028, (24, 200, 132), .0, .55)], []),
    'icon-w-BLACK_HOLE': ([halo((.5, .5), .52, (140, 40, 255), .55)], [star(.80, .28, .09, (230, 190, 255)), star(.2, .64, .07, (230, 190, 255))]),
    'icon-w-NUKE': ([halo((.5, .42), .52, (255, 130, 30), .50)], []),
    'icon-w-AIR_STRIKE': ([halo((.5, .84), .42, (255, 30, 40), .45), path([(.13 + .06 * t, .0 + .12 * t) for t in np.linspace(0, 1, 20)], .01, .03, (220, 230, 240), 0, .5)], []),
    'icon-w-LIGHTNING': ([halo((.5, .5), .52, (70, 120, 255), .50), halo((.52, .66), .30, (255, 190, 60), .5)], []),
    'icon-w-POISON': ([halo((.5, .55), .52, (110, 230, 20), .40)], [sparks((.5, .5), .28, .46, 9, (190, 255, 80), 12, .015, (180, 360), 1)]),
    'icon-w-METEOR': ([halo((.6, .6), .52, F, .42), flame((.70, .70), (-.02, -.02), .30, 17, ragged=1.15), flame((.60, .78), (.0, .30), .13, 5), flame((.78, .60), (.36, .0), .13, 8)], [sparks((.6, .6), .18, .55, 14, (255, 190, 80), 5, .010, (190, 260))]),
    'icon-i-REPAIR': ([halo((.5, .5), .50, (40, 230, 90), .32)], [star(.24, .2, .10, (210, 255, 220))]), 'icon-i-SHIELD': ([halo((.5, .5), .52, (40, 140, 255), .50)], [star(.70, .20, .12)]),
    'icon-i-TELEPORT': ([halo((.5, .5), .52, (150, 60, 255), .50)], [sparks((.5, .5), .12, .46, 18, (225, 170, 255), 4, .008)]), 'icon-i-DOUBLE': ([halo((.5, .5), .52, (255, 50, 20), .50)], [star(.80, .52, .11, (255, 240, 190))]),
    'icon-i-WIND_STOP': ([halo((.45, .45), .50, (90, 180, 230), .28)], []), 'icon-i-VISION': ([halo((.5, .5), .50, (20, 200, 240), .36)], []), 'icon-i-FUEL': ([halo((.5, .5), .50, (255, 140, 20), .32)], [star(.70, .14, .10, (255, 240, 200))]), 'icon-i-AMMO': ([halo((.5, .45), .50, (255, 150, 40), .30)], [star(.5, .14, .11, (255, 240, 200))]),
    'icon-s-SHIELD_WALL': ([halo((.5, .5), .52, (255, 130, 30), .34)], [sparks((.5, .45), .12, .46, 10, (255, 200, 90), 7, .009)]),
    'icon-s-OVERDRIVE': ([halo((.55, .5), .50, (255, 120, 10), .45), flame((.44, .5), (-.04, .5), .36, 13, ragged=1.3)], [sparks((.6, .5), .3, .58, 14, (255, 200, 90), 6, .009, (150, 210), 4)]),
    'icon-s-CLOAK': ([halo((.5, .45), .52, (140, 50, 255), .50), flame((.30, .98), (.04, .30), .15, 3, ((0, (40, 8, 90)), (.6, (110, 40, 220)), (1, (190, 130, 255)))), flame((.72, .98), (.97, .30), .15, 6, ((0, (40, 8, 90)), (.6, (110, 40, 220)), (1, (190, 130, 255))))], [cup(flame((.27, .96), (.14, .60), .16, 41, SHADE)), cup(flame((.50, .99), (.54, .74), .24, 44, SHADE)), cup(flame((.75, .96), (.90, .62), .15, 47, SHADE))]),
    'icon-s-PULSE': ([halo((.5, .40), .52, (40, 130, 255), .55)], []), 'icon-s-FLAME_LINE': ([halo((.6, .45), .52, F, .42)], [flame((.42, .58), (1.04, .0), .30, 12, ragged=1.1), sparks((.45, .56), .2, .6, 14, (255, 200, 90), 5, .009, (-65, 0))]),
    'icon-s-BALLISTIC_EYE': ([halo((.5, .5), .52, (255, 140, 20), .40)], [star(.36, .34, .10, (255, 245, 220))]),
    'icon-fly': ([halo((.5, .5), .50, (60, 150, 255), .35), flame((.34, .62), (-.02, .88), .07, 3, BLUE, .6), flame((.42, .66), (.06, .96), .07, 7, BLUE, .6)], [])}


def apply(n, im, over, blur):
    N = im.shape[0]; back, front = FX.get(n, ([], [])); out = np.zeros_like(im)
    for f in back: out = over(f(N), out)
    if any(f.__qualname__.startswith('flame') for f in back): out = over(blur(out, N * .004), out * 0)
    out = over(im, out)
    for f in front: out = over(f(N), out)
    # the frame must never cut an effect off: everything fades out in the last few pixels
    X, Y = grid(N); e = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); return (out * step(0, .035, e)[..., None]).astype(np.float32)
