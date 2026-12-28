"""Ground materials: seamless soil and rock, walls and the strips that cover the surface.
Usage: python ground.py OUT tiles|caps|walls NAME[,NAME] [scale] [samples]
One tile is 512 game px wide = 10 units; the light comes from the upper left as in every other picture."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *
import numpy as np

OUT, KIND, NAMES = sys.argv[1], sys.argv[2], sys.argv[3].split(','); SCALE = float(sys.argv[4]) if len(sys.argv) > 4 else 1; SPP = int(sys.argv[5]) if len(sys.argv) > 5 else 32
os.makedirs(OUT, exist_ok=True); W = 10.0
lerp = lambda a, b, t: a + (b - a) * t
def smooth(a, b, t): t = np.clip((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- noise that repeats every tile in both directions
def value(rng, u, v, nx, ny):
    g = rng.random((ny, nx)); x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int); fx = u - x0; fy = v - y0; fx = fx ** 3 * (fx * (fx * 6 - 15) + 10); fy = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    a = g[y0 % ny, x0 % nx]; b = g[y0 % ny, (x0 + 1) % nx]; c = g[(y0 + 1) % ny, x0 % nx]; d = g[(y0 + 1) % ny, (x0 + 1) % nx]; return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
def fbm(rng, X, Y, fx, fy=None, octv=6, gain=.5, ridged=False):
    fy = fy or fx; s = 0; a = 1; t = 0
    for o in range(octv):
        nx, ny = fx * 2 ** o, fy * 2 ** o; q = value(rng, X / W * nx + .37 * o, Y / W * ny + .61 * o, nx, ny); s = s + a * ((1 - np.abs(2 * q - 1)) ** 2 if ridged else q); t += a; a *= gain
    return s / t
def cells(rng, X, Y, n, m=None, jitter=.85):
    """Distance to the nearest and second nearest point, and a random number per cell."""
    m = m or n; px = rng.random((m, n)) * jitter; py = rng.random((m, n)) * jitter; val = rng.random((m, n)); u = X / W * n; v = Y / W * m; i0 = np.floor(u).astype(int); j0 = np.floor(v).astype(int)
    d1 = np.full(X.shape, 9.); d2 = np.full(X.shape, 9.); vv = np.zeros(X.shape)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            i, j = i0 + di, j0 + dj; d = np.hypot(i + px[j % m, i % n] - u, j + py[j % m, i % n] - v); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); vv = np.where(near, val[j % m, i % n], vv); d1 = np.where(near, d, d1)
    return d1, d2, vv


# ---------------------------------------------------------------- scene
def sheet(name, H, col, rough, glow=None):
    """A height field with painted vertex colours, copied around so that light and shadow repeat too."""
    n = H.shape[0]; e = np.linspace(-W / 2, W / 2, n + 1); H = np.pad(H, (0, 1), 'wrap'); col = np.pad(col, ((0, 1), (0, 1), (0, 0)), 'wrap'); X, Y = np.meshgrid(e, e); me = bpy.data.meshes.new(name)
    co = np.stack([X, Y, H], -1).reshape(-1, 3); i = np.arange((n + 1) ** 2).reshape(n + 1, n + 1); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4)); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.update(calc_edges=True)
    a = np.concatenate([col, np.pad(glow, (0, 1), 'wrap')[..., None] if glow is not None else np.zeros(col.shape[:2] + (1,))], -1); me.attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', a.astype(np.float32).ravel())
    m, k = new_mat(name); at = k('ShaderNodeAttribute', attribute_name='c'); b = k('ShaderNodeBsdfPrincipled', {'Base Color': (at, 0), 'Roughness': rough, 'Specular IOR Level': .35})
    if glow is not None: k.l.new(k.ramp((at, 3), (0.0, (0, 0, 0)), (.35, (.9, .07, .0)), (1.0, (1, .42, .07))).outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 5
    finish(k, b); me.materials.append(m)
    for cx in (-1, 0, 1):
        for cy in (-1, 0, 1): o = link(bpy.data.objects.new(name, me)); o.location = (cx * W, cy * W, 0)


def stone_mat(name, cols, rough=.85, scale=1.6, bump=.5):
    m, k = new_mat(name); co = k('ShaderNodeTexCoord'); o = k('ShaderNodeObjectInfo'); P = k('ShaderNodeVectorMath', {0: (co, 3), 1: k('ShaderNodeCombineXYZ', {0: k.math('MULTIPLY', (o, 5), 40.0)})}, operation='ADD')
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 10.0, 'Roughness': .68}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 7, 'Detail': 6.0}); base = k.mix((o, 5), cols[0], cols[1]); base = k.mix(k.ramp(n, (.36, 0.0), (.66, 1.0)), base, cols[2])
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (base, 2), 'Roughness': rough, 'Specular IOR Level': .3, 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': .06, 'Height': k.math('ADD', n, k.math('MULTIPLY', f, .4))})})); return m


def rock_mesh(seed, mat, sub=4, sharp=.55):
    """A broken stone: a ball cut by random planes, then roughened."""
    rng = np.random.default_rng(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); ns = rng.normal(size=(11, 3)); ns /= np.linalg.norm(ns, axis=1)[:, None]; ds = rng.uniform(sharp, .92, 11); wv = rng.normal(size=(6, 3)) * 2.6; ph = rng.uniform(0, 7, 6)
    for v in bm.verts:
        p = np.array(v.co)
        for q, d in zip(ns, ds):
            t = p @ q
            if t > d: p = p - q * (t - d) * .93
        p = p * (1 + .035 * np.sin(wv @ p + ph).sum() / 2); v.co = p
    me = bpy.data.meshes.new('rock'); bm.to_mesh(me); bm.free(); me.materials.append(mat); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=R(32)); return me


def scatter(rng, H, meshes, n, size, sink=.35, flat=.75, dens=None, taken=None):
    """Stones pressed into the ground, repeated over the tile border. `taken` keeps big ones apart."""
    N = H.shape[0]; done = 0; taken = taken if taken is not None else []
    for _ in range(n * 14):
        if done >= n: break
        x, y = rng.uniform(-W / 2, W / 2, 2); i = int((y / W + .5) * N) % N; j = int((x / W + .5) * N) % N; s = size[0] + (size[1] - size[0]) * rng.random() ** 2.6
        if dens is not None and rng.random() > dens[i, j]: continue
        if any(math.hypot((x - a + W / 2) % W - W / 2, (y - b + W / 2) % W - W / 2) < (s + c) * .92 for a, b, c in taken): continue
        taken.append((x, y, s)); done += 1; me = meshes[rng.integers(0, len(meshes))]; rot = rng.uniform(0, 6.3, 3); sc = (s * rng.uniform(.8, 1.25), s * rng.uniform(.65, 1), s * flat)
        for cx in (-1, 0, 1):
            for cy in (-1, 0, 1):
                if abs(x + cx * W) < W * .62 and abs(y + cy * W) < W * .62:
                    o = link(bpy.data.objects.new('s', me)); o.matrix_world = Matrix.Translation((x + cx * W, y + cy * W, H[i, j] - s * flat * sink)) @ Matrix.Rotation(rng.uniform(-.25, .25) + rot[2] * .0, 4, 'Z') @ Matrix.Diagonal((*sc, 1)) @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y')
    return taken


def roots(rng, H, n, mat, r=(.02, .055), up=.02):
    N = H.shape[0]; at = lambda x, y: H[int((y / W + .5) * N) % N, int((x / W + .5) * N) % N]
    for _ in range(n):
        x, y = rng.uniform(-W / 2, W / 2, 2); a = rng.uniform(-2.6, -.5); th = rng.uniform(*r); L = rng.integers(14, 46); pts = []
        for q in range(L): pts.append((x, y, at(x, y) + up + .03 * math.sin(q * .9))); a += rng.normal(0, .22); a += (-1.57 - a) * .04; x += math.cos(a) * .09; y += math.sin(a) * .09
        for cx in (-1, 0, 1):
            for cy in (-1, 0, 1):
                cu = bpy.data.curves.new('r', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = th; cu.bevel_resolution = 2; sp = cu.splines.new('POLY'); sp.points.add(L - 1)
                for q, (p, b) in enumerate(zip(sp.points, pts)): p.co = (b[0] + cx * W, b[1] + cy * W, b[2], 1); p.radius = 1 - .85 * q / L
                link(bpy.data.objects.new('r', cu), mat)


def light(sun=3.6, sky=.55, warm=(1, .90, .76), fill=(.62, .78, 1), angle=46, soft=3):
    """Key from the upper left of the picture, `angle` away from the camera axis."""
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: (*fill, 1), 1: sky})})
    d = bpy.data.lights.new('l', 'SUN'); d.energy = sun; d.color = warm; d.angle = R(soft); o = link(bpy.data.objects.new('l', d)); v = Vector((-.62, .78, 0)).normalized() * math.sin(R(angle)) + Vector((0, 0, math.cos(R(angle)))); o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()


def shoot(name, w, h, px, py, opaque=True):
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(w, h); o = link(bpy.data.objects.new('c', c)); o.location = (0, 0, 30); s.camera = o
    s.render.resolution_x, s.render.resolution_y = int(px * SCALE), int(py * SCALE); s.render.film_transparent = not opaque; s.view_settings.view_transform = 'Standard'; s.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------- the materials
def mixc(t, *stops):
    """Colour ramp over an array."""
    t = np.clip(t, 0, 1)[..., None]; out = np.zeros(t.shape[:2] + (3,)) + np.array(stops[0][1])
    for (a, ca), (b, cb) in zip(stops, stops[1:]): out = np.where(t >= a, np.array(ca) + (np.array(cb) - np.array(ca)) * np.clip((t - a) / (b - a), 0, 1), out)
    return out


def tile(name):
    rng = np.random.default_rng(sum(map(ord, name)) * 13); N = 700 if SCALE >= 1 else 380; e = (np.arange(N) + .5) / N * W - W / 2; X, Y = np.meshgrid(e, e)
    wx = (fbm(rng, X, Y, 3, octv=4) - .5); wy = (fbm(rng, X, Y, 3, octv=4) - .5); big = fbm(rng, X, Y, 2, octv=4); mid = fbm(rng, X, Y, 6, octv=6, gain=.55); fine = fbm(rng, X, Y, 28, octv=5, gain=.65); g, kind = name.split('_')
    glow = None; rough = .92
    def crack(n, w, warp=1.6):
        a, b, v = cells(rng, X + wx * warp, Y + wy * warp, n); return 1 - smooth(0, w, b - a), v
    def beds(n, warp, sharp=.25):
        """Layered rock: every bed has its own height, colour and worn front edge."""
        y = (Y + W / 2 + (wy * warp + (fbm(rng, X, Y, 5, 3, 4) - .5) * warp * .35)) / W * n; i = np.floor(y).astype(int) % n; f = y - np.floor(y); h = rng.random(n); c = rng.random(n); j = (i + 1) % n
        return lerp(h[i], h[j], smooth(1 - sharp, 1, f)), lerp(c[i], c[j], smooth(1 - sharp * .5, 1, f)), f
    if name == 'GREEN_soil':
        H = big * .7 + mid * .55 + fine * .16; col = mixc(mid * .6 + fine * .5, (.2, (.040, .019, .008)), (.5, (.098, .050, .022)), (.85, (.185, .105, .050)))
        sheet('g', H, col, rough); light(); ms = [rock_mesh(i, stone_mat('s', ((.20, .165, .125), (.12, .10, .085), (.30, .26, .20)))) for i in range(5)]; tk = scatter(rng, H, ms, 13, (.20, .62), .25); scatter(rng, H, ms, 150, (.035, .13), .2, dens=smooth(.45, .62, big)); roots(rng, H, 15, metal('root', (.20, .125, .065), .9, 0, bump=.6, scale=5))
    elif name == 'GREEN_rock':
        h, c, f = beds(11, 2.2); k1, v = crack(5, .10); k2, v2 = crack(11, .09); H = h * .75 + v * .35 + v2 * .16 + mid * .4 + fine * .11 - k1 * .32 - k2 * .13; col = mixc(c * .5 + mid * .45 + fine * .2 - k1 * .3, (.15, (.040, .034, .028)), (.5, (.105, .090, .074)), (.9, (.20, .172, .138))); sheet('g', H, col, rough); light()
    elif name == 'DESERT_soil':
        rip = .5 + .5 * np.sin((Y / W * 26 + wy * 5 + wx * 2) * math.tau); h, c, f = beds(7, 2.6, .5); H = big * .55 + mid * .32 + h * .22 + rip * .045 + fine * .07; col = mixc(c * .45 + mid * .4 + fine * .2, (.15, (.27, .125, .042)), (.5, (.43, .215, .080)), (.85, (.58, .335, .145)))
        sheet('g', H, col, rough); light(3.5, .55, (1, .87, .68)); ms = [rock_mesh(i, stone_mat('s', ((.42, .20, .085), (.28, .115, .05), (.55, .31, .15)))) for i in range(5)]; scatter(rng, H, ms, 9, (.16, .5), .35); scatter(rng, H, ms, 130, (.03, .10), .2, dens=smooth(.45, .65, big))
    elif name == 'DESERT_rock':
        h, c, f = beds(15, 1.5); k1, v = crack(4, .07); H = h * 1.15 + mid * .30 + fine * .09 - k1 * .34 + v * .22; col = mixc(c * .75 + mid * .3 + fine * .15 - k1 * .3, (.12, (.115, .034, .014)), (.45, (.29, .098, .036)), (.72, (.44, .185, .070)), (.98, (.60, .33, .16))); sheet('g', H, col, rough); light(3.5, .55, (1, .87, .68))
    elif name == 'FROZEN_soil':
        h, c, f = beds(8, 2.4, .5); k1, v = crack(5, .06); H = big * .7 + h * .42 + mid * .35 + v * .28 + fine * .06 - k1 * .22; col = mixc(c * .35 + mid * .5 + big * .25 - k1 * .35, (.12, (.10, .20, .36)), (.45, (.27, .42, .60)), (.85, (.55, .68, .80))); rough = .55
        sheet('g', H, col, rough); light(3.0, .75, (1, .93, .84), (.45, .66, 1)); ms = [rock_mesh(i, stone_mat('s', ((.10, .125, .165), (.065, .085, .12), (.22, .27, .34)))) for i in range(5)]; scatter(rng, H, ms, 8, (.16, .5), .3); scatter(rng, H, ms, 70, (.03, .10), .2, dens=smooth(.5, .68, big))
    elif name == 'FROZEN_rock':
        h, c, f = beds(9, 3.2); k1, v = crack(6, .10); k2, v2 = crack(13, .09); H = h * .7 + v * .5 + v2 * .18 + mid * .35 + fine * .09 - k1 * .32 - k2 * .12; ice = smooth(.50, .66, fbm(rng, X, Y, 4, octv=5)) * smooth(.15, .8, k1 + k2 * .5); col = mixc(c * .4 + mid * .5 + fine * .2 - k1 * .3, (.15, (.030, .042, .064)), (.5, (.075, .098, .140)), (.9, (.155, .195, .26))); col = col + (np.array((.36, .54, .72)) - col) * ice[..., None]; sheet('g', H, col, .7); light(3.0, .75, (1, .93, .84), (.45, .66, 1))
    elif name == 'VOLCANO_soil':
        H = big * .7 + mid * .6 + fine * .2; col = mixc(mid * .6 + fine * .5, (.2, (.022, .014, .013)), (.5, (.060, .038, .034)), (.85, (.120, .078, .066))); sheet('g', H, col, rough); light(3.6, .5, (1, .82, .66), (.62, .60, .85)); ms = [rock_mesh(i, stone_mat('s', ((.055, .042, .042), (.10, .045, .032), (.13, .10, .095)), scale=2.6, bump=1.0), sharp=.6) for i in range(5)]; scatter(rng, H, ms, 16, (.18, .55), .25); scatter(rng, H, ms, 190, (.035, .13), .2, dens=smooth(.42, .6, big))
    elif name == 'VOLCANO_rock':
        k1, v = crack(5, .13, 1.1); k2, v2 = crack(12, .08); H = v * .55 + v2 * .15 + mid * .5 + fine * .14 - k1 * .5 - k2 * .1; col = mixc(mid * .6 + v * .3 + fine * .2, (.2, (.014, .011, .013)), (.55, (.042, .032, .034)), (.95, (.088, .066, .064))); glow = np.clip(smooth(.72, 1, k1) * smooth(.54, .70, fbm(rng, X, Y, 3, octv=4)), 0, 1); sheet('g', H, col, .8, glow); light(3.6, .5, (1, .82, .66), (.62, .60, .85))
    elif name == 'CITY_soil':
        H = big * .6 + mid * .5 + fine * .18; col = mixc(mid * .6 + fine * .5, (.2, (.036, .028, .022)), (.5, (.088, .070, .056)), (.85, (.165, .138, .112))); sheet('g', H, col, rough); light(3.5, .55, (1, .86, .70)); ms = [rock_mesh(i, stone_mat('s', ((.27, .255, .235), (.17, .16, .15), (.36, .34, .31))), sharp=.42) for i in range(5)]; tk = scatter(rng, H, ms, 15, (.18, .66), .3, .6)
        bk = stone_mat('b', ((.32, .095, .045), (.22, .07, .04), (.40, .19, .12)), scale=3)
        for _ in range(46):
            x, y = rng.uniform(-W / 2, W / 2, 2); r = tuple(rng.uniform(-40, 40, 2)) + (rng.uniform(0, 180),); i, j = int((y / W + .5) * N) % N, int((x / W + .5) * N) % N
            for cx in (-1, 0, 1):
                for cy in (-1, 0, 1): box(x + cx * W, y + cy * W, H[i, j] + .02, .34, .16, .11, bk, .015, r)
        scatter(rng, H, ms, 150, (.03, .11), .2); roots(rng, H, 5, metal('rebar', (.17, .06, .028), .7, .5, bump=.5, scale=9), (.018, .028), .07)
    elif name == 'CITY_rock':
        h, c, f = beds(8, 1.8); k1, v = crack(6, .09); H = h * .55 + v * .4 + mid * .5 + fine * .14 - k1 * .3; col = mixc(c * .4 + mid * .5 + fine * .2 - k1 * .3, (.15, (.030, .025, .023)), (.5, (.080, .067, .060)), (.9, (.155, .134, .118))); sheet('g', H, col, rough); light(3.5, .55, (1, .86, .70)); ms = [rock_mesh(i, stone_mat('s', ((.20, .19, .175), (.13, .12, .115), (.28, .265, .24))), sharp=.42) for i in range(4)]; scatter(rng, H, ms, 6, (.2, .5), .4)
    elif name == 'MOON_soil':
        H = big * .6 + mid * .45 + fine * .14
        for _ in range(26): x, y, r = *rng.uniform(-W / 2, W / 2, 2), .12 + .55 * rng.random() ** 3; d = np.hypot((X - x + W / 2) % W - W / 2, (Y - y + W / 2) % W - W / 2) / r; H = H + r * .34 * (np.exp(-((d - 1) / .22) ** 2) - np.clip(1 - d * d, 0, None) * 1.2)
        col = mixc(mid * .6 + fine * .5, (.2, (.115, .118, .130)), (.5, (.21, .212, .226)), (.85, (.34, .342, .355))); sheet('g', H, col, rough); light(4.0, .32, (1, .97, .92), (.55, .66, 1), soft=1); ms = [rock_mesh(i, stone_mat('s', ((.24, .24, .255), (.16, .16, .175), (.36, .36, .375)))) for i in range(5)]; scatter(rng, H, ms, 10, (.14, .5), .3); scatter(rng, H, ms, 120, (.03, .10), .2)
    elif name == 'MOON_rock':
        k1, v = crack(5, .10); k2, v2 = crack(12, .09); H = v * .7 + v2 * .24 + mid * .5 + fine * .12 - k1 * .36 - k2 * .13; col = mixc(v * .3 + mid * .5 + fine * .2 - k1 * .25, (.15, (.055, .057, .068)), (.5, (.125, .128, .142)), (.9, (.22, .222, .240))); sheet('g', H, col, rough); light(4.0, .32, (1, .97, .92), (.55, .66, 1), soft=1)
    elif name == 'ice':
        k1, v = crack(4, .05, 2.4); k2, v2 = crack(9, .035, 2.4); h, c, f = beds(6, 3, .6); H = v * .36 + v2 * .1 + big * .6 + mid * .16 + h * .2 - k1 * .10; col = mixc(big * .55 + v * .35 + mid * .3, (.2, (.085, .27, .46)), (.55, (.22, .50, .68)), (.95, (.56, .80, .90))); w = np.clip(k1 * .8 + k2 * .35, 0, 1) * smooth(.3, .6, mid); col = col + (np.array((.85, .95, 1)) - col) * w[..., None]; sheet('g', H, col, .16); light(3.0, .95, (1, .95, .88), (.50, .72, 1))
    shoot('tile-' + name, W, W, 768, 768)


for q in NAMES:
    reset(SPP); bpy.context.scene.cycles.max_bounces = 3
    if KIND == 'tiles': tile(q)
    print('done', q, flush=True)
