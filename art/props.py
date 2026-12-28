"""Props, shells and supply gear. Usage: python props.py OUT props|shells|gear [NAMES]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); _argv = sys.argv; sys.argv = [sys.argv[0], sys.argv[1], '']
import land; from land import *; from kit import *; from flat import *
sys.argv = _argv; OUT, GROUP = sys.argv[1], sys.argv[2]


def key(sun=3.8, sky=.62): studio(sun, sky)
def box_cam(w, h, ppu=4.0, pitch=9): camera(0, h / 20 - .1, w / 10, h / 10, ppu * 10, 0, pitch)  # w, h in game px; ground on the bottom edge


def rock(seed, x, z, sx, sy, sz, mat):
    rng = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
    planes = [(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(.2, .8))).normalized(), rng.uniform(.62, .92)) for _ in range(15)]
    for v in bm.verts:
        n = v.co.normalized()
        for p, d in planes:
            q = n.dot(p)
            if q > 0: v.co = v.co * min(1, d / (v.co.dot(p))) if v.co.dot(p) > d else v.co
    ob = mesh('rock', bm, mat); ob.scale = (sx, sy, sz); ob.location = (x, 0, z); t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = .35; m = ob.modifiers.new('d', 'DISPLACE'); m.texture = t; m.strength = .13; return ob
def lin(c): return tuple(a ** 2.2 for a in c)
def rock_mat(col, top=None): return toon('rock', tuple(min(1, a * 1.35 + .02) for a in col), tones=(.50, .76, 1.05), edge=.10)
def leaf_mat(a, b, hi): return toon('leaf', tuple(min(1, c * 1.7) for c in b), tones=(.42, .70, 1.12), cuts=(.34, .66), edge=0)
def leaves(rng, centres, n, size, mat, flat=.0):
    """Foliage as round clumps, all one shape so that only the crown gets an outline."""
    bm = bmesh.new()
    for x, y, z, r in centres: bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r * .92, matrix=Matrix.Translation((x, y, z)))
    return mesh('leaves', bm, mat)
def branch(rng, p, d, r, l, mat, depth, tips):
    q = p + d * l; mid = (p + q) / 2 + Vector(rng.normal(size=3)) * l * .06; tube([p, mid, q], r, mat); tips.append((*q, depth))
    if depth:
        for _ in range(rng.integers(2, 4)): e = (d + Vector(rng.normal(size=3)) * .62 + Vector((0, 0, .15))).normalized(); branch(rng, q, e, r * .62, l * rng.uniform(.62, .85), mat, depth - 1, tips)


def prop(name, v):
    rng = np.random.default_rng(v * 13 + len(name)); key(); random.seed(v + 1); bark = metal('bark', (.115, .072, .042), .9, 0, bump=.9, scale=1.2); conc = metal('conc', (.30, .28, .26), .9, 0, bump=.8, scale=1.5); rust = metal('rust', (.11, .050, .028), .85, .25, wear=.35, bump=.9, scale=1.6); steel = metal('st', (.55, .57, .60), .35, .8, wear=.4, scale=2); gold = metal('gd', (.75, .45, .12), .3, .9)
    if name == 'tree':
        tips = []; branch(rng, Vector((0, 0, -.2)), Vector((.04, 0, 1)), .26, 2.6, bark, 3, tips); c = [(x, y * .8, z, .95) for x, y, z, q in tips if q < 2]; leaves(rng, c, 9000, .30, leaf_mat((.045, .12, .012), (.10, .20, .018), (.17, .27, .035)))
    if name == 'pine':
        cyl((0, 0, -.2), (0, 0, 2), .28, bark, n=16); green = leaf_mat(0, (.030, .125, .075), 0); snow = toon('snow', (.86, .93, 1), tones=(.62, .84, 1.05), edge=0)
        for i in range(5): z = 1.1 + i * 1.62; r = 2.45 - i * .44; cyl((0, 0, z), (.06 * v, 0, z + 2.6 - i * .16), r, green, r2=.03, n=18); cyl((0, 0, z + 1.35 - i * .06), (.06 * v, 0, z + 2.68 - i * .16), r * .50, snow, r2=.03, n=18)
    if name == 'bush': leaves(rng, [(rng.uniform(-1.5, 1.5), rng.uniform(-.5, .5), rng.uniform(.0, 1.1), .62) for _ in range(12)], 3600, .26, leaf_mat((.045, .13, .012), (.09, .19, .02), (.16, .27, .04)))
    if name == 'grass':
        m = leaf_mat((.06, .15, .012), (.13, .22, .02), (.24, .33, .05))
        for i in range(70): x = rng.uniform(-1.2, 1.2); h = rng.uniform(.5, 1.35); l = rng.uniform(-.5, .5); bm = bmesh.new(); a = [bm.verts.new((x + l * t * t + s * .055 * (1 - t), rng.uniform(-.3, .3) * 0 + i * .008, h * t)) for t in (0, .5, .97) for s in (-1, 1)]; [bm.faces.new((a[j], a[j + 1], a[j + 3], a[j + 2])) for j in (0, 2)]; mesh('g', bm, m, smooth=False)
    if name in ('rock', 'moonrock', 'icerock', 'sandrock', 'lavarock'):
        m = {'rock': lambda: rock_mat((.30, .29, .27), (.10, .17, .03)), 'moonrock': lambda: rock_mat((.42, .42, .46)), 'icerock': lambda: rock_mat((.22, .30, .40), (.88, .93, 1)), 'sandrock': lambda: rock_mat((.46, .22, .09), (.66, .40, .18)), 'lavarock': lambda: rock_mat((.10, .065, .065))}[name]()
        rock(v * 5 + 1, -.35, .75, 1.35, .9, 1.25, m); rock(v * 5 + 2, 1.05, .40, .8, .7, .72, m); rock(v * 5 + 3, -1.6, .12, .42, .4, .38, m)
    if name == 'cactus':
        m = toon('cac', (.115, .34, .11), edge=.05); sp = metal('sp', (.8, .72, .5), .6, 0)
        def limb(pts, r):
            pts = [Vector(p) for p in pts]; N = 22
            for a in range(9):
                t = a / 9 * math.tau; tube([(p.x + r * .62 * math.cos(t), p.y + r * .62 * math.sin(t), p.z) if abs((pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).x) < .5 else (p.x, p.y + r * .62 * math.sin(t), p.z + r * .62 * math.cos(t)) for i, p in enumerate(pts)], r * .46, m)
            for p in (pts[-1],): ball(*p, r * 1.0, m, (1, 1, .9))
            for i in range(60): a = rng.uniform(0, 7); s = rng.integers(0, len(pts) - 1); q = pts[s].lerp(pts[s + 1], rng.random()); d = Vector((math.cos(a), math.sin(a), .2)); tube([q + d * r, q + d * (r + .14)], .010, sp)
        s = 1 if v % 2 else -1; limb([(0, 0, -.2), (0, 0, 2), (0, 0, 4), (0, 0, 5.4)], .52); limb([(0, 0, 2.0), (s * .9, 0, 2.05), (s * 1.3, 0, 2.5), (s * 1.3, 0, 3.7)], .32); limb([(0, 0, 2.9), (-s * .8, 0, 2.95), (-s * 1.15, 0, 3.3), (-s * 1.15, 0, 4.2)], .30)
    if name == 'bones':
        m = metal('bone', (.74, .66, .50), .7, 0, bump=.5, scale=2)
        for i in range(6): x = -1.4 + i * .5; h = 1.5 - abs(i - 2.5) * .22; [tube([(x + .12 * math.sin(t * 1.5), s * h * .7 * math.sin(t * 2.2), h * 1.05 * math.sin(t * 1.55 + .25)) for t in np.linspace(0, 1.25, 9)], .075, m) for s in (-1, 1)]
        tube([(-1.8, 0, .4), (0, 0, .62), (1.5, 0, .4)], .13, m); ball(1.75, -.1, .38, .42, m, (1.25, .8, .85)); ball(1.95, -.42, .45, .11, metal('d', (.02, .015, .01), 1, 0))
    if name == 'deadtree': tips = []; branch(rng, Vector((0, 0, -.2)), Vector((.08, 0, 1)), .24, 2.2, metal('char', (.035, .026, .024), .9, 0, bump=.9, scale=1.5), 4, tips)
    if name == 'lamp': cyl((0, 0, 0), (0, 0, .5), .2, rust); tube([(0, 0, 0), (.1, 0, 3), (.25, 0, 6), (.5, 0, 6.9), (1.0, 0, 7.05)], .085, rust); box(1.35, 0, 6.98, .9, .34, .16, rust, .05); box(1.4, 0, 6.88, .6, .26, .05, emit('l', (1, .7, .3), 6 if v % 2 else .3), 0)
    if name == 'wreck':
        for s in (-1, 1):
            for x in (-2.3, 2.2): cyl((x, s * .95, .45), (x, s * .7, .45), .46, metal('tyre', (.02, .02, .02), .9, 0)); cyl((x, s * .99, .45), (x, s * .7, .45), .26, rust)
        loft('b', [(.45, -3.6, 3.5, 1.0, .2), (.9, -3.7, 3.65, 1.05, .25), (1.35, -3.5, 3.4, 1.0, .25)], rust, .10); loft('c', [(1.3, -2.1, 1.7, .95, .2), (2.25, -1.5, .8, .78, .2)], rust, .08); dk = metal('dk', (.015, .015, .018), .3, .2); prism('w', [(-1.75, 1.42), (-1.42, 2.1), (-.42, 2.1), (-.42, 1.42)], -.97, -.90, dk, .02); prism('w', [(-.28, 1.42), (-.28, 2.1), (.66, 2.1), (1.3, 1.42)], -.97, -.90, dk, .02)
    if name == 'rubble':
        for i in range(26): x = rng.normal() * 1.2; box(x, rng.uniform(-.6, .6), max(0, .9 - abs(x) * .5) * rng.random() + .1, rng.uniform(.3, 1.2), rng.uniform(.3, .8), rng.uniform(.15, .55), conc, .04, tuple(rng.uniform(-45, 45, 3)))
        [tube([(x, 0, .3), (x + .2, -.1, 1.3), (x + rng.uniform(-.3, .6), -.1, 1.7)], .035, rust) for x in (-.9, .1, .8)]
    if name == 'dome':
        m = metal('w', (.75, .77, .80), .35, .1, wear=.3, scale=2); cyl((0, 0, 0), (0, 0, .5), 3.9, m, bevel=.1); ball(0, 0, .45, 3.6, glass('g', (.10, .22, .34)), (1, 1, 1.02)); [tube([(3.66 * math.cos(t) * math.cos(a), 3.66 * math.cos(t) * math.sin(a), .45 + 3.72 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 14)], .085, m) for a in np.linspace(0, math.tau, 13)[:-1]]
        [torus((0, 0, .45 + 3.72 * math.sin(t)), (0, 0, 1), 3.66 * math.cos(t), .08, m) for t in (.45, .9)]; box(0, -3.75, .75, 1.2, .5, 1.3, m, .1); box(0, -4.02, .7, .7, .05, .9, emit('d', (.3, .75, 1), 3), 0); [ball(3.9 * math.cos(a), 3.9 * math.sin(a), .42, .09, emit('r', (1, .2, .1), 8)) for a in np.linspace(0, math.tau, 9)]
    if name == 'dish':
        [cyl((x, y, 0), (0, 0, 2.7), .09, steel) for x, y in ((-1.1, -.6), (1.1, -.6), (0, 1.0))]; ball(0, 0, 2.75, .28, steel); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=3); bmesh.ops.delete(bm, geom=[x for x in bm.verts if x.co.z > -2.25], context='VERTS'); o = mesh('dish', bm, metal('w', (.72, .74, .78), .45, .1)); sol = o.modifiers.new('s', 'SOLIDIFY'); sol.thickness = .08
        q = Matrix.Translation((0, 0, 3.4)) @ Matrix.Rotation(R(-42 if v % 2 else 42), 4, 'Y') @ Matrix.Rotation(R(20), 4, 'X') @ Matrix.Translation((0, 0, 2.7)); o.matrix_world = q; f = q @ Vector((0, 0, -1.2)); [tube([q @ Vector((1.7 * math.cos(a), 1.7 * math.sin(a), -2.4)), f], .04, steel) for a in (0, 2.1, 4.2)]; ball(*f, .16, gold)


SIZES = dict(tree=(92, 104), pine=(62, 104), bush=(50, 28), grass=(34, 18), rock=(52, 32), moonrock=(52, 32), icerock=(52, 32), sandrock=(52, 32), lavarock=(52, 32), cactus=(44, 66), bones=(50, 24), deadtree=(84, 88), lamp=(46, 80), wreck=(84, 32), rubble=(66, 26), dome=(92, 56), dish=(64, 70))


# ------------------------------------------------------------------ shells: 40 x 26 px, nose along +x
def shell(name):
    key(3.8, .75); st = metal('st', (.45, .46, .48), .28, 1, scale=3); dk = metal('dk', (.05, .052, .058), .4, .8, wear=.6, scale=3); br = metal('br', (.80, .48, .13), .25, 1, scale=3); P = lambda c, r=.38: metal('p', c, r, .1, wear=.5, scale=3)
    def bullet(l, r, body, tip, fins=0):
        cyl((-l * .5, 0, 0), (l * .12, 0, 0), r, body, bevel=.04); n = 10
        bm = bmesh.new(); prof = [(l * .12 + l * .38 * t, r * math.sqrt(max(0, 1 - t ** 1.9))) for t in np.linspace(0, 1, n)]; rings = [[bm.verts.new((x, q * math.cos(a), q * math.sin(a))) for a in np.linspace(0, math.tau, 33)[:-1]] for x, q in prof[:-1]]; top = bm.verts.new((prof[-1][0], 0, 0))
        for a, b in zip(rings, rings[1:]): [bm.faces.new((a[i], a[(i + 1) % 32], b[(i + 1) % 32], b[i])) for i in range(32)]
        [bm.faces.new((rings[-1][i], rings[-1][(i + 1) % 32], top)) for i in range(32)]; mesh('tip', bm, tip); cyl((-l * .40, 0, 0), (-l * .33, 0, 0), r * 1.07, br); cyl((l * .08, 0, 0), (l * .13, 0, 0), r * 1.04, dk); cyl((-l * .55, 0, 0), (-l * .48, 0, 0), r * .8, dk)
        for i in range(fins): a = i / fins * math.tau + .4; o = box(-l * .46, 0, 0, l * .2, .04, r * 2.1, dk, .01); o.rotation_euler = (a, 0, 0)
    glow = lambda c, p=8: emit('g', c, p)
    if name == 'shell': bullet(1.5, .29, br, P((.42, .07, .03)))
    elif name == 'heavy': bullet(2.2, .50, dk, P((.55, .06, .02))); [cyl((x, 0, 0), (x + .1, 0, 0), .52, P((.85, .55, .05))) for x in (-.4, -.1)]
    elif name == 'dart': bullet(1.6, .19, P((.85, .55, .05)), dk, 4)
    elif name == 'canister': cyl((-.85, 0, 0), (.75, 0, 0), .52, P((.55, .45, .18)), bevel=.1); [cyl((x, .52 * -math.cos(a), .52 * math.sin(a)), (x, .56 * -math.cos(a), .56 * math.sin(a)), .13, P((.6, .08, .02)), bevel=.02) for x in (-.5, -.05, .4) for a in (-.75, 0, .75)]; [torus((x, 0, 0), (1, 0, 0), .52, .05, dk) for x in (-.8, .7)]
    elif name == 'bomblet': ball(0, 0, 0, .34, P((.65, .35, .06))); torus((0, 0, 0), (1, 0, 0), .34, .05, dk); cyl((-.5, 0, 0), (-.3, 0, 0), .16, dk)
    elif name == 'napalm': bullet(1.9, .42, P((.62, .16, .02)), P((.9, .5, .05)), 3); cyl((-1.0, 0, 0), (-.95, 0, 0), .28, glow((1, .3, .03)))
    elif name == 'ice':
        m = toon('ice', (.30, .74, 1), spec=1, tones=(.55, .82, 1.1))
        for a, l, r in ((0, 1.1, .34), (.5, .6, .22), (-.5, .6, .22), (2.7, .8, .24), (-2.7, .8, .24), (3.14, .7, .22)): cyl((0, 0, 0), (l * math.cos(a), 0, l * math.sin(a)), r, m, r2=.01, n=6, bevel=0)
    elif name == 'emp': ball(0, 0, 0, .40, glow((.15, .55, 1), 2)); [torus((0, 0, 0), (math.cos(a), .5, math.sin(a)), .66, .06, st) for a in (.4, 1.6, 2.7)]
    elif name == 'drill':
        cyl((-.95, 0, 0), (-.1, 0, 0), .46, P((.80, .42, .04)), bevel=.06); cyl((-.12, 0, 0), (1.15, 0, 0), .52, st, r2=.02, bevel=0); tube([(-.1 + 1.2 * t, (.54 * (1 - t) + .02) * math.cos(t * 26), (.54 * (1 - t) + .02) * math.sin(t * 26)) for t in np.linspace(0, .97, 120)], .05, dk); [cyl((x, 0, 0), (x + .08, 0, 0), .48, dk) for x in (-.75, -.4)]
    elif name == 'bounce': ball(0, 0, 0, .58, P((.04, .55, .45), .15)); [torus((0, 0, 0), ax, .58, .055, P((.85, .95, .8))) for ax in ((1, 0, .3), (.2, 1, .8))]
    elif name == 'void': ball(0, 0, 0, .45, metal('v', (0, 0, 0), .05, 0)); torus((0, 0, 0), (.25, .5, 1), .70, .055, glow((.55, .12, 1), 2.2)); torus((0, 0, 0), (-.3, .8, .7), .60, .03, glow((.8, .4, 1), 2))
    elif name == 'nuke': bullet(2.9, .66, P((.25, .29, .07)), P((.85, .80, .62)), 4); cyl((-.35, -.62, 0), (-.35, -.69, 0), .34, P((.95, .72, .02)), bevel=.01); [prism('t', [(-.35, 0), (-.35 + .28 * math.cos(a - .5), .28 * math.sin(a - .5)), (-.35 + .28 * math.cos(a + .5), .28 * math.sin(a + .5))], -.72, -.69, dk, 0) for a in (1.57, 3.66, 5.76)]
    elif name == 'flare': bullet(1.4, .27, P((.75, .05, .12)), P((.95, .8, .5))); cyl((-.85, 0, 0), (-.72, 0, 0), .2, glow((1, .15, .2), 14))
    elif name == 'bomb': bullet(1.7, .36, P((.16, .19, .20)), P((.85, .5, .05)), 4)
    elif name == 'spark': [tube([(-.9 + .3 * i, 0, z * (.35 if i % 2 else -.3)) for i in range(7)], .07, glow((.22, .55, 1), 2.2)) for z in (1, -.6)]; ball(.2, 0, 0, .28, glow((.55, .82, 1), 1.8))
    elif name == 'gas': cyl((-.8, 0, 0), (.6, 0, 0), .50, P((.18, .42, .05)), bevel=.2); cyl((.6, 0, 0), (.9, 0, 0), .2, st); torus((-.1, 0, 0), (1, 0, 0), .50, .05, P((.9, .8, .05))); torus((-.5, 0, 0), (1, 0, 0), .50, .05, dk); ball(-.1, -.40, .08, .20, metal('sk', (.8, .85, .6), .5, 0), (1, .5, 1)); [ball(-.1 + x, -.51, .09, .055, dk) for x in (-.08, .08)]
    elif name == 'beacon': ball(0, 0, 0, .36, glow((1, .28, .04), 2.2)); [torus((0, 0, 0), ax, .55, .05, dk) for ax in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]
    elif name == 'meteor':
        m = toon('mt', (.20, .075, .05), tones=(.6, 1, 2.2)); [ball(.55 * math.cos(a), -.62, .5 * math.sin(a), .16, glow((1, .45, .05))) for a in (.4, 2.3, 4.2, 5.4)]; rock(4, 0, 0, .92, .9, .82, m)
    elif name == 'fly':
        w = P((.80, .84, .88)); rd = P((.70, .05, .03)); prism('w', [(1.7, 0), (-1.3, .25), (-1.55, .05), (-1.2, -.12)], -.10, .10, w, .04)
        bm = bmesh.new(); [bm.faces.new([bm.verts.new(p) for p in q]) for q in (((1.5, 0, .05), (-1.2, -1.9, .30), (-1.0, -.2, .12)), ((1.5, 0, .05), (-1.0, .2, .12), (-1.2, 1.9, .30)))]; o = mesh('wing', bm, rd, smooth=False); o.modifiers.new('s', 'SOLIDIFY').thickness = .09; [cyl((-1.2, y, -.02), (-.4, y, .02), .17, dk) for y in (-.45, .45)]; [cyl((-1.26, y, -.02), (-1.2, y, -.02), .13, glow((.2, .6, 1), 10)) for y in (-.45, .45)]


def gear(name):
    key(); ol = metal('ol', (.17, .20, .08), .6, 0, wear=.7, bump=.3, scale=1.5); dk = metal('dk', (.04, .045, .055), .4, .7, wear=.5, scale=2); gr = metal('gr', (.24, .28, .33), .45, .35, wear=.5, bump=.2, scale=1); yel = metal('y', (.80, .48, .04), .45, 0, wear=.4, scale=2)
    if name == 'crate':
        box(0, 0, 1.5, 2.6, 2.6, 2.6, ol, .08); [box(x, 0, z, .28, 2.8, .28, dk, .05) for x in (-1.25, 1.25) for z in (.25, 2.75)]; [box(x, -1.33, 1.5, .26, .16, 2.6, dk, .03) for x in (-1.25, 1.25)]; [(cyl((x, -1.42, .95), (x, -1.42, 1.75), .20, yel, bevel=.03), cyl((x, -1.42, 1.75), (x, -1.42, 2.2), .20, dk, r2=.05, bevel=0)) for x in (-.56, 0, .56)]; camera(0, 1.45, 3.9, 3.9, 40, -16, 14)
    if name == 'chute':
        m, k = new_mat('silk'); u = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 3)}); st = k.math('GREATER_THAN', k.math('SINE', k.math('MULTIPLY', k.math('ARCTAN2', (u, 1), (u, 0)), 6)), 0); n = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 1)}); c = k.mix(1.0, k.mix(st, (.92, .18, .05), (.95, .92, .84)), k.ramp((n, 2), (0, .62), (.34, .86), (.72, 1.05), interp='CONSTANT'), 'MULTIPLY'); finish(k, k('ShaderNodeEmission', {0: (c, 2)}))
        bm = bmesh.new(); N, M = 96, 14; g = [[bm.verts.new((3.75 * math.sin(t) * (1 - .05 * abs(math.sin(a * 6))) * math.cos(a), 3.75 * math.sin(t) * (1 - .05 * abs(math.sin(a * 6))) * math.sin(a), 3.0 + 3.1 * math.cos(t) - .22 * abs(math.sin(a * 6)) * (t / 1.55) ** 4)) for a in np.linspace(0, math.tau, N + 1)[:-1]] for t in np.linspace(.02, 1.55, M)]; [bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][(j + 1) % N], g[i][(j + 1) % N])) for i in range(M - 1) for j in range(N)]; mesh('c', bm, m); [tube([(3.7 * math.cos(a), 3.7 * math.sin(a), 2.95), (0, 0, .05)], .02, dk) for a in np.linspace(0, math.tau, 13)[:-1]]; camera(0, 3.25, 8, 6.5, 20, 0, 6)
    if name == 'plane':
        loft('body', [(-.55, -8.6, 8.4, .42, .2), (.0, -9.6, 9.8, .80, .3), (.55, -10.4, 9.0, .72, .3), (.98, -10.0, 6.6, .30, .15)], gr, .16); prism('cock', [(4.6, .95), (5.3, 1.45), (6.5, 1.4), (8.2, .72)], -.42, .42, glass('g', (.12, .22, .32)), .12)
        prism('fin', [(-10.2, .7), (-11.2, 3.4), (-9.7, 3.4), (-7.0, .8)], -.09, .09, gr, .04)
        bm = bmesh.new(); [bm.faces.new([bm.verts.new((x, s * y, z)) for x, y, z in ((2.6, .5, .15), (-1.6, 7.5, .5), (-3.6, 7.5, .5), (-2.6, .5, .1))]) for s in (-1, 1)]; [bm.faces.new([bm.verts.new((x, s * y, z)) for x, y, z in ((-8.2, .3, .6), (-10.4, 3.0, .8), (-11.3, 3.0, .8), (-10.6, .3, .6))]) for s in (-1, 1)]; w = mesh('w', bm, gr, smooth=False); q = w.modifiers.new('s', 'SOLIDIFY'); q.thickness = .22
        for y, x in ((-3.1, .2), (3.1, .2)): cyl((x - 1.7, y, -.45), (x + 1.4, y, -.45), .46, dk, bevel=.08); cyl((x - 1.85, y, -.45), (x - 1.7, y, -.45), .34, emit('f', (.3, .65, 1), 5)); ball(x + 1.4, y, -.45, .34, dk)
        box(-6.3, -.74, .35, .5, .16, 1.1, yel, .02); box(-5.6, -.74, .35, .22, .16, 1.1, yel, .02); camera(-.6, .9, 24, 7.5, 20, 0, 10)


SHELLS = 'shell heavy dart canister bomblet napalm ice emp drill bounce void nuke flare bomb spark gas beacon meteor fly'.split()


if __name__ == '__main__':
    def go(name, fn, samples=24, line=0.0, inner=0.0):
        reset(samples); fn(); f = f'{OUT}/{name}.png'
        if line: ink(f, line, inner).save(f)
        else: shot(f)
    pick = lambda every: sys.argv[3].split(',') if len(sys.argv) > 3 else every
    if GROUP == 'props':
        for n in pick(SIZES):
            for v in range(3 if n in ('tree', 'pine', 'rock', 'moonrock', 'icerock', 'sandrock', 'lavarock', 'deadtree') else 1): go(f'prop-{n}-{v}', lambda: (prop(n, v), box_cam(*SIZES[n])), line=4, inner=1.3)
    if GROUP == 'shells': [go(f'shell-{n}', lambda: (shell(n), camera(0, 0, 4.0, 2.6, 60, 0, 6)), line=9, inner=3) for n in pick(SHELLS)]
    if GROUP == 'gear': [go(f'gear-{n}', lambda: gear(n), line=3.4, inner=1.5) for n in pick(('crate', 'chute', 'plane'))]
