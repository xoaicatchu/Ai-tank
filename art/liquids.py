"""The six liquids as a drawn strip that repeats from left to right: 1024 x 128 game px, PX picture pixels each.
Usage: python liquids.py OUT all|NAME,...   Waves are single brush shapes, small and dense at the far edge, long and wide near the viewer."""
import sys, os, re
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import hx, step
W, H, PX = 1024, 128, 3
SS = 2; S = PX * SS
THEMES = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../packages/assets/src/themes.ts')).read()
#          far tone, near tone, crest, dark trough
PAL = dict(water=('#63b7c6', '#1d6f8c', '#e2fbff', '#0f5570'), icewater=('#5fb4d8', '#1c5f92', '#d6f6ff', '#134a78'), quicksand=('#e6b974', '#a86f36', '#ffe7b2', '#74481f'),
           lava=('#ffb02e', '#ff5a0e', '#ffe58a', '#d42e06'), toxic=('#a9c545', '#566b24', '#eaff9a', '#3a4b1a'), void=('#31418c', '#0f1636', '#8fa8ff', '#070a1c'))
MAPS = dict(water='GREEN_VALLEY', quicksand='DESERT_WAR', icewater='FROZEN_MOUNTAIN', lava='VOLCANO_ISLAND', toxic='DESTROYED_CITY', void='MOON_BASE')


def pnoise(x, y, n, f, r, o=4):
    """Value noise with n cells across the strip, so that it repeats."""
    s = t = 0; a = 1
    for i in range(o): m = n * 2 ** i; G = r.random((64, m)); u, v = x / W * m, y * f * 2 ** i + 9; i0, j0 = np.floor(u).astype(int), np.floor(v).astype(int); p, q = u - i0, v - j0; p, q = p * p * (3 - 2 * p), q * q * (3 - 2 * q); g = lambda b, c: G[(j0 + c) % 64, (i0 + b) % m]; s = s + a * ((g(0, 0) * (1 - p) + g(1, 0) * p) * (1 - q) + (g(0, 1) * (1 - p) + g(1, 1) * p) * q); t += a; a *= .5
    return s / t
def surface(x): t = x / W * 2 * np.pi; return 4.6 + 1.3 * np.sin(t * 9) + .8 * np.sin(t * 23 + 1) + .4 * np.sin(t * 47 + 2)
def make(kind):
    r = np.random.default_rng(sorted(PAL).index(kind) + 3); far, near, crest, trough = (hx(c) for c in PAL[kind]); deep = hx(re.search(MAPS[kind] + r".*?deep: '(#\w+)'", THEMES, re.S).group(1)); alpha = float(re.search(MAPS[kind] + r".*?hazard: \{.*?alpha: ([\d.]+)", THEMES, re.S).group(1))
    h, w = H * S, W * S; y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = (x + .5) / S; y = (y + .5) / S; t = np.clip((y - 4) / 90, 0, 1)
    c = far + (near - far) * np.clip(t * 1.5, 0, 1)[..., None] ** .8; n = pnoise(x, y, 14, .11, r); c = c * (1 + .16 * (step(n, .52, .54) - .5))[..., None]
    if kind == 'lava':  # dark crust plates that drift on the glow
        Y = 26 * np.log1p(np.maximum(y - 3, 0) / 26) * 2.0; q = 40; wx = x + (pnoise(x, y, 30, .06, r) - .5) * 26; wy = Y + (pnoise(x, y, 40, .08, r) - .5) * 13; P = r.random((64, q, 2)); I = r.random((64, q)); u, v = wx / W * q, wy / 8.5; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a = np.full(x.shape, 9., np.float32); b = a.copy(); k = np.zeros_like(a)
        for m in (-1, 0, 1):
            for o in (-1, 0, 1): d = np.hypot(i + m + P[(j + o) % 64, (i + m) % q, 0] - u, (j + o + P[(j + o) % 64, (i + m) % q, 1] - v)); s = d < a; b = np.where(s, a, np.minimum(b, d)); k = np.where(s, I[(j + o) % 64, (i + m) % q], k); a = np.where(s, d, a)
        e = b - a; hot = 1 - step(e, .10, .13); plate = step(e, .15, .17) * (k > .16); rim = plate * (1 - step(e, .20, .23)); f = pnoise(x, y, 160, .5, r, 3); body = hx('#4a2b2a') * (.72 + .5 * k)[..., None] * (1 + .30 * (step(f, .5, .53) - .5))[..., None]; body = body + (hx('#ff7a2a') - body) * (rim * .55)[..., None]; c = c + (hx('#ffd45c') - c) * (hot * (.9 - .5 * t))[..., None]
        top = plate * step(np.roll(e, 5 * SS // 2, 0) * -1, -.17, -.13); body = body + (hx('#a86a58') - body) * (top * .5)[..., None]; c = c * (1 - plate[..., None]) + body * plate[..., None]; cr = plate * (1 - step(np.abs(pnoise(x, y, 60, .22, r, 3) - .5), .006, .012)); c = c + (hx('#ff6a1c') - c) * (cr * .9)[..., None]
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)); D = ImageDraw.Draw(im, 'RGBA')
    def shape(pts, col, a=255):
        X = [p[0] for p in pts]; col = tuple(int(np.clip(v, 0, 255)) for v in col) + (int(a),)
        for o in (-W, 0, W):
            if max(X) + o > 0 and min(X) + o < W: D.polygon([((px + o) * S, py * S) for px, py in pts], fill=col)
    def lens(cx, cy, l, th, bend, col, a=255, jag=.0):
        u = np.linspace(-1, 1, 15); up = [(cx + q * l, cy - th * (1 - q * q) ** 1.3 + bend * q * q + r.normal(0, jag)) for q in u]; lo = [(cx + q * l, cy + th * .35 * (1 - q * q) + bend * q * q) for q in u[::-1]]; shape(up + lo, col, a)
    if kind != 'lava':
        yy = 5.5
        while yy < 84:
            d = (yy - 4) / 80; l0 = 5 + 30 * d; n = int(W / l0 * (.62 if kind != 'quicksand' else .8)); fade = 1 - d ** 1.6
            for _ in range(n):
                cx = r.uniform(0, W); cy = yy + r.uniform(-1, 1) * (1 + 3 * d); l = l0 * r.uniform(.5, 1.25); th = .35 + 1.7 * d * r.uniform(.6, 1.2); lens(cx + l * .1, cy + th * 1.0, l * 1.05, th * 1.3, -th * .7, trough, 150 * fade + 30)
                if r.random() < .72: lens(cx, cy, l * .82, th * .85, -th * .6, crest if r.random() < .55 else far * 1.08, (235 if kind != 'void' else 170) * fade)
            yy += 1.7 + 5.2 * d
    if kind == 'icewater':
        L = []
        for _ in range(150): d = r.random() ** 1.5; L.append((6 + d * 62, r.uniform(0, W), (7 + 25 * d) * r.uniform(.6, 1.2)))
        for cy, cx, l in sorted(L):
            m = int(r.integers(6, 9)); a = np.sort(r.uniform(0, 6.28, m) * .35 + np.arange(m) / m * 6.28); p = [(cx + np.cos(q) * l * r.uniform(.8, 1.05), cy + np.sin(q) * l * .20 * r.uniform(.85, 1.05)) for q in a]; th = 1 + l * .07; shape([(u, v + th * 2.0) for u, v in p], trough, 150); shape([(u, v + th) for u, v in p] + p[::-1], hx('#6fb6dc')); shape([(u, v + th) for u, v in p], hx('#6fb6dc')); shape(p, hx('#e9f7ff')); q = [(cx + (u - cx) * .80 - l * .06, cy + (v - cy) * .74 - .2) for u, v in p]; shape(q, hx('#ffffff')); shape([(cx + l * .1, cy - l * .02), (cx + l * .7, cy + l * .06), (cx + l * .3, cy + l * .13)], hx('#bfe2f5'))
    if kind == 'toxic':
        for _ in range(120):
            d = r.random() ** 1.3; cx, cy, q = r.uniform(0, W), 7 + d * 62, (1 + 3.6 * d) * r.uniform(.5, 1.2); E = lambda k, ox=0, oy=0: [(cx + ox + np.cos(a) * q * k, cy + oy + np.sin(a) * q * k * .8) for a in np.linspace(0, 6.28, 18)]; shape(E(1.25, 0, q * .3), trough, 190); shape(E(1), hx('#8fae35')); shape(E(.82, -q * .08, -q * .08), hx('#c4e052')); shape(E(.26, -q * .38, -q * .34), hx('#fbffd8'))
    if kind == 'void':
        for _ in range(420): d = r.random(); cx, cy, q = r.uniform(0, W), 8 + d * 90, r.uniform(.2, .75); shape([(cx - q, cy), (cx, cy - q), (cx + q, cy), (cx, cy + q)], hx(r.choice(('#ffffff', '#9db4ff', '#c79dff'))), 230)
    if kind in ('water', 'icewater', 'toxic'):  # a broken line of foam along the far edge
        for _ in range(230): cx = r.uniform(0, W); lens(cx, float(surface(cx)) + r.uniform(.4, 1.6), r.uniform(2, 7), r.uniform(.3, .7), 0, crest, 230)
    c = np.asarray(im).astype(np.float32); k = np.clip((y - 34) / 80, 0, 1); k = (k * k * (3 - 2 * k))[..., None]; c = c * (1 - k) + deep * k; e = y - surface(x); lip = step(e, 0, .15) * (1 - step(e, .8, 1.1)); c = c + (crest - c) * (lip * .85)[..., None]
    a = np.clip(e * S / 2 + .5, 0, 1) * np.clip(alpha + (1 - alpha) * np.clip(y / 46, 0, 1), 0, 1); a[-int(H * S * .1):] = 1; c[-S:] = deep
    return Image.fromarray(np.dstack([np.clip(c, 0, 255), a * 255]).astype(np.uint8), 'RGBA').resize((W * PX, H * PX), Image.LANCZOS)
if __name__ == '__main__':
    out, want = sys.argv[1], sys.argv[2].split(','); os.makedirs(out, exist_ok=True)
    for k in PAL:
        if 'all' in want or k in want: make(k).save(f'{out}/prop-{k}-0.png'); print(k, flush=True)
