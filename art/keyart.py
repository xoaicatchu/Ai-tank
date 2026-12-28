"""Menu pictures: the home key art and the mode cards. Everything is modelled here except the tanks.
Usage: python keyart.py OUT [home,home-tall,ranked,solo,local,practice,create,join] [scale] [samples]
Set REUSE=1 to keep the last Blender renders and only paint again.
Blender renders the battlefield (colour and depth), then numpy adds sky, haze, smoke, fire and the grade.
"""
import sys, os, types, inspect, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np
from PIL import Image, ImageFilter

A = sys.argv
OUT = A[1]; ONLY = A[2].split(',') if len(A) > 2 and A[2] else None; SC = float(A[3]) if len(A) > 3 else 1; SPP = int(A[4]) if len(A) > 4 else 40
HDRI = os.environ.get('HDRI', '/root/bl/hdri'); os.makedirs(OUT, exist_ok=True)
PIVOT = 2.4


# ------------------------------------------------------------------ tanks: the one place that knows about tanks.py
_lib = None
def lib():
    """tanks.py renders when it is run, so only its definitions are taken: everything above its render loop."""
    global _lib
    if _lib: return _lib
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tanks.py'); src = open(path).read()
    for cut in ("\nif __name__", "\nHERO ="):
        if cut in src: src = src[:src.index(cut)]
    m = types.ModuleType('tanks_defs'); m.__file__ = path; keep, sys.argv = sys.argv, ['tanks.py', OUT]
    try: exec(compile(src, path, 'exec'), m.__dict__)
    finally: sys.argv = keep
    m.number_plain = getattr(m, 'number', None); _lib = m; return m


def tank(kind, at, yaw, paint, raise_=8, burnt=False):
    """Puts one whole tank on the field. Takes build(type) for a complete tank, or the older build(type, part, paint)."""
    T = lib(); before = set(bpy.data.objects); f = T.build; need = [p for p in inspect.signature(f).parameters.values() if p.default is p.empty]
    col = (.012, .011, .010) if burnt else paint; barrel = []
    if len(need) >= 3:
        for part in ('track', 'hull', 'turret'): f(kind, part, col)
        n = set(bpy.data.objects); f(kind, 'barrel', col); barrel = [o for o in bpy.data.objects if o not in n]
    else:
        names = inspect.signature(f).parameters; f(kind, **{k: v for k, v in (('paint', col), ('barrel', raise_)) if k in names})
    bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]
    for o in barrel: o.matrix_world = Matrix.Translation((0, 0, PIVOT)) @ Matrix.Rotation(-R(raise_), 4, 'Y') @ o.matrix_world
    # the muzzle is whatever reaches furthest forward
    tip = max((o for o in new if o.type == 'MESH' and len(o.data.vertices)), key=lambda o: max((o.matrix_world @ Vector(c)).x for c in o.bound_box)); ends = sorted((tip.matrix_world @ v.co for v in tip.data.vertices), key=lambda v: -v.x)[:12]; tip = sum(ends, Vector()) / len(ends)
    x, y = at; z = ground(x, y); d = .9; sx = (ground(x + d, y) - ground(x - d, y)) / (2 * d); sy = (ground(x, y + d) - ground(x, y - d)) / (2 * d)
    n = Vector((-sx, -sy, 1)).normalized(); fx = Vector((math.cos(R(yaw)), math.sin(R(yaw)), 0)); fx = (fx - n * fx.dot(n)).normalized(); fy = n.cross(fx)
    m = Matrix((( fx.x, fy.x, n.x, x), (fx.y, fy.y, n.y, y), (fx.z, fy.z, n.z, z - .10), (0, 0, 0, 1)))
    for o in new:
        if not o.parent: o.matrix_world = m @ o.matrix_world
    return m @ tip


# ------------------------------------------------------------------ noise
def lattice(seed): return np.random.default_rng(seed).random((256, 256)).astype('f4')
def value(x, y, L):
    i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10)
    g = lambda a, b: L[b & 255, a & 255]
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
def fbm(x, y, seed, octaves=6, gain=.5, billow=False):
    x, y = np.asarray(x, 'f4'), np.asarray(y, 'f4'); s = 0; a = 1; t = 0
    for o in range(octaves):
        n = value(x + o * 17.3, y + o * 9.1, lattice(seed + o))
        s = s + a * (abs(n * 2 - 1) if billow else n); t += a; a *= gain; x, y = x * 1.62 + y * 1.18, y * 1.62 - x * 1.18
    return s / t


# ------------------------------------------------------------------ the field
FLAT = []  # (x, y, radius): the ground is calm where a tank stands
RUTS = []  # (x, y, yaw, length): churned tracks behind a tank
CRATER = []
def ground(x, y):
    x, y = np.asarray(x, 'f8'), np.asarray(y, 'f8')
    h = (fbm(x * .055 + 40, y * .055 + 40, 3, 4) - .5) * 5.5 * np.clip((y + 6) / 30, .12, 1.5) + (fbm(x * .30 + 9, y * .30 + 9, 11, 5) - .5) * .95 + (fbm(x * 1.3, y * 1.3, 21, 4) - .5) * .30
    for a, b, r in CRATER: d = np.hypot(x - a, y - b) / r; h = h - .30 * r * np.exp(-(d * 1.25) ** 4) + .16 * r * np.exp(-((d - 1.12) / .20) ** 2)
    for a, b, r in FLAT: w = np.exp(-(np.hypot(x - a, y - b) / r) ** 4); h = h * (1 - w * .86)
    for a, b, yaw, L in RUTS:
        c, s = math.cos(R(yaw)), math.sin(R(yaw)); u = (x - a) * c + (y - b) * s; v = -(x - a) * s + (y - b) * c; bend = .012 * np.minimum(u, 0) ** 2; v = v + bend
        on = np.clip((2.4 - u) / .7, 0, 1) * np.clip((u + L) / 6, 0, 1)
        for side in (1.25, -1.25):
            d = abs(v - side); h = h - on * .20 * np.exp(-(d / .42) ** 6) * (1 + .22 * np.sign(np.sin(u * 13.6))) + on * .11 * np.exp(-((d - .60) / .13) ** 2)
    return h if h.ndim else float(h)


def terrain(mat):
    # fine near the camera, coarse far away
    ys = np.concatenate([np.linspace(-16, 6, 520), np.linspace(6.06, 40, 260), np.linspace(40.4, 150, 90)]); u = np.linspace(-1, 1, 620); n = len(u)
    Y, U = np.meshgrid(ys, u, indexing='ij'); X = U * np.clip(16 + (Y + 16) * .95, 16, 150); Z = ground(X, Y)
    v = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(len(ys) - 1)[:, None] * n + np.arange(n - 1)[None]; q = np.stack([i, i + 1, i + n + 1, i + n], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('field'); me.from_pydata(v.tolist(), [], q.tolist()); me.shade_smooth(); return link(bpy.data.objects.new('field', me), mat)


def mud(tone):
    m, k = new_mat('mud'); P = (k('ShaderNodeNewGeometry'), 0); z = (k('ShaderNodeSeparateXYZ', {0: P}), 2)
    a = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .5, 'Detail': 9.0, 'Roughness': .62}); b = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 5.0, 'Detail': 9.0, 'Roughness': .66}); c = k('ShaderNodeTexVoronoi', {'Vector': P, 'Scale': 6.5})
    dark, mid, light = tone; col = k.mix(k.ramp(b, (.34, 0.), (.66, 1.)), dark, mid); col = k.mix(k.math('MULTIPLY', k.ramp(a, (.48, 0.), (.68, 1.)), .7), col, light)
    wet = k.math('MULTIPLY', k('ShaderNodeMapRange', {0: k.math('ADD', z, k.math('MULTIPLY', a, .5)), 1: .34, 2: .10, 3: 0., 4: 1.}), k.ramp(a, (.46, 1.), (.66, .2)))
    col = k.mix(wet, col, tuple(q * .35 for q in dark)); h = k.math('ADD', k.math('MULTIPLY', b, 1.0), k.math('MULTIPLY', (c, 0), .35))
    bump = k('ShaderNodeBump', {'Strength': k('ShaderNodeMapRange', {0: wet, 1: .3, 2: .9, 3: .9, 4: .03}), 'Distance': .10, 'Height': h})
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Roughness': k('ShaderNodeMapRange', {0: wet, 1: .2, 2: .85, 3: .9, 4: .06}), 'Normal': bump})); return m


def stone(name, c0, c1, scale=1.6):
    m, k = new_mat(name); P = (k('ShaderNodeTexCoord'), 3); a = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 10.0, 'Roughness': .68}); b = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 5, 'Detail': 8.0, 'Roughness': .7})
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (k.mix(k.ramp(a, (.36, 0.), (.64, 1.)), c0, c1), 2), 'Roughness': .88, 'Normal': k('ShaderNodeBump', {'Strength': .8, 'Distance': .08, 'Height': b})})); return m


def rock_mesh(seed, mat):
    from mathutils import noise
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); q = random.Random(seed); off = Vector((q.random() * 90, q.random() * 90, 0)); s = Vector((1, q.uniform(.6, .95), q.uniform(.45, .8)))
    for v in bm.verts:
        p = v.co.copy(); r = 1 + .55 * noise.noise(p * 1.1 + off) + .22 * noise.noise(p * 2.7 + off) + .07 * noise.noise(p * 7 + off)
        v.co = p * r
    for i in range(9):  # flat broken faces
        n = Vector((q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1))).normalized(); d = q.uniform(.62, .85)
        for v in bm.verts:
            e = v.co.dot(n) - d
            if e > 0: v.co -= n * e * .92
    for v in bm.verts: v.co = Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z))
    o = mesh('rock', bm, mat); o.hide_render = True; return o


def scatter(protos, n, x0, x1, y0, y1, r0, r1, seed, clear=1.0):
    q = random.Random(seed)
    for _ in range(n):
        y = q.uniform(y0, y1); x = q.uniform(x0, x1); r = r0 + (r1 - r0) * q.random() ** 3
        if any(math.hypot(x - a, y - b) < R_ * clear + r for a, b, R_ in FLAT): continue
        o = bpy.data.objects.new('r', q.choice(protos).data); link(o); o.location = (x, y, ground(x, y) + r * .12); o.scale = [r * q.uniform(.8, 1.2)] * 3; o.rotation_euler = (q.uniform(-.4, .4), q.uniform(-.4, .4), q.uniform(0, 6.3))


def hedgehog(x, y, s, mat):
    """Steel anti-tank obstacle: three crossed beams."""
    z = ground(x, y) + .62 * s; q = random.Random(int(x * 91 + y * 7)); spin = q.uniform(0, 6)
    for i in range(3):
        d = Vector((math.cos(spin + i * 2.094), math.sin(spin + i * 2.094), .82)).normalized(); rot = d.to_track_quat('X', 'Z').to_matrix().to_4x4()
        for sy, sz, dy, dz in ((.05, .30, 0, 0), (.26, .05, 0, .15), (.26, .05, 0, -.15)):
            o = box(0, 0, 0, 2.5, sy, sz, mat, .012); o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Scale(s, 4) @ rot @ Matrix.Translation((0, dy, dz))


def ruin(x, y, w, h, yaw, seed, mats, floors=None):
    """Shell of a building: piers and spandrels, the top line broken off, slabs hanging inside."""
    q = random.Random(seed); con, brick, steel = mats; bays = max(3, round(w / 2.4)); floors = floors or max(2, round(h / 3.0)); bw = w / bays; fh = h / floors; made = []
    top = [min(1, max(.18, .95 - abs(i / bays - q.uniform(.25, .7)) * q.uniform(.4, 1.3) + q.uniform(-.2, .1))) for i in range(bays + 1)]
    for face, depth in ((0, 0), (1, w * .55)):
        for i in range(bays + 1): H = h * top[i] * (1 if not face else q.uniform(.5, 1)); made.append(box(-w / 2 + i * bw, depth, H / 2, bw * .30, .7, H, con, .04, (0, 0, q.uniform(-.6, .6))))
        for f in range(floors):
            for i in range(bays):
                if (f + 1) * fh > h * min(top[i], top[i + 1]) + fh * .3 or q.random() < .10: continue
                made.append(box(-w / 2 + (i + .5) * bw, depth + .05, (f + 1) * fh - .35, bw * .74, .5, .72, brick if q.random() < .5 else con, .03)); 
                if f == 0 or q.random() < .75: made.append(box(-w / 2 + (i + .5) * bw, depth + .08, f * fh + .45, bw * .74, .4, .9, brick, .03))
    for f in range(1, floors + 1):
        if f * fh < h * max(top) - fh * .5: a = q.uniform(.5, 1); made.append(box(-w * (1 - a) / 2 * q.choice((-1, 1)), w * .27, f * fh, w * a, w * .52, .30, con, .03, (q.uniform(-3, 3), q.uniform(-4, 4), 0)))
    for i in range(6): a = q.uniform(-w / 2, w / 2); H = h * top[int((a / w + .5) * bays)]; made.append(tube([(a, .1, H - .4), (a + q.uniform(-.2, .2), 0, H + .5), (a + q.uniform(-.6, .6), -.2, H + q.uniform(.7, 1.3))], .035, steel))
    bpy.context.view_layer.update(); m = Matrix.Translation((x, y, ground(x, y) - .4)) @ Matrix.Rotation(R(yaw), 4, 'Z')
    for o in made: o.matrix_world = m @ o.matrix_world


def pylon(x, y, h, lean, mat):
    made = []; r = h * .13
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): made.append(tube([(a * r, b * r, 0), (a * r * .28, b * r * .28, h * .68), (a * r * .16, b * r * .16, h)], h * .008, mat))
    for i in range(7):
        t0, t1 = i / 7, (i + 1) / 7; k = lambda t: r * (1 - t * .84 if t < .68 else .28); z0, z1 = t0 * h, t1 * h
        made += [tube([(-k(t0), -k(t0), z0), (k(t1), -k(t1), z1)], h * .005, mat), tube([(k(t0), -k(t0), z0), (-k(t1), -k(t1), z1)], h * .005, mat)]
    for z, L in ((.72, .30), (.85, .24), (.96, .17)): made += [tube([(-h * L, 0, h * z), (0, 0, h * (z + .035)), (h * L, 0, h * z)], h * .007, mat), tube([(-h * L, 0, h * z), (h * L, 0, h * z)], h * .006, mat)]
    bpy.context.view_layer.update(); m = Matrix.Translation((x, y, ground(x, y))) @ Matrix.Rotation(R(lean), 4, 'Y') @ Matrix.Rotation(R(25), 4, 'Z')
    for o in made: o.matrix_world = m @ o.matrix_world


def deadtree(x, y, h, seed, mat):
    q = random.Random(seed)
    def limb(p, d, L, r, n):
        pts = [p]; 
        for i in range(4): d = (d + Vector((q.uniform(-.22, .22), q.uniform(-.22, .22), q.uniform(-.02, .12)))).normalized(); p = p + d * L / 4; pts.append(p)
        cu = tube([tuple(a) for a in pts], r, mat)
        for i, a in enumerate(cu.data.splines[0].points): a.radius = 1 - i * .17
        if n:
            for i in range(3 if n > 1 else 2): b = pts[q.randint(1, 4)]; limb(b, (d + Vector((q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-.1, .8)))).normalized(), L * q.uniform(.4, .65), r * .5, n - 1)
    limb(Vector((x, y, ground(x, y) - .2)), Vector((q.uniform(-.2, .2), 0, 1)).normalized(), h, h * .035, 2)


def sandbags(x, y, yaw, n, rows, mat):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=4, use_grid_fill=True)
    for v in bm.verts: p = v.co * 2; k = (abs(p.x) ** 3.2 + abs(p.y) ** 2.6 + abs(p.z) ** 2.6) ** (-1 / 2.8) if p.length else 1; v.co = p * min(1.2, k) * .5
    P = mesh('bag', bm, mat); P.hide_render = True; q = random.Random(5); c, s = math.cos(R(yaw)), math.sin(R(yaw))
    for r in range(rows):
        for i in range(n - r):
            u = (i + r * .5) * .92; X, Y = x + u * c, y + u * s; o = link(bpy.data.objects.new('bag', P.data)); o.location = (X, Y, ground(X, Y) + .2 + r * .34); o.scale = (1.02, .62, .42 * q.uniform(.9, 1.1)); o.rotation_euler = (q.uniform(-.08, .08), q.uniform(-.08, .08), R(yaw) + q.uniform(-.12, .12))


# ------------------------------------------------------------------ picture building in linear light
def blur(a, r):
    if r < .3: return a
    f = lambda c: np.asarray(Image.fromarray(c.astype('f4'), 'F').resize((max(2, int(c.shape[1] / max(1, r / 3))), max(2, int(c.shape[0] / max(1, r / 3)))), Image.BOX))
    def g(c):
        s = f(c); k = max(.3, r / max(1, r / 3)); n = int(k * 3) + 1; w = np.exp(-(np.arange(-n, n + 1) / k) ** 2 / 2); w /= w.sum()
        s = np.pad(s, n, 'edge'); s = np.apply_along_axis(np.convolve, 0, s, w, 'valid') if s.shape[1] < 200 else sum(w[i] * s[i:i + s.shape[0] - 2 * n] for i in range(2 * n + 1))
        s = sum(w[i] * s[:, i:i + s.shape[1] - 2 * n] for i in range(2 * n + 1)); return np.asarray(Image.fromarray(s.astype('f4'), 'F').resize((c.shape[1], c.shape[0]), Image.BICUBIC))
    return g(a) if a.ndim == 2 else np.stack([g(a[..., i]) for i in range(a.shape[2])], -1)


def shade(D, sx, sy, steps=14, reach=1.0, k=2.2):
    """Light that reaches each point of a cloud: the density between it and the sun swallows it."""
    H, W = D.shape; acc = np.zeros_like(D); im = Image.fromarray(D.astype('f4'), 'F')
    for i in range(1, steps + 1):
        q = (i / steps) ** 1.4 * reach * H; acc += np.asarray(im.transform((W, H), Image.AFFINE, (1, 0, sx * q, 0, 1, sy * q), Image.BILINEAR))
    return np.exp(-acc / steps * k)


def puff(seed, n=420, stretch=1.0, rise=0.0, wind=0.0):
    """One soft lump of smoke: colour factor (how much sun reaches it) and alpha. rise > 0 makes a column that widens upward."""
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1; q = np.random.default_rng(seed).random(2) * 50
    wx, wy = fbm(x * 1.6 + q[0], y * 1.6 + q[1], seed, 4) - .5, fbm(x * 1.6 + q[1], y * 1.6 + q[0], seed + 9, 4) - .5
    if rise: t = (1 - y) / 2; cx = wind * t ** 1.5; w = .10 + rise * t; r = abs(x - cx + wx * .5 * (t + .2)) / w; body = np.clip(1.15 - r, 0, 1) * np.clip((1 - abs(y)) * 3, 0, 1) * np.clip((1 - abs(x)) * 4, 0, 1) * (1 - t * .45)
    else: body = np.clip(1.05 - np.hypot(x + wx * .8, (y + wy * .8) * stretch) * 1.15, 0, 1)
    f = 1 - fbm(x * 3 + wx * 2.2 + q[0], y * 3 + wy * 2.2 + (q[1]), seed + 20, 6, .55, True); D = np.clip(body * 1.9 - (1 - f) * 1.15, 0, 1); return D.astype('f4')


class Pic:
    def __init__(s, rgb, alpha, depth, project, sun):
        s.rgb, s.a, s.z, s.project, s.sun = rgb, alpha, depth, project, sun; s.H, s.W = depth.shape
        s.Y, s.X = np.mgrid[0:s.H, 0:s.W].astype('f4')
    def seen(s, depth, soft=1.5): return 1 - s.a * (1 - np.clip((np.where(s.a > .02, s.z, 1e5) - depth) / soft + .5, 0, 1))
    def paste(s, D, cx, cy, w, h, depth, lit, dark, strength=1.0, flip=False, soft=1.5):
        """A lump of smoke in the scene, hidden by what stands in front of it."""
        sx, sy = s.sun[0] - cx, s.sun[1] - cy; q = math.hypot(sx, sy) + 1e-6; L = shade(D, sx / q * (-1 if flip else 1) * h / w, sy / q, reach=.33)
        x0, y0 = int(cx - w / 2), int(cy - h / 2); a0, b0, a1, b1 = max(0, x0), max(0, y0), min(s.W, int(x0 + w)), min(s.H, int(y0 + h))
        if a1 <= a0 or b1 <= b0: return
        def fit(m): im = Image.fromarray(m, 'F'); im = im.transpose(0) if flip else im; return np.asarray(im.resize((int(w), int(h)), Image.BICUBIC))[b0 - y0:b1 - y0, a0 - x0:a1 - x0]
        A_ = np.clip(1 - np.exp(-fit(D) * 3.2), 0, 1)[..., None] * strength * s.seen(depth, soft)[b0:b1, a0:a1, None]; L = np.clip(fit(L.astype('f4')), 0, 1)[..., None]
        s.rgb[b0:b1, a0:a1] = s.rgb[b0:b1, a0:a1] * (1 - A_) + (np.array(dark) * (1 - L) + np.array(lit) * L) * A_
    def glow(s, cx, cy, r, col, depth=None, power=2.2, core=.18):
        d = np.hypot(s.X - cx, s.Y - cy) / r; g = np.clip(1 - d, 0, 1) ** power + core * np.exp(-(d * 9) ** 2) * 6
        s.rgb += (g * (s.seen(depth) if depth is not None else 1))[..., None] * np.array(col)
    def fire(s, cx, cy, w, h, depth, seed, power=1.0):
        n = 200; y, x = np.mgrid[0:n, 0:n] / (n - 1); t = 1 - y; q = seed * 3.7
        wob = (fbm(x * 3 + q, y * 2.4 + q * 2, seed, 5) - .5) * .9 * (t + .15); r = abs(x - .5 + wob * .55) / (.34 * (1 - t) ** .7 + .03); D = np.clip(1.2 - r, 0, 1) * np.clip(1.25 - t * 1.25 - fbm(x * 5 + q, y * 3, seed + 5, 5) * .75, 0, 1) * np.clip(t * 9, 0, 1)
        im = np.asarray(Image.fromarray(D.astype('f4'), 'F').resize((max(3, int(w)), max(3, int(h))), Image.BICUBIC)); x0, y0 = int(cx - w / 2), int(cy - h); a0, b0, a1, b1 = max(0, x0), max(0, y0), min(s.W, x0 + im.shape[1]), min(s.H, y0 + im.shape[0])
        if a1 <= a0 or b1 <= b0: return
        d = np.clip(im[b0 - y0:b1 - y0, a0 - x0:a1 - x0], 0, 1) * s.seen(depth)[b0:b1, a0:a1]; s.rgb[b0:b1, a0:a1] += np.stack([d * 7, d ** 1.7 * 3.6, d ** 3.6 * 1.6], -1) * power; s.glow(cx, cy - h * .3, max(w, h) * 1.7, np.array((1.5, .5, .10)) * .35 * power, depth, core=0)
    def flash(s, p, q, w, power, depth):
        """Muzzle flame: a ragged tongue, white at the root, with two short jets to the sides."""
        p, q = np.array(p, 'f4'), np.array(q, 'f4'); d = q - p; L = np.hypot(*d); d /= L; u = ((s.X - p[0]) * d[0] + (s.Y - p[1]) * d[1]) / L; v = (-(s.X - p[0]) * d[1] + (s.Y - p[1]) * d[0]) / w; near = (abs(u) < 1.6) & (abs(v) < 6); yy, xx = np.nonzero(near)
        if not len(yy): return
        b = np.s_[yy.min():yy.max() + 1, xx.min():xx.max() + 1]; u, v = u[b], v[b]; n = fbm(u * 5 + 7, v * 1.6 + 7, 77, 5) - .5; t = np.clip(u, 0, 1); r = abs(v + n * .9) / (.30 + 1.15 * t ** .6 * (1 - t) ** .9 + 1e-3); f = np.clip(1.25 - r, 0, 1) * np.clip(u * 14 + .4, 0, 1) * np.clip((1 - u) * 1.6 + n * 1.1, 0, 1)
        f += np.exp(-((u - .05) / .05) ** 2) * np.clip(1 - abs(v) / 3.4 + n, 0, 1) * .8; k = s.seen(depth)[b] * power; s.rgb[b] += np.stack([f * 6, f ** 1.6 * 3.4, f ** 3 * 1.8], -1) * k[..., None]
    def streak(s, p, q, w0, w1, col, depth=None):
        """Tracer: bright head at q, thin tail at p."""
        p, q = np.array(p, 'f4'), np.array(q, 'f4'); d = q - p; L = np.hypot(*d); d /= L; u = ((s.X - p[0]) * d[0] + (s.Y - p[1]) * d[1]) / L; v = abs(-(s.X - p[0]) * d[1] + (s.Y - p[1]) * d[0]); w = w0 + (w1 - w0) * np.clip(u, 0, 1)
        on = (u > 0) & (u < 1); on = on * (1 - np.exp(-np.clip(1 - u, 0, 1) * L / (w * 5))); k = (np.exp(-(v / w) ** 2) * 2.6 + np.exp(-(v / (w * 5)) ** 2) * .35) * np.clip(u, 0, 1) ** 1.6 * on; s.rgb += (k * (s.seen(depth) if depth else 1))[..., None] * np.array(col)


def sky(W, H, hor, sun, pal, seed, rain=True, unit=None):
    """Storm clouds on a flat ceiling seen in perspective, burning where the low sun gets under them."""
    y, x = np.mgrid[0:H, 0:W].astype('f4'); u = (x - sun[0]) / H; e = np.clip((hor - y) / H, 0.0012, None); d = np.hypot(u, (y - sun[1]) / H) * H / (unit or H)
    near = np.exp(-(d / .42) ** 1.3)[..., None]; band = np.exp(-(e / .17))[..., None]
    base = np.array(pal['top']) * (1 - band) + np.array(pal['low']) * band + np.array(pal['sun']) * near * .85
    P = 1 / (e + .11); cx, cy = u * P * .85 + seed, P * 1.15 + seed * 1.7
    wx = fbm(cx * .9, cy * .9, seed + 40, 4) - .5; D = 1 - fbm(cx * .62 + wx * 1.3, cy * .95 + wx * .9, seed, 7, .54, True); big = fbm(cx * .30, cy * .42, seed + 70, 3); D = np.clip((D - .47 + (big - .5) * .85) * 3.4, 0, 1)
    # light runs from the sun through the cloud: march each point towards it and add up what it crosses
    im = Image.fromarray(D.astype('f4'), 'F'); acc = np.zeros_like(D)
    for i in range(1, 17): k = 1 - .30 * (i / 16) ** 1.5; acc += np.asarray(im.transform((W, H), Image.AFFINE, (k, 0, sun[0] * (1 - k), 0, k, sun[1] * (1 - k)), Image.BILINEAR)) / 16
    relief = np.clip(np.exp(-acc * 3.4) * 1.5 + (.5 - D) * .25, 0, 1.4)[..., None]
    thin = (1 - D)[..., None]; lit = np.array(pal['cloud_lit']) * (near * 1.7 + band * .75 + .12); dark = np.array(pal['cloud_dark']) * (.6 + .9 * band)
    c = dark + (lit * relief) + np.array(pal['sun']) * thin ** 2 * near * 1.1; a = np.clip(D * 2.3, 0, 1)[..., None] * (1 - np.exp(-e / .02))[..., None]
    out = base * (1 - a) + c * a
    out += np.array(pal['sun']) * (np.exp(-(d / .045) ** 2) * 2.2 + np.exp(-(d / .13) ** 1.5) * .6)[..., None] * (1 - a * .55)
    if rain:  # far showers hang under the clouds
        r = np.clip(fbm(u * 2.2 + 3, np.full_like(u, .5), seed + 90, 3) - .52, 0, 1) * 3 * np.clip(1 - e / .30, 0, 1) * (.8 + .2 * fbm(u * 60 + e * 12, e * 2, seed + 95, 2)); out = out * (1 - r[..., None] * .35) + np.array(pal['cloud_dark']) * r[..., None] * .5
    return out.astype('f4')


def ridge(img, hor, H, W, seed, height, rough, col, foot, k):
    """A far mountain line, slightly lit from the sun side."""
    x = np.arange(W) / H; n = fbm(x * rough + seed, np.full(W, seed * .37), seed, 7, .5); r = (1 - abs(n * 2 - 1)) ** 1.3; top = hor - height * H * (.25 + r); y = np.arange(H)[:, None]; m = np.clip((y - top[None]) * .8, 0, 1)[..., None] * k
    t = np.clip((y - top[None]) / (height * H), 0, 1)[..., None]; img[:] = img * (1 - m) + (np.array(col) * (1 - t) + np.array(foot) * t) * m


def grade(c, pal, W, H, vignette=.55, seed=1, unit=None):
    unit = unit or H; glow = blur(np.clip(c - .9, 0, 6), unit * .012) * .55 + blur(np.clip(c - 1.1, 0, 8), unit * .05) * .55; c = c + glow
    y, x = np.mgrid[0:H, 0:W]; v = ((x / W - .5) * 1.75) ** 2 + ((y / H - .47) * 1.6) ** 2; c = c * (1 - vignette * np.clip(v - .25, 0, 1.2) * .62)[..., None]
    c = np.clip(c * pal.get('exp', 1.0), 0, None); c = np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1)  # filmic curve
    L = (c @ np.array((.2126, .7152, .0722)))[..., None]; c = c + (np.array(pal.get('shadow', (-.006, .004, .022))) * (1 - L) ** 3); c = L + (c - L) * pal.get('sat', 1.12); c = np.clip(c, 0, 1) ** (1 / 2.2)
    c += (np.random.default_rng(seed).normal(0, .007, (H, W)))[..., None]; return Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype('u1'))


def load(path):
    im = bpy.data.images.load(path); W, H = im.size; a = np.empty(W * H * im.channels, 'f4'); im.pixels.foreach_get(a); a = a.reshape(H, W, im.channels)[::-1].copy(); bpy.data.images.remove(im); return a


# ------------------------------------------------------------------ scenes
DUSK = dict(top=(.018, .032, .062), low=(.80, .27, .085), sun=(2.6, 1.05, .30), cloud_lit=(1.15, .36, .12), cloud_dark=(.018, .026, .044), haze=(.50, .20, .085), haze2=(.075, .075, .105), key=(1, .70, .42), fill=(.42, .58, 1.0), mud=((.014, .011, .009), (.050, .035, .025), (.105, .072, .046)), exp=.95, sat=1.14)
STEEL = dict(DUSK, top=(.022, .06, .11), low=(.42, .50, .55), sun=(1.5, 1.35, 1.05), cloud_lit=(.55, .60, .62), cloud_dark=(.022, .04, .062), haze=(.26, .32, .36), haze2=(.10, .15, .19), key=(1, .9, .74), fill=(.45, .68, 1))
NIGHT = dict(DUSK, top=(.012, .022, .06), low=(.10, .20, .42), sun=(.55, .95, 1.6), cloud_lit=(.20, .34, .62), cloud_dark=(.010, .016, .036), haze=(.06, .13, .27), haze2=(.03, .06, .13), key=(.62, .78, 1), fill=(.30, .45, 1), exp=1.15)
GOLD = dict(DUSK, top=(.10, .17, .28), low=(1.25, .78, .36), sun=(1.5, .92, .38), cloud_lit=(1.15, .78, .46), cloud_dark=(.11, .12, .16), haze=(.75, .50, .27), haze2=(.30, .27, .26), mud=((.07, .045, .025), (.22, .14, .07), (.40, .27, .14)), exp=.78, sat=1.1)

# tanks: type, (x, y), heading (0 = right, -90 = to the camera), paint, barrel, firing
P = dict(green=(.050, .066, .022), steel=(.115, .135, .155), sand=(.40, .235, .065), violet=(.075, .050, .165), blue=(.028, .115, .33), red=(.36, .038, .018), olive=(.13, .14, .065))
SCENES = {
    # rendered with the hero on the left, then mirrored: the menu needs its calm space on the left
    'home': dict(size=(1920, 1080), mirror=True, pal=DUSK, cam=(3.35, -11.2, 1.40), look=(2.75, 0, 1.45), lens=30, focus=9.8, fstop=2.6, sunx=.60, seed=5, ruins=True, near=True,
                 tanks=[('TITAN', (.15, -.2), -47, 'green', 5, 0), ('INFERNO', (11.4, 15.0), -12, 'red', 15, 1), ('RANGER', (6.0, 24), -20, 'steel', 12, 1), ('THUNDER', (-10.6, 14), 206, 'blue', 16, 0), ('FALCON', (22, 34), 198, 'sand', 18, 1)]),
    # the same fight for an upright phone: calm sky for the logo, calm ground for the buttons
    'home-tall': dict(size=(900, 1600), mirror=True, pal=DUSK, cam=(1.5, -12.2, 1.55), look=(1.0, 0, 1.05), lens=41, focus=10.2, fstop=6, sunx=.66, seed=5, ruins=True, near=True,
                      tanks=[('TITAN', (.15, -.2), -49, 'green', 5, 0), ('INFERNO', (9.4, 18.0), -14, 'red', 14, 1), ('RANGER', (5.4, 27), -20, 'steel', 12, 1), ('THUNDER', (-8.6, 18), 206, 'blue', 16, 0), ('FALCON', (15, 38), 198, 'sand', 18, 1)]),
    'ranked': dict(size=(640, 360), pal=DUSK, cam=(0, -12.5, 1.5), look=(0, 0, 2.2), lens=36, focus=12, fstop=1.6, sunx=.50, seed=8, ruins=True, tanks=[('INFERNO', (-4.2, 3.4), -30, 'red', 6, 0), ('THUNDER', (4.2, 3.4), 210, 'blue', 6, 0)]),
    'solo': dict(size=(640, 360), pal=NIGHT, cam=(1.0, -9.6, 1.2), look=(.5, 0, 2.4), lens=36, focus=9, fstop=1.2, sunx=.62, seed=12, ruins=True, tanks=[('PHANTOM', (-.2, -.2), -52, 'violet', 6, 0), ('PHANTOM', (9, 12), -60, 'violet', 6, 0), ('PHANTOM', (-9.5, 12), -50, 'violet', 6, 0)]),
    'local': dict(size=(640, 360), pal=STEEL, cam=(.6, -12.2, 1.9), look=(.6, 0, 2.0), lens=36, focus=11, fstop=1.6, sunx=.35, seed=17, ruins=False, tanks=[('RANGER', (-2.9, -.6), -50, 'green', 8, 0), ('FALCON', (4.6, .8), -50, 'sand', 12, 0)]),
    'practice': dict(size=(640, 360), pal=GOLD, cam=(1.6, -12.4, 2.3), look=(2.0, 0, 2.6), lens=34, focus=12, fstop=1.6, sunx=.90, seed=23, ruins=False, targets=True, tanks=[('RANGER', (-1.2, 0), -14, 'olive', 14, 1)]),
    'create': dict(size=(640, 360), pal=DUSK, cam=(.6, -12.4, 1.8), look=(.8, 0, 2.6), lens=34, focus=11, fstop=1.6, sunx=.28, seed=31, ruins=True, camp=True, tanks=[('TITAN', (.4, 0), -58, 'sand', 6, 0)]),
    'join': dict(size=(640, 360), pal=GOLD, cam=(1.5, -11.0, 2.0), look=(1.4, 0, 2.1), lens=36, focus=10, fstop=1.4, sunx=.40, seed=37, ruins=False, tanks=[('THUNDER', (-1.6, -.4), -48, 'blue', 6, 0), ('RANGER', (4.8, 6.5), -48, 'green', 6, 0), ('TITAN', (10.8, 14), -48, 'steel', 6, 0), ('FALCON', (-8.5, 9), -48, 'sand', 6, 0)]),
}
for _n, _s in SCENES.items():  # the name plate covers the foot of a card, so its tanks stand higher
    if not _n.startswith('home'): _s['look'] = (_s['look'][0], 0, _s['look'][2] - 1.25); _s['fstop'] *= 2.2


def layout(S):
    FLAT.clear(); RUTS.clear(); CRATER.clear(); q = random.Random(S['seed'])
    for kind, (x, y), yaw, *_ in S['tanks']: FLAT.append((x, y, 4.6)); RUTS.append((x, y, yaw, 26))
    for i in range(16): x, y = q.uniform(-26, 30), q.uniform(5, 44); CRATER.append((x, y, q.uniform(1.4, 3.6)))
    if S.get('near'): CRATER.append((7.0, -3.6, 1.9))


def render(name):
    S = SCENES[name]; pal = S['pal']; W, H = (round(v * SC) for v in S['size']); raw = f'{OUT}/_{name}'
    layout(S); loc = Vector(S['cam']); fw = (Vector(S['look']) - loc).normalized(); rt = fw.cross(Vector((0, 0, 1))).normalized(); up_ = rt.cross(fw); foc = S['lens'] / 36 * W
    def project(p): v = Vector(p) - loc; z = v.dot(fw); return W / 2 + v.dot(rt) / z * foc, H / 2 - v.dot(up_) / z * foc, z
    if os.environ.get('REUSE') and os.path.exists(raw + '.json'): return S, W, H, load(raw + '-c.exr'), load(raw + '-z.exr'), project, [(Vector(a), Vector(b)) for a, b in json.load(open(raw + '.json'))]
    if lib().number_plain:  # a mirrored picture needs mirrored numerals to read right
        flip = Matrix.Diagonal((-1 if S.get('mirror') else 1, 1, 1, 1)); lib().number = lambda t, m, h, mat: lib().number_plain(t, m @ flip, h, mat)
    s = reset(SPP); s.render.resolution_x, s.render.resolution_y = W, H
    s.cycles.adaptive_threshold = .05; s.cycles.max_bounces = 4; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'
    # light: a low sun behind the scene for the hard rim, a big warm key in front, the sky for the rest
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree)
    m = k('ShaderNodeMapping', {'Vector': (k('ShaderNodeTexCoord'), 0), 'Rotation': (0, 0, R(S.get('spin', 200)))}); im = k('ShaderNodeTexEnvironment', {0: m}, image=bpy.data.images.load(f'{HDRI}/sunset.exr'))
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: k.mix(1, im, pal['fill'], 'MULTIPLY'), 1: .55})})
    sunx = (S['sunx'] - .5) * 2
    def lamp(kind, loc, at, e, col, size):
        d = bpy.data.lights.new('l', kind); d.energy = e; d.color = col; o = link(bpy.data.objects.new('l', d)); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        if kind == 'SUN': d.angle = R(size)
        elif kind == 'AREA': d.size = size
        else: d.shadow_soft_size = size
        return o
    lamp('SUN', (sunx * 40 + S['cam'][0], 60, 17), (0, 0, 0), 7.5, tuple(np.array(pal['sun']) / max(pal['sun'])), 2.5)
    side = 1 if S.get('mirror') else -1
    lamp('SUN', (side * 26, -26, 30), (0, 0, 0), 2.6, pal['key'], 5); lamp('SUN', (-side * 40, 6, 24), (0, 0, 0), 1.5, pal['fill'], 8)
    field = terrain(mud(pal['mud']))
    con = stone('con', (.055, .05, .047), (.17, .155, .14)); brick = stone('brick', (.06, .028, .02), (.17, .075, .045)); rk = stone('rk', tuple(c * .9 for c in pal['mud'][1]), tuple(c * 1.25 for c in pal['mud'][2])); iron = metal('iron', (.10, .065, .045), .62, .7, wear=.6, bump=.4, scale=2); bark = stone('bark', (.018, .013, .010), (.06, .042, .03), 4); jute = stone('jute', (.13, .10, .06), (.27, .21, .13), 6)
    protos = [rock_mesh(i + S['seed'] * 10, rk if i % 3 else con) for i in range(7)]
    scatter(protos, 620, -12, 16, -9.5, 5, .02, .20, 3, .50); scatter(protos, 34, -10, 15, -8, 6, .15, .42, 9, .85); scatter(protos, 130, -24, 30, 3, 26, .06, .9, 4, .8); scatter(protos, 60, -60, 70, 24, 70, .4, 2.4, 6)
    if S.get('ruins'):
        mats = (con, brick, iron)
        for i, (x, y, a, b, yaw) in enumerate([(-27, 40, 16, 17, 14), (-9, 62, 13, 22, -8), (25, 58, 17, 19, 10), (44, 50, 15, 13, -20), (8, 84, 14, 15, 4), (-46, 66, 20, 26, 10), (64, 84, 24, 26, -8)]): ruin(x, y, a, b, yaw, S['seed'] + i, mats)
    for x, y, h, l in ((33, 74, 26, 3), (14, 104, 25, -2), (-22, 96, 25, 9)): pylon(x, y, h, l, iron)
    for i, (x, y, h) in enumerate([(-8.4, 9, 6), (17.5, 19, 7), (10, 34, 8), (-19, 24, 8), (27, 30, 9)]): deadtree(x, y, h, S['seed'] + i, bark)
    for x, y, z in ((8.2, 5.8, 1.05), (10.6, 7.6, 1), (-6.9, 7.2, 1.1), (15.8, 9.2, 1.05), (-15, 19, 1.1)):
        if not S.get('targets') and not S.get('camp'): hedgehog(x, y, z, iron)
    if S.get('near'): sandbags(6.6, 1.6, 12, 6, 3, jute); hedgehog(9.6, -1.2, 1.0, iron)
    if S.get('targets'):
        red = metal('tr', (.55, .03, .02), .6, 0, wear=.4); white = metal('tw', (.7, .68, .62), .7, 0, wear=.4)
        for x, y, r in ((9.0, 13, 1.7), (14.5, 21, 1.9), (5.6, 27, 1.9)):
            z = ground(x, y) + r + 1.0
            for i, c in enumerate((white, red, white, red)): cyl((x, y - i * .06, z), (x, y - .1 - i * .06, z), r * (1 - i * .26), c, bevel=.01)
            for a in (-.7, .7): box(x + a * r, y + .2, z - r * .8, .16, .16, r * 2.4, bark, .02)
        sandbags(4.2, 3.4, 10, 6, 2, jute)
    if S.get('camp'):
        sandbags(-7.6, 3.8, 8, 6, 3, jute); sandbags(4.6, 4.2, -6, 6, 3, jute); arch = metal('arch', (.075, .085, .06), .55, .3, wear=.7, scale=1); warm = emit('warm', (1, .62, .28), 14)
        for i in range(9):  # corrugated half-round hangar
            for j in range(14): t = j / 13 * math.pi; o = box(1 + 6.6 * math.cos(t), 11 + i * 1.6, 6.6 * math.sin(t) - .4, .22, 1.62, 1.72, arch, .05); o.rotation_euler = (0, -t, 0)
        for x in (-3, 1, 5): cyl((x, 15, 5.1), (x, 15, 5.3), .55, warm); lamp('POINT', (x, 15, 4.6), (0, 0, 0), 900, (1, .62, .30), .5)
    shots = []; smokes = []
    for kind, at, yaw, paint, up, firing in S['tanks']:
        z = tank(kind, at, yaw, P[paint], up)
        if firing:
            d = Vector((math.cos(R(yaw)) * math.cos(R(up)), math.sin(R(yaw)) * math.cos(R(up)), math.sin(R(up)))); shots.append((z, d)); lamp('POINT', z + d * .8, (0, 0, 0), 1800, (1, .55, .20), .4)
    if S.get('ruins'): tank('RANGER', (18.5, 23) if name.startswith('home') else (-15, 24), 165, None, -6, burnt=True)
    c = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', c)); o.location = S['cam']; o.rotation_euler = (Vector(S['look']) - Vector(S['cam'])).to_track_quat('-Z', 'Y').to_euler(); c.lens = S['lens']; c.sensor_fit = 'HORIZONTAL'; c.clip_end = 900; s.camera = o
    c.dof.use_dof = True; c.dof.focus_distance = S['focus']; c.dof.aperture_fstop = S['fstop'] * .11; bpy.context.view_layer.update()
    s.cycles.samples = SPP; shot(raw + '-c.exr')
    m, k = new_mat('depth'); finish(k, k('ShaderNodeEmission', {'Color': (k('ShaderNodeCameraData'), 1), 'Strength': 1.0})); bpy.context.view_layer.material_override = m; s.cycles.use_denoising = False; s.cycles.samples = 24; shot(raw + '-z.exr')
    json.dump([(list(a), list(b)) for a, b in shots], open(raw + '.json', 'w'))
    return S, W, H, load(raw + '-c.exr'), load(raw + '-z.exr'), project, shots


def compose(name):
    S, W, H, C, Z, project, shots = render(name); pal = S['pal']; q = np.random.default_rng(S['seed'])
    hor = project((S['cam'][0], 4000, S['cam'][2]))[1]; sun = (S['sunx'] * W, hor - H * .085)
    a = np.clip(C[..., 3], 0, 1); za = np.maximum(Z[..., 3], 1e-3); depth = np.where(Z[..., 3] > .05, Z[..., 0] / za, 1e5); depth = np.where((a > .02) & (depth > 9e4), 200, depth)
    U = min(H, W * .82)  # the measure for glows and grain, so that an upright picture is not drowned in light
    bg = sky(W, H, hor, sun, pal, S['seed'], unit=U); hz, h2 = np.array(pal['haze']), np.array(pal['haze2'])
    ridge(bg, hor + H * .01, H, W, S['seed'] + 2, .13, 1.5, hz * .62 + h2 * .3, hz * 1.05, .80); ridge(bg, hor + H * .015, H, W, S['seed'] + 5, .075, 2.6, hz * .42 + h2 * .25, hz * .95, .88)
    # air: thicker with distance, warm towards the sun, cool away from it
    y, x = np.mgrid[0:H, 0:W]; to = np.exp(-(np.hypot(x - sun[0], (y - sun[1]) * 1.4) / (U * .55)) ** 1.2)[..., None]; air = h2 * (1 - to) + hz * 1.25 * to
    f = (1 - np.exp(-np.clip(depth - 12, 0, 400) / pal.get('air', 95)))[..., None] * .95; rgb = C[..., :3] * (1 - f) + air * f * a[..., None]; rgb = rgb + bg * (1 - a[..., None])
    pic = Pic(rgb.astype('f4'), a, depth, project, sun); smoke_lit, smoke_dark = np.array(pal['cloud_lit']) * .55 + .02, np.array(pal['cloud_dark']) * .9 + h2 * .06
    # burning places far away: a column of smoke over each
    for i, (X, Y, h) in enumerate([(-30, 66, 58), (30, 74, 66), (54, 90, 52), (1, 92, 48), (18.5, 23, 13)] if S['ruins'] else [(-34, 80, 44), (40, 90, 48)]):
        if not name.startswith('home') and Y < 30: X = -15; Y = 24
        px, py, pz = project((X, Y, ground(X, Y))); ph = h / pz * S['lens'] / 36 * W; D = puff(200 + S['seed'] * 7 + i, 420, rise=.34, wind=.75); t = min(.72, 10 / pz + .35)
        pic.paste(D, px + ph * .18, py - ph * .47, ph * .85, ph, pz, smoke_lit * (1 - t) + air_at(air, px, py - ph * .3) * t, smoke_dark * (1 - t) + air_at(air, px, py - ph * .2) * t * .55, .93)
        pic.fire(px, py + ph * .01, ph * .13, ph * .15, pz - 1, i + 3, .8 if Y > 40 else 1.0)
    # dust and drifting smoke lie between the planes and make the depth readable
    for i in range(15):
        z = [64, 52, 44, 36, 28, 22, 17][i % 7]; X = S['cam'][0] + (q.random() - .5) * z * 1.5; px, py, pz = project((X, S['cam'][1] + z, 1.0)); w = W * (.32 + q.random() * .3); D = puff(300 + i + S['seed'], 360, 2.2)
        pic.paste(D, px, py - H * .015, w, w * .34, pz, air_at(air, px, py) * 1.15 + smoke_lit * .10, air_at(air, px, py) * .55, .42, i % 2 == 1, 6)
    for i, (z, d) in enumerate(shots):  # muzzle flashes, their smoke and the shells already on their way
        px, py, pz = project(z); ex, ey, ez = project(z + d * 3.4); r = 1 / pz * S['lens'] / 36 * W; ang = math.atan2(ey - py, ex - px)
        for j in range(4): t = j * .7; g = z + d * (.6 + t); gx, gy, gz = project(g); D = puff(500 + i * 9 + j, 300); w = r * (2.6 + j * 1.1); pic.paste(D, gx + (q.random() - .5) * r, gy - j * r * .2, w, w * .85, gz, (2.2, .95, .36) if j < 2 else smoke_lit * 1.4, smoke_dark * 1.6 + np.array((.25, .08, .02)), .85)
        pic.flash((px, py), (ex, ey), r * .55, 1.3, pz + 1); pic.glow(px + (ex - px) * .3, py + (ey - py) * .3, r * 3.2, (1.7, .7, .2), pz + 1, core=1.0)
        far = project(z + d * 34 + Vector((0, 0, -2))); mid = project(z + d * 22 + Vector((0, 0, -.8))); pic.streak(mid[:2], far[:2], max(.8, r * .02), max(1.2, r * .045), (3.6, 1.7, .5))
    for i in range(7 if S['ruins'] and name != 'solo' else 0):  # tracers across the field
        z = 30 + q.random() * 50; X = S['cam'][0] + (q.random() - .4) * z; a0 = project((X, S['cam'][1] + z, 3 + q.random() * 9)); L = (.03 + q.random() * .05) * W * (1 if q.random() < .6 else -1); pic.streak(a0[:2], (a0[0] + L, a0[1] - abs(L) * (.05 + q.random() * .3)), .5 * H / 1080, 1.5 * H / 1080, (3.4, 1.35, .35) if i % 3 else (.7, 2.6, 1.1), z)
    # shafts of light from the sun, cut by whatever stands in the way
    m = np.clip(pic.rgb.mean(-1) - .55, 0, 1.6) * (1 - a * .9); m = blur(m, U * .004); rays = np.zeros((H, W), 'f4'); im = Image.fromarray(m.astype('f4'), 'F'); n = 26
    for i in range(n): k = 1 - i / n * .75; rays += np.asarray(im.transform((W, H), Image.AFFINE, (k, 0, sun[0] * (1 - k), 0, k, sun[1] * (1 - k)), Image.BILINEAR)) * (1 - i / n)
    pic.rgb += (rays / n * .55)[..., None] * np.array(pal['sun']) / max(pal['sun'])
    pic.glow(sun[0], sun[1], U * .75, np.array(pal['sun']) * .10, None, 2.4, 0)
    # low dust around the hero's tracks and thin smoke that crosses in front
    x0, y0 = S['tanks'][0][1]
    for i in range(7): X = x0 - 4 + i * 1.5; px, py, pz = project((X, y0 + 1.6 + (i % 3) * .5, .15)); w = W * (.16 + q.random() * .10); pic.paste(puff(700 + i, 320, 1.8), px, py - H * .012, w, w * .42, pz, np.array(pal['haze']) * 1.1, np.array(pal['mud'][1]) * 1.2, .34, i % 2 == 1, 1.2)
    for i in range(3): px = W * (.08 + .42 * i); w = W * .6; pic.paste(puff(800 + i, 320, 2.4), px, H * (1.02 - .02 * (i % 2)), w, w * .22, 1, smoke_dark * 1.4 + hz * .05, smoke_dark * .7, .55, i % 2 == 1)
    for i in range(150 if name == 'home' else 75):  # sparks: few, sharp and blurred ones, along the wind
        big = q.random() < .10; x1, y1 = q.random() * W, H * (.2 + .8 * q.random() ** .8); r = U / 1080 * (q.uniform(5, 11) if big else q.uniform(.7, 1.9)); g = q.uniform(.25, .5) if big else q.uniform(1.5, 5); b0, b1 = int(max(0, y1 - r * 3)), int(min(H, y1 + r * 3 + 1)); a0, a1 = int(max(0, x1 - r * 5)), int(min(W, x1 + r * 5 + 1)); yy, xx = np.mgrid[b0:b1, a0:a1]; u, v = xx - x1, yy - y1
        k = np.clip(1.4 - np.hypot(u, v) / r, 0, .6) if big else np.exp(-(((u * .9 - v * .43) / (r * 1.9)) ** 2 + ((u * .43 + v * .9) / r) ** 2)); pic.rgb[b0:b1, a0:a1] += k[..., None] * np.array((1, .40, .10)) * g
    if S.get('mirror'): pic.rgb = pic.rgb[:, ::-1]
    out = grade(pic.rgb, pal, W, H, seed=S['seed'], unit=U); out.save(f'{OUT}/{name}.png'); print('saved', name, W, H, flush=True)


def air_at(air, x, y): H, W, _ = air.shape; return air[int(np.clip(y, 0, H - 1)), int(np.clip(x, 0, W - 1))]


if __name__ == '__main__':
    for n in ONLY or SCENES: compose(n)
