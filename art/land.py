"""Parallax ranges, 2048 px wide, seamless left to right. Usage: python land.py OUT MAP[,MAP] [LAYER] [scale]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import numpy as np

OUT = sys.argv[1]; MAPS = [m for m in sys.argv[2].split(',') if m]; LAYER = [int(a) for a in sys.argv[3].split(',')] if len(sys.argv) > 3 else [1, 2, 3]; SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1
W = 102.4  # units per tile; 1 unit = 20 px


def lattice(rng, nx, ny): return rng.random((ny, nx))
def value(g, u, v):
    ny, nx = g.shape; x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int); fx = u - x0; fy = v - y0; fx = fx ** 3 * (fx * (fx * 6 - 15) + 10); fy = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    a = g[y0 % ny, x0 % nx]; b = g[y0 % ny, (x0 + 1) % nx]; c = g[(y0 + 1) % ny, x0 % nx]; d = g[(y0 + 1) % ny, (x0 + 1) % nx]; return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
def fbm(rng, X, Y, f, octv=7, ridged=False, gain=.5):
    """Noise that repeats every W in x. f is the number of cells per tile in the first octave."""
    s = 0; a = 1; t = 0; w = 1
    for o in range(octv):
        n = f * 2 ** o; q = value(lattice(rng, n, 64), X / W * n, Y / W * n + 7.3 * o)
        if ridged: q = 1 - np.abs(2 * q - 1); q = q * q; s = s + a * q * w; w = np.clip(q * 1.8, 0, 1)
        else: s = s + a * q
        t += a; a *= gain
    return s / t


def field(name, H, x, y, mat, copies=(-1, 0, 1), hot=None):
    ny, nx = H.shape; me = bpy.data.meshes.new(name); X, Y = np.meshgrid(x, y); co = np.stack([X, Y, H], -1).reshape(-1, 3)
    i = np.arange(ny * nx).reshape(ny, nx); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4)); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update(calc_edges=True); me.materials.append(mat)
    if hot is not None: me.attributes.new('hot', 'FLOAT', 'POINT').data.foreach_set('value', hot.astype(np.float32).ravel())
    for c in copies: o = link(bpy.data.objects.new(name, me)); o.location.x = c * W
    return me


def ground(name, low, high, rock, snow=None, slope=(.55, .8), line=None, glow=None, scale=.5, rough=.9, strata=1.0):
    """Colour by slope and height: low cover, high cover, bare rock on steep faces, snow above a line."""
    m, k = new_mat(name); P = (k('ShaderNodeNewGeometry'), 0); geo = k('ShaderNodeNewGeometry'); sep = k('ShaderNodeSeparateXYZ', {0: (geo, 1)}); pos = k('ShaderNodeSeparateXYZ', {0: P})
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 10.0, 'Roughness': .65}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 6, 'Detail': 6.0})
    st = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (.12, .12, 1.6)}), 'Scale': 1.0, 'Detail': 6.0})
    cover = k.mix(k.ramp(n, (.38, 0.0), (.62, 1.0)), low, high); bare = k.mix(k.ramp(st if strata else n, (.35, 0.0), (.65, 1.0)), rock, tuple(c * 1.7 for c in rock))
    steep = k.ramp(k.math('ADD', (sep, 2), k.math('MULTIPLY', k.math('SUBTRACT', f, .5), .35)), (slope[0], 1.0), (slope[1], 0.0)); col = k.mix(steep, cover, bare)
    if snow:
        lim = k.math('ADD', (pos, 2), k.math('MULTIPLY', k.math('SUBTRACT', n, .5), line[1] * 2.5)); s = k.math('MULTIPLY', k('ShaderNodeMapRange', {0: lim, 1: line[0], 2: line[0] + line[1], 3: 0.0, 4: 1.0}), k.ramp(k.math('ADD', (sep, 2), k.math('MULTIPLY', k.math('SUBTRACT', f, .5), .3)), (.42, 0.0), (.60, 1.0))); col = k.mix(s, col, snow)
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Roughness': rough, 'Normal': k('ShaderNodeBump', {'Strength': .55, 'Distance': .35, 'Height': k.math('ADD', f, k.math('MULTIPLY', st, .5 * strata))})})
    if glow:
        e = k.math('MULTIPLY', (k('ShaderNodeAttribute', attribute_name='hot'), 2), k.ramp(f, (.25, .55), (.6, 1.0)))
        k.l.new(k.ramp(e, (0.0, (0, 0, 0)), (.4, (1, .08, .0)), (1.0, (1, .42, .08))).outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = glow[0]
    finish(k, b); return m


def sunlight(sun, sky, rot=(48, -30, 0), warm=(1, .88, .70), fill=(.42, .62, 1), size=2):
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background'] if 'Background' in w.node_tree.nodes else None
    if not bg: k = Nodes(w.node_tree); bg = k('ShaderNodeBackground'); k('ShaderNodeOutputWorld', {0: bg})
    bg.inputs[0].default_value = (*fill, 1); bg.inputs[1].default_value = sky
    d = bpy.data.lights.new('l', 'SUN'); d.energy = sun; d.color = warm; d.angle = R(size); o = link(bpy.data.objects.new('l', d)); o.rotation_euler = [R(a) for a in rot]


def tree_mesh(kind, seed, mats):
    """A few low-poly but well shaped trees, scattered as instances."""
    rng = random.Random(seed); before = set(bpy.data.objects)
    if kind == 'pine':
        cyl((0, 0, 0), (0, 0, .5), .07, mats[1], n=8, bevel=0); bm = bmesh.new(); N = 15
        for q in range(9):
            z = .35 + q * .235; r = (.68 - q * .070) * rng.uniform(.88, 1.1); top = bm.verts.new((rng.uniform(-.02, .02), 0, z + .48)); ring = [bm.verts.new((r * (1 if i % 2 else .55) * math.cos(i / N * math.tau + q), r * (1 if i % 2 else .55) * math.sin(i / N * math.tau + q), z - (.13 if i % 2 else -.03) + rng.uniform(-.05, .05))) for i in range(N)]
            for i in range(N): bm.faces.new((ring[i], ring[(i + 1) % N], top))
        mesh('t', bm, mats[0], smooth=False)
    else:
        cyl((0, 0, 0), (rng.uniform(-.1, .1), 0, 1.0), .09, mats[1], r2=.05, n=8, bevel=0)
        for i in range(9):
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=rng.uniform(.30, .48)); a = rng.uniform(0, 7); d = rng.uniform(0, .5)
            for v in bm.verts: v.co *= 1 + rng.uniform(-.13, .13)
            o = mesh('t', bm, mats[0], smooth=False); o.location = (d * math.cos(a), d * math.sin(a), 1.25 + rng.uniform(-.25, .55))
    bpy.context.view_layer.update(); obs = [o for o in bpy.data.objects if o not in before]; dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new(); mi = []
    for o in obs:
        me = o.evaluated_get(dg).to_mesh(); n0 = len(bm.faces); bm.from_mesh(me); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table(); 
        idx = 0 if o.data.materials[0] == mats[0] else 1; fs = bm.faces[n0:]; vs = {v for f in fs for v in f.verts}; bmesh.ops.transform(bm, matrix=o.matrix_world, verts=list(vs))
        for f in fs: f.material_index = idx
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('tree'); bm.to_mesh(me); bm.free(); [me.materials.append(m) for m in mats]; return me


def forest(rng, H, x, y, kind, n, size, dens, leaf, slope=1.0, copies=(-1, 0, 1)):
    m, k = new_mat('leaf'); o = k('ShaderNodeObjectInfo'); geo = k('ShaderNodeNewGeometry'); z = k('ShaderNodeSeparateXYZ', {0: (geo, 1)})
    c = k.mix((o, 5), leaf[0], leaf[1]); c = k.mix(k.ramp((z, 2), (.35, 0.0), (.8, 1.0)), c, leaf[2]); b = k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .85}); finish(k, b); bark = metal('bark', (.07, .045, .03), .9, 0)
    ms = [tree_mesh(kind, i, (m, bark)) for i in range(4)]; gy, gx = np.gradient(H, y[1] - y[0], x[1] - x[0]); placed = 0
    for _ in range(n * 4):
        if placed >= n: break
        i = rng.integers(0, len(y)); j = rng.integers(0, len(x) - 1)
        if math.hypot(gx[i, j], gy[i, j]) > slope or rng.random() > dens(x[j], y[i], H[i, j]): continue
        me = ms[rng.integers(0, 4)]; s = size * rng.uniform(.65, 1.25); placed += 1
        for q in copies:
            if q and not (W * .62 > abs(x[j] + q * W)): continue
            t = link(bpy.data.objects.new('t', me)); t.location = (x[j] + q * W, y[i], H[i, j] - .06 * s); t.scale = (s, s, s * rng.uniform(.9, 1.2)); t.rotation_euler = (0, 0, rng.uniform(0, 6.3))


def bump(X, c, w): d = (X - c + W / 2) % W - W / 2; return np.exp(-(d / w) ** 2)
def grid(depth, dx=.13, near=-14): x = np.linspace(-W / 2, W / 2, int(W / dx) + 1); y = np.linspace(near, near + depth, int(depth / dx) + 1); return x, y, *np.meshgrid(x, y)
def rise(Y, a, b): t = np.clip((Y - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


SKY = {'GREEN_VALLEY': (.55, .76, .95), 'DESERT_WAR': (.98, .80, .55), 'FROZEN_MOUNTAIN': (.55, .76, .93), 'VOLCANO_ISLAND': (.80, .30, .18), 'DESTROYED_CITY': (.85, .68, .52), 'MOON_BASE': (.10, .11, .24)}


def scene(name, layer):
    rng = np.random.default_rng(sum(map(ord, name)) * 7 + layer)
    x, y, X, Y = grid(62 if layer == 1 else 34, .13 if layer == 1 else .12)
    warp = (fbm(rng, X, Y, 6, 4) - .5) * 7
    ridge = lambda f, o=8, g=.52: fbm(rng, X + warp, Y + warp * .6, f, o, True, g)
    if name == 'GREEN_VALLEY':
        sunlight(4.2, .75)
        if layer == 1:
            H = ridge(5, 8, .46) * 19 * rise(Y, -14, 22) * (.50 + .85 * fbm(rng, X, Y * 0, 5, 2)); field('f', H, x, y, ground('g', (.07, .13, .035), (.12, .17, .05), (.105, .10, .105), (.85, .90, .98), (.50, .74), (4.6, 2.0), strata=0))
        elif layer == 2:
            H = (fbm(rng, X, Y, 5, 7, gain=.42) ** 1.2 * 17 - 1.5) * rise(Y, -14, 2) + rise(Y, -14, 12) * 2; field('f', H, x, y, ground('g', (.075, .16, .025), (.17, .24, .05), (.12, .10, .08), None, (.45, .65)))
            c = fbm(rng, X, Y, 9, 3); f = lambda a, b, h: 1.0 if c[int((b - y[0]) / (y[1] - y[0])) % len(y), int((a - x[0]) / (x[1] - x[0])) % len(x)] > .50 else .05; forest(rng, H, x, y, 'broad', 1900, .75, f, ((.035, .10, .015), (.09, .16, .02), (.16, .25, .05)))
        else:
            H = (fbm(rng, X, Y, 6, 7, gain=.42) * 9 - 1.2) * rise(Y, -14, -2); field('f', H, x, y, ground('g', (.06, .14, .02), (.12, .20, .035), (.12, .10, .08)))
            forest(rng, H, x, y, 'pine', 620, 1.9, lambda *a: 1, ((.018, .06, .025), (.04, .10, .035), (.09, .17, .06))); forest(rng, H, x, y, 'broad', 520, 1.6, lambda *a: 1, ((.04, .11, .015), (.10, .16, .02), (.18, .27, .05)))
    elif name == 'DESERT_WAR':
        sunlight(4.4, .55, (54, -38, 0), (1, .78, .50), (.55, .62, .85))
        dune = fbm(rng, X + warp * .5, Y * 1.7, 6, 4, True, .35)
        if layer == 1:
            m = np.clip((fbm(rng, X, Y, 9, 5) - .545) * 10, 0, 1); T = m * (9 + 9 * fbm(rng, X, Y * .4, 5, 2)); st = T + ridge(24, 5) * 1.1 * m; s = 1.9; q = st / s; st = (np.floor(q) + np.clip((q % 1 - .35) * 2.4, 0, 1)) * s
            H = (st + dune * 1.6) * rise(Y, -13, -6); mt = ground('g', (.50, .27, .11), (.62, .36, .16), (.34, .115, .045), None, (.55, .78)); field('f', H, x, y, mt)
        elif layer == 2: H = (dune ** 1.3 * 8 + fbm(rng, X, Y, 4, 3) * 5 - 1) * rise(Y, -14, 0); field('f', H, x, y, ground('g', (.60, .34, .13), (.70, .42, .18), (.42, .19, .08), None, (.2, .4), scale=.25))
        else:
            r = np.clip((fbm(rng, X, Y, 14, 6) - .58) * 12, 0, 1) * (2.5 + ridge(30, 5) * 5); H = (dune ** 1.4 * 5 + r) * rise(Y, -14, -4); field('f', H, x, y, ground('g', (.55, .29, .10), (.64, .37, .15), (.32, .12, .05), None, (.5, .75), scale=.35))
    elif name == 'FROZEN_MOUNTAIN':
        sunlight(3.3, .95, (55, -42, 0), (1, .86, .72), (.32, .52, 1))
        if layer == 1: H = ridge(7, 8, .47) * 19 * rise(Y, -14, 24) * (.5 + .8 * fbm(rng, X, Y * 0, 6, 2)); field('f', H, x, y, ground('g', (.62, .72, .86), (.80, .88, .97), (.07, .085, .12), (.88, .93, 1), (.36, .60), (1, 2), strata=0))
        elif layer == 2:
            H = (ridge(6, 8, .42) * 15 + fbm(rng, X, Y, 5, 3) * 4 - 2) * rise(Y, -14, 2); field('f', H, x, y, ground('g', (.66, .76, .90), (.84, .91, .99), (.09, .11, .15), None, (.42, .62))); forest(rng, H, x, y, 'pine', 900, .85, lambda a, b, h: 1 if h < 7 else .1, ((.02, .055, .06), (.03, .075, .07), (.62, .74, .86)))
        else: H = (fbm(rng, X, Y, 6, 7, gain=.42) * 9 - 1.5) * rise(Y, -14, -2); field('f', H, x, y, ground('g', (.68, .78, .92), (.86, .92, 1), (.10, .12, .16))); forest(rng, H, x, y, 'pine', 850, 2.0, lambda *a: 1, ((.015, .05, .055), (.03, .07, .07), (.70, .80, .92)))
    elif name == 'VOLCANO_ISLAND':
        sunlight(3.0, .50, (60, 36, 0), (1, .50, .26), (.50, .20, .26))
        if layer == 1:
            d = np.hypot((X - 8 + W / 2) % W - W / 2, (Y - 6) * 1.15); cone = np.clip(27 - d * .98, 0, None); cone = cone ** 1.12 * .80; top = 21.5; cone = np.where(cone > top, top - (cone - top) * 1.4, cone)
            H = np.maximum(cone + ridge(12, 8, .45) * 4.2 * np.clip(cone / 6, 0, 1), ridge(6, 8, .43) * 11 * rise(Y, -13, 14))
            ang = np.arctan2(Y - 6, (X - 8 + W / 2) % W - W / 2) * 11 + (fbm(rng, X, Y, 22, 4) - .5) * 9; run = (d > 9.5) * np.clip(1 - np.abs(np.sin(ang)) * (3.8 + d * .2), 0, 1) * np.clip((cone - 5) / 6, 0, 1); hot = np.clip(run * 1.2 + np.clip((cone - 20.7) / 1.2, 0, .55) + (d < 5) * 1.0, 0, 1)
            field('f', H, x, y, ground('g', (.055, .035, .04), (.085, .05, .05), (.045, .03, .035), None, (.5, .8), None, (7,), strata=0), hot=hot)
        else:
            H = ((ridge(7 if layer == 2 else 10, 8, .44) ** 1.2 * (17 if layer == 2 else 13)) - 1) * rise(Y, -14, 0); c = fbm(rng, X, Y, 16, 5, True); hot = np.clip((c - .70) * 9, 0, 1) * np.clip((4.5 - H) / 2.5, 0, 1); field('f', H, x, y, ground('g', (.045, .03, .035), (.075, .045, .045), (.04, .028, .032), None, (.5, .8), None, (7,), strata=0), hot=hot)
    elif name == 'MOON_BASE':
        sunlight(5.0, .10, (62, -44, 0), (1, .98, .94), (.30, .36, .70), .5)
        H = fbm(rng, X, Y, 5, 8, gain=.45) * (15 if layer == 1 else 9 if layer == 2 else 6)
        for _ in range((46, 60, 70)[layer - 1]):
            cx, cy, r = rng.uniform(-W / 2, W / 2), rng.uniform(y[0], y[-1]), rng.uniform(.5, 1) ** 3 * 4.5; d = np.hypot((X - cx + W / 2) % W - W / 2, Y - cy) / r; H = H + r * .30 * (np.exp(-((d - 1) / .22) ** 2) - np.clip(1 - d * d, 0, None) * 1.3)
        H = (H + ridge(5, 8, .42) * (13 if layer == 1 else 2) - 3) * rise(Y, -14, 3); field('f', H, x, y, ground('g', (.24, .24, .27), (.34, .34, .37), (.19, .19, .22), None, (.4, .7), strata=0))
    elif name == 'DESTROYED_CITY':
        sunlight(3.8, .60, (56, -40, 0), (1, .74, .48), (.48, .58, .80)); city(np.random.default_rng(layer * 11 + 3), layer)


def facade(name, col, lit):
    m, k = new_mat(name); co = k('ShaderNodeTexCoord'); P = (co, 3); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .35, 'Detail': 9.0, 'Roughness': .7}); geo = k('ShaderNodeNewGeometry'); s = k('ShaderNodeSeparateXYZ', {0: P}); nn = k('ShaderNodeSeparateXYZ', {0: (geo, 1)})
    u = k.math('ADD', (s, 0), (s, 1)); fu = k.math('FRACT', k.math('MULTIPLY', u, 2.7)); fv = k.math('FRACT', k.math('MULTIPLY', (s, 2), 1.9)); 
    win = k.math('MULTIPLY', k.math('MULTIPLY', k.math('GREATER_THAN', fu, .28), k.math('LESS_THAN', fu, .80)), k.math('MULTIPLY', k.math('GREATER_THAN', fv, .28), k.math('LESS_THAN', fv, .78))); win = k.math('MULTIPLY', win, k.math('LESS_THAN', k.math('ABSOLUTE', (nn, 2)), .5))
    cell = k('ShaderNodeTexWhiteNoise', {0: k('ShaderNodeCombineXYZ', {0: k.math('FLOOR', k.math('MULTIPLY', u, 2.7)), 1: k.math('FLOOR', k.math('MULTIPLY', (s, 2), 1.9)), 2: (k('ShaderNodeObjectInfo'), 5)})}); on = k.math('MULTIPLY', win, k.math('LESS_THAN', cell, lit))
    base = k.mix(k.ramp(n, (.3, 0.0), (.72, 1.0)), col, tuple(c * .45 for c in col)); base = k.mix(win, base, (.02, .025, .035)); b = k('ShaderNodeBsdfPrincipled', {'Base Color': (base, 2), 'Roughness': k('ShaderNodeMapRange', {0: win, 3: .9, 4: .25}), 'Emission Color': (1, .55, .22, 1), 'Emission Strength': k.math('MULTIPLY', on, 1.1), 'Normal': k('ShaderNodeBump', {'Strength': .7, 'Distance': .12, 'Height': k.math('SUBTRACT', k.math('MULTIPLY', n, .5), win)})}); finish(k, b); return m


def city(rng, layer):
    lit = (.02, .03, .02)[layer - 1]; mats = [facade(f'f{i}', c, lit) for i, c in enumerate(((.17, .16, .155), (.21, .175, .14), (.12, .13, .15), (.20, .125, .09)))]; conc = metal('conc', (.27, .25, .23), .9, 0, bump=.8, scale=2); rust = metal('rust', (.16, .075, .04), .8, .3, scale=2)
    n, hh, ww = ((46, (7, 25), (2.6, 5.5)), (34, (4, 17), (3, 6.5)), (22, (1.5, 9), (4, 8)))[layer - 1]
    x, y, X, Y = grid(26, .2); H = (fbm(rng, X, Y, 14, 6) * 2.6 - .4) * rise(Y, -14, -8); field('f', H, x, y, ground('g', (.13, .115, .10), (.20, .17, .14), (.15, .13, .12)))
    for i in range(n):
        w, d, h = rng.uniform(*ww), rng.uniform(2.5, 5), rng.uniform(*hh) * (1 if rng.random() < .8 else 1.25); cx = -W / 2 + (i + rng.uniform(0, .9)) / n * W; cy = rng.uniform(-6, 9); m = mats[rng.integers(0, 4)]; bm = bmesh.new()
        # the roof line is chewed away: columns of different height, more broken towards one side
        cols = max(3, int(w / .55)); dep = 3; side = rng.random() < .5; brk = rng.uniform(.25, .95) if rng.random() < .8 else .08
        for a in range(cols):
            for b in range(dep):
                q = (a / cols if side else 1 - a / cols); hz = h * (1 - brk * max(0, q - .35) * rng.uniform(.5, 1.6)); r = bmesh.ops.create_cube(bm, size=1); vs = r['verts']; bmesh.ops.scale(bm, vec=(w / cols, d / dep, hz), verts=vs); bmesh.ops.translate(bm, vec=(-w / 2 + (a + .5) * w / cols, -d / 2 + (b + .5) * d / dep, hz / 2), verts=vs)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.001); me = mesh('b', bm, m, smooth=False); me.rotation_euler = (rng.uniform(-.02, .02), rng.uniform(-.05, .05) if rng.random() < .25 else 0, rng.uniform(-.25, .25)); me.location = (cx, cy, -.4); parts = [me]
        if rng.random() < .45: parts.append(cyl((cx + w * .2, cy, h * .9), (cx + w * .2, cy, h * .9 + rng.uniform(1.5, 4)), .06, rust, n=6, bevel=0))
        for q in range(4): parts.append(box(cx + rng.uniform(-w, w) * .6, cy - d * .6 - rng.uniform(0, 1), .3, rng.uniform(.3, 1.4), rng.uniform(.3, .9), rng.uniform(.2, .8), conc, .03, tuple(rng.uniform(-40, 40, 3))))
        for p in parts:
            for c in (-1, 1):
                if abs(p.location.x + c * W) < W * .62: o = link(bpy.data.objects.new('c', p.data)); o.matrix_world = Matrix.Translation((c * W, 0, 0)) @ p.matrix_basis


HAZE = {1: (.62, .30), 2: (.36, .16), 3: (.16, .02)}  # at the foot of the range, at its top


def finish_layer(path, name, layer):
    from PIL import Image, ImageFilter
    im = np.asarray(Image.open(path)).astype(np.float32) / 255; a = im[..., 3:]; h = im.shape[0]; low, top = HAZE[layer]
    if name == 'MOON_BASE': low, top = low * .5, top * .3
    if name == 'VOLCANO_ISLAND': low, top = low * .75, top * .45
    if name == 'DESERT_WAR': low, top = low * .7, top * .6
    v = np.linspace(0, 1, h)[:, None, None]; f = top + (low - top) * v ** 1.6; c = im[..., :3] / np.maximum(a, 1e-4) if False else im[..., :3]
    c = c * (1 - f) + np.array(SKY[name]) * f; out = np.concatenate([np.clip(c, 0, 1), a], -1); Image.fromarray((out * 255 + .5).astype(np.uint8)).save(path)


HT = {1: 620, 2: 560, 3: 480}
for name in MAPS:
    for layer in LAYER:
        s = reset(28); s.view_settings.view_transform = 'Khronos PBR Neutral' if 'Khronos PBR Neutral' in [v.identifier for v in s.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
        scene(name, layer); h = HT[layer] / 20; p = 9; camera(0, h / 2 - 3.2, W, h, 20 * SCALE, 0, p); s.cycles.max_bounces = 3; f = f'{OUT}/{name}-{layer}.png'; shot(f); finish_layer(f, name, layer)
