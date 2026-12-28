"""The hangar stage of the garage. Usage: python menu.py OUT [hangar] [scale] [samples]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
A = sys.argv; OUT = A[1]; ONLY = A[2].split(',') if len(A) > 2 and A[2] else ['hangar']; SC = float(A[3]) if len(A) > 3 else 1; SPP = int(A[4]) if len(A) > 4 else 48
HERE = os.path.dirname(os.path.abspath(__file__)); HDRI = os.environ.get('HDRI', '/root/bl/hdri'); os.makedirs(OUT, exist_ok=True)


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
    d = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', d)); o.location = (0, -21, 5.6); o.rotation_euler = (Vector((0, 4, 1.8)) - Vector(o.location)).to_track_quat('-Z', 'Y').to_euler(); d.lens = 34; s.camera = o; d.dof.use_dof = False
    s.render.resolution_x, s.render.resolution_y = round(1600 * SC), round(900 * SC); shot(f'{OUT}/ui-hangar.png')


for n in ONLY: {'hangar': hangar}[n]()
