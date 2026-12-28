"""DESERT_WAR scenery: carved from distance fields, rendered with Cycles, seamless left to right.
Usage: /root/bl/r scene_desert.py RAW LAYERS [scale] [samples]      LAYERS: 0 far range in the sky, 1, 2, 3, fore"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np, time
from pack_05 import tri, tex, ss, SIZE
import glob
sys.path += glob.glob(os.path.join(os.path.dirname(os.path.dirname(bpy.__file__)), '../../python/lib/python3*/site-packages'))
import openvdb as vdb

W = 102.4  # units per tile; 1 unit = 20 px
rad2 = lambda x, y: np.sqrt(x * x + y * y)


# ------------------------------------------------------------------ noise in world units
def n3(x, y, z, f, k=0, s=0.): T = tex()[k]; x, y, z = np.broadcast_arrays(np.float32(x), np.float32(y), np.float32(z)); c = f * 32; return tri(T, x * c + s * 17.3, y * c + s * 7.1, z * c + s * 11.9)  # f = features per unit, roughly
def per(rng, X, Y, f, octv=6, gain=.5, ridged=False):
    """Fractal noise that repeats every W in x."""
    s = 0; a = 1; t = 0
    for o in range(octv):
        n = f * 2 ** o; g = rng.random((64, n)); u = X / W * n; v = Y / W * n + 7.3 * o; i = np.floor(u).astype(int); j = np.floor(v).astype(int); p = u - i; q = v - j; p = p ** 3 * (p * (p * 6 - 15) + 10); q = q ** 3 * (q * (q * 6 - 15) + 10)
        c = (g[j % 64, i % n] * (1 - p) + g[j % 64, (i + 1) % n] * p) * (1 - q) + (g[(j + 1) % 64, i % n] * (1 - p) + g[(j + 1) % 64, (i + 1) % n] * p) * q
        if ridged: c = (1 - np.abs(2 * c - 1)) ** 2
        s = s + a * c; t += a; a *= gain
    return s / t
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)


# ------------------------------------------------------------------ meshes
def raw_mesh(name, co, quads, mat, tris=None):
    me = bpy.data.meshes.new(name); idx = quads.ravel(); n4 = len(quads); st = np.arange(n4) * 4
    if tris is not None and len(tris): st = np.concatenate([st, n4 * 4 + np.arange(len(tris)) * 3]); idx = np.concatenate([idx, tris.ravel()])
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.astype(np.float32).ravel()); me.loops.add(len(idx)); me.loops.foreach_set('vertex_index', idx.astype(np.int32)); me.polygons.add(len(st)); me.polygons.foreach_set('loop_start', st.astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(st), bool)); me.update(calc_edges=True); me.validate()
    if mat: me.materials.append(mat)
    return me
def largest(p, q):
    """Noise leaves crumbs hanging in the air: keep only the biggest connected piece."""
    l = np.arange(len(p)); a = np.concatenate([q[:, 0], q[:, 1], q[:, 2]]); b = np.concatenate([q[:, 1], q[:, 2], q[:, 3]])
    for _ in range(200):
        m = np.minimum(l[a], l[b]); n = l.copy(); np.minimum.at(n, l[a], m); np.minimum.at(n, l[b], m); n = n[n]; n = n[n]
        if (n == l).all(): break
        l = n
    k = np.argmax(np.bincount(l)); keep = l == k; new = np.cumsum(keep) - 1; return p[keep], new[q[keep[q[:, 0]]]]
def carve(name, lo, hi, vox, f, mat):
    """Mesh of the surface f(x, y, z) = 0, inside negative, sampled on a grid of size vox."""
    ax = [np.arange(a, b + vox, vox, dtype=np.float32) for a, b in zip(lo, hi)]; X = ax[0][:, None, None]; Y = ax[1][None, :, None]; out = []
    for z0 in range(0, len(ax[2]), 48): out.append(np.broadcast_to(f(X, Y, ax[2][None, None, z0:z0 + 48]), (len(ax[0]), len(ax[1]), len(ax[2][z0:z0 + 48]))).astype(np.float32))
    D = np.concatenate(out, 2); D = np.clip(D, -4 * vox, 4 * vox)
    for s in ((0,), (-1,)): D[s[0], :, :] = 4 * vox; D[:, s[0], :] = 4 * vox; D[:, :, s[0]] = 4 * vox
    g = vdb.FloatGrid(background=float(4 * vox)); g.copyFromArray(np.ascontiguousarray(D)); p, q = g.convertToQuads(0.0); p, q = largest(p, q); return raw_mesh(name, p * vox + np.array(lo), q[:, ::-1], mat)
def put(me, x, y, z, s=1., rz=0., tilt=(0, 0), wrap=True):
    for c in ((-1, 0, 1) if wrap else (0,)):
        if wrap and abs(x + c * W) > W / 2 + 60 * max(1, abs(s)): continue
        o = link(bpy.data.objects.new(me.name, me)); o.location = (x + c * W, y, z); o.scale = (s, s, s) if not isinstance(s, tuple) else s; o.rotation_euler = (R(tilt[0]), R(tilt[1]), R(rz))
def field(name, H, x, y, mat):
    ny, nx = H.shape; X, Y = np.meshgrid(x, y); i = np.arange(ny * nx).reshape(ny, nx); me = raw_mesh(name, np.stack([X, Y, H], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4), mat)
    for c in (-1, 0, 1): o = link(bpy.data.objects.new(name, me)); o.location.x = c * W


def kept(fn):
    """Carving takes seconds, so shapes are kept on disk until their code changes."""
    def go(*a, mat=None, **k):
        import inspect, hashlib; h = hashlib.md5((inspect.getsource(fn) + repr((a, k))).encode()).hexdigest()[:12]; f = f'/tmp/s/ag/05/mesh/{fn.__name__}-{h}.npz'
        if os.path.exists(f): z = np.load(f); return raw_mesh(fn.__name__, z['p'], z['q'], mat)
        me = fn(*a, mat=mat, **k); p = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', p); q = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', q); os.makedirs(os.path.dirname(f), exist_ok=True); np.savez(f, p=p.reshape(-1, 3), q=q.reshape(-1, 4)); return me
    return go


# ------------------------------------------------------------------ rock formations
@kept
def mesa(seed, a, b, h, talus=.34, mat=None, vox=.13, spire=False):
    """A butte: sheer jointed cliffs in hard beds, ledges between them, a fan of debris at the foot."""
    r = random.Random(seed); zt = h * talus; beds = []; z = zt; ins = 0.
    P = [(-1, -h * .50), (0, -h * .42), (zt * .45, -h * .20), (zt * .5, -h * .17), (zt * .95, -h * .035), (zt, 0)]  # height -> how far in the wall stands
    while z < h * .93: t = h * r.uniform(.10, .30) if len(beds) < 2 else h * r.uniform(.05, .12); beds.append(z + t); P += [(z + t * .96, ins + .1), (z + t, ins + r.uniform(.25, .9))]; z += t; ins = P[-1][1]; P.append((z + .05, ins))
    P.append((h * 1.3, ins + .4)); pz, pi = np.array(P).T
    def f(x, y, z):
        k = 2 / 3.2; e = (np.abs(x / a) ** 3.2 + np.abs(y / b) ** 3.2) ** (1 / 3.2); plan = (1 - e) * min(a, b)
        big = (n3(x, y, 0, .055, 0, seed) - .5) * min(a, b) * 1.5; wx = x + n3(x, y, z, .12, 0, seed + 2) * 2.2; wy = y + n3(x, y, z, .12, 0, seed + 3) * 2.2
        cliff = ss(zt * .8, zt * 1.15, z); joint = np.abs(n3(wx, wy, z * .06, .15, 0, seed + 1) - .5) * 2; joint = 1 - np.clip(joint * 5.5, 0, 1); j2 = 1 - np.clip(np.abs(n3(wx, wy, z * .1, .42, 0, seed + 5) - .5) * 9, 0, 1)
        gully = (n3(x, y, z * .15, .16, 0, seed + 4) - .5) * 3.2 * (1 - cliff)
        bed = (n3(x * .06, y * .06, z, .55, 0, seed) - .5) * 1.0 * cliff
        d = np.interp(z, pz, pi).astype(np.float32) - plan - big - gully + joint * 1.35 * cliff + j2 * .55 * cliff + bed + (n3(x, y, z, .5, 0, seed) - .5) * .9 - (n3(x, y, z, .28, 1, seed) - .5) * .7 * (1 - .4 * cliff)
        top = h - (n3(x, y, 0, .10, 0, seed + 6) - .3) * h * (.55 if spire else .20) - joint * .8; return smax(d * .75, z - top, .35)
    e = h * .42 + min(a, b) * .5 + 1.5; return carve('mesa', (-a - e, -b - e * .8, -1), (a + e, b + e * .8, h + 1), vox, f, mat)


@kept
def arch(mat=None, vox=.11, seed=3):
    """The landmark: a leaning fin of rock with a great window and a small second one. 46 wide, 25 high."""
    def f(x, y, z):
        w = (n3(x, y, z, .09, 0, seed) - .5) * 2.2; zz = z + (n3(x, 0, z, .10, 0, seed + 1) - .5) * 1.5
        top = np.interp(x, [-24, -20, -16.5, -13, -7, 0, 6, 9.5, 12, 15, 17.5, 20, 23, 26], [-6, 3, 13, 19.5, 23.5, 24.3, 21.6, 18.8, 15.5, 14.6, 12.5, 8, 2, -5]).astype(np.float32) + (n3(x, y, 0, .22, 0, seed) - .5) * 2.4
        thick = (3.1 + 2.6 * ss(9, 0, z) * (1 - .3 * ss(-6, 6, x)) + .9 * ss(17, 23, z) - .5 * ss(12, 16, z)); lean = (z - 8) * .05
        body = smax(zz - top, np.abs(y - lean) - thick, 1.4)
        o1 = 1 - (np.abs((x + 3.2 - z * .05) / 9.3) ** 2.3 + np.abs((z - 4) / 14.6) ** 2.3) ** (1 / 2.3); o2 = 1 - rad2((x - 13.0) / 2.5, (z - 6.2) / 4.6)
        hole = smax(o1 * 8.5, o2 * 2.4, .8); d = smax(body, hole + w * .35, .9)
        bed = (n3(x * .05, y * .05, zz, .42, 0, seed) - .5) * 1.6 + (n3(x * .1, y * .1, zz, 1.1, 0, seed + 3) - .5) * .5; crack = 1 - np.clip(np.abs(n3(x, y * .5, z * .22, .20, 0, seed + 4) - .5) * 11, 0, 1); pit = np.clip(n3(x, y, z, .30, 1, seed) - .62, 0, 1)
        foot = np.minimum(z * .8 - 4.6 + rad2(np.minimum(np.abs(x + 14.5), np.abs(x - 11.0) * 1.05) * .62, y * .6), 9) + (n3(x, y, z, .3, 1, seed + 6) - .5) * 1.8
        return smin((d + w * .5 + bed * .75 + crack * .9 + pit * 1.5 + (n3(x, y, z, .7, 0, seed) - .5) * .5) * .8, foot, .5)
    return carve('arch', (-27, -10, -1), (28, 11, 27), vox, f, mat)


@kept
def boulder(seed, mat=None):
    def f(x, y, z):
        r = random.Random(seed); d = rad2(rad2(x, y), z * 1.25) - .8
        for i in range(9): v = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))).normalized(); d = np.maximum(d, x * v[0] + y * v[1] + z * v[2] - r.uniform(.45, .72))
        return d + (n3(x, y, z, 1.6, 0, seed) - .5) * .22
    return carve('rock', (-1.1,) * 3, (1.1,) * 3, .05, f, mat)


# ------------------------------------------------------------------ things people left behind
@kept
def column(seed, h, mat=None, r=.95, base=True, vox=.05, capital=False):
    """Fluted drums, worn joints, a slanting break at the top."""
    a = random.Random(seed); tx, ty = a.uniform(-.7, .7), a.uniform(-.4, .4)
    def f(x, y, z):
        q = rad2(x, y); th = np.arctan2(y, x); rr = r * (1 - .012 * z) - .055 * np.abs(np.sin(th * 9)) ** .7; d = q - rr
        jt = np.abs((z / 1.75) % 1 - .5) * 1.75; d = d + .07 * np.exp(-((.875 - jt) / .05) ** 2)
        if base: d = smin(d, np.maximum(np.maximum(np.abs(x), np.abs(y)) - r * 1.42, np.abs(z - .2) - .35), .05); d = smin(d, rad2(np.maximum(q - r * 1.05, 0), z - .75) - .24, .06)
        if capital: zz = z - (h - .9); d = smin(d, np.maximum(q - r - .55 * np.clip(zz / .7, 0, 1) ** 2 , np.abs(zz - .35) - .4), .06); d = smin(d, np.maximum(np.maximum(np.abs(x), np.abs(y)) - r * 1.62, np.abs(zz - .95) - .25), .04); cut = z - h - .3
        else: cut = z - h - tx * x - ty * y - (n3(x, y, 0, .8, 1, seed) - .5) * 1.6
        d = smax(d, cut * .8, .05); chip = np.clip(n3(x, y, z, .40, 1, seed) - .66, 0, 1) * 2.6 + np.clip(n3(x, y, z, .9, 0, seed) - .60, 0, 1) * .9; return d + chip + (n3(x, y, z, 1.8, 0, seed) - .5) * .06
    e = r * 1.9; return carve('column', (-e, -e, -.4), (e, e, h + 1.2), vox, f, mat)
@kept
def lintel(seed, l, mat=None):
    def f(x, y, z):
        d = np.maximum(np.maximum(np.abs(y) - .95, np.abs(z) - .62), np.abs(x) - l / 2); d = np.minimum(d, np.maximum(np.maximum(np.abs(y) - 1.25, np.abs(z - .85) - .25), np.abs(x) - l / 2 - .2))
        d = d + .10 * ((np.abs((x / 1.1) % 1 - .5) < .10) & (np.abs(z + .05) < .4)); return d + np.clip(n3(x, y, z, .42, 1, seed) - .62, 0, 1) * 2.8 + (n3(x, y, z, 1.6, 0, seed) - .5) * .1 + 1.6 * ss(l / 2 - 1.4, l / 2, np.abs(x)) * n3(x, y, z, .6, 0, seed)
    return carve('lintel', (-l / 2 - .5, -1.6, -1), (l / 2 + .5, 1.6, 1.5), .06, f, mat)


@kept
def statue(mat=None, vox=.085):
    """The buried sentinel: a stern head under a crest of sun rays, cracked across one eye. Faces -y, about 13 high."""
    E = lambda x, y, z, c, s: (rad2(rad2((x - c[0]) / s[0], (y - c[1]) / s[1]), (z - c[2]) / s[2]) - 1) * min(s)
    def cap(x, y, z, a, b, r1, r2): a, b = np.array(a), np.array(b); d = b - a; t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1); return rad2(rad2(x - a[0] - d[0] * t, y - a[1] - d[1] * t), z - a[2] - d[2] * t) - (r1 + (r2 - r1) * t)
    def f(x, y, z):
        m = np.abs(x); d = E(x, y, z, (0, .3, 6.0), (2.75, 3.1, 3.7)); d = smin(d, E(x, y, z, (0, -.6, 3.7), (2.15, 2.3, 2.5)), .9)          # skull, jaw
        d = smin(d, E(x, y, z, (0, -2.25, 2.05), (.95, .8, .62)), .45)                                                                             # chin
        d = smin(d, E(m, y, z, (1.55, -1.75, 4.35), (.95, .8, .95)), .6)                                                                           # cheek bones
        d = smax(d, -E(m, y, z, (1.18, -3.15, 5.55), (.92, .85, .52)), .28)                                                                       # eye sockets
        d = smin(d, E(m, y, z, (1.15, -2.32, 5.48), (.62, .42, .30)), .08)                                                                         # lids
        d = smin(d, cap(m, y, z, (.15, -2.95, 6.25), (2.25, -2.0, 6.55), .36, .26), .30)                                                           # brow
        d = smin(d, cap(x, y, z, (0, -2.85, 6.1), (0, -3.55, 4.35), .30, .50), .28); d = smin(d, E(m, y, z, (.42, -3.0, 4.2), (.34, .42, .28)), .18)  # nose
        d = smin(d, E(x, y, z, (0, -2.65, 3.32), (.98, .45, .20)), .12); d = smin(d, E(x, y, z, (0, -2.6, 2.95), (.85, .45, .22)), .12); d = smax(d, -(rad2(np.maximum(np.abs(x) - .85, 0), rad2(y + 3.1, z - 3.14)) - .11), .06)  # lips
        d = smin(d, E(m, y, z, (2.75, .2, 5.0), (.35, .8, 1.15)), .2); d = smin(d, np.maximum(rad2(x, y - .5) - 1.75, np.abs(z - 1) - 2.6), .8)       # ears, neck
        helm = np.maximum(E(x, y, z, (0, .45, 6.5), (3.15, 3.55, 4.1)), 7.45 + .05 * np.abs(x) - z + .16 * (y + 3)); d = smin(d, helm, .08); side = np.maximum(E(x, y, z, (0, .6, 5.2), (3.2, 3.2, 5.0)), np.maximum(-.4 - y, 1.4 - z)); d = smin(d, side, .1)
        band = np.maximum(E(x, y, z, (0, .45, 6.6), (3.36, 3.78, 4.2)), np.abs(z - 7.65 + .16 * (y + 3)) - .26); d = smin(d, band, .05)
        an = np.arctan2(x, z - 6.6); rr = rad2(x, z - 6.6); k = np.round(np.clip(an, -1.32, 1.32) / .33); sp = np.abs(an - k * .33) * rr; ln = 7.4 - .28 * np.abs(k) + .25 * np.cos(k * 3); ray = np.maximum(np.maximum(sp - np.clip((ln - rr) * .42, 0, .85), np.abs(y - .6) - .48 + .02 * rr), 3.2 - rr); d = smin(d, ray, .06)   # sun crest
        d = np.minimum(d, np.maximum(np.abs(rr - 4.85) - .30, np.maximum(np.abs(y - .55) - .62, 6.9 - z)))
        brk = x * .80 + (z - 9.6) * .60 - 2.35 + (n3(x, y, z, .35, 1, 5) - .5) * 1.8; d = smax(d, brk, .06)                                       # upper right of the crest is gone
        wob = (n3(x, y, z, .30, 0, 9) - .5) * 1.6; crack = np.abs(x * .82 + (z - 5.2) * .55 - 1.6 + wob) - .07; d = smax(d, -np.maximum(crack, -(y + .9 - .1)*-1 - 2.4), .04) if False else smax(d, -np.maximum(crack, y + .8), .05)
        chip = np.clip(n3(x, y, z, .26, 1, 4) - .68, 0, 1) * 2.4 + np.clip(n3(x, y, z, .7, 0, 4) - .62, 0, 1) * .8; bed = (n3(x * .05, y * .05, z, .7, 0, 2) - .5) * .12; return (d + chip + bed + (n3(x, y, z, 1.5, 0, 4) - .5) * .07) * .85
    return carve('statue', (-8, -5, -1), (8, 5, 15), vox, f, mat)
@kept
def hand(mat=None, vox=.07):
    """An open stone hand reaching out of the sand."""
    def cap(x, y, z, a, b, r1, r2): a, b = np.array(a), np.array(b); d = b - a; t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d @ d), 0, 1); return rad2(rad2(x - a[0] - d[0] * t, y - a[1] - d[1] * t), z - a[2] - d[2] * t) - (r1 + (r2 - r1) * t)
    def f(x, y, z):
        d = cap(x, y, z, (0, 0, -1), (0, 0, 2.4), 1.15, .95); d = smin(d, cap(x, y * 1.35, z, (-.55, 0, 3.4), (.55, 0, 3.5), 1.15, 1.1), .6)
        for i, (x0, x1, L, c) in enumerate([(-1.25, -1.75, 2.0, .3), (-.45, -.6, 2.5, .15), (.35, .45, 2.35, .25), (1.1, 1.45, 1.0, .1)]):
            p0, p1, p2 = (x0, 0, 4.2), ((x0 + x1) / 2, -.12, 4.3 + L * .52), (x1, -.35 - c, 4.3 + L); d = smin(d, cap(x, y, z, p0, p1, .46, .42), .16); d = smin(d, cap(x, y, z, p1, p2, .41, .33), .06)
        d = smin(d, cap(x, y, z, (1.1, -.1, 2.7), (2.2, -.5, 3.7), .55, .44), .3); d = smin(d, cap(x, y, z, (2.2, -.5, 3.7), (2.55, -.8, 4.8), .42, .33), .06); d = smin(d, np.maximum(rad2(x, y) - 1.32, np.abs(z - 1.2) - .35), .05)
        return d + np.clip(n3(x, y, z, .5, 1, 6) - .68, 0, 1) * 2 + (n3(x, y, z, 1.6, 0, 6) - .5) * .08
    return carve('hand', (-3.2, -2.2, -1.2), (3.6, 1.8, 7.6), vox, f, mat)


# ------------------------------------------------------------------ materials
def rock_mat(name='rock', a=(.56, .17, .055), b=(.76, .34, .13), c=(.30, .075, .035), sand=(.80, .46, .18), bed=1.0, dust=(.55, .80), varnish=.75, scale=1.0):
    """Sandstone: beds of colour that follow the height, dark streaks down the walls, sand lying on every ledge."""
    m, k = new_mat(name); geo = k('ShaderNodeNewGeometry'); P = (geo, 0); s = k('ShaderNodeSeparateXYZ', {0: (geo, 1)})
    warp = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .10 * scale, 'Detail': 3.0}); p2 = k('ShaderNodeVectorMath', {0: P, 1: k('ShaderNodeCombineXYZ', {2: k.math('MULTIPLY', k.math('SUBTRACT', warp, .5), 5.0 / scale)})}, operation='ADD')
    st = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: p2, 3: (.025, .025, .62 * bed)}), 'Scale': 1.0 * scale, 'Detail': 7.0, 'Roughness': .72}); fine = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: p2, 3: (.12, .12, 3.4 * bed)}), 'Scale': 1.0 * scale, 'Detail': 5.0, 'Roughness': .65})
    streak = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (.95, .95, .05)}), 'Scale': 1.0 * scale, 'Detail': 6.0, 'Roughness': .6}); grain = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 3.2 * scale, 'Detail': 8.0, 'Roughness': .7})
    col = k.ramp(st, (.30, c), (.40, a), (.47, b), (.52, a), (.58, tuple(x * 1.06 for x in b)), (.68, c)); col = k.mix(k.math('MULTIPLY', k.ramp(fine, (.40, 1.0), (.56, 0.0)), .42), col, tuple(x * .55 for x in a))
    col = k.mix(k.math('MULTIPLY', k.ramp(streak, (.50, 0.0), (.68, 1.0)), varnish * .8), col, tuple(x * .42 for x in c)); col = k.mix(k.math('MULTIPLY', k.ramp(grain, (.35, 0.0), (.7, 1.0)), .25), col, sand)
    flat = k.ramp(k.math('ADD', (s, 2), k.math('MULTIPLY', k.math('SUBTRACT', grain, .5), .40)), (dust[0], 0.0), (dust[1], 1.0)); col = k.mix(k.math('MULTIPLY', flat, .92), col, sand)
    h = k.math('ADD', k.math('MULTIPLY', grain, .8), k.math('MULTIPLY', fine, .9)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Roughness': .92, 'Specular IOR Level': .2, 'Normal': k('ShaderNodeBump', {'Strength': .6, 'Distance': .30 / scale, 'Height': h})})); return m
def sand_mat(a=(.80, .46, .185), b=(.60, .30, .11), ripple=1.0, freq=1.0):
    m, k = new_mat('sand'); geo = k('ShaderNodeNewGeometry'); P = (geo, 0); s = k('ShaderNodeSeparateXYZ', {0: (geo, 1)}); big = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .11, 'Detail': 5.0}); gr = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 14.0, 'Detail': 3.0})
    v = k('ShaderNodeMapping', {0: P, 2: (0, 0, R(24)), 3: (1.0, .42, .25)}); wv = k('ShaderNodeTexWave', {'Vector': v, 'Scale': .52 * freq, 'Distortion': 7.0, 'Detail': 3.0, 'Detail Scale': .55, 'Detail Roughness': .55}, bands_direction='X')
    amt = k.math('MULTIPLY', k.ramp(big, (.38, .15), (.62, 1.0)), k.ramp((s, 2), (.80, 0.0), (.95, 1.0))); col = k.mix(k.ramp(big, (.35, 0.0), (.65, 1.0)), a, b); col = k.mix(k.math('MULTIPLY', k.math('MULTIPLY', (wv, 1), amt), .30), col, tuple(x * .62 for x in b)); col = k.mix(k.ramp((s, 2), (.72, .55), (.92, 0.0)), col, tuple(x * .72 for x in b))
    h = k.math('ADD', k.math('MULTIPLY', k.math('MULTIPLY', (wv, 1), amt), .16 * ripple / freq), k.math('MULTIPLY', gr, .018)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Roughness': .95, 'Specular IOR Level': .15, 'Sheen Weight': .25, 'Normal': k('ShaderNodeBump', {'Strength': .9, 'Distance': 1.0, 'Height': h})})); return m


# ------------------------------------------------------------------ dunes
def dunes(rng, X, Y, n=5, h=4.5, bend=9., sharp=.70, squash=1.0):
    """Wind from the left: a long rise, a knife-edge crest that snakes away, a steep lee side in shadow."""
    H = 0
    for o, (m, a) in enumerate(((n, 1.), (n * 2 + 1, .33))):
        L = W / m; w = (per(rng, X, Y * 1.0, 3 + o * 3, 4) - .5) * 2 * bend / (1 + o * .9); t = ((X + w + Y * (.55 - .5 * o) + 100 * W) / L) % 1; am = .35 + 1.1 * per(rng, X, Y, 4 + 3 * o, 3)
        p = np.where(t < sharp, (t / sharp), 1 - (t - sharp) / (1 - sharp)); p = p ** 1.45 * (.4 + .6 * p); H = H + a * h * am * p
    return H
def grid(near, far, d): x = np.linspace(-W / 2, W / 2, int(W / d) + 1); y = np.arange(near, far, d); return x, y, *np.meshgrid(x, y)
def at(H, x, y, a, b): return float(H[np.clip(np.searchsorted(y, b), 0, len(y) - 1), np.clip(np.searchsorted(x, (a + W / 2) % W - W / 2), 0, len(x) - 1)])
def scatter(rng, rocks, H, x, y, n, size, where, sink=.3):
    c = 0
    for _ in range(n * 12):
        if c >= n: break
        a, b = rng.uniform(-W / 2, W / 2), rng.uniform(y[0], y[-1])
        if rng.random() > where(a, b): continue
        s = size * rng.random() ** 2.6 + size * .12; put(rocks[rng.integers(len(rocks))], a, b, at(H, x, y, a, b) - s * sink * .3, s, rng.uniform(0, 360), (rng.uniform(-25, 25), rng.uniform(-25, 25))); c += 1


def light(sun=6.2, sky=.42, az=-70, el=24, warm=(1, .70, .40), fill=(.40, .56, .98)):
    """Low golden sun from the upper left, a little in front of the picture; blue sky fill, warm bounce from the sand."""
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)}); g = k.ramp(k('ShaderNodeMapRange', {0: (z, 2), 1: -1., 2: 1.}), (.44, (.42, .24, .12)), (.50, (.95, .72, .48)), (.60, fill), (1., tuple(c * .8 for c in fill))); k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: g, 1: sky})})
    d = Vector((math.sin(R(az)) * math.cos(R(el)), -math.cos(R(az)) * math.cos(R(el)), math.sin(R(el)))); l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.color = warm; l.angle = R(1.2); o = link(bpy.data.objects.new('sun', l)); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()


def shoot(path, h_px, scale, pitch, cz, near, far, w_px=2048, samples=32):
    """Beauty picture, then the distance of every pixel (0 near .. 1 far) in a .npy beside it for the haze."""
    s = bpy.context.scene; camera(0, cz, w_px / 20, h_px / 20, 20 * scale, 0, pitch); s.camera.location = s.camera.location + s.camera.matrix_world.to_3x3() @ Vector((0, 0, 90)); s.camera.data.clip_end = 900
    s.view_settings.view_transform = 'AgX'; looks = [l.identifier for l in s.view_settings.bl_rna.properties['look'].enum_items]; s.view_settings.look = next((l for l in looks if 'Look - High' in l or l.endswith('High Contrast') and 'Medium' not in l and 'Very' not in l), 'None'); s.cycles.max_bounces = 3; s.cycles.samples = samples; t = time.time(); shot(path + '.png'); print('beauty', round(time.time() - t), 's', flush=True)
    # second picture for the painter's finish in pack_05.py: which way every pixel faces (x, z) and how far away it is
    m, k = new_mat('form'); g = k('ShaderNodeNewGeometry'); p = k('ShaderNodeSeparateXYZ', {0: (g, 0)}); n = k('ShaderNodeSeparateXYZ', {0: (g, 1)}); half = lambda i: k.math('ADD', k.math('MULTIPLY', (n, i), .5), .5)
    finish(k, k('ShaderNodeEmission', {0: k('ShaderNodeCombineXYZ', {0: half(0), 1: half(2), 2: k('ShaderNodeMapRange', {0: (p, 1), 1: float(near), 2: float(far)})})})); s.view_layers[0].material_override = m; s.cycles.samples = 6; s.cycles.use_adaptive_sampling = False; s.cycles.use_denoising = False; s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.render.image_settings.color_depth = '16'; shot(path + '-d.png')
    im = bpy.data.images.load(path + '-d.png'); im.colorspace_settings.name = 'Non-Color'; a = np.array(im.pixels[:], np.float32).reshape(im.size[1], im.size[0], 4)[::-1]; np.save(path + '.npy', (a[..., :3]).astype(np.float16)); os.remove(path + '-d.png')


# ------------------------------------------------------------------ the pictures
def scene(layer):
    rng = np.random.default_rng({'0': 20, '1': 21, '2': 22, '3': 23, 'fore': 24}[layer]); light()
    if layer == '0':
        mt = rock_mat(); x, y, X, Y = grid(-10, 60, .2); H = dunes(rng, X, Y, 6, 1.4); field('sand', H, x, y, sand_mat(ripple=0))
        for a, b, s, args in [(-40, 30, 1, (31, 11, 5, 9.5)), (-24, 45, 1, (32, 3.2, 3, 12)), (-15, 50, 1, (33, 6, 4, 7)), (4, 48, 1, (34, 13, 5, 8)), (22, 40, 1, (35, 3.4, 3.2, 14)), (30, 46, 1, (36, 7, 4, 11)), (45, 34, 1, (37, 5, 4, 7.5))]: put(mesa(*args, mat=mt, vox=.16), a, b, -.6, s, wrap=False)
        return dict(h=400, w=1920, pitch=5, cz=8.5, near=-10, far=60)
    fall = lambda Y, a, k: k * np.clip(a - Y, 0, None)  # the ground drops away towards the viewer, so the range fills its picture
    if layer == '1':
        mt = rock_mat(); old = rock_mat('stone', (.66, .43, .24), (.80, .58, .35), (.42, .24, .13), bed=.8, dust=(.62, .85), varnish=.5, scale=1.6); x, y, X, Y = grid(-46, 64, .17); H = dunes(rng, X, Y, 5, 2.4, 9) * (1 - .6 * ss(0, 30, Y)) - fall(Y, 0, .30); field('sand', H, x, y, sand_mat(ripple=.4, freq=1.7)); z = lambda a, b: at(H, x, y, a, b)
        put(arch(mat=mt), 17, 6, z(17, 6) - 1.0, .78, 9); put(statue(mat=old), -16, 2, z(-16, 2) + .9, 1.12, 30, (4, 9)); put(hand(mat=old), -3.6, 0, z(-3.6, 0) - .9, .95, -10, (6, -16))
        for a, b, s, args in [(-42, 26, 1, (51, 7.5, 5, 12.5)), (-31, 36, 1, (52, 2.2, 2.0, 12.5, .42)), (47, 34, 1, (54, 6.5, 4.5, 10)), (37.5, 48, 1, (55, 2.0, 2.0, 10.5, .4)), (4, 56, 1, (56, 8, 4, 4.5)), (27, 58, 1, (57, 7, 4, 4))]: put(mesa(*args, mat=mt, vox=.11), a, b, z(a, b) - .8, s)
        rocks = [boulder(i, mat=mt) for i in range(5)]; scatter(rng, rocks, H, x, y, 300, 1.3, lambda a, b: .9 * math.exp(-((a - 17) / 15) ** 2 - ((b - 2) / 5) ** 2) + .7 * math.exp(-((a + 42) / 11) ** 2 - ((b - 16) / 6) ** 2) + .3 * math.exp(-((a + 14) / 9) ** 2 - ((b + 2) / 4) ** 2) + .01)
        return dict(pitch=8, cz=1.7, near=-20, far=62)
    if layer == '2':
        old = rock_mat('stone', (.62, .40, .22), (.76, .54, .32), (.44, .26, .14), bed=.8, dust=(.62, .85), varnish=.5, scale=1.6); x, y, X, Y = grid(-34, 40, .11); H = dunes(rng, X, Y, 4, 3.0, 11) * (.30 + .70 * np.clip(np.abs(X - 0) / 30, 0, 1)) - fall(Y, 2, .42); field('sand', H, x, y, sand_mat(ripple=.34, freq=1.7)); z = lambda a, b: at(H, x, y, a, b)
        cols = [column(i, h, mat=old, capital=c) for i, h, c in ((1, 9.9, True), (2, 9.9, True), (3, 6.6, False), (4, 4.4, False), (5, 8, False))]
        for i, (c, a, b, t) in enumerate([(0, 30, 6, (0, 1)), (1, 35.4, 6.4, (1, -1)), (2, 40.8, 6.8, (0, 2)), (4, 46.4, 7.2, (-2, 6)), (3, 33, 14, (0, 0)), (2, 38, 14.6, (0, -4)), (3, -48, 7, (3, 14)), (2, -40, 6, (0, -7)), (3, 24.5, 5.6, (0, 5))]): put(cols[c], a, b, .4, 1, i * 40, t)
        put(lintel(3, 8.6, mat=old), 32.8, 6.2, 10.75, 1, 4, (0, 1)); put(column(9, 9, mat=old, base=False), 19, 1, z(19, 1) + .5, 1, 20, (0, 82)); put(lintel(5, 6, mat=old), 43, 0, z(43, 0) + .3, 1, -25, (18, 14)); put(column(8, 5, mat=old, base=False), -31, 1, z(-31, 1) + .4, 1, -30, (0, 78))
        rocks = [boulder(i, mat=old) for i in range(5)]; scatter(rng, rocks, H, x, y, 220, .9, lambda a, b: .9 * math.exp(-((a - 34) / 12) ** 2 - ((b - 3) / 5) ** 2) + .6 * math.exp(-((a + 40) / 9) ** 2 - ((b - 2) / 4) ** 2) + .01)
        return dict(pitch=9, cz=-3.4, near=-16, far=60)
    if layer == 'fore':
        old = rock_mat('stone', (.62, .40, .22), (.76, .54, .32), (.44, .26, .14), bed=.8, scale=1.6); twig = metal('twig', (.10, .055, .03), .9, 0); x, y, X, Y = grid(-30, 8, .15); H = dunes(rng, X, Y, 3, 1.8, 6) + 3.8 * ss(20, 48, np.abs(X)) - fall(Y, 0, .5); field('sand', H, x, y, sand_mat()); z = lambda a, b: at(H, x, y, a, b)
        rocks = [boulder(i, mat=old) for i in range(5)]; [put(rocks[i % 5], a, 0, z(a, 0) + q * .25, q, i * 77, (i * 31 % 50 - 25, i * 17 % 40 - 20)) for i, (a, q) in enumerate([(-47, 4.2), (-41, 2.6), (-37.5, 1.4), (-20, 1.0), (43, 3.2), (38.5, 1.7), (22, .9), (50, 2.4), (4, .7)])]; put(column(8, 5, mat=old, base=False), 34, 0, z(34, 0) + .4, 1.5, 15, (0, 70))
        for a, n, l in [(-33, 26, 5.5), (-24, 14, 3), (29, 24, 5), (12, 12, 2.4), (-6, 10, 2), (47, 20, 5)]:
            for i in range(n):
                q = a + rng.normal(0, .8); p = [np.array((q, 0, z(q, 0) - .2))]; d = np.array((rng.normal(0, .5), 0, 1.)); [(d.__iadd__(rng.normal(0, .22, 3) * (1, 0, .4)), p.append(p[-1] + d * l / 7 * rng.uniform(.5, 1))) for _ in range(6)]; tube(p, rng.uniform(.03, .08), twig)
        return dict(pitch=6, cz=5.6, near=-14, far=60)
    mt = rock_mat(scale=1.4); x, y, X, Y = grid(-30, 22, .10); H = dunes(rng, X, Y, 4, 4.4, 9) - fall(Y, 1, .45); field('sand', H, x, y, sand_mat(ripple=.34, freq=1.6)); z = lambda a, b: at(H, x, y, a, b)
    for a, b, args in [(-34, 4, (71, 6, 2.6, 10, .15)), (-24, 7, (72, 3, 2, 8, .15)), (39, 5, (73, 5, 2.5, 9.5, .15))]: put(mesa(*args, mat=mt, vox=.09), a, b, z(a, b) - 4)
    rocks = [boulder(i, mat=mt) for i in range(5)]; scatter(rng, rocks, H, x, y, 130, 1.5, lambda a, b: (.8 * math.exp(-((a + 30) / 9) ** 2) + .8 * math.exp(-((a - 38) / 7) ** 2)) * math.exp(-((b - 2) / 5) ** 2) + .004)
    return dict(pitch=10, cz=-3.2, near=-14, far=60)


if __name__ == '__main__':
    OUT = sys.argv[1]; SCALE = float(sys.argv[3]) if len(sys.argv) > 3 else 1; N = int(sys.argv[4]) if len(sys.argv) > 4 else 32
    for layer in sys.argv[2].split(','):
        t = time.time(); reset(N); q = scene(layer); print(layer, 'built', round(time.time() - t), 's', flush=True); shoot(f'{OUT}/DESERT_WAR-{layer}', q.get('h') or SIZE[layer if layer == 'fore' else int(layer)], SCALE, q['pitch'], q['cz'], q['near'], q['far'], q.get('w', 2048), N)
