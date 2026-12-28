"""Icons (4 x 4 units, 256 px) and supply gear. Part of shells.py, which runs this file."""


def cam4(): camera(0, 0, 4, 4, 64, 0, 0)
def W(f, rx=0, ry=40, rz=24, s=1.3, at=(0, 0, 0), acc=None):
    def go(): f(); pose(rx, ry, rz, s, at); lights(accent=acc); cam4()
    return go
def i_triple():
    for ry, at in ((66, (-.72, .5, .42)), (20, (.42, .5, -.78)), (43, (.12, -.4, .10))): m_dart(); pose(20, ry, 14, 1.18, at)
    lights(accent=((1, .5, .1), 90, (-1.5, -1.5, -1.6))); cam4()
def i_cluster():
    m_canister(True); pose(0, 40, 26, 1.12, (-.62, .3, -.62))
    for i, (x, z, a, y) in enumerate(((.72, 1.32, 66, 0), (1.38, .55, 18, -.4), (.62, .42, 42, -.8), (1.42, 1.42, 45, .4), (.02, 1.02, 85, .4))): m_bomblet(); pose(20 * i, a, 20, .98, (x, y, z))
    lights(accent=((1, .5, .1), 160, (.3, -.6, .3))); cam4()
def i_ice():
    m_ice(); pose(0, 42, 22, 1.22, (.12, -.7, .12)); i = ice_mat()
    for j, (a, l) in enumerate(((200, 1.5), (232, 1.1), (262, 1.5), (170, 1.2), (140, 1.5), (300, 1.15), (335, 1.35), (110, 1.05), (10, 1.0))): crystal((.35 * math.cos(R(a)), .5, .35 * math.sin(R(a))), (math.cos(R(a)), -.25, math.sin(R(a))), l, .27, i, j + 20)
    pose(); lights(accent=((.2, .6, 1), 120, (0, .2, -1.2))); cam4()
def i_emp():
    m_emp(); pose(0, 34, 20, 1.28); b = glow((.45, .78, 1), 16)
    for i, a in enumerate((15, 75, 128, 195, 250, 305)): d = Vector((math.cos(R(a)), -.25, math.sin(R(a)))); bolt(d * .80, d * 1.80, b, i + 2, .065, .26, 7, 1)
    pose(); lights(accent=((.2, .5, 1), 200, (0, -1.6, 0))); cam4()
def i_drill():
    m_drill(); pose(0, -38, 20, 1.22, (-.22, -.2, .30)); s = stone((.42, .23, .11)); t = stone((.24, .13, .07))
    for i, (x, z, r, y) in enumerate(((1.55, -1.25, .42, .5), (.42, -1.55, .46, .4), (1.05, -1.62, .36, -.5), (1.72, -.52, .22, .1), (-.28, -1.62, .24, -.2), (1.30, -.02, .13, 0), (.02, -1.02, .12, -.4), (1.74, .22, .09, 0))): lump((x, y, z), r, s if i % 2 else t, i + 3, amp=.16)
    pose(); lights(accent=((1, .45, .1), 70, (.9, -1.2, -.9))); cam4()
def i_bounce(): m_bounce(); pose(0, 24, 40, 1.46, (.44, 0, .48)); lights(accent=((.2, 1, .6), 60, (-1, -1.2, -1.2))); cam4()
def i_hole():
    ball(0, 0, 0, .76, horizon()); o = diskmesh(.56, 1.34, swirl_mat(9), .03); o.scale = (1.42, 1.42, 1.42); o.rotation_euler = (R(38), R(-22), 0); pose(); s = stone((.20, .15, .30))
    for i, (x, y, z, r) in enumerate(((-1.45, -.3, 1.05, .17), (1.35, -.4, -1.15, .20), (-.85, -.6, -1.35, .12), (1.05, .2, 1.38, .13), (-1.72, -.2, .52, .08))): lump((x, y, z), r, s, i, amp=.14, sub=4)
    pose(); lights(accent=((.6, .15, 1), 220, (0, -1.4, .2))); cam4()
def i_nuke():
    rng = np.random.default_rng(3); b = [(0, .6, -1.5 + i * .30, .34 - .03 * abs(i - 3)) for i in range(7)] + [(.98 * math.cos(a), .6 + .5 * math.sin(a), .88 + .06 * math.sin(3 * a), .60) for a in ring(7)] + [(0, .6, 1.22, .72)] + [(.75 * math.cos(a), .6 + .5 * math.sin(a), -1.62, .30) for a in ring(6, .3)]
    volume(b, (1.7, .85), 11, (.62, .40, .28), ((1, .13, .01), (1, .55, .10), 7.0, .04), 2.4, .10); m_nuke(); pose(0, -34, 22, .78, (-.55, -2.6, -.72)); lights(accent=((1, .4, .08), 260, (0, -.6, .1))); cam4()
def i_air():
    for x, z, y, s in ((-.92, .60, .4, .92), (.18, .98, .9, .80), (.55, -.02, -.4, 1.05)): m_bomb(); pose(20, -62, 16, s, (x, y, z))
    r = glow((1, .04, .06), 7); c = Vector((.1, .3, -1.42)); T = Matrix.Translation(c) @ Matrix.Rotation(R(18), 4, 'X')
    for o in (torus((0, 0, 0), (0, 0, 1), 1.55, .06, r), torus((0, 0, 0), (0, 0, 1), .85, .05, r), *[box(1.55 * math.cos(a), 1.55 * math.sin(a), 0, .55, .10, .08, r, .02, (0, 0, math.degrees(a))) for a in ring(4)]): bpy.context.view_layer.update(); o.matrix_world = T @ o.matrix_world
    pose(); lights(accent=((1, .1, .08), 160, (.1, -1, -1.1))); cam4()
def zig(pts, y, t, mat): return prism('bolt', pts, y - t / 2, y + t / 2, mat, .045, 3)
BOLT = [(.18, .55), (-.62, -.62), (-.08, -.50), (-.42, -1.85), (.78, -.18), (.20, -.30), (.72, .55)]
def i_storm():
    volume([(-1.05, .3, .85, .62), (-.35, .2, 1.18, .74), (.48, .3, 1.02, .72), (1.15, .3, .72, .55), (0, .1, .70, .62), (-.6, 0, .62, .5), (.6, 0, .58, .5)], (1.9, .75), 13, (.38, .44, .62), None, 2.2, .10)
    zig(BOLT, -1.2, .30, glow((1, .50, .03), 8)); zig([(x * .62 - .02, z * .86 - .06) for x, z in BOLT], -1.42, .06, glow((1, .88, .40), 12)); b = glow((.45, .75, 1), 16); bolt((-.95, -.6, .3), (-1.35, -.6, -1.15), b, 4, .06, .26, 8, 1); bolt((1.0, -.6, .3), (1.42, -.6, -.95), b, 8, .055, .26, 8, 1)
    pose(); lights(accent=((.45, .65, 1), 420, (0, -1.6, -.3))); cam4()
def i_poison():
    volume([(-1.0, .9, -.7, .72), (-.35, 1.1, -1.05, .72), (.5, 1, -1.0, .74), (1.1, 1, -.5, .62), (-1.15, 1, .15, .55), (1.0, 1.2, .35, .52), (-.6, 1.3, .8, .5)], (1.7, .95), 6, (.22, .52, .04), None, 2.4, .22); m_gas(); pose(0, 42, 24, 1.24, (.05, -.6, .12)); lights(accent=((.4, 1, .1), 260, (0, .1, -1.6))); cam4()
def i_meteor(): m_meteor(12); pose(20, -30, 0, 1.12, (.62, 0, -.62)); lights(accent=((1, .35, .05), 90, (-.8, -1.5, .8))); cam4()

# ------------------------------------------------------------------ items
def plus(c, s, mat, t=.22, y=0): a, b = s, s * .36; return prism('plus', [(c[0] + x, c[1] + z) for x, z in ((-b, -a), (b, -a), (b, -b), (a, -b), (a, b), (b, b), (b, a), (-b, a), (-b, b), (-a, b), (-a, -b), (-b, -b))], y - t, y + t, mat, .06, 4)
def i_repair():
    st = paint((.30, .34, .38), .30, 1, .2, .85); c = paint((.74, .78, .84), .20, .0, .3, 1.0, .85); n = 10; pts = []
    for i in range(n):
        for q, r in ((-.32, 1.02), (-.20, 1.34), (.20, 1.34), (.32, 1.02)): a = (i + q) / n * tau; pts.append((r * math.cos(a), r * math.sin(a)))
    prism('gear', pts, -.16, .16, st, .05); torus((0, -.17, 0), (0, 1, 0), .74, .07, glow((.10, 1, .30), 5)); pose(0, 0, 0, 1.12, (-.05, .5, .18))
    h = [(math.cos(a) * .56 + 1.22, math.sin(a) * .56) for a in np.linspace(R(45), R(155), 9)] + [(-1.22 - math.cos(a) * .50, math.sin(a) * .50) for a in np.linspace(R(155), R(35), 9)]
    jaw = lambda s: [(s * 1.72, .22), (s * 1.18, .24), (s * 1.06, 0), (s * 1.18, -.24), (s * 1.72, -.22)]
    up = [(1.60, .44), (1.40, .56), (1.15, .57), (.90, .46), (.70, .24), (-.70, .24), (-.90, .46), (-1.15, .57), (-1.40, .56), (-1.60, .44)]; o = [(1.62, .22)] + up + [(-1.62, .22), (-1.20, .24), (-1.08, 0), (-1.20, -.24), (-1.62, -.22)] + [(x, -z) for x, z in up[::-1]] + [(1.62, -.22), (1.20, -.24), (1.08, 0), (1.20, .24)]
    prism('spanner', o, -.15, .15, c, .06, 4); box(0, -.15, 0, 1.15, .05, .20, paint((.05, .42, .12), .3), .03); pose(0, 45, 8, 1.08, (0, -.45, 0)); plus((1.12, -1.12), .60, paint((.03, .62, .12), .22, .2, .9), .2, -1.0); plus((1.12, -1.12), .44, glow((.45, 1, .50), 6), .03, -1.22); pose(); lights(accent=((.1, 1, .3), 110, (.6, -2, -.6))); cam4()
def plate(outline, y, dome, mat, t=.12, n=14):
    """A domed plate with the given outline [(x, z)], bulging towards the camera."""
    bm = bmesh.new(); c = bm.verts.new((0, y - dome, 0)); rows = [[bm.verts.new((x * q, y - dome * (1 - q * q), z * q)) for x, z in outline] for q in np.linspace(0, 1, n)[1:]]; m = len(outline); [bm.faces.new((c, rows[0][i], rows[0][(i + 1) % m])) for i in range(m)]; [bm.faces.new((a[i], a[(i + 1) % m], b[(i + 1) % m], b[i])) for a, b in zip(rows, rows[1:]) for i in range(m)]
    o = mesh('plate', bm, mat); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = t; s.offset = 1; b = o.modifiers.new('b', 'BEVEL'); b.width = .03; b.segments = 3; b.limit_method = 'ANGLE'; return o
def crest(s):
    r = [(0, 1.62), (.35, 1.46), (.78, 1.33), (1.26, 1.30), (1.34, .80), (1.32, .20), (1.14, -.45), (.80, -1.02), (.40, -1.44), (0, -1.70)]; r = [Vector(p).lerp(Vector(q), t) for p, q in zip(r, r[1:]) for t in (0, .25, .5, .75)] + [Vector(r[-1])]; return [(x * s, z * s) for x, z in r] + [(-x * s, z * s) for x, z in r[-2:0:-1]]
def frame(outline, y, r, mat): return tube([(x, y, z) for x, z in outline + outline[:1]], r, mat)
def i_shield():
    c = chrome(); plate(crest(1.0), .10, .30, paint((.10, .13, .19), .3, 1, .2, .8), .2); frame(crest(1.0), -.02, .10, c); frame(crest(.80), -.13, .035, glow((.10, .55, 1), 9)); m, k = new_mat('glow'); lw = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 3)}); col = k.ramp(k('ShaderNodeMapRange', {0: (lw, 2), 1: -1.2, 2: 1.2, 3: 0.0, 4: 1.0}), (.0, (.004, .05, .42)), (.55, (.01, .20, .95)), (1.0, (.10, .62, 1))); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': .12, 'Coat Weight': 1.0, 'Emission Color': col, 'Emission Strength': .55})); plate(crest(.79), -.06, .42, m, .1)
    zigs = [(.52 * (1 if i % 2 == 0 else .42) * math.sin(i / 10 * tau), .22 + .52 * (1 if i % 2 == 0 else .42) * math.cos(i / 10 * tau)) for i in range(10)]; prism('star', zigs, -.66, -.42, paint((.95, .93, .85), .22, .2, .8), .03); [ball(x, -.14, z, .075, c) for x, z in ((1.1, 1.12), (-1.1, 1.12), (0, -1.42), (1.14, .1), (-1.14, .1))]; pose(0, 0, -16, 1.08); lights(accent=((.15, .5, 1), 120, (1.6, -2, -1.4))); cam4()
def i_teleport():
    d = paint((.10, .07, .19), .28, 1, .4, .75); v = glow((.70, .16, 1), 8)
    for a in ring(8, tau / 16):
        o = box(0, 0, 0, .98, .42, .34, d, .06); o.matrix_world = Matrix.Rotation(-a, 4, 'Y') @ Matrix.Translation((0, 0, 1.42)); q = box(0, 0, 0, .50, .05, .11, v, .02); q.matrix_world = Matrix.Rotation(-a, 4, 'Y') @ Matrix.Translation((0, -.22, 1.45)); w = box(0, 0, 0, .13, .50, .46, chrome(), .04); w.matrix_world = Matrix.Rotation(-a - tau / 16, 4, 'Y') @ Matrix.Translation((0, 0, 1.50))
    o = diskmesh(.02, 1.30, portal_mat(), .02); o.rotation_euler = (R(90), 0, 0); pose(0, 0, -22, 1.16); lights(accent=((.6, .2, 1), 160, (0, -1.6, 0))); cam4()
def portal_mat():
    m, k = new_mat('glow'); P = (k('ShaderNodeTexCoord'), 3); z = k('ShaderNodeSeparateXYZ', {0: P}); r = k('ShaderNodeVectorMath', {0: P}, operation='LENGTH'); a = k.math('ADD', k.math('ARCTAN2', (z, 1), (z, 0)), k.math('MULTIPLY', k.math('LOGARITHM', k.math('ADD', (r, 1), .06), 2.718), 2.6)); w = k.math('ADD', k.math('MULTIPLY', k.math('SINE', k.math('MULTIPLY', a, 4)), .5), .5)
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 3.0, 'Detail': 6.0}); s = k.math('ADD', k.math('MULTIPLY', w, .62), k.math('MULTIPLY', n, .45)); f = k('ShaderNodeMapRange', {0: (r, 1), 1: .0, 2: .75, 3: .55, 4: 0.0}); c = k.ramp(k.math('ADD', s, f), (.18, (.035, .004, .16)), (.48, (.30, .03, .85)), (.78, (.80, .30, 1)), (1.0, (1, .88, 1))); finish(k, k('ShaderNodeEmission', {'Color': c, 'Strength': 1.5})); return m
def i_double():
    m_shell(); pose(0, 62, 16, 1.22, (-.62, .8, .45)); m_shell(); pose(0, 118, -16, 1.22, (.62, 1.3, .45)); g = paint((1.0, .80, .30), .25, .0, .9, 0, .15); text('×2', 2.7, .20, g, .07); [setattr(o, 'location', (0, -.92, -.70)) for o in [bpy.context.scene.objects[-1]]]; bpy.data.curves[-1].offset = .05
    t = text('×2', 2.7, .16, paint((.30, .004, .008), .25, .2, .8), .20); t.location = (0, -.62, -.70); pose(); lights(accent=((1, .12, .04), 160, (0, -2, -1.6))); cam4()
def curl(z, x0, x1, r, up, mat, w=.13, y=0):
    """A gust: a straight stroke that rolls up at the end."""
    p = [(x0 + (x1 - x0) * t, y, z) for t in np.linspace(0, 1, 14)]; p += [(x1 + r * (1 - .55 * t) * math.sin(t * 5.2), y - .02 * t, z + up * (r - r * (1 - .55 * t) * math.cos(t * 5.2))) for t in np.linspace(.04, 1, 34)]
    n = len(p); cu = tube(p, w, mat); sp = cu.data.splines[0]; cu.data.use_fill_caps = True
    for i, q in enumerate(sp.points): q.radius = min(1, .15 + i / 9) * (1 - .35 * max(0, (i - n * .6) / (n * .4)))
    ball(*p[-1], w * .66, mat); return cu
def i_wind():
    m, k = new_mat('wind'); lw = k('ShaderNodeLayerWeight', {0: .4}); c = k.mix((lw, 1), (.62, .82, .95), (.95, .99, 1)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .16, 'Coat Weight': 1.0, 'Emission Color': (.18, .55, .85, 1), 'Emission Strength': .30}))
    curl(.52, -1.72, .55, .56, 1, m, .165); curl(.02, -1.30, 1.12, .36, 1, m, .14, .1); curl(-.50, -1.62, -.18, .46, -1, m, .15); pose(0, 0, -8, 1.0, (0, .3, .12))
    o = lambda s: [(s * math.cos(a), s * math.sin(a)) for a in ring(8, tau / 16)]; prism('sign', o(.86), -.10, .10, chrome(), .05); prism('sign2', o(.76), -.16, .0, paint((.80, .015, .02), .22, .3, .9), .04); box(0, -.18, 0, .92, .10, .25, paint((.95, .95, .93), .3, .2), .04); pose(0, 0, -10, .96, (1.0, -1.0, -1.02)); lights(); cam4()
def i_vision():
    g = paint((.13, .17, .075), .40, 1, .2); d = gun(); s = chrome()
    for y in (-.82, .82):
        L = [lathe([(-1.15, 0), (-1.15, .36), (-1.0, .42), (-.75, .42), (-.65, .48), (.10, .62), (.60, .72), (.60, 0)], g, .05), band(-.95, .22, .46, d), lathe([(.58, .60), (.58, .82), (.98, .82), (1.02, .76), (1.02, .64), (.90, .60)], d, .03, closed=True), band(.66, .06, .85, paint((.95, .45, .02), .3))]
        m, k = new_mat('glow'); P = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 3)}); r = k('ShaderNodeVectorMath', {0: k('ShaderNodeCombineXYZ', {1: (P, 1), 2: (P, 2)})}, operation='LENGTH'); c = k.ramp((r, 1), (.0, (.55, 1, 1)), (.20, (.02, .75, .95)), (.42, (.005, .22, .42)), (.64, (.0, .55, .80))); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (0, .02, .03, 1), 'Roughness': .05, 'Coat Weight': 1.0, 'Emission Color': c, 'Emission Strength': 1.15})); L.append(lathe([(.70, 0), (.70, .66), (.78, .62), (.86, .40), (.89, .15), (.90, 0)], m, .0))
        bpy.context.view_layer.update()
        for o in L: o.matrix_world = Matrix.Translation((0, y, 0)) @ o.matrix_world
    box(-.35, 0, .05, .85, .9, .32, g, .08); cyl((-.35, 0, -.30), (-.35, 0, .42), .20, d, bevel=.04); cyl((-.35, 0, .40), (-.35, 0, .52), .15, s); box(-.1, 0, .30, .5, .22, .2, glow((.10, .85, 1), 6), .03); pose(0, -14, 62, 1.08, (-.16, 0, .06)); lights(accent=((.1, .8, 1), 70, (.2, -2.5, -1.2))); cam4()
def i_fuel():
    r = paint((.78, .055, .012), .30, 1.0, .5, scale=2); d = gun(); y = paint((.95, .60, .02), .3); prism('can', [(-1.02, -1.55), (1.02, -1.55), (1.02, .78), (.62, 1.14), (-1.02, 1.14)], -.46, .46, r, .17, 6); prism('rim', [(-1.08, -1.60), (1.08, -1.60), (1.08, .80), (.65, 1.20), (-1.08, 1.20)], -.05, .05, d, .03)
    for a, b in (((-.68, -1.18), (.68, .52)), ((.68, -1.18), (-.68, .52))): tube([(a[0], -.47, a[1]), (b[0], -.47, b[1])], .10, r)
    pts = [(-.80, -1.30), (.80, -1.30), (.80, .64), (-.80, .64)]; tube([(x, -.46, z) for x, z in pts + pts[:1]], .055, r); prism('drop', [(.34 * math.sin(a) * (1 if math.cos(a) < 0 else (1 - math.cos(a)) ** .75), -.30 + .36 * math.cos(a) + (.28 * max(0, math.cos(a)) ** 2)) for a in np.linspace(0, tau, 41)[:-1]], -.68, -.50, y, .05)
    for q in (-.24, 0, .24): tube([(-.88, q, 1.05), (-.82, q, 1.48), (-.05, q, 1.48), (.02, q, 1.05)], .075, d)
    cyl((.50, 0, 1.02), (.78, 0, 1.36), .24, d); cyl((.76, 0, 1.34), (.90, 0, 1.51), .29, y); pose(0, -6, -28, 1.10, (0, 0, .02)); lights(accent=((1, .5, .1), 60, (1.5, -2, -1.5))); cam4()
def ammo_box(w, h, dp):
    g = paint((.15, .19, .06), .36, 1.0, .25, scale=2); d = gun(); y = paint((.95, .58, .02), .32, .9)
    box(0, 0, -h / 2, w, dp, .12, g, .03); [box(0, s * dp / 2, 0, w, .12, h, g, .04) for s in (-1, 1)]; [box(s * w / 2, 0, 0, .12, dp, h, g, .04) for s in (-1, 1)]; [box(sx * w / 2, sy * dp / 2, 0, .24, .24, h + .1, d, .04) for sx in (-1, 1) for sy in (-1, 1)]; box(0, -dp / 2 - .04, h / 2 - .10, w, .1, .14, d, .03); box(0, -dp / 2 - .04, -h / 2 + .08, w, .1, .14, d, .03); return g, d, y
def i_ammo():
    g, d, y = ammo_box(2.7, 1.25, 1.3); box(0, -.71, .02, 1.9, .06, .40, y, .03); [prism('c', [(x, -.17), (x + .17, -.17), (x + .34, .02), (x + .17, .21), (x, .21), (x + .17, .02)], -.765, -.72, d, .01) for x in (-.75, -.30, .15, .60 - .15)]; [cyl((s * 1.42, -.3, .1), (s * 1.42, .3, .1), .07, d) for s in (-1, 1)]; pose(0, 0, 0, 1, (0, 0, -.95))
    for x, y0, s in ((-.88, -.18, 1.0), (0, -.22, 1.06), (.88, -.18, 1.0), (-.44, .32, 1.02), (.44, .32, 1.02)): m_shell(); pose(0, 90, 0, s * 1.05, (x, y0, .28 + (.12 if y0 > 0 else 0)))
    m = Matrix.Rotation(R(10), 4, 'X') @ Matrix.Rotation(R(20), 4, 'Z') @ Matrix.Scale(1.10, 4); bpy.context.view_layer.update()
    for o in bpy.context.scene.objects: o.matrix_world = Matrix.Translation((0, 0, .02)) @ m @ o.matrix_world
    lights(accent=((1, .6, .2), 60, (1.5, -2.5, -1))); cam4()

# ------------------------------------------------------------------ skills
def i_wall():
    st = paint((.30, .33, .37), .32, 1.0, .2, .85, scale=2); d = gun(); o = paint((.92, .36, .015), .3, 1.0, .3); w = [(-.72, -1.50), (.72, -1.50), (.80, -1.30), (.80, 1.18), (.58, 1.50), (-.58, 1.50), (-.80, 1.18), (-.80, -1.30)]
    def tower(x, y, s, rz):
        prism('t', w, -.10, .10, st, .06, 4); prism('t2', [(a * .82, b * .86) for a, b in w], -.22, -.05, st, .06, 4); box(0, -.24, .82, .86, .08, .17, glow((.10, .55, 1), 6), .03); box(0, -.23, .82, 1.02, .10, .33, d, .05)
        for z in (-.98, -.55, -.12): prism('v', [(-.56, z - .02), (0, z + .30), (.56, z - .02), (.56, z - .24), (0, z + .08), (-.56, z - .24)], -.32, -.18, o, .03)
        c = chrome(); [ball(a * .92, -.12, b * .93, .055, c) for a, b in w]; pose(0, 0, rz, s, (x, y, 0))
    tower(-1.05, .5, .98, -26); tower(1.05, .5, .98, 26); tower(0, -.4, 1.18, 0); lights(accent=((1, .5, .1), 50, (0, -2.5, -1.6))); cam4()
def i_over():
    g = paint((1.0, .42, .02), .20, .5, .7, .9, .6); e = glow((1, .85, .35), 10)
    for x, s in ((-.78, .84), (.40, 1.12)): v = [(-.62, 1.32), (.02, 1.32), (.95, 0), (.02, -1.32), (-.62, -1.32), (.26, 0)]; prism('chev', v, -.24, .24, g, .10, 5); prism('core', [(-.28, 1.12), (-.06, 1.12), (.70, 0), (-.06, -1.12), (-.28, -1.12), (.44, 0)], -.30, -.2, e, .03); pose(0, 0, -20, s, (x, -.3 * s, 0))
    lights(accent=((1, .35, .05), 120, (-1.6, -1.5, -.8))); cam4()
def i_cloak():
    m = cloth((.060, .022, .155), trans=.0); bm = bmesh.new(); N, M = 96, 60; Z = np.linspace(-1.75, 1.62, M)
    def rad(z): return np.interp(z, [-1.75, -1.2, -.75, -.35, .1, .6, 1.05, 1.4, 1.62], [1.62, 1.50, 1.12, .96, 1.02, .98, .74, .36, .04])
    g = [[bm.verts.new((r * math.sin(a) * (1 + .05 * math.sin(a * 9 + z) * max(0, .3 - z)), -r * math.cos(a) * .85 + .22 * max(0, z) ** 1.5, z + .10 * math.cos(a) * (z > .4))) for a in ring(N)] for z in Z for r in (float(rad(z)),)]
    for i in range(M - 1):
        for j in range(N):
            v = (g[i][j], g[i][(j + 1) % N], g[i + 1][(j + 1) % N], g[i + 1][j]); c = sum((q.co for q in v), Vector()) / 4; w = .66 * (1 - .30 * max(0, (c.z - .2)) / .9) 
            if c.y < 0 and (c.x / w) ** 2 + ((c.z - .22) / .98) ** 2 < 1: continue
            bm.faces.new(v)
    o = mesh('hood', bm, m); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = .14; q.offset = 1; u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = 1; t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = .8; w = o.modifiers.new('d', 'DISPLACE'); w.texture = t; w.strength = .10
    pts = []
    for a in ring(60): z = .22 + .99 * math.sin(a); x = .67 * (1 - .30 * max(0, z - .2) / .9) * math.cos(a); r = float(rad(z)); pts.append((x, -math.sqrt(max(0, r * r - x * x)) * .85 + .22 * max(0, z) ** 1.5 - .07, z + .10 * (z > .4)))
    tube(pts + pts[:1], .062, glow((.50, .10, 1), 5)); ball(0, .05, .15, .84, emit('dark', (.004, .002, .010), 1), (.95, .8, 1.1)); e = glow((.80, .42, 1), 12)
    for s in (-1, 1): prism('eye', [(s * .12, .16), (s * .48, .40), (s * .44, .18), (s * .26, .08)], -.84, -.74, e, .02)
    lathe([(-.06, 0), (-.06, .20), (.06, .20), (.06, 0)], brass(), .02).matrix_world = Matrix.Translation((0, -1.02, -.92)) @ Matrix.Rotation(R(90), 4, 'Z'); pose(0, 0, -18, .98, (0, 0, .14)); lights(rim=(.65, .45, 1), accent=((.5, .15, 1), 50, (0, -2.4, .4))); cam4()
def i_pulse():
    d = gun(); c = copper(); s = chrome(); b = glow((.45, .78, 1), 16); T = Matrix.Rotation(R(-90), 4, 'Y')
    L = [lathe([(-1.5, 0), (-1.5, .80), (-1.30, .80), (-1.18, .56), (-1.05, .50), (-1.05, 0)], d, .05), band(-1.4, .06, .83, glow((.1, .5, 1), 7)), lathe([(-1.05, 0), (-1.05, .22), (.55, .16), (.55, 0)], paint((.05, .11, .35), .3), .02), *[torus((-.92 + i * .185, 0, 0), (1, 0, 0), .42 - i * .014, .095, c) for i in range(8)], lathe([(.50, 0), (.50, .34), (.62, .34), (.62, 0)], d, .03), ball(.95, 0, 0, .50, glow((.10, .45, 1), 6)), torus((.95, 0, 0), (1, 0, 0), .52, .07, s), torus((.95, 0, 0), (0, 1, 0), .52, .05, s), torus((.95, 0, 0), (0, 0, 1), .52, .05, s)]; bpy.context.view_layer.update()
    for o in L: o.matrix_world = T @ o.matrix_world
    for i, a in enumerate((20, 78, 135, 172, 48, 108)): v = Vector((math.cos(R(a)), -.35, math.sin(R(a)))); bolt(Vector((0, 0, .95)) + v * .42, Vector((0, 0, .95)) + v * (1.25 if i < 4 else .95), b, i + 21, .06, .26, 7, 1)
    pose(-10, 0, 0, 1.12, (0, 0, -.12)); w = glow((.12, .55, 1), 9)
    for r, t, z in ((1.08, .10, -.62), (1.66, .075, -.80)): torus((0, 0, z), (0, -.36, 1), r, t, w)
    pose(); lights(accent=((.2, .55, 1), 260, (0, -1.4, .9))); cam4()
def i_flame():
    d = gun(); g = brass(); r = paint((.72, .05, .012), .3, 1, .4); lathe([(-1.6, 0), (-1.6, .22), (-.95, .22), (-.90, .34), (-.10, .36), (.0, .30), (.25, .30), (.60, .46), (.70, .46), (.70, .36), (.45, .22), (.45, 0)], d, .03); band(-.50, .50, .38, r, .03); band(-.02, .08, .37, g); band(-.92, .10, .37, g); [band(x, .05, .315, g) for x in (.10, .20)]
    [turn(box(-.5, 0, .40, .36, .10, .05, d, .015), a) for a in ring(8)]; tube([(-1.5, 0, -.24), (-1.0, 0, -.58), (-.4, 0, -.60), (.0, 0, -.36)], .07, copper()); lathe([(.44, 0), (.44, .24), (.47, .24), (.47, 0)], glow((1, .6, .15), 14), 0); pose(0, 28, 14, 1.15, (-.72, 0, -.92)); lights(accent=((1, .45, .08), 260, (.6, -1.2, .1))); cam4()
def i_eye():
    s = paint((.34, .37, .42), .24, .9, .3, .85); a_ = glow((1, .42, .04), 8); d = gun()
    L = [lathe([(-.22, 1.10), (-.22, 1.42), (.12, 1.42), (.20, 1.34), (.20, 1.18), (.10, 1.10)], s, .04, closed=True), torus((.20, 0, 0), (1, 0, 0), 1.20, .035, a_), *[turn(box(0, 0, 1.42, .30, .20, .62, d, .05), a) for a in ring(4)], *[turn(box(.17, 0, 1.40, .05, .07, .42, a_, .01), a) for a in ring(4)], *[turn(box(.10, 0, 1.22, .08, .035, .16, s, .01), a) for a in ring(24)]]
    m, k = new_mat('glow'); P = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 3)}); r = k('ShaderNodeVectorMath', {0: k('ShaderNodeCombineXYZ', {1: (P, 1), 2: (P, 2)})}, operation='LENGTH'); an = k.math('ARCTAN2', (P, 1), (P, 2)); n = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeCombineXYZ', {0: k.math('MULTIPLY', k.math('SINE', an), 6), 1: k.math('MULTIPLY', k.math('COSINE', an), 6), 2: (r, 1)}), 'Scale': 1.5, 'Detail': 4.0}); q = k.math('ADD', (r, 1), k.math('MULTIPLY', k.math('SUBTRACT', n, .5), .28))
    c = k.ramp(q, (.0, (.0, .0, .0)), (.24, (.004, .002, .001)), (.28, (1, .75, .22)), (.46, (1, .30, .02)), (.66, (.40, .05, .005)), (.80, (.012, .010, .012)), (1.0, (.012, .014, .02))); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (.01, .01, .012, 1), 'Roughness': .05, 'Coat Weight': 1.0, 'Emission Color': c, 'Emission Strength': 1.3})); L.append(lathe([(-.20, 0), (-.20, 1.10), (-.05, 1.05), (.12, .72), (.20, .35), (.22, 0)], m, 0)); pose(0, 0, 74, 1.02, (-.05, 0, -.05)); lights(accent=((1, .5, .1), 60, (.5, -2.4, -1.4))); cam4()
def i_fly():
    m_fly(); pose(24, 26, 22, 1.22, (.18, 0, .10)); lights(); camera(0, 0, 4, 4, 64, 0, 14)

ICONS = {'w-STANDARD': W(m_shell, 0, 42, 24, 1.42, (.30, 0, .28), ((1, .5, .1), 60, (-1.8, -1, -1.8))), 'w-HEAVY': W(m_heavy, 0, 40, 26, 1.20, (.28, 0, .26), ((1, .3, .05), 90, (-1.8, -1, -1.8))), 'w-TRIPLE': i_triple, 'w-CLUSTER_BOMB': i_cluster, 'w-NAPALM': W(m_napalm, 0, 40, 26, 1.24, (.12, 0, .05), ((1, .4, .05), 220, (-1.0, -1.6, -1.8))),
    'w-ICE': i_ice, 'w-EMP': i_emp, 'w-DRILL': i_drill, 'w-BOUNCE': i_bounce, 'w-BLACK_HOLE': i_hole, 'w-NUKE': i_nuke, 'w-AIR_STRIKE': i_air, 'w-LIGHTNING': i_storm, 'w-POISON': i_poison, 'w-METEOR': i_meteor,
    'i-REPAIR': i_repair, 'i-SHIELD': i_shield, 'i-TELEPORT': i_teleport, 'i-DOUBLE': i_double, 'i-WIND_STOP': i_wind, 'i-VISION': i_vision, 'i-FUEL': i_fuel, 'i-AMMO': i_ammo,
    's-SHIELD_WALL': i_wall, 's-OVERDRIVE': i_over, 's-CLOAK': i_cloak, 's-PULSE': i_pulse, 's-FLAME_LINE': i_flame, 's-BALLISTIC_EYE': i_eye, 'fly': i_fly}


# ------------------------------------------------------------------ supply gear
def g_crate():
    g = paint((.17, .215, .065), .38, 1.0, .25, scale=1.6); d = gun(); y = paint((.95, .55, .02), .32, 1.0); t = cloth((.52, .36, .17), trans=0); s = chrome(); box(0, 0, 1.45, 2.7, 2.7, 2.5, g, .07); box(0, 0, 2.78, 2.86, 2.86, .26, g, .07); box(0, 0, .12, 2.86, 2.86, .24, d, .06)
    for sx in (-1, 1):
        for sy in (-1, 1): box(sx * 1.33, sy * 1.33, 1.45, .34, .34, 2.75, d, .06)
        for q in (0, 1): f = (lambda x, z, w, h, e, m, b=.02, q=q: box(x, -1.36 - e, z, w, .10, h, m, b) if q == 0 else box(1.36 + e, x, z, .10, w, h, m, b)); f(sx * .72, 1.45, .26, 2.62, .05, t); f(sx * .72, 2.06, .40, .30, .10, s, .04); f(sx * .72, 2.06, .22, .13, .13, d, .02)
        box(sx * .72, 0, 2.93, .26, 2.9, .06, t, .02)
    box(0, -1.40, 1.35, 1.10, .08, 1.45, d, .05); box(1.40, 0, 1.35, .08, 1.10, 1.45, d, .05); box(0, -1.42, .52, 1.08, .10, .22, y, .02); box(1.42, 0, .52, .10, 1.08, .22, y, .02); pose()
    for x in (-.32, 0, .32): m_shell(); pose(0, 90, 0, .46, (x, -1.52, 1.38)); m_shell(); pose(0, 90, 0, .46, (1.52, x, 1.38))
    tube([(-.35, 0, 2.95), (-.30, 0, 3.12), (.30, 0, 3.12), (.35, 0, 2.95)], .06, s); pose(); lights(); camera(.0, 1.50, 4.0, 4.0, 96, 26, 16)
def g_chute():
    m = cloth((.86, .15, .02), (.88, .85, .76), 6, .38); d = metal('rope', (.55, .50, .40), .8, 0); bm = bmesh.new(); N, M = 144, 26; G = 12
    def pt(t, a): e = abs(math.sin(a * G / 2)); r = 3.75 * math.sin(t) * (1 - .085 * (1 - e) * min(1, t * 1.4)); return (r * math.cos(a), r * math.sin(a), 3.0 + 3.05 * math.cos(t) + .20 * e * min(1, t) - .30 * (1 - e) * (t / 1.6) ** 4)
    g = [[bm.verts.new(pt(t, a)) for a in ring(N)] for t in np.linspace(.09, 1.62, M)]; [bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][(j + 1) % N], g[i][(j + 1) % N])) for i in range(M - 1) for j in range(N)]; mesh('c', bm, m); s = metal('seam', (.22, .10, .05), .8, 0)
    for a in ring(G): tube([Vector(pt(t, a)) * 1.002 for t in np.linspace(.09, 1.62, 16)], .022, s); tube([pt(1.62, a), (0, 0, .10)], .024, d)
    tube([Vector(pt(1.62, a)) for a in ring(N + 1)] , .035, s); torus(pt(.09, 0)[0:0] or (0, 0, 6.05), (0, 0, 1), .34, .05, s); ball(0, 0, .12, .13, gun()); pose(); lights(); a = bpy.data.lights
    for l in a: l.energy *= 2.2; l.size *= 1.6
    camera(0, 3.25, 8, 6.5, 40, 0, 6)
def g_plane():
    """Our own transport: a deep belly between two tail booms, high wing, two big propellers, a loading ramp at the back."""
    b = paint((.19, .24, .14), .42, 1.0, .25, scale=.8); u = paint((.62, .60, .50), .45, .9, .2, scale=.8); d = gun(); o = paint((.90, .30, .015), .32, .8, .5, scale=1); gl = glass_mat((.10, .22, .30), .04, 1.3, 0, 0.0); s = chrome()
    hull([(-6.6, .55, .55, .30), (-5.6, .20, 1.10, .85), (-3.5, -.05, 1.35, 1.25), (0, -.10, 1.42, 1.35), (3.6, -.10, 1.38, 1.30), (5.4, -.18, 1.12, 1.02), (6.6, -.40, .68, .62), (7.25, -.55, .10, .10)], b, 64, 2.8); hull([(-6.0, -.30, .5, .30), (-4.6, -.75, 1.05, .62), (-1, -.95, 1.20, .60), (3.5, -.95, 1.18, .58), (6.0, -.80, .62, .36), (6.9, -.66, .10, .08)], u, 56, 2.6)
    hull([(3.2, .85, .30, .10), (3.9, .98, .92, .38), (4.8, .85, .98, .40), (5.7, .42, .84, .34), (6.3, .10, .30, .10)], gl, 48, 2.8); [box(x, y, .78, .10, .10, 1.1, b, .03, (0, 28, 0)) for x in (4.35, 5.05) for y in (-.93, .93)]; tube([(3.6, -.98, .62), (5.6, -.86, .30)], .07, b)
    for x in (-2.6, -1.3, 0, 1.3): cyl((x, -1.52, .28), (x, -1.30, .28), .30, d); cyl((x, -1.56, .28), (x, -1.40, .28), .20, glow((1, .72, .30), 5))
    box(-3.95, -1.33, .15, .34, .16, 1.9, o, .02, (0, 12, 0)); box(-3.40, -1.38, .15, .16, .16, 1.9, u, .02, (0, 12, 0)); box(2.45, -1.42, -.10, .95, .12, 1.75, d, .05); box(2.45, -1.46, -.10, .82, .12, 1.62, b, .04); box(-5.9, 0, -.10, 1.6, 1.6, .12, d, .03, (0, -32, 0)); [cyl((x, -.95, -1.45), (x, -.55, -1.45), .34, metal('tyre', (.02, .02, .02), .8, 0), bevel=.08) for x in (-.9, -.1, 4.6)]; hull([(-1.8, -1.05, .20, .10), (-.5, -1.15, .45, .38), (.9, -1.05, .20, .10)], b).location = (0, -1.0, 0)
    for y in (-1, 1):
        w = wing([(2.1, 0), (-1.3, 0), (-.55, 8.4), (.95, 8.4)], y, 1.42, .75, .42, b, .12); wing([(1.0, 7.2), (-.62, 7.2), (-.55, 8.45), (.95, 8.45)], y, 2.06, .1, .32, o, .08)
        L = [hull([(-10.6, .55, .16, .28), (-7, .20, .30, .38), (-2, .05, .52, .62), (1.4, .05, .66, .72), (3.1, .05, .60, .62), (3.5, .05, .42, .44)], b, 48, 2.3), lathe([(3.45, 0), (3.45, .36), (3.7, .33), (4.05, .16), (4.15, 0)], o, .04), torus((3.42, 0, .05), (1, 0, 0), .52, .08, s), cyl((1.0, -.35 * 1, -.55), (-.2, -.45, -.66), .15, d), prism('fin', [(-9.2, .7), (-10.1, 3.15), (-10.9, 3.25), (-11.35, 2.9), (-11.0, .4)], -.11, .11, b, .07), prism('fin2', [(-9.96, 2.72), (-10.1, 3.17), (-10.9, 3.27), (-11.38, 2.92), (-11.32, 2.62)], -.125, .125, o, .05), prism('rud', [(-10.55, .7), (-10.62, 2.6), (-10.70, 2.6), (-10.63, .7)], -.13, .13, d, .01)]
        p, k = new_mat('prop'); r = k('ShaderNodeVectorMath', {0: (k('ShaderNodeTexCoord'), 3)}, operation='LENGTH'); finish(k, k('ShaderNodeMixShader', {0: k.ramp((r, 1), (.0, .55), (.8, .20), (.93, .20), (.94, .60), (.985, .60), (1.0, 0.0)), 1: k('ShaderNodeBsdfTransparent'), 2: k('ShaderNodeBsdfDiffuse', {'Color': (.55, .56, .55, 1)})}))
        q = cyl((3.78, 0, .05), (3.80, 0, .05), 1.0, p, bevel=0); q.scale = (2.0, 2.0, 1); L.append(q)
        for a in ring(4, .5 if y < 0 else 1.0): e = box(3.80, 0, .05, .06, .22, 1.8, d, .03); e.matrix_world = Matrix.Translation((3.80, 0, .05)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, 0, .95)); L.append(e)
        bpy.context.view_layer.update()
        for e in L: e.matrix_world = Matrix.Translation((0, y * 3.0, .85)) @ e.matrix_world
    wing([(-10.1, -3.1), (-11.2, -3.1), (-11.2, 3.1), (-10.1, 3.1)], 1, 1.9, 0, .20, b, .06); ball(-11.3, -3.0, 4.0, .10, glow((1, .08, .05), 12)); ball(.2, -8.5, 2.2, .14, glow((1, .08, .05), 12)); pose(0, 0, 0, .94); lights()
    for l in bpy.data.lights: l.energy *= 8; l.size *= 3; l.size_y *= 3
    for o_ in bpy.context.scene.objects:
        if o_.type == 'LIGHT': o_.location *= 2.6
    camera(-2.1, 1.75, 24, 7.5, 40, 14, 12)
GEAR = dict(crate=g_crate, chute=g_chute, plane=g_plane)
