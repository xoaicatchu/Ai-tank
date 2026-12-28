"""Logo lockup, emblem and the hangar stage of the menus. Usage: python menu.py OUT [logo,emblem,hangar] [scale] [samples]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
A = sys.argv; OUT = A[1]; ONLY = A[2].split(',') if len(A) > 2 and A[2] else ['logo', 'emblem', 'hangar']; SC = float(A[3]) if len(A) > 3 else 1; SPP = int(A[4]) if len(A) > 4 else 48
HERE = os.path.dirname(os.path.abspath(__file__)); HDRI = os.environ.get('HDRI', '/root/bl/hdri'); os.makedirs(OUT, exist_ok=True)
FONT = os.path.join(HERE, '../apps/web/node_modules/@fontsource/saira-condensed/files/saira-condensed-latin-800-normal.woff2')


def sky_light(file, power, spin=0, tint=(1, 1, 1)):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); m = k('ShaderNodeMapping', {'Vector': (k('ShaderNodeTexCoord'), 0), 'Rotation': (0, 0, R(spin))})
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: k.mix(1, k('ShaderNodeTexEnvironment', {0: m}, image=bpy.data.images.load(f'{HDRI}/{file}.exr')), tint, 'MULTIPLY'), 1: power})})


def lamp(kind, loc, at, e, col=(1, 1, 1), size=1.0, size_y=None):
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = col; o = link(bpy.data.objects.new('l', d)); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'AREA':
        d.size = size
        if size_y: d.shape = 'RECTANGLE'; d.size_y = size_y
    elif kind == 'SPOT': d.spot_size = R(size); d.spot_blend = .7; d.shadow_soft_size = .4
    else: d.shadow_soft_size = size
    return o


def brushed(name, hi, lo, rough=.26):
    """Cast metal: long scratches, darker towards the foot of each letter, chipped on the edges."""
    m, k = new_mat(name); co = (k('ShaderNodeTexCoord'), 3); z = k('ShaderNodeSeparateXYZ', {0: co}); st = k('ShaderNodeMapping', {'Vector': co, 'Scale': (.7, 14., 1.)}); a = k('ShaderNodeTexNoise', {'Vector': st, 'Scale': 3.0, 'Detail': 8.0, 'Roughness': .7}); b = k('ShaderNodeTexNoise', {'Vector': co, 'Scale': 2.2, 'Detail': 9.0, 'Roughness': .66}); d = k('ShaderNodeTexNoise', {'Vector': co, 'Scale': 16.0, 'Detail': 6.0})
    col = k.mix(k('ShaderNodeMapRange', {0: (z, 1), 1: .05, 2: 1.0, 3: 0., 4: 1.}), lo, hi); col = k.mix(k.ramp(b, (.40, .55), (.60, 0.)), col, tuple(c * .42 for c in lo))
    h = k.math('ADD', k.math('MULTIPLY', a, .5), k.math('MULTIPLY', k.ramp(b, (.44, 0.), (.52, 1.)), .5))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Metallic': 1.0, 'Roughness': k('ShaderNodeMapRange', {0: b, 1: .35, 2: .65, 3: rough + .16, 4: rough - .06}), 'Normal': k('ShaderNodeBump', {'Strength': .35, 'Distance': .02, 'Height': k.math('ADD', h, k.math('MULTIPLY', d, .3))})})); return m


def letters(text, size, x, y, z, depth, bevel, mat, offset=0.0, spacing=1.0, shear=.20):
    cu = bpy.data.curves.new('t', 'FONT'); cu.font = bpy.data.fonts.load(FONT, check_existing=True); cu.body = text; cu.size = size; cu.extrude = depth; cu.bevel_depth = bevel; cu.bevel_resolution = 0 if bevel > .03 else 2; cu.offset = offset; cu.space_character = spacing; cu.shear = shear
    o = link(bpy.data.objects.new('t', cu), mat); o.location = (x, y, z); return o


def emblem(x, y, r, steel, gold, dark):
    """A ring of track links around an upright shell with two chevrons for wings."""
    made = []; n = 18
    for i in range(n):
        a = i / n * math.tau; w = math.tau * r / n
        for m, rr, sx, sy, sz, z in ((steel, r, w * .80, r * .24, .16, .06), (steel, r * 1.02, w * .30, r * .30, .24, .10), (dark, r * .98, w * 1.02, r * .10, .10, .02)):
            o = box(0, 0, 0, sx, sy, sz, m, .02); o.matrix_world = Matrix.Translation((x + rr * math.cos(a), y + rr * math.sin(a), z)) @ Matrix.Rotation(a - math.pi / 2, 4, 'Z'); made.append(o)
    made.append(cyl((x, y, -.16), (x, y, -.02), r * .97, dark, bevel=.02)); made.append(torus((x, y, 0), (0, 0, 1), r * .80, r * .035, gold))
    # the shell: a turned profile, standing up
    prof = [(0, .70), (.045, .66), (.10, .52), (.145, .34), (.165, .16), (.168, .05), (.150, .045), (.150, .01), (.175, .005), (.175, -.46), (.155, -.47), (.155, -.50), (.185, -.51), (.185, -.56), (0, -.56)]; bm = bmesh.new(); rings = [[bm.verts.new((x + p * r * 1.25 * math.cos(t / 48 * math.tau), y + h * r - r * .06, .10 + p * r * 1.25 * math.sin(t / 48 * math.tau))) for t in range(48)] for p, h in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(48): bm.faces.new((a[i], a[(i + 1) % 48], b[(i + 1) % 48], b[i]))
    me = mesh('shell', bm, gold); me.data.materials.append(steel)
    for f in me.data.polygons: f.material_index = int(f.center.y - y > r * -.02 and f.center.y - y < r * .22 or f.center.y - y < -.50 * r)
    for s in (1, -1):  # wings
        for j in range(3):
            q = 1 - j * .20; pts = [(.27, .10 - j * .20), (.66 * q, .34 - j * .20), (.66 * q, .20 - j * .20), (.27, -.05 - j * .20)]; bm = bmesh.new(); lo = [bm.verts.new((x + s * a * r, y + b * r, -.02)) for a, b in pts]; hi = [bm.verts.new((x + s * a * r, y + b * r, .12)) for a, b in pts]
            for i in range(4): bm.faces.new((lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]))
            bm.faces.new(lo[::-1]); bm.faces.new(hi); mesh('wing', bm, steel, .025, 2)


def plate_view(w, h, cx, cy, px):
    """Looks straight down on the lockup, which lies in the x-y plane."""
    s = bpy.context.scene; d = bpy.data.cameras.new('c'); d.type = 'ORTHO'; d.ortho_scale = max(w, h); o = link(bpy.data.objects.new('c', d)); o.location = (cx, cy, 20); s.camera = o; s.render.resolution_x, s.render.resolution_y = round(w * px * SC), round(h * px * SC)


def logo(with_text=True):
    s = reset(SPP); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - High Contrast'; s.view_settings.exposure = .55
    sky_light('studio', .75, 40, (.8, .9, 1.1)); steel = brushed('steel', (.80, .83, .88), (.30, .34, .42)); gold = brushed('gold', (1.0, .66, .20), (.78, .28, .035), .24); dark = metal('dark', (.018, .022, .032), .42, .85, wear=.35, bump=.3, scale=3)
    lamp('AREA', (-5, 7, 7), (0, 0, 0), 900, (1, .93, .82), 4); lamp('AREA', (6, -7, 5), (1, 0, 0), 420, (.45, .65, 1), 5); lamp('AREA', (2, 9, 2.0), (2, 0, 0), 520, (1, .97, .9), 9, 1.2)
    if with_text:
        for text, size, x, y, mat, sp in (('TANK', 2.34, 1.42, -.02, steel, 1.12), ('LEGENDS', 1.60, 1.16, -1.22, gold, 1.02)):
            letters(text, size, x, y, 0, .13, .055, mat, spacing=sp); letters(text, size, x, y, -.32, .10, .05, dark, offset=.08, spacing=sp)
    emblem(0, .22, 1.16, steel, gold, dark)
    if with_text: plate_view(6.4, 3.1, 1.80, .22, 150)
    else: plate_view(2.8, 2.8, 0, .22, 92)
    shot(f'{OUT}/ui-{"logo" if with_text else "emblem"}.png')


def hangar():
    """An empty service bay with a lit turntable: the 3/4 tank picture is put on it by the page."""
    s = reset(SPP); s.render.film_transparent = False; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - High Contrast'; s.view_settings.exposure = .75; s.cycles.max_bounces = 6; random.seed(4)
    sky_light('warehouse', .10, 0, (.6, .8, 1.2)); wall = metal('wall', (.055, .072, .095), .55, .4, wear=.4, bump=.3, scale=.7); dark = metal('dark', (.022, .028, .038), .45, .7, wear=.5, scale=1); steel = metal('steel', (.22, .25, .29), .34, .95, wear=.6, bump=.25, scale=1.2); yel = metal('yel', (.62, .30, .02), .5, 0, wear=.7, bump=.3, scale=1); oliv = metal('oliv', (.09, .11, .05), .6, 0, wear=.7, bump=.4, scale=1); red = metal('red', (.34, .03, .016), .45, 0, wear=.6, scale=1); rub = metal('rub', (.012, .012, .013), .85, 0, bump=.5)
    warm = emit('warm', (1, .66, .34), 12); cool = emit('cool', (.42, .74, 1), 16); amber = emit('amber', (1, .50, .10), 9)
    # polished floor, worn, with joints and hazard lines around the bay
    m, k = new_mat('floor'); Pn = (k('ShaderNodeNewGeometry'), 0); q = k('ShaderNodeSeparateXYZ', {0: Pn}); a = k('ShaderNodeTexNoise', {'Vector': Pn, 'Scale': .35, 'Detail': 9.0, 'Roughness': .68}); b = k('ShaderNodeTexNoise', {'Vector': Pn, 'Scale': 3.0, 'Detail': 8.0, 'Roughness': .7}); joint = k.math('LESS_THAN', k.math('MINIMUM', k.math('FRACT', k.math('MULTIPLY', (q, 0), .22)), k.math('FRACT', k.math('MULTIPLY', (q, 1), .22))), .007)
    col = k.mix(k.ramp(a, (.36, 0.), (.64, 1.)), (.032, .038, .046), (.085, .092, .10)); col = k.mix(joint, col, (.004, .004, .005)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Roughness': k('ShaderNodeMapRange', {0: k.math('ADD', a, k.math('MULTIPLY', b, .35)), 1: .45, 2: .95, 3: .07, 4: .55}), 'Normal': k('ShaderNodeBump', {'Strength': .10, 'Distance': .03, 'Height': b})}))
    box(0, 10, -.5, 90, 70, 1, m, 0)
    # turntable: machined plate, light ring, teeth
    cyl((0, 0, 0), (0, 0, .34), 6.4, dark, n=128, bevel=.08); cyl((0, 0, .30), (0, 0, .42), 5.7, steel, n=128, bevel=.04); torus((0, 0, .37), (0, 0, 1), 6.05, .075, cool, 160); torus((0, 0, .42), (0, 0, 1), 4.3, .03, dark, 128); torus((0, 0, .42), (0, 0, 1), 5.4, .03, dark, 128)
    for i in range(48): t = i / 48 * math.tau; o = box(6.42 * math.cos(t), 6.42 * math.sin(t), .16, .22, .40, .22, yel if i % 2 else dark, .02); o.rotation_euler = (0, 0, t)
    for i in range(24): t = i / 24 * math.tau; ball(5.05 * math.cos(t), 5.05 * math.sin(t), .42, .07, dark)
    # the back: tall door with a glowing slit, ribs, gantry
    for i in range(-7, 8): box(i * 4.2, 19.5, 7, .7, 1.2, 15, dark, .08); box(i * 4.2 + 2.1, 20, 7, 3.6, .5, 15, wall, .04); [box(i * 4.2 + 2.1, 19.7, z, 3.4, .3, .22, dark, .03) for z in (2.2, 5.2, 8.2, 11.2)]
    for x in (-7.6, 7.6): box(x, 18.6, 6.5, 1.1, 1.0, 13, steel, .1); box(x, 18.05, 6.5, .16, .1, 11.5, amber, 0)
    box(0, 18.6, 12.6, 16.4, 1.1, 1.5, steel, .1); box(0, 18.3, 5.8, 14.2, .5, 11.8, wall, .05)
    for i in range(7): box(0, 18.0, 1.0 + i * 1.75, 14.0, .22, .16, dark, .03)
    for i in range(12): o = box(-6.6 + i * 1.2, 17.98, .55, .5, .1, 1.3, yel if i % 2 else dark, .01, (0, 24, 0))
    for y in (-2, 6, 14):  # roof trusses with lamps
        for z in (13.2, 15): box(0, y, z, 60, .35, .35, dark, .04)
        for i in range(-10, 10): tube([(i * 3, y, 13.2), (i * 3 + 1.5, y, 15), (i * 3 + 3, y, 13.2)], .09, dark)
        for x in (-12, -4, 4, 12): box(x, y, 12.7, 3.6, .9, .25, dark, .05); box(x, y, 12.55, 3.3, .6, .06, warm if y == 14 else cool, 0)
    for z in (11.2,): box(0, 10.5, z, 60, 1.0, 1.0, yel, .08); box(5.2, 10.5, z - .9, 2.4, 1.6, 1.0, dark, .1); cyl((5.2, 10.5, z - 1.2), (5.2, 10.5, z - 4.4), .06, steel); torus((5.2, 10.5, z - 4.8), (0, 1, 0), .36, .10, steel)
    # shelves, crates, drums and shells on both sides
    def crate(x, y, z, a, r=0): box(x, y, z + a * .4, a * 1.5, a, a * .8, oliv, .05, (0, 0, r)); [box(x + dx * a, y, z + a * .4, .10, a * 1.05, a * .86, dark, .02, (0, 0, r)) for dx in (-.45, .45)]
    for x, y, z, a, r in ((-12.6, 12, 0, 2.6, 8), (-12.2, 12.2, 2.1, 2.0, -5), (-15.6, 9.5, 0, 2.4, 20), (-16.4, 13, 0, 3, 0), (13, 12.4, 0, 2.6, -8), (16.4, 11, 0, 2.8, 12), (16.2, 11.4, 2.3, 2.0, -6)): crate(x, y, z, a, r)
    for x, y, c in ((-9.6, 13.4, red), (-9.9, 15.0, yel), (10.2, 14.0, red), (10.8, 12.2, dark)): cyl((x, y, 0), (x, y, 2.2), .72, c, bevel=.06); [torus((x, y, z), (0, 0, 1), .73, .05, c) for z in (.7, 1.5)]
    brass = metal('brass', (.75, .42, .10), .25, 1, scale=2)
    for i in range(7): x = 12 + i * .62; cyl((x, 8.6, 0), (x, 8.6, 1.5), .22, brass, bevel=.03); cyl((x, 8.6, 1.5), (x, 8.6, 2.3), .20, steel, r2=.03, bevel=.02)
    for x, y in ((-13.4, 7.4), (-14.8, 6.8)): [torus((x, y, .3 + i * .5), (0, 0, 1), .95, .28, rub) for i in range(3)]
    lamp('SPOT', (-5, -5, 13), (0, 0, 1), 6500, (1, .90, .76), 48); lamp('SPOT', (7, 7, 13), (0, 0, 1), 7500, (.50, .74, 1), 50); lamp('SPOT', (0, 2, 13), (0, 0, 0), 2600, (1, .95, .9), 55); lamp('AREA', (0, 15.5, 11.5), (0, 19, 4), 900, (1, .60, .30), 13, 1); lamp('AREA', (-15, 9, 9), (-14, 12, 0), 500, (1, .72, .42), 4); lamp('AREA', (15, 8, 9), (14, 12, 0), 500, (.5, .75, 1), 4)
    d = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', d)); o.location = (0, -21, 5.6); o.rotation_euler = (Vector((0, 4, 1.8)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); d.lens = 34; s.camera = o; d.dof.use_dof = True; d.dof.focus_distance = 20; d.dof.aperture_fstop = .35
    s.render.resolution_x, s.render.resolution_y = round(1600 * SC), round(900 * SC); shot(f'{OUT}/ui-hangar.png')


for n in ONLY: {'logo': logo, 'emblem': lambda: logo(False), 'hangar': hangar}[n]()
