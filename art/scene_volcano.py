"""VOLCANO_ISLAND: erupting volcano at dusk. Usage: python scene_volcano.py OUT PART[,PART] [scale] [samples]
Parts: plume (numpy only), sky, 1, 2, 3. `sky` needs `plume` first. These are the under-drawing (v-*.npy); `picture` below paints
the finished layers from it, run by pack_06.py."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from pack_06 import *
try: import bpy
except ImportError: bpy = None  # plain Python: only the painting is needed
if bpy: from kit import *

NAME = 'VOLCANO_ISLAND'
CRATER = (1330, 338)  # tip of the ideal cone in the 1920 x 1080 sky picture
VENT = 402  # row of the open crater, lower because the tip is blown off
HORIZON = 612


def dusk(w=1920, h=1080):
    """Sky behind everything, linear light: violet above, a burning band on the left horizon where the sun went down."""
    y = (np.arange(h) + .5)[:, None] / h * 1080; x = (np.arange(w) + .5)[None, :] / w * 1920
    st = [(0, '#24223f'), (170, '#3a2f55'), (330, '#6b3d5e'), (460, '#b05a58'), (545, '#d9693f'), (612, '#f7935a'), (1080, '#b4522f')]
    c = np.stack([np.interp(y[:, 0], [a for a, _ in st], [hexl(b)[i] for _, b in st]) for i in range(3)], -1)[:, None, :].repeat(w, 1)
    d = np.hypot((x - 330) / 900, (y - 600) / 330); c = c * (.42 + .55 * np.exp(-d ** 2 * 1.1))[..., None] + np.exp(-(d * 1.5) ** 2)[..., None] * np.array([.95, .40, .11]) * .38
    return c.astype(np.float32), x, y


def streaks(c, x, y):
    """High torn clouds, lit from below on the sunset side: a sheet of ripples broken by large gaps, thinner towards the horizon."""
    X, Y = np.broadcast_arrays(x, y); q = 260 / np.maximum(740 - Y, 60); U = (X - 700) * q / 330 + 5; V = q * 3.1  # as if seen from below, so rows close up far away
    wx, wy = fbm(U * .8, V * .8, 3, octv=5, seed=8), fbm(U * .8, V * .8, 7, octv=5, seed=9); f = lambda dv: fbm(U * .85 + wx * .35, (V + dv) * 1.75 + wy * .45 + U * .12, 1.5, octv=9, gain=.60, seed=23)
    n = f(0); m = fbm(U * .34 + 2, V * .55, 5, octv=4, seed=6); fade = np.clip((600 - Y) / 190, 0, 1); a = smooth(n * 1.15 + m * 1.1, -.02, .40) * fade; e = np.clip((n - f(-.06)) * 3.2 + .5, 0, 1)
    side = np.exp(-((X - 250) / 950) ** 2) * np.clip(Y / 480 + .16, .16, 1); lit = side[..., None] * np.array([1.05, .36, .17]) * (e * .95 + .12)[..., None]; dark = np.array([.050, .034, .066]) * (1 + side[..., None] * .9)
    a = a[..., None] * .80; return (c * (1 - a) + (dark + lit) * a).astype(np.float32)


def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def plume(out, sc):
    """The ash column: puffs on puffs on puffs, then light is walked through it."""
    r = np.random.default_rng(11); W, H, D = 1920, 760, 620; cx, cy = CRATER; path = []
    t = 0
    while t < 1:  # rises, leans with the wind, spreads into an umbrella
        x = cx + 20 * t + 330 * t ** 2.4; y = VENT - 12 - 446 * t ** .95; path.append((x, y, 300, 30 + 122 * t ** .8 + 12 * np.sin(t * 17))); t += .035 * (.45 + 1.2 * t)
    P = np.array(path)
    um = [(1560 + 46 * i, -6 + r.uniform(-34, 40) + i * 2, 300 + r.uniform(-110, 110), 120 + r.uniform(-22, 28)) for i in range(11)] + [(1330 - 60 * i, -14 + r.uniform(-14, 14) - 9 * i, 300 + r.uniform(-80, 80), 92 - 11 * i) for i in range(4)]
    big = []
    for q in P:
        for _ in range(5): v = r.normal(size=3); v /= np.linalg.norm(v); k = r.uniform(.38, .66); big.append((q[0] + v[0] * q[3] * .72, q[1] + v[1] * q[3] * .5, q[2] + v[2] * q[3] * .6, q[3] * k))
    lv = [np.array(big + um)]
    for n, k, push in ((14, .44, .92), (14, .42, .95)):
        s = lv[-1]; v = r.normal(size=(len(s), n, 3)); v /= np.linalg.norm(v, axis=-1, keepdims=True); v[..., 2] = -np.abs(v[..., 2]) * .9 + .1 * v[..., 2]; q = s[:, None, 3:] * r.uniform(.65, 1.2, (len(s), n, 1)); lv.append(np.concatenate([s[:, None, :3] + v * s[:, None, 3:] * push, q * k], -1).reshape(-1, 4))
    pf = np.concatenate(lv); pf = pf[pf[:, 3] > 5]; pf = pf[(pf[:, 1] > -160)]
    sun = np.array([-.80, -.42, -.30]); sun /= np.linalg.norm(sun)
    fl = [(1408, 170, 262, 28, .7, .68, 1.5), (1500, 104, 240, 40, .5, .48, 1.1)]
    prm = [9, 34, 7, .12, *sun, .74, .33, .20, .024, .024, .050, .042, .021, .036, cx - 4, VENT - 34, 300, 60, 3.0, .66, .09, 5.0, 3, len(fl), 0, 0, *np.ravel(fl)]
    prm = np.array(prm, np.float32); s = sc; 
    for i in (0, 1, 2, 16, 17, 18, 19, 23): prm[i] *= s
    prm[3] /= s; prm[28:].reshape(-1, 7)[:, :4] *= s
    pf[:, 1] += 160; prm[17] += 160 * s; prm[28:].reshape(-1, 7)[:, 1] += 160 * s  # head room, so that the light does not leak in at the upper edge
    c = cloud(pf * s, int(W * s), int((H + 160) * s), D * s, prm, 2.2 * s if s > .6 else 1.5)[int(160 * s):]; np.save(f'{out}/v-plume.npy', c); return c


def bolt(r, a, b, w, h, sc, fork=.5, width=2.0, depth=0):
    """A jagged lightning path as a glow picture."""
    from PIL import Image, ImageDraw
    im = Image.new('F', (w * 2, h * 2)); d = ImageDraw.Draw(im)
    def go(p, q, wd, dep):
        pts = [np.array(p, float), np.array(q, float)]
        for _ in range(6):
            n = [pts[0]]
            for u, v in zip(pts, pts[1:]): m = (u + v) / 2; e = v - u; m = m + np.array([-e[1], e[0]]) * r.normal() * .13; n += [m, v]
            pts = n
        for i, (u, v) in enumerate(zip(pts, pts[1:])):
            d.line([*(u * sc * 2), *(v * sc * 2)], fill=float(1.0 if dep == 0 else .45), width=max(1, round(wd * sc * 2 * (1 - .5 * i / len(pts)))))
        if dep < 2:
            for _ in range(4 - dep):
                i = r.integers(len(pts) // 5, len(pts) * 4 // 5); e = pts[-1] - pts[0]; L = np.linalg.norm(e) * r.uniform(.2, .42); an = np.arctan2(e[1], e[0]) + r.choice([-1, 1]) * r.uniform(.35, .9); go(pts[i], pts[i] + L * np.array([np.cos(an), np.sin(an)]), wd * .5, dep + 1)
    go(a, b, width, 0); return np.asarray(im.resize((w, h), Image.BOX))[..., None]


def back(out, sc):
    """Sky, streaks, ash column and lightning; the mountain comes in front of it."""
    w, h = round(1920 * sc), round(1080 * sc); c, x, y = dusk(w, h); c = streaks(c, x, y); r = np.random.default_rng(4)
    p = np.load(f'{out}/v-plume.npy'); q = np.zeros((h, w, 4), np.float32); q[:p.shape[0], :p.shape[1]] = p[:h, :w]
    fade = np.clip((640 - y) / 60, 0, 1)[..., None]; q = q * fade; hz = np.clip((y - 60) / 560, 0, 1)[..., None] ** 1.5 * .34; q[..., :3] = q[..., :3] * (1 - hz) + c * hz * q[..., 3:]
    c = c * (1 - q[..., 3:]) + q[..., :3]
    b = bolt(r, (1425, 96), (1362, 236), w, h, sc, width=1.7) + bolt(r, (1470, 50), (1545, 150), w, h, sc, width=1.1) * .6
    g = sum(blur(b, s * sc, False) * k for s, k in ((.6, 1.6), (4, 1.2), (18, 1.3))); c = c + g * np.array([5.0, 4.6, 7.5], np.float32); return c


# ---------------------------------------------------------------- shared by the rendered parts
def attr(me, name, v):
    v = np.asarray(v, np.float32)
    if v.ndim > 1 and v.shape[-1] == 3: a = me.attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([v.reshape(-1, 3), np.ones((v.size // 3, 1), np.float32)], -1).ravel())
    else: me.attributes.new(name, 'FLOAT', 'POINT').data.foreach_set('value', v.ravel())


def sheet(name, P, mat, copies=(0,), step=0, **at):
    """Mesh from a grid of points (rows, columns, xyz) with colours per point; copies are linked at multiples of step in x."""
    ny, nx = P.shape[:2]; me = bpy.data.meshes.new(name); i = np.arange(ny * nx).reshape(ny, nx); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    raw_mesh(me, P.reshape(-1, 3), f); me.materials.append(mat); [attr(me, k, v) for k, v in at.items()]
    for c in copies: o = link(bpy.data.objects.new(name, me)); o.location.x = c * step
    return me


def raw_mesh(me, co, f, smooth=True):
    n = f.shape[1]; me.vertices.add(len(co)); me.vertices.foreach_set('co', np.asarray(co, np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32)); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, n, dtype=np.int32)); me.polygons.foreach_set('use_smooth', np.full(len(f), smooth)); me.update(calc_edges=True)


def periodic(k, W):
    """Texture position that repeats every W in x: x runs round a circle in 4D noise. Returns (vector, w)."""
    s = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)}); a = k.math('MULTIPLY', (s, 0), math.tau / W); r = W / math.tau
    return k('ShaderNodeCombineXYZ', {0: k.math('MULTIPLY', k.math('COSINE', a), r), 1: k.math('MULTIPLY', k.math('SINE', a), r), 2: (s, 1)}), (s, 2)


def noise(k, pos, scale, detail=6.0, rough=.6):
    return k('ShaderNodeTexNoise', {'Vector': pos[0], 'W': pos[1], 'Scale': scale, 'Detail': detail, 'Roughness': rough}, noise_dimensions='4D')


def haze(k, sh, near, length, low, high, z0, z1, most=1.0, ground=0.0, gz=3.0):
    """Air between the eye and the thing, only for the camera: grows with y, thicker near the ground."""
    s = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)}); d = k.math('MAXIMUM', k.math('SUBTRACT', (s, 1), near), 0.0); f = k.math('SUBTRACT', 1.0, k.math('EXPONENT', k.math('DIVIDE', d, -length)))
    if ground: f = k.math('MAXIMUM', f, k.math('MULTIPLY', k.math('EXPONENT', k.math('DIVIDE', k.math('MAXIMUM', k.math('SUBTRACT', (s, 2), z0), 0.0), -gz)), ground))
    f = k.math('MULTIPLY', k.math('MULTIPLY', f, most), (k('ShaderNodeLightPath'), 0)); c = k.mix(k('ShaderNodeMapRange', {0: (s, 2), 1: z0, 2: z1}), low, high)
    return k('ShaderNodeMixShader', {0: f, 1: sh, 2: k('ShaderNodeEmission', {0: (c, 2)})})


def lava_ramp(k, h): return k.ramp(h, (.0, (0, 0, 0)), (.18, (.10, .004, .001)), (.42, (.75, .055, .004)), (.72, (1, .20, .018)), (1.0, (1, .46, .10)))


def rock_mat(name, W, fine=2.2, bump=.6, dist=.12, glow=14.0, rough=.85, air=None, spec=.35, pos=None):
    """Rock whose colour ('col') and heat ('hot') are baked per point; the shader adds grain, cracks in the crust and air."""
    m, k = new_mat(name); P = pos(k) if pos else periodic(k, W); n = noise(k, P, fine, 8.0, .62); n2 = noise(k, P, fine * 5, 4.0); col = (k('ShaderNodeAttribute', attribute_name='col'), 0); hot = (k('ShaderNodeAttribute', attribute_name='hot'), 2)
    c = k.mix(1.0, col, k.ramp(n, (.32, .55), (.68, 1.35)), 'MULTIPLY'); crust = k.ramp(noise(k, P, fine * 1.5, 6.0, .72), (.42, .22), (.55, 1.0)); h = k.math('MULTIPLY', hot, crust)
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': rough, 'Specular IOR Level': spec, 'Emission Color': lava_ramp(k, h), 'Emission Strength': k.math('MULTIPLY', k.math('POWER', h, 1.5), glow), 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': dist, 'Height': k.math('ADD', n, k.math('MULTIPLY', n2, .35))})})
    finish(k, haze(k, b, **air) if air else b); return m


def light(e, col, to, size=2.0, kind='SUN'):
    """Sun shining towards `to`."""
    d = bpy.data.lights.new('l', kind); d.energy = e; d.color = col; d.angle = R(size); o = link(bpy.data.objects.new('l', d)); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(to).to_track_quat('-Z', 'Y'); return o


def world(top, low, power):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)})
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: k.ramp(k('ShaderNodeMapRange', {0: (z, 2), 1: -1.0, 2: 1.0}), (.45, tuple(c * .25 for c in low)), (.52, low), (.85, top)), 1: power})})


def render(path, spp):
    """Linear light straight to numpy (premultiplied RGBA)."""
    s = bpy.context.scene; s.cycles.samples = spp; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.cycles.max_bounces = 4; s.cycles.sample_clamp_indirect = 6; shot(path + '.exr')
    i = bpy.data.images.load(path + '.exr', check_existing=False); w, h = i.size; a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(h, w, 4)[::-1].copy(); bpy.data.images.remove(i); os.remove(path + '.exr'); return a


def lerp(a, b, t): return np.asarray(a) * (1 - t[..., None]) + np.asarray(b) * t[..., None]


def flows(H, x, y, starts, width, seed, wrap=None, wander=.5, steps=1500, stop=.15):
    """Lava runs downhill from the start points. Returns heat 0..1 and distance-like width field."""
    r = np.random.default_rng(seed); dx = x[1] - x[0]; ny, nx = H.shape; S = blur(H[..., None], 3)[..., 0]; gy, gx = np.gradient(S, dx); hot = np.zeros_like(H)
    for sx, sy, w in starts:
        px, py = sx, sy; dxy = np.array([0., -1.]); m = 0
        for t in range(steps):
            i = int((px - x[0]) / dx); j = int((py - y[0]) / dx)
            if wrap: i %= nx
            if not (2 < i < nx - 3 and 2 < j < ny - 3) or H[j, i] < stop: break
            g = -np.array([gx[j, i], gy[j, i]]); g /= np.linalg.norm(g) + 1e-6; m = m * .93 + r.normal() * .12 * wander; dxy = dxy * .80 + (g + np.array([-g[1], g[0]]) * m) * .20; dxy /= np.linalg.norm(dxy) + 1e-6; px += dxy[0] * dx * 1.3; py += dxy[1] * dx * 1.3
            k = t / steps; ww = w * (1 + 1.6 * k) * (1 + .25 * np.sin(t * .05 + sx)); e = int(ww * 2.2 / dx) + 2; j0, j1, i0, i1 = max(0, j - e), min(ny, j + e), max(0, i - e), min(nx, i + e)
            q = np.hypot(x[None, i0:i1] - px, y[j0:j1, None] - py) / ww; hot[j0:j1, i0:i1] = np.maximum(hot[j0:j1, i0:i1], np.exp(-q * q * 1.1) * (1 - .35 * k))
            if r.random() < .0022 and w > .16: starts.append((px, py, w * .62))
    return hot


# ---------------------------------------------------------------- the volcano (baked into the sky)
FOCAL, DIST, EYE = 1840.0, 110.0, 3.0


def mountain(sc, spp):
    s = reset(spp); cx = (CRATER[0] - 960) / FOCAL * DIST; top = EYE + (HORIZON - CRATER[1]) / FOCAL * (DIST - 2)
    dx = .075 if sc > .6 else .13; x = np.arange(-46, 82, dx); y = np.arange(-40, 34, dx); X, Y = np.meshgrid(x, y); U, V = X - cx, Y; w = fbm(X / 9, Y / 9, octv=4, seed=3) * 5; r = np.hypot(U + w * .4, V + w * .3); a = np.arctan2(V, U)
    cone = top * np.clip(1 - r / 35, 0, None) ** 1.75; ribs = fbm(np.cos(a) * 3.4, np.sin(a) * 3.4, r / 26, octv=5, ridged=True, seed=12) - .45
    H = cone * (1 + .10 * fbm(U / 14, V / 14, octv=3, seed=9)) + ribs * 4.2 * smooth(r, 3, 12) * smooth(-r, -40, -16) + (fbm(X / 13 + w * .06, Y / 9, octv=7, gain=.42, seed=14) + .30) * 5.0 * smooth(-np.hypot(U * .62, V * 1.25), -46, -22) * smooth(r, 10, 26)
    side = np.hypot(U + 15.5, V + 9); H = np.maximum(H, 5.6 - side * 1.15 + ribs)  # a small old cone on the left flank
    H, fl = erode(H, 260000 if sc > .6 else 90000, life=90, cap=6, ero=.30, dep=.18, minh=.4, seed=8)
    rim = top - 1.2; crater = np.hypot(U, V); H = np.where(crater < 3.4, np.minimum(H, rim - .9 * np.clip(3.0 - crater, 0, 1.6) + fbm(X * .9, Y * .9, octv=4, seed=4) * 1.3), H); notch = np.exp(-((U + .5) / 1.0) ** 2) * (V < 0) * smooth(-crater, -4.6, -2.0); H = H - notch * 1.2
    H = H - 1.5 + fbm(X / 2, Y / 2, octv=5, seed=6) * .22 + (cells(X * .9, Y * .9, 0, seed=2)[0] - .5) * -.12
    st = [(cx - .5, -2.2, .34), (cx + .9, -2.0, .17), (cx - 1.7, -1.9, .15), (cx - 15.4, -10.5, .13), (cx + 8.0, -8.5, .16), (cx - 6.0, -7.0, .15), (cx + 3.2, -3.4, .14), (cx + 14, -8, .12)]
    hot = flows(H, x, y, st, .4, 5, steps=int(900 * .075 / dx)); hot = np.maximum(hot, np.clip(2.5 - crater, 0, 1)); H = H + np.clip(hot, 0, .3) * .5 - smooth(hot, .3, .8) * .22
    H = H + (H < .8) * 0; gy, gx = np.gradient(H, dx); nz = 1 / np.sqrt(1 + gx ** 2 + gy ** 2); n = fbm(X / 3, Y / 3, octv=6, seed=30); st = np.sin(H * 5 + n * 9) * .5 + .5
    ash = smooth(nz + n * .30, .66, .86); col = lerp((.026, .021, .024), (.072, .050, .046), st * .8); col = lerp(col, (.165, .140, .150), ash * (.20 + .65 * smooth(H, 3, 13))); col = lerp(col, (.17, .070, .040), smooth(n, .08, .3) * smooth(H, 9, 18) * .6)
    col = lerp(col, (.022, .016, .018), smooth(np.log1p(fl), 1.0, 3.6) * .8); col = lerp(col, (.018, .013, .014), smooth(blur(hot[..., None], 4)[..., 0], .02, .25))
    air = dict(near=62 - DIST + 0, length=190, low=(.40, .14, .085), high=(.11, .052, .085), z0=0, z1=13, most=.9, ground=.45, gz=1.7)
    pos = lambda k: ((k('ShaderNodeNewGeometry'), 0), 0.0)
    sheet('volcano', np.stack([X, Y, H], -1), rock_mat('rock', 1, 1.4, .7, .10, 26.0, air=air, pos=pos), col=col, hot=hot)
    # the sea: small waves, mirrors the burning sky and the lava
    m, k = new_mat('sea'); co = k('ShaderNodeMapping', {0: (k('ShaderNodeNewGeometry'), 0), 3: (.7, 2.2, 1)}); wv = k('ShaderNodeTexNoise', {'Vector': co, 'Scale': 1.3, 'Detail': 7.0, 'Roughness': .62})
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (.012, .012, .02, 1), 'Roughness': .16, 'Normal': k('ShaderNodeBump', {'Strength': .32, 'Distance': .25, 'Height': wv})}); finish(k, haze(k, b, **{**air, 'length': 210, 'ground': 0.0, 'high': air['low']}))
    bm = bmesh.new(); bmesh.ops.create_grid(bm, size=1); o = mesh('sea', bm, m); o.scale = (900, 900, 1); o.location = (0, 700, 0)
    light(6.6, (1, .54, .30), (.88, .10, -.38), 1.5); light(.8, (.5, .55, 1), (-.7, -.25, -.55), 12); world((.12, .13, .32), (.42, .20, .19), .75)
    p = bpy.data.lights.new('fire', 'POINT'); p.energy = 26000; p.color = (1, .30, .07); p.shadow_soft_size = 1.5; q = link(bpy.data.objects.new('fire', p)); q.location = (cx, -1, top + 3.5)
    c = bpy.data.cameras.new('c'); c.sensor_width = 36; c.lens = FOCAL / 1920 * 36; c.shift_y = (HORIZON - 540) / 1920; c.clip_end = 3000; o = link(bpy.data.objects.new('c', c)); o.location = (0, -DIST, EYE); o.rotation_euler = (R(90), 0, 0); s.camera = o; s.render.resolution_x = round(1920 * sc); s.render.resolution_y = round(1080 * sc)
    return render(OUT + '/v-mountain', spp)


def sky(out, sc, spp):
    a = mountain(sc, spp); np.save(f'{out}/v-mountain.npy', a.astype(np.float16)); skypost(out, sc)


def fountain(w, h, sc):
    """Glowing blobs thrown out of the crater, drawn as short streaks along their path."""
    from PIL import Image, ImageDraw
    r = np.random.default_rng(3); im = Image.new('F', (w * 2, h * 2)); d = ImageDraw.Draw(im); q = sc * 2
    for _ in range(520):
        a = r.normal() * .24 + .05; v = r.gamma(4, 13) + 12; vx, vy = np.sin(a) * v, -np.cos(a) * v; t = .04 + 2.4 * r.random() ** 1.7 * v / 45; g = 34; L = r.uniform(.05, .16); p = lambda t: ((CRATER[0] - 3 + r.normal() * 0 + vx * t) * q, (VENT - 1 + vy * t + g * t * t / 2) * q)
        if p(t)[1] > (VENT + 14) * q: continue
        d.line([p(t), p(t + L)], fill=float(r.uniform(.3, 1) * np.exp(-t * .35)), width=max(1, round(r.uniform(.5, 1.7) * q)))
    return np.asarray(im.resize((w, h), Image.BOX))[..., None]


def skypost(out, sc):
    from PIL import Image
    a = np.load(f'{out}/v-mountain.npy').astype(np.float32); c = back(out, sc); a, g = bloom(a, 1.0, .5, [s * sc for s in (2, 8, 30)], False); c = c * (1 - a[..., 3:]) + a[..., :3]
    f = fountain(c.shape[1], c.shape[0], sc); c = c + (f * 4 + blur(f, 2 * sc) * 2.5 + blur(f, 12 * sc) * 2.2) * np.array([1, .30, .05], np.float32)
    Image.fromarray((film(c) * 255 + .5).astype(np.uint8)).save(f'{out}/sky-{NAME}.png')


# ---------------------------------------------------------------- the three seamless layers and the foreground
W = 102.4  # units per tile, 20 px each
HT = {'1': (640, 372), '2': (600, 226), '3': (560, 205), 'fore': (420, 250)}  # picture height, row where z = 0, y = 0 lies
PITCH = 9
PINK, MAUVE = (.36, .13, .095), (.12, .055, .095)


def wrapd(X, c): return (X - c + W / 2) % W - W / 2
def bump_x(X, c, w, p=2): return np.exp(-np.abs(wrapd(X, c) / w) ** p)


def columns(name, size, y0, y1, hf, mat, seed, bottom=-14.0, tint=(.058, .058, .068)):
    """Basalt: a field of irregular six-sided columns that share their corners. hf(x, y) -> (height, keep)."""
    nx = int(round(W / (size * math.sqrt(3)))); dx = W / nx; s = dx / math.sqrt(3); rows = int((y1 - y0) / (1.5 * s)); rng = np.random.default_rng(seed); V = []; F4 = []; F6 = []; C = []; n0 = 0
    ang = np.array([30, 90, 150, 210, 270, 330]) * math.pi / 180; j, i = np.meshgrid(np.arange(rows), np.arange(nx), indexing='ij'); cx = ((i + .5 * (j % 2)) * dx).ravel() - W / 2; cy = (y0 + j * 1.5 * s).ravel()
    h, keep = hf(cx, cy); lone = rng.random(len(cx)); cx, cy, h = cx[keep], cy[keep], h[keep]; n = len(cx); px = cx[:, None] + np.cos(ang) * s; py = cy[:, None] + np.sin(ang) * s
    f = 1 / s * .9; jx = fbm(px * nx / W, py * f, 0, nx, 1, seed=seed) * s * 1.1; jy = fbm(px * nx / W, py * f, 7.5, nx, 1, seed=seed + 1) * s * 1.1; px = px + jx; py = py + jy; mx = px.mean(1, keepdims=True); my = py.mean(1, keepdims=True); tilt = rng.normal(size=(n, 2)) * .10
    ring = []
    for g, dz in ((.985, None), (.975, -.10), (.94, -.025), (.86, 0)):
        X = mx + (px - mx) * g; Y = my + (py - my) * g; Z = np.full_like(X, bottom) if dz is None else h[:, None] + dz * min(1, s * 1.6) + (X - mx) * tilt[:, :1] + (Y - my) * tilt[:, 1:]; ring.append(np.stack([X, Y, Z], -1))
    co = np.stack(ring, 1).reshape(-1, 3); k = np.arange(n)[:, None, None] * 24 + np.arange(3)[None, :, None] * 6; a = np.arange(6)[None, None, :]; b = (a + 1) % 6; quads = np.stack([k + a, k + b, k + 6 + b, k + 6 + a], -1).reshape(-1, 4)
    top = np.arange(n)[:, None] * 24 + 18; caps = np.concatenate([np.concatenate([top + 0, top + 1, top + 2, top + 3], 1), np.concatenate([top + 0, top + 3, top + 4, top + 5], 1)]); shade = rng.uniform(.6, 1.45, (n, 1, 1)) * np.array([1, 1, 1]) + rng.normal(size=(n, 1, 3)) * .05; col = np.repeat(np.asarray(tint) * shade, 24, 1); col[:, 12:] *= 1.7
    me = bpy.data.meshes.new(name); raw_mesh(me, co, np.concatenate([quads, caps]), False); me.materials.append(mat); attr(me, 'col', np.clip(col, 0, 1)); attr(me, 'hot', np.zeros(len(co)))
    for c in (-1, 0, 1): o = link(bpy.data.objects.new(name, me)); o.location.x = c * W


def basalt_mat(name, joint, air):
    """Column stone: cross joints at uneven heights, grain, pale dust on top, dark and wet low down."""
    m, k = new_mat(name); P = periodic(k, W); geo = k('ShaderNodeNewGeometry'); up = k('ShaderNodeSeparateXYZ', {0: (geo, 1)}); n = noise(k, P, 1.6, 8.0, .65); st = k('ShaderNodeTexNoise', {'Vector': P[0], 'W': k.math('MULTIPLY', P[1], joint), 'Scale': .9, 'Detail': 2.0, 'Roughness': .5}, noise_dimensions='4D')
    j = k.math('ABSOLUTE', k.math('SUBTRACT', k.math('FRACT', k.math('MULTIPLY', st, 7.0)), .5)); j = k.ramp(j, (.0, 0.0), (.07, 1.0)); c = k.mix(1.0, (k('ShaderNodeAttribute', attribute_name='col'), 0), k.ramp(n, (.30, .50), (.70, 1.5)), 'MULTIPLY'); c = k.mix(k.math('MULTIPLY', k.ramp((up, 2), (.6, 0.0), (.9, 1.0)), k.ramp(n, (.35, .3), (.6, 1.0))), c, (.17, .125, .12)); c = k.mix(k.math('SUBTRACT', 1.0, j), c, (.008, .006, .007))
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (c, 2), 'Roughness': .62, 'Specular IOR Level': .5, 'Normal': k('ShaderNodeBump', {'Strength': .7, 'Distance': .10, 'Height': k.math('ADD', n, k.math('MULTIPLY', j, .5))})}); finish(k, haze(k, b, **air)); return m


def ground(name, hf, y0, y1, dx, mat, seed, drops=150000, hot=None, rough=1.0):
    """Seamless field of lava rock: hf gives the big form, rain and noise give the rest; hot(H, X, Y) paints lava."""
    nx = int(W / dx); x = -W / 2 + np.arange(nx) * dx; y = np.arange(y0, y1, dx); X, Y = np.meshgrid(x, y); p = lambda c: (X / W * c, Y / W * c)
    H = hf(X, Y) + fbm(*p(14), 0, 14, 8, .5, True, seed) * 1.5 * rough + fbm(*p(40), 2, 40, 6, seed=seed + 1) * .8 * rough
    H, fl = erode(H, drops, True, life=50, cap=4, ero=.16, dep=.3, seed=seed); g = fbm(*p(20), 4, 20, 4, seed=seed + 4); d1, d2, _ = cells(*p(64), 0, 64, seed + 3); H += np.sqrt(np.clip(.36 - d1 * d1, 0, 1)) * .62 * rough * smooth(g, -.12, .12); d1, d2, _ = cells(*p(170), 0, 170, seed + 6); H += np.sqrt(np.clip(.30 - d1 * d1, 0, 1)) * .34 * rough * smooth(-g, -.10, .10)
    ht = hot(H, X, Y, x, y) if hot else np.zeros_like(H); H = H - smooth(ht, .25, .8) * .20
    gy = np.gradient(H, dx, axis=0); gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2 / dx; nz = 1 / np.sqrt(1 + gx ** 2 + gy ** 2); n = fbm(*p(30), 9, 30, 6, seed=seed + 5)
    col = lerp((.018, .016, .019), (.050, .042, .046), smooth(n, -.25, .25)); col = lerp(col, (.125, .105, .118), smooth(nz + n * .9, .86, 1.10) * .7); col = lerp(col, (.085, .036, .022), smooth(-n, .13, .30) * .5); col = lerp(col, (.012, .009, .010), smooth(blur(ht[..., None], 4, True)[..., 0], .03, .3))
    e = lambda a: np.concatenate([a, a[:, :1]], 1); PP = np.stack([X, Y, H], -1); PP = e(PP); PP[:, -1, 0] += W; sheet(name, PP, mat, (-1, 0, 1), W, col=e(col), hot=e(ht)); return x, y, H, ht


def cracks(X, Y, n, seed):
    """Thin glowing seams between cooled plates, only in some places."""
    w = fbm(X / W * n * 2, Y / W * n * 2, 3, n * 2, 4, seed=seed) * .7; d1, d2, _ = cells(X / W * n + w, Y / W * n * .8 + w, 0, n, seed); return np.clip(1 - (d2 - d1) / .055, 0, 1) * .8 * smooth(fbm(X / W * 8, Y / W * 8, 6, 8, 4, seed=seed + 1), .02, .20)


def tubes(name, segs, mat, n=7):
    """Tapered limbs from ((p, r), (q, r)) pairs as one mesh."""
    P = np.array([[*a, *b] for (a, _), (b, _) in segs]); r = np.array([[u, v] for (_, u), (_, v) in segs]); d = P[:, 3:] - P[:, :3]; d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; h = np.where(np.abs(d[:, 2:]) > .9, [[1., 0, 0]], [[0, 0, 1.]]); u = np.cross(d, h); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(d, u); a = np.arange(n) / n * math.tau
    c = np.cos(a)[None, :, None] * u[:, None] + np.sin(a)[None, :, None] * v[:, None]; co = np.stack([P[:, None, :3] + c * r[:, :1, None], P[:, None, 3:] + c * r[:, 1:, None]], 1).reshape(-1, 3); k = np.arange(len(P))[:, None] * 2 * n; i = np.arange(n)[None]; f = np.stack([k + i, k + (i + 1) % n, k + n + (i + 1) % n, k + n + i], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name); raw_mesh(me, co, f); me.materials.append(mat); return me


def dead_tree(seed, mat, fine=5):
    """A burnt tree about one unit high: bent trunk, broken limbs, bare twigs."""
    r = np.random.default_rng(seed); segs = []
    def limb(p, d, L, rad, dep):
        k = 5 if dep < 2 else 3
        for i in range(k):
            q = p + d * L / k; r1 = rad * (1 - .42 / k); segs.append(((p, rad), (q, r1))); p, rad = q, r1; d = d + r.normal(size=3) * (.13 + .06 * dep) + np.array([0, 0, .06]); d /= np.linalg.norm(d)
            if dep < fine and i > (0 if dep else 1) and r.random() < (.95 if dep < 2 else .72):
                e = d + r.normal(size=3) * .75; e[1] *= .7; e /= np.linalg.norm(e); limb(p, e, L * r.uniform(.45, .72), rad * r.uniform(.50, .66), dep + 1)
        if dep < fine and r.random() < .8: limb(p, d, L * .55, rad * .8, dep + 1)
    limb(np.zeros(3), np.array([r.normal() * .10, 0, 1.0]), .46, .034, 0); return tubes('tree', segs, mat)


def char_mat(name, air):
    m, k = new_mat(name); g = (k('ShaderNodeTexCoord'), 3); n = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: g, 3: (26, 26, 7)}), 'Scale': 1.6, 'Detail': 6.0, 'Roughness': .7}); e = k.math('MULTIPLY', k.ramp(n, (.60, 0.0), (.70, 1.0)), k.ramp((k('ShaderNodeSeparateXYZ', {0: g}), 2), (.0, 1.0), (.32, 0.0)))
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (k.mix(k.ramp(n, (.35, 0.0), (.62, 1.0)), (.010, .008, .009), (.060, .048, .046)), 2), 'Roughness': .8, 'Emission Color': (1, .16, .02, 1), 'Emission Strength': k.math('MULTIPLY', e, 5.0), 'Normal': k('ShaderNodeBump', {'Strength': .8, 'Distance': .01, 'Height': n})}); finish(k, haze(k, b, **air)); return m


def plant(trees, spots, F, seed):
    x, y, H, ht = F; r = np.random.default_rng(seed); dx = x[1] - x[0]
    for px, py, s in spots:
        i = int((px + W / 2) / dx) % len(x); j = int((py - y[0]) / dx)
        if not 0 <= j < len(y) or ht[max(0, j - 8):j + 8, max(0, i - 8):i + 8].max() > .12: continue
        me = trees[r.integers(len(trees))]; a = r.uniform(0, 6.3)
        for c in (-1, 0, 1): o = link(bpy.data.objects.new('t', me)); o.location = (px + c * W, py, H[j, i] - .05 * s); o.scale = (s, s, s); o.rotation_euler = (r.normal() * .0, 0, a)


def fire(x, y, z, e, size=.6, col=(1, .27, .05)):
    for c in (-1, 0, 1): p = bpy.data.lights.new('f', 'POINT'); p.energy = e; p.color = col; p.shadow_soft_size = size; o = link(bpy.data.objects.new('f', p)); o.location = (x + c * W, y, z)


def view(part, sc, margin=32):
    h, row = HT[part]; m = round(margin * sc); s = bpy.context.scene; camera(0, row / 20 - h / 40, W, h / 20, 20 * sc, 0, PITCH); s.render.resolution_x += 2 * m; c = s.camera; c.matrix_world = c.matrix_world @ Matrix.Translation((0, 0, 120)); bpy.data.objects[s.camera.name].data.ortho_scale = s.render.resolution_x / (20 * sc); return m


def evening(part):
    light(6.6, (1, .56, .31), (.80, .42, -.52), 1.5); light(1.3, (.42, .52, 1), (-.78, -.20, -.45), 10); world((.13, .15, .36), (.34, .19, .22), .95)


def layer(part, sc, spp):
    s = reset(spp); evening(part); q = .055 if sc > .6 else .12
    if part == '1':  # headland of basalt with a lava fall into the sea, sea stacks to the right
        air = dict(near=-16, length=46, low=PINK, high=MAUVE, z0=0, z1=11, most=.8, ground=.38, gz=2.2); bas = basalt_mat('basalt', 1.0, air); rock = rock_mat('rock', W, 1.6, .7, .12, 16.0, air=air); xf = -14.0
        def big(x, y):
            e = fbm(x / W * 9, y / W * 9, 3, 9, 5, seed=31); plan = np.maximum(bump_x(x, -27, 17, 10), np.maximum(bump_x(x, 24, 4.6, 8) * .52, bump_x(x, 34, 2.3, 8) * .34)); plan = np.maximum(plan, bump_x(x, -27, 25, 8) * .55); front = -5 + 5 * (1 - plan) + e * 9 - 2.2 * bump_x(x, xf, 2.4); t = plan * (8.6 + 2.5 * e + 1.8 * bump_x(x, -33, 6) - 1.2 * bump_x(x, xf, 3.0)); return t, front
        def cols(x, y):
            t, fr = big(x, y); r = np.random.default_rng(2).random(len(x)); d = (y - fr); step = np.clip(d / 2.2 + r * .25, 0, 1); h = t * np.where(step < 1, .30 + .62 * np.floor(step * 3 + .3) / 3 * (.75 + .25 * r), 1) + r * .5 - .5; low = r * 1.3 - .35; h = np.where((d < 0) & (d > -3.2), low * np.clip(1 + d / 3.2, 0, 1) + .1, h); return h, (t > 1.0) & (d > -3.2) & (d < np.where(wrapd(x, -24) < 27, 11, 5.0)) & (r > .02)
        columns('bas', .33 if sc > .6 else .40, -12, 14, cols, bas, 3)
        def base(x, y): t, fr = big(x, y); return np.where((y - fr > 4.2) & (np.abs(wrapd(x, -26)) < 29), t - 1.3 + fbm(x / W * 30, y / W * 30, 1, 30, 4, seed=8) * 1.6, -3.4) + smooth(y - fr, 4.0, 13) * 1.5 * (t > 2) * (np.abs(wrapd(x, -26)) < 29)
        def hot(H, X, Y, x, y): c = xf + .9 * np.sin(Y * .5); w = .55 + .03 * (Y + 8); return np.clip(1.35 - np.abs(X - c) / np.maximum(w, .3), 0, 1) * (H > 1) * smooth(-Y, -16, -6)
        F = ground('top', base, -14, 16, q * 1.3, rock, 40, 40000, hot, .45); tr = [dead_tree(i, char_mat('char', air), 4) for i in range(5)] if sc else []
        r = np.random.default_rng(6); plant(tr, [(r.normal() * 7 - 30, r.uniform(-1, 7), r.uniform(1.3, 2.6)) for _ in range(46)] + [(r.normal() * 1.6 + 24, r.uniform(1, 5), r.uniform(1.0, 1.8)) for _ in range(9)], F, 3)
        # the falling sheet of lava: follows the lip, splits round two ledges
        xs = np.linspace(-1, 1, 60); vs = np.linspace(0, 1, 160); A, B = np.meshgrid(xs, vs); fx, fy = np.array([xf]), np.array([-4.0]); t, fr = big(np.full(1, xf, float), np.array([-6.0])); top = float(t[0]) - .1; fr = float(fr[0]); wd = .75 + .55 * B + .16 * np.sin(B * 9)
        PX = xf + A * wd + .25 * np.sin(B * 4 + 1); PZ = top * (1 - B ** 1.6) + .25 * (1 - B) - .15; PY = fr + 4.6 - 5.8 * np.sqrt(np.clip(B, 0, 1)) - .25 * (1 - A ** 2); st = fbm(A * 6, B * 2.2, 0, 0, 5, seed=5); ht = np.clip(.86 - .22 * B + st * 1.9, .2, 1) * np.clip((1 - np.abs(A)) * 5, 0, 1); sheet('fall', np.stack([PX, PY, PZ], -1), rock_mat('fall', W, 2.4, .5, .08, 20.0, air=air), (-1, 0, 1), W, col=np.full((*A.shape, 3), .02), hot=ht)
        fire(xf, fr - 3.2, 1.2, 2600, .8); fire(xf, fr - 2.4, 6, 900, .8); fire(xf + 1, fr + 6, 11, 500, .8)
        m, k = new_mat('sea'); P = periodic(k, W); y = (k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeNewGeometry'), 0)}), 1); wv = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeVectorMath', {0: P[0], 1: (1, 1, 2.6)}, operation='MULTIPLY'), 'W': P[1], 'Scale': 1.1, 'Detail': 6.0, 'Roughness': .6}, noise_dimensions='4D')
        b = k('ShaderNodeBsdfPrincipled', {'Base Color': (.012, .012, .020, 1), 'Roughness': .24, 'Normal': k('ShaderNodeBump', {'Strength': .6, 'Distance': .9, 'Height': wv})}); hz = haze(k, b, **{**air, 'ground': 0.0, 'length': 48, 'high': PINK}); fade = k('ShaderNodeMapRange', {0: y, 1: 6.0, 2: 26.0, 3: 0.0, 4: 1.0}); finish(k, k('ShaderNodeMixShader', {0: k.math('MULTIPLY', fade, (k('ShaderNodeLightPath'), 0)), 1: hz, 2: k('ShaderNodeBsdfTransparent')}))
        bm = bmesh.new(); bmesh.ops.create_grid(bm, size=1); o = mesh('sea', bm, m); o.scale = (W * 1.4, 85, 1); o.location = (0, -57, 0)
    elif part == '2':  # black lava field, organ-pipe basalt as landmark, a lava river, burnt forest
        air = dict(near=-12, length=60, low=(.19, .072, .070), high=(.075, .040, .074), z0=-2, z1=9, most=.7, ground=.0); bas = basalt_mat('basalt', 1.0, air); rock = rock_mat('rock', W, 1.7, .8, .14, 15.0, air=air); c0 = 45.0
        plan = lambda x: np.maximum(bump_x(x, c0, 9, 8), np.maximum(.58 * bump_x(x, c0 + 2, 13, 8), .34 * bump_x(x, -9, 4, 6)))
        def hill(x, y): e = fbm(x / W * 6, y / W * 6, 3, 6, 4, seed=51); return np.where(y < 0, y * .34, y * .05) + e * 5.0 + 1.4 * bump_x(x, -30, 12) - 1.6 * bump_x(x, 9, 10)
        def cols(x, y): e = fbm(x / W * 12, y / W * 12, 5, 12, 4, seed=52); r = np.random.default_rng(9).random(len(x)); p = plan(x); d = y - (-3.0 + e * 7 + 4 * (1 - p)); k = np.clip(d / 2.6 + r * .25, 0, 1); h = hill(x, y * 0) + .4 + p * (7.6 + 5 * e) * (.16 + .84 * np.round(k * 3) / 3 * (.85 + .15 * r)) + r * .35; return h, (p > .10) & (d > -1.5) & (d < 9)
        columns('bas', .42 if sc > .6 else .46, -10, 12, cols, bas, 5, -22, (.060, .060, .070))
        def hot(H, X, Y, x, y): return np.maximum(flows(H, x, y, [(9, 9, .46), (-46, 6, .15), (31, 4, .17)], .5, 7, True, .6, int(700 * .055 / (x[1] - x[0])), -99), cracks(X, Y, 18, 61) * smooth(-H, -.2, 2.5))
        F = ground('land', hill, -56, 13, q * 1.3, rock, 44, 90000, hot, .85); r = np.random.default_rng(12); ch = char_mat('char', air); tr = [dead_tree(i + 10, ch, 5) for i in range(7)]
        plant(tr, [(r.normal() * 8.5 - 29, r.uniform(-7, 6), r.uniform(3.0, 5.6)) for _ in range(44)] + [(r.normal() * 5 + 24, r.uniform(-6, 5), r.uniform(2.6, 4.6)) for _ in range(16)] + [(r.uniform(-51, 51), r.uniform(-10, 6), r.uniform(1.6, 3.4)) for _ in range(24)], F, 4); 
    else:
        near = part == 'fore'; air = dict(near=-10, length=140 if not near else 900, low=(.11, .044, .050), high=(.045, .026, .050), z0=-3, z1=8, most=.6, ground=.0); bas = basalt_mat('basalt', 1.0, air); rock = rock_mat('rock', W, 1.4, .9, .18, 13.0, air=air)
        plan = (lambda x: np.maximum(bump_x(x, -31, 7, 8), np.maximum(.55 * bump_x(x, -29, 12, 8), .50 * bump_x(x, 40, 5, 6)))) if not near else (lambda x: np.maximum(bump_x(x, 50, 15, 4), 0))
        def hill(x, y): e = fbm(x / W * 5, y / W * 5, 3, 5, 4, seed=71 + near); return np.where(y < 0, y * .34, y * .04) + e * 4.6 - (3.4 * (1 - bump_x(x, 50, 21, 4)) if near else 0)
        def cols(x, y): e = fbm(x / W * 10, y / W * 10, 5, 10, 4, seed=72); r = np.random.default_rng(19).random(len(x)); p = plan(x); d = y - (-4.0 + e * 7 + 4 * (1 - p)); k = np.clip(d / 3.4 + r * .25, 0, 1); h = hill(x, y * 0) + .4 + p * (7.0 + 5 * e) * (.14 + .86 * np.round(k * 3) / 3 * (.85 + .15 * r)) + r * .5; return h, (p > .10) & (d > -1.5) & (d < 9)
        columns('bas', .60, -11, 10, cols, bas, 7, -22, (.050, .050, .058))
        def hot(H, X, Y, x, y): return np.maximum(flows(H, x, y, [(12, 7, .36), (-12, 5, .16)], .5, 17, True, .7, int(700 * .055 / (x[1] - x[0])), -99), cracks(X, Y, 14, 63) * smooth(-H, 0, 3))
        F = ground('land', hill, -56, 11, q * 1.3, rock, 46 + near, 90000, None if near else hot, .9); r = np.random.default_rng(22); ch = char_mat('char', air); tr = [dead_tree(i + 30, ch, 6) for i in range(6)]
        if near: plant(tr, [(-47, -4, 13), (44, -5, 11.5), (39, -3, 8), (-40, -6, 8)], F, 5)
        else: plant(tr, [(r.normal() * 5.5 + 20, r.uniform(-7, 4), r.uniform(5.0, 8.6)) for _ in range(15)] + [(r.uniform(-51, 51), r.uniform(-10, 6), r.uniform(2.0, 5.0)) for _ in range(26)], F, 6)
    m = view(part, sc); a = render(f'{OUT}/v-{part}', spp); np.save(f'{OUT}/v-{part}.npy', seamless(a, m).astype(np.float16)); layerpost(part, sc)


def settle(a, sc, r0, r1):
    """Below row r1 only the camera looking under the hills would see it: keep it soft, which also saves bytes."""
    t = smooth((np.arange(a.shape[0]) / sc)[:, None, None], r0, r1); return a * (1 - t) + blur(a, 3.5 * sc, True) * t * .9 + a * [0, 0, 0, .1] * t


def layerpost(part, sc):
    """Steam where the lava meets the sea, sparks, glow, and for the foreground the lens blur."""
    from PIL import Image
    a = np.load(f'{OUT}/v-{part}.npy').astype(np.float32); h, w = a.shape[:2]; r = np.random.default_rng(5)
    if part == 'fore':
        a[..., :3] *= .34; a = blur(a, 6 * sc, True); Image.fromarray(out8(a)).save(f'{OUT}/fore-{NAME}.png'); return
    v = (np.arange(h) / sc)[:, None, None]  # sea mist lifts the far cliffs off the lava field; nearer planes get darker and lose detail where the terrain covers them
    if part == '1': m = .10 + .20 * smooth(v, 90, 330) - .16 * smooth(v, 385, 470); hot = smooth(a[..., :1], .9, 2); m = m * (1 - .7 * hot); a[..., :3] = a[..., :3] * (1 - m) + np.array([.36, .150, .135], np.float32) * m * a[..., 3:]
    else: a = settle(a * np.array([*(((.86, .84, .88) if part == '2' else (.66, .64, .70))), 1], np.float32), sc, *((300, 430) if part == '2' else (290, 420)))
    if part == '1':
        xf = (-14.0 + W / 2) * 20; row = 372; row += 10; P = [(xf + r.normal() * 44, row - r.uniform(0, 22), 100 + r.normal() * 24, r.uniform(9, 22)) for _ in range(40)]; P += [(xf + 26 + 120 * t + r.normal() * (12 + 20 * t), row - 6 - 190 * t ** .9 + r.normal() * 10, 100 + r.normal() * 24, 14 + 26 * t) for t in np.linspace(0, 1, 26)]
        P = np.array([p for p in P if p[1] > 0]); P[:, 1] = np.clip(P[:, 1], 0, row + 12); v = r.normal(size=(len(P), 12, 3)); v /= np.linalg.norm(v, axis=-1, keepdims=True); Q = np.concatenate([P[:, None, :3] + v * P[:, None, 3:] * .9, np.repeat(P[:, None, 3:], 12, 1) * r.uniform(.3, .5, (len(P), 12, 1))], -1).reshape(-1, 4); P = np.concatenate([P, Q]); X0 = xf - 220
        sun = np.array([-.78, -.40, -.45]); sun /= np.linalg.norm(sun); P[:, 0] -= X0; prm = np.array([12, 30, 22, .011, *sun, .62, .28, .17, .055, .045, .085, .11, .05, .06, 220, row - 2, 80, 34, 1.8, .42, .05, 3, 9, 0, 0, 0], np.float32); prm[[0, 1, 2, 16, 17, 18, 19, 23]] *= sc; prm[3] /= sc
        q = cloud(P * sc, int(520 * sc), int((row + 40) * sc), 200 * sc, prm, 2.0 * sc if sc > .6 else 1.5); H_ = q.shape[0]; q = q * np.clip((row + 26 - np.arange(H_) / sc) / 40, 0, 1)[:, None, None] * .85; i = int(X0 * sc); t = a[:H_, i:i + q.shape[1]]; t[:] = t * (1 - q[..., 3:]) + q
    a, g = bloom(a, 1.0, .55, [s * sc for s in (2, 7, 24)])
    n = {'1': 0, '2': 0, '3': 60}[part] if sc > .9 else 0; em = np.zeros((h, w, 1), np.float32)
    for _ in range(n):  # sparks over the lava
        x0, y0 = int(r.uniform(3, w - 3)), int(h * r.uniform(.05, .75)); k = r.uniform(.4, 1); em[y0, x0] += k; em[y0, x0 + 1] += k * .6 * (sc > .6)
    em = em * smooth(blur(np.maximum(a[..., :1] - 1, 0), 60 * sc, True), .002, .05); g = g + (em * 2 + blur(em, 2.0 * sc, True) * 5) * np.array([1, .30, .05], np.float32); a[..., :3] = a[..., :3]
    a[..., :3] += em * 5 * np.array([1, .30, .05], np.float32); Image.fromarray(out8(a, 1.0, g)).save(f'{OUT}/land-{NAME}-{part}.png')


# ---------------------------------------------------------------- the finished 2D picture
SEA = 516  # row of the horizon in layer 1
CONE = (1590, 1.02)  # where the crater stands in layer 1 (the middle: that is what an upright phone shows), and its size
FALL = 2900  # column of the lava fall


def hot_paint(raw, a, wide=2.2, top=1.0):
    """Lava as drawn: a dark red rim, orange, a yellow core, with hard passages, instead of glowing blobs. raw: the picture before grading."""
    k = np.maximum(smooth(raw[..., 0] - raw[..., 2] * 1.1, .36, .60) * smooth(raw[..., 0], .66, .86), smooth(lum(raw), .80, .90)) * raw[..., 3]; k = blur(k[..., None], wide, True)[..., 0]; crust = blur((raw[..., 1] * raw[..., 3])[..., None], .8, True)[..., 0]
    q = steps(np.clip(k * .62 + smooth(crust, .35, .95) * .42 * k, 0, 1) * top, 5, .16); c = ramp(q, (0, '#4a100c'), (.2, '#a3200d'), (.4, '#ea4a0e'), (.6, '#ff7f18'), (.8, '#ffb734'), (1, '#ffe98c')); m = smooth(k, .16, .30)[..., None]; o = a.copy(); o[..., :3] = a[..., :3] * (1 - m) + c * m; return o


def grade(a, shade, mid, light, k=.6, sat=1.15, gain=1.0):
    """Light and shade get their own colour: cool in the dark, warm in the sun."""
    l = np.clip(lum(a) * gain, 0, 1); c = ramp(l, (0, shade[0]), (.28, shade[1]), (.55, mid), (.85, light), (1, '#fff2d8')); g = l[..., None]; o = a.copy(); s = g + (a[..., :3] * gain - g) * sat; o[..., :3] = np.clip(s * (1 - k) + c * k, 0, 1); return o


def dusk_sky(w, h):
    """Clean dusk: deep violet to gold in broad bands, long torn clouds lit from below, some first stars. The heaped clouds stand low and far."""
    r = np.random.default_rng(14); Y, X = np.mgrid[0:h, 0:w].astype(np.float32); y = Y / h; u = X / w; t = y + fbm(u * 3, y * 7, 0, octv=4, seed=2) * .018 + (u - .62) ** 2 * -.10
    c = ramp(np.clip(t, 0, 1), (0, '#1d1a3e'), (.14, '#34265a'), (.27, '#63346a'), (.38, '#a5455f'), (.47, '#e2694a'), (.54, '#fa9a4c'), (.60, '#ffc766'), (1, '#f0a050'))
    st = np.zeros((h, w), np.float32)
    for _ in range(170):
        a, b, m = r.integers(2, w - 2), int(h * .24 * r.random() ** 1.3), r.uniform(.3, 1) ** 2; st[b, a] += m
        if m > .5: st[b - 1, a] += m * .5; st[b + 1, a] += m * .5; st[b, a - 1] += m * .5; st[b, a + 1] += m * .5
    c = c + st[..., None] * np.array([.9, .85, 1])
    for s, lo, hi, dark, lit, k in ((3, .10, .34, '#4a2f66', '#c2667c', .85), (9, .24, .47, '#8c3f62', '#ff9f70', .9), (21, .40, .57, '#c9584c', '#ffd68c', .9)):  # torn sheets with a lit lower lip, flatter towards the horizon
        q = 1 / (.16 + (.62 - y).clip(.02, 1)); U = u * 2.1 * q ** .45 + s; V = y * 11 * q ** .55; wx = fbm(U * 1.3, V * .7, s, octv=4, seed=s) * .8
        f = lambda d: fbm(U * .9 + wx * .5, (V + d) * .8 + wx, s + .5, octv=6, gain=.5, seed=s + 1); n = f(0); m = fbm(U * .6, V * .22, s, octv=3, seed=s + 2); e = smooth(y, lo, lo + .05) * smooth(-y, -hi, -hi + .06); v = n + m * .8 - .30 + e * .28
        al = smooth(v, .0, .022) * k * e; g = steps(np.clip((n - f(.16)) * 3.0 + .42 + v * -.5, 0, 1), 4, .25); c = c * (1 - al[..., None]) + (rgb(dark) * (1 - g[..., None]) + rgb(lit) * g[..., None]) * al[..., None]
    c = np.concatenate([np.clip(c, 0, 1), np.ones((h, w, 1), np.float32)], -1)
    for x0, y0, n, R0, seed in ((250, 860, 9, 60, 1), (1000, 880, 7, 44, 2), (1700, 876, 10, 52, 3), (2390, 850, 8, 74, 4), (120, 420, 6, 66, 5), (860, 470, 5, 48, 6), (2250, 400, 7, 70, 7)):  # heaped banks
        rr = np.random.default_rng(seed); S = [(520 + (i - n / 2) * R0 * rr.uniform(.9, 1.3), 330 - rr.uniform(0, 1) * R0 * (1.3 - abs(i - n / 2) / n * 2), 0, R0 * rr.uniform(.6, 1.15) * (1.15 - abs(i - n / 2) / n)) for i in range(n)]; far = y0 > 600
        q = billows(heap(rr, S, (7, 6), flat=350), 1040, 420, seed, (-.75, .30 if not far else -.1, .55), ((0, '#54305f'), (.3, '#84406a'), (.55, '#c15f66'), (.78, '#f39a6c'), (1, '#ffdca0')) if far else ((0, '#2c2350'), (.35, '#4c2f66'), (.6, '#86446f'), (.82, '#d9716a'), (1, '#ffb67c')), rough=.8)
        q[..., 3] *= .96; over(c, q, x0 - 520, y0 - 330, False)
    return c[..., :3]


def sea_paint(w, h, glows):
    """Dusk water from the horizon down: flat dark strokes, thin sky-coloured lips, and broken light under every fire."""
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32); d = (Y - SEA) / (h - SEA); q = 1 / (d.clip(0) + .035); p = 24; c = ramp(np.clip(d * 1.6, 0, 1), (0, '#f0935a'), (.03, '#c06455'), (.10, '#7e4257'), (.35, '#472c4a'), (1, '#241c36'))
    U = X / w * p; V = q * 2.4; n = fbm(U * 2, V * 3.2, 0, p * 2, 4, seed=31); n2 = fbm(U * 5, V * 6.5, 1, p * 5, 3, seed=33); lip = smooth(n + n2 * .5, .10, .14) * (.75 - .5 * d.clip(0, 1)); dark = smooth(-(n + n2 * .4), .10, .14)
    c = c * (1 - .30 * dark[..., None]); c = c * (1 - lip[..., None] * .5) + ramp(np.clip(d * 2, 0, 1), (0, '#ffc27a'), (.3, '#c56a62'), (1, '#6a4468')) * lip[..., None] * .5
    for x, wd, k in glows:
        dx = np.abs((X - x + w / 2) % w - w / 2) / (wd * (.55 + d.clip(0) * 1.5)); g = np.clip(1.25 - dx + (n + n2) * 1.5, 0, 1.2) * np.exp(-d.clip(0) * 2.2) * k; g = steps(np.clip(g, 0, 1), 5, .2) * smooth(d, 0, .004); col = ramp(g, (0, '#7e2a20'), (.4, '#e8561c'), (.75, '#ff9f30'), (1, '#ffe08a')); m = np.clip(g * 1.5, 0, .95)[..., None]; c = c * (1 - m) + col * m
    a = np.clip(Y - SEA + .5, 0, 1); return np.concatenate([np.clip(c, 0, 1), a[..., None]], -1).astype(np.float32)


def eruption(o, cx, cy):
    """Ash column: narrow and fiery at the vent, heaped above, blown to the right; thrown bombs with short trails."""
    from PIL import Image, ImageDraw
    r = np.random.default_rng(8); S = []; w, h = 900, 380; vx, vy = 330, h - 40
    for t in np.linspace(0, 1, 15): S.append((vx + 12 * np.sin(t * 6) + 40 * t + 190 * t ** 3, vy + 4 - (vy - 172) * t ** .9, t * 30, 15 + 47 * t ** .9))
    S += [(vx + 110 + 44 * i, 168 + 5 * i + r.uniform(-12, 12), 20 - 6 * i, 62 - 5 * i) for i in range(10)]
    q = billows(heap(r, S, (11, 8), (.50, .44)), w, h, 5, (-.72, -.45, .50), ((0, '#241b36'), (.28, '#3b2a48'), (.5, '#61435a'), (.72, '#946570'), (.9, '#cf9280'), (1, '#f7c898')), (vx, vy + 10, 135, '#ff7a20', .95), .75)
    over(o, q, cx - vx, cy - vy); im = Image.new('L', (w * 3, h * 3)); d = ImageDraw.Draw(im)
    for _ in range(95):
        a = r.normal() * .42; v = r.uniform(40, 118); t = r.uniform(.25, 1.7); g = 62; P = lambda t: ((vx + np.sin(a) * v * t) * 3, (vy - 4 - np.cos(a) * v * t + g * t * t / 2) * 3)
        if P(t)[1] < (vy + 26) * 3: d.line([P(t), P(t + r.uniform(.05, .13))], fill=int(r.uniform(120, 255)), width=int(r.uniform(3, 9)))
    k = np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255; return over(o, np.concatenate([ramp(k, (0, '#ff5a14'), (.5, '#ff9a2c'), (1, '#ffe48a')), smooth(k, .05, .5)[..., None]], -1), cx - vx, cy - vy)


def cut(a, pts, z):
    """Keep only what lies below the line through pts (picture x, row): takes away the rendered sea behind the land."""
    y = np.interp(np.arange(a.shape[1]) / z, *zip(*pts)); a[..., 3] *= np.clip((np.arange(a.shape[0]) / z)[:, None] - y[None], 0, 1); return a


def calm(a, y0, y1, k):
    """Quieter towards the foot, where the battle stands in front of it."""
    t = smooth(np.arange(a.shape[0])[:, None, None], y0, y1) * k; m = blur(a[..., :3], 40, True); a[..., :3] = a[..., :3] * (1 - t) + (m * .8) * t; return a


def under(o, x0, x1, y):
    """Where land meets water: its dark mirror image, broken by the waves, and a thin line of surf."""
    w = o.shape[1]; X = np.arange(x0, x1); Y = np.arange(110)[:, None]; n = fbm(X[None] / 60, Y / 5, 2, octv=4, seed=91); m = smooth(1.0 - Y / (55 + 50 * fbm(X[None] / 90, X[None] * 0, 1, octv=4, seed=92)) + n * 1.4, .25, .40) * smooth(np.minimum(X - x0, x1 - X)[None], 0, 60) * .55; f = smooth(fbm(X[None] / 26, Y * 0, 5, octv=4, seed=93) + .30 - np.abs(Y - 2) * .16, 0, .06)[:9]
    i = X % w; t = o[y:y + 110][:, i]; t[..., :3] = t[..., :3] * (1 - m[..., None]) + rgb('#2b1c36') * m[..., None]; t[:9, :, :3] = t[:9, :, :3] * (1 - f[..., None] * .42) + rgb('#ffc49a') * f[..., None] * .42; o[y:y + 110, i] = t


def picture(raw):
    out = {'sky': dusk_sky(*SKY)}; w, h = LANDS['1']; cx, z = CONE
    # layer 1: sea, the erupting volcano in the middle, the basalt cape with its lava fall where the picture closes
    a = load(raw, 'v-mountain')[330:670, 560:1880]; a = cut(enlarge(a, round(a.shape[1] * z), round(a.shape[0] * z)), [(0, 324), (30, 321), (80, 317), (127, 320), (167, 317), (207, 317), (227, 299), (267, 293), (296, 285), (297, 0), (1199, 0), (1200, 275), (1240, 298), (1290, 310), (1318, 325)], z); vx, vy = cx - round((1330 - 560) * z), SEA + 26 - round(340 * z)
    o = sea_paint(w, h, [(cx + 10, 84, .95), (FALL, 44, 1.0)]); side = smooth(np.arange(a.shape[1])[None] - (1330 - 560) * z + fbm(np.arange(a.shape[1])[None] / 40, np.arange(a.shape[0])[:, None] / 60, 4, octv=4, seed=77) * 190, -20, 60)[..., None] * smooth(-np.abs(np.arange(a.shape[1]) - 790 * z), -430 * z, -330 * z)[None, :, None]  # sunlit left flank, right flank in cool shade
    lit = lambda q: np.concatenate([np.clip(q[..., :3] * ((1 - side) * np.array([1.18, 1.10, 1.0]) + side * np.array([.62, .62, .80])), 0, 1), q[..., 3:]], -1).astype(np.float32)
    under(o, vx + 40, vx + a.shape[1] - 30, SEA + 26); under(o, FALL - 930, FALL + 330, SEA + 46); over(o, hot_paint(a, paint(lit(grade(a, ('#22183a', '#57303f'), '#a65f4c', '#f5b070', .55, 1.15, 1.10)), 3.0, .55, .45, 4)), vx, vy); eruption(o, cx + 2, vy + round(72 * z) + 6)
    z = 1.2; b = np.roll(load(raw, 'v-1'), 90, 1)[60:387, 44:1104]; b = enlarge(b, round(b.shape[1] * z), round(b.shape[0] * z)); b = cut(b, [(0, 262), (22, 245), (34, 206), (37, 0), (1019, 0), (1021, 237), (1060, 265)], z); over(o, hot_paint(b, paint(grade(b, ('#1e1634', '#4c2c42'), '#9c5a4e', '#f0a870', .5, 1.15, 1.08), 2.8, .45, .5, 4)), FALL - round((740 + 90 - 44) * z), SEA + 46 - round(327 * z))
    out['1'] = o
    # layers 2 and 3: the lava field. The valley with the least in it lies in the middle, behind the battle
    for k, z, shift, dy, gain, top, mid, lit in (('2', 1.5, -150, 60, 1.0, ('#1b142c', '#452b3e'), '#86505a', '#d99078'), ('3', 1.5, 124, 20, .95, ('#130f20', '#36232f'), '#6e4148', '#c07c68')):
        w, h = LANDS[k]; a = np.roll(load(raw, f'v-{k}'), shift, 1); a = enlarge(a, round(2048 * z), round(a.shape[0] * z)); a = calm(hot_paint(a, paint(grade(a, top, mid, lit, .6, 1.0, gain), 3.4, .50, .55, 4), 2.2, .72), 420, 760, .38); q = np.zeros((h, w, 4), np.float32); n = min(h - dy, a.shape[0]); q[dy:dy + n] = a[:n]; q[dy + n:] = a[n - 1:n]; out[k] = q
    return out


if __name__ == '__main__':
    OUT = sys.argv[1]; PARTS = sys.argv[2].split(','); SC = float(sys.argv[3]) if len(sys.argv) > 3 else 1; SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 32
    if 'plume' in PARTS: plume(OUT, SC)
    if 'back' in PARTS:
        from PIL import Image; Image.fromarray((film(back(OUT, SC)) * 255).astype(np.uint8)).save(f'{OUT}/v-back.png')
    if 'sky' in PARTS: sky(OUT, SC, SPP)
    if 'skypost' in PARTS: skypost(OUT, SC)
    for p in ('1', '2', '3', 'fore'):
        if p in PARTS: layer(p, SC, SPP)
        if p + 'post' in PARTS: layerpost(p, SC)
