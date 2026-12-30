"""The twelve tanks. Everything is modelled here from plates, wheels and links; pictures are rendered in layers for the battle and whole for the menus.

  python tanks.py OUT battle [TYPE,...]     hull, turret, barrel (black and grey paint) and four track frames
  python tanks.py OUT hero [TYPE,...]       3/4 front view with a baked soft shadow
  python tanks.py OUT all [TYPE,...]        both of the above (about 12 minutes on 4 cores)
  python tanks.py OUT look [TYPE,...] [battle|hero|both] [size]   quick painted preview

Other scripts: `import tanks; tanks.build('TITAN')` puts the whole tank at the origin of the current scene, facing +x (1 unit = 10 game px)."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

YAW, PITCH = 0, 4     # a true side view: the battle is a 2D game
PIVOT = 2.15          # barrel axis
PPU = 120 / PIVOT     # picture px per unit: the axis lands 24 game px (120 picture px) above the ground line
COLORS = {'RANGER': '6f8a38', 'TITAN': '7c858f', 'FALCON': 'd39a35', 'PHANTOM': '5f4b94', 'THUNDER': '3a74b8', 'INFERNO': 'b5382a', 'VIPER': '4f9a2f', 'MAMMOTH': '8a6a45', 'GLACIER': '8fb9cf', 'SABER': '74142a', 'PHOENIX': 'e0702a', 'OVERLORD': '2f333d'}
def lin(h): return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))
CREAM = (.78, .72, .58); YELLOW = (.80, .38, .02); ORANGE = (.85, .16, .01)


# ------------------------------------------------------------------ materials
def paintwork(name, col, dirt=1.0, wear=1.0, bands=(), flames=False, camo=0, rough=.42, tone=1.0, local=False):
    """Armour paint: sun-bleached tops, chipped edges, grime in the seams, rain streaks and mud low down. `bands` are painted
    stripes (nx, ny, nz, d, half width, colour, zmin, zmax): the plane distance decides, so a stripe runs on over every plate."""
    m, k = new_mat(name); geo = k('ShaderNodeNewGeometry'); P = (k('ShaderNodeTexCoord'), 3) if local else (geo, 0); xyz = k('ShaderNodeSeparateXYZ', {0: P}); N = k('ShaderNodeSeparateXYZ', {0: (geo, 1)})
    M = k.math; col = tuple(c * tone for c in col); mul = lambda c, f: tuple(min(1, v * f) for v in c)
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 1.3, 'Detail': 6.0, 'Roughness': .6}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 7.0, 'Detail': 6.0, 'Roughness': .68}); g = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 34.0, 'Detail': 3.0}); sc = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 2: (.3, .5, .2), 3: (1.2, 9, 16)}), 'Scale': 2.2, 'Detail': 3.0})
    base = k.mix(k.ramp(n, (.3, 0.), (.7, 1.)), mul(col, .80), mul(col, 1.10))
    if camo:  # two darker tones of the player's own colour in hard-edged patches
        for i, (q, t) in enumerate(((.53, .36), (.60, .11))):
            w = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 1: (3.1 + i * 4.7, i * 2.3, 1.7), 3: (.75, .5, 1.15)}), 'Scale': 1.05, 'Detail': 1.2, 'Roughness': .4}); base = k.mix(k.ramp(w, (q, 0.), (q + .012, 1.)), base, mul(col, t))
    for nx, ny, nz, d, hw, c, z0, z1 in bands:
        dist = M('ABSOLUTE', M('SUBTRACT', M('ADD', M('ADD', M('MULTIPLY', (xyz, 0), nx), M('MULTIPLY', (xyz, 1), ny)), M('MULTIPLY', (xyz, 2), nz)), d))
        on = M('MULTIPLY', M('LESS_THAN', dist, hw), M('MULTIPLY', M('GREATER_THAN', (xyz, 2), z0), M('LESS_THAN', (xyz, 2), z1)))
        base = k.mix(M('MULTIPLY', on, k.ramp(f, (.36, .35), (.46, .95))), base, c if len(c) == 3 else c[:3])
    if flames:  # licks of fire painted from the nose backwards
        w = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (.55, .2, 2.6)}), 'Scale': 1.7, 'Detail': 1.5}); q = M('ADD', M('MULTIPLY', (xyz, 0), .30), M('MULTIPLY', M('SUBTRACT', w, .5), 3.4))
        lo = M('LESS_THAN', (xyz, 2), 1.92)
        for a, c in ((.62, (.55, .05, .004)), (.80, ORANGE), (1.02, YELLOW)): base = k.mix(M('MULTIPLY', M('MULTIPLY', M('GREATER_THAN', q, a), lo), .92), base, c)
    base = k.mix(k('ShaderNodeMapRange', {0: (N, 2), 1: .55, 2: 1.0, 3: 0.0, 4: .30}), base, k.mix(1.0, base, (1.45, 1.42, 1.35), 'MULTIPLY'))
    # grime where plates meet, streaks below edges
    ao = k('ShaderNodeAmbientOcclusion', {'Distance': .22}, samples=6); base = k.mix(k.math('MULTIPLY', k.ramp((ao, 1), (.30, 1.), (.92, 0.)), .80), base, (.028, .022, .017))
    st = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (7, 7, .5)}), 'Scale': 1.6, 'Detail': 4.0}); up = k('ShaderNodeMapRange', {0: (N, 2), 1: .6, 2: .2, 3: 0.0, 4: .55})
    base = k.mix(M('MULTIPLY', up, k.ramp(st, (.47, 0.), (.66, 1.))), base, k.mix(1.0, base, (.42, .36, .30), 'MULTIPLY'))
    # edges: first the paint gets light and thin, then bare steel shows
    bev = k('ShaderNodeBevel', {'Radius': .055}, samples=6); dot = k('ShaderNodeVectorMath', {0: bev, 1: (geo, 1)}, operation='DOT_PRODUCT'); e = k.ramp((dot, 1), (.86, 1.), (.985, 0.))
    base = k.mix(M('MULTIPLY', e, .55 * wear), base, k.mix(1.0, base, (1.9, 1.9, 1.85), 'MULTIPLY'))
    base = k.mix(M('MULTIPLY', k.ramp(sc, (.64, 0.), (.68, 1.)), .5 * wear), base, k.mix(1.0, base, (1.7, 1.7, 1.65), 'MULTIPLY'))  # long rub marks
    chip = M('MULTIPLY', M('MULTIPLY', e, k.ramp(f, (.47, 0.), (.53, 1.))), wear); spot = M('MULTIPLY', k.ramp(f, (.68, 0.), (.695, 1.)), .8 * wear); bare = M('MAXIMUM', chip, spot)
    base = k.mix(bare, base, (.30, .285, .265))
    ro = k('ShaderNodeMapRange', {0: f, 1: .3, 2: .7, 3: rough - .10, 4: rough + .16})
    if dirt:
        d = M('MULTIPLY', M('MULTIPLY', k('ShaderNodeMapRange', {0: (xyz, 2), 1: 1.65, 2: .35, 3: 0.0, 4: 1.0}), k.ramp(f, (.32, .30), (.60, 1.))), .85 * dirt)
        base = k.mix(d, base, k.mix(n, (.10, .070, .043), (.17, .125, .082))); ro = k('ShaderNodeMix', {0: d, 2: ro, 3: .92})
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (base, 2), 'Metallic': M('MULTIPLY', bare, .8), 'Roughness': ro, 'Specular IOR Level': .36, 'Normal': k('ShaderNodeBump', {'Strength': .16, 'Distance': .02, 'Height': k.math('ADD', g, k.math('MULTIPLY', bare, -.8))})}); finish(k, b); return m


def steelwork(name, col, rough=.36, metallic=.9, wear=1.0, mud=0.0, grain=1.0):
    """Bare or blackened steel: shiny worn edges, oil in the corners, optional mud."""
    m, k = new_mat(name); geo = k('ShaderNodeNewGeometry'); P = (k('ShaderNodeTexCoord'), 3); M = k.math
    f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 6.0, 'Detail': 6.0, 'Roughness': .66}); g = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 30.0, 'Detail': 3.0})
    base = k.mix(k.ramp(f, (.35, 0.), (.65, 1.)), tuple(c * .72 for c in col), tuple(c * 1.18 for c in col))
    ao = k('ShaderNodeAmbientOcclusion', {'Distance': .16}, samples=4); base = k.mix(M('MULTIPLY', k.ramp((ao, 1), (.2, 1.), (.8, 0.)), .7), base, (.012, .010, .008))
    bev = k('ShaderNodeBevel', {'Radius': .045}, samples=4); dot = k('ShaderNodeVectorMath', {0: bev, 1: (geo, 1)}, operation='DOT_PRODUCT'); e = M('MULTIPLY', k.ramp((dot, 1), (.88, 1.), (.985, 0.)), .75 * wear); base = k.mix(e, base, (.52, .50, .47)); ro = k('ShaderNodeMapRange', {0: f, 1: .3, 2: .7, 3: max(.08, rough - .1), 4: rough + .16}); mt = metallic
    if mud: d = M('MULTIPLY', k.ramp(f, (.44, 0.), (.60, 1.)), mud); base = k.mix(d, base, (.17, .12, .078)); ro = k('ShaderNodeMix', {0: d, 2: ro, 3: .95}); mt = k('ShaderNodeMix', {0: d, 2: metallic, 3: 0.0})
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (base, 2), 'Metallic': mt, 'Roughness': ro, 'Normal': k('ShaderNodeBump', {'Strength': .16 * grain, 'Distance': .02, 'Height': g})})); return m


def decal(name, col):
    m, k = new_mat(name); f = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 9.0, 'Detail': 6.0, 'Roughness': .7})
    finish(k, k('ShaderNodeMixShader', {0: k.ramp(f, (.37, 0.), (.42, 1.)), 1: k('ShaderNodeBsdfTransparent'), 2: k('ShaderNodeBsdfPrincipled', {'Base Color': (*col, 1), 'Roughness': .55})})); return m


def hazard(name, a=(.72, .40, .02), b=(.02, .02, .02), pitch=2.6):
    m, k = new_mat(name); s = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)}); f = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeNewGeometry'), 0), 'Scale': 6.0, 'Detail': 6.0})
    w = k.math('GREATER_THAN', k.math('FRACT', k.math('MULTIPLY', k.math('ADD', k.math('ADD', (s, 0), (s, 1)), (s, 2)), pitch)), .5); c = k.mix(w, a, b)
    c = k.mix(k.ramp(f, (.56, 0.), (.62, .85)), c, (.20, .17, .14)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .55})); return m


def burnt(name):
    """Muzzle steel that has been red hot: straw, brown and blue temper colours along the barrel."""
    m, k = new_mat(name); s = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 3)}); f = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeTexCoord'), 3), 'Scale': 3.0, 'Detail': 5.0})
    t = k.math('ADD', k('ShaderNodeMapRange', {0: (s, 2), 1: -.6, 2: .5}), k.math('MULTIPLY', k.math('SUBTRACT', f, .5), .5)); c = k.ramp(t, (.0, (.16, .15, .14)), (.35, (.38, .22, .08)), (.6, (.22, .07, .10)), (.8, (.07, .09, .20)), (1., (.05, .045, .045)))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Metallic': 1.0, 'Roughness': .34})); return m


BANDS = {
    'RANGER': [(1, 0, 0, -1.52, .09, CREAM, 1.95, 3.2)],
    'FALCON': [(0, 1, 0, -.42, .13, (.80, .78, .72), 1.3, 3.2), (0, 1, 0, -.18, .05, (.80, .78, .72), 1.3, 3.2)],
    'THUNDER': [(1, 0, -.6, .55, .16, YELLOW, .5, 1.36), (1, 0, -.6, .24, .06, YELLOW, .5, 1.36)],
    'TITAN': [], 'PHANTOM': [], 'INFERNO': [], 'VIPER': [], 'MAMMOTH': [(1, 0, 0, -1.9, .10, CREAM, 2.2, 3.5)], 'GLACIER': [(1, 0, -.5, -.9, .12, (.75, .85, .92), .5, 1.5)], 'SABER': [], 'PHOENIX': [], 'OVERLORD': []}


class Kit:
    def __init__(s, name, paint):
        if isinstance(paint, bpy.types.Material): s.paint = s.paint2 = s.bpaint = s.skirt = paint
        else:
            dark = .36 if name == 'PHANTOM' else .74; o = dict(rough=.36 if name == 'PHANTOM' else .46, tone=dark, wear=.7 if name == 'PHANTOM' else 1.0)
            s.paint = paintwork('paint', paint, bands=BANDS[name], flames=name == 'INFERNO', camo=name == 'RANGER', **o)
            s.paint2 = paintwork('paint2', paint, **{**o, 'tone': dark * .36}); s.skirt = paintwork('skirt', paint, bands=BANDS[name], flames=name == 'INFERNO', **{**o, 'tone': .30}); s.bpaint = paintwork('bpaint', paint, dirt=0, local=True, **o)
        s.core = steelwork('core', (.022, .021, .020), .6, .3, wear=.3); s.dark = steelwork('dark', (.055, .057, .062), .42, .7); s.steel = steelwork('steel', (.36, .35, .33), .30, 1)
        s.gun = steelwork('gun', (.115, .12, .13), .30, 1); s.link = steelwork('link', (.105, .098, .092), .48, .85, mud=.50, wear=.8); s.wheel = steelwork('wheel', (.085, .083, .078), .55, .3, mud=.42, wear=.8)
        s.rubber = steelwork('rubber', (.020, .019, .018), .72, 0, wear=.12, mud=.45); s.brass = steelwork('brass', (.72, .42, .13), .26, 1, wear=.4); s.copper = steelwork('copper', (.80, .32, .14), .25, 1, wear=.4)
        s.white = steelwork('ceramic', (.66, .64, .58), .28, 0, wear=.0); s.canvas = metal('canvas', (.20, .155, .085), .92, 0, bump=.7, scale=2.5); s.canvas2 = metal('canvas2', (.075, .085, .05), .92, 0, bump=.7, scale=2.5); s.leather = metal('strap', (.05, .03, .018), .7, 0, bump=.3, scale=4)
        s.glass = glass('glass', (.03, .10, .14)); s.amber = glass('amber', (.55, .17, .02)); s.lamp = emit('lamp', (1, .86, .6), 3.2); s.red = emit('red', (1, .05, .02), 2.2); s.num = decal('num', CREAM); s.haz = hazard('haz'); s.burnt = burnt('burnt'); s.redp = steelwork('redp', (.36, .025, .015), .45, 0, wear=.5)


# ------------------------------------------------------------------ plates
def V(*a): return Vector(a)
def slab(pts, t, mat, gap=.0, bevel=.028, seg=2):
    """A flat plate from a 3D outline, pushed out along its normal; `gap` leaves a real seam to its neighbours."""
    p = [Vector(q) for q in pts]; p = [q for i, q in enumerate(p) if (q - p[i - 1]).length > 1e-3]; n = Vector()
    for i in range(len(p)): n += p[i].cross(p[(i + 1) % len(p)])
    n.normalize()
    if gap:
        o = []
        for i, q in enumerate(p):
            a = (p[i - 1] - q).normalized(); b = (p[(i + 1) % len(p)] - q).normalized(); s = max(.35, a.cross(b).length); o.append(q + (a + b) * gap / s)
        p = o
    bm = bmesh.new(); lo = [bm.verts.new(q - n * .02) for q in p]; hi = [bm.verts.new(q + n * t) for q in p]; k = len(p)
    for i in range(k): bm.faces.new((lo[i], lo[(i + 1) % k], hi[(i + 1) % k], hi[i]))
    bm.faces.new(lo[::-1]); bm.faces.new(hi); return mesh('slab', bm, mat, bevel, seg)


def ring(z, x0, x1, w, cb=.1, cf=.1):
    """One horizontal section. A corner cut is one number or (along x, along y)."""
    bx, by = cb if isinstance(cb, tuple) else (cb, cb); fx, fy = cf if isinstance(cf, tuple) else (cf, cf)
    return [V(x0 + bx, -w, z), V(x1 - fx, -w, z), V(x1, -w + fy, z), V(x1, w - fy, z), V(x1 - fx, w, z), V(x0 + bx, w, z), V(x0, w - by, z), V(x0, -w + by, z)]


class Quad:
    """A face of an armour body; at(u, v) is a frame lying on it: x along the edge, z outward."""
    def __init__(s, a, b, c, d, t): s.p = (a, b, c, d); s.t = t
    def pt(s, u, v): a, b, c, d = s.p; return (a.lerp(b, u)).lerp(d.lerp(c, u), v)
    def at(s, u, v, lift=0.0, spin=0.0):
        x = (s.pt(min(1, u + .01), v) - s.pt(max(0, u - .01), v)).normalized(); y = (s.pt(u, min(1, v + .01)) - s.pt(u, max(0, v - .01))).normalized(); z = x.cross(y).normalized(); y = z.cross(x)
        return Matrix.Translation(s.pt(u, v) + z * (s.t + lift)) @ Matrix((x, y, z)).transposed().to_4x4() @ Matrix.Rotation(R(spin), 4, 'Z')


SIDES = ('near', 'nose_n', 'front', 'nose_f', 'far', 'tail_f', 'rear', 'tail_n')
def clad(k, rings, mat, t=.07, gap=.022, cuts={}, top=1, bevel=.028, seg=2, bolts=(), core=None, skip=()):
    """Armour body: a dark core dressed with separate plates. cuts: side name -> number of plates; top: slices of the roof (0 = open)."""
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rings]
    for a, b in zip(vs, vs[1:]):
        for i in range(8): bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    bm.faces.new(vs[0][::-1]); bm.faces.new(vs[-1]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); mesh('core', bm, core or k.core, 0, smooth=False)
    out = {}
    for lv, (a, b) in enumerate(zip(rings, rings[1:])):
        for i, side in enumerate(SIDES):
            j = (i + 1) % 8; q = Quad(a[i], a[j], b[j], b[i], t); out[lv, side] = q
            if side in skip or (lv, side) in skip or (a[i] - a[j]).length + (b[i] - b[j]).length < .05: continue
            n = cuts.get((lv, side), cuts.get(side, 1))
            xs = (min(p.x for p in q.p), max(p.x for p in q.p))
            for c in range(n):
                u0, u1 = c / n, (c + 1) / n
                if side in ('near', 'far') and n > 1:  # seams stand upright however the edges lean
                    slab(clipx(list(q.p), xs[0] + (xs[1] - xs[0]) * u0, xs[0] + (xs[1] - xs[0]) * u1), t, mat, gap, bevel, seg)
                else: slab([q.pt(u0, 0), q.pt(u1, 0), q.pt(u1, 1), q.pt(u0, 1)], t, mat, gap, bevel, seg)
                if side in bolts:
                    du = .10 / max(.1, (q.pt(u1, .5) - q.pt(u0, .5)).length) * (u1 - u0); dv = min(.3, .10 / max(.1, (q.pt(.5, 1) - q.pt(.5, 0)).length))
                    for u in (u0 + du, u1 - du):
                        for v in (dv, 1 - dv): bolt(k, q.at(u, v))
    if top:
        r = rings[-1]; x0 = min(p.x for p in r); x1 = max(p.x for p in r)
        for c in range(top):
            a, b = x0 + (x1 - x0) * c / top, x0 + (x1 - x0) * (c + 1) / top; slab(clipx(r, a, b), t, mat, gap, bevel, seg)
    out['top'] = rings[-1][0].z + t; return out


def clipx(poly, a, b):
    """Part of a convex outline between two x values."""
    for lim, s in ((a, 1), (b, -1)):
        o = []
        for i, q in enumerate(poly):
            p = poly[i - 1]; pin, qin = (p.x - lim) * s >= -1e-6, (q.x - lim) * s >= -1e-6
            if pin != qin: o.append(p.lerp(q, (lim - p.x) / (q.x - p.x)))
            if qin: o.append(q)
        poly = o
    return poly


_shared = {}
def share(name, make):
    """Copies share one mesh, so thousands of links and bolts cost nothing."""
    key = (bpy.context.scene.as_pointer(), name)
    try: src = _shared[key]; src.data.name
    except (KeyError, ReferenceError): src = _shared[key] = make(); return src
    o = src.copy(); bpy.context.scene.collection.objects.link(o); return o
def put(ob, m): ob.matrix_world = m; return ob
def bolt(k, m, r=.034): put(share(f'bolt{r}', lambda: cyl((0, 0, -.02), (0, 0, .03), r, k.steel, n=6, bevel=.008)), m @ Matrix.Translation((0, 0, .015)))
def boltline(k, a, b, n, normal=(0, -1, 0), r=.034):
    q = Vector(normal).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for i in range(n): bolt(k, Matrix.Translation(Vector(a).lerp(Vector(b), i / max(1, n - 1))) @ q, r)
def inside(fn, m):
    """Runs fn, then moves everything it made by m."""
    before = set(bpy.data.objects); fn(); bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]
    for o in new: o.matrix_world = m @ o.matrix_world
    return new


FONT = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'  # Blender's own font stands in where it is missing
def number(txt, m, h, mat):
    """Painted numerals, narrow and leaning forward, cut through once like a stencil."""
    cu = bpy.data.curves.new('num', 'FONT'); cu.body = txt; cu.size = h * 1.38; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.shear = .12; cu.space_character = 1.06; cu.fill_mode = 'FRONT'
    if os.path.exists(FONT): cu.font = bpy.data.fonts.load(FONT, check_existing=True)
    o = bpy.data.objects.new('num', cu); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    me.transform(Matrix.Translation((0, 0, .006)) @ Matrix.Diagonal((.86, 1, 1, 1))); bm = bmesh.new(); bm.from_mesh(me); g = h * .035
    for s in (1, -1): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, s * g, 0), plane_no=(.18, 1, 0))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.calc_center_median().y + .18 * f.calc_center_median().x) < g], context='FACES'); bm.to_mesh(me); bm.free(); me.materials.clear(); ob = link(bpy.data.objects.new('num', me), mat); ob.visible_shadow = False; put(ob, m)


# ------------------------------------------------------------------ running gear
def belt(circles, sag):
    """Closed track path around the wheels (x, z, r), counter-clockwise seen from the left side, with a slack upper run."""
    P = sorted({(round(x + r * math.cos(a), 5), round(z + r * math.sin(a), 5)) for x, z, r in circles for a in (i / 72 * math.tau for i in range(72))})
    def half(pts):
        h = []
        for p in pts:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0: h.pop()
            h.append(p)
        return h[:-1]
    lo, up = half(P), half(P[::-1]); H = lo + up; o = []
    for i, p in enumerate(H):
        q = H[(i + 1) % len(H)]; d = math.dist(p, q); n = max(1, int(d / .05))
        for j in range(n):
            t = j / n; x, z = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
            if d > 1.2 and z > .8: z -= sag * abs(math.sin(t * math.pi * 3))
            o.append((x, z))
    return o


def track(k, phase, wheels, wr, idler, sprocket, w=.80, y=1.28, spokes=7, sag=.07, style='disc', pitch=.40):
    TH = .10; circles = [(wheels[0], wr + TH * 2, wr + TH), (wheels[-1], wr + TH * 2, wr + TH), (idler[0], idler[1], idler[2] + TH), (sprocket[0], sprocket[1], sprocket[2] + TH)]
    path = belt(circles, sag); L = [0]
    for a, b in zip(path, path[1:] + path[:1]): L.append(L[-1] + math.dist(a, b))
    n = round(L[-1] / pitch); pitch = L[-1] / n
    def at(s):
        s %= L[-1]; lo, hi = 0, len(path)
        while hi - lo > 1: mid = (lo + hi) // 2; lo, hi = (mid, hi) if L[mid] <= s else (lo, mid)
        a, b = path[lo], path[(lo + 1) % len(path)]; t = (s - L[lo]) / max(1e-6, L[lo + 1] - L[lo]); return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    def linkmesh():
        # +x along the path, -z outward (towards the ground on the lower run)
        obs = [box(0, 0, -.01, pitch * .80, w, .10, k.link, .025), box(0, 0, -.075, pitch * .34, w * .96, .10, k.link, .025), box(0, 0, .09, pitch * .30, .11, .20, k.link, .03)]
        obs += [box(pitch * .5, s * w * .36, .0, pitch * .42, w * .20, .13, k.link, .03) for s in (-1, 1)] + [box(.0, s * w * .485, -.02, pitch * .52, .07, .14, k.link, .02) for s in (-1, 1)]
        return join(obs)
    for i in range(n):
        s = (i - phase) * pitch; a, b = at(s - pitch * .45), at(s + pitch * .45); x, z = at(s); ang = math.atan2(b[1] - a[1], b[0] - a[0])
        for sy in (-1, 1): put(share(f'link{w}', linkmesh), Matrix.Translation((x, sy * y, z)) @ Matrix.Rotation(-ang, 4, 'Y'))
    f = -y - w / 2
    def wheelmesh(r, sp, teeth=0):
        def make():
            o = []
            for yy, front in ((-w * .27, True), (w * .20, False)):
                o.append(cyl((0, yy - .13, 0), (0, yy + .13, 0), r, k.rubber, n=48, bevel=.05)); o.append(cyl((0, yy - .145, 0), (0, yy + .145, 0), r * .83, k.wheel, n=48, bevel=.03))
                if front:
                    o.append(torus((0, yy - .14, 0), (0, 1, 0), r * .76, r * .07, k.wheel)); o.append(cyl((0, yy - .148, 0), (0, yy, 0), r * .68, k.core, n=40, bevel=.01)); o.append(cyl((0, yy - .17, 0), (0, yy, 0), r * .42, k.wheel, r2=r * .55, n=32, bevel=.03)); o.append(cyl((0, yy - .24, 0), (0, yy, 0), r * .24, k.dark, n=24, bevel=.03)); o.append(cyl((0, yy - .255, 0), (0, yy, 0), r * .11, k.steel, n=6, bevel=.01))
                    for j in range(sp):
                        t = j / sp * math.tau
                        if style == 'spoke': b = box(r * .54 * math.cos(t), yy - .10, r * .54 * math.sin(t), r * .40, .12, r * .17, k.wheel, .025); b.rotation_euler = (0, -t, 0); o.append(b)
                        else: b = box(r * .54 * math.cos(t), yy - .115, r * .54 * math.sin(t), r * .34, .09, r * .26, k.wheel, .03); b.rotation_euler = (0, -t, 0); o.append(b)
                        q = t + math.pi / sp; o.append(cyl((r * .335 * math.cos(t), yy - .20, r * .335 * math.sin(t)), (r * .335 * math.cos(t), yy, r * .335 * math.sin(t)), r * .05, k.steel, n=8, bevel=0))
            return join(o)
        return make
    def sprock(r, teeth):
        def make():
            o = []
            for yy in (-w * .30, w * .30):
                o.append(cyl((0, yy - .05, 0), (0, yy + .05, 0), r * .92, k.dark, n=48, bevel=.02))
                for j in range(teeth): t = j / teeth * math.tau; b = box(r * 1.0 * math.cos(t), yy, r * 1.0 * math.sin(t), .17, .09, .13, k.steel, .03); b.rotation_euler = (0, -t, 0); o.append(b)
            o += [cyl((0, -w * .30 - .10, 0), (0, w * .3, 0), r * .62, k.wheel, r2=r * .62, bevel=.04), cyl((0, -w * .30 - .20, 0), (0, 0, 0), r * .36, k.dark, bevel=.04), cyl((0, -w * .3 - .22, 0), (0, 0, 0), r * .14, k.steel, n=6, bevel=.01)]
            for j in range(teeth): t = j / teeth * math.tau; o.append(cyl((r * .76 * math.cos(t), -w * .3 - .075, r * .76 * math.sin(t)), (r * .76 * math.cos(t), 0, r * .76 * math.sin(t)), r * .05, k.steel, n=8, bevel=0))
            return join(o)
        return make
    turn = lambda r: phase * math.tau / spokes
    for x in wheels:
        for sy in (-1, 1): put(share(f'wheel{wr}', wheelmesh(wr, spokes)), Matrix.Translation((x, sy * y, wr + TH * 2)) @ Matrix.Rotation(turn(wr), 4, 'Y') @ Matrix.Scale(1, 4))
        arm = cyl((x, -y + w * .1, wr + TH * 2), (x - .42, -y + w * .1, wr + TH * 2 + .30), .09, k.dark, bevel=.02); cyl((x - .42, -y - .02, wr + TH * 2 + .30), (x - .42, -.7, wr + TH * 2 + .30), .13, k.dark)
        cyl((x - .30, -y - .02, wr + TH * 2 + .62), (x - .08, -y - .02, wr + TH * 2 + .12), .055, k.steel)
    for sy in (-1, 1): put(share(f'idler{idler[2]}', wheelmesh(idler[2], spokes)), Matrix.Translation((idler[0], sy * y, idler[1])) @ Matrix.Rotation(turn(0), 4, 'Y'))
    teeth = max(8, round(math.tau * (sprocket[2] + TH) / pitch))
    for sy in (-1, 1): put(share(f'spr{sprocket[2]}', sprock(sprocket[2], teeth)), Matrix.Translation((sprocket[0], sy * y, sprocket[1])) @ Matrix.Rotation(phase * math.tau / teeth, 4, 'Y'))
    top = max(p[1] for p in path)
    for i in range(1, len(wheels) - 1, 2): cyl((wheels[i] + .3, -y - .1, top - TH - .17), (wheels[i] + .3, -.7, top - TH - .17), .13, k.dark)
    box((wheels[0] + wheels[-1]) / 2, 0, .82, wheels[-1] - wheels[0] + 1.0, 1.62, .62, k.core, .05)


def join(obs):
    """Bakes modifiers and joins into one object, so copies share one mesh."""
    dg = bpy.context.evaluated_depsgraph_get(); bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); bm = bmesh.new(); mats = []
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); m = o.data.materials[0]
        if m not in mats: mats.append(m)
        me.transform(o.matrix_world); idx = mats.index(m); s = len(bm.faces); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        for f in bm.faces[s:]: f.material_index = idx
        bpy.data.meshes.remove(me); bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('joined'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=R(35)); ob = bpy.data.objects.new('joined', me); bpy.context.scene.collection.objects.link(ob)
    for m in mats: me.materials.append(m)
    return ob


# ------------------------------------------------------------------ fittings
def hatch(k, x, y, z, r, open_=False):
    cyl((x, y, z), (x, y, z + .13), r, k.paint2, bevel=.03); cyl((x, y, z + .10), (x, y, z + .20), r * .80, k.paint, bevel=.04); torus((x, y, z + .215), (0, 0, 1), r * .30, .025, k.steel)
    box(x - r * .82, y, z + .17, .16, r * .7, .10, k.dark, .02)
    for j in range(7): t = R(-120 + j * 40); b = box(x + r * .92 * math.cos(t), y + r * .92 * math.sin(t), z + .15, .11, .20, .12, k.dark, .02); b.rotation_euler = (0, 0, t); g = box(x + (r * .92 + .055) * math.cos(t), y + (r * .92 + .055) * math.sin(t), z + .165, .012, .15, .06, k.glass, 0); g.rotation_euler = (0, 0, t)
def lamp(k, x, y, z, guard=True):
    cyl((x - .20, y, z), (x, y, z), .14, k.dark, r2=.18, bevel=.02); torus((x, y, z), (1, 0, 0), .17, .025, k.steel); ball(x - .03, y, z, .145, k.lamp, (.35, 1, 1))
    if guard: tube([(x - .15, y - .25, z - .18), (x + .12, y - .25, z + .02), (x + .08, y - .22, z + .24), (x + .08, y + .22, z + .24), (x + .12, y + .25, z + .02), (x - .15, y + .25, z - .18)], .022, k.dark)
def hook(k, x, y, z): box(x - .04, y, z, .12, .26, .24, k.dark, .03); o = torus((x + .10, y, z - .02), (0, 1, 0), .11, .038, k.steel); return o
def rail(k, pts, r=.028): tube(pts, r, k.dark)
def antenna(k, x, y, z, h=1.6):
    cyl((x, y, z), (x, y, z + .10), .10, k.dark, bevel=.02); cyl((x, y, z + .1), (x, y, z + .34), .055, k.dark, r2=.035); tube([(x - q * q * .34, y, z + .3 + q * (h - .3)) for q in (i / 10 for i in range(11))], .017, k.dark); ball(x - .34, y, z + h, .035, k.dark)
def mgun(k, x, y, z, heavy=1.0):
    cyl((x, y, z - .02), (x, y, z + .20), .09, k.dark, bevel=.02); box(x, y, z + .24, .22, .26, .10, k.dark, .02); box(x + .05, y, z + .34, .62, .15, .17, k.gun, .03); cyl((x + .33, y, z + .35), (x + 1.02 * heavy, y, z + .35), .036, k.gun, n=16, bevel=0); cyl((x + .33, y, z + .35), (x + .70 * heavy, y, z + .35), .062, k.dark, n=16, bevel=.01); cyl((x + 1.0 * heavy, y, z + .35), (x + 1.14 * heavy, y, z + .35), .055, k.gun, n=16, bevel=.01)
    box(x + .02, y - .19, z + .31, .30, .20, .24, k.canvas2, .03); [slab([(x + .22 - abs(q) * .3, y + q - .10, z + .16), (x + .22 - abs(q) * .3, y + q + .10, z + .16), (x + .16 - abs(q) * .3, y + q + .09, z + .50), (x + .16 - abs(q) * .3, y + q - .09, z + .50)], .03, k.paint2) for q in (-.20, .20)]
def smokes(k, x, y, z, n=4, d=.21):
    box(x + (n - 1) * d / 2, y + .04, z - .02, n * d + .06, .06, .16, k.dark, .02)
    for i in range(n): cyl((x + i * d - .03, y, z - .03), (x + i * d + .09, y - .21, z + .17), .085, k.dark, n=20, bevel=.015); cyl((x + i * d + .085, y - .20, z + .16), (x + i * d + .10, y - .225, z + .185), .066, k.redp, n=16, bevel=.01)
def louvres(k, x0, x1, y0, y1, z, n):
    box((x0 + x1) / 2, (y0 + y1) / 2, z, x1 - x0 + .12, y1 - y0 + .12, .07, k.paint2, .03); box((x0 + x1) / 2, (y0 + y1) / 2, z + .03, x1 - x0, y1 - y0, .05, k.core, .01)
    for i in range(n): box(x0 + (i + .5) * (x1 - x0) / n, (y0 + y1) / 2, z + .065, (x1 - x0) / n * .72, y1 - y0, .025, k.dark, .008, (0, 24, 0))
def exhaust(k, x, y, z, r=.15): cyl((x + .35, y, z), (x - .22, y, z + .04), r, k.burnt, bevel=.02); cyl((x - .18, y, z + .04), (x - .40, y, z + .10), r * .82, k.dark, bevel=.02); cyl((x - .39, y, z + .098), (x - .405, y, z + .102), r * .64, k.core, bevel=0); torus((x + .1, y, z + .02), (1, 0, 0), r * 1.03, .022, k.steel)
def cable(k, pts, r=.035, mat=None): tube(pts, r, mat or k.steel)
def bend(a, b, sag, n=12): a, b = Vector(a), Vector(b); return [tuple(a.lerp(b, i / n) - V(0, 0, sag * math.sin(i / n * math.pi))) for i in range(n + 1)]
def jerry(k, x, y, z, mat): box(x, y, z + .24, .16, .36, .48, mat, .045); box(x, y, z + .50, .06, .22, .05, k.dark, .015); box(x + .085, y, z + .24, .012, .24, .30, k.dark, .01); box(x, y, z + .22, .19, .39, .035, k.leather, .01)
def roll(k, a, b, r, mat):
    cyl(a, b, r, mat, n=24, bevel=.05); a, b = Vector(a), Vector(b)
    for t in (.2, .8): p = a.lerp(b, t); torus(p, b - a, r * 1.02, .024, k.leather)
def crate(k, x, y, z, sx, sy, sz, mat=None): box(x, y, z + sz / 2, sx, sy, sz, mat or k.paint, .035); box(x, y, z + sz * .74, sx + .02, sy + .02, .025, k.core, .0); box(x, y - sy / 2 - .012, z + sz * .72, .08, .03, .13, k.steel, .01)
def periscope(k, x, y, z): box(x, y, z + .06, .18, .24, .14, k.dark, .025); box(x + .092, y, z + .075, .012, .17, .07, k.glass, 0)
def optic(k, x, y, z, s=1.0):
    cyl((x, y, z), (x, y, z + .16 * s), .20 * s, k.dark, bevel=.02); box(x + .02, y, z + .33 * s, .36 * s, .40 * s, .32 * s, k.paint, .04); box(x + .205 * s, y - .07 * s, z + .35 * s, .02, .18 * s, .18 * s, k.glass, .01); cyl((x + .19 * s, y + .11 * s, z + .33 * s), (x + .22 * s, y + .11 * s, z + .33 * s), .055 * s, k.amber, n=20, bevel=0); box(x + .08 * s, y, z + .50 * s, .34 * s, .44 * s, .03, k.dark, .01)
def tools(k, x, y, z): cyl((x, y, z), (x + 1.05, y, z), .032, k.canvas, n=12); slab([(x + 1.02, y - .02, z - .11), (x + 1.36, y - .02, z - .08), (x + 1.36, y - .02, z + .08), (x + 1.02, y - .02, z + .11)], .03, k.steel); [box(x + q, y, z, .05, .09, .11, k.dark, .01) for q in (.2, .8)]
def skirt(k, xs, z0, z1, y=-1.76, t=.09, mat=None, cut=.10, bolts=True, lean=.0, both=True):
    """Side plates hung over the track; xs are the seams."""
    for a, b in zip(xs, xs[1:]):
        for s in ((1, -1) if both else (1,)):
            p = [(a, y * s, z1), (a, (y + lean) * s, z0 + cut), (a + cut, (y + lean) * s, z0), (b - cut, (y + lean) * s, z0), (b, (y + lean) * s, z0 + cut), (b, y * s, z1)]
            if s < 0: p = p[::-1]
            slab(p, t, mat or k.paint, .02)
        if bolts:
            for x in (a + .13, b - .13): bolt(k, Matrix.Translation((x, y - t - .004, z1 - .13)) @ Matrix.Rotation(R(90), 4, 'X'), .04)


def handle(k, m, w=.26): inside(lambda: tube([(-w / 2, 0, 0), (-w / 2, 0, .07), (w / 2, 0, .07), (w / 2, 0, 0)], .018, k.dark), m)
def vent(k, m, w=.42, h=.17, n=5):
    def f(): box(0, 0, .0, w + .07, h + .07, .05, k.paint2, .015); box(0, 0, .018, w, h, .03, k.core, 0); [box(-w / 2 + (i + .5) * w / n, 0, .035, w / n * .45, h, .025, k.dark, .006, (0, 28, 0)) for i in range(n)]
    inside(f, m)
def spares(k, m, n=4, d=.24):
    def f():
        for i in range(n): x = (i - (n - 1) / 2) * d; box(x, 0, .05, d * .80, .44, .08, k.link, .02); box(x, 0, .10, d * .34, .42, .07, k.link, .02); [box(x + d * .5, y, .05, d * .4, .10, .10, k.link, .02) for y in (-.15, .15)]
        box(0, 0, .13, n * d + .1, .045, .02, k.dark, .005)
    inside(f, m)


# ------------------------------------------------------------------ RANGER: the all-rounder, a modern main battle tank
def ranger(k, part, phase=0):
    if part == 'track': track(k, phase, [-1.95, -1.0, -.05, .9, 1.85], .43, (2.62, .86, .33), (-2.68, .86, .33)); return
    if part == 'hull':
        clad(k, [ring(.55, -2.6, 2.3, .84, .05, .05), ring(1.0, -2.95, 2.95, .84, .05, .05), ring(1.34, -3.0, 3.12, .84, .05, .05)], k.paint2, cuts={'front': 1})
        h = clad(k, [ring(1.38, -3.05, 3.10, 1.70, .10, .12), ring(1.52, -3.10, 3.18, 1.72, .10, .12), ring(1.80, -3.02, 1.62, 1.62, .08, .06)], k.paint, cuts={(0, 'near'): 6, (1, 'near'): 5, (1, 'front'): 2, 'far': 2}, top=3)
        skirt(k, [2.72, 1.92], .62, 1.42, y=-1.80, t=.14) if False else None
        skirt(k, [-2.55, -1.62, -.69, .24], .82, 1.42); skirt(k, [.24, 1.24, 2.24], .74, 1.44, y=-1.78, t=.17, cut=.16)
        boltline(k, (-2.9, -1.80, 1.46), (2.7, -1.80, 1.46), 14)
        for y in (-1.22, 1.22): lamp(k, 2.86, y, 1.72); hook(k, 3.17, y * .52, 1.16)
        for i in range(4): put(box(0, 0, 0, .62, .30, .07, k.paint, .02), h[1, 'front'].at(.14 + i * .24, .42, .02, 90))  # bolt-on glacis blocks
        [bolt(k, h[1, 'front'].at(.14 + i * .24, v, .055)) for i in range(4) for v in (.26, .58)]
        tube([tuple(h[1, 'front'].at(u, .86 - .10 * math.sin(u * 3.14), .05).translation) for u in (i / 10 for i in range(1, 10))], .04, k.steel)
        periscope(k, 1.42, -.5, 1.85); periscope(k, 1.42, -.2, 1.85); louvres(k, -2.85, -1.75, -1.15, 1.15, 1.88, 7)
        n = h[1, 'near']; vent(k, n.at(.10, .48, .0)); vent(k, n.at(.24, .48, .0)); handle(k, n.at(.48, .5)); handle(k, n.at(.64, .5)); cable(k, bend((-.2, -1.74, 1.72), (1.9, -1.76, 1.66), .05), .032); torus((-.24, -1.75, 1.73), (0, 1, 0), .07, .025, k.steel); torus((1.95, -1.77, 1.67), (0, 1, 0), .07, .025, k.steel)
        crate(k, .95, -1.52, 1.84, .60, .26, .24); tools(k, -.95, -1.52, 1.94); jerry(k, -3.02, -1.28, 1.62, k.paint2); exhaust(k, -2.75, -1.45, 1.98); roll(k, (-2.4, -1.45, 1.98), (-1.5, -1.45, 1.98), .12, k.canvas)
        for s in (-1, 1): slab([(-3.12, s * 1.66, .95), (-3.12, s * .92, .95), (-3.12, s * .92, 1.5), (-3.12, s * 1.66, 1.5)][::-1 if s > 0 else 1], .04, k.rubber); slab([(3.06, s * 1.66, 1.02), (3.06, s * .92, 1.02), (3.1, s * .92, 1.4), (3.1, s * 1.66, 1.4)][::1 if s > 0 else -1], .04, k.rubber)
    if part == 'turret':
        cyl((0, 0, 1.84), (0, 0, 1.96), 1.18, k.core, bevel=.02)
        t = clad(k, [ring(1.94, -1.55, 1.55, 1.12, .3, (1.0, .62)), ring(2.22, -1.95, 1.98, 1.42, .35, (1.35, .98)), ring(2.74, -1.80, .82, 1.12, .3, (.95, .66))], k.paint, t=.09, cuts={'near': 2, 'far': 1, 'nose_n': 2, (0, 'near'): 2}, top=2, bolts=('near',))
        number('07', t[1, 'near'].at(.34, .50, .008), .44, k.num)
        spares(k, t[1, 'nose_n'].at(.42, .46), 3); handle(k, t[1, 'near'].at(.10, .75)); vent(k, t[1, 'tail_n'].at(.5, .5), .26, .2, 4)
        box(1.32, 0, 2.12, .62, .74, .58, k.paint2, .07); cyl((1.45, .52, 2.42), (1.72, .52, 2.42), .05, k.gun)
        z = t['top']; hatch(k, -.55, -.42, z, .40); hatch(k, -.62, .52, z, .34); mgun(k, -.10, .52, z + .12); optic(k, .28, -.40, z, .92); smokes(k, -.02, -1.40, 2.42, 4)
        # bustle rack with the crew's things
        for zz in (2.14, 2.40, 2.64): rail(k, [(-1.9, -1.10, zz), (-2.62, -1.02, zz), (-2.62, 1.02, zz), (-1.9, 1.10, zz)], .026)
        [rail(k, [(-2.62, y, 2.12), (-2.62, y, 2.66)], .022) for y in (-1.0, -.5, 0, .5, 1.0)]; [rail(k, [(x, -1.06, 2.12), (x, -1.06, 2.66)], .022) for x in (-2.25,)]
        box(-2.27, 0, 2.13, .62, 1.95, .04, k.dark, .01); crate(k, -2.24, -.62, 2.16, .52, .62, .40, k.canvas2); roll(k, (-2.26, -.2, 2.36), (-2.26, .85, 2.36), .22, k.canvas); roll(k, (-2.26, -.9, 2.68), (-2.26, .3, 2.68), .13, k.canvas)
        antenna(k, -1.55, -.82, z, 1.55); antenna(k, -1.55, .85, z, 1.35); cyl((-1.05, .1, z), (-1.05, .1, z + .34), .03, k.dark); box(-1.05, .1, z + .38, .10, .16, .08, k.dark, .02)
    if part == 'barrel':
        cyl((0, -.42, 0), (0, .42, 0), .46, k.bpaint, bevel=.05); cyl((.2, 0, 0), (1.62, 0, 0), .27, k.bpaint, r2=.215, bevel=.04); cyl((1.5, 0, 0), (2.42, 0, 0), .165, k.gun, r2=.155); cyl((2.05, 0, 0), (2.58, 0, 0), .235, k.bpaint, bevel=.06); [torus((x, 0, 0), (1, 0, 0), .238, .022, k.dark) for x in (2.12, 2.5)]
        cyl((2.5, 0, 0), (3.62, 0, 0), .15, k.gun, r2=.135); cyl((3.56, 0, 0), (3.98, 0, 0), .205, k.gun, bevel=.04); [box(x, 0, 0, .09, .50, .22, k.core, .02) for x in (3.68, 3.85)]; cyl((3.97, 0, 0), (3.99, 0, 0), .10, k.core, bevel=0); [torus((x, 0, 0), (1, 0, 0), .22, .02, k.dark) for x in (.95, 1.3)]


# ------------------------------------------------------------------ TITAN: a moving fortress
def titan(k, part, phase=0):
    if part == 'track': track(k, phase, [-2.55, -1.72, -.89, -.06, .77, 1.60, 2.43], .39, (3.04, .92, .34), (-3.14, .92, .36), w=.98, y=1.32, spokes=6, style='spoke', pitch=.46); return
    if part == 'hull':
        clad(k, [ring(.5, -2.9, 2.7, .84, .05, .05), ring(1.05, -3.3, 3.35, .84, .05, .05), ring(1.4, -3.4, 3.5, .84, .05, .05)], k.paint2)
        h = clad(k, [ring(1.40, -3.55, 3.42, 1.86, .16, .22), ring(1.62, -3.60, 3.56, 1.90, .16, .24), ring(1.98, -3.42, 2.05, 1.74, .14, .12)], k.paint, t=.11, cuts={(0, 'near'): 5, (1, 'near'): 4, (1, 'front'): 3, 'far': 2}, top=3, bolts=('front',), gap=.03)
        # two layers of side armour with air between them
        skirt(k, [-3.1, -1.95, -.80, .35, 1.50, 2.65], .72, 1.52, y=-1.90, t=.08, mat=k.paint2, bolts=False, cut=.05); 
        for a in (-3.0, -1.55, -.10, 1.35):
            for s in (-1, 1): slab([(a, s * 2.03, 1.56), (a, s * 2.03, .92), (a + .16, s * 2.03, .76), (a + 1.22, s * 2.03, .76), (a + 1.38, s * 2.03, .92), (a + 1.38, s * 2.03, 1.56)][::-1 if s > 0 else 1], .15, k.paint, .02, .04)
            for x, z in ((a + .17, 1.42), (a + 1.21, 1.42), (a + .22, .92), (a + 1.16, .92)): bolt(k, Matrix.Translation((x, -2.19, z)) @ Matrix.Rotation(R(90), 4, 'X'), .062)
        for a in (-1.55, 1.35): slab([(a + .42, -2.185, .82), (a + .96, -2.185, .82), (a + .96, -2.185, 1.02), (a + .42, -2.185, 1.02)], .006, k.haz)
        # ram blade
        def blade():
            for s in (-1, 1): slab([(3.62, s * .06, .62), (3.38, s * 1.95, .62), (3.30, s * 1.95, 1.52), (3.66, s * .06, 1.52)][::-1 if s < 0 else 1], .14, k.paint, .02, .05); slab([(3.70, s * .10, .66), (3.48, s * 1.88, .66), (3.44, s * 1.88, .84), (3.72, s * .10, .84)][::-1 if s < 0 else 1], .10, k.haz, 0, .02)
            for i in range(7): y = -1.68 + i * .56; b = box(3.72 - abs(y) * .125, y, .62, .34, .22, .26, k.steel, .05); b.rotation_euler = (0, R(-20), 0)
            hook(k, 3.66, -.6, 1.30); hook(k, 3.66, .6, 1.30)
        inside(blade, Matrix.Translation((.30, 0, 0)))
        for y in (-1.45, 1.45): lamp(k, 3.22, y, 1.92); box(3.0, y * .98, 1.78, .5, .4, .2, k.paint2, .04)
        for i in range(3): put(box(0, 0, 0, .74, .86, .13, k.paint, .04), h[1, 'front'].at(.19 + i * .31, .50, .05, 90)); [bolt(k, h[1, 'front'].at(.19 + i * .31 + du, v, .12), .045) for du in (-.09, .09) for v in (.27, .73)]
        louvres(k, -3.25, -2.25, -1.25, 1.25, 2.12, 6); [exhaust(k, -3.25, y, 2.30, .19) for y in (-1.52, -1.10)]; crate(k, .1, -1.70, 2.09, .85, .30, .30); crate(k, -.95, -1.70, 2.09, .80, .30, .24, k.canvas2)
        n = h[1, 'near']; spares(k, n.at(.60, .5), 5, .25); vent(k, n.at(.08, .5), .5, .2, 6); vent(k, n.at(.22, .5), .5, .2, 6); handle(k, n.at(.40, .5), .34)
        cable(k, bend((1.0, -1.78, 2.14), (2.9, -1.80, 1.80), .05), .05)
    if part == 'turret':
        cyl((0, 0, 1.98), (0, 0, 2.14), 1.42, k.core, bevel=.02)
        t = clad(k, [ring(2.10, -1.85, 1.35, 1.36, .4, .45), ring(2.34, -2.25, 1.62, 1.58, .5, .5), ring(3.02, -2.12, 1.32, 1.44, .45, .45), ring(3.24, -1.80, .95, 1.14, .35, .4)], k.paint, t=.11, gap=.03, cuts={(1, 'near'): 2}, top=2, bolts=('nose_n',))
        for i in range(3):  # spaced slabs on the turret side
            a = -1.62 + i * .92; slab([(a, -1.80, 2.32), (a + .84, -1.80, 2.32), (a + .84, -1.70, 3.02), (a, -1.70, 3.02)], .15, k.paint, .0, .045); [bolt(k, Matrix.Translation((x, -1.95 + (z - 2.32) * .14, z)) @ Matrix.Rotation(R(90), 4, 'X'), .058) for x in (a + .13, a + .71) for z in (2.46, 2.88)]; cyl((a + .42, -1.5, 2.7), (a + .42, -1.76, 2.7), .10, k.dark)
        number('03', Matrix.Translation((-.28, -1.918, 2.67)) @ Matrix.Rotation(R(82), 4, 'X'), .46, k.num)
        box(1.62, 0, 2.24, .62, 1.62, .98, k.paint, .10); box(1.72, 0, 2.26, .62, 1.12, .72, k.paint2, .08); [bolt(k, Matrix.Translation((1.94, y, z)) @ Matrix.Rotation(R(90), 4, 'Y'), .055) for y in (-.68, .68) for z in (1.92, 2.58)]
        z = t['top']; hatch(k, -.75, -.52, z, .46); hatch(k, -.75, .60, z, .38); optic(k, .42, -.55, z, 1.05); smokes(k, 1.02, -1.42, 2.86, 3, .22)
        box(.05, .42, z + .20, .55, .55, .36, k.paint, .06); [cyl((.3, y, z + .24), (1.32, y, z + .24), .055, k.gun, n=16, bevel=.01) for y in (.32, .52)]; [cyl((.3, y, z + .24), (.75, y, z + .24), .085, k.dark, n=16, bevel=.01) for y in (.32, .52)]
        crate(k, -2.52, 0, 2.30, .46, 2.1, .55, k.paint2); roll(k, (-2.52, -1.0, 3.00), (-2.52, .9, 3.00), .19, k.canvas); [rail(k, [(-2.30, y, 2.86), (-2.80, y, 2.86), (-2.80, y, 2.28)], .035) for y in (-.95, 0, .95)]; antenna(k, -1.75, .8, z, 1.35); antenna(k, -1.75, -.85, z, 1.15)
    if part == 'barrel':
        cyl((0, -.6, 0), (0, .6, 0), .62, k.bpaint, bevel=.06); cyl((.3, 0, 0), (1.85, 0, 0), .46, k.bpaint, r2=.40, bevel=.05); [torus((x, 0, 0), (1, 0, 0), .44, .035, k.dark) for x in (1.02, 1.4)]; cyl((1.8, 0, 0), (2.62, 0, 0), .315, k.gun, r2=.30, bevel=.02); cyl((2.0, 0, 0), (2.3, 0, 0), .37, k.bpaint, bevel=.05)
        box(2.98, 0, 0, .84, .78, .78, k.gun, .13); [box(2.78 + i * .30, 0, 0, .15, .90, .44, k.core, .03) for i in range(2)]; [box(2.78 + i * .30, 0, 0, .15, .44, .84, k.core, .03) for i in range(2)]; cyl((3.38, 0, 0), (3.415, 0, 0), .235, k.core, bevel=0); torus((3.40, 0, 0), (1, 0, 0), .26, .04, k.steel)


# ------------------------------------------------------------------ FALCON: low, light, fast
def falcon(k, part, phase=0):
    if part == 'track': track(k, phase, [-1.78, -.58, .62, 1.82], .56, (2.72, .84, .34), (-2.66, .92, .34), w=.66, y=1.24, spokes=9, sag=.05, pitch=.36); return
    if part == 'hull':
        clad(k, [ring(.62, -2.5, 2.2, .84, .05, .05), ring(1.0, -2.8, 3.1, .84, .05, .1), ring(1.36, -2.9, 3.3, .84, .05, .1)], k.paint2)
        h = clad(k, [ring(1.40, -2.95, 3.42, 1.54, .2, (.7, .42)), ring(1.50, -3.05, 3.55, 1.58, .2, (.8, .5)), ring(1.74, -2.80, .95, 1.30, .2, (.3, .3))], k.paint, t=.055, cuts={(1, 'near'): 4, (0, 'near'): 3, (1, 'front'): 1}, top=3)
        for s in (-1, 1):  # blade fenders, swept tail fins, side pods
            slab([(-2.9, s * 1.62, 1.52), (2.4, s * 1.62, 1.50), (2.75, s * 1.60, 1.36), (1.6, s * 1.62, 1.22), (-2.5, s * 1.62, 1.26), (-3.1, s * 1.62, 1.42)][::1 if s > 0 else -1], .05, k.paint, 0, .02)
            slab([(-3.25, s * 1.44, 2.22), (-2.75, s * 1.44, 2.20), (-1.65, s * 1.44, 1.72), (-2.9, s * 1.44, 1.62)][::1 if s > 0 else -1], .05, k.paint, 0, .02); slab([(-3.25, s * 1.505, 2.20), (-2.95, s * 1.505, 2.195), (-2.60, s * 1.505, 1.98), (-3.13, s * 1.505, 1.98)][::1 if s > 0 else -1], .012, k.redp)
        prism('intake', [(-1.7, 1.55), (-.35, 1.55), (-.10, 1.98), (-1.45, 1.98)], -1.42, -1.02, k.paint, .04); slab([(-.28, -1.38, 1.60), (-.28, -1.06, 1.60), (-.10, -1.06, 1.92), (-.10, -1.38, 1.92)], .02, k.core); [box(-.17 + .0, -1.22, 1.66 + i * .08, .05, .30, .02, k.steel, 0) for i in range(4)]
        jet = emit('jet', (1, .32, .06), 3)
        for y in (-.62, .62): cyl((-2.4, y, 1.78), (-3.05, y, 1.80), .30, k.paint2, bevel=.04); cyl((-2.95, y, 1.80), (-3.32, y, 1.81), .27, k.burnt, r2=.22, bevel=.02); cyl((-3.25, y, 1.81), (-3.33, y, 1.81), .17, jet, bevel=0)
        louvres(k, -2.3, -1.6, -.9, .9, 1.80, 6); [slab([(2.75, s * 1.02, 1.62), (3.12, s * .74, 1.555), (3.10, s * .60, 1.59), (2.66, s * .84, 1.68)][::-1 if s < 0 else 1], .03, k.lamp, 0, .01) for s in (-1, 1)]; [hook(k, 3.32, y, 1.12) for y in (-.45, .45)]
        n = h[1, 'near']; vent(k, n.at(.14, .5), .5, .16, 6); [slab([tuple(n.at(u0, v, .004).translation) for u0, v in ((u, .2), (u + .035, .2), (u + .065, .8), (u + .03, .8))], .014, k.core, 0, .004) for u in (.64, .69, .74)]; handle(k, n.at(.45, .5))
        periscope(k, .95, -.45, 1.74); boltline(k, (-2.3, -1.665, 1.38), (2.1, -1.665, 1.38), 11, r=.028)
    if part == 'turret':
        cyl((0, 0, 1.76), (0, 0, 1.86), .92, k.core, bevel=.02)
        t = clad(k, [ring(1.84, -1.35, 1.45, .84, .25, (.9, .52)), ring(2.02, -1.95, 1.85, 1.06, .3, (1.5, .78)), ring(2.46, -1.30, .30, .66, .25, (.6, .36))], k.paint, t=.06, cuts={'near': 1}, top=1, gap=.02)
        number('21', t[1, 'near'].at(.30, .50, .006), .34, k.num); box(.98, 0, 2.10, .5, .52, .42, k.paint2, .06)
        for s in (-1, 1): slab([(-2.45, s * .92, 2.72), (-2.0, s * .92, 2.72), (-1.35, s * .92, 2.16), (-1.85, s * .92, 2.10)][::1 if s > 0 else -1], .05, k.paint2, 0, .015)
        prism('wing', [(-2.50, 2.70), (-1.92, 2.64), (-1.90, 2.70), (-2.48, 2.79)], -1.12, 1.12, k.paint, .02); z = t['top']; hatch(k, -.72, -.18, z, .32); optic(k, .02, -.28, z, .72); mgun(k, -.72, .46, z - .05, .8); smokes(k, -.30, -1.00, 2.16, 3, .19); antenna(k, -1.30, .3, 2.44, 1.5); antenna(k, -1.36, -.42, 2.40, 1.1)
    if part == 'barrel':
        cyl((0, -.3, 0), (0, .3, 0), .36, k.bpaint, bevel=.04); cyl((.2, 0, 0), (1.45, 0, 0), .20, k.bpaint, r2=.15, bevel=.03); cyl((1.4, 0, 0), (4.0, 0, 0), .098, k.gun, r2=.085); [cyl((1.55 + i * .17, 0, 0), (1.64 + i * .17, 0, 0), .145, k.dark, bevel=.02) for i in range(6)]
        cyl((2.75, 0, 0), (3.15, 0, 0), .135, k.bpaint, bevel=.03); cyl((3.95, 0, 0), (4.42, 0, 0), .14, k.gun, bevel=.03); [box(4.03 + i * .13, 0, 0, .06, .34, .14, k.core, .01) for i in range(3)]; tube([(.9, 0, -.24), (2.0, 0, -.21), (2.8, 0, -.15)], .035, k.dark)


# ------------------------------------------------------------------ PHANTOM: folded stealth plates and a few thin lights
def phantom(k, part, phase=0):
    glow = emit('glow', (.36, .07, 1), 2.4); B = dict(t=.05, gap=.016, bevel=.012, seg=1)
    def seam(*p, r=.022): tube(p, r, glow)
    if part == 'track': track(k, phase, [-1.95, -.98, 0, .98, 1.95], .40, (2.62, .78, .30), (-2.62, .78, .30), w=.74, y=1.20, spokes=6, pitch=.38); return
    if part == 'hull':
        clad(k, [ring(.42, -2.2, 2.2, .82, .1, .3), ring(.9, -2.9, 3.0, .82, .1, .3), ring(1.12, -3.0, 3.3, .82, .1, .3)], k.paint2, **B)
        h = clad(k, [ring(1.10, -3.10, 3.35, 1.60, (.5, .3), (1.5, 1.0)), ring(1.28, -3.35, 3.85, 1.82, (.7, .5), (1.9, 1.45)), ring(1.86, -2.35, 1.20, .98, (.4, .3), (.7, .62))], k.paint, cuts={(1, 'near'): 2}, top=2, **B)
        for s in (-1, 1):  # folded side curtains hide most of the track
            for a, b, c, d in ((-2.85, -1.50, .72, .56), (-1.50, -.05, .56, .72), (-.05, 1.35, .72, .56), (1.35, 2.35, .56, .92)):
                slab([(a, s * 1.78, 1.24), (b, s * 1.78, 1.24), (b, s * 1.66, d), (a, s * 1.66, c)][::1 if s < 0 else -1], .05, k.paint if a in (-2.85, -.05) else k.paint2, .016, .012, 1)
        seam((-3.0, -1.72, 1.235), (1.9, -1.875, 1.265), r=.026); seam((1.98, -1.86, 1.29), (3.86, -.40, 1.29), r=.03); seam((3.88, -.36, 1.29), (3.88, .36, 1.29), r=.03)
        p = h[1, 'front']; seam(tuple(p.at(.5, .15, .012).translation), tuple(p.at(.5, .9, .012).translation), r=.016)
        slab([(-2.5, -.62, 1.92), (-1.35, -.62, 1.92), (-1.35, .62, 1.92), (-2.35, .62, 1.92)], .03, k.core); [slab([(-2.25 + i * .22, -.60, 1.94), (-2.13 + i * .22, -.60, 2.00), (-2.13 + i * .22, .60, 2.00), (-2.25 + i * .22, .60, 1.94)], .02, k.dark, 0, .006) for i in range(5)]
        for s in (-1, 1): slab([(-3.05, s * 1.35, 1.52), (-2.45, s * 1.25, 1.62), (-2.75, s * 1.30, 2.18), (-3.30, s * 1.40, 2.10)][::1 if s > 0 else -1], .05, k.paint, 0, .012, 1)
        q = h[1, 'near']; put(box(0, 0, 0, .55, .14, .03, k.glass, .01), q.at(.80, .36, .01)); put(box(0, 0, 0, .34, .34, .02, k.paint2, .008), q.at(.22, .5, .005)); [bolt(k, q.at(u, .12), .024) for u in (.05, .2, .35, .5, .65, .8)]
        put(box(0, 0, 0, .10, .48, .02, k.lamp, .008), h[1, 'nose_n'].at(.70, .22, .01, 90))
    if part == 'turret':
        cyl((0, 0, 1.84), (0, 0, 1.96), .92, k.core, bevel=.02)
        t = clad(k, [ring(1.94, -1.45, 1.15, .86, (.5, .4), (.8, .5)), ring(2.12, -2.05, 1.75, 1.24, (.9, .7), (1.5, 1.0)), ring(2.72, -.95, -.05, .42, (.3, .2), (.4, .3))], k.paint, top=1, cuts={}, **B)
        q = t[1, 'nose_n']; put(box(0, 0, 0, .62, .10, .02, k.glass, .01), q.at(.5, .30, .01)); w = t[1, 'near']; seam(tuple(w.at(.0, .06, .012).translation), tuple(w.at(1., .06, .012).translation), r=.02); seam(tuple(q.at(.02, .06, .012).translation), tuple(q.at(.9, .06, .012).translation), r=.02)
        number('44', t[1, 'tail_n'].at(.5, .34, .006), .24, k.num) if False else number('9', w.at(.42, .42, .006), .30, k.num)
        for s in (-1, 1): slab([(-1.72, s * .62, 2.26), (-1.05, s * .55, 2.48), (-1.55, s * .74, 3.02), (-1.95, s * .80, 3.0)][::1 if s > 0 else -1], .04, k.paint, 0, .01, 1)
        box(.86, 0, 2.08, .60, .56, .34, k.paint2, .02); z = t['top']; slab([(-.85, -.26, z), (-.25, -.20, z), (-.25, .20, z), (-.85, .26, z)], .10, k.paint2, 0, .015, 1); put(box(0, 0, 0, .20, .26, .11, k.dark, .02), Matrix.Translation((-.35, 0, z + .15))); box(-.245, 0, z + .16, .01, .20, .05, glow, 0)
    if part == 'barrel':
        prism('m', [(-.3, -.26), (.55, -.32), (.95, 0), (.55, .32), (-.3, .26)], -.27, .27, k.bpaint, .02, 1)
        for s in (-1, 1): prism('b', [(.35, s * .09), (3.55, s * .055), (3.85, s * .15), (3.35, s * .235), (.35, s * .30)], -.21, .21, k.bpaint, .018, 1)
        box(2.0, 0, 0, 3.3, .24, .14, k.core, .01); prism('s', [(.8, -.022), (3.6, -.018), (3.6, .018), (.8, .022)], -.150, .150, glow, 0); [prism('r', [(x, -.29), (x + .16, -.28), (x + .24, .28), (x + .08, .29)], -.235, .235, k.dark, .012, 1) for x in (1.35, 2.35)]; cyl((3.6, 0, 0), (3.70, 0, 0), .07, k.dark, bevel=0)


# ------------------------------------------------------------------ THUNDER: capacitors, coils and a rail gun
def thunder(k, part, phase=0):
    glow = emit('glow', (.05, .42, 1), 3.0)
    def insulator(x, y, z, n=4, r=.13):
        cyl((x, y, z), (x, y, z + n * .10 + .08), r * .5, k.white, bevel=.0)
        for i in range(n): cyl((x, y, z + .03 + i * .10), (x, y, z + .10 + i * .10), r, k.white, r2=r * .72, n=28, bevel=.02)
        return z + n * .10 + .08
    if part == 'track': track(k, phase, [-1.95, -.98, 0, .98, 1.95], .43, (2.70, .86, .34), (-2.72, .86, .34), spokes=7, pitch=.40); return
    if part == 'hull':
        clad(k, [ring(.55, -2.6, 2.3, .84, .05, .05), ring(1.0, -2.95, 2.95, .84, .05, .05), ring(1.36, -3.0, 3.1, .84, .05, .05)], k.paint2)
        h = clad(k, [ring(1.38, -3.10, 2.95, 1.66, .2, .35), ring(1.56, -3.15, 3.12, 1.70, .2, .42), ring(1.82, -2.95, 1.80, 1.55, .15, .3)], k.paint, cuts={(0, 'near'): 4, (1, 'near'): 4, (1, 'front'): 2}, top=3)
        skirt(k, [-2.55, -1.35, -.15, 1.05, 2.25], .72, 1.42, y=-1.76, t=.11, cut=.2, mat=k.skirt)
        for i in range(3):  # capacitor cells let into the side
            x = -2.0 + i * 1.12; box(x, -1.70, 1.66, .78, .20, .30, k.dark, .04); cyl((x - .30, -1.80, 1.66), (x + .30, -1.80, 1.66), .095, glow, n=20, bevel=0); [torus((x + d, -1.80, 1.66), (1, 0, 0), .115, .026, k.copper, 24) for d in (-.30, -.15, 0, .15, .30)]
        for x, y in ((-2.55, -.92), (-1.85, -.92), (-2.55, .92), (-1.85, .92)): cyl((x, y, 1.88), (x, y, 2.38), .26, k.white, bevel=.04); [torus((x, y, 2.0 + i * .085), (0, 0, 1), .268, .034, k.copper, 32) for i in range(4)]; cyl((x, y, 2.38), (x, y, 2.47), .18, k.dark, bevel=.03); ball(x, y, 2.49, .10, k.brass)
        louvres(k, -2.8, -1.7, -.5, .5, 1.90, 6); cable(k, bend((-2.55, -.92, 2.52), (-1.85, -.92, 2.52), -.16), .035, k.copper); cable(k, bend((-1.85, -.92, 2.5), (-1.05, -.75, 2.0), .02), .055, k.rubber); cable(k, bend((-1.85, .92, 2.5), (-1.05, .75, 2.0), .02), .055, k.rubber)
        for y in (-1.15, 1.15): lamp(k, 2.72, y, 1.80); hook(k, 3.12, y * .5, 1.16)
        tube([(1.35, -1.76, 1.60), (1.35, -1.76, 1.74), (.98, -1.74, 1.74), (.98, -1.76, 1.62), (.74, -1.77, 1.62)], .035, k.copper); n = h[1, 'near']; handle(k, n.at(.78, .5)); vent(k, n.at(.90, .45), .36, .16, 4)
        f = h[1, 'front']; put(box(0, 0, 0, .7, .62, .05, k.paint2, .02), f.at(.5, .5, .015, 90)); [put(box(0, 0, 0, .10, .42, .02, glow, .008), f.at(.5 + d, .5, .045)) for d in (-.08, 0, .08)]; periscope(k, 1.55, -.55, 1.88); crate(k, .9, -1.42, 1.88, .5, .22, .2)
    if part == 'turret':
        cyl((0, 0, 1.86), (0, 0, 1.98), 1.12, k.core, bevel=.02)
        t = clad(k, [ring(1.96, -1.35, 1.30, 1.04, .35, .5), ring(2.24, -1.70, 1.55, 1.30, .45, .65), ring(2.62, -1.62, 1.05, 1.16, .4, .55), ring(2.78, -1.30, .60, .88, .3, .4)], k.paint, t=.075, cuts={(1, 'near'): 2}, top=2)
        number('5', t[1, 'near'].at(.16, .5, .008), .32, k.num); b = t[1, 'near']; bm = [(-.10, .17), (.10, .17), (.02, .03), (.11, .03), (-.07, -.20), (-.02, -.03), (-.11, -.03)]
        def zig(): m = bmesh.new(); m.faces.new([m.verts.new((x * 1.25, y * 1.25, .008)) for x, y in bm]); mesh('zig', m, decal('zig', YELLOW), 0, smooth=False)
        inside(zig, b.at(.78, .5))
        z = t['top']; # the coil: insulator column, winding, two rings and a discharge ball
        cyl((-.70, 0, z), (-.70, 0, z + .14), .54, k.dark, bevel=.03); cyl((-.70, 0, z + .1), (-.70, 0, z + .62), .27, k.white, bevel=.02); [torus((-.70, 0, z + .17 + i * .062), (0, 0, 1), .285, .031, k.copper, 40) for i in range(7)]; torus((-.70, 0, z + .70), (0, 0, 1), .40, .095, k.steel); torus((-.70, 0, z + .70), (0, 0, 1), .275, .035, glow); torus((-.70, 0, z + .90), (0, 0, 1), .22, .07, k.steel); ball(-.70, 0, z + 1.02, .11, glow)
        hatch(k, .16, -.40, z, .32); optic(k, .38, .38, z, .8); [cable(k, bend((-.70 + .45 * c, y, z + .12), (.55 * c - .2, y * 2.6, 2.62), -.10), .045, k.rubber) for c, y in ((-1, -.3), (.6, -.42))]
        box(.98, 0, 2.15, .56, .78, .60, k.paint2, .07); [box(1.0, s * .46, 2.15, .40, .14, .40, k.dark, .03) for s in (-1, 1)]; [box(1.0 + d, -.54, 2.15, .05, .02, .28, glow, 0) for d in (-.12, 0, .12)]; crate(k, -1.86, 0, 2.12, .36, 1.5, .46, k.paint2); [box(-2.05, y, 2.36, .03, .22, .24, k.dark, .01) for y in (-.5, 0, .5)]; smokes(k, -.35, -1.30, 2.42, 3, .20) if False else None; antenna(k, -1.45, -.62, 2.66, 1.2)
    if part == 'barrel':
        cyl((0, -.38, 0), (0, .38, 0), .44, k.bpaint, bevel=.05); box(.75, 0, 0, 1.0, .52, .56, k.bpaint, .07)
        for s in (-1, 1): prism('r', [(1.1, s * .10), (3.95, s * .10), (4.12, s * .19), (3.95, s * .27), (1.1, s * .30)], -.15, .15, k.gun, .025); [box(x, 0, s * .335, .30, .20, .07, k.white, .02) for x in (1.6, 2.4, 3.2)]
        box(2.5, 0, 0, 2.7, .10, .075, glow, 0); [(torus((x, 0, 0), (1, 0, 0), .335, .068, k.copper), torus((x + .10, 0, 0), (1, 0, 0), .335, .045, k.dark)) for x in (1.42, 2.02, 2.62, 3.22)]; box(3.72, 0, 0, .16, .40, .66, k.dark, .04); tube([(.4, -.2, -.30), (1.2, -.18, -.42), (2.0, -.12, -.40), (2.6, -.1, -.36)], .045, k.rubber)


# ------------------------------------------------------------------ INFERNO: a rolling furnace
def inferno(k, part, phase=0):
    hot = emit('hot', (1, .17, .01), 3.2)
    if part == 'track': track(k, phase, [-2.05, -1.02, 0, 1.02, 2.05], .45, (2.86, .90, .35), (-2.84, .90, .35), w=.88, y=1.28, spokes=6, style='spoke', pitch=.44); return
    if part == 'hull':
        clad(k, [ring(.55, -2.7, 2.5, .84, .05, .05), ring(1.05, -3.1, 3.1, .84, .05, .05), ring(1.40, -3.15, 3.25, .84, .05, .05)], k.paint2)
        h = clad(k, [ring(1.42, -3.25, 3.15, 1.74, .15, .25), ring(1.62, -3.30, 3.28, 1.78, .15, .28), ring(1.90, -3.12, 1.95, 1.64, .12, .15)], k.paint, t=.085, cuts={(0, 'near'): 5, (1, 'near'): 4, (1, 'front'): 2}, top=3)
        skirt(k, [-2.75, -1.55, -.35, .85, 2.05, 2.75], .74, 1.48, y=-1.84, t=.12, cut=.14, mat=k.skirt)
        # twin pressure tanks along the rear deck
        for y in (-1.12, -.30, .52):
            cyl((-3.05, y, 2.38), (-1.62, y, 2.38), .37, k.redp if y < -1 else k.brass, n=48, bevel=.16); [torus((x, y, 2.38), (1, 0, 0), .378, .036, k.dark) for x in (-2.72, -2.33, -1.95)]; cyl((-1.64, y, 2.38), (-1.46, y, 2.38), .11, k.steel, bevel=.02); torus((-1.45, y, 2.50), (1, 0, 0), .10, .024, k.redp); cable(k, bend((-1.46, y, 2.38), (-.95, y * .7, 2.10), -.05), .055, k.rubber)
        [box(-2.33, y, 2.02, 1.1, .12, .24, k.dark, .02) for y in (-1.12, -.3, .52)]; put(box(0, 0, 0, .34, .24, .01, k.haz, 0), Matrix.Translation((-2.14, -1.485, 2.42)) @ Matrix.Rotation(R(84), 4, 'X'))
        for y in (1.15, 1.45): cyl((-2.8, y, 1.9), (-2.8, y, 2.85), .13, k.burnt, bevel=.02); cyl((-2.8, y, 2.8), (-2.94, y, 3.02), .11, k.dark, bevel=.02)
        n = h[1, 'near']; tube([(-3.0, -1.86, 1.72), (-1.05, -1.86, 1.72), (-.95, -1.84, 1.80), (-.9, -1.72, 1.96)], .05, k.brass); tube([(-3.0, -1.86, 1.82), (-1.25, -1.86, 1.82), (-1.15, -1.72, 1.98)], .035, k.steel); [box(x, -1.86, 1.77, .07, .09, .22, k.dark, .015) for x in (-2.8, -2.1, -1.4)]; handle(k, n.at(.80, .5)); handle(k, n.at(.90, .5)); torus((-1.8, -1.92, 1.72), (0, 1, 0), .09, .02, k.redp)
        # furnace grille in the nose and side vents
        f = h[1, 'front']; put(box(0, 0, 0, 1.35, .70, .05, k.core, .02), f.at(.5, .48, .02, 0)); put(box(0, 0, 0, 1.22, .55, .02, hot, 0), f.at(.5, .48, .045, 0)); [put(box(0, 0, 0, .09, .72, .12, k.dark, .025), f.at(.5 + (i - 3) * .073, .48, .06)) for i in range(7)]
        for i in range(4): x = -.55 + i * .30; box(x, -1.80, 1.68, .18, .06, .16, hot, 0); 
        [box(-.70 + i * .30, -1.84, 1.68, .10, .12, .24, k.dark, .02) for i in range(5)]
        for i in range(6): y = -1.45 + i * .58; box(3.42, y, 1.16, .12, .16, .78, k.steel, .04)
        box(3.36, 0, 1.40, .14, 3.3, .14, k.dark, .04); box(3.36, 0, .92, .14, 3.3, .14, k.dark, .04); [lamp(k, 2.98, y, 1.92) for y in (-1.38, 1.38)]; crate(k, .95, -1.60, 1.98, .7, .28, .26); jerry(k, 1.55, -1.58, 1.98, k.redp)
    if part == 'turret':
        cyl((0, 0, 1.92), (0, 0, 2.04), 1.22, k.core, bevel=.02)
        t = clad(k, [ring(2.02, -1.10, 1.40, 1.12, .35, .4), ring(2.28, -1.32, 1.68, 1.36, .4, .5), ring(2.78, -1.12, 1.18, 1.16, .35, .42)], k.paint, t=.09, cuts={(1, 'near'): 2}, top=2, bolts=('nose_n', 'tail_n'))
        number('13', t[1, 'near'].at(.25, .5, .008), .38, k.num); q = t[1, 'near']
        put(box(0, 0, 0, .78, .34, .03, k.core, .01), q.at(.75, .50, .0)); [put(box(0, 0, 0, .10, .25, .02, hot, 0), q.at(.56 + i * .095, .50, .02)) for i in range(5)]; [put(box(0, 0, 0, .06, .36, .07, k.dark, .015), q.at(.515 + i * .095, .50, .03)) for i in range(6)]
        box(1.45, 0, 2.18, .66, 1.06, .80, k.paint2, .09); box(1.80, 0, 2.20, .10, 1.36, 1.10, k.burnt, .04); [bolt(k, Matrix.Translation((1.86, y, z)) @ Matrix.Rotation(R(90), 4, 'Y'), .05) for y in (-.58, .58) for z in (1.80, 2.62)]
        z = t['top']; hatch(k, -.35, -.40, z, .40); mgun(k, .25, .45, z); optic(k, .62, -.48, z, .85); smokes(k, -.80, -1.36, 2.62, 0) if False else None
        for y in (-.62, .0, .62): cyl((-1.18, y, 2.42), (-1.52, y, 2.56), .15, k.burnt, bevel=.02); cyl((-1.5, y, 2.55), (-1.56, y, 2.575), .10, k.core, bevel=0)
        cable(k, [(-1.1, -.95, 2.35), (-.6, -1.38, 2.05), (.4, -1.45, 2.02), (1.2, -.95, 2.05), (1.6, -.55, 2.1)], .06, k.brass) if False else None; antenna(k, -.92, .75, z, 1.2)
    if part == 'barrel':
        cyl((0, -.5, 0), (0, .5, 0), .52, k.bpaint, bevel=.05); cyl((.2, 0, 0), (1.62, 0, 0), .36, k.bpaint, r2=.33, bevel=.04); cyl((1.5, 0, 0), (3.2, 0, 0), .20, k.burnt, bevel=.0); cyl((1.62, 0, 0), (2.92, 0, 0), .30, k.gun, bevel=.02)
        for i in range(5):
            for j in range(12): t = (j + (i % 2) * .5) / 12 * math.tau; c, s = math.cos(t), math.sin(t); cyl((1.82 + i * .22, c * .27, s * .27), (1.82 + i * .22, c * .306, s * .306), .062, k.core, n=14, bevel=0)
        [torus((x, 0, 0), (1, 0, 0), .305, .03, k.dark) for x in (1.66, 2.88)]; cyl((3.05, 0, 0), (3.72, 0, 0), .22, k.burnt, r2=.40, bevel=.03); torus((3.72, 0, 0), (1, 0, 0), .385, .035, k.dark); cyl((3.70, 0, 0), (3.735, 0, 0), .30, k.core, bevel=0); cyl((3.6, 0, 0), (3.745, 0, 0), .15, hot, bevel=0)
        tube([(.3, -.22, -.42), (1.5, -.2, -.42), (2.9, -.16, -.36), (3.2, -.1, -.28)], .06, k.brass); tube([(.3, .0, .42), (1.4, 0, .42), (2.9, 0, .37), (3.3, 0, .30)], .035, k.steel); cyl((3.45, 0, .40), (3.80, 0, .40), .05, k.steel, bevel=.01); ball(3.84, 0, .40, .06, hot)


# ------------------------------------------------------------------ the six that are bought with coins
def viper(k, part, phase=0):
    """Low and pointed, venom in glass cylinders, two fangs under the muzzle."""
    glow = emit('glow', (.22, 1, .05), 2.6)
    if part == 'track': track(k, phase, [-1.80, -.62, .56, 1.74], .54, (2.66, .84, .33), (-2.66, .90, .34), w=.70, y=1.24, spokes=6, sag=.05, pitch=.36); return
    if part == 'hull':
        clad(k, [ring(.60, -2.5, 2.2, .84, .05, .05), ring(1.0, -2.8, 3.0, .84, .05, .1), ring(1.36, -2.9, 3.2, .84, .05, .1)], k.paint2)
        h = clad(k, [ring(1.36, -2.95, 3.30, 1.56, .25, (.9, .8)), ring(1.52, -3.10, 3.62, 1.64, .25, (1.2, 1.0)), ring(1.82, -2.75, 1.10, 1.34, .2, (.5, .5))], k.paint, t=.065, cuts={(1, 'near'): 4, (0, 'near'): 3, (1, 'front'): 1}, top=3)
        skirt(k, [-2.60, -1.55, -.50, .55, 1.60], .84, 1.38, y=-1.72, t=.09, cut=.24, mat=k.skirt)
        for i in range(3):  # venom cells in the side
            x = -1.95 + i * .82; box(x, -1.62, 1.66, .62, .16, .24, k.dark, .04); cyl((x - .22, -1.71, 1.66), (x + .22, -1.71, 1.66), .078, glow, n=20, bevel=0); [torus((x + d, -1.71, 1.66), (1, 0, 0), .092, .02, k.steel, 20) for d in (-.22, 0, .22)]
        for y in (-.86, 0, .86):  # three upright tanks on the rear deck
            cyl((-2.25, y, 1.88), (-2.25, y, 2.02), .34, k.dark, bevel=.03); cyl((-2.25, y, 2.02), (-2.25, y, 2.62), .27, glow, bevel=0); [torus((-2.25, y, z), (0, 0, 1), .285, .03, k.steel, 36) for z in (2.06, 2.32, 2.58)]; cyl((-2.25, y, 2.60), (-2.25, y, 2.76), .31, k.dark, r2=.22, bevel=.03); ball(-2.25, y, 2.80, .08, k.brass)
            [cyl((-2.25 + .30 * math.cos(a), y + .30 * math.sin(a), 2.0), (-2.25 + .30 * math.cos(a), y + .30 * math.sin(a), 2.64), .025, k.steel, n=10, bevel=0) for a in (.6, 2.2, 3.8, 5.4)]
        cable(k, bend((-2.25, -.86, 2.82), (-1.05, -.80, 2.02), -.14), .05, k.rubber); cable(k, bend((-2.25, .86, 2.82), (-1.05, .80, 2.02), -.14), .05, k.rubber)
        for s in (-1, 1): slab([(1.70, s * 1.18, 1.76), (2.55, s * .72, 1.70), (2.45, s * .52, 1.75), (1.62, s * .92, 1.84)][::-1 if s < 0 else 1], .04, glow, 0, .01); hook(k, 3.26, s * .45, 1.12)
        n = h[1, 'near']; handle(k, n.at(.62, .5)); periscope(k, 1.0, -.40, 1.90)
    if part == 'turret':
        cyl((0, 0, 1.82), (0, 0, 1.92), .98, k.core, bevel=.02)
        t = clad(k, [ring(1.90, -1.30, 1.40, .90, .3, (.9, .55)), ring(2.12, -1.72, 1.92, 1.16, .4, (1.5, .85)), ring(2.60, -1.25, .42, .74, .3, (.7, .42))], k.paint, t=.07, cuts={'near': 2}, top=2, gap=.02)
        for i in range(4): x = -.95 + i * .42; prism('scale', [(x, 2.62), (x + .30, 2.62), (x + .06, 3.02 - i * .07)], -.05, .05, k.paint2, .012)  # a ridge of spines
        for s in (-1, 1): put(box(0, 0, 0, .46, .12, .02, glow, .01), t[1, 'nose_n' if s < 0 else 'nose_f'].at(.42, .62, .012))
        number('8', t[1, 'near'].at(.24, .5, .008), .32, k.num); box(1.02, 0, 2.12, .5, .56, .46, k.paint2, .06); hatch(k, -.40, -.36, t['top'], .26); smokes(k, -.35, -1.12, 2.24, 3, .19); antenna(k, -1.15, .45, t['top'], 1.2)
    if part == 'barrel':
        cyl((0, -.34, 0), (0, .34, 0), .39, k.bpaint, bevel=.04); cyl((.2, 0, 0), (1.55, 0, 0), .24, k.bpaint, r2=.18, bevel=.03); cyl((1.5, 0, 0), (3.75, 0, 0), .115, k.gun, r2=.10); box(2.35, 0, -.17, 1.5, .16, .12, k.dark, .03); cyl((1.75, 0, .19), (2.95, 0, .19), .07, glow, n=20, bevel=0); [torus((x, 0, .19), (1, 0, 0), .085, .022, k.steel, 20) for x in (1.75, 2.35, 2.95)]
        cyl((3.55, 0, 0), (4.05, 0, 0), .20, k.gun, r2=.17, bevel=.03); [prism('fang', [(3.62, .14 * s), (3.95, .14 * s), (4.42, .30 * s), (3.72, .30 * s)], -.05, .05, k.steel, .012) for s in (-1, 1)]; cyl((4.04, 0, 0), (4.06, 0, 0), .09, k.core, bevel=0)


def mammoth(k, part, phase=0):
    """The heaviest hull: two layers of slabs, tusks, a short fat howitzer."""
    if part == 'track': track(k, phase, [-2.50, -1.50, -.50, .50, 1.50, 2.42], .47, (3.06, .98, .36), (-3.14, .98, .38), w=1.02, y=1.32, spokes=6, style='spoke', pitch=.48); return
    if part == 'hull':
        clad(k, [ring(.5, -2.9, 2.7, .84, .05, .05), ring(1.05, -3.3, 3.35, .84, .05, .05), ring(1.42, -3.4, 3.5, .84, .05, .05)], k.paint2)
        h = clad(k, [ring(1.44, -3.50, 3.36, 1.88, .2, .3), ring(1.74, -3.58, 3.52, 1.94, .2, .34), ring(2.10, -3.30, 2.30, 1.72, .18, .2)], k.paint, t=.12, cuts={(0, 'near'): 4, (1, 'near'): 3, (1, 'front'): 3}, top=3, bolts=('front', 'near'), gap=.03)
        for a in (-3.0, -1.0, 1.0):
            for s in (-1, 1): slab([(a, s * 2.02, 1.62), (a, s * 2.02, 1.02), (a + .30, s * 2.02, .78), (a + 1.56, s * 2.02, .78), (a + 1.86, s * 2.02, 1.02), (a + 1.86, s * 2.02, 1.62)][::-1 if s > 0 else 1], .20, k.paint, .02, .05)
            [bolt(k, Matrix.Translation((a + dx, -2.235, z)) @ Matrix.Rotation(R(90), 4, 'X'), .07) for dx, z in ((.20, 1.46), (1.66, 1.46), (.40, .94), (1.46, .94))]; slab([(a + .62, -2.235, 1.10), (a + 1.24, -2.235, 1.10), (a + 1.24, -2.235, 1.34), (a + .62, -2.235, 1.34)], .02, k.paint2, 0, .01)
        for s in (-1, 1):  # tusks
            P = [(3.35, s * 1.16, 1.22), (3.85, s * 1.24, 1.02), (4.22, s * 1.20, 1.08), (4.48, s * 1.10, 1.36)]
            for i, (a, b) in enumerate(zip(P, P[1:])): cyl(a, b, .20 - i * .055, k.white, r2=.145 - i * .055, bevel=0); ball(*b, .145 - i * .055, k.white) if i < 2 else None
            cyl((3.15, s * 1.12, 1.26), (3.50, s * 1.18, 1.17), .28, k.dark, bevel=.04); lamp(k, 3.10, s * 1.45, 2.06)
        box(3.52, 0, 1.18, .24, 1.7, .52, k.paint2, .06); [hook(k, 3.66, y, 1.10) for y in (-.5, .5)]
        louvres(k, -3.1, -2.1, -1.2, 1.2, 2.24, 6); [exhaust(k, -3.15, y, 2.46, .21) for y in (-1.42, 1.42)]; crate(k, .35, -1.62, 2.22, .9, .32, .32); roll(k, (-1.75, -1.62, 2.38), (-.75, -1.62, 2.38), .17, k.canvas); n = h[1, 'near']; handle(k, n.at(.5, .5), .34)
    if part == 'turret':
        cyl((0, 0, 2.10), (0, 0, 2.24), 1.45, k.core, bevel=.02)
        t = clad(k, [ring(2.20, -1.90, 1.40, 1.40, .4, .5), ring(2.44, -2.20, 1.62, 1.60, .5, .55), ring(3.16, -2.05, 1.30, 1.46, .45, .5), ring(3.38, -1.70, .90, 1.12, .35, .4)], k.paint, t=.12, gap=.03, cuts={(1, 'near'): 1}, top=2, bolts=('nose_n', 'tail_n'))
        slab([(-1.62, -1.78, 2.44), (.86, -1.78, 2.44), (1.02, -1.78, 2.74), (.80, -1.64, 3.14), (-1.55, -1.64, 3.14)], .20, k.paint, 0, .05); [bolt(k, Matrix.Translation((x, -1.985 + (z - 2.44) * .17, z)) @ Matrix.Rotation(R(82), 4, 'X'), .066) for x in (-1.42, -.35, .66) for z in (2.58, 2.98)]
        number('66', Matrix.Translation((-.86, -1.935, 2.78)) @ Matrix.Rotation(R(80), 4, 'X'), .46, k.num); box(1.60, 0, 2.36, .70, 1.50, 1.06, k.paint, .12); box(1.86, 0, 2.36, .36, 1.16, .82, k.paint2, .08)
        z = t['top']; hatch(k, -.75, -.45, z, .46); mgun(k, -.55, .55, z + .08, 1.1); optic(k, .42, -.50, z, 1.05); smokes(k, .98, -1.40, 3.0, 3, .22); box(-2.45, 0, 2.70, .40, 2.2, .74, k.paint2, .08); [box(-2.67, y, 2.70, .06, .12, .80, k.dark, .02) for y in (-.8, 0, .8)]; antenna(k, -1.55, .85, z, 1.2)
    if part == 'barrel':
        cyl((0, -.7, 0), (0, .7, 0), .70, k.bpaint, bevel=.07); cyl((.3, 0, 0), (1.75, 0, 0), .56, k.bpaint, r2=.50, bevel=.06); [torus((x, 0, 0), (1, 0, 0), .55, .045, k.dark) for x in (.95, 1.35)]; cyl((1.7, 0, 0), (2.75, 0, 0), .42, k.gun, bevel=.03); [cyl((1.75, s * .40, s2 * .40), (2.55, s * .40, s2 * .40), .075, k.steel, bevel=.02) for s in (-1, 1) for s2 in (-1, 1)]
        cyl((2.60, 0, 0), (3.18, 0, 0), .56, k.gun, r2=.52, bevel=.07); torus((3.16, 0, 0), (1, 0, 0), .44, .06, k.steel); cyl((3.17, 0, 0), (3.20, 0, 0), .36, k.core, bevel=0)


def glacier(k, part, phase=0):
    """Ice grows out of the hull; the gun is a freezer."""
    glow = emit('glow', (.10, .62, 1), 2.2); ice, ik = new_mat('ice'); finish(ik, ik('ShaderNodeBsdfPrincipled', {'Base Color': (.30, .66, .86, 1), 'Roughness': .12, 'Metallic': .15, 'Emission Color': (.06, .36, .62, 1), 'Emission Strength': .55}))
    def shard(x, y, z, h, r, lean=(0, 0)):  # a six-sided crystal
        d = V(lean[0], lean[1], 1).normalized(); a = V(x, y, z); cyl(a - d * .1, a + d * h * .62, r * .82, ice, r2=r, n=6, bevel=.012); cyl(a + d * h * .62, a + d * h, r, ice, r2=.012, n=6, bevel=0)
    if part == 'track': track(k, phase, [-1.95, -.98, 0, .98, 1.95], .43, (2.70, .86, .34), (-2.72, .86, .34), w=.84, spokes=8, pitch=.42); return
    if part == 'hull':
        clad(k, [ring(.55, -2.6, 2.3, .84, .05, .05), ring(1.0, -2.95, 2.95, .84, .05, .05), ring(1.36, -3.0, 3.1, .84, .05, .05)], k.paint2)
        h = clad(k, [ring(1.38, -3.10, 3.00, 1.68, .25, .5), ring(1.60, -3.20, 3.30, 1.76, .3, .7), ring(1.92, -2.80, 1.60, 1.48, .25, .4)], k.paint, t=.08, cuts={(0, 'near'): 3, (1, 'near'): 3, (1, 'front'): 2}, top=3)
        skirt(k, [-2.65, -1.42, -.19, 1.04, 2.27], .70, 1.44, y=-1.78, t=.12, cut=.26, mat=k.paint)
        for i in range(4): x = -2.04 + i * 1.23; slab([(x - .30, -1.915, 1.30), (x, -1.915, 1.02), (x + .30, -1.915, 1.30), (x + .16, -1.915, 1.36), (x, -1.915, 1.20), (x - .16, -1.915, 1.36)], .012, glow, 0, 0)
        for x, y, z, hh, r, l in ((-2.55, -.95, 1.95, 1.05, .21, (-.35, -.18)), (-2.15, -1.05, 1.95, .72, .16, (.12, -.30)), (-2.75, -.35, 1.95, .80, .17, (-.55, 0)), (-2.25, .20, 1.95, 1.20, .23, (-.20, .05)), (-2.60, .85, 1.95, .95, .20, (-.40, .22)), (-1.85, .75, 1.95, .62, .14, (.15, .3)), (2.35, -1.28, 1.72, .44, .11, (.35, -.35)), (2.10, -1.42, 1.70, .34, .09, (0, -.5)), (2.35, 1.28, 1.72, .44, .11, (.35, .35))): shard(x, y, z, hh, r, l)
        for y in (-.95, .95): lamp(k, 3.02, y, 1.86); hook(k, 3.20, y * .55, 1.16)
        f = h[1, 'front']; put(box(0, 0, 0, .9, .40, .04, k.paint2, .02), f.at(.5, .45, .015)); [put(box(0, 0, 0, .10, .28, .02, glow, .008), f.at(.5 + d, .45, .045)) for d in (-.14, 0, .14)]; n = h[1, 'near']; vent(k, n.at(.18, .5), .5, .16, 6); handle(k, n.at(.62, .5)); periscope(k, 1.30, -.45, 1.98)
    if part == 'turret':
        cyl((0, 0, 1.92), (0, 0, 2.04), 1.12, k.core, bevel=.02)
        t = clad(k, [ring(2.02, -1.35, 1.40, 1.06, .4, .6), ring(2.30, -1.75, 1.75, 1.34, .5, .8), ring(2.86, -1.30, .85, 1.00, .4, .5)], k.paint, t=.085, cuts={(1, 'near'): 2}, top=2)
        number('27', t[1, 'near'].at(.26, .5, .008), .38, k.num); z = t['top']; hatch(k, -.10, -.42, z, .34); optic(k, .35, .35, z, .85)
        for x, y, hh, r, l in ((-1.10, 0, 1.05, .22, (-.30, 0)), (-.85, .38, .74, .16, (0, .35)), (-1.00, -.42, .66, .15, (-.25, -.40)), (-1.45, .15, .60, .14, (-.8, .1))): shard(x, y, z - .05, hh, r, l)
        q = t[1, 'near']; put(box(0, 0, 0, .62, .30, .03, k.core, .01), q.at(.76, .5, 0)); [put(box(0, 0, 0, .08, .22, .02, glow, 0), q.at(.64 + i * .08, .5, .02)) for i in range(4)]; box(1.20, 0, 2.18, .60, .84, .64, k.paint2, .07); smokes(k, .05, -1.24, 2.62, 3, .20)
    if part == 'barrel':
        cyl((0, -.42, 0), (0, .42, 0), .46, k.bpaint, bevel=.05); cyl((.2, 0, 0), (1.5, 0, 0), .30, k.bpaint, r2=.25, bevel=.04); cyl((1.45, 0, 0), (3.5, 0, 0), .17, glow, bevel=0); [cyl((1.55 + i * .24, 0, 0), (1.65 + i * .24, 0, 0), .30 - i * .008, k.steel, n=32, bevel=.02) for i in range(8)]; [box(2.5, s * .24, 0, 2.0, .05, .12, k.gun, .015) for s in (-1, 1)]
        cyl((3.40, 0, 0), (3.92, 0, 0), .25, k.gun, r2=.31, bevel=.04); torus((3.91, 0, 0), (1, 0, 0), .27, .04, k.steel); cyl((3.90, 0, 0), (3.935, 0, 0), .20, glow, bevel=0)


def saber(k, part, phase=0):
    """A blade on tracks: long wedge, swept fins, a gun that ends in an edge."""
    glow = emit('glow', (1, .06, .03), 2.6); B = dict(t=.055, gap=.018, bevel=.014, seg=1)
    if part == 'track': track(k, phase, [-2.0, -1.0, 0, 1.0, 2.0], .42, (2.76, .82, .32), (-2.72, .86, .33), w=.76, y=1.22, spokes=5, pitch=.39); return
    if part == 'hull':
        clad(k, [ring(.5, -2.4, 2.3, .82, .1, .2), ring(.95, -2.9, 3.05, .82, .1, .2), ring(1.24, -3.0, 3.3, .82, .1, .2)], k.paint2, **B)
        h = clad(k, [ring(1.26, -3.05, 3.40, 1.60, .3, (1.3, 1.1)), ring(1.46, -3.25, 4.05, 1.74, .4, (2.3, 1.5)), ring(1.84, -2.70, 1.30, 1.28, .3, (.8, .6))], k.paint, cuts={(1, 'near'): 3, (0, 'near'): 3}, top=3, **B)
        for a, b in ((-2.75, -1.45), (-1.40, -.10), (-.05, 1.25)):  # leaning curtains with a red edge
            for s in (-1, 1): slab([(a, s * 1.74, 1.38), (b, s * 1.74, 1.38), (b + .32, s * 1.70, .92), (b + .10, s * 1.68, .72), (a + .28, s * 1.68, .72)][::1 if s < 0 else -1], .07, k.paint, .014, .014, 1)
            tube([(a + .36, -1.77, .78), (b + .12, -1.77, .78), (b + .31, -1.78, .94)], .022, glow)
        for s in (-1, 1): slab([(-3.45, s * 1.42, 2.42), (-2.95, s * 1.42, 2.40), (-1.30, s * 1.42, 1.78), (-2.95, s * 1.42, 1.60)][::1 if s > 0 else -1], .07, k.paint2, 0, .014, 1); tube([(-3.43, s * 1.44, 2.45), (-2.95, s * 1.44, 2.43), (-1.32, s * 1.44, 1.81)], .022, glow); slab([(2.05, s * 1.12, 1.74), (3.02, s * .60, 1.60), (3.00, s * .48, 1.62), (1.98, s * .94, 1.79)][::-1 if s < 0 else 1], .03, glow, 0, 0)
        louvres(k, -2.45, -1.45, -.85, .85, 1.90, 7); [(cyl((-3.0, y, 1.62), (-3.42, y, 1.64), .20, k.burnt, r2=.17, bevel=.02), cyl((-3.38, y, 1.64), (-3.44, y, 1.64), .13, glow, bevel=0)) for y in (-.6, .6)]; n = h[1, 'near']; vent(k, n.at(.12, .5), .5, .15, 6); [bolt(k, n.at(u, .16), .026) for u in (.05, .2, .35, .5, .62)]; periscope(k, 1.05, -.36, 1.88)
    if part == 'turret':
        cyl((0, 0, 1.84), (0, 0, 1.94), .98, k.core, bevel=.02)
        t = clad(k, [ring(1.92, -1.45, 1.55, .92, .3, (1.1, .62)), ring(2.10, -2.05, 2.25, 1.20, .5, (2.0, .95)), ring(2.62, -1.40, .35, .70, .3, (.8, .42))], k.paint, cuts={'near': 2}, top=2, **B)
        for s in (-1, 1): slab([(-2.75, s * 1.02, 2.96), (-2.25, s * 1.00, 2.94), (-.70, s * .86, 2.40), (-1.75, s * 1.06, 2.16)][::1 if s > 0 else -1], .06, k.paint, 0, .012, 1); tube([(-2.74, s * 1.03, 2.99), (-2.25, s * 1.01, 2.97), (-.72, s * .87, 2.43)], .022, glow)
        q = t[1, 'near']; number('1', q.at(.40, .46, .006), .34, k.num); put(box(0, 0, 0, .70, .08, .02, glow, .006), t[1, 'nose_n'].at(.36, .56, .01)); z = t['top']; optic(k, -.15, -.22, z, .75); hatch(k, -.75, .16, z, .28); box(1.05, 0, 2.12, .60, .50, .42, k.paint2, .04); antenna(k, -1.15, -.35, z, 1.25)
    if part == 'barrel':
        cyl((0, -.32, 0), (0, .32, 0), .38, k.bpaint, bevel=.04); prism('sl', [(.2, -.24), (1.9, -.17), (2.2, -.05), (2.2, .12), (1.9, .20), (.2, .26)], -.20, .20, k.bpaint, .03); cyl((2.1, 0, 0), (4.35, 0, 0), .095, k.gun, r2=.085); box(2.95, 0, .115, 1.5, .05, .05, glow, 0)
        prism('edge', [(2.45, -.10), (3.85, -.10), (4.62, -.36), (3.95, -.42), (2.75, -.24)], -.035, .035, k.steel, .012); cyl((4.10, 0, 0), (4.62, 0, 0), .145, k.gun, bevel=.03); [box(4.20 + i * .14, 0, 0, .06, .34, .14, k.core, .01) for i in range(3)]; cyl((4.61, 0, 0), (4.63, 0, 0), .07, k.core, bevel=0)


def phoenix(k, part, phase=0):
    """Wings of plates over a burning core, golden edges."""
    hot = emit('hot', (1, .30, .02), 3.0)
    if part == 'track': track(k, phase, [-1.95, -.98, 0, .98, 1.95], .45, (2.74, .88, .35), (-2.76, .88, .35), w=.82, y=1.26, spokes=8, pitch=.41); return
    if part == 'hull':
        clad(k, [ring(.55, -2.6, 2.4, .84, .05, .05), ring(1.05, -3.0, 3.05, .84, .05, .05), ring(1.38, -3.05, 3.2, .84, .05, .05)], k.paint2)
        h = clad(k, [ring(1.40, -3.10, 3.10, 1.68, .2, .6), ring(1.60, -3.20, 3.42, 1.74, .25, .95), ring(1.90, -2.90, 1.55, 1.50, .2, .5)], k.paint, t=.08, cuts={(0, 'near'): 4, (1, 'near'): 3, (1, 'front'): 1}, top=3)
        for i, x in enumerate((-2.55, -1.55, -.55, .45, 1.45)):  # feathers over the track
            for s in (-1, 1): slab([(x - .10, s * (1.80 + .012 * i), 1.48), (x + 1.02, s * (1.80 + .012 * i), 1.48), (x + .80, s * (1.80 + .012 * i), 1.02), (x + .28, s * (1.80 + .012 * i), .68), (x + .02, s * (1.80 + .012 * i), 1.02)][::1 if s < 0 else -1], .08, k.paint if i % 2 == 0 else k.skirt, 0, .03)
            tube([(x + .04, -1.90 - .012 * i, 1.04), (x + .28, -1.90 - .012 * i, .72), (x + .78, -1.90 - .012 * i, 1.04)], .028, k.brass)
        cyl((-2.10, 0, 1.96), (-2.10, 0, 2.10), .74, k.dark, bevel=.03); cyl((-2.10, 0, 2.06), (-2.10, 0, 2.16), .62, hot, bevel=0); [box(-2.10, -.60 + i * .20, 2.19, 1.22 - abs(i - 3) * .16, .06, .08, k.dark, .02) for i in range(7)]; torus((-2.10, 0, 2.14), (0, 0, 1), .70, .06, k.brass)
        for y in (-1.10, 1.10): cyl((-2.95, y, 1.90), (-3.40, y, 1.98), .25, k.burnt, r2=.22, bevel=.03); cyl((-3.36, y, 1.97), (-3.42, y, 1.98), .16, hot, bevel=0); torus((-3.05, y, 1.92), (1, 0, 0), .26, .03, k.brass)
        for s in (-1, 1): slab([(1.95, s * 1.12, 1.84), (2.80, s * .66, 1.74), (2.72, s * .46, 1.77), (1.86, s * .86, 1.90)][::-1 if s < 0 else 1], .04, hot, 0, .01); hook(k, 3.26, s * .5, 1.16)
        n = h[1, 'near']; [put(box(0, 0, 0, .34, .12, .02, hot, 0), n.at(.18 + i * .13, .5, .01)) for i in range(3)]; tube([tuple(n.at(u, .06, .02).translation) for u in (0, .5, 1)], .028, k.brass); periscope(k, 1.25, -.45, 1.98)
    if part == 'turret':
        cyl((0, 0, 1.90), (0, 0, 2.02), 1.10, k.core, bevel=.02)
        t = clad(k, [ring(2.00, -1.25, 1.40, 1.02, .35, .6), ring(2.26, -1.62, 1.85, 1.28, .45, (1.1, .85)), ring(2.80, -1.20, .75, .92, .35, .5)], k.paint, t=.08, cuts={(1, 'near'): 2}, top=2)
        for s in (-1, 1):  # three feathers each side, spread backwards
            for i, (L, up) in enumerate(((1.75, 1.35), (1.75, .86), (1.55, .42))):
                y = s * (1.12 + .10 * i); x0, z0 = -.70 - .10 * i, 2.66 - .16 * i; slab([(x0, y, z0), (x0 - L, y * 1.10, z0 + up), (x0 - L - .10, y * 1.10, z0 + up - .28), (x0 - .55, y, z0 - .34)][::-1 if s > 0 else 1], .07, k.paint if i != 1 else k.paint2, 0, .02); tube([(x0, y, z0 + .02), (x0 - L, y * 1.10, z0 + up + .02), (x0 - L - .10, y * 1.10, z0 + up - .28)], .03, k.brass); tube([(x0 - .35, y - s * -.05, z0 - .08), (x0 - L * .92, y * 1.09 + s * .05, z0 + up - .18)], .022, hot)
        q = t[1, 'near']; number('77', q.at(.30, .5, .008), .36, k.num); z = t['top']; hatch(k, -.45, -.35, z, .32); optic(k, .30, .30, z, .8); ball(-.05, 0, z + .02, .16, hot, (1, 1, .5)); torus((-.05, 0, z + .03), (0, 0, 1), .19, .035, k.brass); box(1.24, 0, 2.16, .60, .80, .62, k.paint2, .07); [box(1.26 + d, -.42, 2.16, .06, .02, .30, hot, 0) for d in (-.13, 0, .13)]
    if part == 'barrel':
        cyl((0, -.42, 0), (0, .42, 0), .46, k.bpaint, bevel=.05); cyl((.2, 0, 0), (1.7, 0, 0), .30, k.bpaint, r2=.25, bevel=.04); torus((1.0, 0, 0), (1, 0, 0), .285, .035, k.brass); torus((1.68, 0, 0), (1, 0, 0), .26, .04, k.brass); cyl((1.6, 0, 0), (3.6, 0, 0), .16, k.gun, r2=.145); [box(2.55, .165 * math.cos(a), .165 * math.sin(a), 1.4, .035 + .03 * abs(math.sin(a)), .035 + .03 * abs(math.cos(a)), hot, 0) for a in (R(45), R(135), R(225), R(315))]
        cyl((3.45, 0, 0), (3.95, 0, 0), .20, k.gun, r2=.27, bevel=.04); [prism('beak', [(3.55, .18 * s), (3.95, .24 * s), (4.38, .13 * s), (4.02, .36 * s), (3.60, .32 * s)], -.07, .07, k.brass, .015) for s in (-1, 1)]; cyl((3.94, 0, 0), (3.965, 0, 0), .16, hot, bevel=0)


def overlord(k, part, phase=0):
    """The last one to buy: two guns, golden trim, a crown of missiles."""
    glow = emit('glow', (1, .55, .06), 2.6)
    if part == 'track': track(k, phase, [-2.60, -1.74, -.88, -.02, .84, 1.70, 2.52], .41, (3.14, .96, .36), (-3.22, .96, .38), w=1.0, y=1.36, spokes=6, style='spoke', pitch=.46); return
    if part == 'hull':
        clad(k, [ring(.5, -3.0, 2.8, .88, .05, .05), ring(1.05, -3.4, 3.4, .88, .05, .05), ring(1.42, -3.5, 3.6, .88, .05, .05)], k.paint2)
        h = clad(k, [ring(1.42, -3.60, 3.50, 1.92, .25, .5), ring(1.66, -3.70, 3.80, 1.98, .3, .8), ring(2.04, -3.35, 2.05, 1.74, .25, .4)], k.paint, t=.11, cuts={(0, 'near'): 5, (1, 'near'): 4, (1, 'front'): 2}, top=3, bolts=('front',), gap=.028)
        for a in (-3.12, -1.80, -.48, .84, 2.16):
            w = 1.24 if a < 2 else .86
            for s in (-1, 1): slab([(a, s * 2.04, 1.56), (a, s * 2.04, .98), (a + .24, s * 2.04, .70), (a + w - .24, s * 2.04, .70), (a + w, s * 2.04, .98), (a + w, s * 2.04, 1.56)][::-1 if s > 0 else 1], .14, k.paint, .015, .04)
            tube([(a + .06, -2.20, 1.00), (a + .27, -2.20, .76), (a + w - .27, -2.20, .76), (a + w - .06, -2.20, 1.00)], .034, k.brass); box(a + w / 2, -2.19, 1.26, w * .44, .02, .11, glow, .0)
        n = h[1, 'near']; tube([tuple(n.at(u, .04, .03).translation) for u in (0, .5, 1)], .04, k.brass); f = h[1, 'front']; [put(box(0, 0, 0, .62, .62, .12, k.paint2, .04), f.at(u, .5, .03)) for u in (.26, .74)]; [put(box(0, 0, 0, .40, .10, .02, glow, 0), f.at(u, .5, .16)) for u in (.26, .74)]
        for s in (-1, 1): prism('horn', [(3.40, .92), (4.05, 1.02), (4.42, 1.46), (3.92, 1.30), (3.42, 1.34)], s * 1.30 - .13, s * 1.30 + .13, k.steel, .03); lamp(k, 3.10, s * 1.18, 2.02); hook(k, 3.72, s * .5, 1.20)
        louvres(k, -3.15, -2.15, -1.0, 1.0, 2.16, 7); [exhaust(k, -3.35, y, 2.34, .19) for y in (-1.55, -1.15, 1.15, 1.55)]; crate(k, .40, -1.64, 2.15, .8, .30, .30)
    if part == 'turret':
        cyl((0, 0, 2.04), (0, 0, 2.18), 1.45, k.core, bevel=.02)
        t = clad(k, [ring(2.14, -1.90, 1.55, 1.40, .45, .6), ring(2.40, -2.35, 1.90, 1.66, .6, .8), ring(3.02, -2.10, 1.25, 1.42, .5, .6), ring(3.24, -1.70, .75, 1.08, .4, .45)], k.paint, t=.10, gap=.026, cuts={(1, 'near'): 3}, top=2, bolts=('nose_n',))
        q = t[1, 'near']; tube([tuple(q.at(u, .05, .03).translation) for u in (0, .5, 1)], .038, k.brass); tube([tuple(t[1, 'nose_n'].at(u, .05, .03).translation) for u in (0, 1)], .038, k.brass)
        st = [(.24 * (1 if i % 2 == 0 else .42) * math.sin(i * math.pi / 5), .24 * (1 if i % 2 == 0 else .42) * math.cos(i * math.pi / 5)) for i in range(10)]
        def star(): m = bmesh.new(); m.faces.new([m.verts.new((x, y, .012)) for x, y in st][::-1]); mesh('star', m, decal('gold', YELLOW), 0, smooth=False)
        inside(star, q.at(.50, .5)); z = t['top']
        for s in (-1, 1):  # missile boxes
            b = s * 1.02; box(-1.15, b, z + .36, 1.35, .62, .62, k.paint, .06); box(-.47, b, z + .36, .05, .54, .54, k.core, .02); [(cyl((-.60, b + dy, z + .36 + dz), (-.42, b + dy, z + .36 + dz), .105, k.dark, n=24, bevel=.01), cyl((-.50, b + dy, z + .36 + dz), (-.36, b + dy, z + .36 + dz), .075, k.redp, r2=.02, n=20, bevel=0)) for dy in (-.13, .13) for dz in (-.13, .13)]; tube([(-1.80, b - s * -.32, z + .66), (-.50, b - s * -.32, z + .66)], .03, k.brass); box(-1.15, b, z + .04, .5, .3, .16, k.dark, .03)
        hatch(k, .05, -.02, z, .38); optic(k, .52, -.52, z, .95); cyl((-1.15, 0, z), (-1.15, 0, z + .72), .08, k.dark, bevel=.01); box(-1.15, 0, z + .86, .14, .84, .30, k.paint2, .05); box(-1.07, 0, z + .86, .02, .72, .20, glow, 0); box(1.70, 0, 2.38, .70, 1.80, .98, k.paint, .11); box(1.98, 0, 2.38, .30, 1.52, .74, k.paint2, .07); smokes(k, .70, -1.55, 2.84, 3, .22); box(-2.55, 0, 2.62, .34, 2.1, .56, k.paint2, .07)
    if part == 'barrel':
        cyl((0, -.85, 0), (0, .85, 0), .58, k.bpaint, bevel=.06)
        for s in (-1, 1):
            y = s * .44; cyl((.25, y, 0), (1.75, y, 0), .34, k.bpaint, r2=.30, bevel=.05); [torus((x, y, 0), (1, 0, 0), .335, .035, k.brass) for x in (.95, 1.72)]; cyl((1.7, y, 0), (3.25, y, 0), .205, k.gun, r2=.19); cyl((2.2, y, 0), (2.6, y, 0), .26, k.bpaint, bevel=.04); box(3.45, y, 0, .74, .52, .52, k.gun, .09); [box(3.30 + i * .28, y, 0, .13, .58, .30, k.core, .02) for i in range(2)]; torus((3.82, y, 0), (1, 0, 0), .185, .04, k.brass); cyl((3.80, y, 0), (3.83, y, 0), .16, k.core, bevel=0)
        box(2.4, 0, 0, .30, .60, .20, k.dark, .04)


DESIGN = {f.__name__.upper(): f for f in (ranger, titan, falcon, phantom, thunder, inferno, viper, mammoth, glacier, saber, phoenix, overlord)}
FRAMES = 4


# ------------------------------------------------------------------ assembling and rendering
def objects(fn): return inside(fn, Matrix())
def make(name, paint, parts=('track', 'hull', 'turret', 'barrel'), phase=0.0, raise_=None):
    """Models the parts in the current scene; returns {part: objects}. The barrel stays at the origin unless raise_ is an angle."""
    k = Kit(name, paint); out = {}
    for p in parts:
        out[p] = objects(lambda: DESIGN[name](k, p, phase))
        if p == 'barrel' and raise_ is not None:
            for o in out[p]: o.matrix_world = Matrix.Translation((0, 0, PIVOT)) @ Matrix.Rotation(-R(raise_), 4, 'Y') @ o.matrix_world
    return out


def build(type, paint=None, barrel=9):
    """The whole tank at the origin, facing +x, about 7 x 3.7 x 4 units. paint: linear RGB or a ready material; left out = the tank's own colour."""
    paint = paint if paint is not None else lin(COLORS[type]); p = make(type, paint, raise_=barrel); return [o for v in p.values() for o in v]


def hdri(name, power, turn):
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); f = f'/root/bl/hdri/{name}.exr'
    if os.path.exists(f): img = k('ShaderNodeTexEnvironment', {0: k('ShaderNodeMapping', {0: (k('ShaderNodeTexCoord'), 0), 2: (0, 0, R(turn))})}, image=bpy.data.images.load(f)); col = k('ShaderNodeHueSaturation', {'Saturation': .7, 'Color': img})
    else: col = k.ramp((k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)}), 2), (0., (.1, .08, .06)), (.5, (.3, .3, .3)), (.55, (.8, .88, 1.)), (1., (.35, .5, .9)))
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: col, 1: power})})


def sun(az, el, e, col, size):
    """az: degrees from the camera's side towards its right; the light comes from there."""
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = e; d.color = col; d.angle = R(size); o = link(bpy.data.objects.new('sun', d)); a, h = R(az), R(el)
    o.rotation_euler = V(math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)).to_track_quat('Z', 'Y').to_euler()


def lights(yaw, soft=3, rim=130):  # at 150 the rim light mirrors off sloped roofs in the side view
    hdri('park', .50, yaw + 90); sun(yaw - 34, 48, 5.8, (1, .90, .76), soft); sun(yaw + rim, 32, 4.0, (.80, .90, 1), 6); sun(yaw + 58, 20, .8, (.86, .90, 1), 14)


def ground(catch=False):
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30); m, k = new_mat('ground'); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (.16, .13, .10, 1), 'Roughness': .95})); g = mesh('ground', bm, m, 0, smooth=False); g.is_shadow_catcher = catch
    if not catch: g.visible_camera = False
    return g


def scene(samples, exposure=0.0):
    s = reset(samples); s.view_settings.exposure = exposure; s.cycles.max_bounces = 4; s.cycles.use_auto_tile = False; _shared.clear(); return s


BW, BH = 280 / PPU, 100 / PPU  # barrel frame in units, the axis starts 20 px from its left edge
def frame(part, ppu):
    if part != 'barrel': camera(0, PIVOT + 10 / PPU, 480 / PPU, 320 / PPU, ppu, YAW, PITCH); return
    # the same lens as the hull, rolled so that the axis lies level in the picture
    o = camera(0, 0, BW, BH, ppu, YAW, PITCH); m = o.matrix_world.to_3x3(); ax = m.transposed() @ V(1, 0, 0); o.matrix_world = o.matrix_world @ Matrix.Rotation(math.atan2(ax.y, ax.x), 4, 'Z'); r = o.matrix_world.to_3x3() @ V(1, 0, 0); o.location = o.matrix_world.translation + r * (BW / 2 - 20 / PPU)


HERO_YAW = 38
def hero_camera(ppu=1.0):
    s = bpy.context.scene; d = bpy.data.cameras.new('h'); d.lens = 62; d.sensor_width = 36; d.clip_end = 200; o = link(bpy.data.objects.new('h', d)); a = R(HERO_YAW); at = V(.42, 0, 1.78); dirv = V(math.sin(a) * math.cos(R(9)), -math.cos(a) * math.cos(R(9)), math.sin(R(9)))
    o.location = at + dirv * 15.2; o.rotation_euler = dirv.to_track_quat('Z', 'Y').to_euler(); s.camera = o; s.render.resolution_x = round(900 * ppu); s.render.resolution_y = round(600 * ppu); return o


def main():
    OUT, mode = sys.argv[1], sys.argv[2]; names = sys.argv[3].split(',') if len(sys.argv) > 3 else list(DESIGN)
    for name, mode in [(n, m) for n in names for m in (('battle', 'hero') if mode == 'all' else (mode,))]:
        if mode == 'look':
            what = sys.argv[4] if len(sys.argv) > 4 else 'hero'; size = float(sys.argv[5]) if len(sys.argv) > 5 else .5
            for w in ('hero', 'battle') if what == 'both' else (what,):
                scene(16); hero = w == 'hero'; make(name, lin(COLORS[name]), raise_=9 if hero else 20); ground(hero); lights(*((HERO_YAW, 9, 152) if hero else (YAW,))); hero_camera(size) if hero else frame('hull', PPU * size); shot(f'{OUT}/look-{w}-{name}.png')
            continue
        # Painted parts are rendered with black and with mid grey paint. The difference is what the player's colour multiplies.
        for tag, paint in (('a', (0, 0, 0)), ('b', (.5, .5, .5))):
            if mode == 'hero': scene(40, -1); make(name, paint, raise_=9); ground(True); lights(HERO_YAW, 9, 152); hero_camera(); shot(f'{OUT}/hero-{name}-{tag}.png'); continue
            scene(40, -1); p = make(name, paint, ('track', 'hull', 'turret')); ground(); lights(YAW)
            def show(vis, hold=()):
                for q, obs in p.items():
                    for o in obs: o.visible_camera = q in vis or q in hold; o.is_holdout = q in hold
            frame('hull', PPU); show(('hull',), ('track',)); shot(f'{OUT}/tank-{name}-hull-{tag}.png'); show(('turret',)); shot(f'{OUT}/tank-{name}-turret-{tag}.png')
            scene(40, -1); make(name, paint, ('barrel',)); lights(YAW); frame('barrel', PPU); shot(f'{OUT}/tank-{name}-barrel-{tag}.png')
        if mode == 'battle':
            for i in range(FRAMES):
                scene(32, -1); p = make(name, (.2, .2, .2), ('track', 'hull'), i / FRAMES); ground(); lights(YAW); frame('hull', PPU)
                for o in p['hull']: o.visible_camera = False
                shot(f'{OUT}/tank-{name}-track-{i}.png')


if __name__ == '__main__': main()
