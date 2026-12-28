"""FROZEN_MOUNTAIN scenery. Usage: python scene_ice.py OUT PART[,PART] [scale] [samples]   PART: range 1 2 3 fore (render) or grade"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack_04 import *
NAME = 'FROZEN_MOUNTAIN'
MOON = (-.74, -.36, .56); COOL = (.80, .90, 1.0)
bump1 = lambda X, Y, x, y, rx, ry, p=2: np.exp(-(np.abs(wrapx(X - x) / rx) ** p + np.abs((Y - y) / ry) ** p))


def paint(x, y, h, seed, bare=(.95, 1.45), ice=0., rock=(.075, .085, .115)):
    """Dark rock where it is steep, wind-packed snow elsewhere, blue ice in the gullies."""
    X, Y = np.meshgrid(x, y); s, gx, gy = slope_of(h, x, y); f = fbm(X, Y, h, 40, 6, .6, 0, seed); g = fbm(X, Y, 0, 9, 6, .55, 0, seed + 1); hollow = blur(h, 6) - h
    st = fbm(X * .15, Y * .15, h * 2.6 + g * 1.5, 30, 4, .6, 0, seed + 2)[..., None]; R3 = np.array(rock) * (1 + .8 * st + .5 * f[..., None]); S = np.array([.72, .81, .93]) * (1 + .07 * g + .08 * f)[..., None]; S = over(S, np.array([.36, .60, .78]), (ss(.15, .8, hollow) * .55)[..., None])
    dust = ss(.05, .4, f + st[..., 0] * .5)[..., None] * .55; c = over(S, over(R3, S, dust), ss(*bare, s + f * .8 - g * .2 - hollow * .5)[..., None]); return c, s, g


def pines(near=False):
    from kit import metal
    bark = metal('bark', (.045, .035, .035), .9, 0); a = leaf_mat('needles', (.008, .026, .026), (.018, .048, .044), snow=.92, trans=.08)
    return [conifer(20 + i, (a, bark), 32 if near else 20, 9 if near else 7, .19 + .03 * (i % 3), 6 if near else 4) for i in range(4)]


def aurora(w, h):
    """Folded curtains: every curve is walked in tiny steps and each step throws a thin ray upwards, so folds become bright by themselves."""
    im = np.zeros((h, w, 3)); r = np.random.default_rng(3); Vx, Vy = w * .60, -h * 2.4
    for q, (x0, x1, y0, y1, amp, L, power, seed) in enumerate([(-200, 2150, 470, 210, 120, 330, 1.0, 1), (-100, 1300, 250, 130, 90, 240, .55, 2), (900, 2300, 420, 330, 70, 250, .50, 3)]):
        t = np.linspace(0, 1, 26000); n = lambda f, k: fbm(t * W, q * 9., 0, f, 4, .5, 0, seed * 10 + k); X = x0 + (x1 - x0) * t + 520 * n(4, 1) + 150 * n(11, 2); Y = y0 + (y1 - y0) * t + amp * 2.6 * n(3, 3) + 60 * n(9, 4); I_ = np.clip(.55 + 1.7 * n(5, 5), .08, 2) * np.clip(.8 + .85 * n(90, 6) + .35 * n(300, 9), .15, 2.1) * np.clip(np.sin(np.clip(t, 0, 1) * math.pi) * 3, 0, 1); Ln = L * np.clip(1 + 1.1 * n(26, 7), .35, 2)
        for v0 in np.linspace(-.05, 1.6, 420):
            v = v0 + r.random(t.size) * 1.65 / 420
            py = Y - v * Ln; k = (Y - py) / (Y - Vy); px = X + (Vx - X) * k; e = I_ * (ss(-.05, .035, v) * np.exp(-np.maximum(v, 0) * 2.5)) * Ln / 420 * power; m = (px >= 0) & (px < w - 1) & (py >= 0) & (py < h - 1); ix = px[m].astype(int); iy = py[m].astype(int); fx = px[m] - ix; e = e[m]; u = np.clip(v0, 0, 1)
            col = np.array([.08, 1.0, .36]) * (1 - u) ** 1.4 + np.array([.42, .16, .95]) * u ** .8 * .75
            for d, wt in ((0, 1 - fx), (1, fx)):
                b = np.bincount(iy * w + ix + d, wt * e, w * h).reshape(h, w); im += b[..., None] * col
    im = np.stack([np.asarray(Image.fromarray(im[..., i].astype(np.float32)).resize((w, h))) for i in range(3)], -1); from PIL import ImageFilter
    def soft(a, s): d = 4 if s > 10 else 1; k = max(1, int(s / d)); q = a[::d, ::d]; [q := (np.cumsum(np.pad(q, ((k + 1, k), (0, 0), (0, 0)), 'edge'), 0)[2 * k + 1:] - np.cumsum(np.pad(q, ((k + 1, k), (0, 0), (0, 0)), 'edge'), 0)[:-2 * k - 1]) / (2 * k + 1) for _ in range(2)]; [q := (np.cumsum(np.pad(q, ((0, 0), (k + 1, k), (0, 0)), 'edge'), 1)[:, 2 * k + 1:] - np.cumsum(np.pad(q, ((0, 0), (k + 1, k), (0, 0)), 'edge'), 1)[:, :-2 * k - 1]) / (2 * k + 1) for _ in range(2)]; return q if d == 1 else np.stack([np.asarray(Image.fromarray(q[..., i].astype(np.float32)).resize((w, h), Image.BICUBIC)) for i in range(3)], -1)
    return soft(im, 1.2) * .75 + soft(im, 14) * .35 + soft(im, 70) * .45


def sky():
    w, h = 1920, 1080; x, y = np.meshgrid(np.arange(w) / w, np.arange(h) / h); t = ss(0, .60, y)[..., None]
    c = np.array([.006, .018, .075]) * (1 - t) + np.array([.055, .19, .38]) * t; c = over(c, np.array([.50, .36, .36]), (np.exp(-((y - .56) / .12) ** 2) * np.exp(-((x - .22) / .42) ** 2) * .55)[..., None]); r = np.random.default_rng(5)
    for n, a, s in ((1500, .22, 0), (260, .8, 0), (26, 1.6, 1)):
        i, j, b = r.integers(2, w - 2, n), (r.random(n) ** 1.3 * h * .52).astype(int) + 2, r.random(n) ** 2 * a; tint = np.where(r.random((n, 1)) > .7, [[1, .85, .7]], [[.8, .9, 1]]); b = b * ss(.55, .25, j / h)
        np.add.at(c, (j, i), b[:, None] * tint)
        for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0)): np.add.at(c, (j + dj, i + di), b[:, None] * tint * (.45 if s else .16))
    c = c + aurora(w, h) * AUR
    f = fbm(x * 38, y * 190, 4, 10, 7, .58, 0, 6); g = fbm(x * 38, y * 190 - 2.2, 4, 10, 7, .58, 0, 6); m = ss(.02, .42, f + .10) * ss(.26, .44, y) * ss(.62, .50, y); lit = np.clip(.45 + 2.2 * (f - g), 0, 1)[..., None]  # thin banks of cloud, lit from above
    c = over(c, np.array([.045, .11, .22]) * (1 - lit) + np.array([.26, .34, .46]) * lit, (m * .72)[..., None])
    return c
AUR = .13


def layer0():
    def up(X, Y): return .04 + .45 * bump1(X, Y, -30, 42, 8, 12, 1.4) + .30 * bump1(X, Y, -15, 48, 8, 12) + .20 * bump1(X, Y, 8, 44, 9, 14) + .5 * bump1(X, Y, 27, 44, 7, 11, 1.4) + .2 * bump1(X, Y, 42, 40, 9, 14)
    x, y, h, A = mountains(up, 80, -10, 15, res=(1408, 800), talus=2.1, k=.05, soft=.03, drops=60000, band=1.2, hard=.4); h = h * 24 / h.max(); c, *_ = paint(x, y, h, 9, (1.1, 1.8)); land('range', x, y, h, c, ground_mat(bump=.6, scale=1.6), .8, 26, copies=(0,))


def glacier(X, Y, seed, cells=26):
    """Seracs: blocks of different height split by deep crevasses. Returns height (about -1..1) and how deep in a crack we are."""
    a, b = worley(X + 1.2 * fbm(X, Y, 0, 30, 3), Y * 1.25, 0, cells, seed); e = ss(.02, .20, b - a); q = fbm(X, Y, 0, 34, 5, .55, 0, seed) * .5 + (.5 - a) * .7; return q * e - (1 - e) * 1.6, 1 - e


def layer1(rng):
    """Horned peaks, and a glacier that comes down between them and ends in a glowing wall of ice."""
    mid = lambda Y: 6 + 10 * np.sin(Y / 24 - .4)
    def up(X, Y): d = np.abs(wrapx(X - mid(Y))); v = np.maximum(ss(6, 18, d), .8 * ss(48, 66, Y)); return v * (.03 + .28 * bump1(X, Y, -31, 34, 10, 18) + .22 * bump1(X, Y, -48, 24, 10, 16) + .34 * bump1(X, Y, 38, 36, 9, 18, 1.6) + .12 * bump1(X, Y, 24, 60, 9, 14) + .16 * bump1(X, Y, -12, 58, 9, 12) + .11 * bump1(X, Y, 8, 76, 9, 10) + .03 * ss(20, 70, Y))
    x, y, h, A = mountains(up, 100, -20, 27, res=(1408, 1000), talus=1.8, k=.055, band=2.0, hard=.5, drops=100000); h = h * 21.5 / h.max(); X, Y = np.meshgrid(x, y); d = np.abs(wrapx(X - mid(Y))); g0, cr = glacier(X, Y, 5, 46); wall = 9 + 3 * fbm(X, Y * 0, 0, 9, 4); ice = ss(10.5, 7.5, d * (.8 + .012 * np.clip(Y - wall, 0, 60)) + 3 * fbm(X, Y, 0, 12, 4)) * ss(wall - .5, wall + .3, Y) * (Y < 66); base = 4.6 + .03 * (Y - wall) + 1.8 * ss(24, 32, Y + 4 * fbm(X, Y, 0, 8, 3)) + 2.4 * ss(42, 56, Y + 5 * fbm(X, Y, 0, 7, 3)) ; body = base - 1.6 * ss(3.5, 11.5, d) + g0 * .42 + .8 * fbm(X, Y, 0, 9, 3); side = base - .4 - .16 * np.clip(d - 8, 0, None) + 1.6 * fbm(X, Y, 0, 26, 6, .55, 1, 6) - .8
    h = np.where(ice > .5, np.maximum(body, h), np.maximum(h * (1 - ss(12, 8, d) * ss(wall + 4, wall, Y) * .9), np.where((Y > wall) & (Y < 70), side, 0))); c, s, g = paint(x, y, h, 31); I2 = (ice > .5)[..., None]; bl = np.array([.26, .52, .70]) * (1 + .25 * fbm(X, Y, h * 3, 20, 5))[..., None]; c = np.where(I2, over(c, bl, np.clip(ss(.7, 2.2, s) * .85 + cr * .6, 0, 1)[..., None]), c); gl = np.where(I2[..., 0], np.clip(ss(1.2, 3., s) * .10 + cr * .10, 0, .2), 0)
    P = land('far', x, y, h, c, ground_mat(bump=.6, scale=2.2, glow=(.05, .38, .70)), .7, 30, glow=gl); T = ss(-.2, .2, fbm(X, Y, 0, 16, 5, .55, 0, 77) + .08) * ss(13, 8, h + 2.5 * g) * (ice < .1) * ss(1.7, 1.0, s); pts, z, k = plant(rng, x, y, P, T, 30000, .9, (0, 4), 1.8); scatter(pts, z, k, pines(), 3)


def slab_mat():
    from kit import new_mat, finish
    m, k = new_mat('slab'); P = (k('ShaderNodeNewGeometry'), 0); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 1.2, 'Detail': 7.0}); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 1)}); c = k.mix(k.ramp(n, (.35, 0.0), (.68, 1.0)), (.14, .42, .62), (.45, .70, .84)); c = k.mix(k.ramp(k.math('ADD', (z, 2), k.math('MULTIPLY', (n, 0), .5)), (.72, 0.0), (1.0, 1.0)), c, (.74, .83, .94))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .28, 'Emission Color': (.04, .45, .75, 1), 'Emission Strength': .10, 'Normal': k('ShaderNodeBump', {'Strength': .5, 'Distance': .1, 'Height': n})})); return m


def slabs(rng, at, places, mat):
    """Pressure ice: tilted, broken plates."""
    from kit import mesh; import bmesh
    for x, y, n, sx, size in places:
        for _ in range(n):
            a, b = x + rng.normal() * sx, y + rng.normal() * 1.1; bm = bmesh.new(); s = size * rng.uniform(.5, 1.5)
            for _ in range(9): bm.verts.new(rng.uniform(-1, 1, 3) * [s, s * .7, s * .34])
            bmesh.ops.convex_hull(bm, input=bm.verts); o = mesh('slab', bm, mat, .03, 1, False); o.location = (a, b, at(a, b) + s * .25); o.rotation_euler = rng.uniform(-.9, .9, 3)


def wood(name='wood', tone=(.125, .088, .062), frost=.8):
    from kit import new_mat, finish
    m, k = new_mat(name); co = (k('ShaderNodeTexCoord'), 3); n = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: co, 3: (.5, 3., 3.)}), 'Scale': 2.2, 'Detail': 8.0, 'Roughness': .65}); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 1)}); w = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 1.4, 'Detail': 7.0}); a = k('ShaderNodeAttribute', attribute_name='plank')
    c = k.mix(k.ramp(n, (.3, 0.0), (.7, 1.0)), tuple(q * .45 for q in tone), tuple(q * 1.35 for q in tone)); c = k.mix(k.math('MULTIPLY', (a, 2), .75), c, (.012, .010, .010)); c = k.mix(k.math('MULTIPLY', k.ramp(k.math('ADD', k.math('MULTIPLY', (z, 2), .8), (w, 0)), (.62, 0.0), (.95, 1.0)), frost), c, (.72, .81, .92)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .8, 'Normal': k('ShaderNodeBump', {'Strength': .7, 'Distance': .06, 'Height': k.math('SUBTRACT', n, (a, 2))})})); return m


def ship(cx, cy, z, k=1.0, yaw=-14, roll=11, pitch=-7):
    """A three-master caught in the ice: planked hull with torn gaps, stern cabin with light, broken masts, frozen canvas and rigging."""
    import bpy; from kit import tube, box, emit, metal, ball, cyl; from mathutils import Matrix, Euler, Vector
    before = set(bpy.data.objects); r = np.random.default_rng(8); wd = wood(); dk = wood('spar', (.09, .066, .05), .75); L, B, Hh = 21., 2.9, 4.4; nu, nv = 150, 44
    beam = lambda u: B * np.clip(1 - np.abs(2 * u - 1.06) ** (3.2 if u < .53 else 2.5), .0, 1) ** .62 * (1 if u > .1 else .92); sheer = lambda u: Hh * (1 + .30 * (2 * u - .95) ** 2) + (1.15 if u < .235 else 0) + (.55 if u > .86 else 0); xx = lambda u, v: -L / 2 + u * L + (v - .4) * 1.9 * ss(.75, 1, u) - (v - .5) * .9 * ss(.2, 0, u)
    for side in (-1, 1):
        V = []; A = []; F = []; hole = fbm(np.linspace(0, W, nu)[:, None] * .9, np.linspace(0, 16, nv)[None], side * 7., 12, 4, .55, 0, 3)
        for i in range(nu):
            u = i / (nu - 1)
            for j in range(nv): v = j / (nv - 1); q = v * 15; lap = (q % 1) * .035; V.append((xx(u, v), side * (beam(u) * min(1.0, v ** .42) * (1.03 - .10 * max(0, v - .6)) + lap + (.07 if abs(v - .72) < .02 or v > .965 else 0)), v * sheer(u))); A.append(1. if q % 1 > .90 or q % 1 < .05 else r.uniform(0, .25))
        for i in range(nu - 1):
            for j in range(nv - 1):
                if hole[i, j] > .34 and .12 < j / nv < .93 and int(j * 15 / nv) % 5: continue
                F.append((i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1))
        me = mesh_from('hull', V, F, [wd]); me.attributes.new('plank', 'FLOAT', 'POINT').data.foreach_set('value', np.array(A, np.float32)); bpy.context.scene.collection.objects.link(bpy.data.objects.new('hull', me))
    for i in range(24): u = .04 + i * .04; tube([(xx(u, v), s * max(0, beam(u) * min(1, v ** .42) - .10), v * sheer(u) * .98) for s, v in [(-1, t) for t in np.linspace(1, .05, 9)] + [(1, t) for t in np.linspace(.05, 1, 9)]], .10, dk)
    V = []; F = []  # decks and the stern wall
    for i in range(60): u = i / 59; b = beam(u) * .95; h = sheer(u) - .75; V += [(xx(u, .9), -b, h), (xx(u, .9), b, h)]; F += [(2 * i - 2, 2 * i, 2 * i + 1, 2 * i - 1)] if i else []
    sn = metal('snow', (.70, .79, .90), .8, 0, bump=.5, scale=2); bpy.context.scene.collection.objects.link(bpy.data.objects.new('deck', mesh_from('deck', V, F, [sn])))
    lit = emit('win', (1, .50, .16), 9); b = beam(.03)
    for a in range(5): box(xx(0, .8) - .16, -b * .72 + a * b * .36, sheer(0) * .74, .10, b * .24, .8, lit, 0)
    for u in (.045, .085, .125, .165): box(xx(u, .78), -beam(u) * 1.0 - .05, sheer(u) * .775, .42, .10, .55, lit, .0, (0, 0, 8 - u * 60)); box(xx(u, .78), -beam(u) * 1.0 - .09, sheer(u) * .775, .05, .12, .6, dk, 0)
    for u in np.arange(.27, .86, .075): box(xx(u, .6), -beam(u) * .985, sheer(u) * .60, .5, .12, .42, metal('port', (.01, .01, .012), .9, 0), 0)
    masts = [(.24, 9.2, 0.03), (.50, 12.6, -.02), (.76, 7.4, .10)]; bow = (xx(1, 1), 0, sheer(1) * .97); tip = (bow[0] + 4.6, 0, bow[2] + 1.7); tube([(bow[0] - 1.4, 0, bow[2] - .5), tip], .16, dk); tops = []
    for u, h, lean in masts:
        x0, z0 = xx(u, .9), sheer(u) - .8; top = (x0 - lean * h + h * .02, 0, z0 + h); tops.append((x0, z0, top)); cyl((x0, 0, z0 - 1), (x0 + (top[0] - x0) * .62, 0, z0 + h * .62), .24, dk, .19, 12, 0); cyl((x0 + (top[0] - x0) * .58, .1, z0 + h * .58), top, .15, dk, .09, 10, 0); cyl((x0 + (top[0] - x0) * .6, 0, z0 + h * .58), (x0 + (top[0] - x0) * .6, 0, z0 + h * .60), .62, dk, .62, 14, 0)
        for n, (f, yl) in enumerate(((.36, 3.3), (.66, 2.6), (.90, 1.8))):
            if h < 8 and n > 0: continue
            w = r.uniform(-.16, .16) + (.42 if (u == .24 and n == 1) else 0); c = Vector((x0 + (top[0] - x0) * f + .2, -.22, z0 + h * f)); d = Vector((math.cos(w) * .92, -.35, math.sin(w))); tube([c - d * yl, c, c + d * yl], .085, dk); sz = h * .235; nx, nz = 22, 14; V = []; F = []; cut = fbm(np.linspace(0, 40, nx)[:, None], np.linspace(0, 25, nz)[None], u * 50 + n, 20, 4)  # canvas
            for i in range(nx):
                for j in range(nz): s, t = i / (nx - 1) * 2 - 1, j / (nz - 1); q = c + d * yl * .93 * s; V.append((q.x + .15 * math.sin(t * 3), q.y - .55 * math.sin(t * 2.6) * (1 - s * s * .5) + .10 * math.sin(s * 14 + t * 3), q.z - t * sz))
            for i in range(nx - 1):
                for j in range(nz - 1):
                    if j / nz < .55 + 1.5 * cut[i, j] - .5 * abs(i / nx - .4): F.append((i * nz + j, (i + 1) * nz + j, (i + 1) * nz + j + 1, i * nz + j + 1))
            bpy.context.scene.collection.objects.link(bpy.data.objects.new('sail', mesh_from('sail', V, F, [bpy.data.materials.get('canvas') or leaf_mat('canvas', (.30, .27, .23), (.36, .33, .29), snow=.3, trans=.4)])))
    for i, (x0, z0, top) in enumerate(tops):
        for s in (-1, 1):
            for q in range(5): tube([(x0 - 1.1 + q * .55, s * B * .93, z0 + .7), (x0 + (top[0] - x0) * .6, 0, z0 + (top[2] - z0) * .6)], .03, dk)
            for q in range(1, 8): t = q / 9; a = (1 - t); tube([(x0 + (-1.1 + g * .55) * a, s * B * .93 * a, z0 + .7 + ((top[2] - z0) * .6 - .7) * t) for g in range(5)], .022, dk)
        n = tops[i + 1][2] if i < 2 else tip; tube([(top[0] + (n[0] - top[0]) * t, 0, top[2] + (n[2] - top[2]) * t - 1.1 * math.sin(t * math.pi)) for t in np.linspace(0, 1, 9)], .03, dk)
    ice = slab_mat()
    for i in range(110): u = r.random(); s = -1; h = r.uniform(.2, .9) * (1.6 if r.random() < .15 else 1); cyl((xx(u, 1), s * beam(u) * 1.0 - .06, sheer(u) * r.choice([.72, .985])), (xx(u, 1), s * beam(u) - .06, sheer(u) * .985 - h - .1), .055, ice, .004, 5, 0) if i % 2 else None
    M = Matrix.Translation((cx, cy, z)) @ Euler((math.radians(roll), math.radians(pitch), math.radians(yaw))).to_matrix().to_4x4() @ Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -1.6)); bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before: o.matrix_world = M @ o.matrix_world
    for p_, e in (((xx(0, .9) - .4, -.6, sheer(0) + .25), 300), ((tops[1][0] + .6, -1.6, tops[1][1] + 2.2), 420), ((tip[0] - 1.2, -.3, tip[2] - .9), 160), ((xx(.2, 1), -2.4, sheer(.2) + .7), 200)): q = M @ Vector(p_); lamp(q.x, q.y, q.z, .13, 45, e)


SX, SY = -15, 3
def layer2(rng):
    """Frozen sea: the ship among pressure ice on the left, a shelf wall of glowing ice on the right."""
    x = np.arange(1408) * W / 1408 - W / 2; y = -80 + np.arange(1250) * 122 / 1249; X, Y = np.meshgrid(x, y); h = 9.4 + 2.2 * ss(-16, 6, Y) + 1.0 * fbm(X, Y, 0, 8, 6, .5) + .5 * fbm(X, Y, 0, 14, 5, .5, 1, 3) - 2.0 * ss(-4, -16, Y)
    p1, crk = worley(X + 2 * fbm(X, Y, 0, 9, 3), Y * 1.6, 0, 20, 9); h += (ss(.10, .0, crk - p1) * .55 * ss(-.1, .3, fbm(X, Y, 0, 6, 3)))
    g0, cr = glacier(X, Y, 11, 46); wl = 3.5 + 9 * ss(26, 2, np.abs(wrapx(X - 29))) * -1 + 9 + 3.2 * fbm(X, Y * 0, 0, 10, 5); hi = ss(27, 17, np.abs(wrapx(X - 27)) + 2 * fbm(X, Y, 0, 9, 4)); ice = hi * ss(wl, wl + .35, Y); body = 10.8 + 6.6 * hi ** .5 * (1 - .32 * ss(30, 44, X) + .10 * np.sin(X * .33)) + 3.4 * fbm(X, Y, 0, 7, 4) + g0 * .7 - 7 * ss(wl + 5, wl + 15, Y); hill = 11.5 + 4.5 * ss(8, 30, Y) * (.6 + fbm(X, Y, 0, 7, 6)); h = np.maximum(h, np.where(Y > 6, hill * (1 - hi), 0)); h = np.where(ice > .5, np.maximum(h, body), h).astype(np.float32)
    c, s, g = paint(x, y, h, 12, (1.1, 1.7)); I2 = (ice > .4)[..., None]; low = np.clip((body - h) / 5, 0, 1); bl = np.array([.22, .50, .69]) * (1 + .35 * fbm(X * .3, Y * .3, h * 4, 26, 5))[..., None]; c = np.where(I2 | (hi[..., None] > .3) & (s[..., None] > 1.6), over(c, bl, np.clip(ss(.8, 2.4, s) * .9 + cr * .6, 0, 1)[..., None]), c); gl = np.where(hi > .3, np.clip(ss(1.4, 3.5, s) * (.07 + .22 * ss(.05, .5, fbm(X, Y * .3, h * .5, 14, 4) + .1)) + (ice > .4) * cr * .14, 0, .35), 0)
    P = land('mid', x, y, h, c, ground_mat(bump=.6, scale=2.6, glow=(.05, .38, .70)), .75, 26, glow=gl); at = ground_at(x, y, P); T = ss(-.1, .2, fbm(X, Y, 0, 11, 5, .55, 0, 70)) * (hi < .05) * ss(9, 14, Y) * ss(1.2, .8, s); pts, z, k = plant(rng, x, y, P, T, 2600, 1.8, (0, 4), 1.2); scatter(pts, z, k, pines(), 5)
    ship(SX, SY, at(SX, SY), .80); slabs(rng, at, [(SX - 8, SY - 2.6, 26, 2.4, .9), (SX, SY - 3.2, 34, 4, .8), (SX + 9, SY - 2.4, 30, 2.2, 1.1), (18, -2, 26, 9, .8), (40, -3, 20, 8, .9), (-40, -2, 18, 7, .7)], slab_mat())


def hut(cx, cy, z):
    """Cable station: a log house with a snow-laden roof, lit windows, a pylon and its rope."""
    import bpy; from kit import box, cyl, tube, emit, metal, prism
    w = wood('log', (.15, .095, .058), .35); d = wood('beam', (.08, .055, .04), .5); sn = metal('snow', (.72, .80, .91), .8, 0, bump=.5, scale=2); lit = emit('win', (1, .50, .16), 9); st = metal('steel', (.10, .115, .13), .6, .7)
    for i in range(11): cyl((cx - 2.9, cy - 1.8, z + .2 + i * .25), (cx + 2.9, cy - 1.8, z + .2 + i * .25), .14, w, n=10, bevel=0); cyl((cx - 2.7, cy - 2, z + .32 + i * .25), (cx - 2.7, cy + 2, z + .32 + i * .25), .14, w, n=10, bevel=0); cyl((cx + 2.7, cy - 2, z + .32 + i * .25), (cx + 2.7, cy + 2, z + .32 + i * .25), .14, w, n=10, bevel=0)
    for s in (-1, 1): box(cx, cy + s * 1.25, z + 3.75, 7., 3.05, .14, d, .02, (-s * 34, 0, 0)); box(cx, cy + s * 1.22, z + 3.98, 6.9, 2.95, .40, sn, .16, (-s * 34, 0, 0))
    for s in (-1, 1): prism('gable', [(-2, 0), (2, 0), (0, 1.55)], -.08, .08, w, 0).matrix_world = __import__('mathutils').Matrix.Translation((cx + s * 2.7, cy, z + 2.9)) @ __import__('mathutils').Matrix.Rotation(math.pi / 2, 4, 'Z')
    for a in (-1.6, 1.5): box(cx + a, cy - 1.95, z + 1.75, .95, .08, .95, lit, 0); box(cx + a, cy - 2., z + 1.75, .07, .1, 1.0, d, 0); box(cx + a, cy - 2., z + 1.75, 1., .1, .07, d, 0); box(cx + a, cy - 2.05, z + 1.18, 1.2, .3, .1, sn, .03)
    box(cx, cy - 1.95, z + 1.2, .95, .1, 1.95, d, .02); box(cx + 1.6, cy + .5, z + 5., .7, .7, 1.8, metal('chim', (.13, .12, .12), .9, 0), .03); box(cx + 1.6, cy + .5, z + 5.95, .85, .85, .2, sn, .06); lamp(cx - .75, cy - 2.4, z + 2.3, .13, 45, 420)
    px, pz = cx + 7.5, 7.6
    for a in (-.8, .8):
        for b in (-.6, .6): tube([(px + a, cy + b, z - 1), (px + a * .25, cy + b * .3, z + pz)], .09, st)
    for i in range(6): t = i / 6; e = .8 * (1 - t * .75); f = .8 * (1 - (t + .166) * .75); tube([(px - e, cy - .5 * (1 - t), z - 1 + (pz + 1) * t), (px + f, cy - .5 * (1 - t), z - 1 + (pz + 1) * (t + .166))], .05, st); tube([(px + e, cy - .5 * (1 - t), z - 1 + (pz + 1) * t), (px - f, cy - .5 * (1 - t), z - 1 + (pz + 1) * (t + .166))], .05, st)
    box(px, cy, z + pz, 2.6, .3, .25, st, .02); box(px, cy, z + pz + .2, 2.6, .4, .16, sn, .05); tube([(cx + 2.8, cy - .4, z + 4.4), (px - 1.1, cy - .4, z + pz)], .035, st); tube([(px + 1.1, cy - .4, z + pz)] + [(px + 1.1 + 26 * t, cy - .4 - 3 * t, z + pz + 6 * t * t - 2.2 * t) for t in np.linspace(.05, 1, 14)], .035, st); lamp(px, cy - .6, z + pz + .55, .11, 45, 120)


def layer3(rng):
    """Near slope with snowed-in spruces and the cable station."""
    def up(X, Y): return .012 + .11 * bump1(X, Y, 46, 6, 13, 12) + .05 * bump1(X, Y, -12, 10, 15, 9) + .09 * bump1(X, Y, -40, 6, 11, 10)
    x, y, h, A = mountains(up, 34, -14, 61, res=(1408, 560), talus=.9, k=.05, soft=.1, drops=50000); X, Y = np.meshgrid(x, y); h = h * .7 + 4 * ss(-14, -2, Y) + fbm(X, Y, 0, 10, 5) * 1.0; hx, hy = 17, 0; i = int((hy - y[0]) / (y[1] - y[0])); hz = float(h[i, int((hx - x[0]) / (x[1] - x[0]))]) + .5; m = ss(1.25, .8, np.hypot(wrapx(X - hx) / 5, (Y - hy) / 4)); h = (h * (1 - m) + hz * m).astype(np.float32)
    c, s, g = paint(x, y, h, 19, (.75, 1.2)); P = land('near', x, y, h, c, ground_mat(bump=.7, scale=3.2), .8, 40); at = ground_at(x, y, P); hut(hx, hy, hz); clear = np.minimum(1, np.hypot(wrapx(X - hx - 2) / 8.5, (Y - hy + 4) / 7)) ** 6
    T = (ss(-.05, .22, fbm(X, Y, 0, 9, 4, .5, 0, 44) + .05) + .03) * clear * ss(-13, -9, Y); pts, z, k = plant(rng, x, y, P, T, 1000, 4.8, (0, 4), 1.2); scatter(pts, z, k, pines(True), 8, (.95, 1.25)); pts, z, k = plant(rng, x, y, P, (1 - T) * .4 + .1, 420, 1.3, (0, 4), 1.0); scatter(pts, z, k, pines(), 9); slabs(rng, at, [(-20, -8, 14, 9, .7), (30, -9, 14, 10, .7)], slab_mat())


def grade(out, q):
    """Blue-hour haze, ground mist, last pink light on the summits, glow around the lamps."""
    r, a, P = passes(f'{out}/{NAME}-{q}.npz'); X, Y, Z = P[..., 0], P[..., 1], P[..., 2]; base, per, low, mh, top = {'1': (.05, .0052, .62, 2.6, (13, 21)), '2': (.0, .0050, .42, 2.0, (99, 100)), '3': (.0, .005, .28, 2.0, (99, 100))}[q]; floor = {'1': 5.5, '2': 9.5, '3': 3.}[q]
    if q == '1': k = ss(*top, Z + 2.5 * fbm(X, Y, 0, 9, 3))[..., None]; r = r * over(np.ones(3), np.array([1.55, .92, .80]), k)
    d = np.clip(Y + 20, 0, None); f = 1 - (1 - base) * np.exp(-d * per); n = fbm(X, Y * .8, Z * 1.6, 7, 6, .55, 0, 61); m = low * np.exp(-np.clip(Z - floor + 1.8 * n, 0, None) / mh) * ss(-.55, .35, n + .012 * d); g = np.clip(1 - (1 - f) * (1 - m), 0, .96)[..., None]
    r = over(sat(r, 1.12) * {'1': 1., '2': .88, '3': .72}[q], over(np.array([.085, .20, .40]), np.array([.28, .47, .64]), np.clip(m * 1.2, 0, 1)[..., None]), g); hot = np.clip(r - 1.4, 0, 6) * a * (r[..., :1] > r[..., 2:] * 1.5); w = r.shape[1]
    def soft(v, k): v = v[::4, ::4]; t = np.stack([blur(v[..., i], k) for i in range(3)], -1); return np.stack([np.asarray(Image.fromarray(t[..., i].astype(np.float32)).resize((w, r.shape[0]), Image.BICUBIC)) for i in range(3)], -1)
    gl = soft(hot, 5) * .55 + soft(hot, 16) * .75; r = r + gl; r, a = skirt(r, a, {'1': (.24, .40, .56), '2': (.26, .42, .58), '3': (.10, .19, .32)}[q]); a = np.clip(a + (gl.max(-1, keepdims=True) * .6) * (1 - a), 0, 1) * ss(0, 14, np.arange(len(a)))[:, None, None]; save(f'{out}/land-{NAME}-{q}.png', film(r, 1.25), a)


def far(out):
    c = sky(); r, a, P = passes(f'{out}/{NAME}-range.npz', 1920); y, zz = P[..., 1:2], P[..., 2:3]; r = r * over(np.ones(3), np.array([1.9, .95, .78]), ss(10, 20, zz)); f = np.clip(.42 + .12 * ss(0, 80, y) + .46 * ss(13, 2, zz), 0, .97); r = over(r, over(np.array([.10, .24, .47]), np.array([.30, .42, .56]), ss(14, 4, zz)), f); top = 330; n = min(1080 - top, r.shape[0]); c[top:top + n] = over(c[top:top + n], r[:n], a[:n]); c[top + n:] = np.array([.24, .38, .55]); save(f'{out}/sky-{NAME}.png', film(sat(c, 1.1), 1.25))


def fore(rng):
    from kit import metal
    g = leaf_mat('grass', (.10, .10, .09), (.16, .15, .13), snow=.8, trans=.3); st = stone_mat(snow=(.62, .74, .90), amount=1.); b = [boulder(i, st) for i in range(3)]; [m.attributes.new('col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile(np.array([.07, .085, .12, 1], np.float32), len(m.vertices))) for m in b]
    foreground(rng, [tuft(i, g, 26, .6) for i in range(4)] + pines(True) + b, [(260, 6.5, 0, 4, .45), (46, 15, 4, 8, .02), (150, 9, 8, 11, .30)])


# ---------------------------------------------------------------- the painted version (what the game shows)
K = 1.
SNOW = ('#c3d8f2', '#6f97cd')
PINES = dict(far=[('#35588f', '#3f689c', '#5079aa', '#6c93bd'), ('#34568c', '#41699e', '#5580b0', '#7599c2')], mid=[('#15305a', '#1f426f', '#2f5c88', '#5786ad'), ('#173360', '#244a78', '#386592', '#608fb4')], near=[('#0a1a38', '#122a4c', '#1f4366', '#3f6f8e'), ('#0c1e3e', '#163154', '#264c70', '#4a7a98')])
def pals(k, snow=SNOW): from paint_04 import pal; return [pal(*c, *snow) for c in PINES[k]]


def paint_sky(out, dest):
    """Blue hour: stars, calm folded aurora, thin banks of cloud, a horned range with the last pink light on its lit planes."""
    from paint_04 import View, mountain, pal, ramp, streaks, down, lay, store, crisp, hexc, aurora, aa
    w, h = int(5120 * K), int(3200 * K); c = ramp(h, w, [(0, '#081a45'), (.20, '#0f3170'), (.38, '#2560a0'), (.50, '#6a92bd'), (.60, '#d9a9a4'), (1, '#8fb4d8')]); r = np.random.default_rng(5)
    for n, q, b in ((900, 1.4, .55), (220, 2.2, .85), (40, 3.4, 1.)):
        for x, y in zip(r.uniform(0, w, n), r.random(n) ** 1.3 * h * .46):
            q2 = q * K * r.uniform(.8, 1.3) * 1.6; g = int(q2 * 4) + 2; i, j = int(x), int(y); Y, X = np.mgrid[max(0, j - g):min(h, j + g), max(0, i - g):min(w, i + g)]; d = np.hypot(X - x, Y - y); s = np.clip(q2 - d + .5, 0, 1); s = np.maximum(s, (n < 50) * np.clip(1.2 - np.minimum(abs(X - x), abs(Y - y)), 0, 1) * np.clip(1 - d / (q2 * 3.6), 0, 1)); s = s * b * ss(.47, .30, y / h); c[Y, X] = lay(c[Y, X], hexc(r.choice(['#ffffff', '#cfe0ff', '#ffe6cc'])), s)
    aurora(c, [(-.15, 1.75, .33, .17, .075, .20, .85, 1), (-.10, .80, .20, .10, .05, .13, .55, 7), (.70, 1.75, .24, .30, .06, .16, .6, 12)]); streaks(c, .30, .56, hexc('#b9c6e6'), .55, 6, 0., .16); streaks(c, .40, .60, hexc('#f0c2b8'), .5, 9, 0., .20)
    def up(X, Y): return .04 + .45 * bump1(X, Y, -34, 42, 8, 12, 1.4) + .30 * bump1(X, Y, -17, 48, 8, 12, 1.5) + .20 * bump1(X, Y, 6, 44, 9, 14) + .5 * bump1(X, Y, 27, 44, 7, 11, 1.4) + .2 * bump1(X, Y, 42, 40, 9, 14)
    X, Y, hh, A = mountains(up, 80, -10, 15, res=(1408, 800), talus=2.0, k=.05, soft=.05, drops=30000, band=1.2, hard=.4); hh = hh * 24 / hh.max(); v = View(X, Y, hh, (38, -3, 8), w, int(w * 38 / W), form=9)
    m = mountain(v, pal('#2d4a80', '#3c5c94', '#6780b0', '#a48db0', '#c9a3b4'), pal('#4a70ae', '#6489c0', '#b9b6d8', '#f3d0cc'), line=5, band=.06, detail=.7, seed=9); m = m * (1 - .12 * v.ridge(1.2, 4)[..., None]); m = lay(m, hexc('#6f9ac8'), np.maximum(ss(13, 3, v.Z) * .85, ss(2.2, .6, v.Z))); top = int(h * .345); n = min(h - top, v.h); c[top:top + n] = lay(c[top:top + n], m[:n], v.mask[:n].astype(np.float32)); c[top + n:] = hexc('#6f9ac8')
    store(f'{out}/sky-{NAME}.png', crisp(down(c)), dest and f'{dest}/sky-{NAME}.webp', 90)


def rgba(m, v): from paint_04 import f32, down; im = f32(np.concatenate([m * v.mask[..., None], v.mask[..., None]], -1)); im = down(im); im[..., :3] /= np.maximum(im[..., 3:], 1e-3); return f32(im)


def paint1(out, dest):
    """Horned peaks around a snow valley, firs in clear stands, a glacier tongue that ends in an ice cliff."""
    from paint_04 import View, mountain, pal, lay, store, crisp, hexc, aa, spruce, stand, forest, close
    mid = lambda Y: 6 + 10 * np.sin(Y / 24 - .4)
    def up(X, Y): d = np.abs(wrapx(X - mid(Y))); v = np.maximum(ss(6, 18, d), .8 * ss(48, 66, Y)); return v * (.03 + .28 * bump1(X, Y, -31, 34, 10, 18) + .22 * bump1(X, Y, -48, 24, 10, 16) + .34 * bump1(X, Y, 38, 36, 9, 18, 1.6) + .12 * bump1(X, Y, 24, 60, 9, 14) + .16 * bump1(X, Y, -12, 58, 9, 12) + .11 * bump1(X, Y, 8, 76, 9, 10) + .03 * ss(20, 70, Y))
    x, y, h, A = mountains(up, 100, -20, 27, res=(1408, 1000), talus=1.8, k=.055, soft=.05, band=2.0, hard=.5, drops=50000); h = h * 21.5 / h.max(); X, Y = np.meshgrid(x, y); h = h * .88 + 1.2 * fbm(X, Y, 0, 9, 5) + 2 * ss(-20, 0, Y)
    d = np.abs(wrapx(X - mid(Y))); ice = ss(9, 7.5, d + 3 * fbm(X, Y, 0, 12, 4)) * ss(8, 9, Y) * (Y < 66); a, b = worley(X + 1.2 * fbm(X, Y, 0, 30, 3), Y * 1.25, 0, 26, 5); h = h + ice * ((.5 - a) * .8 - .8 * ss(.12, .02, b - a) + 1.2)
    v = View(x, y, h, H_['1'], int(6144 * K), int(2040 * K), form=8); m = mountain(v, pal('#1f3564', '#2b4577', '#45639a', '#7f86b2', '#b79fb4'), pal('#4570b0', '#5a84c0', '#8fb0dc', '#b9c6e6'), line=-4, seed=31, band=.10); i = v.take(ice); crk = v.take(ss(.14, .04, b - a)); m = lay(m, mix2('#4aa3cf', '#8fd2ea', aa(v.L, .45)), aa(i, .5) * np.clip(aa(crk, .45) + .25 * aa(-v.L, -.45), 0, 1)); m = lay(m, hexc('#24406f'), v.ridge(1.0, 5) * .5); m = lay(m, hexc('#6f98cc'), ss(20, 90, v.Y) * .35)
    im = rgba(m, v); rng = np.random.default_rng(7); T = ss(.0, .10, v.noise(13, 4, .55, seed=77) + .03) * ss(13, 10, v.Z + 2 * v.noise(9, 3, seed=8)) * ss(1.8, 1.2, v.slope) * (i < .2); forest(im, v, T, 1300, 72 * K, stand(spruce, [int(q * K) for q in (26, 38, 52, 70, 90)], 5, 3, snow=1), pals('far', ('#a9c2e8', '#6b93cb')), rng, far=.5); close(im, '#5a86bf', v); store(f'{out}/land-{NAME}-1.png', crisp(im), dest and f'{dest}/land-{NAME}-1.webp')
def mix2(a, b, k): from paint_04 import hexc; return hexc(a) + (hexc(b) - hexc(a)) * k[..., None]


def drifts(up, depth, near, seed, frame_, talus, lift, w, hpx, extra=None):
    """Snow hills: form, planes, colours. Returns the view and its picture at final size."""
    from paint_04 import View, mountain, pal, lay, hexc
    x, y, h, A = mountains(up, depth, near, seed, res=(1408, int(1408 * depth / W)), talus=talus, k=.05, soft=.12, drops=20000); X, Y = np.meshgrid(x, y); h = h * .66 + lift * ss(near, near + 18, Y) + fbm(X, Y, 0, 7, 4) * 1.6
    if extra: h = extra(X, Y, h)
    return View(x, y, h, frame_, w, hpx, form=7)


def paint2(out, dest):
    """Snow hills with firs, the ship held by the ice on the left, a shelf wall of blue ice on the right."""
    from paint_04 import mountain, pal, lay, store, crisp, hexc, spruce, stand, forest, row, close, landmark, paste
    def up(X, Y): return .012 + .09 * bump1(X, Y, -40, 20, 15, 13) + .05 * bump1(X, Y, -8, 28, 12, 9) + .05 * bump1(X, Y, 48, 26, 10, 10)
    v = drifts(up, 58, -16, 33, H_['2'], 1.0, 3.4, int(6144 * K), int(1860 * K)); m = mountain(v, pal('#1a2f5a', '#26406e', '#3f5f8f', '#6c86ae', '#8fa3c0'), pal('#3f6cad', '#5380c0', '#7ea6d8', '#a2c0e4'), line=-20, detail=.5, seed=12); m = lay(m, hexc('#35609c'), v.ridge(.8, 5) * .45); im = rgba(m, v); rng = np.random.default_rng(7); sp = stand(spruce, [int(q * K) for q in (52, 70, 92, 120)], 5, 5, snow=1)
    away = ss(.50, .45, v.X / W + .5) + ss(.93, .97, v.X / W + .5); T = ss(.0, .10, v.noise(11, 4, .55, seed=70) + .03) * ss(1.7, 1.2, v.slope); back = ss(3, 7, v.Y); forest(im, v, T * back * away, 800, 92 * K, sp, pals('mid'), rng, far=.3)
    if K == 1:
        o = landmark(f'{out}/wall/{NAME}-2.npz', 1.7, (.98, 1., 1.), part=(.535, .99, .10, .425), keep=lambda X, Y, Z: (Y < 30) * (X > 4.9 + .25 * np.sin(Z * 2)) * 1., planes=14, air=('#5a86bf', .12), foot=.13); paste(im, o, .52 * 3072, 118)
        f = f'{out}/ship/{NAME}-2.npz'
        o = landmark(f, 1.9, (1.05, 1., 1.), part=(.23, .49, 0, .46), keep=lambda X, Y, Z: (Y < 7) * (np.abs(X - SX) < 12.4) * ss(11.6, 12.1, Z) * 1., air=('#4a74b2', .30), foot=.10); paste(im, o, .235 * 3072, 24); row(im, {k: a for k, a in sp.items() if k < 80}, .24, .47, 452, 60, pals('mid'), rng); row(im, sp, .945, 1.0, 420, 40, pals('mid'), rng); row(im, sp, .950, .995, 330, 40, pals('mid'), rng); row(im, sp, .945, .995, 450, 45, pals('mid'), rng)
    forest(im, v, T * (1 - back), 200, 118 * K, sp, pals('mid'), rng, far=.2); close(im, '#4673b2', v); store(f'{out}/land-{NAME}-2.png', crisp(im), dest and f'{dest}/land-{NAME}-2.webp')


def paint3(out, dest):
    """Near slope: tall snowed-in firs and the cable station with its lit windows."""
    from paint_04 import mountain, pal, lay, store, crisp, hexc, spruce, stand, forest, row, close, landmark, paste
    def up(X, Y): return .012 + .11 * bump1(X, Y, 46, 6, 13, 12) + .05 * bump1(X, Y, -12, 10, 15, 9) + .09 * bump1(X, Y, -40, 6, 11, 10)
    v = drifts(up, 34, -14, 61, H_['3'], .9, 4, int(6144 * K), int(1680 * K)); m = mountain(v, pal('#0f1d3c', '#182b50', '#2c4570', '#536b94', '#7888a8'), pal('#284f8c', '#38629f', '#5a86be', '#7fa5d2'), line=-20, detail=.5, seed=19); m = lay(m, hexc('#28508c'), v.ridge(.8, 5) * .45); im = rgba(m, v); rng = np.random.default_rng(9); sp = stand(spruce, [int(q * K) for q in (80, 115, 150, 195, 240)], 4, 5, snow=1); near = pals('near', ('#a5c2e6', '#466fae'))
    clear = np.minimum(1, np.hypot(wrapx(v.X - 18) / 8, (v.Y + 3) / 7)) ** 6; T = (ss(.0, .16, v.noise(9, 4, seed=44) + .05) + .02) * ss(-13, -9, v.Y); back = ss(-1, 2, v.Y); forest(im, v, T * back, 300, 190 * K, sp, near, rng, far=.2); f = f'{out}/hut/{NAME}-3.npz'
    if K == 1: o = landmark(f, 1.7, (1.05, 1., .98), part=(.60, .80, .30, .72), keep=lambda X, Y, Z: ((np.abs(X - 17) < 4.2) | (np.abs(X - 24.5) < .82) | (Z > 11)) * (np.abs(X - 20.5) < 7.6) * (Y < 2.8) * 1., foot=.26); paste(im, o, .60 * 3072, .30 * 840)
    row(im, {k: a for k, a in sp.items() if k < 120}, .672, .735, 565 * K, 75 * K, near, rng, -20 * K)
    forest(im, v, T * (1 - back) * clear, 170, 165 * K, sp, near, rng, far=.1); close(im, '#28508c', v); store(f'{out}/land-{NAME}-3.png', crisp(im), dest and f'{dest}/land-{NAME}-3.webp')


def paintfore(out, dest):
    """Dark fir tops with snow at the two ends of the strip, sharp."""
    from paint_04 import pal, store, spruce, stamp, grass
    im = np.zeros((420, 2048, 4), np.float32); rng = np.random.default_rng(3); pl = pal('#081428', '#0d2140', '#163258', '#2a4f78', '#7f9fcb', '#38598f'); sp = [spruce(z, z, 1.) for z in (260, 330, 400)]
    for _ in range(22): x = rng.normal(0, .10) % 1; k = ss(24, 50, abs((x - .5) * W)); stamp(im, sp[rng.integers(3)], x * 2048, 420 + 250 - 190 * k + rng.uniform(-20, 30), pl)
    grass(im, 420, 80, pal('#1c3358', '#2b4a78', '#4a6d9e'), rng, lambda r: (r.normal(0, .2) if r.random() < .7 else r.random()) % 1, lambda x: 1.0); store(f'{out}/fore-{NAME}.png', im, dest and f'{dest}/fore-{NAME}.webp')


H_ = {'fore': (21, 1.0, 4), 'range': (38, -3, 8), '1': (34, -4, 11), '2': (31, -6.5, 10), '3': (28, -4, 8)}
if __name__ == '__main__':
    out, parts = sys.argv[1], sys.argv[2].split(','); scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1; spp = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4].isdigit() else 32
    if parts[0].startswith('paint'):  # python scene_ice.py OUT paint[,sky,1,2,3,fore] [size] [DEST]
        K = scale; dest = sys.argv[4] if len(sys.argv) > 4 else ''; f = {'sky': paint_sky, '1': paint1, '2': paint2, '3': paint3, 'fore': paintfore}; [f[q](out, dest) for q in (parts[1:] or f)]; sys.exit()
    for q in parts:
        from kit import reset
        rng = np.random.default_rng(7)
        if q == 'grade': [grade(out, a) for a in '123' if os.path.exists(f'{out}/{NAME}-{a}.npz')]; far(out); os.path.exists(f'{out}/{NAME}-fore.npz') and grade_fore(out, NAME, (.62, .85, 1.15), exposure=.42); continue
        reset(); light(1.9, MOON, COOL, .55, (.10, .24, .70), (.30, .50, .85), 3, rim=.35); {'range': layer0, '1': lambda: layer1(rng), '2': lambda: layer2(rng), '3': lambda: layer3(rng), 'fore': lambda: fore(rng)}[q](); frame(96 if q == 'range' else W, *H_[q], scale); render(f'{out}/{NAME}-{q}', spp)
