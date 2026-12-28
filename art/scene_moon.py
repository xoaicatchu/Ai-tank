"""MOON_BASE: earthrise over a working base. Usage: python scene_moon.py OUT PART[,PART] [scale] [samples]
Parts: back (numpy only: stars and Earth), sky, 1, 2, 3, fore; <part>post repeats only the last step. These are the under-drawing (m-*.npy);
`picture` paints the finished layers from it, run by pack_06.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene_volcano as sv
from scene_volcano import *
from scene_volcano import calm, grade

NAME = 'MOON_BASE'
HORIZON = 612
EARTH = (1318, 318, 178)  # centre and radius in the 1920 x 1080 sky picture
SUNV = np.array([-.80, -.46, -.38]) / np.linalg.norm([.80, .46, .38])  # towards the sun in picture axes (y down, z away)
HT = {'1': (640, 262), '2': (600, 222), '3': (560, 200), 'fore': (420, 262)}
PITCH = 11
FAR, FARTOP = (.052, .070, .125), (.026, .036, .072)  # not air, but a cold veil that keeps the planes apart


def back(sc, drawn=False):
    """Black sky, natural stars, a faint Milky Way and the Earth. Linear light."""
    w, h = round(1920 * sc), round(1080 * sc); r = np.random.default_rng(77); y, x = np.mgrid[0:h, 0:w].astype(np.float32) / sc; c = np.zeros((h, w, 3), np.float32) + np.array([.0016, .0020, .0040], np.float32) + (np.clip(y / 640, 0, 1) ** 3)[..., None] * np.array([.004, .006, .013], np.float32)
    u = (x * .88 + y * .47) / 300; v = (y - 40 - (1500 - x) * .30) / 150; v = v + fbm(u, v, 2, octv=4, seed=4) * 1.2; band = np.exp(-v * v * .9); n = fbm(u * 1.6, v * 1.3, 0, octv=7, gain=.6, seed=9); lane = np.clip(1 - np.clip(fbm(u * 1.4, v * 2.2, 5, octv=6, gain=.58, seed=15) + .24 - np.abs(v) * .30, 0, 1) * 4.2, .05, 1)
    c += (band * (.45 + 1.4 * np.clip(n + .3, 0, 1)) * lane * (.95 if drawn else .75 + .7 * r.random((h, w)) ** 3))[..., None] * np.array([.0190, .0165, .0205], np.float32); dens = .25 + 2.2 * band * lane
    pick = r.random((h, w)); N = 4600; q = dens / dens.sum(); idx = np.searchsorted(np.cumsum(q.ravel()), r.random(N)); st = np.zeros((h, w, 3), np.float32); mag = np.minimum(.030 * (1 - r.random(N)) ** -.95, 4.5); T = r.random(N)[:, None]
    tint = np.where(T < .5, np.array([.80, .89, 1.0]), np.where(T < .85, np.array([1, .97, .92]), np.array([1, .80, .60]))); np.add.at(st.reshape(-1, 3), np.minimum(idx, w * h - 1), (tint * mag[:, None]).astype(np.float32)); c += 0 if drawn else blur(st, .55 * sc) * 1.15 + blur(np.maximum(st - 2.5, 0), 2.6 * sc) * 1.6
    # Earth: noise on a turned sphere
    ex, ey, R_ = EARTH; X, Y = (x - ex) / R_, (y - ey) / R_; k = X * X + Y * Y; Z = -np.sqrt(np.clip(1 - k, 0, 1)); al = np.clip((1 - np.sqrt(k)) * R_ * sc + .5, 0, 1)
    a, b = math.radians(23), math.radians(-16); X1 = X * math.cos(a) + Y * math.sin(a); Y1 = -X * math.sin(a) + Y * math.cos(a); Y2 = Y1 * math.cos(b) - Z * math.sin(b); Z2 = Y1 * math.sin(b) + Z * math.cos(b); P = (X1 * 1.55 + 4.2, Y2 * 1.55 + 1.3, Z2 * 1.55 + .4)
    wx = fbm(*P, octv=4, seed=40) * .55; e = fbm(P[0] + wx, P[1] - wx, P[2], octv=5 if drawn else 9, gain=.48 if drawn else .55, seed=41); land = smooth(e, .018, .034); lat = np.abs(Y2); dry = fbm(P[0] * 2.4, P[1] * 2.4, P[2] * 2.4, octv=6, seed=42)
    sea = lerp((.0035, .016, .050), (.010, .060, .105), smooth(e, -.09, .02)); veg = lerp((.030, .062, .020), (.250, .165, .085), smooth(dry + .18 * np.exp(-((lat - .38) / .16) ** 2), -.02, .14)); veg = lerp(veg, (.10, .075, .05), smooth(fbm(P[0] * 7, P[1] * 7, P[2] * 7, octv=5, ridged=True, seed=43), .5, .8) * .5); ice = smooth(lat + dry * .3, .90, .97); s = lerp(lerp(sea, veg, land), (.62, .68, .74), ice)
    Q = (X1 * 2.1 + 9, Y2 * 3.4, Z2 * 2.1); w1 = fbm(*Q, octv=4, seed=50); w2 = fbm(Q[0] + 5, Q[1], Q[2], octv=4, seed=51); cl = fbm(Q[0] * 1.3 + w1 * 3.2, Q[1] * 1.3 + w2 * 2.4, Q[2] * 1.3 + w1 * 1.5, octv=5 if drawn else 9, gain=.52 if drawn else .60, seed=52); cl = smooth(cl + .05 * np.cos(lat * 9), .02, .36) ** 1.1
    cy_x, cy_y = X + .22, Y - .30  # one big storm
    d = np.hypot(cy_x, cy_y * 1.25); t = np.arctan2(cy_y, cy_x) + 3.2 * np.exp(-d * 9); arm = smooth(np.sin(t * 2 - d * 20 + w1 * 9) * .45 + .5 + w2 * 1.8 + w1, .2, 1.0) * np.exp(-(d / .15) ** 2) * smooth(d, .008, .022) * .9; cl = np.maximum(cl * (1 - .6 * np.exp(-(d / .15) ** 2)), arm)
    L = SUNV; nl = X * L[0] + Y * L[1] + Z * L[2]; day = np.clip(nl, 0, 1) ** .85; shade = np.roll(cl, (round(2 * sc), round(3 * sc)), (0, 1)); s = s * (1 - .55 * np.clip(shade - cl, 0, 1))[..., None]; hl = np.clip(-(2 * nl * Z - L[2]), 0, 1) ** 46 * (1 - land) * (1 - cl)
    f = 1 + Z; body = s * day[..., None] * 2.5 + (hl * (0 if drawn else .55))[..., None] * np.array([1, .86, .66]); body = lerp(body, np.array([.80, .83, .87])[None, None] * (day * 1.45)[..., None] + np.array([.55, .20, .08]) * (np.exp(-((nl - .04) / .06) ** 2) * (.05 if drawn else .22))[..., None], cl * .95); air = np.array([.085, .24, .62]) * (np.clip(f, 0, 1) ** 2.2 * (np.clip(nl + .12, 0, 1)) * 2.4 + .05 * day)[..., None]
    lights = (0 if drawn else 1) * smooth(fbm(P[0] * 16, P[1] * 16, P[2] * 16, octv=4, seed=60), .16, .34) * land * smooth(-nl, .02, .2) * smooth(fbm(P[0] * 3, P[1] * 3, P[2] * 3, octv=3, seed=61), .0, .2) * (1 - cl) * .10; body = body + air + lights[..., None] * np.array([1, .62, .25]) + np.array([.0012, .002, .005])
    c = c * (1 - al[..., None]) + body * al[..., None]; dd = np.sqrt(k); hal = (np.exp(-np.clip(dd - 1, 0, 9) * 42) * .55 + np.exp(-np.clip(dd - 1, 0, 9) * 7) * .045) * (dd > 1) * np.clip((X * L[0] + Y * L[1]) / np.maximum(dd, .01) * .75 + .32, 0, 1); return (c + hal[..., None] * np.array([.16, .42, 1.0])).astype(np.float32)


# ---------------------------------------------------------------- ground
def moon_mat(name, W_, air, fine=1.6, pos=None, bump=.5):
    m, k = new_mat(name); P = pos(k) if pos else periodic(k, W_); n = noise(k, P, fine, 9.0, .66); n2 = noise(k, P, fine * 7, 4.0, .6); c = k.mix(1.0, (k('ShaderNodeAttribute', attribute_name='col'), 0), k.ramp(n, (.28, .72), (.72, 1.25)), 'MULTIPLY')
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': 1.0, 'Specular IOR Level': .08, 'Diffuse Roughness': 1.0, 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': .16, 'Height': k.math('ADD', n, k.math('MULTIPLY', n2, .22))})}); finish(k, haze(k, b, **air)); return m


def crater_list(r, nx, y_cells, n, rmin, rmax, aspect=1.0, power=1.9):
    """Many small, few large, like the real thing."""
    u = r.random(n); R_ = (rmin ** -power + u * (rmax ** -power - rmin ** -power)) ** (-1 / power); return np.stack([r.uniform(0, nx, n), r.uniform(0, y_cells, n), R_, r.uniform(.75, 1.1, n), r.beta(1.6, 1.3, n)], -1)[np.argsort(-R_)]


def regolith(name, hf, y0, y1, dx, mat, seed, ncr=900, big=(), rmax=3.2, flat=None, tracks=(), rough=1.0, tone=1.0):
    nx = int(W / dx); x = -W / 2 + np.arange(nx) * dx; y = np.arange(y0, y1, dx); X, Y = np.meshgrid(x, y); p = lambda c: (X / W * c, Y / W * c); r = np.random.default_rng(seed); fl = flat(X, Y) if flat else np.zeros_like(X); H = hf(X, Y) + fbm(*p(11), 0, 11, 8, .46, seed=seed) * 2.2 * rough * (1 - fl)
    cr = crater_list(r, nx, len(y), ncr, .16 / dx, rmax / dx); C0 = craters(np.zeros_like(H), np.array([[((a + W / 2) % W) / dx, (b - y0) / dx, c / dx, d, e] for a, b, c, d, e in big], np.float32)) if len(big) else 0; C1 = craters(np.zeros_like(H), cr); H = H + (C0 + C1 * (1 - .93 * fl)) * dx
    H = blur(H[..., None], .8, True)[..., 0] + fbm(*p(150), 3, 150, 4, seed=seed + 2) * .10 * rough; lap = blur(H[..., None], 7, True)[..., 0] - H; tr = np.zeros_like(H)
    for pts in tracks:  # two wheel lines along a smooth path
        q = np.array(pts, float); t = np.linspace(0, len(q) - 1, 1400); px, py = np.interp(t, np.arange(len(q)), q[:, 0]), np.interp(t, np.arange(len(q)), q[:, 1]); k = np.ones(141) / 141; px, py = (np.convolve(np.pad(a, 70, 'edge'), k, 'valid') for a in (px, py)); tx, ty = np.gradient(px), np.gradient(py); l = np.hypot(tx, ty) + 1e-9
        for s in (-.42, .42):
            ax, ay = px - ty / l * s, py + tx / l * s
            for a, b in zip(ax, ay):
                i, j = int((a + W / 2) / dx), int((b - y0) / dx); e = int(.3 / dx) + 1
                if e < i < nx - e and e < j < len(y) - e: d = np.hypot(X[j - e:j + e, i - e:i + e] - a, Y[j - e:j + e, i - e:i + e] - b); tr[j - e:j + e, i - e:i + e] = np.maximum(tr[j - e:j + e, i - e:i + e], np.clip(1.35 - d / .13, 0, 1))
    H = H - tr * .055; n = fbm(*p(24), 7, 24, 7, seed=seed + 5); col = lerp((.120, .118, .122), (.235, .228, .222), smooth(n, -.28, .28)); col = lerp(col, (.33, .325, .32), smooth(-lap, .015, .12) * .55); col = lerp(col, (.085, .084, .090), smooth(lap, .02, .15) * .5); col = lerp(col, (.055, .054, .058), tr * .75) * tone
    e = lambda a: np.concatenate([a, a[:, :1]], 1); PP = e(np.stack([X, Y, H], -1)); PP[:, -1, 0] += W; sheet(name, PP, mat, (-1, 0, 1), W, col=e(col), hot=e(tr * 0)); return x, y, H, tr


def rock_mesh(seed, mat):
    """An angular boulder: a ball cut by random planes, then worn."""
    r = np.random.default_rng(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1); co = np.array([v.co for v in bm.verts]); 
    for _ in range(16): n = r.normal(size=3); n /= np.linalg.norm(n); d = r.uniform(.55, .9); h = co @ n; co = co - np.maximum(h - d, 0)[:, None] * n * .93
    co = co * (1 + fbm(*(co.T * 2.2 + seed), octv=5, seed=seed)[:, None] * .20) * [1, .85, .72]
    for v, c in zip(bm.verts, co): v.co = c
    me = bpy.data.meshes.new('rock'); bm.to_mesh(me); bm.free(); [setattr(p, 'use_smooth', True) for p in me.polygons]; me.materials.append(mat); attr(me, 'col', np.full((len(co), 3), .20) * (1 + fbm(*(co.T * 3), octv=4, seed=seed)[:, None])); attr(me, 'hot', np.zeros(len(co))); return me


def strew(rocks, F, n, size, seed, area=None, power=2.2, avoid=None):
    x, y, H, tr = F; r = np.random.default_rng(seed); dx = x[1] - x[0]
    for _ in range(n):
        px, py = (r.uniform(-W / 2, W / 2), r.uniform(y[0] + 1, y[-1] - 1)) if area is None else area(r); s = min(size[0] * (1 - r.random()) ** (-1 / power), size[1])
        if avoid and avoid(px, py): continue
        px = (px + W / 2) % W - W / 2; i = int((px + W / 2) / dx) % len(x); j = int(np.clip((py - y[0]) / dx, 0, len(y) - 1)); me = rocks[r.integers(len(rocks))]; rot = r.uniform(-3, 3, 3)
        for c in (-1, 0, 1):
            if c and abs(px + c * W) > W / 2 + 6: continue
            o = link(bpy.data.objects.new('r', me)); o.location = (px + c * W, py, H[j, i] + s * .18); o.scale = (s, s, s); o.rotation_euler = (rot[0] * .2, rot[1] * .2, rot[2])


def sunlit(e=8.5, fill=.10):
    light(e, (1, .955, .88), (.84, .30, -.47), .45); light(.42, (.30, .50, 1), (-.75, .30, -.42), 6); world((.10, .16, .36), (.05, .06, .09), fill)


# ---------------------------------------------------------------- the base
def aired(m, air):
    """Puts the cold veil on a material made by kit.py."""
    k = Nodes(m.node_tree); o = next(n for n in m.node_tree.nodes if n.bl_idname == 'ShaderNodeOutputMaterial'); f = o.inputs[0].links[0].from_node; k.l.new(haze(k, f, **air).outputs[0], o.inputs[0]); return m


class Kit06:
    def __init__(s, air):
        a = lambda m: aired(m, air); s.white = a(hull_mat('white', (.62, .62, .60))); s.grey = a(hull_mat('grey', (.22, .23, .25))); s.dark = a(metal('dark', (.045, .048, .055), .45, .6, bump=.1)); s.steel = a(metal('steel', (.42, .43, .45), .34, 1.0, bump=.1)); s.orange = a(hull_mat('orange', (.62, .17, .025)))
        s.gold = a(foil('gold')); s.lit = a(emit('lit', (1, .62, .28), 4.2)); s.cool = a(emit('cool', (.45, .78, 1), 5)); s.red = a(emit('red', (1, .05, .03), 16)); s.solar = a(solar_mat()); s.leaf = a(metal('leaf', (.030, .075, .020), .8, 0, bump=.6)); s.pane = dome_glass(); s.pad = a(metal('pad', (.16, .165, .175), .8, .1, bump=.3))


def hull_mat(name, col):
    """Painted pressure hull: panel seams, streaks, moon dust that climbs up from the ground."""
    m, k = new_mat(name); g = (k('ShaderNodeNewGeometry'), 0); br = k('ShaderNodeTexBrick', {'Vector': k('ShaderNodeMapping', {0: (k('ShaderNodeTexCoord'), 3), 2: (R(90), 0, 0)}), 'Color1': (1, 1, 1, 1), 'Color2': (.80, .81, .83, 1), 'Mortar': (.16, .16, .17, 1), 'Scale': .9, 'Mortar Size': .012, 'Mortar Smooth': .3, 'Brick Width': 1.1, 'Row Height': .62})
    n = k('ShaderNodeTexNoise', {'Vector': g, 'Scale': 1.3, 'Detail': 7.0, 'Roughness': .65}); up = (k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 1)}), 2); c = k.mix(1.0, (*col, 1), br, 'MULTIPLY'); c = k.mix(k.ramp(n, (.42, 0.0), (.70, .45)), c, (.20, .195, .19))
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .52, 'Normal': k('ShaderNodeBump', {'Strength': .5, 'Distance': .03, 'Height': (br, 1), }, invert=True)}); finish(k, b); return m


def foil(name):
    m, k = new_mat(name); v = k('ShaderNodeTexVoronoi', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 5.0}); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (.95, .52, .13, 1), 'Metallic': 1.0, 'Roughness': .28, 'Normal': k('ShaderNodeBump', {'Strength': .8, 'Distance': .08, 'Height': v})})); return m


def solar_mat():
    m, k = new_mat('solar'); br = k('ShaderNodeTexBrick', {'Vector': (k('ShaderNodeTexCoord'), 3), 'Color1': (.010, .022, .085, 1), 'Color2': (.014, .032, .115, 1), 'Mortar': (.28, .30, .34, 1), 'Scale': 2.2, 'Mortar Size': .025, 'Brick Width': .5, 'Row Height': .5}, offset=0.0); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (br, 0), 'Roughness': .20, 'Metallic': .35, 'Coat Weight': .8})); return m


def dome_glass():
    m, k = new_mat('pane'); fr = k('ShaderNodeFresnel', {0: 1.5}); g = k('ShaderNodeBsdfGlossy', {'Color': (.7, .85, 1, 1), 'Roughness': .06}); t = k('ShaderNodeBsdfTransparent', {'Color': (.62, .80, .92, 1)}); finish(k, k('ShaderNodeMixShader', {0: k.math('ADD', k.math('MULTIPLY', fr, .8), .10), 1: t, 2: g})); return m


def lamp(x, y, z, e, col=(1, .62, .30), size=.25):
    p = bpy.data.lights.new('p', 'POINT'); p.energy = e; p.color = col; p.shadow_soft_size = size; link(bpy.data.objects.new('p', p)).location = (x, y, z)


def dome(K, x, y, z, r, seed=1, glow=1.0):
    """Glass garden dome on a pressure ring with lit windows."""
    ring = .30 * r; cyl((x, y, z - 1), (x, y, z + ring), r * 1.06, K.white, n=96, bevel=.08); torus((x, y, z + ring), (0, 0, 1), r * 1.03, .10 + r * .02, K.grey, 96); torus((x, y, z + .12), (0, 0, 1), r * 1.08, .12, K.dark, 96)
    n = int(r * 5)
    for i in range(n):
        a = i / n * math.tau
        if math.sin(a) > .3: continue
        b = box(x + math.cos(a) * r * 1.062, y + math.sin(a) * r * 1.062, z + ring * .52, .06, r * .24, ring * .34, K.lit if (i * 7 + seed) % 5 else K.dark, .02); b.rotation_euler = (0, 0, a)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3 if r > 3.6 else 2, radius=r); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True); g = mesh('glass', bm, K.pane); g.location = (x, y, z + ring); g.visible_shadow = False
    f = link(bpy.data.objects.new('frame', g.data.copy())); f.data.materials.clear(); f.data.materials.append(K.white); f.location = g.location; f.scale = (1.004,) * 3; w = f.modifiers.new('w', 'WIREFRAME'); w.thickness = .085 + r * .012; w.use_even_offset = False
    q = random.Random(seed); cyl((x, y, z + ring - .1), (x, y, z + ring), r * .97, K.pad, n=64); cyl((x, y, z + ring), (x, y, z + ring + r * .50), r * .16, K.white, n=32); cyl((x, y, z + ring + r * .22), (x, y, z + ring + r * .27), r * .165, K.lit, n=32); cyl((x, y, z + ring + r * .50), (x, y, z + ring + r * .53), r * .34, K.grey, n=32)
    for _ in range(int(9 * r)):
        a, d = q.uniform(0, 6.3), r * q.uniform(.35, .80); s = q.uniform(.07, .17) * r; o = ball(x + d * math.cos(a), y + d * math.sin(a), z + ring + s * .9, s, K.leaf, (1, 1, q.uniform(.9, 1.7)))
    lamp(x - r * .3, y - r * .5, z + ring + r * .55, 26 * r * r * glow, (1, .80, .52), .5); lamp(x + r * .4, y + r * .2, z + ring + r * .4, 16 * r * r * glow, (1, .72, .42), .5)


def module(K, x0, x1, y, z, r, stripe=True, seed=0):
    """Horizontal pressure tank with ribs, windows, legs and gear on its back."""
    q = random.Random(seed); cyl((x0 + r * .5, y, z), (x1 - r * .5, y, z), r, K.white, n=56, bevel=.05)
    for a, s in ((x0 + r * .5, -1), (x1 - r * .5, 1)): cyl((a, y, z), (a + s * r * .42, y, z), r, K.white, r2=r * .62, n=56, bevel=.05); cyl((a + s * r * .40, y, z), (a + s * r * .60, y, z), r * .50, K.grey, n=40)
    n = max(2, int((x1 - x0) / (r * 1.25)))
    for i in range(n + 1): torus((x0 + r * .6 + (x1 - x0 - r * 1.2) * i / n, y, z), (1, 0, 0), r * 1.01, .055 + r * .03, K.grey, 56)
    for i in range(n):
        c = x0 + r * .6 + (x1 - x0 - r * 1.2) * (i + .5) / n; a = math.radians(-104)
        if q.random() < .85: b = box(c, y - r * .985, z + r * .14, r * .52, .12, r * .30, K.lit if q.random() < .8 else K.cool, .05); f = box(c, y - r * .965, z + r * .14, r * .66, .12, r * .44, K.dark, .06)
        if stripe and i % 3 == 1: torus((c, y, z), (1, 0, 0), r * 1.0, .10, K.orange, 56)
        if q.random() < .7: box(c + q.uniform(-.2, .2), y - r * .2, z + r * 1.04, r * q.uniform(.4, .8), r * .6, r * q.uniform(.15, .4), K.grey if q.random() < .6 else K.white, .05)
    for i in range(3):
        c = x0 + r + (x1 - x0 - 2 * r) * i / 2
        for s in (-.55, .55): cyl((c, y + s * r, z - r * .7), (c, y + s * r * 1.5, z - r * 2.2), .09 * r + .03, K.steel, n=12)


def lattice(K, x, y, z, h, w=.55):
    """Three-sided mast."""
    P = [(math.cos(a) * w, math.sin(a) * w) for a in (.5, .5 + math.tau / 3, .5 + 2 * math.tau / 3)]; n = int(h / (w * 1.7)); segs = []
    for i in range(n):
        a, b = i / n, (i + 1) / n; ka, kb = 1 - .55 * a, 1 - .55 * b
        for j in range(3):
            p, q = P[j], P[(j + 1) % 3]; A = np.array([x + p[0] * ka, y + p[1] * ka, z + h * a]); B = np.array([x + p[0] * kb, y + p[1] * kb, z + h * b]); C_ = np.array([x + q[0] * kb, y + q[1] * kb, z + h * b]); segs += [((A, .055), (B, .055)), ((A, .03), (C_, .03)), ((B, .03), (C_, .03))]
    link(bpy.data.objects.new('mast', tubes('mast', segs, K.steel, 8)))


def dish(K, x, y, z, r, az, el, mount=True):
    """Parabolic antenna looking towards (az, el) in degrees; az 0 faces the viewer, positive turns right."""
    bm = bmesh.new(); N, M = 64, 14; rg = [[bm.verts.new((r * j / M * math.cos(i / N * math.tau), r * j / M * math.sin(i / N * math.tau), .30 * r * (j / M) ** 2)) for i in range(N)] for j in range(1, M + 1)]; c = bm.verts.new((0, 0, 0))
    for i in range(N):
        bm.faces.new((c, rg[0][i], rg[0][(i + 1) % N])); [bm.faces.new((rg[j][i], rg[j + 1][i], rg[j + 1][(i + 1) % N], rg[j][(i + 1) % N])) for j in range(M - 1)]
    d = mesh('dish', bm, K.white); s = d.modifiers.new('s', 'SOLIDIFY'); s.thickness = .05 * r ** .5; A, E = R(az), R(el); ax = Vector((math.sin(A) * math.cos(E), -math.cos(A) * math.cos(E), math.sin(E))); M4 = Matrix.Translation((x, y, z)) @ ax.to_track_quat('Z', 'Y').to_matrix().to_4x4(); d.matrix_world = M4
    segs = [((np.array(M4 @ Vector((math.cos(a) * r * .72, math.sin(a) * r * .72, .16 * r))), .03 + r * .008), (np.array(M4 @ Vector((0, 0, .72 * r))), .03 + r * .006)) for a in (0, math.tau / 3, 2 * math.tau / 3)]; segs += [((np.array(M4 @ Vector((math.cos(a) * r * .8, math.sin(a) * r * .8, .17 * r))), .03 + r * .008), (np.array(M4 @ Vector((0, 0, -.30 * r))), .05 + r * .01)) for a in np.arange(8) * math.tau / 8]; link(bpy.data.objects.new('st', tubes('st', segs, K.steel, 8)))
    p, q = M4 @ Vector((0, 0, .66 * r)), M4 @ Vector((0, 0, .80 * r)); cyl(p, q, .09 * r, K.grey, n=20); t = torus(tuple(M4 @ Vector((0, 0, .30 * r))), ax, r, .02 + .012 * r, K.grey, 64); p, q = M4 @ Vector((0, 0, -.02)), M4 @ Vector((0, 0, -.42 * r)); cyl(p, q, .20 * r, K.grey, n=28)
    if mount: b = M4 @ Vector((0, 0, -.30 * r)); cyl((b.x, b.y, z - r * 1.35), tuple(b), .15 * r, K.white, n=28, r2=.11 * r); cyl((b.x, b.y, z - r * 1.6), (b.x, b.y, z - r * 1.15), .42 * r, K.grey, n=40, r2=.34 * r)


def solar(K, x, y, z, w, h, tilt=52, turn=-26):
    M4 = Matrix.Translation((x, y, z)) @ Matrix.Rotation(R(turn), 4, 'Z') @ Matrix.Rotation(R(tilt), 4, 'X')
    for a, b, c, m, t in ((w, h, .06, K.solar, .03), (w + .16, h + .16, .06, K.steel, -.03)): o = box(0, 0, 0, a, b, c, m, .01); o.matrix_world = M4 @ Matrix.Translation((0, 0, t))
    cyl((x, y + .1, z), (x, y + .1, z - h * .75), .09, K.steel, n=12); cyl((x - w * .3, y + .4, z - h * .7), (x, y + .1, z - .2), .05, K.steel, n=10); cyl((x + w * .3, y + .4, z - h * .7), (x, y + .1, z - .2), .05, K.steel, n=10)


def lander(K, x, y, z, s=1.0):
    """Two-stage crew lander: foil-wrapped tanks, four sprung legs, cabin with lit windows."""
    before = set(bpy.data.objects); oct_ = lambda w, c=.42: (-w, w, w, w * c)
    loft('desc', [(1.55, *oct_(1.75)), (1.75, *oct_(1.95)), (2.85, *oct_(1.95)), (3.05, *oct_(1.75))], K.gold, .06); loft('deck', [(3.02, *oct_(2.0)), (3.16, *oct_(2.0))], K.dark, .04)
    for a in (-1.1, 0, 1.1): box(a, -1.97, 2.3, .72, .10, .86, K.grey, .04); 
    cyl((0, 0, 1.6), (0, 0, .72), .34, K.dark, r2=.86, n=48)
    for a in (45, 135, 225, 315):
        c, d = math.cos(R(a)), math.sin(R(a)); f = np.array([c * 3.7, d * 3.3, .22]); segs = [((np.array([c * 2.0, d * 2.0, 2.75]), .12), (f, .085)), ((np.array([c * 2.0 - d * .7, d * 2.0 + c * .7, 1.75]), .06), (f * .82 + np.array([c * 2, d * 2, 2.75]) * .18, .06)), ((np.array([c * 2.0 + d * .7, d * 2.0 - c * .7, 1.75]), .06), (f * .82 + np.array([c * 2, d * 2, 2.75]) * .18, .06))]; link(bpy.data.objects.new('leg', tubes('leg', segs, K.steel, 12))); cyl((f[0], f[1], .02), (f[0], f[1], .22), .50, K.grey, r2=.30, n=28)
    ball(0, 0, 4.45, 1.40, K.white, (1.05, 1, .96)); cyl((0, 0, 3.15), (0, 0, 4.1), 1.18, K.white, n=48, bevel=.08); cyl((-1.55, .2, 3.85), (1.55, .2, 3.85), .55, K.gold, n=36); torus((0, 0, 4.30), (0, 0, 1), 1.46, .07, K.orange, 64); cyl((0, 0, 5.7), (0, 0, 6.05), .52, K.grey, n=36); cyl((0, 0, 6.05), (0, 0, 6.2), .60, K.steel, n=36)
    for sgn in (-1, 1): w = box(sgn * .52, -1.24, 4.72, .52, .16, .44, K.lit, .06, (-18, 0, sgn * 18)); w = box(sgn * .52, -1.20, 4.72, .68, .16, .60, K.dark, .08, (-18, 0, sgn * 18)); q = box(sgn * 1.62, -.2, 4.75, .34, .34, .34, K.dark, .04); [cyl((sgn * 1.62, -.2, 4.75), (sgn * 1.62 + a, -.2 + b, 4.75 + c), .05, K.steel, r2=.12, n=14) for a, b, c in ((sgn * .42, 0, 0), (0, -.42, 0), (0, 0, .42), (0, 0, -.42))]
    box(0, -1.36, 3.72, .74, .20, .92, K.grey, .10); link(bpy.data.objects.new('lad', tubes('lad', [((np.array([a, -2.05, 3.0]), .04), (np.array([a * 1.0, -2.9, .5]), .04)) for a in (-.28, .28)] + [((np.array([-.28, -2.05 - .85 * t, 3.0 - 2.5 * t]), .03), (np.array([.28, -2.05 - .85 * t, 3.0 - 2.5 * t]), .03)) for t in np.linspace(.06, .95, 8)], K.steel, 8)))
    dish(K, .95, .3, 6.35, .42, 30, 30, False); cyl((-.7, .3, 5.6), (-.95, .3, 7.4), .025, K.steel, n=8); bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Scale(s, 4) @ Matrix.Rotation(R(14), 4, 'Z') @ o.matrix_world


def pad(K, x, y, z, r):
    cyl((x, y, z - 1.2), (x, y, z), r, K.pad, n=8 * 8, bevel=.06); torus((x, y, z - .05), (0, 0, 1), r, .12, K.steel, 96)
    for a, b, m in ((r * .84, r * .78, K.orange), (r * .50, r * .46, K.white)):
        bm = bmesh.new(); N = 96; A = [bm.verts.new((a * math.cos(i / N * math.tau), a * math.sin(i / N * math.tau), 0)) for i in range(N)]; B = [bm.verts.new((b * math.cos(i / N * math.tau), b * math.sin(i / N * math.tau), 0)) for i in range(N)]; [bm.faces.new((A[i], A[(i + 1) % N], B[(i + 1) % N], B[i])) for i in range(N)]; o = mesh('mark', bm, m); o.location = (x, y, z + .012)
    for i in range(14): a = i / 14 * math.tau; cyl((x + r * .95 * math.cos(a), y + r * .95 * math.sin(a), z), (x + r * .95 * math.cos(a), y + r * .95 * math.sin(a), z + .22), .10, K.cool, n=12)
    for i in range(16): a = i / 16 * math.tau; cyl((x + r * .97 * math.cos(a), y + r * .97 * math.sin(a), z - .1), (x + r * 1.08 * math.cos(a), y + r * 1.08 * math.sin(a), z - 1.9), .10, K.steel, n=10)


def rover(K, x, y, z, s=1.0, turn=0):
    """Pressurised six-wheel rover."""
    before = set(bpy.data.objects); prism('cab', [(-2.0, .95), (1.45, .95), (2.05, 1.35), (1.75, 2.35), (.9, 2.75), (-1.8, 2.75), (-2.15, 2.3)], -.95, .95, K.white, .12); box(0, 0, .82, 4.0, 1.5, .22, K.dark, .06); prism('win', [(1.18, 2.52), (1.70, 2.30), (1.96, 1.55), (1.46, 1.55)], -.985, .985, K.dark, .03); prism('win2', [(1.22, 2.46), (1.64, 2.27), (1.86, 1.64), (1.50, 1.64)], -1.0, 1.0, K.lit, .01)
    for a in (-1.4, -.5, .35): box(a, -.96, 2.05, .56, .06, .40, K.lit, .03); box(a, -.95, 2.05, .70, .06, .54, K.dark, .04)
    box(-.4, -.97, 1.35, 2.9, .05, .16, K.orange, .02); box(-.6, 0, 2.95, 1.7, 1.2, .30, K.grey, .06); dish(K, -1.5, 0, 3.5, .5, 30, 45, False); cyl((.6, .3, 2.75), (.6, .3, 4.3), .025, K.steel, n=8); ball(.6, .3, 4.33, .07, K.red)
    for a in (-1.55, 0, 1.55):
        for b in (-1.15, 1.15): cyl((a, b - .24, .52), (a, b + .24, .52), .52, K.dark, n=40, bevel=.07); cyl((a, b - .26, .52), (a, b + .26, .52), .26, K.steel, n=24); [box(a + .52 * math.cos(t), b, .52 + .52 * math.sin(t), .07, .46, .07, K.grey, .01, (0, -math.degrees(t), 0)) for t in np.arange(16) * math.tau / 16]
    for b in (-.6, .6): cyl((2.0, b, 1.25), (2.12, b, 1.25), .13, K.lit, n=20)
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(R(turn), 4, 'Z') @ Matrix.Scale(s, 4) @ o.matrix_world


def tank_farm(K, x, y, z, n=3, r=1.15):
    for i in range(n): a = x + i * r * 2.35; ball(a, y, z + r * 1.5, r, K.white); torus((a, y, z + r * 1.5), (0, 0, 1), r * 1.01, .07, K.orange, 48); [cyl((a + r * .75 * c, y + r * .75 * d, z - .4), (a + r * .72 * c, y + r * .72 * d, z + r * 1.4), .06, K.steel, n=10) for c, d in ((.7, .7), (-.7, .7), (.7, -.7), (-.7, -.7))]
    tube([(x - r, y - r * .9, z + .35), (x + (n - 1) * r * 2.35 + r, y - r * .9, z + .35)], .09, K.steel)


def base(K, g):
    """The settlement, x from -45 to 4, and the landing pad to the right. g(x, y) gives the ground."""
    dome(K, -20, 3.5, g, 6.4, 3); dome(K, -33.2, 2.2, g, 3.9, 5, .9); dome(K, -8.6, 5.2, g, 3.3, 8, .9)
    module(K, -31, -25, 0.2, g + 1.75, 1.15, seed=1); module(K, -15.4, -9.8, 1.2, g + 1.75, 1.1, seed=2); module(K, -24.6, -14.4, -4.9, g + 2.0, 1.45, seed=3); module(K, -13.4, -7.2, -5.6, g + 1.65, 1.15, seed=4); cyl((-19.5, -4.6, g + 1.7), (-19.6, -1.5, g + 1.7), .85, K.grey, n=40)
    # habitat tower: three storeys of windows, control room on top
    x, y = -40.2, 3.0; cyl((x, y, g - 1), (x, y, g + 6.4), 2.05, K.white, n=72, bevel=.10); [torus((x, y, g + h), (0, 0, 1), 2.08, .09, K.grey, 72) for h in (.5, 2.4, 4.3, 6.3)]
    for h in (1.45, 3.35, 5.25):
        for i in range(20):
            a = i / 20 * math.tau
            if math.sin(a) < .25 and (i * 5 + int(h)) % 6: b = box(x + 2.06 * math.cos(a), y + 2.06 * math.sin(a), g + h, .08, .40, .62, K.lit, .04); b.rotation_euler = (0, 0, a)
    cyl((x, y, g + 6.4), (x, y, g + 6.9), 2.0, K.grey, r2=2.7, n=72); cyl((x, y, g + 6.9), (x, y, g + 7.7), 2.62, K.lit, n=72); [cyl((x + 2.66 * math.cos(a), y + 2.66 * math.sin(a), g + 6.85), (x + 2.66 * math.cos(a), y + 2.66 * math.sin(a), g + 7.75), .07, K.white, n=8) for a in np.arange(26) * math.tau / 26]; cyl((x, y, g + 7.7), (x, y, g + 8.05), 2.85, K.white, n=72, bevel=.08); cyl((x, y, g + 8.0), (x, y, g + 8.6), 1.1, K.grey, n=48, bevel=.05); dish(K, x + .3, y, g + 9.4, .95, 38, 32, False); cyl((x - .8, y, g + 8.0), (x - .8, y, g + 11.3), .05, K.steel, n=8); ball(x - .8, y, g + 11.35, .13, K.red)
    lattice(K, -2.0, 4.5, g - .4, 11.8, .85); ball(-2.0, 4.5, g + 11.6, .17, K.red); dish(K, -2.7, 3.6, g + 8.6, 1.5, -28, 22, False); dish(K, -1.2, 3.6, g + 6.0, 1.05, 40, 14, False); [ball(-2.0, 4.0, g + h, .09, K.red) for h in (3.6, 7.4)]
    tank_farm(K, 2.2, 3.0, g, 3, 1.1); module(K, 1.2, 8.8, -3.2, g + 1.6, 1.1, seed=6); tube([(-7.2, -5.5, g + .5), (-2, -5.2, g + .35), (1.4, -3.6, g + .8)], .16, K.steel)
    for i in range(5): solar(K, -44.5 + i * 3.1, -7.6 - .25 * i, g + 1.5, 2.7, 1.9)
    pad(K, 24.5, 1.0, g + 1.15, 7.2); lander(K, 24.5, 1.0, g + 1.15, 1.22); rover(K, 11.8, -7.6, g + .02, .92, 12); rover(K, -4.5, -10.2, g + .02, .78, 200)
    for a in (16.4, 32.8): lattice(K, a, 4.2, g - .3, 5.2, .30); box(a, 4.0, g + 5.0, 1.0, .2, .42, K.cool, .05); lamp(a, 3.4, g + 4.8, 200, (.8, .9, 1), .3)
    for i in range(9): cyl((10.6 + i * .9, -4.9 - i * .05, g), (10.6 + i * .9, -4.9 - i * .05, g + .34), .05, K.cool, n=8)
    r = random.Random(4); [box(r.uniform(9.5, 14.5), r.uniform(1.0, 4.4), g + .45, r.uniform(.7, 1.6), .9, r.uniform(.7, .95), r.choice((K.white, K.orange, K.grey)), .06, (0, 0, r.uniform(-20, 20))) for _ in range(8)]
    for a, b, e in ((-28, -2, 60), (-19, -7.4, 130), (-10, -7.6, 90), (4, -5.4, 80), (-38, -1, 70)): lamp(a, b, g + 1.6, e)


# ---------------------------------------------------------------- pictures
def far(sc, spp):
    """The farthest range and plain, seen in perspective."""
    s = reset(spp); dx = .085 if sc > .6 else .16; x = np.arange(-66, 66, dx); y = np.arange(-86, 44, dx); X, Y = np.meshgrid(x, y); r = np.random.default_rng(31); w = fbm(X / 15, Y / 15, octv=4, seed=3) * 7; m = lambda a, b, u, v, h: h * np.exp(-(np.abs((X - a + w) / u) ** 2.2 + np.abs((Y - b + w * .5) / v) ** 2.2))
    H = m(-44, 22, 17, 15, 14.5) + m(-21, 30, 15, 12, 9.5) + m(2, 34, 18, 9, 5.0) + m(27, 32, 12, 10, 6.4) + m(50, 24, 15, 14, 12.5) + m(63, 8, 8, 14, 7) + m(-62, 2, 9, 16, 8); H = H * (1 + .85 * fbm(X / 13, Y / 13, octv=9, gain=.55, seed=5)) + fbm(X / 9, Y / 9, octv=9, gain=.52, seed=6) * 1.7; H, _ = erode(H, 30000, life=30, cap=2.0, ero=.08, dep=.35, seed=4); H = H + (fbm(X / 3.2, Y / 3.2, octv=7, gain=.55, ridged=True, seed=61) - .4) * .16 * np.clip(H, 0, 7); n = 3600; c = crater_list(r, len(x), len(y), n, .22 / dx, 6.0 / dx); c[:, 2] = np.minimum(c[:, 2], np.maximum(.4, (c[:, 1] * dx - 24) * .11) / dx); H = craters(H / dx, c, False) * dx; H = blur(H[..., None], .6)[..., 0]
    lap = blur(H[..., None], 7)[..., 0] - H; q = fbm(X / 6, Y / 6, octv=7, seed=8); col = lerp((.105, .105, .112), (.21, .205, .20), smooth(q, -.28, .28)); col = lerp(col, (.36, .35, .345), smooth(-lap, .02, .16) * .5); col = lerp(col, (.09, .09, .096), smooth(lap, .02, .2) * .4); sheet('far', np.stack([X, Y, H], -1), moon_mat('far', 1, dict(near=-60, length=120, low=FAR, high=FARTOP, z0=0, z1=14, most=.8), 2.2, lambda k: ((k('ShaderNodeNewGeometry'), 0), 0.0)), col=col, hot=col[..., 0] * 0)
    sunlit(); c = bpy.data.cameras.new('c'); c.sensor_width = 36; c.lens = FOCAL / 1920 * 36; c.shift_y = (HORIZON - 540) / 1920; c.clip_end = 3000; o = link(bpy.data.objects.new('c', c)); o.location = (0, -DIST + 20, 6.5); o.rotation_euler = (R(90), 0, 0); s.camera = o; s.render.resolution_x = round(1920 * sc); s.render.resolution_y = round(1080 * sc); return render(OUT + '/m-far', spp)


def skypost(sc):
    from PIL import Image
    a = np.load(f'{OUT}/m-far.npy').astype(np.float32); c = back(sc); c = c * (1 - a[..., 3:]) + a[..., :3]; v = np.random.default_rng(1).random(c.shape[:2])[..., None] - .5; Image.fromarray(np.clip(film(c) * 255 + .5 + v, 0, 255).astype(np.uint8)).save(f'{OUT}/sky-{NAME}.png')


def layer(part, sc, spp):
    s = reset(spp); sunlit(); q = .055 if sc > .6 else .12; far_ = {'1': 40, '2': 60, '3': 110, 'fore': 900}[part]; air = dict(near=-14, length=far_, low=FAR, high=FARTOP, z0=0, z1=12, most=.8); mt = moon_mat('soil', W, air); rocks = [rock_mesh(i + 3, mt) for i in range(7)]
    if part == '1':
        g = 0.0; flat = lambda x, y: np.maximum(smooth(-np.abs(wrapd(x, -17)), -31, -25), smooth(-np.hypot(wrapd(x, 24.5), y - 1), -12, -8)) * smooth(-np.abs(y + 1), -13, -8)
        hf = lambda x, y: np.where(y > 9, (y - 9) * .06 * (1 + 1.6 * fbm(x / W * 7, y / W * 7, 2, 7, 5, seed=88)), 0) * (1 + 2.2 * bump_x(x, 46, 9)) + np.where(y < -12, (y + 12) * .16, 0) + 2.6 * bump_x(x, 47, 6) * smooth(y, -10, 4)
        F = regolith('land', hf, -62, 15, q * 1.25, mt, 90, 1500, [(42, -9, 4.6, .9, .2), (-49, -17, 6, .9, .5), (8, -22, 5.4, .95, .25), (-22, -25, 4.2, .9, .15), (33, -30, 7.5, .9, .4), (-2, -44, 8, .9, .5)], 2.6, flat, [[(48, -14), (30, -12), (18, -9), (11.8, -7.6)], [(10, -7.8), (4, -8.6), (-4.5, -10.2)], [(-6, -10.4), (-14, -9.4), (-24, -10), (-33, -13), (-48, -12)], [(6, -9.2), (8, -14), (16, -17), (26, -19), (50, -21)]], 1.0, .84)
        strew(rocks, F, 420, (.10, 1.1), 5, None, 2.0, lambda a, b: -46 < a < 34 and -10 < b < 9); base(Kit06({**air, 'most': .55}), g - .05)
    elif part == '2':
        hf = lambda x, y: np.where(y < 0, y * .22, y * .10) + 2.4 * bump_x(x, 8, 9) * smooth(-np.abs(y - 6), -10, 0) + 1.0 * bump_x(x, -24, 6) * smooth(y, -6, 6) + 1.2 * fbm(x / W * 5, y / W * 5, 1, 5, 4, seed=95)
        flat = lambda x, y: np.maximum(np.maximum(smooth(-np.abs(wrapd(x, -41)), -12, -8), .8 * smooth(-np.abs(wrapd(x, 40)), -9, -5)) * smooth(-np.abs(y), -9, -5), 0)
        F = regolith('land', hf, -60, 18, q * 1.3, mt, 91, 1700, [(-4, -9, 7.5, 1.0, .15), (22, -20, 6, .9, .4), (-34, -22, 8, .95, .25), (12, -36, 9, .9, .3), (44, -34, 6, .9, .2)], 3.0, flat, [[(51, -8), (40, -7), (30, -8.5), (18, -8), (12, -14), (2, -20), (-10, -21), (-20, -14), (-30, -9), (-42, -6)]], 1.0, .66)
        strew(rocks, F, 520, (.13, 2.0), 6, None, 1.9, lambda a, b: abs(a + 41) < 10 and -8 < b < 6 or abs(a - 40) < 8 and -5 < b < 5); K = Kit06({**air, 'most': .4}); h = lambda a, b: float(F[2][int((b - F[1][0]) / (F[1][1] - F[1][0])), int((a + W / 2) / (F[0][1] - F[0][0]))])
        dish(K, 43.4, 1.5, h(43.4, 1.5) + 5.4, 3.9, -32, 34); dish(K, 35.2, 3.0, h(35.2, 3) + 3.6, 2.6, -28, 38); [solar(K, -48.5 + i * 4.3 + j * .8, -3 + j * 4.4, h(-48.5 + i * 4.3, -3 + j * 4.4) + 2.0, 3.7, 2.7) for i in range(4) for j in range(2)]
        module(K, 28.0, 33.0, -1.8, h(30, -1.8) + 1.7, 1.0, seed=9); rover(K, -17, -11.6, h(-17, -11.6) + .05, 1.0, 200)
    else:
        near = part == 'fore'; hf = (lambda x, y: np.where(y < 0, y * .30, y * .05) + 2.6 * bump_x(x, -28, 11) * smooth(y, -10, 2) + 2.2 * bump_x(x, 34, 9) * smooth(y, -8, 3) + 1.6 * fbm(x / W * 5, y / W * 5, 1, 5, 4, seed=97)) if not near else (lambda x, y: np.where(y < 0, y * .32, 0) - 3.4 + 5.2 * bump_x(x, 50, 19, 4) + 1.6 * fbm(x / W * 5, y / W * 5, 1, 5, 4, seed=98))
        F = regolith('land', hf, -56, 14, q * 1.3, mt, 92 + near, 1500, [(6, -10, 8, 1.0, .2), (-40, -20, 7, .9, .3), (30, -26, 9, .9, .3)], 3.2, None, () if near else [[(50, -9), (40, -10), (28, -8), (20, -5.5)]], 1.0, .52); strew(rocks, F, 520, (.18, 1.6), 7, None, 1.8)
        if near: strew(rocks, F, 26, (1.6, 4.6), 8, lambda r: (r.normal() * 9 + 50, r.uniform(-7, 3)), 1.2)
        else: strew(rocks, F, 22, (1.4, 3.4), 9, lambda r: (r.normal() * 7 - 28, r.uniform(-8, 4)), 1.3); strew(rocks, F, 12, (1.0, 2.6), 10, lambda r: (r.normal() * 5 + 38, r.uniform(-7, 3)), 1.3); K = Kit06({**air, 'most': .3}); h = lambda a, b: float(F[2][int((b - F[1][0]) / (F[1][1] - F[1][0])), int((a + W / 2) / (F[0][1] - F[0][0]))]); rover(K, 17.5, -4.6, h(17.5, -4.6), 1.5, 188); lattice(K, 25.5, 0, h(25.5, 0) - .3, 6.0, .4); ball(25.5, 0, h(25.5, 0) + 5.9, .18, K.red)
    h, row = HT[part]; m = round(32 * sc); camera(0, row / 20 - h / 40, W, h / 20, 20 * sc, 0, PITCH); s.render.resolution_x += 2 * m; c = s.camera; c.data.ortho_scale = s.render.resolution_x / (20 * sc); c.matrix_world = c.matrix_world @ Matrix.Translation((0, 0, 120))
    a = render(f'{OUT}/m-{part}', spp); np.save(f'{OUT}/m-{part}.npy', seamless(a, m).astype(np.float16)); layerpost(part, sc)


def layerpost(part, sc):
    from PIL import Image
    a = np.load(f'{OUT}/m-{part}.npy').astype(np.float32)
    if part == 'fore': a[..., :3] *= np.array([.085, .095, .125], np.float32); a = blur(a, 6 * sc, True); Image.fromarray(out8(a)).save(f'{OUT}/fore-{NAME}.png'); return
    if part == '1': f = a[round(560 * sc):round(570 * sc)].mean((0, 1)); a = a + f * (1 - a[..., 3:]) * (np.arange(a.shape[0]) > 500 * sc)[:, None, None]  # the field ends just above the lower edge
    a = settle(a, sc, *{'1': (330, 450), '2': (330, 460), '3': (300, 430)}[part])
    a, g = bloom(a, 1.6, .32, [s * sc for s in (1.5, 5, 14)]); Image.fromarray(out8(a, 1.0, g)).save(f'{OUT}/land-{NAME}-{part}.png')


# ---------------------------------------------------------------- the finished 2D picture
def star_field(c, seed=5, n=620):
    """Stars drawn one by one: single bright points, some with four fine rays."""
    r = np.random.default_rng(seed); h, w = c.shape[:2]
    for _ in range(n):
        x, y, m = r.integers(6, w - 6), int(h * .66 * r.random()), r.random() ** 3; t = np.array([[.78, .88, 1], [1, .97, .90], [1, .82, .62]][r.choice(3, p=[.55, .33, .12])]); c[y, x] += t * (.28 + .72 * m)
        if m > .18: c[y:y + 2, x:x + 2] += t * m * .8
        if m > .62:
            for q in range(1, int(2 + m * 5)): f = (m * .75 * (1 - q / (3 + m * 5)))**1.3; c[y - q, x] += t * f; c[y + 1 + q, x] += t * f; c[y, x - q] += t * f; c[y, x + 1 + q] += t * f
    return np.clip(c, 0, 1)


def cold(a, gain, k=.62, light='#c3cde2'):
    """Blue-grey rock under a hard sun; paint, windows and gold foil keep their own colour."""
    g = grade(a, ('#080c1e', '#1d2645'), '#56648a', light, k, 1.15, gain); hi, lo = a[..., :3].max(-1), a[..., :3].min(-1); s = smooth((hi - lo) / np.maximum(hi, .05), .16, .38)[..., None] * smooth(hi, .10, .3)[..., None]; o = g.copy(); o[..., :3] = g[..., :3] * (1 - s) + np.clip(a[..., :3] * min(1.12, gain * 1.15), 0, 1) * s; return o


def lamps(raw, a):
    """Lit windows get a warm pane instead of clipped white; what glows red stays red."""
    m = smooth(raw[..., :3].min(-1), .90, .96) * raw[..., 3]; warm = blur((raw[..., 0] - raw[..., 2])[..., None] * raw[..., 3:], 9, True); m = (m * smooth(warm[..., 0], .012, .05))[..., None]; a[..., :3] = a[..., :3] * (1 - m) + rgb('#ffe0a0') * m; return a


def beacon(a, x, y, r=7):
    """A small red signal lamp: glass, light spot, thin ring of light."""
    Y, X = np.mgrid[-24:25, -24:25].astype(np.float32); d = np.hypot(X, Y); c = np.where((np.hypot(X + r * .3, Y + r * .35) < r * .38)[..., None], rgb('#ffe2d2'), np.where((d < r * .75)[..., None], rgb('#ff4a38'), rgb('#c4202a'))); al = np.maximum(np.clip(r - d + .5, 0, 1), .34 * np.clip(r * 2 - d + .5, 0, 1)); return over(a, np.concatenate([c, al[..., None]], -1).astype(np.float32)[max(0, 24 - y):], x - 24, max(0, y - 24))


def picture(raw):
    w, h = SKY; sc = h / 1080; x0 = round((1920 * sc - w) / 2); one = lambda c: np.concatenate([c, np.ones((*c.shape[:2], 1), np.float32)], -1).astype(np.float32); c = film(back(sc, True))[:h, x0:x0 + w]
    p = paint(one(c), 2.6, .25, .45, 5, wrap=False, contour=0)[..., :3]; Y, X = np.mgrid[0:h, 0:w]; d = np.hypot(X - (EARTH[0] * sc - x0), Y - EARTH[1] * sc) / (EARTH[2] * sc); m0 = smooth(-d, -1.12, -1.04)[..., None]; c = c * m0 + blur(c, 5) * (1 - m0); st = star_field(np.zeros((h, w, 3), np.float32)) * (d > 1.02)[..., None]; m = smooth(-d, -1.0, -.985)[..., None]; sky = p * m + c * (1 - m) + st
    a = load(raw, 'm-far'); a = enlarge(a, round(1920 * sc), h)[:, x0:x0 + w]; a = calm(paint(cold(a, .80), 3.4, .7, .6, 4, wrap=False), 960, 1060, .85); o = one(np.clip(sky, 0, 1)); over(o, a, wrap=False); out = {'sky': o[..., :3]}
    for k, z, shift, dy, gain, r, cal in (('1', 1.5, 120, 101, .90, 1.6, (520, 760, .75)), ('2', 1.5, 0, 60, .74, 2.6, (420, 760, .6)), ('3', 1.5, 0, 20, .60, 2.6, (380, 720, .5))):
        w, h = LANDS[k]; a = load(raw, f'm-{k}') if k != '1' or not os.path.exists(f'{raw}/r2/m-1.npy') else load(raw + '/r2', 'm-1'); a = a if a.shape[1] == w else enlarge(a, w, round(a.shape[0] * z)); a = np.roll(a, round(shift * z), 1)  # r2: layer 1 rendered again at full size
        a = calm(lamps(a, paint(cold(a, gain), r, .55, .55, 4 if k != '1' else 2, contour=.40)), *cal)
        for x, y in {'1': ((1656, 33), (486, 34)), '3': ((2302, 112),)}.get(k, ()): p0 = load(raw, f'm-{k}')[max(0, round(y / z) - 24):round(y / z) + 24, round(x / z) - shift - 24:round(x / z) - shift + 24]; j, i = np.unravel_index(np.argmax(p0[..., 0] * p0[..., 3]), p0.shape[:2]); beacon(a, round((round(x / z) - 24 + i + .5) * z), round((max(0, round(y / z) - 24) + j + .5) * z) + 1)
        q = np.zeros((h, w, 4), np.float32); n = min(h - dy, a.shape[0] - 6); q[dy:dy + n] = a[:n]; q[dy + n:] = a[n - 1:n]; out[k] = q
    return out


if __name__ == '__main__':
    OUT = sv.OUT = sys.argv[1]; PARTS = sys.argv[2].split(','); SC = float(sys.argv[3]) if len(sys.argv) > 3 else 1; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 32
    if 'back' in PARTS:
        from PIL import Image; Image.fromarray((film(back(SC)) * 255).astype(np.uint8)).save(f'{OUT}/m-back.png')
    if 'sky' in PARTS: np.save(f'{OUT}/m-far.npy', far(SC, SPP).astype(np.float16)); skypost(SC)
    if 'skypost' in PARTS: skypost(SC)
    for p in ('1', '2', '3', 'fore'):
        if p in PARTS: layer(p, SC, SPP)
        if p + 'post' in PARTS: layerpost(p, SC)
