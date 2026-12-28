"""Scenery that stands on the ground, and the liquid strips. Usage: python props.py OUT NAMES|all|liquid [size share] [samples]
NAMES is a comma list; 'tree' renders every variant, 'tree-1' one. 1 unit = 10 game px, PX picture px per game px (PROP_SCALE in textures.ts)."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import numpy as np

PX, SEA_PX = 3, 1.5
# game px of each picture (width, height) and the number of variants
SIZES = dict(tree=(104, 112, 3), pine=(70, 116, 3), bush=(56, 32, 3), rock=(64, 40, 3), sandrock=(66, 44, 3), icerock=(62, 46, 3), lavarock=(62, 44, 3), moonrock=(64, 36, 3),
             cactus=(56, 72, 3), bones=(66, 40, 2), deadtree=(84, 92, 3), lamp=(52, 88, 2), wreck=(88, 40, 2), rubble=(80, 48, 3), dome=(112, 62, 2), dish=(66, 72, 1), pod=(62, 40, 3),
             sandbag=(64, 28, 2), crates=(56, 36, 2), trap=(48, 34, 2), banner=(14, 80, 1))
LIQUIDS = ('water', 'quicksand', 'icewater', 'lava', 'toxic', 'void')
up = Vector((0, 0, 1))


# ------------------------------------------------------------------ light and camera
def light(sun=4.6, sky=.85, warm=(1, .90, .74)):
    """The light of the whole game: warm key from the upper left and a little in front, cool sky, crisp rim from the back right."""
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree)
    z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)}); g = k.ramp((z, 2), (0.0, (.16, .13, .10)), (.46, (.26, .23, .20)), (.53, (.62, .76, 1.0)), (.8, (.30, .48, .92)))
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: g, 1: sky})})
    for d, e, c, a in (((-.68, -.42, .62), sun, warm, 2.5), ((.62, .66, .42), sun * .85, (.62, .80, 1), 5)):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.color = c; l.angle = R(a); o = link(bpy.data.objects.new('l', l)); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler()


# ------------------------------------------------------------------ noise on arrays of points
def h3(i, j, k, s): v = np.sin(i * 127.1 + j * 311.7 + k * 74.7 + s * 19.19) * 43758.5453; return v - np.floor(v)
def n3(p, f, s=0):
    p = p * f; i = np.floor(p); f = p - i; f = f * f * (3 - 2 * f); i, j, k = i.T; x, y, z = f.T; L = lambda a, b, t: a + (b - a) * t
    c = lambda a, b, d: h3(i + a, j + b, k + d, s); return L(L(L(c(0, 0, 0), c(1, 0, 0), x), L(c(0, 1, 0), c(1, 1, 0), x), y), L(L(c(0, 0, 1), c(1, 0, 1), x), L(c(0, 1, 1), c(1, 1, 1), x), y), z)
def fb3(p, f, s=0, o=5, g=.5): a, t, r = 1, 0, 0; return sum((g ** q) * n3(p, f * 2 ** q, s + q) for q in range(o)) / sum(g ** q for q in range(o))


# ------------------------------------------------------------------ materials
def pbr(name, dark, mid, lite, scale=1.0, rough=.85, bump=.5, top=None, edge=None, ao=.6, metallic=0.0, streak=0.0, coat=0.0, bev=.06, lo=0.0, grime=None):
    """Three tones over two scales of noise, darker creases, worn edges, and moss, snow or dust on what looks up."""
    m, k = new_mat(name); geo = k('ShaderNodeNewGeometry'); P = (k('ShaderNodeTexCoord'), 3) if lo else (geo, 0)
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 9.0, 'Roughness': .62}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 5.3, 'Detail': 6.0, 'Roughness': .6})
    c = k.mix(k.ramp(n, (.30, 0.0), (.52, 1.0)), dark, mid); c = k.mix(k.math('MULTIPLY', k.ramp(f, (.50, 0.0), (.70, 1.0)), .75), c, lite)
    if streak: st = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (2.2, 2.2, .18)}), 'Scale': scale * 1.6, 'Detail': 5.0}); c = k.mix(k.math('MULTIPLY', k.ramp(st, (.48, 0.0), (.68, 1.0)), streak), c, tuple(a * .35 for a in dark))
    if edge:
        b = k('ShaderNodeBevel', {'Radius': bev}, samples=4); dot = k('ShaderNodeVectorMath', {0: b, 1: (geo, 1)}, operation='DOT_PRODUCT'); e = k.math('MULTIPLY', k.ramp((dot, 1), (.90, 1.0), (.985, 0.0)), k.ramp(f, (.38, .15), (.58, 1.0))); c = k.mix(e, c, edge)
    if ao: a = k('ShaderNodeAmbientOcclusion', {'Distance': .9}, samples=4); c = k.mix(k.math('MULTIPLY', k.ramp((a, 1), (.25, 1.0), (.85, 0.0)), ao), c, tuple(q * .22 for q in dark))
    if grime: z = k('ShaderNodeSeparateXYZ', {0: (geo, 0)}); c = k.mix(k.math('MULTIPLY', k('ShaderNodeMapRange', {0: (z, 2), 1: grime[1], 2: 0.0, 3: 0.0, 4: 1.0}), k.ramp(n, (.3, .35), (.6, 1.0))), c, grime[0])
    if top: z = k('ShaderNodeSeparateXYZ', {0: (geo, 1)}); c = k.mix(k.ramp(k.math('ADD', (z, 2), k.math('MULTIPLY', k.math('SUBTRACT', f, .5), .9)), (top[1], 0.0), (top[1] + .14, 1.0)), c, top[0])
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': k('ShaderNodeMapRange', {0: f, 1: .3, 2: .7, 3: max(.05, rough - .14), 4: min(1, rough + .1)}), 'Metallic': metallic, 'Coat Weight': coat, 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': .10 / scale ** .5, 'Height': k.math('ADD', n, k.math('MULTIPLY', f, .5))})})); return m
def leafy(name, deep, mid, tip, trans=.4):
    """Leaves: each leaf carries its own tone ('tone') and how deep it sits in the crown ('deep')."""
    m, k = new_mat(name); a = k('ShaderNodeAttribute', attribute_name='tone'); d = k('ShaderNodeAttribute', attribute_name='deep'); c = k.mix((a, 2), mid, tip); c = k.mix((d, 2), c, deep)
    finish(k, k('ShaderNodeMixShader', {0: trans, 1: k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .5}), 2: k('ShaderNodeBsdfTranslucent', {'Color': (c, 2)})})); return m


# ------------------------------------------------------------------ meshes from arrays
def raw(name, V, F, mat, attrs=None, normals=None, smooth=True):
    me = bpy.data.meshes.new(name); V = np.asarray(V, np.float32); F = np.asarray(F, np.int32); q = F.shape[1]
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, q)); me.polygons.foreach_set('use_smooth', np.full(len(F), smooth)); me.update(calc_edges=True)
    for n, v in (attrs or {}).items(): me.attributes.new(n, 'FLOAT', 'POINT').data.foreach_set('value', np.asarray(v, np.float32).ravel())
    if normals is not None: me.normals_split_custom_set_from_vertices(np.asarray(normals, np.float32).tolist())
    return link(bpy.data.objects.new(name, me), mat)
def unit(v): return v / np.maximum(1e-6, np.linalg.norm(v, axis=-1, keepdims=True))
def leaves(rng, clumps, n, size, mat, long=1.0, droop=0.0, centre=None, reach=None, shell=(.70, 1.04)):
    """n leaves on the shells of ellipsoid clumps (x, y, z, rx, ry, rz). They are shaded with the normal of their clump,
    so a crown reads as soft masses of light and shade and not as noise."""
    C = np.asarray(clumps, float); w = C[:, 3] * C[:, 5]; i = rng.choice(len(C), n, p=w / w.sum()); c = C[i]; d = unit(rng.normal(size=(n, 3)) + (0, 0, .25)); k = rng.uniform(*shell, (n, 1)); p = c[:, :3] + d * c[:, 3:] * k
    t = unit(rng.normal(size=(n, 3)) * .8 + d * .7 - np.array((0, 0, droop))); u = unit(np.cross(t, d + rng.normal(size=(n, 3)) * .45)); s = size * rng.uniform(.65, 1.3, (n, 1)); w2 = s * .36; L = s * long
    V = np.stack([p, p + t * L * .5 + u * w2, p + t * L + d * -.08 * s, p + t * L * .5 - u * w2], 1).reshape(-1, 3); F = np.arange(4 * n).reshape(-1, 4)
    ce = np.asarray(centre if centre is not None else C[:, :3].mean(0)); nn = unit(d * .75 + unit(p - ce) * .6 + rng.normal(size=(n, 3)) * .22)
    tone = np.clip(rng.normal(.42, .26, n) + (d[:, 2]) * .22, 0, 1); r = np.linalg.norm((p - ce) / (reach or 1), axis=1) if reach is not None else k[:, 0]; deep = np.clip((1.0 - k[:, 0]) * 1.6 + np.clip(-d[:, 2], 0, 1) * .55, 0, 1)
    return raw('leaves', V, F, mat, dict(tone=np.repeat(tone, 4), deep=np.repeat(deep, 4)), np.repeat(nn, 4, 0))
def limb(pts, radii, mat, n=9, rng=None, rough=.10):
    """A tapering, slightly knotted branch."""
    P = [Vector(p) for p in pts]; V = []; F = []; s = random.random() * 99; ref = Vector((.13, 1, .07))
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(0, i - 1)]).normalized(); a = t.cross(ref).normalized(); b = t.cross(a)
        for j in range(n): q = j / n * math.tau; r = radii[i] * (1 + rough * math.sin(q * 3 + s + i * .7) + rough * .6 * math.sin(q * 5 - i)); V.append(p + (a * math.cos(q) + b * math.sin(q)) * r)
    for i in range(len(P) - 1):
        for j in range(n): F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    return raw('limb', V, F, mat)
def grow(rng, p, d, r, l, mat, depth, tips, spread=.62, lift=.18, crook=.10, kids=(2, 4)):
    n = 5; pts = [p]; q = d.copy()
    for i in range(n): q = (q + Vector(rng.normal(size=3)) * crook + up * lift * .15).normalized(); pts.append(pts[-1] + q * l / n)
    limb(pts, [r * (1 - .38 * i / n) if depth else r * (1 - .85 * i / n) for i in range(n + 1)], mat, 9 if r > .08 else 5); tips.append((*pts[-1], depth))
    if depth:
        k = rng.integers(*kids); o = rng.uniform(0, 7)
        for i in range(k): a = o + i / k * math.tau; side = Vector((math.cos(a), math.sin(a) * .8, 0)); e = (q * (.75 if i else 1.0) + side * spread * rng.uniform(.7, 1.2) + up * lift).normalized(); grow(rng, pts[-1 if i else -1] if i % 2 == 0 else pts[-2], e, r * .62 * rng.uniform(.8, 1.05), l * rng.uniform(.62, .86), mat, depth - 1, tips, spread, lift, crook, kids)


def stone(seed, x, y, z, sx, sy, sz, mat, cuts=16, rough=.10, strata=0.0, sub=6, flat=.72, craters=0, rot=0):
    """A boulder: a ball cut by planes, then broken up by noise; strata makes hard and soft layers."""
    rng = np.random.default_rng(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); V = np.array([v.co for v in bm.verts]); F = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    for _ in range(cuts): n = unit(rng.normal(size=3) + (0, 0, .15)); d = rng.uniform(flat, .96); o = V @ n - d; V -= np.outer(np.where(o > 0, o * .94, 0), n)
    D = unit(V); V += D * ((fb3(V, 1.7, seed, 6, .55) - .5) * rough * 3.4)[:, None]; cr = np.abs(fb3(V, 1.5, seed + 9, 4) - .5); V -= D * (np.clip(.035 - cr, 0, 1) * 2.2)[:, None] * (rough > .05)
    for _ in range(craters): n = unit(rng.normal(size=3) + (0, -.8, .8)); q = np.arccos(np.clip(D @ n, -1, 1)) / rng.uniform(.10, .30); V += D * (np.where(q < 1, (q * q - 1) * .07, 0) + .035 * np.exp(-((q - 1.05) / .16) ** 2))[:, None]
    if strata: h = V[:, 2] * 5.5 + fb3(V, 1.2, seed + 4, 3) * 1.6; k = h - np.floor(h); w = np.floor(h); V[:, :2] *= 1 + ((h3(w, w * 0, w * 0, seed) - .5) * strata + (np.clip(k * 4, 0, 1) * np.clip((1 - k) * 4, 0, 1) - 1) * strata * .55)[:, None]
    a = R(rot); V = V * (sx, sy, sz); V = V @ np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]); o = raw('stone', V, F, mat); o.location = (x, y, z); return o
def pebbles(rng, n, x, mat, size=(.06, .2), y=(-.9, .3)):
    for i in range(n): s = rng.uniform(*size); stone(int(rng.integers(1e6)), rng.normal() * x, rng.uniform(*y), s * .35, s * 1.2, s, s * .8, mat, 8, .06, sub=3)
def tuft(rng, x, y, n, h, mat, spread=.35):
    k = rng.uniform(-1, 1, (n, 1)); b = np.c_[x + k[:, 0] * spread, y + rng.uniform(-.12, .12, n), np.zeros(n)]; H = h * rng.uniform(.55, 1.1, (n, 1)); lean = np.c_[k[:, 0] * .55 + rng.normal(0, .18, n), rng.normal(-.1, .2, n), np.ones(n)] * H; w = np.array((.045, 0, 0)); tip = b + lean + np.c_[k[:, 0] * .22, k[:, 0] * 0, -np.abs(k[:, 0]) * .1]
    V = np.stack([b - w, b + w, b + lean * .55 + w * .8, tip, b + lean * .55 - w * .8], 1).reshape(-1, 3); return raw('tuft', V, np.arange(5 * n).reshape(-1, 5), mat, dict(tone=np.repeat(rng.uniform(.1, 1, n), 5), deep=np.tile([.8, .8, .1, 0, .1], n)), smooth=False)


# ------------------------------------------------------------------ shared materials
def bark(): return pbr('bark', (.050, .030, .018), (.115, .074, .045), (.21, .15, .10), 1.6, .9, .9, streak=.6)
def concrete(): return pbr('conc', (.15, .14, .13), (.29, .27, .25), (.44, .42, .38), 1.3, .9, .5, edge=(.52, .49, .44), streak=.45, grime=((.12, .09, .06), .9))
def rust(): return pbr('rust', (.055, .024, .012), (.17, .068, .026), (.33, .15, .055), 1.6, .8, .5, edge=(.30, .22, .17), metallic=.3)
def steel(c=(.23, .25, .27)): return pbr('steel', tuple(a * .5 for a in c), c, tuple(min(1, a * 1.5) for a in c), 1.4, .42, .15, edge=(.62, .60, .56), metallic=.6, streak=.4)
def wood(): return pbr('wood', (.10, .055, .025), (.24, .145, .07), (.37, .24, .125), 1.4, .8, .4, edge=(.50, .36, .20), streak=.5)
def canvas(c=(.34, .27, .165)): return pbr('sack', tuple(a * .55 for a in c), c, tuple(a * 1.35 for a in c), 2.2, .95, .35, grime=((.12, .085, .05), .5))
def grass(): return leafy('grass', (.03, .06, .01), (.10, .19, .025), (.27, .36, .07), .3)


# ------------------------------------------------------------------ props
def tree(v, rng):
    b = bark(); g = [((.014, .040, .008), (.095, .225, .020), (.40, .52, .065)), ((.014, .045, .014), (.080, .210, .034), (.33, .48, .085)), ((.045, .032, .008), (.24, .19, .022), (.55, .38, .060))][v]; m = leafy('leaf', *g)
    tips = []; lean = (.10, -.12, .06)[v]; x0 = -lean * 2; grow(rng, Vector((x0, 0, -.3)), Vector((lean, 0, 1)), (.42, .36, .40)[v], (2.3, 2.7, 2.0)[v], b, 3, tips, .85, .16, .10, (3, 4))
    for a in (-1, .1, 1.2): limb([(x0 + a * .15, 0, .6), (x0 + a * .55, -.1, .1), (x0 + a * .95, -.15, -.3)], [.22, .15, .05], b, 7)
    # masses of leaves with gaps between them: one round each branch end, a few more that close the outline
    q = np.array([t[:3] for t in tips if t[3] <= 1]); q = q[rng.permutation(len(q))]; W, T, cz = [(4.5, 3.0, 6.7), (3.9, 3.7, 6.6), (4.7, 2.6, 6.3)][v]; cl = []
    for p in list(q[:22]) + [np.array((x0 * .2 + math.cos(a) * W * .72, rng.uniform(-1, .6), cz + math.sin(a) * T * .72)) for a in np.linspace(-.25, math.pi + .25, 11)] + [np.array((x0 * .2 + rng.uniform(-.5, .5) * W, rng.uniform(-1.6, -.6), cz + rng.uniform(-.55, .5) * T)) for _ in range(11)] + [np.array((x0 * .2 + x * W, .8, cz + z * T)) for x, z in ((-.35, 0), (0, .35), (.4, .05), (0, -.2))]:
        d = np.array(((p[0] - x0 * .2) / W, p[1] / 2.6, (p[2] - cz) / T)); q = math.atan2(d[2], d[0]); r = np.linalg.norm(d) / (1 + .20 * math.sin(q * 3 + v * 2.1) + .13 * math.sin(q * 5 + v)); p = np.array((x0 * .2, 0, cz)) + d / max(1, r / .84) * (W, 2.6, T); s = rng.uniform(.62, 1.30)
        if p[1] > .7 or all(np.linalg.norm(p - np.array(o[:3])) > .75 for o in cl): cl.append((*p, s * 1.18, s, s * .80))
    leaves(rng, cl, 21000, .27, m, 1.2, .25, (x0 * .2, .6, cz - 2.2)); leaves(rng, [(x, y + .25, z - .1, a * .74, b2 * .7, c * .7) for x, y, z, a, b2, c in cl], 4000, .34, leafy('in', (.008, .020, .005), (.018, .045, .008), (.03, .07, .01), .15), 1.1)
    gr = grass(); [tuft(rng, x, -.4, 14, .55, gr) for x in rng.uniform(-1.3, 1.3, 4)]
def pine(v, rng):
    b = bark(); m = leafy('needle', (.006, .020, .015), (.026, .085, .056), (.095, .20, .125), .2); H = (10.4, 9.2, 11.0)[v]; W = (2.9, 3.1, 2.45)[v]; lean = (.15, -.2, .1)[v]
    limb([(lean * (z / H) ** 2, 0, z) for z in np.linspace(-.3, H, 9)], np.linspace(.30, .03, 9), b, 8)
    sn = pbr('snow', (.55, .68, .88), (.84, .91, 1), (.95, .98, 1), 1.0, .6, .25, ao=.3); V = []; Nn = []; tone = []; deep = []; snow = []
    for i in range(150):  # boughs wind up the trunk, no two at one height
        k = (i / 150) ** .93; z = 1.0 + (H - 1.35) * k + rng.normal() * .10; a = i * 2.4 + rng.normal() * .25; r = W * (1 - k) ** .82 + .14; L = r * rng.uniform(.62, 1.14); s = np.linspace(0, 1, 9); ca, sa = math.cos(a), math.sin(a); base = lean * (z / H) ** 2; dr = rng.uniform(.42, .72)
        q = np.c_[base + ca * L * s, sa * L * s, z + .12 - L * (dr * s - .24 * s ** 2.4)]; w = .50 * (r / W + .30) * np.sin(np.clip(s * 1.0 + .16, 0, 1) * math.pi) ** .7
        N = int(120 * (r / W + .35)); f = rng.uniform(.08, 1, N); x = np.stack([np.interp(f, s, q[:, j]) for j in range(3)], 1); sg = rng.choice((-1, 1), N); hw = np.interp(f, s, w) * rng.uniform(.6, 1.25, N) + .05; side = np.array((-sa, ca, 0)); out = np.array((ca, sa, 0))
        d = side * (sg * hw)[:, None] + out * (hw * .8)[:, None] + np.array((0, 0, -1)) * (hw * rng.uniform(.25, 1.0, N))[:, None]; nw = np.cross(unit(d), rng.normal(size=(N, 3)) * .4 + (0, 0, 1)); nw = unit(nw) * .06
        V.append(np.stack([x - nw, x + nw, x + d + nw * .3, x + d - nw * .3], 1).reshape(-1, 3)); no = unit(out * .75 + np.array((0, 0, .75)) + side * (sg * .45)[:, None] + rng.normal(size=(N, 3)) * .18); Nn.append(np.repeat(no, 4, 0)); tone.append(np.repeat(np.clip(f * .8 + rng.normal(0, .15, N), 0, 1), 4)); deep.append(np.repeat(np.clip(1.05 - f * 1.4, 0, 1), 4))
        if rng.random() < (.62, .42, .72)[v]:
            for f in np.arange(rng.uniform(.3, .55), rng.uniform(.75, 1.0), .11): c = [np.interp(f, s, q[:, y]) for y in range(3)]; snow.append((c[0] + rng.normal() * .04, c[1] + rng.normal() * .06, c[2] + .05, rng.uniform(.18, .34) * (r / W * .7 + .4), a))
    V = np.concatenate(V); raw('needles', V, np.arange(len(V)).reshape(-1, 4), m, dict(tone=np.concatenate(tone), deep=np.concatenate(deep)), np.concatenate(Nn))
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1); S = np.array([p.co for p in bm.verts]); F = np.array([[p.index for p in f.verts] for f in bm.faces]); bm.free(); VV = []; FF = []
    for x, y, z, r, a in snow: p = S * (r * 1.3, r * .95, r * .42) * (1 + (n3(S + (x * 9, y, z), 2.4) - .5)[:, None] * .8); VV.append(p @ np.array([[math.cos(a), math.sin(a), 0], [-math.sin(a), math.cos(a), 0], [0, 0, 1]]) + (x, y, z)); FF.append(F + len(S) * len(FF))
    raw('snow', np.concatenate(VV), np.concatenate(FF), sn); stone(3, 0, 0, .0, 1.5, .8, .28, sn, 3, .05, sub=5)
def bush(v, rng):
    m = leafy('leaf', *[((.014, .040, .008), (.080, .185, .022), (.30, .41, .06)), ((.014, .045, .012), (.065, .165, .035), (.22, .36, .09)), ((.03, .045, .008), (.15, .20, .024), (.42, .44, .08))][v]); cl = []
    for i in range(11): x = (i / 10 - .5) * 4.0 + rng.uniform(-.2, .2); h = (1 - (abs(x - (.6, -.7, 0)[v]) / 2.9) ** 1.6) * (2.3, 1.7, 2.5)[v]; s = rng.uniform(.42, .74); cl.append((x, rng.uniform(-.4, .4), max(.3, h * rng.uniform(.55, .95) - s * .4), s * 1.1, s, s * .85)); cl.append((x * .9, .5, h * .35, .75, .5, h * .42 + .1))
    leaves(rng, cl, 8200, .25, m, 1.2, 0, (0, .5, -.5)); gr = grass(); [tuft(rng, x, -.75, 13, rng.uniform(.5, .9), gr) for x in rng.uniform(-2.3, 2.3, 6)]
    if v != 1:
        f = pbr('petal', *(((.55, .45, .30), (.85, .80, .66), (.95, .93, .85)) if v else ((.45, .06, .10), (.75, .14, .20), (.9, .35, .35))), 3, .6, .1, ao=0)
        for i in range(16): c = cl[rng.integers(0, 11) * 2]; d = unit(rng.normal(size=3) + (0, -1.2, .7)); ball(c[0] + d[0] * c[3], c[1] + d[1] * c[4], c[2] + d[2] * c[5], .085, f, (1, 1, .8))
def rocks(v, rng, m, small=None, **k):
    small = small or m; o = [((-.5, .1, .95, 1.75, 1.15, 1.5), (1.55, -.15, .5, 1.05, .8, .85), (-2.15, -.35, .3, .65, .5, .5)), ((.5, .1, .65, 2.0, 1.1, 1.1), (-1.6, -.1, .55, 1.0, .8, .95), (2.45, -.4, .22, .45, .4, .36)), ((-.9, .1, 1.05, 1.15, .95, 1.75), (.75, .2, .7, 1.25, .95, 1.2), (2.05, -.35, .3, .7, .55, .5))][v]
    for i, a in enumerate(o): stone(v * 31 + i * 7 + 5, *a, m, rot=rng.uniform(-14, 14), **k)
    pebbles(rng, 9, 1.7, small)
def rock(v, rng):
    rocks(v, rng, pbr('granite', (.085, .080, .078), (.215, .205, .195), (.40, .38, .35), .9, .88, .7, top=((.085, .135, .022), .66), edge=(.46, .44, .40), ao=.8, streak=.25)); g = grass(); [tuft(rng, x, -.8, 16, rng.uniform(.45, .85), g) for x in (-2.6, -1.3, .4, 1.4, 2.6)]
def sandrock(v, rng):
    rocks(v, rng, pbr('sandstone', (.20, .075, .028), (.42, .185, .070), (.62, .35, .16), .8, .9, .6, top=((.66, .43, .21), .74), edge=(.72, .47, .26), ao=.7), strata=.085, rough=.10, cuts=16, flat=.68)
def icerock(v, rng):
    rocks(v, rng, pbr('slate', (.040, .055, .080), (.110, .145, .195), (.24, .31, .40), .9, .75, .7, top=((.86, .92, 1), .40), edge=(.42, .52, .62), ao=.7))
    m, k = new_mat('ice'); n = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 1.6, 'Detail': 6.0}); fr = k('ShaderNodeLayerWeight', {'Blend': .35})
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (k.mix(k.ramp(n, (.35, 0.0), (.7, 1.0)), (.10, .34, .55), (.46, .76, .92)), 2), 'Roughness': .16, 'Coat Weight': 1.0, 'Emission Color': (.10, .42, .75, 1), 'Emission Strength': k.math('MULTIPLY', (fr, 1), .35), 'Normal': k('ShaderNodeBump', {'Strength': .25, 'Distance': .1, 'Height': n})}))
    for i in range((5, 3, 7)[v]):
        x = (1.7, -1.9, 1.6)[v] + np.clip(rng.normal(), -1.2, 1.2) * .35; h = rng.uniform(.9, 2.3) * (1.35 if v == 2 else 1); a = np.clip(rng.normal(), -1, 1) * .18 + (x - (1.7, -1.9, 1.6)[v]) * .4; w = h * .17; bm = bmesh.new(); top = Vector((x + a * h, rng.uniform(-.5, .1), h)); y = top.y; n = 6; ra = [bm.verts.new((x + w * math.cos(j / n * math.tau + i), y + w * math.sin(j / n * math.tau + i), -.2)) for j in range(n)]; rb = [bm.verts.new((x + a * h * .72 + w * 1.05 * math.cos(j / n * math.tau + i), y + w * 1.05 * math.sin(j / n * math.tau + i), h * .72 + .12 * math.cos(j))) for j in range(n)]; t = bm.verts.new(top)
        for j in range(n): bm.faces.new((ra[j], ra[(j + 1) % n], rb[(j + 1) % n], rb[j])); bm.faces.new((rb[j], rb[(j + 1) % n], t))
        mesh('shard', bm, m, .025, 2)
def lava_mat(glow=3.2):
    m, k = new_mat('basalt'); g = k('ShaderNodeNewGeometry'); P = (g, 0); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 1.1, 'Detail': 9.0, 'Roughness': .65}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 6.0, 'Detail': 5.0})
    q = k('ShaderNodeVectorMath', {0: P, 1: k('ShaderNodeVectorMath', {0: (n, 1), 'Scale': .7}, operation='SCALE')}, operation='ADD'); vo = k('ShaderNodeTexVoronoi', {'Vector': q, 'Scale': 1.05}, feature='DISTANCE_TO_EDGE'); z = k('ShaderNodeSeparateXYZ', {0: P})
    crack = k.math('MULTIPLY', k.ramp((vo, 0), (.0, 1.0), (.030, 0.0)), k('ShaderNodeMapRange', {0: k.math('ADD', (z, 2), k.math('MULTIPLY', k.math('SUBTRACT', n, .5), 2.6)), 1: 1.15, 2: .1, 3: 0.0, 4: 1.0}))
    c = k.mix(k.ramp(n, (.35, 0.0), (.65, 1.0)), (.016, .012, .013), (.070, .052, .050)); c = k.mix(k.ramp(f, (.52, 0.0), (.72, .8)), c, (.15, .115, .105)); h = k.ramp(crack, (0.0, (0, 0, 0)), (.35, (1, .07, .005)), (1.0, (1, .42, .07)))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .72, 'Emission Color': h, 'Emission Strength': glow, 'Normal': k('ShaderNodeBump', {'Strength': .7, 'Distance': .1, 'Height': k.math('ADD', k.math('MULTIPLY', n, 1.2), k.math('MULTIPLY', k.ramp((vo, 0), (0.0, 0.0), (.09, 1.0)), .8))})})); return m
def lavarock(v, rng):
    m = lava_mat()
    if v < 2: rocks(v, rng, m, cuts=20, rough=.12); return
    for i in range(17):  # basalt columns
        x = (i - 8) * .33 + rng.uniform(-.06, .06); y = rng.uniform(-.4, .9) - (i % 2) * .35; h = max(.35, 3.5 * math.exp(-((x + .5) / 1.5) ** 2) * rng.uniform(.72, 1.1)); r = .30; bm = bmesh.new(); a = rng.uniform(-.05, .05); lo = [bm.verts.new((x + r * math.cos(j * math.tau / 6 + .3), y + r * math.sin(j * math.tau / 6 + .3), -.2)) for j in range(6)]; hi = [bm.verts.new((x + a * h + r * math.cos(j * math.tau / 6 + .3), y + r * math.sin(j * math.tau / 6 + .3), h + rng.uniform(-.06, .06))) for j in range(6)]
        [bm.faces.new((lo[j], lo[(j + 1) % 6], hi[(j + 1) % 6], hi[j])) for j in range(6)]; bm.faces.new(hi); mesh('col', bm, m, .05, 2)
    pebbles(rng, 10, 1.9, m, (.1, .3))
def moonrock(v, rng): rocks(v, rng, pbr('regolith', (.13, .13, .14), (.29, .29, .31), (.48, .48, .50), .8, .95, .5, edge=(.55, .55, .57), ao=.8), cuts=9, rough=.075, craters=9, flat=.80)


def cactus(v, rng):
    m, k = new_mat('cactus'); n = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 1.3, 'Detail': 6.0}); r = k('ShaderNodeAttribute', attribute_name='rib'); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)})
    c = k.mix(k.ramp(n, (.3, 0.0), (.7, 1.0)), (.045, .105, .035), (.105, .205, .055)); c = k.mix(k.ramp((r, 2), (.0, 1.0), (.55, 0.0)), c, (.012, .035, .016)); c = k.mix(k.ramp((r, 2), (.82, 0.0), (1.0, .75)), c, (.34, .38, .13)); c = k.mix(k('ShaderNodeMapRange', {0: (z, 2), 1: 1.0, 2: 0.0, 3: 0.0, 4: .8}), c, (.17, .11, .05))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .55})); sp = metal('spine', (.80, .70, .46), .5, 0); fl = pbr('bloom', (.5, .05, .12), (.85, .18, .28), (.95, .5, .5), 3, .5, .1, ao=0)
    def body(pts, rad, ribs=11, rr=None):
        P = [Vector(p) for p in pts]; Q = [];  # smooth path
        for i in range(len(P) - 1):
            a, b, c2, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            for t in np.linspace(0, 1, 9)[:-1]: Q.append(.5 * ((2 * b) + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (-a + 3 * b - 3 * c2 + d) * t ** 3))
        Q.append(P[-1]); N = ribs * 8; V = []; A = []; F = []; e = (Q[-1] - Q[-2]).normalized(); K = len(Q); ring = [(q, 1.0) for q in Q] + [(Q[-1] + e * rad * math.sin(x), math.cos(x)) for x in np.linspace(.2, 1.52, 8)]; ref = Vector((0, 1, 0)); S = []
        for i, (p, s) in enumerate(ring):
            t = (ring[min(i + 1, len(ring) - 1)][0] - ring[max(i - 1, 0)][0]).normalized(); a = t.cross(ref).normalized(); b = t.cross(a); R0 = rad * s * (rr(i / len(ring)) if rr else 1)
            for j in range(N): w = abs(math.cos(j / N * math.tau * ribs / 2)); q = j / N * math.tau; d = a * math.cos(q) + b * math.sin(q); V.append(p + d * R0 * (.80 + .24 * w ** .7)); A.append(w)
            if i % 2 == 0: S += [(p + (a * math.cos(q) + b * math.sin(q)) * R0 * 1.03, a * math.cos(q) + b * math.sin(q)) for q in [j / ribs * math.tau for j in range(ribs)]]
        for i in range(len(ring) - 1): F += [(i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j) for j in range(N)]
        raw('cactus', V, F, m, dict(rib=A)); bm = bmesh.new()
        for p, d in S:
            for _ in range(3): q = (d + Vector(rng.normal(size=3)) * .6).normalized(); u = q.orthogonal().normalized() * .016; e2 = p + q * .17; bm.faces.new([bm.verts.new(x) for x in (p - u, p + u, e2)])
        mesh('spines', bm, sp, smooth=False); return Q[-1] + e * rad
    if v == 0: t = body([(0, 0, -.3), (.05, 0, 2), (0, 0, 4.2), (.06, 0, 6.2)], .56, 13); body([(.3, 0, 2.5), (1.15, -.1, 2.55), (1.62, -.1, 3.1), (1.65, -.1, 4.6)], .36, 10); body([(-.3, 0, 3.2), (-1.0, -.05, 3.2), (-1.42, -.05, 3.7), (-1.45, -.05, 4.7)], .33, 9); [ball(t.x + math.cos(a) * .2, -.2 + math.sin(a) * .2, t.z - .05, .13, fl) for a in range(5)]
    if v == 1: body([(-.4, 0, -.3), (-.45, 0, 1.6), (-.35, 0, 3.6), (-.4, 0, 4.6)], .50, 12); body([(-.2, 0, 1.6), (.7, 0, 1.65), (1.15, 0, 2.2), (1.2, 0, 3.4)], .33, 9); b = body([(1.9, -.5, -.3), (1.9, -.5, .3), (1.9, -.5, .75)], .72, 15); [ball(b.x + math.cos(a) * .25, b.y + math.sin(a) * .25, b.z - .12, .12, fl) for a in range(6)]
    if v == 2:  # prickly pear
        def pad(p, a, s, d): o = ball(0, 0, 0, 1, m, (s * .70, s * .20, s)); o.data.attributes.new('rib', 'FLOAT', 'POINT').data.foreach_set('value', np.full(len(o.data.vertices), .7, np.float32)); q = Vector((math.sin(a), 0, math.cos(a))); o.location = p + q * s * .9; o.rotation_euler = (0, a, rng.uniform(-.5, .5)); e = p + q * s * 1.78; S = [(o.location + Vector((math.cos(t) * math.cos(a) * s * .68 * r, -.17 * s - .05, math.sin(t) * s * .95 * r))) for t, r in zip(rng.uniform(0, 7, 16), rng.uniform(.2, .95, 16))]; [tube([x, x + Vector((rng.normal() * .1, -.14, rng.normal() * .1))], .012, sp) for x in S]; return [pad(e - q * .1, a + x, s * rng.uniform(.68, .84), d - 1) for x in ((-.65, .6) if rng.random() < .75 else (.15,))] if d else ball(e.x, e.y - .05, e.z, .12, fl)
        pad(Vector((-.75, 0, -.2)), -.05, 1.0, 2); pad(Vector((1.05, .2, -.2)), .10, .82, 1)
    pebbles(rng, 7, 1.3, pbr('s', (.25, .12, .05), (.45, .24, .1), (.6, .36, .18), 1, .9, .4))
def bones(v, rng):
    m = pbr('bone', (.30, .22, .13), (.60, .50, .34), (.80, .72, .56), 1.7, .65, .35, edge=(.88, .82, .68), ao=.8, grime=((.34, .20, .09), .7)); dk = metal('hole', (.02, .014, .01), 1, 0)
    def skull(x, y, z, s, a=0):
        n0 = set(bpy.data.objects); stone(8, 0, 0, 0, .95, .62, .66, m, 5, .035, sub=5, flat=.88); stone(9, 1.0, 0, -.22, .85, .40, .38, m, 6, .04, sub=5, flat=.85); limb([(.1, 0, -.42), (.9, 0, -.72), (1.7, 0, -.55)], [.18, .17, .10], m); ball(.42, -.52, .10, .20, dk, (1.1, .5, .9)); ball(1.55, -.30, -.12, .09, dk, (1.3, .6, .7)); [box(.95 + i * .17, -.33, -.50, .10, .06, .17, m, .02) for i in range(5)]
        for q in (-1, 1): limb([(-.15, q * .4, .35), (-.55, q * 1.0, .75), (-.35, q * 1.35, 1.45), (.25, q * 1.35, 1.95)], [.20, .17, .11, .02], m, 10)
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(R(a), 4, 'Y') @ Matrix.Scale(s, 4)
        bpy.context.view_layer.update(); [setattr(o, 'matrix_world', M @ o.matrix_world) for o in bpy.data.objects if o not in n0]
    if v == 0:
        for i in range(8):
            x = -2.7 + i * .52; h = 2.5 * max(.05, math.sin((i + 1.6) / 9.4 * math.pi)) ** .8; lean = .18 - i * .05
            for q in (-1, 1):
                if (i, q) in ((2, -1), (6, -1)): continue
                limb([(x + lean * t * 2 + .05 * t, q * h * .52 * math.sin(t * 2.75 + .12), h * (1.04 - 1.0 * (t ** 1.7)) + .15) for t in np.linspace(.02, 1.0 if q > 0 else rng.uniform(.75, 1.0), 9)], np.linspace(.105, .055, 9), m, 7)
            stone(i, x, 0, h + .22, .22, .2, .24, m, 6, .05, sub=3); limb([(x, 0, h + .3), (x - .10, 0, h + .72)], [.09, .04], m, 6)
        limb([(-3.0 + i * .5, 0, 2.5 * max(0, math.sin((i * .92 + 1.0) / 9.4 * math.pi)) ** .8 + .2) for i in range(10)], [.12] * 10, m, 7); skull(2.25, -.35, .62, .62, 16)
    else: skull(-.7, 0, 1.0, 1.25, 14); limb([(-2.9, -.5, .12), (-2.2, -.6, .22), (-1.3, -.7, .12)], [.15, .08, .16], m); limb([(2.3, -.5, .1), (2.8, -.6, .5), (2.9, -.6, 1.2)], [.12, .09, .03], m)
    pebbles(rng, 8, 2, pbr('s', (.25, .12, .05), (.45, .24, .1), (.6, .36, .18), 1, .9, .4))
def deadtree(v, rng):
    m = pbr('char', (.016, .013, .012), (.050, .040, .036), (.135, .110, .098), 1.5, .85, .9, streak=.5, edge=(.20, .165, .145)); a = (.12, -.22, .05)[v]
    tips = []; grow(rng, Vector((-a * 3, 0, -.3)), Vector((a, 0, 1)), (.40, .36, .44)[v], (2.7, 2.5, 2.4)[v], m, (4, 4, 4)[v], tips, .85, .10, .20, (2, 4))
    for i in range(5): q = i * 1.3; limb([(-a * 3, 0, .55), (-a * 3 + math.cos(q) * .5, math.sin(q) * .4 - .1, .12), (-a * 3 + math.cos(q) * 1.0, math.sin(q) * .7 - .1, -.25)], [.24, .14, .05], m, 7)
def lamp(v, rng):
    r = steel((.12, .14, .14)); c = concrete(); a = (.16, 0)[v]; box(-.6, 0, .18, 1.0, .9, .5, c, .06); cyl((-.6, 0, .4), (-.6 + a * .1, 0, 1.1), .20, r)
    P = [(-.6, 0, .9), (-.5 + a, 0, 3), (-.42 + a * 3, 0, 5.4), (-.2 + a * 5, 0, 7.2), (.5 + a * 6, 0, 8.1 - v * -.1), (1.5 + a * 5, 0, 8.15 - (1 - v) * .5)]; limb(P, [.13, .12, .11, .10, .085, .075], r, 12, rough=.01); e = P[-1]; hd = [box(e[0] + .45, 0, e[2], 1.25, .42, .20, r, .06, (0, (24, 3)[v], 0))]
    box(e[0] + .5, 0, e[2] - .13 - (1 - v) * .06, .85, .30, .06, emit('l', (1, .74, .36), 9) if v else glass('g'), 0, (0, (24, 3)[v], 0))
    if v: cyl((-.35, 0, 4.1), (-.1, 0, 4.1), .06, r); box(.35, 0, 3.95, 1.1, .08, 1.35, pbr('sign', (.02, .06, .16), (.035, .11, .30), (.08, .18, .4), 1.2, .5, .1, edge=(.6, .6, .6), streak=.8), .04); box(.35, -.05, 4.15, .7, .04, .12, metal('w', (.75, .75, .72), .5, 0), 0); box(.35, -.05, 3.85, .5, .04, .10, metal('w', (.75, .75, .72), .5, 0), 0)
    else: tube([(e[0] + .8, 0, e[2] - .3), (e[0] + .95, 0, e[2] - 1.1), (e[0] + .8, 0, e[2] - 1.8), (e[0] + 1.0, 0, e[2] - 2.3)], .022, metal('wire', (.02, .02, .02), .6, 0)); box(-.62, -.24, 2.4, .5, .05, .7, pbr('poster', (.25, .2, .14), (.5, .44, .33), (.6, .55, .45), 1.4, .9, .1), .01, (0, 5, 0))
    pebbles(rng, 6, .9, c)


def wreck(v, rng):
    p = pbr('burnt', (.040, .020, .013), (.15, .066, .032), (.30, .165, .09), 1.0, .72, .35, edge=(.42, .33, .27), metallic=.25, streak=.6, ao=.8) if v == 0 else pbr('paint', (.045, .075, .085), (.115, .185, .20), (.22, .29, .29), .9, .5, .2, edge=(.30, .14, .06), metallic=.1, streak=.75, ao=.8, grime=((.12, .065, .03), 1.7))
    dk = metal('in', (.014, .013, .013), .9, 0); ty = pbr('tyre', (.008, .008, .009), (.024, .023, .023), (.05, .047, .045), 2, .9, .4); st = steel((.18, .17, .16)); x0, x1 = -3.9, 3.9
    # side profile with wheel arches cut out, pushed through the width; the roof is narrower
    low = [(x0 + .1, .55)]
    for cx in (-2.45, 2.45): low += [(cx + .74 * math.cos(a), .42 + .74 * math.sin(a)) for a in np.linspace(math.pi, 0, 11)]
    low += [(x1 - .05, .55), (x1, 1.1)]; belt = [(3.75, 1.45), (1.75, 1.62), (-1.95, 1.66), (-3.75, 1.55), (x0, 1.15)] if v == 0 else [(3.75, 1.62), (2.2, 1.80), (-3.85, 1.80), (x0, 1.2)]
    prism('body', low + belt, -1.42, 1.42, p, .10, 4); prism('inner', [(-3.4, .5), (3.4, .5), (3.2, 1.3), (-3.2, 1.3)], -1.2, 1.2, dk, 0)
    roof = [(1.75, 1.55), (.72, 2.62), (-1.05, 2.70), (-2.0, 1.60)] if v == 0 else [(2.2, 1.7), (1.35, 3.05), (-3.55, 3.10), (-3.85, 1.75)]; W = 1.18
    def frame(q):  # window frame: roof outline minus panes, built from bars
        for a, b in zip(q, q[1:] + q[:1]):
            for s in (-1, 1): limb([(a[0], s * (1.36 - (a[1] - 1.55) * .16), a[1]), (b[0], s * (1.36 - (b[1] - 1.55) * .16), b[1])], [.085, .085], p, 8, rough=0)
    frame(roof); mid = (-.35, -.35) if v == 0 else (.45, -1.5)
    for xm in ([mid[0]] if v == 0 else mid): [limb([(xm, s * 1.36, 1.55), (xm, s * 1.15, 2.72 if v == 0 else 3.05)], [.07, .07], p, 8, rough=0) for s in (-1, 1)]
    a, b = roof[1], roof[2]; box((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2 + .02, abs(a[0] - b[0]) + .14, W * 2 + .02, .13, p, .06, (0, math.degrees(math.atan2(a[1] - b[1], b[0] - a[0]) * -1) * 0, 0)); prism('void', [(roof[0][0] - .2, 1.5), (a[0] - .1, a[1] - .1), (b[0] + .1, b[1] - .1), (roof[3][0] + .2, 1.5)], .25, 1.0, dk, 0)
    if v: prism('panel', [(-3.7, 1.75), (-3.45, 2.98), (-1.6, 2.98), (-1.6, 1.75)], -1.30, -1.16, p, .03); box(-1.0, -1.44, 1.2, .05, .04, 1.0, dk, 0); box(.6, -1.44, 1.2, .05, .04, 1.0, dk, 0)
    else: box(-.35, -1.43, 1.05, .04, .04, .95, dk, 0); box(1.35, -1.43, 1.05, .04, .04, .9, dk, 0); box(2.75, 0, 1.95, 2.0, 2.4, .08, p, .04, (0, -24, 0))
    for s in (-1, 1):
        for i, cx in enumerate((-2.45, 2.45)):
            z = .52 if (i + v) % 2 else .40
            if v == 0 and i == 1 and s < 0: cyl((cx, s * 1.0, .42), (cx, s * 1.30, .42), .30, st, bevel=.03); continue
            torus((cx, s * 1.12, z), (0, 1, 0), .40, .19, ty); cyl((cx, s * .9, z), (cx, s * 1.24, z), .34, st, bevel=.05); cyl((cx, s * 1.2, z), (cx, s * 1.29, z), .12, dk, bevel=.02)
    [cyl((x1 - .05, y, 1.15), (x1 + .04, y, 1.15), .19, glass('gl', (.10, .09, .08)), bevel=.03) for y in (-.95, .95)]; box(x1 + .05, 0, .72, .16, 2.6, .24, st, .05); box(x0 - .05, 0, .75, .16, 2.6, .24, st, .05); [box(-1.7 + i * .55, -1.41, rng.uniform(.8, 1.3), .10, .06, .10, dk, .04) for i in range(4)]
    if v == 0: torus((3.35, -1.75, .16), (.15, .25, 1), .40, .19, ty)
    pebbles(rng, 8, 2.8, concrete(), (.06, .16), (-1.9, -1.5))
def bricks():
    m, k = new_mat('bricks'); g = k('ShaderNodeNewGeometry'); q = k('ShaderNodeSeparateXYZ', {0: (g, 0)}); P = k('ShaderNodeCombineXYZ', {0: (q, 0), 1: (q, 2)}); n = k('ShaderNodeTexNoise', {'Vector': (g, 0), 'Scale': 1.4, 'Detail': 7.0}); b = k('ShaderNodeTexBrick', {'Vector': P, 'Color1': (.34, .10, .05, 1), 'Color2': (.20, .058, .034, 1), 'Mortar': (.36, .32, .28, 1), 'Scale': 1.0, 'Mortar Size': .028, 'Brick Width': .56, 'Row Height': .25})
    c = k.mix(k.math('MULTIPLY', k.ramp(n, (.42, 1.0), (.62, 0.0)), .7), b, (.055, .035, .03)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .9, 'Normal': k('ShaderNodeBump', {'Strength': .8, 'Distance': .05, 'Height': k.math('SUBTRACT', 1.0, (b, 1))})})); return m
def rubble(v, rng):
    c = concrete(); r = rust(); br = pbr('brick', (.12, .035, .020), (.28, .085, .045), (.42, .17, .10), 1.6, .9, .5, edge=(.50, .28, .20)); bar = lambda p, d, l: limb([p, Vector(p) + Vector(d) * l * .5, Vector(p) + Vector(d) * l * .8 + Vector((d[0] * .2, 0, .02)), Vector(p) + Vector(d) * l + Vector((rng.normal() * .22, 0, -.12))], [.045] * 4, r, 6, rough=0)
    def slab(x, y, z, sx, sy, sz, rot, m=c):  # a broken plate with a chewed edge
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=5, use_grid_fill=True); s = rng.uniform(0, 99)
        for q in bm.verts: e = max(abs(q.co.x), abs(q.co.y)) > .49; n = Vector((math.sin(q.co.z * 9 + q.co.y * 11 + s), math.sin(q.co.x * 13 + s * 2), math.sin(q.co.x * 11 + q.co.y * 8 + s))); q.co += n * Vector((.10 / sx ** .5, .05, .02)).length * (.55 if e else .08) * Vector((1, 0, 0)).length * .5
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts); o = mesh('slab', bm, m, .035, 2); o.location = (x, y, z); o.rotation_euler = [R(a) for a in rot]; return o
    if v == 0:
        slab(-1.1, .1, .95, 3.0, 1.6, .36, (4, -34, 5)); slab(1.0, .2, .8, 2.9, 1.5, .34, (-6, 27, -8)); slab(.1, -.5, .45, 1.7, .9, .4, (14, 8, 25)); slab(.2, .5, 1.9, .5, .5, 1.9, (4, -9, 10)); [bar((x, -.1, z), d, l) for x, z, d, l in ((.1, 2.7, (-.1, 0, 1), 1.0), (.35, 2.7, (.3, 0, .95), .8), (-2.2, 1.7, (-.75, 0, .6), .9), (-2.2, 1.6, (-.95, 0, .25), .8), (2.2, 1.5, (.8, 0, .5), .9))]
    if v == 1:
        w = [(-3.0, 0), (-3.0, 4.1), (-2.3, 4.3), (-1.9, 3.6), (-1.3, 3.75), (-.9, 3.0), (-.2, 2.9), (.1, 2.1), (.9, 1.9), (1.2, 1.1), (2.0, .9), (2.3, 0)]; prism('wall', w, .0, .38, bricks(), .04); prism('coat', [(-3.05, 0), (-3.05, 2.6), (-2.5, 2.9), (-2.0, 2.2), (-1.0, 2.3), (-.4, 1.3), (.6, 1.2), (1.1, .5), (1.6, .3), (1.8, 0)], -.10, .02, c, .03)
        box(-1.65, -.06, 1.55, 1.0, .25, 1.15, metal('hole', (.02, .02, .022), 1, 0), .01); box(-1.65, -.14, .93, 1.25, .28, .13, c, .02); [bar((x, .2, z), (.35, 0, .9), .9) for x, z in ((-1.1, 3.4), (.0, 2.5), (1.0, 1.5))]; slab(2.0, -.4, .35, 1.8, .9, .3, (10, 18, 12)); slab(-.4, -.8, .3, 1.2, .7, .35, (8, -12, -20))
    if v == 2:
        o = cyl((-1.6, 0, .2), (.9, .1, 3.2), .52, c, n=28, bevel=.06); [bar((.9 + .3 * math.cos(a), .1 + .3 * math.sin(a), 3.2), (.62 + .2 * math.cos(a), 0, .75), 1.0) for a in (0, 1.6, 3.1, 4.7)]; cyl((1.9, -.2, .42), (3.4, .2, .5), .52, c, n=28, bevel=.06); slab(-.2, .4, .6, 2.6, 1.4, .36, (3, 12, 6)); slab(-2.6, -.2, .4, 1.5, 1.0, .5, (12, -22, 12))
    for i in range(20): x = rng.normal() * 1.7; s = rng.uniform(.18, .5); box(x, rng.uniform(-1.1, .5), s * .35 + max(0, .5 - abs(x) * .25) * rng.random(), s * 1.5, s, s * .7, (c, br)[i % 3 == 0], .03, tuple(rng.uniform(-35, 35, 3)))
    pebbles(rng, 14, 2, c, (.05, .16), (-1.5, .4))


def white(): return pbr('hull', (.36, .37, .40), (.62, .64, .67), (.80, .81, .83), .8, .42, .10, edge=(.90, .90, .90), streak=.35, ao=.8, grime=((.27, .27, .29), .8))
def lit(c=(1, .78, .46), p=5): return emit('lit', c, p)
def dome(v, rng):
    w = white(); dk = steel((.11, .12, .14)); a = pbr('orange', (.35, .10, .01), (.75, .26, .03), (.9, .45, .1), 1.4, .5, .1, edge=(.8, .75, .7), streak=.3); red = emit('r', (1, .12, .05), 14)
    if v == 0:
        cyl((0, 0, -.2), (0, 0, .7), 3.75, w, n=72, bevel=.12); cyl((0, 0, .70), (0, 0, .95), 3.55, dk, n=72, bevel=.05); torus((0, 0, .42), (0, 0, 1), 3.78, .06, a, 96)
        m, k = new_mat('panes'); g = k('ShaderNodeNewGeometry'); z = k('ShaderNodeSeparateXYZ', {0: (g, 0)}); f = k('ShaderNodeLayerWeight', {'Blend': .25}); n = k('ShaderNodeTexNoise', {'Vector': (g, 0), 'Scale': 1.2, 'Detail': 3.0})
        finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (.045, .085, .13, 1), 'Roughness': .10, 'Coat Weight': 1.0, 'Metallic': .35, 'Emission Color': (1, .66, .32, 1), 'Emission Strength': k.math('MULTIPLY', k('ShaderNodeMapRange', {0: k.math('ADD', (z, 2), k.math('MULTIPLY', n, 1.4)), 1: 3.4, 2: 1.2, 3: 0.0, 4: 1.1}), 1.0)}))
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=3.42); bmesh.ops.delete(bm, geom=[q for q in bm.verts if q.co.z < -.35], context='VERTS'); me = bm.copy(); o = mesh('glass', bm, m, smooth=False); o.location.z = .95
        o = mesh('frame', me, w, smooth=False); o.location.z = .95; o.scale = (1.012,) * 3; q = o.modifiers.new('w', 'WIREFRAME'); q.thickness = .15; q.use_even_offset = False; cyl((0, 0, 4.25), (0, 0, 4.55), .55, w, bevel=.08); limb([(0, 0, 4.5), (0, 0, 5.4)], [.05, .02], dk); ball(0, 0, 5.45, .09, red)
        x = 3.9; box(x, -.6, .95, 1.9, 1.9, 2.2, w, .28); box(x + .1, -1.58, .85, 1.0, .10, 1.55, dk, .08); box(x + .1, -1.64, 1.25, .55, .05, .42, lit(), .03); box(x, -1.57, 1.90, 1.3, .06, .14, a, .02)
    else:
        for s, x in ((1, -1.9), (.86, 1.95)):
            cyl((x - 1.75 * s, 0, 1.0), (x + 1.75 * s, 0, 1.0), 1.75 * s, w, n=64, bevel=.35); [torus((x + q * 1.75 * s, 0, 1.0), (1, 0, 0), 1.77 * s, .09, dk, 72) for q in (-.72, 0, .72)]; torus((x + .38 * s, 0, 1.0), (1, 0, 0), 1.76 * s, .06, a, 72)
            for q in (-.36, .36): z = 1.55; y = -math.sqrt(max(0, (1.75 * s) ** 2 - (z - 1.0) ** 2)); cyl((x + q * 1.75 * s, y + .10, z), (x + q * 1.75 * s, y - .07, z), .30, dk, bevel=.04); cyl((x + q * 1.75 * s, y, z), (x + q * 1.75 * s, y - .09, z), .21, lit(p=4), bevel=0)
        cyl((-.1, 0, 1), (.45, 0, 1), 1.15, dk, bevel=.1); [box(x, -1.2, .1, .35, .5, .9, dk, .04) for x in (-3.2, -.8, 1.0, 3.0)]; box(-2.2, .2, 2.95, 1.3, .9, .5, w, .1); limb([(2.5, 0, 2.4), (2.5, 0, 4.9)], [.055, .025], dk); ball(2.5, 0, 4.95, .09, red); [limb([(2.5 - .4, 0, z), (2.9, 0, z)], [.022, .022], dk) for z in (3.7, 4.1)]
def dish(v, rng):
    w = white(); dk = steel((.11, .12, .14)); a = pbr('orange', (.35, .10, .01), (.75, .26, .03), (.9, .45, .1), 1.4, .5, .1); box(0, 0, .25, 2.6, 1.8, .7, w, .12); box(-.4, -.92, .32, .7, .05, .22, lit((.4, .8, 1), 4), .02); cyl((0, 0, .5), (0, 0, 2.2), .48, w, r2=.36, bevel=.06); torus((0, 0, 1.0), (0, 0, 1), .47, .05, a); cyl((0, -.5, 2.5), (0, .5, 2.5), .42, dk, bevel=.06)
    bm = bmesh.new(); N, M = 64, 14; prof = [(3.0 * t, 1.05 * t * t) for t in np.linspace(.02, 1, M)]; g = [[bm.verts.new((r * math.cos(q), r * math.sin(q), z)) for q in np.linspace(0, math.tau, N + 1)[:-1]] for r, z in prof]; [bm.faces.new((g[i][j], g[i][(j + 1) % N], g[i + 1][(j + 1) % N], g[i + 1][j])) for i in range(M - 1) for j in range(N)]; o = mesh('dish', bm, w); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .10
    T = Matrix.Translation((0, 0, 2.7)) @ Matrix.Rotation(R(-38), 4, 'Y') @ Matrix.Rotation(R(26), 4, 'X') @ Matrix.Translation((0, 0, .45)); bpy.context.view_layer.update(); o.matrix_world = T; t = torus((0, 0, 0), (0, 0, 1), 3.0, .06, dk, 72); t.matrix_world = T @ Matrix.Translation((0, 0, 1.05)); f = T @ Vector((0, 0, 2.5)); [limb([T @ Vector((2.3 * math.cos(q), 2.3 * math.sin(q), .62)), f], [.045, .035], dk, 6, rough=0) for q in (.5, 2.6, 4.7)]; cyl(f, T @ Vector((0, 0, 1.95)), .20, a, r2=.12); [limb([T @ Vector((0, 0, 0)), T @ Vector((2.9 * math.cos(q), 2.9 * math.sin(q), .92))], [.04, .02], dk, 5, rough=0) for q in np.arange(0, 6.2, .785)]
def pod(v, rng):
    w = white(); dk = steel((.11, .12, .14)); a = pbr('orange', (.35, .10, .01), (.75, .26, .03), (.9, .45, .1), 1.4, .5, .12, edge=(.85, .82, .78), streak=.4); red = emit('r', (1, .12, .05), 12)
    def case(x, y, z, sx, sy, sz, m, r=0):
        T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(R(r), 4, 'Z'); B = [box(0, 0, 0, sx, sy, sz, m, .07)] + [box(q * (sx / 2 - .1), 0, 0, .24, sy + .1, sz + .08, dk, .04) for q in (-1, 1)] + [box(q * sx * .16, -sy / 2, 0, .07, .06, sz * .72, dk, .02) for q in (-1, 0, 1)] + [box(sx * .3, -sy / 2 - .02, sz * .22, .22, .05, .10, lit((.35, .9, 1), 5), .01)]; bpy.context.view_layer.update(); [setattr(o, 'matrix_world', T @ o.matrix_world) for o in B]
    if v == 0: case(-1.2, 0, .75, 2.4, 1.7, 1.5, w, 4); case(1.4, .1, .65, 2.0, 1.6, 1.3, a, -7); case(-.7, .1, 2.05, 1.9, 1.4, 1.05, w, -10)
    if v == 1:
        m, k = new_mat('cells'); P = (k('ShaderNodeTexCoord'), 3); b = k('ShaderNodeTexBrick', {'Vector': P, 'Color1': (.012, .030, .10, 1), 'Color2': (.018, .045, .14, 1), 'Mortar': (.32, .36, .42, 1), 'Scale': 1.0, 'Mortar Size': .02, 'Brick Width': .5, 'Row Height': .5}, offset=0.0); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': b, 'Roughness': .14, 'Coat Weight': 1.0, 'Metallic': .3}))
        for x in (-1.55, 1.55): o = box(x, 0, 1.95, 2.8, 2.4, .10, m, .02, (48, 0, 0)); box(x, .06, 1.90, 2.95, 2.55, .08, w, .03, (48, 0, 0)); limb([(x, .3, -.1), (x, .2, 1.8)], [.10, .08], dk, 8, rough=0); [limb([(x + q * .8, .5, -.1), (x, .2, 1.3)], [.06, .05], dk, 6, rough=0) for q in (-1, 1)]
        box(0, .2, .3, .8, .8, .7, w, .08); ball(0, -.2, .75, .07, red)
    if v == 2: ball(-.8, 0, 1.65, 1.35, w); torus((-.8, 0, 1.65), (0, 0, 1), 1.36, .07, a, 64); [limb([(-.8 + 1.35 * math.cos(q), 1.35 * math.sin(q), 1.5), (-.8 + 1.55 * math.cos(q), 1.5 * math.sin(q), -.1)], [.08, .08], dk, 7, rough=0) for q in (.6, 2.5, 3.8, 5.6)]; cyl((-.8, 0, 2.9), (-.8, 0, 3.25), .28, dk, bevel=.05); cyl((1.7, 0, -.1), (1.7, 0, 2.0), .62, a, bevel=.25); cyl((1.7, 0, 1.9), (1.7, 0, 2.35), .16, dk); limb([(1.7, 0, 2.2), (1.0, 0, 2.7), (-.5, 0, 3.05)], [.06, .06, .06], dk, 8, rough=0); box(1.7, -.62, 1.2, .35, .06, .35, w, .03)
    pebbles(rng, 6, 1.8, pbr('regolith', (.13, .13, .14), (.29, .29, .31), (.48, .48, .50), .8, .95, .5), (.05, .14))
def sandbag(v, rng):
    m = canvas(); m2 = canvas((.30, .235, .135))
    def bag(x, y, z, a, s=1):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); V = np.array([q.co for q in bm.verts]); F = np.array([[q.index for q in f.verts] for f in bm.faces]); bm.free(); V = np.sign(V) * np.abs(V) ** .72; V *= (1 + (fb3(V + x * 3 + z, 1.6, 2, 3) - .5) * .28)[:, None]; e = np.abs(V[:, 0]); V[:, 1:] *= (1 - .32 * np.clip(e - .72, 0, 1) * 2.4)[:, None]; V[:, 2] -= .10 * (1 - V[:, 0] ** 2)
        o = raw('bag', V * (.80 * s, .42, .30), F, (m, m2)[rng.integers(0, 2)]); o.location = (x, y, z); o.rotation_euler = (rng.normal() * .05, rng.normal() * .06, R(a + rng.normal() * 5)); return o
    n = (4, 3)[v]
    for r in range(3 if v == 0 else 2):
        c = n - r
        for i in range(c + (v == 1 and r == 0)): x = (i - (c - 1) / 2) * 1.46 + rng.normal() * .05; bag(x, .25 * (x / 3) ** 2, .27 + r * .47, x * -3)
    if v == 0: bag(-2.75, -.7, .27, 40); bag(2.6, -.8, .27, -35)
    else: bag(.3, .1, 1.24, 6, .9); cyl((2.3, -.3, 0), (2.3, -.3, 1.35), .46, pbr('drum', (.05, .075, .035), (.11, .155, .07), (.2, .24, .13), 1.2, .5, .1, edge=(.4, .3, .22), streak=.6, metallic=.2), bevel=.05); [torus((2.3, -.3, z), (0, 0, 1), .465, .035, rust()) for z in (.45, .9)]
def crates(v, rng):
    w = wood(); dk = steel((.09, .10, .10)); ol = pbr('olive', (.060, .072, .028), (.14, .155, .065), (.25, .26, .12), 1.2, .6, .15, edge=(.42, .40, .34), streak=.5, ao=.8, grime=((.12, .08, .04), .5))
    def case(x, y, z, sx, sy, sz, r, m=w):
        T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(R(r), 4, 'Z'); n = max(2, round(sz / .38)); B = [box(0, 0, 0, sx - .08, sy - .08, sz - .06, m, .01)]
        for i in range(n): B.append(box(0, 0, (i + .5 - n / 2) * sz / n, sx, sy, sz / n - .035, m, .025))
        for q in (-1, 1): B += [box(q * (sx / 2 - .16), -sy / 2 - .035, 0, .22, .08, sz + .02, m, .02), box(q * (sx / 2 - .16), 0, sz / 2 + .03, .22, sy + .1, .07, m, .02)]
        B += [box(0, -sy / 2 - .05, sz * .30, .30, .06, .16, dk, .02), box(q * 0, -sy / 2 - .012, -sz * .12, sx * .34, .02, sz * .16, metal('stencil', (.70, .64, .45), .8, 0), 0)]; bpy.context.view_layer.update(); [setattr(o, 'matrix_world', T @ o.matrix_world) for o in B]
    if v == 0: case(-1.0, 0, .72, 2.5, 1.5, 1.36, 5); case(1.45, .1, .58, 2.0, 1.4, 1.1, -10, ol); case(-.65, .05, 1.96, 2.0, 1.2, .98, -8, ol)
    else:
        case(-1.35, .1, .62, 2.3, 1.5, 1.2, -6, ol); dr = pbr('drum', (.12, .025, .012), (.33, .065, .028), (.5, .16, .08), 1.1, .5, .12, edge=(.45, .38, .32), streak=.6, metallic=.15)
        for x, y, m in ((.65, .1, dr), (1.75, -.1, ol)): cyl((x, y, 0), (x, y, 1.75), .52, m, bevel=.05); [torus((x, y, z), (0, 0, 1), .525, .04, m) for z in (.05, .6, 1.15, 1.7)]; cyl((x + .2, y - .1, 1.74), (x + .2, y - .1, 1.83), .08, dk, bevel=.01)
        box(-1.5, -.1, 1.62, .95, .42, .85, ol, .10); [box(-1.5, -.33, 1.62, .75, .03, .05, dk, .01, (0, a, 0)) for a in (40, -40)]; box(-1.5, -.1, 2.1, .4, .12, .10, dk, .04)
def trap(v, rng):
    if v == 0:
        m = pbr('girder', (.050, .030, .022), (.15, .085, .055), (.28, .17, .11), 1.3, .7, .4, edge=(.48, .42, .36), metallic=.45, streak=.4, ao=.8); c = Vector((0, 0, 1.38))
        for d in ((.80, -.28, .72), (-.78, -.30, .74), (.06, .95, .72)):
            d = Vector(d).normalized(); T = Matrix.Translation(c) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4()
            for o in (box(0, 0, 0, 4.3, .10, .52, m, .02), box(0, 0, .24, 4.3, .46, .09, m, .02), box(0, 0, -.24, 4.3, .46, .09, m, .02)): bpy.context.view_layer.update(); o.matrix_world = T @ o.matrix_world
        box(0, -.32, 1.38, .8, .14, .8, m, .03, (0, 30, 0)); [cyl((.24 * math.cos(a), -.36, 1.38 + .24 * math.sin(a)), (.24 * math.cos(a), -.45, 1.38 + .24 * math.sin(a)), .07, m, n=6, bevel=.01) for a in (.8, 2.4, 3.9, 5.5)]
    else:
        c = concrete()
        for x, y, s, r in ((-1.45, .1, 1.0, 8), (1.0, -.1, 1.08, -12)):
            secs = [(-.2, 1.05), (.25, 1.02), (.28, .86), (1.9, .30), (2.02, .24)]; bm = bmesh.new(); rings = [[bm.verts.new((a * w, b * w, z)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for z, w in secs]; [bm.faces.new((p[i], p[(i + 1) % 4], q[(i + 1) % 4], q[i])) for p, q in zip(rings, rings[1:]) for i in range(4)]; bm.faces.new(rings[-1]); o = mesh('tooth', bm, c, .06, 3); o.location = (x, y, 0); o.scale = (s,) * 3; o.rotation_euler = (0, R((3, -5)[x > 0]), R(r)); limb([(x, y, 2.0 * s), (x + .05, y, 2.35 * s), (x + .3, y, 2.4 * s)], [.04] * 3, rust(), 6, rough=0)
        pebbles(rng, 9, 1.6, c, (.06, .2), (-1.3, -.8))
def banner(v, rng):
    s = steel((.13, .14, .15)); g = metal('brass', (.62, .38, .10), .3, 1, wear=.4, scale=2); limb([(0, 0, -.2), (0, 0, 7.45)], [.10, .075], s, 14, rough=0); ball(0, 0, 7.58, .15, g); cyl((0, 0, 7.36), (0, 0, 7.46), .12, g); [cyl((0, 0, z), (0, 0, z + .13), .12, g) for z in (7.05, 4.65)]; c = canvas(); [stone(i, x, -.1, .12, .34, .3, .2, c, 5, .05, sub=4) for i, x in enumerate((-.32, .32))]


# ------------------------------------------------------------------ liquids: a long strip of surface that repeats
SW = 102.4  # 1024 game px
def lat(rng, nx, ny): return rng.random((ny, nx))
def val(g, u, v):
    ny, nx = g.shape; x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int); f = lambda t: t * t * (3 - 2 * t); fx, fy = f(u - x0), f(v - y0); q = lambda a, b: g[(y0 + b) % ny, (x0 + a) % nx]; return (q(0, 0) * (1 - fx) + q(1, 0) * fx) * (1 - fy) + (q(0, 1) * (1 - fx) + q(1, 1) * fx) * fy
def flow(rng, X, Y, fx, fy, o=5, g=.5, ridge=False):
    s = t = 0; a = 1
    for i in range(o): q = val(lat(rng, fx * 2 ** i, 64), X / SW * fx * 2 ** i, Y * fy * 2 ** i); q = 1 - np.abs(2 * q - 1) if ridge else q; s = s + q * a; t += a; a *= g
    return s / t
def plates(rng, X, Y, n, ay, warp):
    """Cells that repeat along x: distance to the border and an id for each point."""
    u = X / SW * n + warp[0]; v = Y * ay + warp[1]; P = rng.random((64, n, 2)); I = rng.random((64, n)); i, j = np.floor(u).astype(int), np.floor(v).astype(int); a = np.full(X.shape, 9.); b = a.copy(); w = a * 0
    for p in (-1, 0, 1):
        for q in (-1, 0, 1): d = np.hypot(i + p + P[(j + q) % 64, (i + p) % n, 0] - u, j + q + P[(j + q) % 64, (i + p) % n, 1] - v); k = d < a; b = np.where(k, a, np.minimum(b, d)); w = np.where(k, I[(j + q) % 64, (i + p) % n], w); a = np.where(k, d, a)
    return b - a, w


def liquid(kind):
    rng = np.random.default_rng(LIQUIDS.index(kind) + 11); x = np.linspace(-SW / 2, SW / 2, 1537); t = np.linspace(0, 1, 230); y = -8 + 46 * t; X, Y = np.meshgrid(x, y); far = 1 + 1.7 * t[:, None]  # ripples get finer with distance
    Yf = Y * (1 + .8 * t[:, None]); W1 = (flow(rng, X, Yf, 9, .10, 4) - .5, flow(rng, X, Yf, 9, .10, 4) - .5); hot = np.zeros_like(X); tone = np.zeros_like(X)
    if kind in ('water', 'icewater', 'toxic', 'void'):
        U = X + W1[0] * 9; r = flow(rng, U, Yf, 17, .20, 6, .52, True); H = (r ** 2.2 * 1.05 + flow(rng, X, Yf, 7, .07, 3) * .9) / far ** .5
        if kind == 'toxic': H = flow(rng, U, Yf, 11, .12, 4, .4) * 1.1; e, i = plates(rng, X, Yf, 24, .24, (W1[0] * 1.4, W1[1] * 1.4)); f = np.clip((flow(rng, X, Yf, 8, .09, 5) - .50) * 7, 0, 1); tone = f * np.clip(.35 + e * 1.2, 0, 1); H += f * .16
        if kind == 'void': r2 = flow(rng, U * 1.0, Yf, 9, .11, 5, .5, True); hot = np.clip((r2 - .80) * 7, 0, 1) ** 1.6
        if kind == 'icewater':
            e, i = plates(rng, X, Yf, 26, .26, (W1[0] * 1.1, W1[1] * 1.1)); k = np.clip((e - .13) * 14, 0, 1) * (i > .42); tone = k; H = H * .45 * (1 - k) + k * (.42 + (flow(rng, X, Yf, 40, .5, 4) - .5) * .28 + (i - .7) * .4)
    if kind == 'quicksand': U = X + W1[0] * 10; q = Yf * .26 + W1[1] * 3.2 + flow(rng, X, Yf, 5, .05, 3) * 3; k = q - np.floor(q); H = np.where(k < .72, k / .72, (1 - k) / .28) ** 1.3 * .75 / far ** .4 + flow(rng, X, Yf, 6, .06, 4) * 1.6 + flow(rng, X, Yf, 90, 1.2, 3) * .10; tone = k
    if kind == 'lava': e, i = plates(rng, X, Yf, 19, .19, (W1[0] * 2.0, W1[1] * 2.0)); e2, _ = plates(rng, X, Yf, 52, .55, (W1[0] * 3, W1[1] * 3)); k = np.clip((e - .03) * 6.5, 0, 1); cr = np.clip(1 - e2 * 9, 0, 1) * .42; hot = np.clip((1 - k) * .92 + cr * k * (i > .5) + (i > .9) * .6, 0, 1); H = k * (.38 + i * .3) * (i <= .86) + flow(rng, X, Yf, 60, .8, 4) * .30 * k + flow(rng, X, Yf, 7, .08, 3) * .8; tone = i
    C = {'water': ((.010, .060, .085), (.035, .20, .235)), 'icewater': ((.006, .055, .10), (.03, .20, .29)), 'toxic': ((.018, .040, .006), (.16, .27, .022)), 'void': ((.004, .006, .020), (.012, .022, .07)), 'quicksand': ((.30, .155, .055), (.58, .36, .155)), 'lava': ((.012, .009, .009), (.075, .050, .045))}[kind]
    m, k = new_mat(kind); g = k('ShaderNodeNewGeometry'); A = k('ShaderNodeAttribute', attribute_name='tone'); B = k('ShaderNodeAttribute', attribute_name='hot'); h = k('ShaderNodeAttribute', attribute_name='h'); n = k('ShaderNodeTexNoise', {'Vector': (g, 0), 'Scale': 1.3, 'Detail': 6.0}); c = k.mix(k.ramp((h, 2), (.25, 0.0), (.85, 1.0)), *C); rough = .10; kw = {}
    if kind == 'icewater': c = k.mix((A, 2), c, k.mix(k.ramp(n, (.35, 0.0), (.6, 1.0)), (.55, .74, .88), (.90, .95, 1))); rough = k('ShaderNodeMapRange', {0: (A, 2), 3: .08, 4: .65})
    if kind == 'toxic': c = k.mix((A, 2), c, k.mix(k.ramp(n, (.4, 0.0), (.6, 1.0)), (.24, .30, .05), (.62, .68, .26))); rough = k('ShaderNodeMapRange', {0: (A, 2), 3: .12, 4: .7}); kw = {'Emission Color': (.35, .55, .04, 1), 'Emission Strength': k.math('MULTIPLY', (h, 2), .10)}
    if kind == 'void': kw = {'Emission Color': (.10, .28, 1, 1), 'Emission Strength': k.math('MULTIPLY', (B, 2), 1.5)}; rough = .16
    if kind == 'quicksand': rough = .85; kw = {'Normal': k('ShaderNodeBump', {'Strength': .3, 'Distance': .1, 'Height': n})}
    if kind == 'lava': c = k.mix(k.ramp(n, (.4, 0.0), (.65, 1.0)), *C); rough = .7; kw = {'Emission Color': k.ramp(k.math('MULTIPLY', (B, 2), k('ShaderNodeMapRange', {0: n, 1: .3, 2: .7, 3: .75, 4: 1.1})), (.0, (0, 0, 0)), (.30, (.75, .03, .0)), (.65, (1, .16, .012)), (1.0, (1, .50, .10))), 'Emission Strength': 1.9}
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': rough, 'Specular IOR Level': .6, **kw})); V = np.stack([X, Y, H * 1.15], -1).reshape(-1, 3); ny, nx = X.shape; i = np.arange(ny * nx).reshape(ny, nx); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); o = raw('sea', V, F, m, dict(tone=tone, hot=hot, h=(H - H.min()) / np.ptp(H)))
    for d in (-1, 1): link(bpy.data.objects.new('sea', o.data)).location.x = d * SW
    sky = {'water': ((.75, .86, .95), (.20, .45, .85)), 'icewater': ((.45, .72, .95), (.05, .14, .42)), 'toxic': ((.95, .72, .45), (.30, .33, .38)), 'void': ((.12, .18, .45), (.01, .012, .03)), 'quicksand': ((1, .80, .52), (.45, .55, .75)), 'lava': ((.55, .16, .07), (.10, .035, .05))}[kind]
    light(dict(water=4.2, icewater=3.0, toxic=3.0, void=2.4, quicksand=4.4, lava=1.6)[kind], 1); w = bpy.context.scene.world.node_tree; q = Nodes(w); r = [a for a in w.nodes if a.bl_idname == 'ShaderNodeValToRGB'][0]; e = r.color_ramp.elements; e[0].color = e[1].color = (*[a * .55 for a in sky[0]], 1); e[2].color = (*sky[0], 1); e[2].position = .505; e[3].color = (*sky[1], 1); e[3].position = .75


def frame(w, h, share, pitch=8): camera(0, h / 20 - .12, w / 10, h / 10, 10 * PX * share, 0, pitch)
if __name__ == '__main__':
    OUT, WHAT = sys.argv[1], sys.argv[2]; SHARE = float(sys.argv[3]) if len(sys.argv) > 3 else 1; SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 40; os.makedirs(OUT, exist_ok=True)
    want = [a for a in WHAT.split(',')]
    for name, (w, h, n) in SIZES.items():
        for v in range(n):
            if not ('all' in want or name in want or f'{name}-{v}' in want): continue
            reset(SAMPLES); random.seed(v * 7 + 3); light(*((5.4, .40, (1, .96, .90)) if name in ('dome', 'dish', 'pod', 'moonrock') else (4.6, .85))); rng = np.random.default_rng(v * 13 + sum(map(ord, name))); globals()[name](v, rng); frame(w, h, SHARE); os.environ.get('DRY') or shot(f'{OUT}/prop-{name}-{v}.png'); print('done', name, v, flush=True)
    for name in LIQUIDS:
        if 'liquid' in want or name in want: reset(SAMPLES); liquid(name); camera(0, 4.6, SW, 12.8, 10 * SEA_PX * SHARE, 0, 14); os.environ.get('DRY') or shot(f'{OUT}/prop-{name}-0.png'); print('done', name, flush=True)
