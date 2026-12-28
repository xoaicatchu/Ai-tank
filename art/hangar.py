"""The workshop behind the menus. Usage: python hangar.py OUT [scale]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
OUT = sys.argv[1]; SC = float(sys.argv[2]) if len(sys.argv) > 2 else 1
s = reset(72); s.view_settings.exposure = -.35; random.seed(4)
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: (.30, .45, .75, 1), 1: .22})})
steel = metal('steel', (.16, .19, .23), .45, .7, wear=.5, bump=.3, scale=1); dark = metal('dark', (.045, .055, .07), .5, .6, wear=.5, scale=1); wall = metal('wall', (.10, .125, .155), .6, .2, bump=.3, scale=.8); yel = metal('yel', (.75, .42, .03), .5, 0, wear=.6, bump=.3, scale=1); oliv = metal('ol', (.14, .17, .07), .6, 0, wear=.7, bump=.4, scale=1); red = metal('red', (.45, .05, .025), .45, 0, wear=.6, scale=1); wood = metal('wood', (.26, .15, .065), .8, 0, bump=.9, scale=.8); rub = metal('rub', (.02, .02, .022), .85, 0, bump=.5)
lamp = emit('lamp', (1, .80, .55), 16); cool = emit('cool', (.45, .75, 1), 9)
# polished concrete with joints, stains and a painted bay
m, k = new_mat('floor'); P = (k('ShaderNodeNewGeometry'), 0); q = k('ShaderNodeSeparateXYZ', {0: P}); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .28, 'Detail': 9.0, 'Roughness': .65}); j = k.math('LESS_THAN', k.math('MINIMUM', k.math('FRACT', k.math('MULTIPLY', (q, 0), .2)), k.math('FRACT', k.math('MULTIPLY', (q, 1), .2))), .008)
ax = k.math('ABSOLUTE', (q, 0)); ay = k.math('ABSOLUTE', k.math('SUBTRACT', (q, 1), 1.2)); ins = k.math('MULTIPLY', k.math('LESS_THAN', ax, 10.4), k.math('LESS_THAN', ay, 6.4)); inn = k.math('MULTIPLY', k.math('LESS_THAN', ax, 10.0), k.math('LESS_THAN', ay, 6.0)); line = k.math('MULTIPLY', k.math('SUBTRACT', ins, inn), k.ramp(n, (.36, 0.0), (.46, .85))); st = k.math('GREATER_THAN', k.math('FRACT', k.math('MULTIPLY', k.math('ADD', (q, 0), (q, 1)), .7)), .5)
c = k.mix(k.ramp(n, (.3, 0.0), (.7, 1.0)), (.085, .095, .11), (.17, .18, .195)); c = k.mix(j, c, (.02, .022, .026)); c = k.mix(line, c, k.mix(st, (.80, .46, .03), (.03, .03, .035))); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': k('ShaderNodeMapRange', {0: n, 1: .3, 2: .7, 3: .16, 4: .48}), 'Normal': k('ShaderNodeBump', {'Strength': .12, 'Distance': .1, 'Height': n})})); box(0, 20, -.5, 140, 90, 1, m, 0)
# back wall: ribbed panels, frames, a big open door with evening light
Y = 26
for x in range(-60, 61): box(x, Y, 11, .8, .5, 22, wall, .12) if abs(x) > 11 else None
box(0, Y, 19.5, 23, .5, 6, wall, .1)
for x in (-11.6, 11.6): box(x, Y - .4, 8, 1.2, 1.2, 17, yel, .08)
box(0, Y - .4, 16.6, 24.4, 1.2, 1.2, yel, .08)
sm, k = new_mat('sky'); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)}); g = k.ramp(k.math('MULTIPLY', (z, 2), .05), (.0, (1, .55, .22)), (.35, (.95, .62, .42)), (1.0, (.22, .42, .80))); k('ShaderNodeOutputMaterial', {0: k('ShaderNodeEmission', {0: g, 1: .62})}); box(0, 90, 20, 160, .2, 60, sm, 0)
for i in range(9): h = random.uniform(1.5, 4); bx = -26 + i * 6.4; prism('hill', [(bx - 11, 0), (bx - 2, h * 1.6), (bx + 3, h * 1.3), (bx + 12, 0)], 70 + i % 3 * 3, 72 + i % 3 * 3, metal('hl', (.10, .11, .17), 1, 0), .1)
for sx in (-1, 1): box(sx * 36, Y + .5, 11, 49, .2, 24, dark, 0)
# columns and roof trusses
for y in (-2, 8, 18):
    for sx in (-1, 1):
        X = sx * 23; box(X, y, 10, .3, 1.5, 22, steel, .04); box(X - .6, y, 10, .2, 1.8, 22, steel, .04); box(X + .6, y, 10, .2, 1.8, 22, steel, .04); box(X, y - .95, 1.6, 1.7, .1, 3.2, yel, .03)
    tube([(-23, y, 19), (23, y, 19)], .28, steel); tube([(-23, y, 21.5), (23, y, 21.5)], .28, steel); [tube([(-23 + i * 4.6, y, 19), (-20.7 + i * 4.6, y, 21.5), (-18.4 + i * 4.6, y, 19)], .16, steel) for i in range(10)]
    for x in (-15, -5, 5, 15): cyl((x, y - 2, 17.6), (x, y - 2, 18.7), 1.3, dark, r2=.35); cyl((x, y - 2, 17.55), (x, y - 2, 17.65), 1.05, lamp); tube([(x, y - 2, 18.6), (x, y - 2, 21)], .05, dark)
# gantry crane, racks, crates, barrels, tyres, tool chests
box(0, 14, 17.3, 46, 1.2, 1.1, yel, .06); box(7, 14, 16.2, 2.6, 1.8, 1.3, dark, .1); tube([(7, 14, 15.6), (7, 14, 11.5)], .07, dark); torus((7, 14, 11), (0, 1, 0), .5, .13, steel)
for sx, x0 in ((-1, -19), (1, 17.5)):
    for lv in (3.2, 6.4): box(x0, 21, lv, 9, 2.6, .18, steel, .03)
    for dx in (-4.4, 4.4): [box(x0 + dx, 21 + dy, 4.2, .22, .22, 8.6, red, .03) for dy in (-1.2, 1.2)]
    for i in range(16): z = (0, 3.3, 6.5)[i % 3]; h = random.uniform(.9, 1.9); box(x0 - 3.9 + (i // 3) * 1.55 + random.uniform(0, .2), 21 + random.uniform(-.4, .3), z + h / 2, random.uniform(1, 1.4), 1.6, h, random.choice((oliv, wood, dark, yel, oliv)), .05)
def crate(x, y, z, s, mat, a=0):
    box(x, y, z + s / 2, s, s, s, mat, .04, (0, 0, a))
    for d in (-1, 1): box(x, y, z + s / 2 + d * s * .43, s * 1.05, s * 1.05, s * .12, mat, .03, (0, 0, a))
crate(-17, 9, 0, 3, wood, 8); crate(-13.8, 11, 0, 2.6, oliv, -10); crate(-16.6, 9.2, 3.2, 2.2, oliv, 20); crate(17.2, 11, 0, 3.2, oliv, -14); crate(13.9, 13, 0, 2.3, wood, 12)
for x, y, c in ((-19.6, 4, red), (-18, 3.2, red), (-19, 2, oliv), (18.6, 5, oliv), (20, 4, red)): cyl((x, y, 0), (x, y, 2.5), .78, c, bevel=.06); [torus((x, y, z), (0, 0, 1), .79, .05, c) for z in (.85, 1.65)]
for i in range(4): torus((14.6, 7, .35 + i * .68), (0, 0, 1), 1.05, .36, rub)
box(19.4, .5, 1.5, 3, 1.6, 2.6, red, .08); [box(19.4, -.33, .7 + i * .48, 2.7, .08, .4, metal('dr', (.5, .06, .03), .35, 0), .02) for i in range(5)]
# large shells standing in a rack on the left
for i in range(6): X = -21.5 + i * 1.0; cyl((X, 6.4, 0), (X, 6.4, 2.6), .36, metal('br', (.75, .46, .14), .25, 1), bevel=.03); cyl((X, 6.4, 2.6), (X, 6.4, 3.7), .34, red if i % 2 else oliv, r2=.05)
for sx in (-1, 1): box(sx * 22.2, 5, 12.5, .2, 22, .25, cool, 0)
def area(x, y, z, sx, sy, e, col, rot): d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx; d.size_y = sy; d.energy = e; d.color = col; o = link(bpy.data.objects.new('a', d)); o.location = (x, y, z); o.rotation_euler = [R(v) for v in rot]
area(0, 0, 17, 14, 10, 4200, (1, .90, .76), (0, 0, 0)); area(-16, 6, 16, 6, 6, 1800, (1, .80, .55), (0, 0, 0)); area(16, 8, 16, 6, 6, 1800, (1, .80, .55), (0, 0, 0)); area(0, 30, 9, 22, 15, 2300, (1, .66, .38), (-78, 0, 0)); area(0, -30, 14, 30, 12, 2600, (.55, .75, 1), (68, 0, 0))
d = bpy.data.cameras.new('c'); d.lens = 34; d.sensor_width = 36; d.dof.use_dof = True; d.dof.focus_distance = 27; d.dof.aperture_fstop = .35; o = link(bpy.data.objects.new('c', d)); o.location = (0, -27, 6.6); o.rotation_euler = (R(87), 0, 0); s.camera = o; s.render.resolution_x = round(1920 * SC); s.render.resolution_y = round(1200 * SC); s.cycles.max_bounces = 5; s.render.film_transparent = False; shot(OUT + '/hangar.png')
