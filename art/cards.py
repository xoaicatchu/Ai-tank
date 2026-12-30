"""The mode cards of the home screen, painted around the hero tanks. Usage: python cards.py HERO_DIR OUT [names]. No Blender needed."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import *
from pack_09 import clean_hero
D, OUT = sys.argv[1:3]; ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None; W, H = 1440, 810  # painted at twice the size of the file
def tank(cv, kind, paint, cx, foot, w, flip=False, dark=0.0, tilt=0.0, rim=None):
    """A hero tank standing at cx, foot. tilt lifts the nose, rim is the colour of a fire on the side it faces. Returns where the picture lies: x, y, size."""
    f = lambda t: np.asarray(Image.open(f'{D}/hero-{kind}-{t}.png').convert('RGBA'), 'f4') / 255; a, b = f('a'), f('b'); c = np.clip(a[..., :3] + (b[..., :3] - a[..., :3]) * 2 * rgb(paint), 0, 1); im = clean_hero(Image.fromarray((np.dstack([c, a[..., 3]]) * 255).astype('u1'), 'RGBA'))
    if tilt: im = im.rotate(tilt, Image.BICUBIC, center=(im.width * .3, im.height * .85))
    im = im.resize((round(w), round(w * im.height / im.width)), Image.LANCZOS); im = im.transpose(0) if flip else im; p = np.asarray(im, 'f4') / 255; p, k = p[..., :3], p[..., 3]
    if rim is not None:
        n = max(2, round(w / 260)); s = -1 if flip else 1; L = p.mean(-1); e = np.clip(k - np.roll(np.roll(k, -s * n * 2, 1), n, 0), 0, 1) * (k > .9); g = np.clip(L - np.roll(np.roll(L, -s * n, 1), n // 2, 0), 0, 1) * 1.5 * np.linspace(0, 1, k.shape[1])[None, ::s]; p = 1 - (1 - p) * (1 - np.clip(soft(e.astype('f4'), .7) + g, 0, 1)[..., None] * rim * .85)
    x0, y0 = round(cx - w / 2), round(foot - im.height * .88); H, W = cv.H, cv.W; x, y = max(0, x0), max(0, y0); p, k = p[y - y0:, x - x0:][:H - y, :W - x], k[y - y0:, x - x0:][:H - y, :W - x, None]
    cv.c[y:y + p.shape[0], x:x + p.shape[1]] = cv.c[y:y + p.shape[0], x:x + p.shape[1]] * (1 - k) + p * (1 - dark) * k; return x0, y0, im.width, im.height
def rubble(cv, x0, x1, y0, y1, n, r0, r1, dark, lit, seed, light=(-.62, -.58, .53)):
    """Stones in heaps: each a few hard facets with a dark foot, larger towards the viewer."""
    q = np.random.default_rng(seed); heaps = [(q.uniform(x0, x1), q.random()) for _ in range(max(3, n // 9))]; L = []
    for i in range(n): h = heaps[q.integers(len(heaps))]; t = np.clip(h[1] + q.normal(0, .07), 0, 1); L.append((y0 + (y1 - y0) * t, h[0] + q.normal(0, .06) * (x1 - x0) * (.4 + t), (r0 + (r1 - r0) * q.random() ** 3.2) * (.35 + .65 * t)))
    for y, x, r in sorted(L):
        m = int(q.integers(6, 9)); a = np.sort(q.uniform(0, 6.283, m)) ; a = np.linspace(0, 6.283, m, False) + q.uniform(-.3, .3, m); rr = r * q.uniform(.75, 1.15, m); P = [(x + math.cos(b) * c, y + math.sin(b) * c * .68) for b, c in zip(a, rr)]; ox, oy, sc = q.uniform(-.2, .12) * r, -q.uniform(.22, .42) * r, q.uniform(.42, .68); T = [(x + ox + (px - x) * sc * q.uniform(.85, 1.15), y + oy + (py - y) * sc) for px, py in P]
        cv.shape([(px + r * .35, y + (py - y) * .5 + r * .42) for px, py in P], dark * .35, None, .75); cv.shape(P, dark * .55)
        for i in range(m):
            p, o = P[i], P[(i + 1) % m]; nx, ny = (p[0] + o[0]) / 2 - x, ((p[1] + o[1]) / 2 - y) / .68; k = math.hypot(nx, ny) + 1e-6; g = np.clip((nx / k * light[0] + ny / k * light[1]) * .55 + .42 + q.uniform(-.08, .08), 0, 1); c = dark * .7 * (1 - g) + lit * g; cv.shape([p, o, T[(i + 1) % m], T[i]], c)
        cv.shape(T, np.clip(lit * 1.12 + .03, 0, 1)); w = max(.8, r * .035)
        for i in range(m):  # worn bright edge where the light comes from
            p, o = T[i], T[(i + 1) % m]
            if (p[0] + o[0]) / 2 - x - ox + (p[1] + o[1]) / 2 - y - oy < 0: cv.shape([p, o, (o[0] + w, o[1] + w), (p[0] + w, p[1] + w)], np.clip(lit * 1.5 + .12, 0, 1))
def earth(cv, line, dark, lit, seed, bands=9, sun_x=0):
    """Ground under a top line (array of y for every column): churned soil in clean strokes, darker towards the bottom."""
    H, W = cv.H, cv.W; y = np.arange(H)[:, None].astype('f4'); d = y - line[None]; a = np.clip(d + .5, 0, 1)[..., None]; U = min(W, H); t = np.clip(d / U, 0, 2); X = np.arange(W)[None] / U
    p = 1 / (t + .12); n = fbm(X * 5 * p ** .6 + seed, np.log(t + .06) * 9, seed, 5); m = fbm(X * 16 * p ** .6 + seed, np.log(t + .06) * 26, seed + 7, 4); s = n - np.roll(np.roll(n, 3, 0), 3, 1); k = step(.50, .57, n * .72 + m * .28 + s * 2.0)[..., None]; k2 = step(.60, .645, n * .6 + m * .4 + s * 2.4)[..., None]; g = step(.36, .43, n * .5 + m * .5)[..., None]
    c = dark * .55 * (1 - g) + dark * g; c = c * (1 - k) + (dark * .45 + lit * .55) * k; c = c * (1 - k2) + lit * k2; c = c * (1.05 - .62 * step(.0, 1.1, t))[..., None]; e = np.clip(1 - abs(d - 3 * U / 1290) / (4 * U / 1290), 0, 1)[..., None]; c = c + e * lit * .5; cv.c = cv.c * (1 - a) + np.clip(c, 0, 1) * a
def hills(W, y, h, seed, slope=0.0): x = np.arange(W) / W; return (y - h * (fbm(x * 3 + seed, x * 0 + seed, seed, 5) - .5) * 2 - slope * W * (x - .5)).astype('f4')
def field(cv, y, dark, lit, seed): earth(cv, hills(cv.W, y, 26, seed), dark, lit, seed); rubble(cv, 0, cv.W, y + 40, cv.H, 60, 8, 46, dark, lit, seed)
DUSK_, NIGHT = SKY, [(0, '#0a0d2a'), (.45, '#27235f'), (.8, '#6a3f9a'), (1, '#d784c8')]; DAY = [(0, '#1d5d92'), (.55, '#62a9c8'), (1, '#ffe2ac')]; GOLD = [(0, '#28466a'), (.5, '#b9805a'), (1, '#ffd48a')]
storm = (rgb('#1c2c46'), rgb('#4a5570'), rgb('#e79a68')); warm = (rgb('#7c4a50'), rgb('#e08a55'), rgb('#ffe2a0')); violet = (rgb('#1d1a4a'), rgb('#4b3a8a'), rgb('#d59ae0')); white = (rgb('#5f86a6'), rgb('#bcd6e2'), rgb('#ffffff'))
def base(sky_, sun, tones, seed, town=None, ground=('#33262a', '#a8683c')):
    cv = sky(W, H, 520, sun, sky_)
    for x, y, w, h, i in ((.12, 300, 900, 260, 1), (.86, 340, 980, 300, 2), (.5, 430, 800, 150, 3)): cumulus(cv, x * W, y, w, h, sun, tones, seed + i, 130)
    if town: skyline(cv, 520, seed, 230, rgb(town[0]), rgb(town[1]), sun)
    else: ranges(cv, 530, seed, 190, tones[0] * .8 + .08, tones[1] * .9)
    field(cv, 510, rgb(ground[0]), rgb(ground[1]), seed); return cv
def ranked(): cv = base(DUSK_, (720, 470), storm, 11, ('#4b3344', '#d98a58')); blast(cv, 720, 400, 175, 4); tank(cv, 'INFERNO', '#c43a26', 330, 660, 900); tank(cv, 'THUNDER', '#2f7fd6', 1120, 660, 900, True); return cv
def solo(): cv = base(NIGHT, (1080, 480), violet, 22, ('#2a2058', '#a070d0'), ('#1c1838', '#6a4aa0')); tank(cv, 'PHANTOM', '#5a34c8', 1180, 560, 560, True, .25); tank(cv, 'PHANTOM', '#8a3cf0', 640, 700, 1180); return cv
def local(): cv = base(DAY, (300, 200), white, 33, None, ('#3c4a22', '#a3b04a')); tank(cv, 'FALCON', '#e2a02c', 1010, 590, 820, True); tank(cv, 'RANGER', '#6f9a38', 500, 690, 960); return cv
def practice(): cv = base(GOLD, (1150, 430), warm, 44, None, ('#6a4426', '#dca25a')); blast(cv, 1190, 400, 150, 9); tank(cv, 'RANGER', '#6f9a38', 540, 690, 1060); return cv
def create(): cv = base(DUSK_, (300, 470), warm, 55, ('#5c3a4a', '#e29a60')); tank(cv, 'TITAN', '#8a97a5', 720, 700, 1160); return cv
def coins(cv, x0, x1, y0, y1, n, r, seed):
    """Gold coins lying in heaps, a few standing on edge: a thick rim, a bright face, a struck star."""
    q = np.random.default_rng(seed); ring = lambda x, y, a, b, m=30: [(x + a * math.cos(i * 6.2832 / m), y + b * math.sin(i * 6.2832 / m)) for i in range(m)]
    for y, x, k in sorted((q.uniform(y0, y1), q.uniform(x0, x1), q.random()) for _ in range(n)):
        a = r * (.6 + .6 * (y - y0) / max(1, y1 - y0)); b = a * (.44 if k < .8 else .92); d = a * .22
        cv.shape(ring(x + a * .12, y + d * 1.9, a * 1.1, b * 1.05), rgb('#2a1606'), None, .6); cv.shape(ring(x, y + d, a, b), rgb('#8a4a08')); cv.shape(ring(x, y, a, b), rgb('#ffc42e')); cv.shape(ring(x, y, a * .8, b * .8), rgb('#e38f12')); cv.shape(ring(x, y + d * .22, a * .74, b * .74), rgb('#ffb21e'))
        cv.shape([(x + a * (.5 if i % 2 == 0 else .22) * math.sin(i * .6283), y - b * (.5 if i % 2 == 0 else .22) * math.cos(i * .6283)) for i in range(10)], rgb('#fff0b0')); cv.shape([(x - a * .72, y - b * .36), (x - a * .30, y - b * .82), (x - a * .16, y - b * .80), (x - a * .62, y - b * .28)], rgb('#fff7d8'))
def hunt(): cv = base(GOLD, (1150, 430), warm, 77, None, ('#6a4426', '#dca25a')); coins(cv, 880, 1420, 520, 640, 46, 46, 5); tank(cv, 'RANGER', '#f0b41c', 640, 680, 1080); coins(cv, 60, 1380, 640, 790, 60, 58, 8); return cv
def join(): cv = base(DAY, (1200, 240), white, 66, None, ('#4a4630', '#b0a45c')); tank(cv, 'THUNDER', '#2f7fd6', 1080, 560, 700); tank(cv, 'INFERNO', '#c43a26', 330, 570, 700); tank(cv, 'RANGER', '#6f9a38', 700, 710, 960); return cv
def poster(tall):
    """The start screen: our tank breaks over a crest and fires. Upright: sky for the logo on top, dark earth for the buttons below."""
    W, H = (1290, 2796) if tall else (2560, 1440); hor = 1490 if tall else 900; U = 1.0; sun = (W * (.22 if tall else .36), hor - 60); cv = sky(W, H, hor, sun); q = 1 if tall else 1.15
    for x, y, w, h, sd, t in ([(.10, .34, 1250, 330, 1, storm), (.98, .27, 1300, 330, 2, storm), (.30, .60, 1000, 270, 3, storm), (1.0, .66, 1000, 290, 14, warm), (.02, .80, 1000, 260, 5, warm), (.62, .90, 900, 150, 6, warm)] if tall else [(.06, .42, 1300, 330, 1, storm), (.90, .38, 1500, 360, 2, storm), (.50, .34, 1100, 240, 3, storm), (.98, .74, 1300, 330, 14, warm), (.10, .82, 1300, 300, 5, warm), (.52, .88, 1200, 200, 6, warm)]): cumulus(cv, x * W, y * hor, w, h, sun, t, sd, 230)
    ranges(cv, hor + 10, 31, 150, rgb('#b9745a'), rgb('#eaa86c')); ranges(cv, hor + 14, 47, 90, rgb('#84505a'), rgb('#c87e5c'), 2.6); skyline(cv, hor + 10, 12, 250, rgb('#5a3848'), rgb('#e0935c'), sun)
    sm = (rgb('#2c2028'), rgb('#664440'), rgb('#e0935a'))
    for x, h, w, sd in ([(.80, 900, 120, 70), (.10, 620, 80, 71)] if tall else [(.90, 760, 130, 70), (.20, 620, 100, 71), (.50, 480, 70, 72)]): plume(cv, x * W, hor - 20, h, w, sun, sm, sd, None, .30 if x < .5 else -.18, True)
    skyline(cv, hor + 34, 23, 330, rgb('#35222e'), rgb('#c06f42'), sun, 1.2); blast(cv, *((150, hor - 150, 165) if tall else (560, hor - 130, 170)), 91); dark, lit = rgb('#3a2420'), rgb('#b5713e'); earth(cv, hills(W, hor + 6, 22, 9), dark, lit, 8); rubble(cv, 0, W, hor + 30, hor + 220, 60, 6, 26, dark, lit, 3)
    fire = rgb('#ff9a3a')
    if tall: tank(cv, 'INFERNO', '#c43a26', 200, hor + 95, 520, False, .10, 0, fire); cx, foot, w, tilt = 560, hor + 360, 1290, 6
    else: tank(cv, 'INFERNO', '#c43a26', 900, hor + 90, 560, False, .10, 0, fire); tank(cv, 'THUNDER', '#2f7fd6', 2330, hor + 60, 470, True, .12, 0, fire); cx, foot, w, tilt = 1640, hor + 330, 1420, 6
    line = hills(W, foot - 46, 24, 21, .10); line = np.minimum(line, line + 0) + np.clip((np.arange(W) - (cx + w * .40)) * .16, 0, 400); earth(cv, line.astype('f4'), dark * .92, lit, 17); x, y, a, b = tank(cv, 'RANGER', '#7aa83a', cx, foot, w, False, 0, tilt, fire)
    tx, ty = x + a * .842, y + b * .272; up = math.radians(9 + tilt)
    # the shot: one long tongue of flame, all dark shells first, then the bright ones over them
    rq = np.random.default_rng(12); cv.glow(tx + 150, ty - 40, 560, rgb('#ff8a2c'), .6); blast(cv, tx + math.cos(up) * 170, ty - math.sin(up) * 170, 60, 41, up=0, streaks=18, smoke=FIRE[0])
    for tone, wide, far in ((FIRE[0], 1.0, 1.0), (FIRE[1], .78, .92), (FIRE[2], .52, .78), (FIRE[3], .28, .58)):
        for i in range(64): d = rq.random() * far; o = rq.normal(0, .42) * wide * (34 + 210 * d * (1.25 - d)); r = (15 + 62 * d ** .6 * (1.15 - d)) * (.55 + .45 * wide) * rq.uniform(.7, 1.1); X, Y = tx + 6 + math.cos(up) * d * 400 + math.sin(up) * o, ty - math.sin(up) * d * 400 + math.cos(up) * o; cv.lump(X, Y, r, (-.35, -.45, .82), tone, None, 1, int(rq.integers(1e6)), .34, .3)
    rubble(cv, 0, W, foot - 30, H, 190 if tall else 120, 9, 74, dark, lit, 5); sparks(cv, 120, 5, (0, hor * .55, W, H), 3.4)
    yy, xx = np.mgrid[0:H, 0:W]; v = np.clip(((xx / W - .5) * 1.6) ** 2 + ((yy / H - .52) * 1.5) ** 2 - .4, 0, 1)[..., None]; cv.c = cv.c * (1 - v * .4); return cv

if __name__ == '__main__':
    for n in ('home-tall', 'home'):
        if ONLY and n not in ONLY: continue
        Image.fromarray((np.clip(punch(poster(n != 'home').c, 3, .3), 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{n}.png'); print(n, flush=True)
    for f in (ranked, solo, local, practice, create, join, hunt):
        if ONLY and f.__name__ not in ONLY: continue
        cv = f(); sparks(cv, 26, 3, (0, 100, W, H), 5) if f in (ranked, create) else None; Image.fromarray((np.clip(punch(cv.c, 3, .35), 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{f.__name__}.png'); print(f.__name__, flush=True)
