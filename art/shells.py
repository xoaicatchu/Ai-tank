"""Shells, supply gear and icons. Usage: python shells.py OUT GROUP|name,name [samples] [scale]   (GROUP: shells gear icons)
Every picture gives two files: NAME.png (lit) and NAME.g.png (only what glows, for the bloom that pack_shells.py adds)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *; import kit, numpy as np
OUT, WHAT = sys.argv[1], sys.argv[2]; SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 48; SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1
HDRI = os.environ.get('HDRI', '/root/bl/hdri'); tau = math.tau


# ------------------------------------------------------------------ materials
def paint(col, rough=.34, chips=.8, coat=.35, metallic=0.0, grime=.75, stripes=None, scale=3.0, rings=0.0):
    """Enamel on steel: worn edges, dirt in the corners, uneven gloss. stripes=(colour, count, slant) for hazard bands."""
    m, k = new_mat('paint'); P = (k('ShaderNodeTexCoord'), 3); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 9.0, 'Roughness': .65}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 9, 'Detail': 3.0})
    c = k.mix(k.ramp(n, (.36, 0.0), (.70, 1.0)), tuple(min(1, a * 1.08) for a in col), tuple(a * .70 for a in col))
    if stripes:
        s, cnt, sl = stripes; z = k('ShaderNodeSeparateXYZ', {0: P}); a = k.math('ARCTAN2', (z, 1), (z, 2)); w = k.math('SINE', k.math('ADD', k.math('MULTIPLY', a, cnt), k.math('MULTIPLY', (z, 0), sl))); c = k.mix(k.ramp(w, (.49, 0.0), (.53, 1.0)), c, s)
    bev = k('ShaderNodeBevel', {'Radius': .055}, samples=6); geo = k('ShaderNodeNewGeometry'); dot = k('ShaderNodeVectorMath', {0: bev, 1: (geo, 1)}, operation='DOT_PRODUCT')
    e = k.math('MULTIPLY', k.math('MULTIPLY', k.ramp((dot, 1), (.88, 1.0), (.985, 0.0)), k.ramp(n, (.40, 0.0), (.54, 1.0))), chips); c = k.mix(e, c, (.62, .60, .57))
    ao = k('ShaderNodeAmbientOcclusion', {'Distance': .22}, samples=6); c = k.mix(k.math('MULTIPLY', k.ramp((ao, 1), (.25, 1.0), (.85, 0.0)), grime), c, (.018, .014, .012))
    h = f
    if rings: z = k('ShaderNodeSeparateXYZ', {0: P}); h = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeCombineXYZ', {0: (z, 0)}), 'Scale': rings, 'Detail': 4.0})
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Metallic': k('ShaderNodeMix', {0: e, 2: metallic, 3: 1.0}), 'Roughness': k('ShaderNodeMapRange', {0: n, 1: .3, 2: .7, 3: max(.06, rough - .08), 4: min(1, rough + .14)}), 'Coat Weight': coat, 'Coat Roughness': .10, 'Normal': k('ShaderNodeBump', {'Strength': .25 if rings else .12, 'Distance': .02, 'Height': h})})); return m
brass = lambda: paint((1.0, .60, .17), .20, .0, 0, 1.0, .8, rings=16)
copper = lambda: paint((.95, .38, .18), .22, .0, 0, 1.0, .8, rings=20)
chrome = lambda: paint((.80, .83, .88), .14, .0, 0, 1.0, .85, rings=18)
gun = lambda: paint((.11, .12, .14), .32, 1.0, .2, .75, .8)
def soft(p): return .80 * p ** .42  # keeps the colour of a glow: the tone curve bleaches anything much brighter
def glow(col, p=6.0, name='glow'): return emit(name, col, soft(p))
def glass_mat(col, rough=.03, ior=1.45, em=0.0, trans=1.0):
    m, k = new_mat('glass'); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (*col, 1), 'Roughness': rough, 'IOR': ior, 'Transmission Weight': trans, 'Coat Weight': .6, 'Emission Color': (*col, 1), 'Emission Strength': em})); return m
def liquid(a, b, p, scale=2.2):
    """Glowing fluid with darker swirls."""
    m, k = new_mat('glow'); n = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeTexCoord'), 3), 'Scale': scale, 'Detail': 4.0, 'Distortion': 1.6}); c = k.mix(k.ramp(n, (.36, 0.0), (.64, 1.0)), a, b); finish(k, k('ShaderNodeEmission', {'Color': (c, 2), 'Strength': soft(p)})); return m
def lava(p=9.0, rock=(.075, .055, .05), a=(1, .10, .005), b=(1, .52, .08), scale=1.25):
    """Dark rock with glowing cracks."""
    m, k = new_mat('lava'); P = (k('ShaderNodeTexCoord'), 3); w = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 2.2, 'Detail': 5.0}); q = k('ShaderNodeVectorMath', {0: P, 1: k('ShaderNodeVectorMath', {0: (w, 1), 'Scale': .55}, operation='SCALE')}, operation='ADD')
    v = k('ShaderNodeTexVoronoi', {'Vector': q, 'Scale': scale}, feature='DISTANCE_TO_EDGE'); h = k.ramp(v, (.0, 1.0), (.045, .55), (.13, 0.0)); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 5.0, 'Detail': 9.0, 'Roughness': .7}); c = k.mix(k.ramp(n, (.35, 0.0), (.7, 1.0)), tuple(x * .5 for x in rock), tuple(x * 2.1 for x in rock))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .82, 'Emission Color': (k.mix(h, a, b), 2), 'Emission Strength': k.math('MULTIPLY', h, soft(p)), 'Normal': k('ShaderNodeBump', {'Strength': .9, 'Distance': .10, 'Height': k.math('ADD', n, k.math('MULTIPLY', h, -.8))})})); return m
def stone(col, rough=.85):
    m, k = new_mat('stone'); P = (k('ShaderNodeTexCoord'), 3); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 3.5, 'Detail': 9.0, 'Roughness': .68}); c = k.mix(k.ramp(n, (.35, 0.0), (.68, 1.0)), tuple(a * .45 for a in col), col); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': rough, 'Normal': k('ShaderNodeBump', {'Strength': .8, 'Distance': .08, 'Height': n})})); return m
def cloth(c1, c2=None, n=0, trans=.4):
    m, k = new_mat('cloth'); P = (k('ShaderNodeTexCoord'), 3); w = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 1.5, 'Detail': 6.0}); c = k.mix(k.ramp(w, (.35, 0.0), (.7, 1.0)), c1, tuple(a * .78 for a in c1))
    if c2: u = k('ShaderNodeSeparateXYZ', {0: P}); c = k.mix(k.ramp(k.math('SINE', k.math('MULTIPLY', k.math('ARCTAN2', (u, 1), (u, 0)), n)), (.49, 0.0), (.51, 1.0)), c, c2)
    b = k('ShaderNodeBump', {'Strength': .3, 'Distance': .05, 'Height': k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 4.0, 'Detail': 5.0})}); finish(k, k('ShaderNodeMixShader', {0: trans, 1: k('ShaderNodeBsdfDiffuse', {'Color': (c, 2), 'Normal': b}), 2: k('ShaderNodeBsdfTranslucent', {'Color': (c, 2)})})); return m


# ------------------------------------------------------------------ geometry; shells lie along x, nose at +x
def smooth(ob, ang=32):
    ob.data.set_sharp_from_angle(angle=R(ang)); w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 80; return ob
def fillet(pts, f):
    out = [Vector(pts[0])]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        a, b, c = Vector(a), Vector(b), Vector(c); u, v = a - b, c - b
        if u.length < 1e-6 or v.length < 1e-6 or u.angle(v) > R(168): out.append(b); continue
        d = min(f, u.length * .45, v.length * .45); p, q = b + u.normalized() * d, b + v.normalized() * d; out += [p.lerp(b, t).lerp(b.lerp(q, t), t) for t in (0, .25, .5, .75, 1)]
    return out + [Vector(pts[-1])]
def lathe(pts, mat, f=.035, n=72, closed=False):
    """Turns the profile [(x, radius)] around the x axis; every corner gets a small round."""
    p = fillet([tuple(a) for a in pts], f) if f else [Vector(a) for a in pts]; bm = bmesh.new(); rings = [[bm.verts.new((x, max(r, .0005) * math.cos(i / n * tau), max(r, .0005) * math.sin(i / n * tau))) for i in range(n)] for x, r in p]
    for a, b in (list(zip(rings, rings[1:])) + ([(rings[-1], rings[0])] if closed else [])): [bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]
    if not closed: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return smooth(mesh('lathe', bm, mat))
def ogive(x0, x1, r, k=1.9, n=16, r1=0.0): return [(x0 + (x1 - x0) * t, r1 + (r - r1) * (1 - t ** k) ** .72) for t in np.linspace(0, 1, n)]
def band(x, w, r, mat, f=.02): return lathe([(x - w / 2, r - .08), (x - w / 2, r), (x + w / 2, r), (x + w / 2, r - .08)], mat, f)
def turn(ob, ang): ob.matrix_world = Matrix.Rotation(ang, 4, 'X') @ ob.matrix_basis; return ob  # basis: the world matrix of a new object is not ready yet
def ring(n, a0=0): return [a0 + i / n * tau for i in range(n)]
def blade(pts, mat, t=.07, ang=0, bevel=.02): return turn(prism('fin', pts, -t / 2, t / 2, mat, bevel, 3), ang)  # pts (x, r)
def knob(p, r, mat): return ball(*p, r, mat)
def patch(x, r, fu, nu, nv, mat, ang=0.0):
    """A thin decal bent round a cylinder. fu(a, b) for a, b in 0..1 gives (along x, arc length)."""
    bm = bmesh.new(); g = [[bm.verts.new((x + u, -r * math.cos(v / r + ang), r * math.sin(v / r + ang))) for u, v in [fu(a, b) for b in np.linspace(0, 1, nv)]] for a in np.linspace(0, 1, nu)]
    [bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1])) for i in range(nu - 1) for j in range(nv - 1)]; return mesh('decal', bm, mat)
def trefoil(x, r, s, mat, ang=0.0):
    for a in (90, 210, 330): patch(x, r, lambda i, j, a=a: ((.32 + .68 * i) * s * math.cos(R(a - 30 + 60 * j)), (.32 + .68 * i) * s * math.sin(R(a - 30 + 60 * j))), 8, 10, mat, ang)
    patch(x, r, lambda i, j: (i * .2 * s * math.cos(j * tau), i * .2 * s * math.sin(j * tau)), 4, 24, mat, ang)
def disc(x, r, s, mat, ang=0.0): patch(x, r, lambda i, j: (max(i, .01) * s * math.cos(j * tau), max(i, .01) * s * math.sin(j * tau)), 8, 40, mat, ang)
def crystal(p, d, l, r, mat, seed=0):
    rng = random.Random(seed); d = Vector(d).normalized(); bm = bmesh.new(); hs = [(0, .55), (.12, .95), (.66, 1.0)]; js = [rng.uniform(.82, 1.12) for _ in range(6)]; rows = [[bm.verts.new((r * s * js[i] * math.cos(i / 6 * tau), r * s * js[i] * math.sin(i / 6 * tau), l * (h + (rng.uniform(-.05, .06) if h > .5 else 0)))) for i in range(6)] for h, s in hs]; t = bm.verts.new((r * rng.uniform(-.25, .25), r * rng.uniform(-.25, .25), l))
    for a, b in zip(rows, rows[1:]): [bm.faces.new((a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i])) for i in range(6)]
    [bm.faces.new((rows[-1][i], rows[-1][(i + 1) % 6], t)) for i in range(6)]; bm.faces.new(rows[0][::-1]); ob = mesh('crystal', bm, mat, r * .06, 2, False); ob.matrix_world = Matrix.Translation(Vector(p)) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); return ob
def lump(p, r, mat, seed=0, s=(1, 1, 1), amp=.22, cuts=14, sub=5):
    """A broken rock: a ball cut by random planes, then roughened."""
    rng = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); pl = [(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(), rng.uniform(.66, .92)) for _ in range(cuts)]
    for v in bm.verts:
        for n, d in pl:
            q = v.co.dot(n)
            if q > d: v.co -= n * (q - d)
    ob = mesh('lump', bm, mat); ob.scale = Vector(s) * r; ob.location = p; t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = .5; t.noise_depth = 4; m = ob.modifiers.new('d', 'DISPLACE'); m.texture = t; m.strength = amp; m.mid_level = .5; return ob
def bolt(p, q, mat, seed=0, r=.035, amp=.22, n=9, fork=0):
    rng = np.random.default_rng(seed); p, q = Vector(p), Vector(q); d = q - p; u = d.normalized(); side = [Vector(rng.normal(size=3)) for _ in range(n)]; pts = [p + d * t + (v - u * v.dot(u)).normalized() * (1 if i % 2 else -.7) * amp * d.length * .42 * math.sin(math.pi * t) ** .6 for i, (t, v) in enumerate(zip(np.linspace(0, 1, n), side))]
    for a, b, t in zip(pts, pts[1:], np.linspace(1, .45, n)): cyl(a, b, r * t, mat, r * t * .92, 8, 0); ball(*b, r * t * .95, mat)
    for i in range(fork): j = rng.integers(2, n - 2); bolt(pts[j], pts[j] + (d.normalized() + Vector(rng.normal(size=3)) * .8).normalized() * d.length * .35, mat, seed + 9 + i, r * .55, amp, 6)
def volume(balls, noise=(1.3, 1.5), dens=7.0, col=(.5, .5, .5), hot=None, pad=2.6, edge=.18, seed=0.0):
    """Billowing smoke around the balls (x, y, z, r). hot=(colour, colour, strength, threshold) makes its inside burn."""
    m, k = new_mat('vol'); P = (k('ShaderNodeTexCoord'), 3); d = None
    for x, y, z, r in balls: l = k('ShaderNodeVectorMath', {0: k('ShaderNodeVectorMath', {0: P, 1: (x, y, z)}, operation='SUBTRACT')}, operation='LENGTH'); e = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.math('DIVIDE', (l, 1), r)), r); d = e if d is None else k('ShaderNodeMath', {0: d, 1: e, 2: .12}, operation='SMOOTH_MAX')
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': noise[0], 'Detail': 7.0, 'Roughness': .58, 'W': seed}, noise_dimensions='4D'); s = k.math('ADD', d, k.math('MULTIPLY', k.math('SUBTRACT', n, .52), noise[1])); den = k('ShaderNodeMapRange', {0: s, 1: .0, 2: edge, 3: 0.0, 4: dens}); kw = {'Color': (*col, 1), 'Density': den, 'Anisotropy': .2}
    if hot: h = k('ShaderNodeMapRange', {0: s, 1: hot[3], 2: hot[3] + .35, 3: 0.0, 4: 1.0}); kw['Emission Color'] = (k.mix(h, hot[0], hot[1]), 2); kw['Emission Strength'] = k.math('MULTIPLY', h, hot[2])
    k('ShaderNodeOutputMaterial', {1: k('ShaderNodeVolumePrincipled', kw)}); b = box(0, 0, 0, pad * 2, pad * 2, pad * 2, m, 0); b['fixed'] = 1; return b
def text(s, size, depth, mat, bevel=.03):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth; cu.bevel_depth = bevel; cu.bevel_resolution = 3; cu.offset = .012; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; o = link(bpy.data.objects.new('t', cu), mat); o.rotation_euler = (R(90), 0, 0); return o


def objs(): return [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVE', 'FONT') and not o.get('fixed') and not o.get('set')]
def pose(rx=0, ry=0, rz=0, s=1.0, at=(0, 0, 0)):
    """Places everything modelled since the last call: roll, then nose up (ry > 0), then nose towards the camera (rz > 0)."""
    m = Matrix.Translation(at) @ Matrix.Rotation(R(-ry), 4, 'Y') @ Matrix.Rotation(R(-rz), 4, 'Z') @ Matrix.Rotation(R(rx), 4, 'X') @ Matrix.Scale(s, 4)
    bpy.context.view_layer.update()
    for o in objs(): o.matrix_world = m @ o.matrix_world; o['set'] = 1


def lights(key=1.0, rim=(.62, .80, 1.0), env=.42, accent=None):
    """Same sun as the rest of the game (upper left, warm) plus soft boxes that draw long highlights on metal, and a strong back rim."""
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); im = k('ShaderNodeTexEnvironment', {0: k('ShaderNodeMapping', {0: (k('ShaderNodeTexCoord'), 0), 2: (0, 0, R(70))})}); im.image = bpy.data.images.load(f'{HDRI}/workshop.exr')
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: im, 1: env})})
    def area(p, size, e, col, at=(0, 0, 0), sy=None):
        d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = size; d.size_y = sy or size; d.energy = e; d.color = col; o = link(bpy.data.objects.new('a', d)); o.location = p; o.rotation_euler = (Vector(at) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    area((-4.5, -4.8, 6.5), 3.2, 760 * key, (1, .90, .74)); area((0, -1.2, 8), 7, 190 * key, (1, .95, .88), sy=.9)
    area((4.8, 5.0, 3.2), 3.0, 1500, rim); area((-5.5, 4.5, -1.5), 2.6, 260, rim); area((2.5, -6, -4), 5, 38, (.55, .70, 1))
    if accent: d = bpy.data.lights.new('p', 'POINT'); d.energy = accent[1]; d.color = accent[0]; d.shadow_soft_size = .5; o = link(bpy.data.objects.new('p', d)); o.location = accent[2]; o['glowlight'] = 1


# ------------------------------------------------------------------ the shells, about 2.6 units long (the frame is 4 x 2.6)
def m_shell():
    b = brass(); lathe([(-1.28, 0), (-1.28, .47), (-1.17, .47), (-1.14, .41), (-1.07, .41), (-1.04, .455), (.02, .44), (.14, .37), (.24, .36), (.24, 0)], b, .03)
    lathe([(.20, 0), (.20, .375), (.34, .385), (.34, .36)] + ogive(.36, 1.05, .372, 2.0, 14, .13) + [(1.05, 0)], paint((.78, .085, .012), .26, .7, .6)); band(.30, .11, .41, copper()); lathe([(1.03, 0), (1.03, .15), (1.10, .15), (1.12, .10), (1.30, .035), (1.31, 0)], chrome(), .02); band(.55, .07, .374, paint((.95, .80, .55), .4), .01)
def m_heavy():
    g = paint((.055, .062, .075), .30, 1.0, .3, .6, rings=0); lathe([(-1.42, 0), (-1.42, .50), (-1.12, .67), (.30, .67), (.30, 0)], g, .05); band(-1.02, .13, .705, copper()); band(-.80, .13, .705, copper())
    band(-.34, .34, .685, paint((.92, .42, .015), .38, .9, .2, stripes=((.03, .03, .035), 9, 7)), .02); band(-.55, .05, .70, gun()); band(-.13, .05, .70, gun())
    lathe([(.28, 0), (.28, .69), (.40, .69), (.42, .66)] + ogive(.44, 1.22, .66, 2.2, 16, .22) + [(1.22, 0)], paint((.60, .028, .012), .24, .8, .7), .03); lathe([(1.20, 0), (1.20, .26), (1.30, .26), (1.33, .17), (1.48, .08), (1.48, 0)], chrome(), .03)
    s = chrome(); [ball(.34, -.70 * math.cos(a), .70 * math.sin(a), .042, s) for a in ring(14, .2)]; lathe([(-1.50, 0), (-1.50, .30), (-1.40, .30), (-1.40, 0)], gun(), .03)
def m_dart():
    lathe([(-1.05, 0), (-1.05, .18), (.55, .21)] + ogive(.6, 1.42, .21, 1.5, 12, .012) + [(1.42, 0)], chrome(), .01); y = paint((.95, .56, .02), .28, .8, .5); d = gun()
    [turn(lathe([(-.50, .18), (-.56, .40), (-.18, .32), (.10, .32), (.42, .47), (.52, .45), (.52, .18)], y, .03), 0)]; band(-.04, .18, .35, d); band(.34, .07, .46, d)
    for a in ring(4, R(38)): blade([(-1.30, .10), (-1.24, .56), (-1.00, .56), (-.58, .16)], y, .05, a)
    lathe([(-1.10, 0), (-1.10, .17), (-1.00, .17), (-1.00, 0)], d, .02); lathe([(-1.13, 0), (-1.13, .10), (-1.09, .10), (-1.09, 0)], glow((1, .45, .08), 9), .01)
def m_canister(open_=False):
    y = paint((.90, .40, .02), .32, 1.0, .4); d = gun(); o = paint((.80, .10, .015), .28, .4, .6); lathe([(-1.02, 0), (-1.02, .56), (-.74, .62), (-.70, .60), (-.70, 0)], y, .04); lathe([(-.72, 0), (-.72, .36), (.52, .36), (.52, 0)], d, .01)
    for a in ring(8, R(8)): turn(box(-.10, 0, .56, 1.24, .13, .10, y, .02), a)
    for i, x in enumerate((-.47, -.09, .29)): [knob((x, .43 * math.sin(a), .43 * math.cos(a)), .175, o) for a in ring(8, R(8 + 22.5))]
    for x in (-.28, .10): band(x, .06, .60, d)
    band(-.70, .07, .64, d); band(.52, .07, .64, d)
    if open_: lathe([(.50, 0), (.50, .44), (.56, .44), (.56, 0)], glow((1, .42, .05), 9), .01)
    if not open_: lathe([(.50, 0), (.50, .62), (.62, .62)] + ogive(.64, 1.18, .60, 2.3, 12, .16) + [(1.18, 0)], y, .03); lathe([(1.16, 0), (1.16, .19), (1.28, .16), (1.28, 0)], d, .03)
    for a in ring(4, R(45)): blade([(-1.36, .46), (-1.36, .72), (-1.12, .72), (-.82, .50), (-1.0, .40)], d, .06, a)
def m_bomblet():
    o = paint((.88, .22, .015), .26, .8, .6); d = gun(); lathe([(-.42, 0), (-.42, .20)] + [(-.40 * math.cos(t), .40 * math.sin(t)) for t in np.linspace(.6, math.pi - .5, 16)] + [(.40, .15), (.40, 0)], o, .02); band(0, .12, .425, d); lathe([(.36, 0), (.36, .17), (.47, .14), (.47, 0)], chrome(), .02); lathe([(.45, 0), (.45, .10), (.52, .06), (.52, 0)], glow((1, .12, .03), 8), .02)
    lathe([(-.66, 0), (-.66, .13), (-.38, .20), (-.38, 0)], d, .02); [blade([(-.86, .06), (-.86, .34), (-.66, .34), (-.40, .16)], d, .05, a) for a in ring(4, R(45))]
def m_napalm():
    r = paint((.62, .030, .010), .28, 1.0, .6); d = gun(); lathe([(-1.10, 0), (-1.10, .30), (-1.0, .46), (-.86, .56), (-.56, .56), (-.56, 0)], r, .05); lathe([(.46, 0), (.46, .56), (.64, .56)] + ogive(.66, 1.22, .55, 2.1, 12, .15) + [(1.22, 0)], r, .04)
    lathe([(-.58, 0), (-.58, .44), (.48, .44), (.48, 0)], liquid((1, .10, .005), (1, .55, .06), 3.2), 0); g = glass_mat((1, .75, .5), .02, 1.2); [turn(box(-.05, 0, .52, 1.06, .09, .09, d, .02), a) for a in ring(6, R(14))]; [band(x, .10, .60, d) for x in (-.56, .46)]; band(-.05, .05, .555, d)
    lathe([(1.20, 0), (1.20, .19), (1.33, .13), (1.33, 0)], brass(), .03); band(.86, .07, .515, paint((.95, .75, .10), .35)); [blade([(-1.38, .30), (-1.38, .70), (-1.16, .70), (-.80, .52), (-1.0, .30)], d, .06, a) for a in ring(4, R(45))]
    lathe([(-1.28, 0), (-1.28, .22), (-1.08, .26), (-1.08, 0)], d, .03); lathe([(-1.31, 0), (-1.31, .15), (-1.27, .15), (-1.27, 0)], glow((1, .30, .03), 9), .01)
def ice_mat():
    m, k = new_mat('ice'); lw = k('ShaderNodeLayerWeight', {0: .35}); n = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeTexCoord'), 3), 'Scale': 2.5, 'Detail': 6.0}); c = k.mix((lw, 1), (.035, .30, .88), (.62, .92, 1)); c = k.mix(k.ramp(n, (.5, 0.0), (.72, .6)), c, (.9, .98, 1))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .07, 'IOR': 1.31, 'Transmission Weight': .35, 'Coat Weight': 1.0, 'Emission Color': (.02, .30, 1, 1), 'Emission Strength': .16, 'Normal': k('ShaderNodeBump', {'Strength': .15, 'Distance': .05, 'Height': n})})); return m
def m_ice():
    i = ice_mat(); s = paint((.42, .52, .62), .24, .8, .4, .7); crystal((-.1, 0, 0), (1, 0, 0), 1.45, .40, i, 3)
    for j, a in enumerate(ring(6, .3)): crystal((-.05, .20 * math.cos(a), .20 * math.sin(a)), (1, .42 * math.cos(a), .42 * math.sin(a)), .98 + .14 * (j % 2), .20, i, j + 5)
    lathe([(-1.02, 0), (-1.02, .30), (-.86, .42), (-.30, .46), (.02, .56), (.12, .56), (.12, .30), (.12, 0)], s, .03); band(-.62, .10, .47, glow((.12, .62, 1), 5)); band(-.28, .07, .50, gun()); [turn(box(-.02, 0, .56, .30, .10, .08, gun(), .02), a) for a in ring(8)]
    [blade([(-1.24, .20), (-1.24, .56), (-1.04, .56), (-.70, .42), (-.9, .2)], s, .06, a) for a in ring(4, R(45))]
def m_emp():
    c = copper(); d = gun(); s = chrome(); ball(0, 0, 0, .40, glow((.10, .42, 1), 5)); ball(0, 0, 0, .27, glow((.75, .92, 1), 14))
    for x in (-1, 1): lathe([(x * .44, 0), (x * .44, .40), (x * .54, .52), (x * .66, .52), (x * .78, .40), (x * .90, .22), (x * 1.02, .20), (x * 1.02, 0)], paint((.06, .13, .42), .26, .9, .5), .035); band(x * .60, .06, .545, s)
    [torus((x, 0, 0), (1, 0, 0), .46, .062, c) for x in (-.30, 0, .30)]; [turn(tube([(-.5, 0, .50), (-.25, 0, .60), (.25, 0, .60), (.5, 0, .50)], .050, d), a) for a in ring(4, R(40))]; lathe([(1.0, 0), (1.0, .10), (1.26, .06), (1.26, 0)], s, .02); lathe([(-1.10, 0), (-1.10, .24), (-1.0, .24), (-1.0, 0)], d, .02)
    b = glow((.55, .82, 1), 16); [bolt((.35 * u, .42 * math.cos(a), .42 * math.sin(a)), (.35 * u + .1, .64 * math.cos(a + .7), .64 * math.sin(a + .7)), b, i, .016, .35, 6) for i, (a, u) in enumerate(((3.4, -1), (2.2, 1), (4.4, .2)))]
def m_drill():
    o = paint((.90, .33, .012), .30, 1.0, .4); d = gun(); s = paint((.62, .64, .68), .20, .0, 0, 1.0, .9, rings=10); lathe([(-1.30, 0), (-1.30, .46), (-1.20, .54), (-.22, .54), (-.22, 0)], o, .04); band(-.98, .16, .565, paint((.95, .62, .02), .35, .9, .2, stripes=((.03, .03, .03), 9, 0)))
    [turn(box(-.58, 0, .54, .34, .09, .05, d, .015), a) for a in ring(12)]; lathe([(-.24, 0), (-.24, .60), (-.10, .64), (.02, .62), (.02, 0)], d, .035); L = 1.40; N = 260; T = 3.2
    lathe([(0, 0), (0, .50), (L * .5, .27), (L - .02, .02), (L, 0)], s, .01)
    bm = bmesh.new(); rows = []  # the cutting thread: a wedge that winds along the cone
    for i in range(N):
        t = i / (N - 1); a = t * T * tau; r = .52 * (1 - t) + .01; x = L * t; w = .10 * (1 - t) + .02; h = .17 * (1 - t) ** .8 + .015; rows.append([bm.verts.new((x + dx, (r + dr) * math.cos(a), (r + dr) * math.sin(a))) for dx, dr in ((-w, -.05), (.02, h), (.05, h), (w, -.05))])
    for a, b in zip(rows, rows[1:]): [bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j])) for j in range(4)]
    bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1]); smooth(mesh('thread', bm, s), 30); lathe([(-1.40, 0), (-1.40, .30), (-1.28, .36), (-1.28, 0)], d, .03); lathe([(-1.43, 0), (-1.43, .20), (-1.39, .20), (-1.39, 0)], glow((1, .42, .06), 7), .01)
def m_bounce():
    t = paint((.010, .46, .33), .42, .0, .15, 0, .6); d = gun(); s = chrome(); g = glow((.30, 1, .62), 6); ball(0, 0, 0, .60, g)
    for a in ring(8, .2):  # rubber segments with a glowing gap between them
        bm = bmesh.new(); n = 14; w = tau / 16 * .80; G = [[bm.verts.new((.72 * math.cos(p) if abs(math.cos(p)) < .999 else .72, .72 * math.sin(p) * math.cos(a + q), .72 * math.sin(p) * math.sin(a + q))) for q in np.linspace(-w, w, 9)] for p in np.linspace(.42, math.pi - .42, 26)]
        [bm.faces.new((G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1])) for i in range(25) for j in range(8)]; o = mesh('seg', bm, t); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .14; q.offset = -1; b = o.modifiers.new('b', 'BEVEL'); b.width = .03; b.segments = 3
    band(0, .20, .755, d, .04); [ball(0, .755 * math.cos(a), .755 * math.sin(a), .05, s) for a in ring(12)]; [lathe([(x * .54, 0), (x * .54, .36), (x * .70, .34), (x * .78, .22), (x * .78, 0)], s, .04) for x in (-1, 1)]; [lathe([(x * .77, 0), (x * .77, .12), (x * .81, .12), (x * .81, 0)], g, .01) for x in (-1, 1)]
def swirl_mat(p=5.0):
    """Accretion disk: bright and white inside, violet strands outside, thins out at the edge."""
    m, k = new_mat('glow'); P = (k('ShaderNodeTexCoord'), 3); z = k('ShaderNodeSeparateXYZ', {0: P}); r = k('ShaderNodeVectorMath', {0: P}, operation='LENGTH'); a = k.math('ARCTAN2', (z, 1), (z, 0)); ph = k.math('ADD', a, k.math('MULTIPLY', (r, 1), 3.4))
    n = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeCombineXYZ', {0: k.math('MULTIPLY', k.math('COSINE', ph), .9), 1: k.math('MULTIPLY', k.math('SINE', ph), .9), 2: k.math('MULTIPLY', (r, 1), 6.5)}), 'Scale': 1.7, 'Detail': 6.0, 'Roughness': .6})
    f = k('ShaderNodeMapRange', {0: (r, 1), 1: .52, 2: 1.28, 3: 1.0, 4: 0.0}); s = k.math('MULTIPLY', f, k.ramp(n, (.34, .12), (.62, 1.0))); c = k.ramp(f, (0.0, (.22, .015, .9)), (.55, (.62, .08, 1)), (.92, (1, .62, .95)))
    finish(k, k('ShaderNodeMixShader', {0: k.ramp(s, (.02, 0.0), (.40, 1.0)), 1: k('ShaderNodeBsdfTransparent'), 2: k('ShaderNodeEmission', {'Color': c, 'Strength': k.math('MULTIPLY', k.math('ADD', s, .25), soft(p) * 1.25)})})); return m
def diskmesh(r0, r1, mat, warp=.05):
    bm = bmesh.new(); n = 120; g = [[bm.verts.new((r * math.cos(a), r * math.sin(a), warp * math.sin(a * 2 + r * 3))) for a in ring(n)] for r in np.linspace(r0, r1, 16)]; [bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][(j + 1) % n], g[i][(j + 1) % n])) for i in range(15) for j in range(n)]; return mesh('disk', bm, mat)
def horizon():
    m, k = new_mat('hole'); lw = k('ShaderNodeLayerWeight', {0: .25}); finish(k, k('ShaderNodeEmission', {'Color': (.45, .08, 1, 1), 'Strength': k.math('MULTIPLY', k.ramp((lw, 1), (.62, 0.0), (1.0, 1.0)), 5.0)})); return m
def m_void():
    ball(0, 0, 0, .46, horizon()); o = diskmesh(.50, 1.05, swirl_mat(6)); o.rotation_euler = (R(24), R(-12), 0); d = paint((.07, .045, .13), .24, 1.0, .5, .7); s = chrome()
    for x in (-1, 1):
        lathe([(x * .98, 0), (x * .98, .30), (x * 1.10, .34), (x * 1.22, .24), (x * 1.32, .10), (x * 1.32, 0)], d, .03); band(x * 1.06, .05, .36, glow((.60, .12, 1), 7), .01)
        for a in ring(3, R(90) if x > 0 else R(30)): turn(tube([(x * 1.02, 0, .26), (x * .90, 0, .50), (x * .62, 0, .66), (x * .30, 0, .70)], .065, d), a); turn(ball(x * .30, 0, .70, .075, s), a)
def m_nuke():
    g = paint((.15, .19, .045), .36, 1.0, .3); y = paint((.95, .62, .015), .28, .9, .5); d = gun(); lathe([(-1.24, 0), (-1.24, .42), (-1.05, .56), (-.75, .74), (-.35, .82), (.38, .82), (.38, 0)], g, .10); lathe([(.36, 0), (.36, .845), (.50, .845), (.52, .81)] + ogive(.54, 1.34, .81, 2.2, 18, .20) + [(1.34, 0)], y, .03)
    band(.44, .07, .865, d); band(-.42, .06, .835, d); lathe([(1.32, 0), (1.32, .23), (1.44, .19), (1.44, 0)], d, .03); [ball(.44, -.87 * math.cos(a), .87 * math.sin(a), .038, chrome()) for a in ring(18)]
    disc(-.02, .832, .40, y, R(18)); trefoil(-.02, .842, .33, paint((.02, .02, .022), .4, .3), R(18))
    for a in ring(4, R(45)): blade([(-1.72, .30), (-1.72, .84), (-1.30, .84), (-.92, .66), (-1.1, .3)], g, .07, a)
    lathe([(-1.72, .80), (-1.72, .87), (-1.36, .87), (-1.36, .80)], y, .015, closed=True); lathe([(-1.5, 0), (-1.5, .28), (-1.2, .42), (-1.2, 0)], d, .03)
def m_flare():
    r = paint((.72, .018, .05), .28, .8, .6); w = paint((.86, .84, .80), .34, .8, .4); d = gun(); lathe([(-1.05, 0), (-1.05, .38), (.55, .38), (.55, 0)], w, .04); [band(x, .24, .388, r, .01) for x in (-.78, -.22, .32)]; lathe([(-1.20, 0), (-1.20, .30), (-1.12, .42), (-1.0, .42), (-1.0, 0)], d, .03); lathe([(.52, 0), (.52, .43), (.68, .43), (.74, .36), (.74, 0)], d, .03)
    lathe([(.72, 0), (.72, .26), (.92, .26)] + [(.92 + .26 * math.sin(t), .26 * math.cos(t)) for t in np.linspace(0, 1.5, 9)], glow((1, .06, .05), 6), 0); [turn(tube([(.72, 0, .33), (1.02, 0, .32), (1.20, 0, .14), (1.24, 0, 0)], .035, chrome()), a) for a in ring(4, R(45))]
    [blade([(-1.34, .25), (-1.34, .62), (-1.12, .62), (-.86, .38), (-1.0, .2)], d, .055, a) for a in ring(4, R(45))]
def m_bomb():
    g = paint((.085, .13, .055), .34, 1.0, .35); y = paint((.95, .60, .015), .3, .7); d = gun(); lathe([(-1.05, 0), (-1.05, .17), (-.80, .30), (-.42, .46), (-.05, .50), (.30, .49)] + ogive(.34, 1.10, .485, 2.0, 14, .12) + [(1.10, 0)], g, .05); band(.30, .10, .498, y, .01); band(.46, .05, .485, y, .01); lathe([(1.08, 0), (1.08, .14), (1.24, .08), (1.24, 0)], brass(), .02)
    [blade([(-1.38, .06), (-1.38, .54), (-1.10, .54), (-.72, .30), (-.9, .1)], g, .055, a) for a in ring(4, R(45))]; lathe([(-1.38, .50), (-1.38, .565), (-1.14, .565), (-1.14, .50)], g, .012, closed=True); [turn(torus((x, 0, .50), (0, 1, 0), .06, .02, d), 0) for x in (-.2, .1)]
def m_spark():
    y = paint((.95, .62, .02), .26, .9, .5); d = gun(); s = chrome(); lathe([(-1.10, 0), (-1.10, .34), (-.96, .43), (-.40, .43), (-.34, .36), (-.34, 0)], d, .035); band(-.72, .16, .45, y, .02); lathe([(-.36, 0), (-.36, .20), (.62, .20), (.62, 0)], glow((.12, .42, 1), 6), 0)
    [torus((x, 0, 0), (1, 0, 0), .29 - i * .012, .058, copper()) for i, x in enumerate((-.22, -.03, .16, .35, .52))]; lathe([(.58, 0), (.58, .30), (.70, .34), (.80, .30), (.80, 0)], d, .03); [turn(tube([(.74, 0, .27), (.95, 0, .34), (1.16, 0, .28), (1.30, 0, .15)], .045, s), a) for a in ring(3, R(90))]; ball(1.10, 0, 0, .15, glow((.45, .75, 1), 12))
    b = glow((.40, .70, 1), 14); [bolt((-.3, .30 * math.cos(a), .30 * math.sin(a)), (.85, .42 * math.cos(a + .5), .42 * math.sin(a + .5)), b, i + 3, .020, .30, 9) for i, a in enumerate((3.5, 2.3, 4.6))]; [blade([(-1.30, .25), (-1.30, .60), (-1.10, .60), (-.82, .42), (-1.0, .2)], y, .055, a) for a in ring(4, R(45))]
def m_gas():
    d = gun(); s = paint((.52, .55, .50), .28, .8, .2, .8); lathe([(-1.06, 0), (-1.06, .44), (-.94, .54), (-.70, .54), (-.70, 0)], s, .04); lathe([(-.72, 0), (-.72, .43), (.42, .43), (.52, .30), (.52, 0)], liquid((.05, .42, .01), (.50, 1, .06), 2.2, 2.6), .05); rng = random.Random(4); b = glow((.80, 1, .35), 5)
    for i in range(16): a = rng.uniform(2.0, 4.4); ball(rng.uniform(-.6, .35), .435 * math.cos(a), .435 * math.sin(a), rng.uniform(.025, .07), b)
    [turn(box(-.12, 0, .50, 1.22, .10, .10, d, .025), a) for a in ring(5, R(20))]; band(-.70, .09, .57, d); lathe([(.44, .40), (.44, .56), (.58, .56), (.74, .34), (.74, .20), (.60, .20)], s, .035, closed=True); lathe([(.70, 0), (.70, .24), (.92, .24), (.96, .32), (1.08, .32), (1.12, .22), (1.12, 0)], d, .025); lathe([(1.10, 0), (1.10, .12), (1.22, .10), (1.22, 0)], brass(), .02); band(.20, .06, .555, paint((.85, .80, .05), .3))
    [blade([(-1.28, .30), (-1.28, .66), (-1.08, .66), (-.84, .52), (-1.0, .3)], d, .055, a) for a in ring(4, R(45))]
def m_beacon():
    ob = paint((.030, .022, .035), .16, .9, .8, .3); g = brass(); f = glow((1, .24, .015), 8); h = liquid((1, .10, .005), (1, .60, .10), 6, 3)
    crystal((-.30, 0, 0), (1, 0, 0), 1.65, .30, h, 4)
    for i, a in enumerate(ring(4, R(45))): blade([(-1.10, .16), (-.78, .56), (.05, .60), (.90, .10), (.62, .12), (-.10, .33), (-.60, .30)], ob, .15, a, .035); turn(prism('rune', [(-.62, .42), (-.55, .48), (.02, .505), (.22, .40), (.02, .44)], -.082, .082, f, 0), a)
    band(-.48, .14, .38, g); lathe([(-1.10, 0), (-1.10, .20), (-.95, .30), (-.40, .32), (-.40, 0)], ob, .04); band(-.82, .06, .325, f); lathe([(-1.30, 0), (-1.30, .10), (-1.08, .18), (-1.08, 0)], g, .03)
def m_meteor(p=11): lump((0, 0, 0), .92, lava(p), 5, (1.12, 1, .96), .20)
def m_fly():
    """The jet glider that carries the tank."""
    r = paint((.70, .035, .015), .24, .8, .7); w = paint((.80, .82, .84), .26, .8, .5); d = gun(); hull([(-1.45, .02, .10, .09), (-1.30, .02, .17, .14), (-.6, .03, .21, .19), (.2, .03, .20, .18), (.9, 0, .13, .11), (1.55, -.05, .02, .02)], w); hull([(-.10, .17, .04, .03), (.12, .19, .12, .11), (.40, .17, .11, .09), (.72, .10, .03, .03)], glass('canopy', (.03, .12, .20)))
    for s in (-1, 1):
        wing([(.62, .12), (-.85, .12), (-1.18, 1.75), (-.80, 1.75)], s, -.02, .30, .075, r); wing([(-1.0, .70), (-1.10, .70), (-1.20, 1.75), (-1.12, 1.75)], s, .03, .30, .08, w); wing([(.10, .62), (-.93, .62), (-.99, .84), (-.02, .84)], s, .075, .045, .075, w); wing([(-1.02, .10), (-1.42, .10), (-1.62, .62), (-1.42, .62)], s, .04, .1, .05, r)
        lathe([(-1.02, 0), (-1.02, .13), (-.90, .165), (-.20, .165), (-.05, .13), (-.05, 0)], d, .02).location = (.12, s * .46, -.10); lathe([(-1.05, 0), (-1.05, .10), (-1.0, .10), (-1.0, 0)], glow((.35, .72, 1), 12), .01).location = (.12, s * .46, -.10); band(-.12, .05, .172, w).location = (.12, s * .46, -.10)
    prism('tail', [(-.80, .15), (-1.42, .74), (-1.62, .74), (-1.42, .10)], -.035, .035, r, .02); prism('tailtop', [(-1.33, .64), (-1.42, .755), (-1.64, .755), (-1.60, .64)], -.042, .042, w, .015)
def hull(secs, mat, n=40, p=2.6):
    """A smooth body: (x, centre z, half width, half height) slices with a slightly squared section."""
    X = [s[0] for s in secs]; xs = np.linspace(X[0], X[-1], 60); bm = bmesh.new(); S = []; t = np.linspace(0, 1, 60)
    def sp(v):  # monotone cubic, so that the skin neither dents nor bulges between slices
        h = np.diff(X); d = np.diff(v) / h; m = np.concatenate([[d[0]], [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(d, d[1:])], [d[-1]]]); i = np.clip(np.searchsorted(X, xs, 'right') - 1, 0, len(h) - 1); u = (xs - np.array(X)[i]) / h[i]; v = np.array(v); return v[i] * (2 * u**3 - 3 * u**2 + 1) + h[i] * m[i] * (u**3 - 2 * u**2 + u) + v[i + 1] * (3 * u**2 - 2 * u**3) + h[i] * m[i + 1] * (u**3 - u**2)
    c, a, b = (sp([s[j] for s in secs]) for j in (1, 2, 3)); rows = [[bm.verts.new((x, max(q, .002) * math.copysign(abs(math.cos(i / n * tau)) ** (2 / p), math.cos(i / n * tau)), z + max(h, .002) * math.copysign(abs(math.sin(i / n * tau)) ** (2 / p), math.sin(i / n * tau)))) for i in range(n)] for x, z, q, h in zip(xs, c, a, b)]
    for u, v in zip(rows, rows[1:]): [bm.faces.new((u[i], u[(i + 1) % n], v[(i + 1) % n], v[i])) for i in range(n)]
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); return smooth(mesh('hull', bm, mat), 50)
def wing(pts, s, z, dihedral, t, mat, bevel=.025):
    """Four corners (x, y); s mirrors it; dihedral lifts the tip."""
    bm = bmesh.new(); lo = min(p[1] for p in pts); hi = max(p[1] for p in pts); v = [[bm.verts.new((x, s * y, z + dihedral * (y - lo) / (hi - lo) + o * (1 if y == lo else .6))) for x, y in pts] for o in (-t / 2, t / 2)]; bm.faces.new(v[0]); bm.faces.new(v[1][::-1]); [bm.faces.new((v[0][i], v[0][(i + 1) % 4], v[1][(i + 1) % 4], v[1][i])) for i in range(4)]; return mesh('wing', bm, mat, bevel, 3)


# name: (model, roll, nose up, nose to camera, size)
SHELLS = dict(shell=(m_shell, 0, 0, 14, .98), heavy=(m_heavy, 0, 0, 14, 1.0), dart=(m_dart, 0, 0, 12, 1.0), canister=(m_canister, 0, 0, 16, 1.0), bomblet=(m_bomblet, 0, 0, 20, 1.05), napalm=(m_napalm, 0, 0, 16, 1.0), ice=(m_ice, 0, 0, 12, 1.02), emp=(m_emp, 0, 0, 16, 1.0), drill=(m_drill, 0, 0, 12, 1.0),
    bounce=(m_bounce, 0, 0, 38, 1.05), void=(m_void, 0, 0, 14, 1.0), nuke=(m_nuke, 0, 0, 14, 1.0), flare=(m_flare, 0, 0, 14, .96), bomb=(m_bomb, 0, 0, 14, .96), spark=(m_spark, 0, 0, 14, .96), gas=(m_gas, 0, 0, 16, 1.0), beacon=(m_beacon, 12, 0, 14, 1.0), meteor=(m_meteor, 0, 0, 0, 1.0), fly=(m_fly, 0, 0, 0, 1.10))
def shell(n):
    f, rx, ry, rz, s = SHELLS[n]; f(); pose(rx, ry, rz, s); lights()
    if n == 'fly': camera(-.0, .10, 4, 2.6, 80, 24, 24)
    else: camera(-.14 if n == 'nuke' else 0, 0, 4, 2.6, 80, 0, 0)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shell_icons.py')).read())


def render(name, fn):
    s = reset(SPP); s.render.image_settings.color_depth = '16'; s.cycles.max_bounces = 7; s.cycles.transparent_max_bounces = 16; s.cycles.volume_step_rate = 2; s.cycles.volume_max_steps = 128; s.view_settings.view_transform = 'Khronos PBR Neutral' if 'Khronos PBR Neutral' in VT else 'Standard'
    fn(); s.render.resolution_percentage = round(100 * SCALE); shot(f'{OUT}/{name}.png')
    for o in s.objects:
        if o.type == 'LIGHT' and not o.get('glowlight'): o.hide_render = True
        if o.type == 'LIGHT' and o.get('glowlight'): o.hide_render = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; s.cycles.samples = max(8, SPP // 4); s.view_settings.view_transform = 'Standard'; shot(f'{OUT}/{name}.g.png')


if __name__ == '__main__':
    reset(1); VT = []
    for v in ('Khronos PBR Neutral', 'AgX', 'Filmic'):
        try: bpy.context.scene.view_settings.view_transform = v; VT.append(v)
        except TypeError: pass
    allp = {**{f'shell-{n}': (lambda n=n: shell(n)) for n in SHELLS}, **{f'gear-{n}': f for n, f in GEAR.items()}, **{f'icon-{n}': f for n, f in ICONS.items()}}
    names = [n for n in allp if n.startswith(WHAT[:-1] + '-')] if WHAT in ('shells', 'icons') else [n for n in allp if n.startswith('gear-')] if WHAT == 'gear' else WHAT.split(',')
    import time; print(VT)
    for n in names: 
        t = time.time()
        try: render(n, allp[n]); print('##', n, round(time.time() - t, 1), flush=True)
        except Exception: import traceback; print('!!', n); traceback.print_exc()
