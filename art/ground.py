"""Flat ground, clouds and the fireball: seamless 512 px tiles, the 512 x 48 px strip that covers the surface, 3 clouds and 16 frames of a blast. Drawn four times larger, then reduced. Usage: python ground.py OUT"""
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw

N, K = 512, 4; S = N * K; INK = (24, 20, 28)
# soil, soil in shade, pebble; rock, joint, rock in light; cover, cover in shade, cover in light
MAPS = {
    'GREEN': ('GREEN_VALLEY', (150, 98, 58), (130, 82, 48), (190, 150, 108), (116, 80, 58), (76, 50, 40), (138, 98, 72), (118, 188, 52), (76, 142, 38), (172, 224, 88)),
    'DESERT': ('DESERT_WAR', (226, 164, 92), (208, 144, 76), (244, 196, 130), (190, 112, 62), (142, 76, 42), (212, 136, 80), (246, 206, 126), (222, 172, 94), (255, 228, 164)),
    'FROZEN': ('FROZEN_MOUNTAIN', (128, 164, 206), (108, 144, 190), (178, 210, 238), (90, 118, 162), (62, 84, 124), (112, 142, 186), (240, 248, 255), (190, 216, 242), (255, 255, 255)),
    'VOLCANO': ('VOLCANO_ISLAND', (98, 66, 68), (82, 54, 58), (134, 96, 92), (66, 46, 54), (40, 28, 36), (84, 60, 68), (128, 104, 104), (92, 72, 76), (166, 140, 134)),
    'CITY': ('DESTROYED_CITY', (138, 112, 94), (120, 96, 82), (178, 158, 138), (98, 90, 94), (66, 60, 68), (118, 110, 114), (150, 152, 160), (110, 112, 124), (188, 190, 196)),
    'MOON': ('MOON_BASE', (152, 154, 172), (134, 136, 156), (190, 192, 206), (108, 110, 134), (74, 76, 100), (130, 132, 156), (202, 204, 218), (164, 166, 186), (228, 230, 240)),
}


def mixed(c, d, t): return tuple(round(a + (b - a) * t) for a, b in zip(c, d))
class Wrap:
    """Draws every shape nine times so that it repeats without a seam."""
    def __init__(s, w, h, bg, down=True): s.im = Image.new('RGBA', (w, h), bg); s.d = ImageDraw.Draw(s.im); s.w, s.h, s.dy = w, h, (-h, 0, h) if down else (0,)
    def poly(s, pts, fill):
        for ox in (-s.w, 0, s.w):
            for oy in s.dy:
                q = [(x + ox, y + oy) for x, y in pts]
                if max(p[0] for p in q) >= 0 and min(p[0] for p in q) <= s.w and max(p[1] for p in q) >= 0 and min(p[1] for p in q) <= s.h: s.d.polygon(q, fill)
    def done(s): return s.im.resize((s.im.width // K, s.im.height // K), Image.LANCZOS)


def blob(rng, x, y, rx, ry, n=28, rough=.14):
    a = [(rng.uniform(-rough, rough), rng.uniform(0, 7), k) for k in (2, 3, 5)]
    return [(x + rx * math.cos(t) * (q := 1 + sum(m * math.sin(k * t + p) for m, p, k in a)), y + ry * math.sin(t) * q) for t in (i / n * math.tau for i in range(n))]
def stone(w, rng, x, y, r, c, ink):
    b = blob(rng, x, y, r, r * rng.uniform(.6, .8)); w.poly(grown(b, x, y, 5), ink); w.poly(b, mixed(c, ink, .28)); w.poly([(px - r * .05, y + (py - y) * .80 - r * .10) for px, py in b], c); w.poly(blob(rng, x - r * .22, y - r * .32, r * .38, r * .14, 16, .05), mixed(c, (255, 255, 255), .32))
def grown(b, x, y, px): return [(a + (a - x) / (d := math.hypot(a - x, c - y) + 1e-6) * px, c + (c - y) / d * px) for a, c in b]


def soil(m):
    _, base, dark, peb, *_ = MAPS[m]; rng = random.Random(m); w = Wrap(S, S, (*base, 255))
    for _ in range(15): w.poly(blob(rng, rng.uniform(0, S), rng.uniform(0, S), rng.uniform(200, 420), rng.uniform(50, 110), 40, .16), dark)
    for _ in range(12): w.poly(blob(rng, rng.uniform(0, S), rng.uniform(0, S), rng.uniform(90, 220), rng.uniform(18, 36), 30, .12), mixed(base, peb, .30))
    spots = []
    while len(spots) < 17:
        x, y, r = rng.uniform(0, S), rng.uniform(0, S), rng.choice((26, 32, 44, 64))
        if all(math.hypot((x - a + S / 2) % S - S / 2, (y - b + S / 2) % S - S / 2) > r + q + 60 for a, b, q in spots): spots.append((x, y, r)); stone(w, rng, x, y, r, peb, mixed(dark, INK, .55))
    return w.done()


def cells(n, seed, jitter=.8):
    """Rounded rubble: distance to the joint and the number of the stone for every pixel."""
    rng = np.random.default_rng(seed); s = 1024; P = rng.random((n, n, 2)) * jitter + (1 - jitter) / 2; v, u = np.mgrid[0:s, 0:s] / s * n; gx, gy = np.floor(u).astype(int), np.floor(v).astype(int); D = []; I = []
    for i in (-2, -1, 0, 1, 2):
        for j in (-2, -1, 0, 1, 2): a, b = (gx + i) % n, (gy + j) % n; D.append(np.hypot(gx + i + P[b, a, 0] - u, (gy + j + P[b, a, 1] - v) * 1.25)); I.append(b * n + a)
    D, I = np.stack(D), np.stack(I); o = np.argsort(D, 0)[:3]; d = np.take_along_axis(D, o, 0); k = 14; near = -np.log(np.exp(-k * d[1]) + np.exp(-k * d[2])) / k
    return near - d[0], np.take_along_axis(I, o, 0)[0], rng
def rock(m):
    _, _, _, _, base, joint, light, *_ = MAPS[m]; d, i, rng = cells(6, sum(map(ord, m))); tone = rng.uniform(-.5, .5, 36)[i][..., None]; c = np.array(base) * 1.0 + (np.array(light) - base) * tone; up = np.roll(d, 9, 0); lit = (d > .13) & (up < .15) & (np.roll(d, -20, 0) > .13); low = (d > .09) & (np.roll(d, -12, 0) < .13)
    c = np.where(low[..., None], c * .80, c); c = np.where(lit[..., None], c + (np.array(light) - c) * 1.0 + 10, c); c = np.where((d < .09)[..., None], np.array(joint), c); return Image.fromarray(c.clip(0, 255).astype(np.uint8)).resize((N, N), Image.LANCZOS)
def brick():
    w = Wrap(S, S, (92, 84, 88, 255)); rng = random.Random(3); bh, bw = S // 16, S // 8
    for r in range(16):
        for q in range(8):
            c = mixed((196, 178, 160), (168, 148, 134), rng.random()); x, y = q * bw + (r % 2) * bw // 2, r * bh
            for ox in (0, -S): w.d.rounded_rectangle((x + ox + 6, y + 6, x + ox + bw - 6, y + bh - 6), 14, mixed(c, INK, .22)); w.d.rounded_rectangle((x + ox + 6, y + 6, x + ox + bw - 6, y + bh - 20), 14, c); w.d.rounded_rectangle((x + ox + 16, y + 13, x + ox + bw - 22, y + 22), 5, mixed(c, (255, 255, 255), .35))
    return w.done()
def ice():
    w = Wrap(S, S, (126, 200, 236, 255)); rng = random.Random(8)
    for i in range(22): x, y, l, t = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(160, 520), rng.uniform(14, 70); w.poly([(x, y), (x + l * .7, y - l), (x + l * .7 + t, y - l), (x + t, y)], ((160, 220, 246), (100, 178, 222), (206, 240, 252))[i % 3])
    return w.done()


def cap(m):
    """The ground line sits 16 px below the top edge."""
    name, *_, mid, dark, light = MAPS[m]; rng = random.Random(m + 'c'); H = 48 * K; w = Wrap(S, H, (0, 0, 0, 0), False); g = 16 * K; ink = mixed(dark, INK, .72)
    wave = [(rng.uniform(.3, 1), rng.uniform(0, 7), k) for k in (3, 5, 8, 13)]; big = lambda x: sum(a * math.sin(x / S * math.tau * k + p) for a, p, k in wave) / 2.4
    tooth, deep = dict(GREEN=(24, 17), DESERT=(9, 6), FROZEN=(15, 20), VOLCANO=(20, 7), CITY=(13, 5), MOON=(11, 7))[m]
    def low(x, k): t = x / S * tooth; f = abs(math.sin(math.pi * t)) ** .7; return g + (6 + (4 + big(x) * 2.2 + f * deep * (.55 + .45 * math.sin(int(t) * 2.4))) * k) * K
    xs = range(0, S + 1, 6); top = lambda x: g - (2.2 + big(x) * 1.2) * K if m != 'CITY' else g - 1.5 * K
    shape = lambda k, dt, db: [(x, top(x) + dt) for x in xs] + [(x, low(x, k) + db) for x in reversed(xs)]
    w.d.polygon(shape(1, -1.6 * K, 1.8 * K), ink)
    if m == 'GREEN':
        for i in range(150): x = (i + rng.uniform(-.4, .4)) / 150 * S; h = rng.uniform(5, 11) * K; l = rng.uniform(-3, 3) * K; b = [(x - 2.3 * K, g), (x + l, g - h), (x + 2.3 * K, g)]; w.poly([(b[0][0] - 1.4 * K, g), (x + l, g - h - 2.6 * K), (b[2][0] + 1.4 * K, g)], ink); w.poly(b, (mid, light, mid, dark)[i % 4])
    if m in ('VOLCANO', 'CITY', 'MOON', 'DESERT'):
        for i in range(dict(VOLCANO=34, CITY=30, MOON=20, DESERT=14)[m]): x, r = rng.uniform(0, S), rng.uniform(2.2, 5.5) * K; b = blob(rng, x, g - r * .3, r, r * .7, 14, .10); w.poly(grown(b, x, g, 1.4 * K), ink); w.poly(b, mixed(mid, dark, .45)); w.poly([(p, q - r * .2) for p, q in b if q < g - r * .1] or b, light)
    w.d.polygon(shape(1, 0, 0), dark); w.d.polygon(shape(.45, 0, -3 * K), mid)
    w.d.polygon([(x, top(x)) for x in xs] + [(x, top(x) + 3.0 * K) for x in reversed(xs)], light)
    if m == 'CITY':
        for i in range(12): x = i / 12 * S; w.poly([(x, g + 3 * K), (x + 20 * K, g + 3 * K), (x + 20 * K, g + 5.4 * K), (x, g + 5.4 * K)], (240, 206, 110))
    return w.done()


def discs(d, c, dx, dy, k, fill):
    for x, y, r in c:
        q = r * k
        if q > 1: d.ellipse((x + dx - q, y + dy - q, x + dx + q, y + dy + q), fill)
def cloud(i):
    """Round puffs on a flat base, three tones and no line, so that it stays far away."""
    rng = random.Random(i + 4); W, H = 420 * K, 170 * K; im = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(im); n = (8, 6, 7)[i]; w = (.40, .30, .34)[i]
    c = [(W * (.5 + (q / (n - 1) - .5) * 2 * w), H * .80 - (r := H * (.15 + .24 * math.sin(math.pi * (q + .6) / (n + .2)) * rng.uniform(.8, 1.15))) * .75, r) for q in range(n)]
    d.rounded_rectangle((c[0][0] - c[0][2], H * .62, c[-1][0] + c[-1][2], H * .84), H * .11, (206, 220, 238)); discs(d, c, 0, 0, 1, (206, 220, 238)); discs(d, c, -.012 * W, -.035 * H, .93, (232, 240, 250)); discs(d, c, -.026 * W, -.085 * H, .78, (255, 255, 255))
    im.paste((0, 0, 0, 0), (0, round(H * .84), W, H)); return im.resize((420, 170), Image.LANCZOS)
def boom(i):
    """A cartoon blast: white and yellow fire bursts out, turns orange, then dark puffs drift apart and shrink."""
    t = i / 15; rng = random.Random(9); s = 160 * K; im = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(im); g = 1 - (1 - min(1, t * 1.5 + .16)) ** 3; c = []
    for q in range(13): a = q * 2.4; u = math.sqrt((q + .4) / 13); r = s * (.105 + .06 * rng.random()) * (1.25 - u * .35); m = s * .33 * u * g * (1 + .16 * t); c.append((s / 2 + m * math.cos(a), s / 2 + m * math.sin(a) - s * .05 * t, r * (.55 + .45 * g)))
    life = max(0, 1 - max(0, t - .42) / .60) ** .75; smoke = mixed((112, 78, 72), (104, 104, 116), min(1, t * 1.6))
    discs(d, c, 0, 0, life * 1.0 + (.05 if life > .1 else 0), INK); discs(d, c, 0, 0, life * .93, smoke); discs(d, c, -.012 * s, -.018 * s, life * .74, mixed(smoke, (255, 255, 255), .20))
    for col, start, end, k in (((236, 70, 26), -.1, .62, .97), ((255, 146, 28), -.1, .50, .86), ((255, 216, 66), -.1, .36, .68), ((255, 252, 224), -.2, .22, .46)):
        f = min(1, max(0, (end - t) / (end - start)) * 1.9) ** .6; m = k * f; discs(d, [(s / 2 + (x - s / 2) * m, s / 2 + (y - s / 2) * m + .012 * s, r * (.35 + .65 * m)) for x, y, r in c], 0, 0, 1, col) if t < end else None
    return im.resize((160, 160), Image.LANCZOS)


if __name__ == '__main__':
    out = sys.argv[1]
    for m, v in MAPS.items(): soil(m).convert('RGB').save(f'{out}/tile-{m}_soil.png'); rock(m).save(f'{out}/tile-{m}_rock.png'); cap(m).save(f'{out}/cap-{v[0]}.png')
    brick().convert('RGB').save(f'{out}/tile-brick.png'); ice().convert('RGB').save(f'{out}/tile-ice.png')
    for i in range(3): cloud(i).save(f'{out}/cloud-{i}.png')
    sheet = Image.new('RGBA', (640, 640))
    for i in range(16): sheet.paste(boom(i), (i % 4 * 160, i // 4 * 160))
    sheet.save(f'{out}/boom.png')
