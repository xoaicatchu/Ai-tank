"""GREEN_VALLEY scenery. Usage: python scene_valley.py OUT PART[,PART] [scale] [samples]   PART: sky range 1 2 3 fore (render) or grade"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack_04 import *
NAME = 'GREEN_VALLEY'
SUN = (-.74, -.34, .56); WARM = (1, .84, .62)
bump1 = lambda X, Y, x, y, rx, ry, p=2: np.exp(-(np.abs(wrapx(X - x) / rx) ** p + np.abs((Y - y) / ry) ** p))


def paint(x, y, h, A, seed, snow=(13, 3), tree=9., bare=(.62, 1.0), grass=((.055, .085, .018), (.125, .150, .035)), rock=(.215, .195, .175)):
    """Rock with strata on steep faces, scree below it, meadows on what is flat, snow by height, slope and hollows."""
    X, Y = np.meshgrid(x, y); s, gx, gy = slope_of(h, x, y); f = fbm(X, Y, h, 40, 6, .6, 0, seed); g = fbm(X, Y, 0, 9, 6, .55, 0, seed + 1); hollow = blur(h, 6) - h
    st = fbm(X * .15, Y * .15, h * 2.6 + g * 1.5, 30, 4, .6, 0, seed + 2)[..., None]; R3 = np.array(rock) * (1 + .75 * st + .45 * f[..., None]) * np.where(st > .1, [1.10, 1.0, .88], [.92, .98, 1.08])
    G = np.array(grass[0]) + (np.array(grass[1]) - grass[0]) * ss(-.45, .5, g + f * .5)[..., None]; scree = np.array([.23, .205, .17]) * (1 + .4 * f[..., None])
    steep = ss(*bare, s + f * .35 - g * .15)[..., None]; c = over(G, scree, ss(.45, .75, s + f * .5)[..., None] * .55 * ss(tree - 3, tree + 2, h + 3 * g)[..., None]); c = over(c, R3, steep)
    c = over(c, np.array([.16, .14, .075]) * (1 + .3 * f[..., None]), (ss(tree, tree + 3, h + 3 * g)[..., None]) * (1 - steep) * .55)
    q = ss(snow[0] - snow[1], snow[0] + snow[1], h + 2.6 * g + hollow * 5 + f * 1.2) * ss(1.9, 1.05, s + f * .7 - hollow * 1.2); c = over(c, np.array([.84, .89, .97]), np.clip(q, 0, 1)[..., None]); return c, s, g, q


def forest_meshes(near=False):
    from kit import metal
    bark = metal('bark', (.07, .048, .033), .9, 0); a = leaf_mat('needles', (.010, .032, .013), (.030, .066, .018), trans=.12); b = leaf_mat('leaves', (.040, .082, .010), (.110, .135, .016), trans=.35)
    return [conifer(i, (a, bark), 34 if near else 20, 9 if near else 7, .20 + .03 * (i % 3), 6 if near else 4) for i in range(4)] + [broadleaf(i, (b, bark), 5200 if near else 1500, 15 if near else 11) for i in range(3)]


def layer1(rng):
    """Far range: two massifs, an open valley with a river between them."""
    river = lambda Y: 4 + 9 * np.sin(Y / 15 + .6) * ss(-20, 20, Y)
    def up(X, Y): d = np.abs(wrapx(X - river(Y))); v = ss(3, 15 + Y * .06, d); return v * (.03 + .23 * bump1(X, Y, -33, 40, 14, 26) + .26 * bump1(X, Y, 36, 30, 13, 22) + .12 * bump1(X, Y, -52, 20, 9, 18) + .13 * bump1(X, Y, -8, 66, 16, 16) + .10 * ss(20, 70, Y))
    x, y, h, A = mountains(up, 100, -20, 21, talus=1.55, k=.055, band=2.2, hard=.45); h = h * .60; X, Y = np.meshgrid(x, y); d = np.abs(wrapx(X - river(Y))); fl = ss(6, 2, d); h = h * (1 - fl) + (.25 + .3 * fbm(X, Y, 0, 14, 4)) * fl
    c, s, g, q = paint(x, y, h, A, 31, (9.5, 2.2), 6); w = ss(1.6, 1.2, d + 1.2 * fbm(X, Y, 0, 18, 3)); h = h * (1 - w); c = over(c, np.array([.05, .10, .11]), w[..., None]); c = np.concatenate([c, 1 - w[..., None]], -1)
    P = land('far', x, y, h, c, ground_mat(bump=.6, scale=2.2), .55, 30); T = ss(-.25, .25, fbm(X, Y, 0, 16, 5, .55, 0, 77) + .25) * ss(8, 4, h + 2.5 * g) * (w < .02) * ss(1.3, .8, s); pts, z, k = plant(rng, x, y, P, T, 26000, .85, (0, 4), 1.35); scatter(pts, z, k, forest_meshes()[:4], 3)


def sky():
    """Morning sky: sun glow from the upper left, one heaped hero cloud on the right, rows of small ones towards the horizon."""
    w, h = 1920, 1080; x, y = np.meshgrid(np.arange(w) / w, np.arange(h) / h); t = ss(0, .62, y)[..., None]; c = np.array([.045, .17, .50]) * (1 - t) ** 1.2 + np.array([.42, .64, .86]) * (1 - (1 - t) ** 1.2)
    c = over(c, np.array([.92, .82, .66]), (ss(.30, .62, y) * .62)[..., None] * np.exp(-((x - .30) / .62) ** 2)[..., None]); d = np.hypot((x - .10) * 1.6, y - .10); c = c + np.array([1, .80, .52]) * (1.5 * np.exp(-d / .13) + .36 * np.exp(-d / .5))[..., None]
    ci = fbm(x * 40 + y * 30, y * 210 - x * 40, 3, 14, 7, .6, 0, 4) * .5 + fbm(x * 60, y * 90, 9, 8, 5, .5, 0, 5); c = over(c, np.array([.95, .95, .95]), (np.clip(ci * 1.7 - .12, 0, .75) * ss(.42, .05, y) * .40)[..., None])
    su = np.array([1.9, 1.62, 1.25]); am = np.array([.24, .36, .56]); hz = np.array([.72, .78, .82])
    for i, (cx, cy, s, f, a) in enumerate([(300, 560, .34, .62, .9), (760, 545, .28, .66, .9), (1130, 566, .36, .62, .9), (1650, 560, .36, .60, .9), (620, 430, .52, .38, .95), (1790, 420, .55, .34, 1), (1290, 500, 1.18, .12, 1)]):
        big = i == 6; put_cloud(c, cumulus(40 + i, int(940 * s), int(520 * s), (300, 166, 150) if big else (200, 110, 90), 9, 1. if big else .55, peak=.56 if big else .4 + .05 * i), cx, cy, su, am, f, hz, a)
    return c


def far(out):
    """Snow peaks on the horizon, baked into the sky picture."""
    c = sky(); r, a, P = passes(f'{out}/{NAME}-range.npz', 1920); y, zz = P[..., 1:2], P[..., 2:3]
    f = np.clip(.44 + .10 * ss(0, 80, y) + .46 * ss(13, 2, zz), 0, .97); hz = over(np.array([.40, .60, .84]), np.array([.88, .84, .74]), ss(14, 4, zz)); r = over(r, hz, f); top = 330; n = min(1080 - top, r.shape[0]); c[top:top + n] = over(c[top:top + n], r[:n], a[:n]); c[top + n:] = np.array([.80, .80, .74])
    save(f'{out}/sky-{NAME}.png', film(sat(rays(c, 0, 1080, .10), 1.12), 1.0))


def rays(c, y0, hpx, amount, slant=1.5, x0=0):
    """Shafts of sun from the upper left."""
    h, w = c.shape[:2]; X, Y = np.meshgrid(np.arange(w), np.arange(h) + y0); u = (X - X.max() * .02 + 260) / (Y + 330.); n = fbm(u * 40, 0, 0, 14, 4, .6, 0, 8); k = ss(-.05, .5, n) * ss(0, .25, Y / hpx) * ss(.95, .4, Y / hpx) * np.exp(-((u - .9) / 1.0) ** 2); return c + np.array([1, .84, .58]) * (k * amount)[..., None]


def grade(out, q):
    """Aerial haze by depth, mist lying in the valleys, shafts of light in the mist, film curve."""
    r, a, P = passes(f'{out}/{NAME}-{q}.npz'); X, Y, Z = P[..., 0], P[..., 1], P[..., 2]
    base, per, low, mh, blue = {'1': (.05, .0036, .74, 2.6, .85), '2': (.02, .0052, .62, 2.2, .6), '3': (.0, .0028, .30, 1.8, .4)}[q]; floor = {'1': .6, '2': 4.6, '3': -.5}[q]
    d = np.clip(Y + 20, 0, None); f = 1 - (1 - base) * np.exp(-d * per); n = fbm(X, Y * .8, Z * 1.6, 7, 6, .55, 0, 61); m = low * np.exp(-np.clip(Z + 1.8 * n - floor, 0, None) / mh) * ss(-.55, .35, n + .012 * d); g = 1 - (1 - f) * (1 - m)
    sh = ss(-.02, .45, fbm(X + (Z + Y * .2) * 1.15, 0, 0, 9, 4, .6, 0, 12)); hz = over(np.array([.27, .47, .78]) * blue + np.array([.80, .80, .76]) * (1 - blue), np.array([.95, .87, .70]), np.clip(m * 1.1, 0, 1)[..., None]) * (.86 + .34 * sh * ss(0, .6, g))[..., None]
    r = over(sat(r, 1.18), hz, np.clip(g, 0, .96)[..., None]); px, py = np.meshgrid(np.arange(r.shape[1]), np.arange(r.shape[0])); u = px * W / r.shape[1] - py * W / r.shape[1] * .95; u = u - py * .004
    be = ss(-.10, .42, fbm(u, 0, 0, 11, 4, .55, 0, 15)) * np.sin(np.clip((px / r.shape[1] - .02) / .72, 0, 1) * math.pi) * ss(1., .25, py / r.shape[0]); r = r * (1 - .12 * be)[..., None] + np.array([1, .86, .60]) * (be * {'1': .24, '2': .13, '3': .04}[q])[..., None]
    r = spray(r, f'{out}/{NAME}-{q}.json', (.80, .86, .90)); r, a = skirt(r, a, {'3': (.10, .16, .10)}.get(q, (.74, .74, .68))); save(f'{out}/land-{NAME}-{q}.png', film(r, 1.06), a)


def layer0():
    def up(X, Y): return .04 + .13 * bump1(X, Y, -38, 40, 13, 20) + .60 * bump1(X, Y, -5, 44, 7, 11, 1.4) + .20 * bump1(X, Y, 9, 48, 9, 12) + .16 * bump1(X, Y, 38, 40, 13, 20) + .10 * bump1(X, Y, -20, 50, 9, 12)
    x, y, h, A = mountains(up, 80, -10, 5, res=(1408, 800), talus=2.0, k=.05, soft=.03, drops=60000, band=1.2, hard=.4); h = h * 25 / h.max(); c, *_ = paint(x, y, h, A, 9, (8, 3), 3, rock=(.17, .165, .17)); land('range', x, y, h, c, ground_mat(bump=.6, scale=1.6), .7, 26, copies=(0,))


def layer1(rng):
    """Far range: two massifs with waterfalls, an open valley with a river between them."""
    river = lambda Y: 3 + 9 * np.sin(Y / 15 + .6) * ss(-20, 20, Y)
    def up(X, Y): d = np.abs(wrapx(X - river(Y))); v = ss(3, 17 + Y * .08, d); return v * (.03 + .24 * bump1(X, Y, -33, 40, 14, 26) + .27 * bump1(X, Y, 37, 32, 13, 22) + .13 * bump1(X, Y, -52, 20, 9, 18) + .05 * bump1(X, Y, -8, 66, 16, 16) + .05 * ss(20, 70, Y))
    x, y, h, A = mountains(up, 100, -20, 21, res=(1408, 1000), talus=1.6, k=.055, band=2.2, hard=.5, drops=120000); h = h * 21 / h.max(); X, Y = np.meshgrid(x, y); d = np.abs(wrapx(X - river(Y))); fl = ss(6, 2, d); h = h * (1 - fl) + (.25 + .3 * fbm(X, Y, 0, 14, 4)) * fl; falls = []
    for a, b, z0, z1, r, dr in ((-28, -14, 11, 13.5, 1.5, 6.5), (18, 34, 11, 14, 1.3, 5.5), (-46, -34, 11, 14, 1.0, 5)): fx, fy = face(x, y, h, 11, a, b, z0, z1, dr); falls.append((fx, fy, *niche(x, y, h, fx, fy, r, dr, 3.5), r)); print('fall', falls[-1])
    c, s, g, q = paint(x, y, h, A, 31, (15., 1.8), 14, (.85, 1.35), ((.035, .070, .014), (.100, .140, .030)), (.205, .190, .170)); w = ss(1.6, 1.2, d + 1.2 * fbm(X, Y, 0, 18, 3)); h = h * (1 - w); c = over(c, np.array([.05, .10, .11]), w[..., None]); c = np.concatenate([c, 1 - w[..., None]], -1)
    P = land('far', x, y, h, c, ground_mat(bump=.6, scale=2.2), .6, 30); dry = 1.
    for fx, fy, lip, ft, r in falls: dry = dry * ss(r * .9, r * 1.6, np.hypot(wrapx(X - fx), (Y - fy) * .5))
    T = ss(-.25, .2, fbm(X, Y, 0, 16, 5, .55, 0, 77) + .20) * ss(15.5, 11, h + 2.5 * g) * (w < .02) * ss(1.9, 1.2, s) * dry; pts, z, k = plant(rng, x, y, P, T, 60000, .88, (0, 4), 1.9); scatter(pts, z, k, forest_meshes()[:4], 3)
    for i, (fx, fy, lip, ft, r) in enumerate(falls): fall(fx, fy, lip, ft, r * .42, r * .8, fall_mat(), .6, seed=i)


def castle(P, x, y, cx, cy, z, k=.78):
    """The ruined fortress: round towers, broken curtain wall with a gate, a keep that still stands."""
    import bpy; from kit import metal, emit
    M = Masonry(4); before = set(bpy.data.objects); at = ground_at(x, y, P); br = lambda a, k=.5, w=1.3: lambda t: 1 - k * np.exp(-((t - a) / w) ** 2); X = lambda a: cx + a
    M.tower(X(-7.4), cy - .6, z - 1.5, 1.35, 6.4, br(.4, .45), holes=[(4.4, 3.4, .22)]); M.tower(X(-2.0), cy - 2.4, z - 1.6, 1.05, 5.2, holes=[(4.6, 3.4, .2)]); M.tower(X(1.6), cy - 2.4, z - 1.6, 1.05, 5.0, br(5.2, .2, .8), holes=[(4.9, 3.2, .2)]); M.tower(X(7.0), cy - .6, z - 1.8, 1.5, 4.6, br(5.6, .75, 1.6)); M.tower(X(3.9), cy + 3.6, z - 1, 1.15, 9.6, br(1., .16, 1.), holes=[(4.5, 6.6, .22), (4.9, 4., .2)])
    M.wall((X(-6.4), cy - 1.), (X(-2.8), cy - 2.3), z - 1.4, 3.7, top=lambda t: 1 - .42 * math.exp(-((t - .55) / .2) ** 2)); M.wall((X(-1.1), cy - 2.5), (X(.8), cy - 2.5), z - 1.4, 3.9, holes=[(.5, 0, .62, 2.6)]); M.wall((X(2.5), cy - 2.3), (X(5.9), cy - 1.), z - 1.5, 3.5, top=lambda t: 1 - .62 * ss(.35, .9, t)); M.wall((X(-7), cy), (X(-5), cy + 5), z - 1, 3.4); M.wall((X(-5), cy + 5), (X(6), cy + 5), z - 1, 3.6, top=br(.75, .5, .15))
    kx, ky, w, d, h = X(-1.9), cy + 2.2, 2.1, 1.7, 7.6; c = [(kx - w, ky - d), (kx + w, ky - d), (kx + w, ky + d), (kx - w, ky + d)]; win = [(.26, 4.1, .2, .85), (.74, 4.1, .2, .85), (.5, 5.9, .2, .8)]; tp = [lambda t: 1., lambda t: 1 - .35 * t, lambda t: .7, lambda t: 1.]
    for i in range(4): M.wall(c[i], c[(i + 1) % 4], z - 1, h, .55, tp[i], holes=win if i == 0 else ())
    for q in (-5., 4.6, 7.6, -8.5): M.rubble(X(q), cy - 3.2, at, 26, 1.7)
    M.build(stone_mat(amount=.75)); dark = metal('dark', (.02, .016, .012), .95, 0)
    from kit import box, tube
    for t, zz, *_ in win: box(kx - w + 2 * w * t, ky - d + .25, z - 1 + zz + .45, .34, .1, .8, emit('win', (1, .50, .16), 7), 0)
    lamp(X(-.15), cy - 1.3, z + .1, .12, 20, 260); lamp(X(-1.2), cy - 3.0, z + .9, .07, 40, 60); lamp(X(.9), cy - 3.0, z + .9, .07, 40, 60)
    cloth = metal('cloth', (.42, .10, .03), .9, 0, bump=.4)
    for a, b, zz, l in ((-1.9, 2.2, 8.0, 1.5), (3.9, 3.6, 10.2, 1.9), (-7.4, -.6, 5.6, 1.2)):
        tube([(X(a), cy + b, z + zz - 2.4), (X(a), cy + b, z + zz + 1.3)], .045, dark); n = 10; V = []; Fc = []
        for i in range(n + 1): t = i / n; V += [(X(a) + t * l, cy + b + .22 * math.sin(t * 7), z + zz + 1.2 - .12 * t), (X(a) + t * l * .93, cy + b + .22 * math.sin(t * 7 + .3), z + zz + .45 + .15 * t + .08 * math.sin(i * 2.2))]
        bpy.context.scene.collection.objects.link(bpy.data.objects.new('flag', mesh_from('flag', V, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], [cloth])))
    for o in set(bpy.data.objects) - before:  # built at full size, then set down smaller on the crag; neighbours keep their tile offset
        t = round(o.location.x / W) * W; o.location = (t + cx + (o.location.x - t - cx) * k, cy + (o.location.y - cy) * k, z + (o.location.z - z) * k); o.scale = [q * k for q in o.scale]


CX, CY, CZ = 21, 6, 13.6
def layer2(rng):
    """Wooded hills; the fortress on its crag with a waterfall beside it."""
    def up(X, Y): return .012 + .10 * bump1(X, Y, -34, 16, 17, 13) + .055 * bump1(X, Y, -8, 24, 12, 9) + .10 * bump1(X, Y, 44, 20, 13, 13) + .03 * ss(0, 30, Y)
    x, y, h, A = mountains(up, 58, -16, 33, res=(1408, 800), talus=1.0, k=.05, soft=.05, drops=160000); X, Y = np.meshgrid(x, y); h = h * .62 + 3.6 * ss(-16, 4, Y) + fbm(X, Y, 0, 8, 5) * 1.4
    n = fbm(X, Y, 0, 9, 7, .55, 0, 8); n2 = fbm(X, Y, 0, 26, 5, .6, 1, 9) - .42; d = np.hypot(wrapx(X - CX - .5) / 9.8, np.where(Y > CY, (Y - CY) / 11, (Y - CY) / 6.0)) + n * .50 + n2 * .34; top = CZ + .3 * fbm(X, Y, 0, 30, 4) - 2.0 * ss(-4.6, -7.2, wrapx(X - CX)) + .9 * ss(7, 9, wrapx(X - CX))
    ledge = CZ - 5.6 + 4.5 * fbm(X, Y, 0, 5, 3, .5, 0, 71); crag = np.where(d < 1, top, top - (d - 1) * (19 + 16 * n2)); crag = np.where(crag < ledge, ledge - np.maximum(0, d - 1 - (top - ledge) / 26 - .16 - .2 * n2) * 15, crag); h = np.maximum(h, crag); m = ss(1.04, .94, d)
    fx, fy = CX - 10.2, CY - 1.5; j = np.exp(-(wrapx(X - fx) / 1.5) ** 2) * ss(fy - 1.2, fy, Y) * ss(fy + 14, fy + 4, Y); h = h - 0 * j; lip, ft = niche(x, y, h, CX - 8.0, CY - 1.2, 1.5, 8.0, 5)
    c, s, g, q = paint(x, y, h, A, 12, (90, 2), 99, (.62, 1.0), ((.045, .080, .012), (.120, .155, .028)), (.235, .205, .17)); P = land('mid', x, y, h, c, ground_mat(bump=.6, scale=2.6), .85, 26)
    away = ss(1.06, 1.3, d); T = (ss(-.2, .15, fbm(X, Y, 0, 11, 5, .55, 0, 70) + .10) * .95 + .02) * away * ss(1.25, .85, s); pts, z, k = plant(rng, x, y, P, T, 9000, 1.75, (0, 7), 1.3); k = np.where((fbm(pts[:, 0], pts[:, 1], 0, 7, 3, .5, 0, 90) > .05) | (rng.random(len(k)) < .12), k, k % 4); z = np.where(k > 3, z * .78, z); scatter(pts, z, k, forest_meshes(), 5)
    B = (m > .6) * ss(.55, .95, d) * .6 + (d > .98) * (d < 1.4) * ss(1.7, .8, s) * .5; pts, z, k = plant(rng, x, y, P, B, 420, 1.25, (0, 7), 1.7); scatter(pts, z, k, forest_meshes(), 6)
    castle(P, x, y, CX + 1.5, CY, CZ); fall(CX - 8.0, CY - 1.2, lip, ft, .7, 1.3, fall_mat(), .8, seed=2)


def layer3(rng):
    """Near slope: tall spruces and broad trees in groups, boulders, a broken watch tower."""
    def up(X, Y): return .012 + .11 * bump1(X, Y, -46, 6, 13, 12) + .06 * bump1(X, Y, 8, 10, 15, 9) + .09 * bump1(X, Y, 36, 6, 11, 10)
    x, y, h, A = mountains(up, 34, -14, 61, res=(1408, 560), talus=.9, k=.05, soft=.06, drops=90000); X, Y = np.meshgrid(x, y); h = h * .7 + 4 * ss(-14, -2, Y) + fbm(X, Y, 0, 10, 5) * 1.0
    c, s, g, q = paint(x, y, h, A, 19, (90, 2), 99, (.62, 1.0), ((.040, .075, .010), (.115, .155, .026)), (.22, .195, .165)); P = land('near', x, y, h, c, ground_mat(bump=.7, scale=3.2), .8, 40); at = ground_at(x, y, P)
    tx, ty = -18, -1; tz = at(tx, ty); M = Masonry(9); M.tower(tx, ty, tz - .8, 1.7, 8.2, lambda a: 1 - .55 * math.exp(-((a - 5.6) / 1.1) ** 2), H=.24, holes=[(4.5, 5.2, .26)]); M.wall((tx + 1.6, ty - .2), (tx + 7, ty + .6), at(tx + 5, ty) - 1.2, 3.4, top=lambda t: 1 - .8 * t); [M.rubble(tx + a, ty - 2.2, at, 40, 2.4) for a in (0, 3)]; M.build(stone_mat(amount=.75))
    clear = np.minimum(1, np.hypot(wrapx(X - tx - 2) / 7, (Y - ty + 4) / 6)) ** 6; T = (ss(-.05, .22, fbm(X, Y, 0, 9, 4, .5, 0, 44) + .05) + .03) * clear * ss(-13, -9, Y); pts, z, k = plant(rng, x, y, P, T, 1100, 4.6, (0, 7), 1.2); k = np.where(fbm(pts[:, 0], pts[:, 1], 0, 6, 3, .5, 0, 91) > .02, k, k % 4); z = np.where(k > 3, z * .85, z); scatter(pts, z, k, forest_meshes(True), 8, (.95, 1.25))
    pts, z, k = plant(rng, x, y, P, (1 - T) * .5 + .1, 2600, .75, (4, 7), 1.0); scatter(pts, z, k, forest_meshes(), 9, (.6, .8))


def fore(rng):
    from kit import metal
    g = leaf_mat('grass', (.030, .060, .010), (.085, .115, .018), trans=.4); L = leaf_mat('bush', (.022, .055, .010), (.050, .085, .014), trans=.3); bark = metal('bark', (.05, .035, .025), .9, 0); st = stone_mat(amount=.9); import bpy
    b = [boulder(i, st) for i in range(3)]; [m.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile(np.array([.16, .145, .12, 1], np.float32), len(m.vertices))) for m in b]
    foreground(rng, [tuft(i, g) for i in range(4)] + [broadleaf(i, (L, bark), 2600, 13) for i in range(3)] + b, [(900, 8.5, 0, 4, .55), (70, 11, 4, 7, .06), (60, 8, 7, 10, .12)])


# ---------------------------------------------------------------- the painted version (what the game shows)
K = 1.  # share of the final size, for quick looks
GREENS = dict(  # tree colours by tone: deep shade, half shade, light, tip (then snow lit and shaded)
    far=[('#2b566c', '#386f7a', '#5a9488', '#93bd98'), ('#2d5a6c', '#3f7880', '#68a08c', '#a2c69a')], mid=[('#1a4240', '#28604f', '#4a8857', '#7dae66'), ('#1d4843', '#306b52', '#589658', '#9cc46e')], midleaf=[('#24503c', '#3a7446', '#6a9f4e', '#98bb66'), ('#2c573a', '#4a7f43', '#80aa50', '#aac46c')],
    near=[('#0c2622', '#15402f', '#2f6b38', '#74a043'), ('#0e2a26', '#194733', '#3a7638', '#86ac48')], nearleaf=[('#143322', '#28562a', '#4f8034', '#98b84c'), ('#1c3a20', '#355e28', '#678c34', '#b4c056')])
def pals(k): from paint_04 import pal; return [pal(*c, '#ffffff', '#a0b8d8') for c in GREENS[k]]


def paint_sky(out, dest):
    """Clear morning: deep blue above, warm at the horizon, one heaped cloud over a snow range drawn in cool, pale planes."""
    from paint_04 import View, mountain, pal, ramp, cloud, streaks, down, lay, store, crisp, hexc, aa
    w, h = int(5120 * K), int(3200 * K); c = ramp(h, w, [(0, '#1a5cb8'), (.16, '#2f7fd2'), (.34, '#6fb2e8'), (.50, '#b9dcf2'), (.62, '#f6e9cf'), (1, '#cfe3e0')]); x, y = np.meshgrid(np.arange(w, dtype=np.float32) / h, np.arange(h, dtype=np.float32) / h); d = np.hypot(x - .16, y - .10); c = np.clip(c + (np.exp(-d / .07)[..., None] * [.55, .45, .25] + np.exp(-d / .42)[..., None] * [.20, .15, .05]), 0, 1).astype(np.float32)
    streaks(c, .02, .40, hexc('#ffffff'), .60, 5); H = h
    white = pal('#a3c2e4', '#c9dcf0', '#f4f7f8', '#fffdf4'); low = pal('#a9c8e4', '#cfe0ee', '#f3f1e8', '#fffaf0')
    for cx, cy, a, b, s in ((.10, .505, .30, .055, 3), (.42, .515, .34, .060, 4), (.80, .50, .30, .055, 5), (1.12, .515, .36, .06, 6), (1.47, .505, .34, .06, 7)): cloud(c, cx * H, cy * H, a * H, b * H, low, s, 9, .45)
    for cx, cy, a, b, s, n, pk in ((.475, .375, .40, .175, 21, 7, .56), (.12, .43, .24, .075, 12, 6, .42), (1.16, .37, .60, .26, 23, 8, .52), (.80, .24, .20, .055, 14, 6, .5), (1.50, .28, .22, .07, 15, 6, .4)): cloud(c, cx * H, cy * H, a * H, b * H, white, s, n, pk)
    def up(X, Y): return .04 + .30 * bump1(X, Y, -36, 40, 8, 13, 1.5) + .16 * bump1(X, Y, -49, 44, 9, 14) + .60 * bump1(X, Y, -14, 44, 7, 11, 1.4) + .20 * bump1(X, Y, 0, 48, 9, 12) + .34 * bump1(X, Y, 28, 42, 9, 14, 1.5) + .16 * bump1(X, Y, 42, 40, 9, 16)
    X, Y, hh, A = mountains(up, 80, -10, 5, res=(1408, 800), talus=1.9, k=.05, soft=.05, drops=30000, band=1.2, hard=.4); hh = hh * 24 / hh.max(); v = View(X, Y, hh, (38, -3, 8), w, int(w * 38 / W), form=9)
    m = mountain(v, pal('#5f8ab8', '#7099c4', '#86acd0', '#a9c4da', '#c8d6de'), pal('#92b6de', '#a8c8e8', '#d9e7f3', '#f4f3ee'), line=8.5, band=.05, detail=.7, seed=9); r = v.ridge(1.2, 4); m = m * (1 - .10 * r[..., None]); t = ss(13, 3, v.Z); m = lay(m, hexc('#a8cbe0'), np.maximum(t * .85, ss(2.2, .6, v.Z))); top = int(h * .345); n = min(h - top, v.h); c[top:top + n] = lay(c[top:top + n], m[:n], v.mask[:n].astype(np.float32)); c[top + n:] = hexc('#a8cbe0')
    store(f'{out}/sky-{NAME}.png', crisp(down(c)), dest and f'{dest}/sky-{NAME}.webp', 90)


def paint1(out, dest):
    """Far range: two massifs with snow heads and waterfalls, forest in clear stands, an open valley with a river."""
    from paint_04 import View, mountain, pal, down, lay, store, crisp, hexc, aa, spruce, stand, forest, close, box, f32
    river = lambda Y: 3 + 9 * np.sin(Y / 15 + .6) * ss(-20, 20, Y)
    def up(X, Y): d = np.abs(wrapx(X - river(Y))); v = ss(3, 17 + Y * .08, d); return v * (.03 + .24 * bump1(X, Y, -33, 40, 14, 26) + .27 * bump1(X, Y, 37, 32, 13, 22) + .13 * bump1(X, Y, -52, 20, 9, 18) + .05 * bump1(X, Y, -8, 66, 16, 16) + .05 * ss(20, 70, Y))
    x, y, h, A = mountains(up, 100, -20, 21, res=(1408, 1000), talus=1.6, k=.055, soft=.05, band=2.2, hard=.5, drops=60000); h = h * 21 / h.max(); X, Y = np.meshgrid(x, y); d = np.abs(wrapx(X - river(Y))); fl = ss(6, 2, d); h = h * (1 - fl) + (.25 + .3 * fbm(X, Y, 0, 14, 4)) * fl; wt = ss(1.9, 1.7, d + .8 * fbm(X, Y, 0, 18, 3)); h = h * (1 - wt)
    v = View(x, y, h, H_['1'], int(6144 * K), int(2040 * K), form=8); m = mountain(v, pal('#3f6079', '#4c7087', '#6b8b97', '#a3a99c', '#c9c2a8'), pal('#86acd4', '#a6c4e2', '#eaf0f3', '#fffaf0'), line=13.4, seed=31, band=.10, green=pal('#3a6d84', '#4b8490', '#86b39c'), tree=13.5)
    wa = v.take(wt); m = lay(m, hexc('#5fa3c4'), aa(wa, .5)); m = lay(m, hexc('#d8eef2'), aa(wa, .5) * aa(v.noise(60, 3, seed=5, ky=4.), .25)); r = v.ridge(1.0, 5); m = lay(m, hexc('#33566f'), r * .55); far_ = ss(20, 90, v.Y); m = lay(m, hexc('#8dbad2'), far_ * .38)
    im = f32(np.concatenate([m, v.mask[..., None]], -1)); im[..., :3] *= im[..., 3:]; im = down(im); im[..., :3] /= np.maximum(im[..., 3:], 1e-3); im = f32(im); rng = np.random.default_rng(7)
    T = ss(-.02, .10, v.noise(15, 4, .55, seed=77) + .06) * ss(13.5, 11.5, v.Z + 2 * v.noise(9, 3, seed=8)) * ss(2.0, 1.5, v.slope) * (wa < .05); forest(im, v, T, 2600, 64 * K, stand(spruce, [int(q * K) for q in (24, 34, 46, 60, 80)], 5, 3), pals('far'), rng, far=.55); close(im, '#6f9c98', v); store(f'{out}/land-{NAME}-1.png', crisp(im), dest and f'{dest}/land-{NAME}-1.webp')


def hills(up, depth, near, seed, frame_, talus, lift, w, hpx, extra=None, form=8):
    from paint_04 import View
    x, y, h, A = mountains(up, depth, near, seed, res=(1408, int(1408 * depth / W)), talus=talus, k=.05, soft=.06, drops=50000); X, Y = np.meshgrid(x, y); h = h * .66 + lift * ss(near, near + 18, Y) + fbm(X, Y, 0, 8, 5) * 1.2
    if extra: h = extra(X, Y, h)
    return View(x, y, h, frame_, w, hpx, form=form)
def ground(v, rock, green, bare=1.0, seed=12, water=None):
    from paint_04 import mountain, pal, lay, hexc
    m = mountain(v, rock, green=green, tree=99, detail=.6, seed=seed, band=.12); r = v.ridge(.8, 6); return lay(m, green[0] * .8, r * .6)
def rgba(m, v): from paint_04 import f32, down; im = f32(np.concatenate([m * v.mask[..., None], v.mask[..., None]], -1)); im = down(im); im[..., :3] /= np.maximum(im[..., 3:], 1e-3); return f32(im)


def paint2(out, dest):
    """Wooded hills with sunlit clearings; the fortress on its crag."""
    from paint_04 import pal, lay, store, crisp, spruce, leafy, stand, forest, row, close, landmark, paste
    def up(X, Y): return .012 + .10 * bump1(X, Y, -34, 16, 17, 13) + .055 * bump1(X, Y, -8, 24, 12, 9) + .10 * bump1(X, Y, 44, 20, 13, 13) + .03 * ss(0, 30, Y)
    v = hills(up, 58, -16, 33, H_['2'], 1.0, 3.6, int(6144 * K), int(1860 * K)); im = rgba(ground(v, pal('#3e4a48', '#55625a', '#7b8068', '#b3a884', '#d3c69a'), pal('#2f6455', '#3f7a58', '#74a35c')), v); rng = np.random.default_rng(7); S = [int(q * K) for q in (48, 64, 84, 108)]; sp, lf = stand(spruce, S, 5, 5), stand(leafy, S, 4, 9)
    T = ss(.0, .10, v.noise(11, 4, .55, seed=70) + .04) * ss(1.7, 1.2, v.slope); B = T * ss(.0, .08, v.noise(7, 3, seed=90)); back = ss(2, 6, v.Y); forest(im, v, T * back, 1500, 82 * K, sp, pals('mid'), rng, far=.35); forest(im, v, B * back, 420, 70 * K, lf, pals('midleaf'), rng, far=.3)
    f = f'{out}/castle/{NAME}-2.npz'
    if K == 1: o = landmark(f, 1.25, (1.04, 1., .95), part=(.57, .85, 0, .66), keep=lambda X, Y, Z: (np.abs(X - CX - .2) < 10.6 + 1.3 * np.sin(Z * 1.7) + .6 * np.sin(Z * 4.1)) * (Y < 14) * 1., air=('#8fb8b4', .20), foot=.16); paste(im, o, .485 * 3072, 0)  # stands where a player on an upright phone sees it from the right start
    row(im, lf, .48, .76, 560 * K, 34 * K, pals('midleaf'), rng, -40 * K); row(im, sp, .50, .75, 610 * K, 44 * K, pals('mid'), rng, -40 * K)
    forest(im, v, T * (1 - back), 480, 100 * K, sp, pals('mid'), rng, far=.2); forest(im, v, B * (1 - back), 230, 86 * K, lf, pals('midleaf'), rng, far=.2); close(im, '#3f6f4c', v); store(f'{out}/land-{NAME}-2.png', crisp(im), dest and f'{dest}/land-{NAME}-2.webp')


def paintfore(out, dest):
    """Dark leaves and grass at the two ends of the strip, sharp."""
    from paint_04 import pal, store, leafy, stamp, grass, f32
    im = np.zeros((420, 2048, 4), np.float32); rng = np.random.default_rng(3); e = lambda x: ss(26, 50, abs((x - .5) * W)); pl = pal('#0c1f16', '#143322', '#22502a', '#3f7434', '#ffffff', '#ffffff'); sp = [leafy(z, z) for z in (150, 200, 250)]
    for _ in range(26): x = rng.uniform(0, 1); k = e(x); (k > .25) and stamp(im, sp[rng.integers(3)], x * 2048, 420 + 170 - 130 * k + rng.uniform(-20, 30), pl)
    grass(im, 1500, 120, pal('#0d2417', '#153a20', '#1f4d26', '#2f6530'), rng, lambda r: (r.normal(0, .17) if r.random() < .8 else r.random()) % 1, lambda x: 1.0); store(f'{out}/fore-{NAME}.png', im, dest and f'{dest}/fore-{NAME}.webp')


def paint3(out, dest):
    """Near slope: big spruces and broad trees in groups, a broken watch tower."""
    from paint_04 import pal, lay, store, crisp, spruce, leafy, stand, forest, row, close, landmark, paste
    def up(X, Y): return .012 + .11 * bump1(X, Y, -46, 6, 13, 12) + .06 * bump1(X, Y, 8, 10, 15, 9) + .09 * bump1(X, Y, 36, 6, 11, 10)
    v = hills(up, 34, -14, 61, H_['3'], .9, 4, int(6144 * K), int(1680 * K)); im = rgba(ground(v, pal('#28302e', '#3b4540', '#5f6150', '#968b68', '#b8aa7c'), pal('#1a4034', '#28563a', '#4f7d40'), seed=19), v); rng = np.random.default_rng(9); S = [int(q * K) for q in (70, 100, 135, 175, 215)]; sp, lf = stand(spruce, S, 4, 5), stand(leafy, S[:4], 4, 9)
    clear = np.minimum(1, np.hypot(wrapx(v.X + 16) / 7, (v.Y + 3) / 6)) ** 6; T = (ss(.0, .16, v.noise(9, 4, seed=44) + .05) + .02) * ss(-13, -9, v.Y); B = T * ss(.0, .1, v.noise(6, 3, seed=91)); back = ss(-2, 1, v.Y); forest(im, v, T * back, 420, 165 * K, sp, pals('near'), rng, far=.2); forest(im, v, B * back * clear, 90, 130 * K, lf, pals('nearleaf'), rng, far=.2)
    f = f'{out}/tower/{NAME}-3.npz'
    if K == 1: o = landmark(f, 1.0, (1., .98, .94), part=(.27, .38, .34, .72), keep=lambda X, Y, Z: (np.abs(X + 18) < 1.95) * (Y < 2) * 1., air=('#4f7d60', .10), foot=.12); paste(im, o, .27 * 3072, .34 * 840)
    row(im, lf, .305, .35, 640 * K, 34 * K, pals('nearleaf'), rng)
    forest(im, v, T * (1 - back) * clear, 260, 150 * K, sp, pals('near'), rng, far=.1); forest(im, v, B * (1 - back) * clear, 90, 125 * K, lf, pals('nearleaf'), rng, far=.1); close(im, '#1d4030', v); store(f'{out}/land-{NAME}-3.png', crisp(im), dest and f'{dest}/land-{NAME}-3.webp')


H_ = {'fore': (21, 1.0, 4), 'range': (38, -3, 8), '1': (34, -4, 11), '2': (31, -6.5, 10), '3': (28, -4, 8)}
if __name__ == '__main__':
    out, parts = sys.argv[1], sys.argv[2].split(','); scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1; spp = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4].isdigit() else 32
    if parts[0].startswith('paint'):  # python scene_valley.py OUT paint[,sky,1,2,3] [size] [DEST]
        K = scale; dest = sys.argv[4] if len(sys.argv) > 4 else ''; f = {'sky': paint_sky, '1': paint1, '2': paint2, '3': paint3, 'fore': paintfore}; [f[q](out, dest) for q in (parts[1:] or f)]; sys.exit()
    for q in parts:
        from kit import reset
        rng = np.random.default_rng(7)
        if q == 'grade': [grade(out, a) for a in '123' if os.path.exists(f'{out}/{NAME}-{a}.npz')]; far(out); os.path.exists(f'{out}/{NAME}-fore.npz') and grade_fore(out, NAME, (.75, .95, .85)); continue
        if q == 'range': reset(); light(4.2, SUN, WARM, .8); layer0(); frame(1920 / 20, *H_[q], scale); render(f'{out}/{NAME}-{q}', spp); note(out, NAME, q, H_[q])
        if q == '1': reset(); light(4.6, SUN, WARM, .75); layer1(rng); frame(W, H_[q][0], H_[q][1], H_[q][2], scale); render(f'{out}/{NAME}-{q}', spp); note(out, NAME, q, H_[q])
        if q == '2': reset(); light(4.6, SUN, WARM, .75, rim=.5); layer2(rng); frame(W, *H_[q], scale); render(f'{out}/{NAME}-{q}', spp); note(out, NAME, q, H_[q])
        if q == '3': reset(); light(4.4, SUN, WARM, .75, rim=.7); layer3(rng); frame(W, *H_[q], scale); render(f'{out}/{NAME}-{q}', spp); note(out, NAME, q, H_[q])
        if q == 'fore': reset(); light(1.6, SUN, WARM, .35, rim=3.2); fore(rng); frame(W, *H_[q], scale); render(f'{out}/{NAME}-{q}', spp); note(out, NAME, q, H_[q])
