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
    rng = np.random.default_rng(sum(map(ord, name)) * 13); N = 700 if SCALE > .7 else 380; e = (np.arange(N) + .5) / N * W - W / 2; X, Y = np.meshgrid(e, e)
    wx = (fbm(rng, X, Y, 3, octv=4) - .5); wy = (fbm(rng, X, Y, 3, octv=4) - .5); big = fbm(rng, X, Y, 2, octv=4); mid = fbm(rng, X, Y, 6, octv=6, gain=.55); fine = fbm(rng, X, Y, 28, octv=5, gain=.65); pass
    glow = None; rough = .92
    def crack(n, w, warp=1.6):
        a, b, v = cells(rng, X + wx * warp, Y + wy * warp, n); return 1 - smooth(0, w, b - a), v
    def facets(n, m, tilt=.9, warp=.8):
        """Broken rock: every chunk is a tilted plane, so its edges come from light and not from drawn lines."""
        px, py, val, gx, gy = (rng.random((m, n)) for _ in range(5)); u = (X + wx * warp) / W * n; v = (Y + wy * warp) / W * m; i0 = np.floor(u).astype(int); j0 = np.floor(v).astype(int); best = np.full(X.shape, 9.); H = np.zeros(X.shape); V = np.zeros(X.shape)
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                i, j = i0 + di, j0 + dj; a, b = i % n, j % m; dx = u - i - px[b, a]; dy = v - j - py[b, a]; d = np.abs(dx) * .75 + np.abs(dy) + .25 * np.hypot(dx, dy); q = d < best; H = np.where(q, val[b, a] + ((gx[b, a] - .5) * dx + (gy[b, a] - .5) * dy) * 2 * tilt, H); V = np.where(q, val[b, a], V); best = np.where(q, d, best)
        return H, V
    def beds(n, warp, sharp=.25):
        """Layered rock: every bed has its own height, colour and worn front edge."""
        y = (Y + W / 2 + (wy * warp + (fbm(rng, X, Y, 5, 3, 4) - .5) * warp * .35)) / W * n; i = np.floor(y).astype(int) % n; f = y - np.floor(y); h = rng.random(n); c = rng.random(n); j = (i + 1) % n
        return lerp(h[i], h[j], smooth(1 - sharp, 1, f)), lerp(c[i], c[j], smooth(1 - sharp * .5, 1, f)), f
    if name == 'GREEN_soil':
        H = big * .7 + mid * .55 + fine * .16; col = mixc(mid * .6 + fine * .5, (.2, (.040, .019, .008)), (.5, (.098, .050, .022)), (.85, (.185, .105, .050)))
        sheet('g', H, col, rough); light(); ms = [rock_mesh(i, stone_mat('s', ((.20, .165, .125), (.12, .10, .085), (.30, .26, .20)))) for i in range(5)]; tk = scatter(rng, H, ms, 13, (.20, .62), .25); scatter(rng, H, ms, 150, (.035, .13), .2, dens=smooth(.45, .62, big)); roots(rng, H, 15, metal('root', (.20, .125, .065), .9, 0, bump=.6, scale=5))
    elif name == 'GREEN_rock':
        h, c, f = beds(7, 2.4); a, v = facets(4, 7); b, v2 = facets(10, 15); d, v3 = facets(24, 34); H = h * .55 + a * .62 + b * .30 + d * .12 + mid * .28 + fine * .10; col = mixc(c * .35 + v * .2 + v2 * .15 + mid * .35 + fine * .15, (.2, (.050, .041, .033)), (.55, (.112, .094, .075)), (.95, (.21, .182, .145))); moss = smooth(.55, .72, fbm(rng, X, Y, 4, octv=5)); col = col + (np.array((.062, .070, .030)) - col) * (moss * .55)[..., None]; sheet('g', H, col, rough); light()
    elif name == 'DESERT_soil':
        rip = .5 + .5 * np.sin((Y / W * 26 + wy * 5 + wx * 2) * math.tau); h, c, f = beds(7, 2.6, .5); H = big * .55 + mid * .32 + h * .22 + rip * .045 + fine * .07; col = mixc(c * .45 + mid * .4 + fine * .2, (.15, (.27, .125, .042)), (.5, (.43, .215, .080)), (.85, (.58, .335, .145)))
        sheet('g', H, col, rough); light(3.5, .55, (1, .87, .68)); ms = [rock_mesh(i, stone_mat('s', ((.42, .20, .085), (.28, .115, .05), (.55, .31, .15)))) for i in range(5)]; scatter(rng, H, ms, 9, (.16, .5), .35); scatter(rng, H, ms, 130, (.03, .10), .2, dens=smooth(.45, .65, big))
    elif name == 'DESERT_rock':
        h, c, f = beds(13, 1.6); a, v = facets(3, 8, .7); b, v2 = facets(9, 22, .7); H = h * .95 + a * .42 + b * .16 + mid * .24 + fine * .08; col = mixc(c * .62 + v * .16 + mid * .3 + fine * .14, (.14, (.150, .046, .018)), (.48, (.30, .108, .040)), (.78, (.42, .182, .070)), (1, (.54, .29, .13))); sheet('g', H, col, rough); light(3.5, .55, (1, .87, .68))
    elif name == 'FROZEN_soil':
        h, c, f = beds(9, 2.6, .6); a, v = facets(5, 7, .5, 1.6); H = big * .8 + h * .40 + a * .22 + mid * .34 + fine * .06; col = mixc(c * .35 + mid * .5 + big * .25 + v * .1, (.15, (.13, .24, .40)), (.5, (.29, .44, .61)), (.9, (.56, .69, .80))); rough = .5
        sheet('g', H, col, rough); light(3.0, .75, (1, .93, .84), (.45, .66, 1)); ms = [rock_mesh(i, stone_mat('s', ((.10, .125, .165), (.065, .085, .12), (.22, .27, .34)))) for i in range(5)]; scatter(rng, H, ms, 11, (.16, .55), .3); scatter(rng, H, ms, 90, (.03, .11), .2, dens=smooth(.48, .66, big))
    elif name == 'FROZEN_rock':
        h, c, f = beds(6, 3.2); a, v = facets(4, 6, 1.1); b, v2 = facets(10, 13, 1.0); d, v3 = facets(24, 30); H = h * .4 + a * .8 + b * .36 + d * .13 + mid * .25 + fine * .08; ice = smooth(.635, .66, fbm(rng, X, Y, 4, octv=7, gain=.6)); col = mixc(c * .25 + v * .25 + v2 * .15 + mid * .4 + fine * .15, (.2, (.034, .048, .072)), (.55, (.080, .104, .146)), (.95, (.165, .205, .27))); col = col + (np.array((.30, .46, .62)) - col) * (ice * .8)[..., None]; sheet('g', H, col, .7); light(3.0, .75, (1, .93, .84), (.45, .66, 1))
    elif name == 'VOLCANO_soil':
        H = big * .7 + mid * .6 + fine * .2; col = mixc(mid * .6 + fine * .5, (.2, (.022, .014, .013)), (.5, (.060, .038, .034)), (.85, (.120, .078, .066))); sheet('g', H, col, rough); light(3.6, .5, (1, .82, .66), (.62, .60, .85)); ms = [rock_mesh(i, stone_mat('s', ((.055, .042, .042), (.10, .045, .032), (.13, .10, .095)), scale=2.6, bump=1.0), sharp=.6) for i in range(5)]; scatter(rng, H, ms, 16, (.18, .55), .25); scatter(rng, H, ms, 190, (.035, .13), .2, dens=smooth(.42, .6, big))
    elif name == 'VOLCANO_rock':
        a, v = facets(5, 5, 1.1); b, v2 = facets(12, 12, 1.0); d, v3 = facets(28, 28); vein = fbm(rng, X, Y, 4, octv=6, gain=.5); line = 1 - smooth(0, .009, np.abs(vein - .5)); on = smooth(.50, .64, fbm(rng, X, Y, 3, octv=4)); H = a * .75 + b * .34 + d * .13 + mid * .35 + fine * .13 - (1 - smooth(0, .03, np.abs(vein - .5))) * .22 * on; col = mixc(mid * .5 + v * .25 + v2 * .15 + fine * .2, (.2, (.016, .012, .014)), (.55, (.046, .035, .037)), (.95, (.098, .074, .072))); glow = line * on * .8; sheet('g', H, col, .75, glow); light(3.8, .5, (1, .82, .66), (.62, .60, .85))
    elif name == 'CITY_soil':
        H = big * .6 + mid * .5 + fine * .18; col = mixc(mid * .6 + fine * .5, (.2, (.036, .028, .022)), (.5, (.088, .070, .056)), (.85, (.165, .138, .112))); sheet('g', H, col, rough); light(3.5, .55, (1, .86, .70)); ms = [rock_mesh(i, stone_mat('s', ((.27, .255, .235), (.17, .16, .15), (.36, .34, .31))), sharp=.42) for i in range(5)]; tk = scatter(rng, H, ms, 15, (.18, .66), .3, .6)
        bk = stone_mat('b', ((.32, .095, .045), (.22, .07, .04), (.40, .19, .12)), scale=3)
        for _ in range(46):
            x, y = rng.uniform(-W / 2, W / 2, 2); r = tuple(rng.uniform(-40, 40, 2)) + (rng.uniform(0, 180),); i, j = int((y / W + .5) * N) % N, int((x / W + .5) * N) % N
            for cx in (-1, 0, 1):
                for cy in (-1, 0, 1): box(x + cx * W, y + cy * W, H[i, j] + .02, .34, .16, .11, bk, .015, r)
        scatter(rng, H, ms, 150, (.03, .11), .2); roots(rng, H, 5, metal('rebar', (.17, .06, .028), .7, .5, bump=.5, scale=9), (.018, .028), .07)
    elif name == 'CITY_rock':
        h, c, f = beds(6, 1.8); a, v = facets(4, 6); b, v2 = facets(11, 15); d, v3 = facets(26, 34); H = h * .4 + a * .6 + b * .3 + d * .12 + mid * .3 + fine * .12; col = mixc(c * .3 + v * .2 + v2 * .15 + mid * .4 + fine * .15, (.2, (.036, .030, .027)), (.55, (.085, .072, .063)), (.95, (.160, .138, .121))); sheet('g', H, col, rough); light(3.5, .55, (1, .86, .70)); ms = [rock_mesh(i, stone_mat('s', ((.20, .19, .175), (.13, .12, .115), (.28, .265, .24))), sharp=.42) for i in range(4)]; scatter(rng, H, ms, 9, (.2, .55), .4)
    elif name == 'MOON_soil':
        H = big * .6 + mid * .45 + fine * .14
        for _ in range(26): x, y, r = *rng.uniform(-W / 2, W / 2, 2), .12 + .55 * rng.random() ** 3; d = np.hypot((X - x + W / 2) % W - W / 2, (Y - y + W / 2) % W - W / 2) / r; H = H + r * .34 * (np.exp(-((d - 1) / .22) ** 2) - np.clip(1 - d * d, 0, None) * 1.2)
        col = mixc(mid * .6 + fine * .5, (.2, (.115, .118, .130)), (.5, (.21, .212, .226)), (.85, (.34, .342, .355))); sheet('g', H, col, rough); light(4.0, .32, (1, .97, .92), (.55, .66, 1), soft=1); ms = [rock_mesh(i, stone_mat('s', ((.24, .24, .255), (.16, .16, .175), (.36, .36, .375)))) for i in range(5)]; scatter(rng, H, ms, 10, (.14, .5), .3); scatter(rng, H, ms, 120, (.03, .10), .2)
    elif name == 'MOON_rock':
        a, v = facets(4, 5, 1.1); b, v2 = facets(10, 12, 1.0); d, v3 = facets(26, 30); H = a * .8 + b * .36 + d * .14 + mid * .3 + fine * .11; col = mixc(v * .3 + v2 * .2 + mid * .4 + fine * .2, (.2, (.062, .064, .076)), (.55, (.130, .132, .147)), (.95, (.23, .232, .25))); sheet('g', H, col, rough); light(4.0, .32, (1, .97, .92), (.55, .66, 1), soft=1)
    elif name == 'ice':
        k1, v = crack(3, .035, 3.2); a, v2 = facets(5, 6, .8, 1.4); b, v3 = facets(13, 15, .7, 1.4); w = np.clip(k1, 0, 1) * smooth(.45, .7, mid) * .6; H = a * .42 + b * .13 + big * .6 + mid * .12; col = mixc(big * .5 + v2 * .3 + v3 * .1 + mid * .3, (.2, (.085, .27, .46)), (.55, (.22, .50, .68)), (.95, (.56, .80, .90))); col = col + (np.array((.85, .95, 1)) - col) * w[..., None]; sheet('g', H, col, .14); light(3.0, .95, (1, .95, .88), (.50, .72, 1))
    shoot('tile-' + name, W, W, 768, 768)


def wall_mat(name, col, dark, scale=1.2, bump=.6, streak=.5, bare=None):
    """Weathered plaster or concrete: stains that run down, pits, and patches where the skin has come off."""
    m, k = new_mat(name); P = (k('ShaderNodeNewGeometry'), 0); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 10.0, 'Roughness': .7}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 9, 'Detail': 6.0}); o = k('ShaderNodeObjectInfo')
    run = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (3.2, .28, 1)}), 'Scale': 1.4, 'Detail': 7.0, 'Roughness': .65}); c = k.mix(k.ramp(n, (.35, 0.0), (.68, .75)), col, dark); c = k.mix(k.math('MULTIPLY', k.ramp(run, (.46, 0.0), (.70, 1.0)), streak), c, tuple(q * .35 for q in dark)); c = k.mix(k.math('MULTIPLY', (o, 5), .28), c, tuple(q * .5 for q in col)); h = k.math('ADD', n, k.math('MULTIPLY', f, .5))
    if bare: p = k.ramp(k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .55, 'Detail': 9.0, 'Roughness': .62}), (.575, 0.0), (.59, 1.0)); c = k.mix(p, c, k.mix((k('ShaderNodeTexBrick', {'Vector': P, 'Color1': (*bare, 1), 'Color2': (*[q * .6 for q in bare], 1), 'Mortar': (.16, .14, .12, 1), 'Scale': 2.6}), 0), (.12, .1, .09), bare)); h = k.math('SUBTRACT', h, k.math('MULTIPLY', p, .9))
    finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .9, 'Specular IOR Level': .25, 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': .05, 'Height': h})})); return m


def wall(name):
    """Structures. `house` is a grid of 8 bays x 10 floors (64 x 48 px each) with a cornice strip below; the others are plain seamless tiles."""
    rng = np.random.default_rng(len(name) * 31); u = W / 512
    if name == 'house':
        light(3.4, .55, (1, .86, .70)); conc = wall_mat('conc', (.36, .325, .28), (.21, .185, .16), bare=(.30, .105, .055)); slab = wall_mat('slab', (.40, .375, .34), (.24, .22, .20), 2); frame = wall_mat('fr', (.20, .19, .18), (.10, .09, .085), 3); wood = wall_mat('wood', (.23, .135, .07), (.12, .07, .04), 3)
        dark = metal('dark', (.012, .013, .017), .6, 0); inside = metal('in', (.085, .066, .05), .9, 0); gl = glass('gl', (.035, .055, .075)); lamp = emit('lamp', (1, .50, .16), 1.5); soot = metal('soot', (.018, .015, .013), 1, 0); X0 = lambda px: px * u - W / 2; Y0 = lambda py: W / 2 - py * u
        box(0, 0, -1.2, W * 1.4, W * 1.4, .05, dark, 0)
        for f in range(10):
            y1, y0 = Y0(f * 48), Y0(f * 48 + 48); box(0, y0 + 3.0 * u, .10, W * 1.3, 7 * u, .5, slab, .03)
            for b in range(-1, 9):
                r = rng.random(5) if 0 <= b < 8 else np.array([.2] * 5); x = X0(b * 64); w2 = 19 * u; cx = x + 32 * u; top = y1 - 9 * u; bot = y0 + 15 * u; hgt = top - bot; cy = (top + bot) / 2
                # wall around the opening
                box(x + 6.5 * u, (y1 + y0) / 2, -.18, 13 * u, 48 * u, .5, conc, .015); box(x + 57.5 * u, (y1 + y0) / 2, -.18, 13 * u, 48 * u, .5, conc, .015); box(cx, y1 - 4.5 * u, -.18, 38 * u, 9 * u, .5, conc, .015); box(cx, y0 + 7.5 * u, -.18, 38 * u, 15 * u, .5, conc, .015)
                box(cx, bot - 1.5 * u, .12, 43 * u, 3.6 * u, .22, slab, .02)
                if r[0] < .30:  # burnt out: a view into the room, floor slab and a broken partition
                    box(cx, cy, -.98, 38 * u, hgt, .05, inside, 0); box(cx + rng.uniform(-8, 8) * u, cy - .06, -.75, 5 * u, hgt, .5, soot, .02); box(cx, bot + .08, -.6, 38 * u, .16, .7, soot, .02)
                    for q in range(4): box(cx + rng.uniform(-15, 15) * u, bot + rng.uniform(.02, .12), -.3 + rng.uniform(-.1, .1), rng.uniform(.06, .22), rng.uniform(.05, .16), .12, slab, .01, (0, 0, rng.uniform(-40, 40)))
                else:
                    pane = lamp if r[0] > .95 else gl; box(cx, cy, -.48, 38 * u, hgt, .03, pane, 0)
                    for d in (-17.5, 0, 17.5): box(cx + d * u, cy, -.40, 2.4 * u, hgt, .10, frame, .008)
                    for d in (-hgt / 2 + .03, hgt / 2 - .03, hgt * .14): box(cx, cy + d, -.40, 38 * u, 2.2 * u, .10, frame, .008)
                    if r[1] < .28: # a smashed pane
                        box(cx + 9 * u * (1 if r[2] > .5 else -1), cy - hgt * .16, -.45, 15 * u, hgt * .6, .03, dark, 0)
                    if .28 < r[1] < .42:
                        for q in range(3): box(cx, bot + hgt * (.2 + .3 * q), -.30, 40 * u, 6 * u, .06, wood, .01, (0, 0, rng.uniform(-11, 11)))
                    if r[1] > .80: box(cx + 8 * u, bot - 5 * u, .3, 14 * u, 9 * u, .3, frame, .02)
                if r[3] < .22 and 0 <= b < 8:  # balcony
                    box(cx, bot - 3 * u, .45, 50 * u, 4 * u, .9, slab, .02)
                    for q in range(9): box(cx + (q - 4) * 6 * u, bot + 5 * u, .86, 1.2 * u, 13 * u, .03, frame, 0)
                    box(cx, bot + 11.5 * u, .86, 50 * u, 1.8 * u, .05, frame, 0)
        # cornice, 32 px, used along an unbroken roof
        for i, (h, z) in enumerate(((12, .45), (7, .25), (13, .05))): box(0, Y0(480 + (0, 12, 19)[i] + h / 2), z, W * 1.3, h * u, .5, slab, .04)
    elif name == 'span':
        light(3.4, .55, (1, .86, .70)); e = (np.arange(600) + .5) / 600 * W - W / 2; X, Y = np.meshgrid(e, e); mid = fbm(rng, X, Y, 5, octv=6, gain=.55); fine = fbm(rng, X, Y, 30, octv=5, gain=.65); run = fbm(rng, X, Y, 22, 2, 6); H = mid * .20 + fine * .07; seam = np.minimum(np.abs((X / W * 4) % 1 - .5), np.abs((Y / W * 6) % 1 - .5) * .7); H = H - (1 - smooth(0, .012, seam)) * .10
        chip = smooth(.60, .63, fbm(rng, X, Y, 4, octv=6)); H = H - chip * .16 + chip * fine * .22; hol = np.hypot((X / W * 8 + .25) % .5 - .25, ((Y / W * 6 + .25) % .5 - .25)); H = H - (1 - smooth(.018, .028, hol)) * .12
        col = mixc(mid * .7 + fine * .35, (.2, (.15, .137, .12)), (.5, (.255, .238, .212)), (.9, (.37, .35, .315))); col = col * (1 - .55 * smooth(.5, .72, run))[..., None]; rust = smooth(.62, .74, run) * smooth(.45, .6, mid); col = col + (np.array((.20, .080, .032)) - col) * (rust * .55)[..., None]; col = col * (1 - .3 * chip)[..., None]; sheet('g', H, col, .9)
        rb = metal('rebar', (.17, .06, .028), .7, .5, bump=.5, scale=9); N = 600
        for q in range(26):
            y = -W / 2 + W * (q + .5) / 26; 
            idx = int((y / W + .5) * N) % N; runs = np.where(chip[idx] > .8)[0]
            if len(runs) and q % 2 == 0: # bars show where the concrete has come off
                for a in np.split(runs, np.where(np.diff(runs) > 1)[0] + 1):
                    if len(a) > 12: cyl((a[0] / N * W - W / 2, y, .13), (a[-1] / N * W - W / 2, y, .13), .022, rb, n=8, bevel=0)
    else:
        # dressed stone blocks in courses, joints worn open
        e = (np.arange(700) + .5) / 700 * W - W / 2; X, Y = np.meshgrid(e, e); wx = fbm(rng, X, Y, 5, octv=5) - .5; wy = fbm(rng, X, Y, 5, octv=5) - .5; mid = fbm(rng, X, Y, 6, octv=6, gain=.55); fine = fbm(rng, X, Y, 28, octv=5, gain=.65); R0 = 20; yy = (Y / W + .5) * R0 + wy * .16; row = np.floor(yy).astype(int) % R0; fy = yy - np.floor(yy); n = 11; off = rng.random(R0); cut = np.sort((np.arange(n) + rng.uniform(-.24, .24, (R0, n))) / n, axis=1)
        xx = (X / W + .5 + wx * .012 + off[row]) % 1; k = np.zeros(X.shape, int); edge = np.full(X.shape, 9.)
        for i in range(n): k = np.where(xx >= cut[row, i], i, k); d = np.abs((xx - cut[row, i] + .5) % 1 - .5); edge = np.minimum(edge, d * W)
        k = np.where(xx < cut[row, 0], n - 1, k); val = rng.random((R0, n))[row, k]; val2 = rng.random((R0, n))[row, k]; edge = np.minimum(edge, np.minimum(fy, 1 - fy) * W / R0); H = smooth(0, .085 + .05 * mid, edge) * .24 + val * .10 + mid * .20 + fine * .08 - smooth(.62, .72, fbm(rng, X, Y, 9, octv=5)) * .13
        col = mixc(val2 * .55 + mid * .4 + fine * .2, (.15, (.17, .160, .145)), (.55, (.30, .285, .26)), (.95, (.43, .41, .375))); col = col * (.42 + .58 * smooth(0, .07, edge))[..., None]; light(3.5, .55, (1, .90, .76)); sheet('g', H, col, .92)
    shoot({'house': 'tile-CITY_house', 'span': 'tile-CITY_span', 'stone': 'tile-brick'}[name], W, W, 768, 768)


def cap(name):
    """The strip on top of the ground: 1024 x 96 px for 512 x 48 game px, 16 of them above the surface. x repeats."""
    H0 = 48 / 512 * W; L = 16 / 512 * W; px = W / 512; rng = np.random.default_rng(sum(map(ord, name)) * 5); up = (.0, .0)
    def strand(verts, faces, cols, x, z, y, h, w, lean, c, bend):
        """One blade: a bent, tapering ribbon. z is height in the picture, y the distance towards the viewer."""
        i = len(verts); m = 4
        for q in range(m + 1): t = q / m; cx = x + lean * h * t ** bend; cz = z + h * (t - .18 * abs(lean) * t * t); ww = w * (1 - t) ** .7 * .5 + .002; verts += [(cx - ww, cz, y + .03 * t), (cx + ww, cz, y + .03 * t)]; cols += [tuple(a * (.42 + .75 * t) for a in c)] * 2
        for q in range(m): faces.append((i + 2 * q, i + 2 * q + 1, i + 2 * q + 3, i + 2 * q + 2))
    def ribbons(verts, faces, cols, rough=.6):
        me = bpy.data.meshes.new('b'); me.from_pydata(verts, [], faces); me.attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.array([(*c, 1) for c in cols], np.float32).ravel()); m, k = new_mat('b'); at = k('ShaderNodeAttribute', attribute_name='c'); b = k('ShaderNodeBsdfPrincipled', {'Base Color': (at, 0), 'Roughness': rough, 'Specular IOR Level': .25}); tr = k('ShaderNodeBsdfTranslucent', {0: (at, 0)}); finish(k, k('ShaderNodeMixShader', {0: .32, 1: b, 2: tr})); me.materials.append(m)
        for c in (-1, 0, 1): o = link(bpy.data.objects.new('b', me)); o.location.x = c * W
    def roll(prof, depth, colf, rough, rnd=.55, rows=90, cols_n=1100, noise=.05):
        """A thick layer seen from the front: its upper edge rolls away from the viewer and its lower edge is ragged. prof(x) -> (top, bottom)."""
        xs = np.linspace(-W / 2, W / 2, cols_n + 1); t, b = prof(xs); v = np.linspace(0, 1, rows); XX, VV = np.meshgrid(xs, v); Z = b + (t - b) * VV; prof_y = depth * np.sqrt(np.clip(1 - (np.abs(VV * 2 - 1)) ** 3.2, 0, 1)); f1 = fbm(rng, XX, Z, 40, 40, 5); f2 = fbm(rng, XX, Z, 11, 11, 5); D = prof_y + (f1 - .5) * noise + (f2 - .5) * noise * 3
        co = np.stack([XX, Z, D], -1).reshape(-1, 3); i = np.arange(rows * (cols_n + 1)).reshape(rows, -1); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); me = bpy.data.meshes.new('r'); me.from_pydata(co.tolist(), [], f.tolist()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); col = colf(XX, VV, f1, f2, Z); me.attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([col, np.ones(col.shape[:2] + (1,))], -1).astype(np.float32).ravel()); m, k = new_mat('r'); at = k('ShaderNodeAttribute', attribute_name='c'); bs = k('ShaderNodeBsdfPrincipled', {'Base Color': (at, 0), 'Roughness': rough, 'Specular IOR Level': .3})
        if name == 'VOLCANO_ISLAND': k.l.new(k.ramp(k('ShaderNodeMath', {0: (k('ShaderNodeSeparateColor', {0: (at, 0)}), 0), 1: 1.0}, operation='SUBTRACT'), (0.0, (0, 0, 0)), (.5, (1, .10, .01)), (1.0, (1, .45, .08))).outputs[0], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = 4
        finish(k, bs); me.materials.append(m); link(bpy.data.objects.new('r', me))
        for c in (-1, 1): o = link(bpy.data.objects.new('r', me)); o.location.x = c * W
    n1 = lambda xs, f, o=4: fbm(rng, xs[None, :], xs[None, :] * 0, f, 4, o)[0]
    if name == 'GREEN_VALLEY':
        light(4.0, .75, (1, .93, .78)); soil = lambda X, V, a, b, Z: mixc(a * .6 + b * .4, (.2, (.030, .020, .008)), (.8, (.075, .062, .022)))
        roll(lambda xs: (np.full(xs.shape, -.02), -.16 - .20 * n1(xs, 14)), .16, soil, .95)
        G = ((.055, .125, .012), (.085, .175, .018), (.130, .215, .022), (.17, .235, .035)); v, f, c = [], [], []
        for q in range(2600): x = rng.uniform(-W / 2, W / 2); strand(v, f, c, x, rng.uniform(-.10, .02), rng.uniform(-.25, .18), rng.uniform(.10, .27) * (1.18 if rng.random() < .1 else 1), rng.uniform(.016, .034), rng.normal(.05, .38), G[rng.integers(0, 4)], 1.6)
        ribbons(v, f, c); v, f, c = [], [], []
        for q in range(2300): x = rng.uniform(-W / 2, W / 2); h = -rng.uniform(.10, .40) * (.6 + .8 * value(np.random.default_rng(3), np.array([[x / W * 26]]), np.zeros((1, 1)), 26, 1)[0, 0]); strand(v, f, c, x, rng.uniform(-.04, .05), .20 + rng.uniform(0, .10), h, rng.uniform(.016, .036), rng.normal(0, .30), tuple(a * .85 for a in G[rng.integers(0, 3)]), 1.4)
        ribbons(v, f, c); rt = metal('root', (.16, .10, .055), .9, 0)
        for q in range(46):
            x, z = rng.uniform(-W / 2, W / 2), -.2; pts = []
            for i in range(rng.integers(5, 11)): pts.append((x, z, .06)); x += rng.normal(0, .028); z -= .042
            tube(pts, rng.uniform(.005, .011), rt)
        w = metal('fl', (.85, .80, .62), .7, 0); y2 = metal('fl2', (.80, .52, .05), .7, 0)
        for q in range(22): ball(rng.uniform(-W / 2 + .1, W / 2 - .1), rng.uniform(.08, .20), .3, rng.uniform(.014, .024), w if q % 3 else y2)
    elif name == 'FROZEN_MOUNTAIN':
        light(2.3, .80, (1, .90, .78), (.46, .66, 1)); drip = lambda xs: -.17 - .34 * smooth(.45, .75, n1(xs, 13, 3)) - .05 * n1(xs, 60, 2); tp = lambda xs: .10 + .10 * n1(xs, 8, 3)
        ic = lambda X, V, a, b, Z: mixc(V * .7 + b * .3, (.0, (.16, .42, .62)), (.8, (.42, .68, .82))); roll(lambda xs: (np.full(xs.shape, -.10), -.40 - .22 * n1(xs, 22, 3)), .14, ic, .15, noise=.02)
        g = metal('icicle', (.45, .70, .85), .08, 0)
        for q in range(60): x = rng.uniform(-W / 2 + .1, W / 2 - .1); h = rng.uniform(.08, .30); cyl((x, -.36, .16), (x, -.36 - h, .15), rng.uniform(.014, .028), g, r2=.002, n=10, bevel=0)
        roll(lambda xs: (tp(xs), drip(xs)), .34, lambda X, V, a, b, Z: mixc(V + (b - .5) * .3, (.0, (.62, .74, .88)), (.45, (.86, .91, .97))), .55, noise=.02)
    elif name == 'DESERT_WAR':
        light(3.7, .60, (1, .87, .68)); roll(lambda xs: (.02 + .05 * n1(xs, 6, 3), -.26 - .40 * n1(xs, 11, 5)), .24, lambda X, V, a, b, Z: mixc(V * .6 + a * .3 + b * .2 + .16 * np.sin(Z * 62 + b * 9), (.1, (.44, .225, .082)), (.6, (.66, .39, .165)), (1, (.78, .52, .25))), .95, noise=.035)
        st = stone_mat('s', ((.42, .20, .085), (.28, .115, .05), (.55, .31, .15))); ms = [rock_mesh(i, st, 3) for i in range(4)]; v, f, c = [], [], []
        for q in range(70): o = link(bpy.data.objects.new('s', ms[q % 4])); a = rng.uniform(.012, .055); o.location = (rng.uniform(-W / 2 + .1, W / 2 - .1), rng.uniform(-.05, .05) - (a if rng.random() < .3 else 0), .20); o.scale = (a, a * .7, a)
        for q in range(26):
            x = rng.uniform(-W / 2 + .2, W / 2 - .2)
            for i in range(9): strand(v, f, c, x + rng.normal(0, .02), -.02, .1, rng.uniform(.10, .27), .013, rng.normal(0, .55), (.36, .27, .10), 1.5)
        ribbons(v, f, c)
    elif name == 'VOLCANO_ISLAND':
        light(3.6, .45, (1, .80, .62), (.60, .58, .85))
        def crust(X, V, a, b, Z): g = fbm(rng, X, Z, 12, 12, 5); hot = (1 - smooth(0, .022, np.abs(g - .5))) * smooth(.40, .56, fbm(rng, X, Z * 0, 9, 9, 3)) * smooth(.08, .25, V) * (1 - smooth(.62, .85, V)); c = mixc(a * .6 + b * .4, (.2, (.018, .014, .015)), (.8, (.085, .066, .064))); c[..., 0] += hot * 2.0; return c
        roll(lambda xs: (.03 + .06 * n1(xs, 30, 4), -.24 - .34 * n1(xs, 17, 5)), .22, crust, .85, noise=.11); st = stone_mat('s', ((.05, .04, .04), (.08, .045, .036), (.12, .095, .09)), scale=2.4, bump=1.0); ms = [rock_mesh(i, st, 3) for i in range(5)]
        for q in range(190): o = link(bpy.data.objects.new('s', ms[q % 5])); a = rng.uniform(.015, .085) ** 1.0; o.location = (rng.uniform(-W / 2 + .1, W / 2 - .1), rng.uniform(-.03, .06), .10 + rng.uniform(0, .14)); o.scale = (a, a * .75, a); o.rotation_euler = tuple(rng.uniform(0, 6, 3))
    elif name == 'MOON_BASE':
        light(4.0, .30, (1, .97, .92), (.55, .66, 1), soft=1); roll(lambda xs: (.02 + .05 * n1(xs, 14, 4), -.24 - .32 * n1(xs, 15, 5)), .22, lambda X, V, a, b, Z: mixc(V * .5 + a * .4 + b * .2, (.15, (.20, .202, .215)), (.65, (.36, .362, .375)), (1, (.47, .47, .48))), .95, noise=.06); st = stone_mat('s', ((.30, .30, .315), (.20, .20, .215), (.42, .42, .43))); ms = [rock_mesh(i, st, 3) for i in range(5)]
        for q in range(110): o = link(bpy.data.objects.new('s', ms[q % 5])); a = .012 + .075 * rng.random() ** 3; o.location = (rng.uniform(-W / 2 + .1, W / 2 - .1), rng.uniform(-.05, .05), .18); o.scale = (a, a * .7, a); o.rotation_euler = tuple(rng.uniform(0, 6, 3))
    else:
        light(3.6, .60, (1, .86, .70)); rng2 = np.random.default_rng(4)
        # broken asphalt on gravel, a kerb stone course below it in places, loose pieces on top
        roll(lambda xs: (np.full(xs.shape, -.10), -.36 - .24 * n1(xs, 26, 5)), .13, lambda X, V, a, b, Z: mixc(a * .8 + b * .2, (.25, (.055, .047, .040)), (.6, (.150, .130, .110)), (.85, (.24, .22, .19))), .95, noise=.16)
        asp = wall_mat('asp', (.080, .079, .082), (.045, .045, .048), 5, 1.0, .1); pav = wall_mat('pav', (.30, .28, .25), (.19, .175, .155), 3, .8, .2); x = -W / 2
        while x < W / 2 - .02:
            w = min(rng.uniform(.5, 2.1), W / 2 - x); w = w if W / 2 - x - w > .25 else W / 2 - x; box(x + w / 2, -.075 + rng.uniform(-.012, .012), .05, w - .022, .19, .36, pav if rng.random() < .16 else asp, .018, (0, 0, rng.uniform(-1.6, 1.6))); x += w
        line = metal('line', (.52, .40, .11), .9, 0, bump=.8)
        for q in range(9): x = -W / 2 + W * (q + .5) / 9; box(x, .016, .10, .42, .012, .12, line, .003)
        st = stone_mat('s', ((.27, .255, .235), (.17, .16, .15), (.36, .34, .31))); bk = stone_mat('b', ((.32, .095, .045), (.22, .07, .04), (.40, .19, .12))); ms = [rock_mesh(i, st if i % 3 else bk, 3, .42) for i in range(6)]
        for q in range(110): o = link(bpy.data.objects.new('s', ms[q % 6])); a = .012 + .07 * rng.random() ** 2.6; o.location = (rng.uniform(-W / 2 + .1, W / 2 - .1), .02 + a * .4, .18); o.scale = (a, a * .7, a); o.rotation_euler = tuple(rng.uniform(0, 6, 3))
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = W; o = link(bpy.data.objects.new('c', c)); o.location = (0, L - H0 / 2, 30); s.camera = o; s.render.resolution_x, s.render.resolution_y = int(2048 * SCALE), int(192 * SCALE); s.render.filepath = f'{OUT}/cap-{name}.png'; bpy.ops.render.render(write_still=True)


for q in NAMES:
    reset(SPP); bpy.context.scene.cycles.max_bounces = 3
    {'tiles': tile, 'walls': wall, 'caps': cap}[KIND](q)
    print('done', q, flush=True)
