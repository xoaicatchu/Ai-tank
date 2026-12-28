"""Fire, smoke and dust for the game: a real 3D gas simulation (pressure solved with FFT), lit from the upper left and from
its own flames, written as RGBA frames. Usage: python vfx.py OUT GROUP[,GROUP] [size 0..1]   groups: see GROUPS at the end.
`bits` (rendered chunks) runs in Blender's Python: /root/bl/r vfx.py OUT bits"""
import sys, os, ctypes, subprocess, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); f32 = np.float32
P = np.ctypeslib.ndpointer(dtype=f32, flags='C_CONTIGUOUS')


def lib():
    so = '/tmp/vfx_sim.so'; c = f'{HERE}/vfx_sim.c'
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(c): subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', c, '-o', so, '-lm'], check=True)
    L = ctypes.CDLL(so); I, F = ctypes.c_int, ctypes.c_float
    L.advect.argtypes = [P] * 5 + [I] * 3 + [F] * 2; L.confine.argtypes = [P] * 3 + [I] * 3 + [F]; L.shadow.argtypes = [P] * 2 + [I] * 3 + [F] * 3; L.march.argtypes = [P, I, I, P, P, P, I, I, I]
    for f in (L.advect, L.confine, L.shadow, L.march): f.restype = None
    return L


def fbm3(shape, beta=2.6, lo=1.5, seed=0, hi=1e9):
    """Smooth random field, unit variance, power falling with frequency; lo and hi are waves per box."""
    r = np.random.default_rng(seed); n = np.fft.rfftn(r.standard_normal(shape).astype(f32)); m = max(shape)
    k = np.sqrt(sum(np.square(g * m) for g in np.meshgrid(*[np.fft.fftfreq(s) for s in shape[:-1]], np.fft.rfftfreq(shape[-1]), indexing='ij'))); k[0, 0, 0] = 1
    a = np.fft.irfftn(n * np.where((k >= lo) & (k <= hi), k ** (-beta / 2 - .5), 0), s=shape, axes=(0, 1, 2)).astype(f32); return a / a.std()


class Gas:
    def __init__(s, nx, ny, nz):
        s.L = lib(); s.n = (nx, ny, nz); sh = (nz, ny, nx); s.sh = sh; z = lambda: np.zeros(sh, f32)
        s.u, s.v, s.w, s.T, s.S = z(), z(), z(), z(), z(); s.pool = ThreadPoolExecutor(3); s.sh2 = .42
        kz, ky, kx = np.meshgrid(np.fft.fftfreq(nz) * 2 * np.pi, np.fft.fftfreq(ny) * 2 * np.pi, np.fft.rfftfreq(nx) * 2 * np.pi, indexing='ij'); s.k = [a.astype(f32) for a in (kx, ky, kz)]
        s.k2 = (kx * kx + ky * ky + kz * kz).astype(f32); s.k2[0, 0, 0] = 1; s.soft = np.exp(-5 * (s.k2 / np.pi ** 2) ** 3).astype(f32)  # takes out the ringing of hard edges
        # coordinates in units of the box width, origin at the middle of the floor
        s.z, s.y, s.x = np.meshgrid((np.arange(nz) + .5) / nx, (np.arange(ny) + .5 - ny / 2) / nx, (np.arange(nx) + .5 - nx / 2) / nx, indexing='ij'); s.x, s.y, s.z = [a.astype(f32) for a in (s.x, s.y, s.z)]
        e = [np.minimum(1, np.minimum(a - lo, hi - a) / .06) for a, lo, hi in ((s.x, -.5, .5), (s.y, -ny / nx / 2, ny / nx / 2))]
        s.edge = np.clip(np.minimum(np.minimum(*e), (nz / nx - s.z) / .06), 0, 1).astype(f32)
    def project(s, div=None):
        U = list(s.pool.map(lambda a: np.fft.rfftn(a), (s.u, s.v, s.w))); D = sum(1j * k * a for k, a in zip(s.k, U))
        if div is not None: D = D - np.fft.rfftn(div)
        p = -D / s.k2
        s.u, s.v, s.w = [a.astype(f32) for a in s.pool.map(lambda q: np.fft.irfftn((q[0] - 1j * q[1] * p) * s.soft, s=s.sh, axes=(0, 1, 2)), zip(U, s.k))]
    def step(s, dt, div=None, buoy=0., conf=0., drag=0., floor=False, extra=()):
        """Velocities are in cells per time unit. extra: more fields to carry along; returns them."""
        n = s.n; s.sh2 = -s.sh2
        if conf: s.L.confine(s.u, s.v, s.w, *n, conf * dt)
        s.w += dt * buoy * s.T
        if drag: q = f32(math.exp(-drag * dt)); s.u *= q; s.v *= q; s.w *= q
        for a in (s.u, s.v, s.w): a *= .5 + .5 * s.edge
        if floor: s.w[0] = np.maximum(s.w[0], 0); s.w[1] = np.maximum(s.w[1], 0)
        s.project(div)
        if floor: s.w[:2] = np.maximum(s.w[:2], 0)
        out = []
        for a in (s.u, s.v, s.w, s.T, s.S, *extra): b = np.empty(s.sh, f32); s.L.advect(b, np.ascontiguousarray(a), s.u, s.v, s.w, *n, dt, s.sh2); out.append(b)
        s.u, s.v, s.w, s.T, s.S = out[:5]; s.T *= s.edge; s.S *= s.edge
        return out[5:]


def blur(a, sig):
    """Gaussian blur, sig in cells."""
    F = np.fft.rfftn(a); k = [np.exp(-.5 * (sig * 2 * np.pi * f) ** 2) for f in (np.fft.fftfreq(a.shape[0]), np.fft.fftfreq(a.shape[1]), np.fft.rfftfreq(a.shape[2]))]
    return np.fft.irfftn(F * k[0][:, None, None] * k[1][None, :, None] * k[2][None, None, :], s=a.shape, axes=(0, 1, 2)).astype(f32)


def tent(a):
    """1-2-1 blur: removes the cell-to-cell flicker of the solver, which would show as fine stripes."""
    for ax in range(3): b = np.pad(a, [(1, 1) if i == ax else (0, 0) for i in range(3)], 'edge'); s = lambda lo, hi: b[tuple(slice(lo, hi) if i == ax else slice(None) for i in range(3))]; a = .25 * s(0, -2) + .5 * a + .25 * s(2, None)
    return a.astype(f32)


def fire_rgb(T, gain):
    """Glow of burning soot: red, orange, yellow, then white where it is hottest."""
    t = np.clip(T, 0, 1.6); e = gain * t ** 2.7
    return np.stack([e * np.clip(t * 2.6, 0, 1), e * np.clip((t - .06) * .80, 0, 1) ** 1.25, e * np.clip((t - .40) * .85, 0, 1) ** 1.9]).astype(f32)


def picture(L, sig, T, size, albedo=(.36, .33, .31), gain=1.0, glow=1.0, key=(3.0, 2.75, 2.4), sky=(.55, .68, .9), light=(-.50, -.52, .70), fill=(.10, .09, .085), ember=None):
    nz, ny, nx = sig.shape; sig = np.ascontiguousarray(tent(sig)); T = None if T is None else tent(tent(T)) * 1.1; t = np.empty_like(sig); up = np.empty_like(sig); sc = 96 / nx
    L.shadow(t, sig, nx, ny, nz, *light); L.shadow(up, sig, nx, ny, nz, .25, -.35, .9)
    # light scatters on inside the cloud: a second, softer term keeps the dark side from going black
    k = (np.exp(-t) * .72 + np.exp(-t * .22) * .28); a = np.exp(-up * .55) * .8 + .2 * np.exp(-up * .12)
    em = fire_rgb(T, gain) if T is not None else np.zeros((3, *sig.shape), f32); li = np.empty((3, *sig.shape), f32)
    for m in range(3):
        inner = 0
        if T is not None and glow: inner = glow * (blur(em[m], 2.5 / sc) * .30 + blur(em[m], 7 / sc) * .75 )
        li[m] = albedo[m] * (key[m] * k + sky[m] * a + fill[m] + inner)
    if T is not None: em *= (sig * nx / 96 * 1.0 + .0)[None]
    o = np.empty((round(size * nz / nx), size, 4), f32); L.march(o, size, o.shape[0], sig, li, em, nx, ny, nz); return o


def tone(o, expo=1.0):
    """Linear premultiplied light to straight 8 bit RGBA with a soft shoulder. Glow thinner than its light gets more cover, never a dark rim."""
    c = np.maximum(o[..., :3], 0) * expo; a = np.clip(o[..., 3:], 0, 1)
    c = np.where(a > 1e-4, c / np.maximum(a, 1e-4), 0); m = c.max(-1, keepdims=True); over = np.maximum(1, m / 3.2); a2 = np.clip(a * over, 0, 1); c = c * a / np.maximum(a2, 1e-4)
    c = c * (1 + c * .18) / (1 + c * .72 + c * c * .12); w = np.maximum(c.max(-1, keepdims=True) - 1, 0); c = np.clip(c + w * np.array([.5, .42, .22]), 0, 1)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    return Image.fromarray((np.concatenate([c, a2], -1) * 255 + .5).astype(np.uint8), 'RGBA')


def save(im, name, i): im.save(f'{OUT}/{name}-{i:02d}.png')


def sheet(name, cols=5, bg=(92, 120, 150)):
    fs = sorted(f for f in os.listdir(OUT) if f.startswith(name + '-') and f[len(name) + 1:-4].isdigit()); ims = [Image.open(f'{OUT}/{f}') for f in fs]; w, h = ims[0].size
    S = Image.new('RGBA', (w * cols, h * math.ceil(len(ims) / cols)), (*bg, 255))
    for i, im in enumerate(ims): S.alpha_composite(im, (i % cols * w, i // cols * h))
    S.convert('RGB').save(f'{OUT}/look-{name}.png')


# ------------------------------------------------------------------ the effects
def boom(seed=4, name='boom', frames=25, rise=1.0, blobs=9):
    """Shell burst: a hot ball flung out in lobes, folds into rolling flame, goes sooty from outside in, thins to wisps."""
    n = round(176 * K / 16) * 16; g = Gas(n, n, n); q = n / 96; c = .42
    x, y, z = g.x, g.y, g.z - c; r = np.sqrt(x * x + y * y + z * z) + 1e-5
    lob = fbm3(g.sh, 2.0, 2.5, seed, 16); fine = fbm3(g.sh, 1.7, 8, seed + 1, 60)
    # several charges of different size, so the outline is torn and lopsided instead of a ball
    rng = np.random.default_rng(seed + 90); rr = r / .05; push = np.zeros(g.sh, f32)
    for i in range(blobs):
        d = rng.standard_normal(3); d /= np.linalg.norm(d); d[2] = abs(d[2]) * 1.15 - .25; off = d * rng.uniform(.05, .105); w = rng.uniform(.018, .042)
        rr = np.minimum(rr, np.sqrt((x - off[0]) ** 2 + (y - off[1]) ** 2 + (z - off[2]) ** 2) / w); push += rng.uniform(.2, 1.3) * np.exp(-((x - off[0]) ** 2 + (y - off[1]) ** 2 + (z - off[2]) ** 2) / (2 * (w * 1.1) ** 2)).astype(f32)
    for i in range(blobs):  # thin tongues that get thrown far out
        d = rng.standard_normal(3); d /= np.linalg.norm(d); d[2] = d[2] * .8 + .25; d /= np.linalg.norm(d); a = x * d[0] + y * d[1] + z * d[2]; L = rng.uniform(.10, .175)
        rr = np.where(a > 0, np.minimum(rr, np.sqrt(np.maximum(r * r - a * a, 0)) / (.020 * np.clip(1.25 - a / L, .02, 1)) + np.clip(a / L - 1, 0, 9) * 9), rr).astype(f32)
    rr = rr / (1 + .16 * lob + .07 * fine); g.T = (np.clip((1.55 - rr) * 2.5, 0, 1) * (1.15 + .16 * fine)).clip(0, 1.7).astype(f32); g.S = (np.clip((1.25 - rr) * 1.6, 0, 1) * (1 + .35 * fine).clip(.15, 2)).astype(f32)
    g.u, g.v, g.w = [(7 * q * fbm3(g.sh, 1.6, 5, seed + 7 + i, 40) * np.exp(-(r / .16) ** 2)).astype(f32) for i in range(3)]
    spread = np.clip(.8 + .35 * lob + .30 * fine + .9 * push, .1, 3).astype(f32)
    wisp = fbm3(g.sh, 2.0, 5, seed + 31, 60); cool = np.exp(.75 * fbm3(g.sh, 2.6, 3, seed + 40, 14)).astype(f32); stir = [fbm3(g.sh, 2.2, 3, seed + 20 + i, 30) for i in range(3)]; t = 0; step = 0; kicked = False; dt = .05; f = 0; T1 = 6.0
    when = lambda i: T1 * (i / (frames - 1)) ** 1.4 + .06
    while f < frames:
        if t >= when(f) - dt / 2:
            p = f / (frames - 1); er = 1.5 * max(0, p - .30) ** 1.3; S = np.clip(g.S * (1 + .30 * p * wisp) - er, 0, 9)
            fade = 1 - max(0, p - .70) / .30; sig = S * 6 / q * (.06 + .94 * fade) * (1 - .8 * p)
            o = picture(g.L, sig, g.T, SZ(224), gain=26, glow=.35, albedo=(.036 + .10 * p, .031 + .096 * p, .029 + .093 * p)); save(tone(o), name, f); f += 1; continue
        hot = np.clip(g.T, 0, 1.2); div = (hot * spread * 8.6 * math.exp(-t / .50)).astype(f32); dt = .05 if t < 1.2 else .1
        if step % 4 == 0 and t < 3.2:  # stir: the blast keeps tearing at the cloud
            m = np.clip(g.S * 2, 0, 1) * (10 * q * dt * 4 * math.exp(-t * .40))
            for i, a in enumerate((g.u, g.v, g.w)): a += (m * np.roll(stir[i], (step * 3, step * 5, -step * 2), (0, 1, 2))).astype(f32)
        if not kicked and t >= .42:  # punches from inside: each one rolls up into a mushroom that breaks the round outline
            kicked = True
            for i in range(11):
                d = rng.standard_normal(3); d /= np.linalg.norm(d); d[1] *= .6; d[2] = d[2] * .85 + .2; d /= np.linalg.norm(d); o = d * rng.uniform(.10, .16); m = rng.uniform(30, 90) * q * np.exp(-((x - o[0]) ** 2 + (y - o[1]) ** 2 + (z - o[2]) ** 2) / (2 * rng.uniform(.026, .046) ** 2))
                for e, a in zip(d, (g.u, g.v, g.w)): a += (m * e).astype(f32)
        step += 1
        g.step(dt, div, 4.6 * q * rise * min(1, t), .55, 1.3 if t < 1.5 else .55)
        g.S = np.minimum(g.S + np.clip(g.T, 0, 1) * .25 * dt, 1.3).astype(f32); g.T -= (dt * cool * ((.13 + .16 * max(0, t - 2.2)) * (g.T > 0) + .20 * g.T + .22 * g.T ** 3)).astype(f32); np.maximum(g.T, 0, out=g.T)
        t += dt
    sheet(name)


WHITE = dict(albedo=(.60, .60, .60), key=(1.9, 1.88, 1.84), sky=(.50, .52, .56), fill=(.16, .16, .17), glow=0)  # neutral, the game tints it


def smoke(seed=11, name='smoke', frames=16):
    """One puff: curls up, swells, falls apart into wisps."""
    n = round(112 * K / 16) * 16; g = Gas(n, n, n); q = n / 96; x, y, z = g.x, g.y, g.z - .46; r = np.sqrt(x * x + y * y + z * z)
    lob = fbm3(g.sh, 2.2, 2, seed, 14); fine = fbm3(g.sh, 1.8, 6, seed + 1, 50); wisp = fbm3(g.sh, 2.0, 4, seed + 2, 60)
    g.S = (np.clip((1.3 - r / (.17 * (1 + .30 * lob).clip(.4, 2))) * .9, 0, 1) * (1 + .6 * fine).clip(.1, 2)).astype(f32); g.T = (np.clip(1.2 - r / .15, 0, 1)).astype(f32)
    g.u, g.v, g.w = [(14 * q * fbm3(g.sh, 2.0, 3, seed + 5 + i, 30) * np.exp(-(r / .28) ** 2)).astype(f32) for i in range(3)]
    for f in range(frames):
        for _ in range(7 if f else 12): g.step(.07, (np.clip(g.S, 0, 1) * (.62 if f < 7 else .10)).astype(f32), 3.2 * q, .6, .25)
        p = f / (frames - 1); S = np.clip(g.S * (1 + .5 * p * wisp) - .42 * p ** 1.6, 0, 3) * (1 - p ** 3 * .8); save(tone(picture(g.L, S * (3.4 - 1.9 * p) / q, None, SZ(128), **WHITE)), name, f)
    sheet(name, 4)


def dirt(seed=3, name='dirt', frames=20):
    """Earth thrown up by a shell: fingers of soil on ballistic paths, each trailing dust, then a falling curtain. Foot of the cell is the ground."""
    n = round(160 * K / 16) * 16; nx, ny, nz = n, n * 3 // 4, n; L = lib(); rng = np.random.default_rng(seed); q = n / 96
    F, M = 84, 4200; th = rng.uniform(0, 2 * np.pi, F); el = np.abs(rng.normal(0, .46, F)) + .03; sp = rng.uniform(.35, 1.0, F) ** .8 * (1.12 - .38 * el); fat = rng.uniform(.15, 1.0, F) ** 1.6 * 1.5
    d = np.stack([np.sin(el) * np.cos(th), np.sin(el) * np.sin(th) * .7, np.cos(el)], 1); k = np.repeat(np.arange(F), M); N = F * M; s_ = rng.uniform(0, 1, N) ** .75
    jit = rng.standard_normal((N, 3)); clump = np.stack([np.interp(s_ * 9 + k * 3.7, np.arange(400), rng.standard_normal(400)) for _ in range(3)], 1); w = fat[k] * rng.uniform(.4, 1.6, N) * (.35 + s_)
    wob = [fbm3((nz, ny, nx), 2.4, 3, seed + i, 24) for i in range(3)]; tear = fbm3((nz, ny, nx), 2.0, 5, seed + 9, 60)
    for f in range(frames):
        p = f / (frames - 1); t = .06 + 1.62 * p ** 1.25; v = sp[k] * (.10 + .90 * s_); fall = .5 * .98 * t * t * (.35 + .65 * s_); reach = (1 - np.exp(-1.5 * t)) / 1.5
        X = d[k] * (v * reach * 2.35)[:, None]; X[:, 2] -= fall; sd = (.004 + .010 * t + .020 * t * (1 - s_))[:, None]; X += jit * sd * (1 + .6 * fat[k])[:, None] + clump * (.022 * t)
        X[:, :2] += d[k][:, :2] * .02; low = X[:, 2] < .012; X[low, 2] = np.abs(jit[low, 2]) * .012 + .010; W = w * np.where(low, .10, 1.0)
        gi = X * nx + np.array([nx / 2, ny / 2, 2]); g0 = np.floor(gi).astype(int); fr = gi - g0; ok = ((g0 >= 0) & (g0 < np.array([nx, ny, nz]) - 1)).all(1); D = np.zeros(nz * ny * nx)
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): e = ((g0[ok, 2] + c) * ny + g0[ok, 1] + b) * nx + g0[ok, 0] + a; D += np.bincount(e, W[ok] * np.abs(1 - a - fr[ok, 0]) * np.abs(1 - b - fr[ok, 1]) * np.abs(1 - c - fr[ok, 2]), minlength=D.size)
        D = D.reshape(nz, ny, nx).astype(f32); fine = D.copy(); D = .62 * blur(D, .55) + .38 * blur(D, (1.2 + 1.3 * p) * q); D = D * (128 / n) ** -3 * (1 + .55 * tear).clip(.05, 3); out = np.empty_like(D); L.advect(out, np.ascontiguousarray(D), *[np.ascontiguousarray(a * 1.8 * q * (.3 + p)) for a in wob], nx, ny, nz, 1.0, 0.0)
        S = np.clip(out - .12 * p, 0, None) * (1 - max(0, p - .55) / .45) ** 1.4; e = np.clip(np.minimum(g_edge(nx, n), 1), 0, 1); S = S * e[None, None, :]
        save(tone(picture(L, S * 2.0 / q, None, SZ(192), **{**WHITE, 'albedo': (.46, .46, .46), 'sky': (.30, .31, .34), 'fill': (.07, .07, .075)})), name, f)
    sheet(name)


def g_edge(nx, n): x = (np.arange(nx) + .5) / nx; return (np.minimum(x, 1 - x) / .05).astype(f32)


def flame(seed=21, name='flame', frames=16):
    """Burning ground, loops: licking tongues with almost no smoke."""
    nx = round(80 * K / 8) * 8; ny, nz = nx * 3 // 4, nx * 3 // 2; g = Gas(nx, ny, nz); q = nx / 96; pics = []; base = np.exp(-(g.x / .19) ** 2 - (g.y / .16) ** 2 - (g.z / .07) ** 2); src = fbm3((frames * 8, ny, nx), 2.4, 4, seed, 20)
    tb = [fbm3(g.sh, 2.0, 3, seed + 3 + i, 20) for i in range(3)]; every = 5
    for i in range(70 + (frames + frames // 2) * every):
        m = np.clip(.55 + .8 * src[(i // 2) % src.shape[0]], 0, 1.6)[None]; a = (base * m).astype(f32); g.T = np.maximum(g.T, 1.35 * a.clip(0, 1)); g.S = np.maximum(g.S, a.clip(0, 1))
        for c, v in enumerate((g.u, g.v, g.w)): v += (1.7 * q * np.roll(tb[c], (i * 2, i, -i), (0, 1, 2)) * np.clip(g.S * 2, 0, 1)).astype(f32)
        g.step(.07, (a * 3.0).astype(f32), 105 * q, 1.1, .4, True); g.T -= (.07 * (.42 * (g.T > 0) + .30 * g.T)).astype(f32); np.maximum(g.T, 0, out=g.T); g.S *= .93
        if i >= 70 and (i - 70) % every == 0: pics.append(picture(g.L, np.clip(g.T * 1.3 - .38, 0, 1) * 2.2 / q, g.T, SZ(96), gain=34, glow=.05, albedo=(.03, .02, .02)))
    for i in range(frames):  # the end melts into the start
        j = i + frames; o = pics[i]
        if j < len(pics): w = 1 - (i + 1) / (frames // 2 + 1); o = pics[i] * (1 - w) + pics[j] * w
        save(tone(o, .9), name, i)
    sheet(name, 8)


def mush(seed=8, name='mush', frames=16):
    """Mushroom cloud: the hot ball rises, rolls into a ring and drags the dust of the ground up as a stem."""
    nx = round(160 * K / 16) * 16; ny, nz = nx * 7 // 8, nx * 9 // 8; g = Gas(nx, ny, nz); q = nx / 96; r = np.sqrt(g.x ** 2 + g.y ** 2 + ((g.z - .15) * 1.1) ** 2); lob = fbm3(g.sh, 2.2, 3, seed, 24); fine = fbm3(g.sh, 1.8, 7, seed + 1, 60); wisp = fbm3(g.sh, 2.0, 5, seed + 3, 60); rh = np.sqrt(g.x ** 2 + g.y ** 2)
    rr = r / (.074 * (1 + .14 * lob)); g.T = (np.clip((1.4 - rr) * 2.5, 0, 1) * 1.45).astype(f32); g.S = (np.clip((1.25 - rr) * 2, 0, 1) + np.clip(1 - g.z / (.030 * (1 + .4 * lob).clip(.3, 3)), 0, 1) * np.clip((.36 - rh) * 8, 0, 1) * .8).clip(0, 1.2).astype(f32)
    cool = np.exp(.5 * fbm3(g.sh, 2.6, 4, seed + 40, 18)).astype(f32); stir = [fbm3(g.sh, 2.0, 5, seed + 20 + i, 30) for i in range(3)]; t = 0; f = 0; step = 0; T1 = 9.0; when = lambda i: .08 + T1 * (i / (frames - 1)) ** 1.25
    while f < frames:
        if t >= when(f) - .04:
            p = f / (frames - 1); S = np.clip(g.S * (1 + .3 * p * wisp) - .62 * max(0, p - .55) ** 1.2, 0, 9); sig = S * 5.5 / q * (1 - .80 * max(0, p - .5) * 2)
            save(tone(picture(g.L, sig, g.T, SZ(320), gain=24, glow=.45, albedo=(.058 + .075 * p, .046 + .070 * p, .040 + .066 * p))), name, f); f += 1; continue
        dt = .06 if t < 1.5 else .09; div = (np.clip(g.T, 0, 1.2) * 5.4 * (1 + .3 * lob) * math.exp(-t / .5)).astype(f32)
        if step % 4 == 0:
            m = np.clip(g.S * 2, 0, 1) * (5 * q * dt * 4)
            for i, a in enumerate((g.u, g.v, g.w)): a += (m * np.roll(stir[i], (step, step * 2, -step), (0, 1, 2))).astype(f32)
        step += 1; g.step(dt, div, 15 * q * min(1, t * .7), .5, .40, True); g.T -= (dt * cool * (.06 * (g.T > 0) + .11 * g.T + .06 * g.T ** 3)).astype(f32); np.maximum(g.T, 0, out=g.T)
        # fresh dust from the ground keeps feeding the stem
        g.S = np.maximum(g.S, (np.clip(1 - g.z / .022, 0, 1) * np.clip((.30 - rh) * 6, 0, 1) * .75 * (t < 5.5)).astype(f32)); t += dt
    sheet(name, 4)


def muzzle(seed=5, name='muzzle', frames=6):
    """Gun flash: a jet out of the left edge with a bulb of burning gas around it."""
    nx = round(112 * K / 16) * 16; ny = nz = nx * 5 // 8; g = Gas(nx, ny, nz); q = nx / 96; zc = nz / nx / 2; a = np.sqrt(g.y ** 2 + (g.z - zc) ** 2); X = g.x + .5; src = np.exp(-(a / .030) ** 2) * np.clip((.10 - X) * 20, 0, 1) * np.clip((X - .02) * 60, 0, 1); ray = np.exp(-(a / (.028 + .17 * X * (1 - X * .9))) ** 2) * np.clip((.74 - X) * 2.4, 0, 1); lob = fbm3(g.sh, 2.0, 4, seed, 40); tb = [fbm3(g.sh, 1.8, 5, seed + i, 40) for i in range(3)]
    f = 0; caps = [1, 3, 6, 10, 16, 25]
    for i in range(caps[-1] + 1):
        on = i < 5; m = np.clip(g.T * 2, 0, 1)
        if on: body = (ray * (1.15 + .55 * lob) * np.clip((.12 + i * .13 - X) * 6, 0, 1)).clip(0, 1.45).astype(f32); g.T = np.maximum(g.T, body); g.S = np.maximum(g.S, body.clip(0, 1)); g.u = np.maximum(g.u, (ray * 90 * q * (1 + .25 * lob)).astype(f32))
        for c, v in enumerate((g.u, g.v, g.w)): v += (9 * q * tb[c] * m).astype(f32)
        g.step(.045, (np.clip(g.T, 0, 1) * (9 if on else 1.2) * (1 + .4 * lob)).astype(f32), 2 * q, .6, .8); g.T -= (.045 * (.8 * (g.T > 0) + .5 * g.T)).astype(f32); np.maximum(g.T, 0, out=g.T); g.S *= .97
        if i == caps[f]: p = f / 5; save(tone(picture(g.L, (np.clip(g.S - .15, 0, 1) * .9 * p + np.clip(g.T - .30, 0, 1) * 4) / q, g.T, SZ(160), gain=70, glow=.3, albedo=(.08, .075, .07))), name, f); f += 1
    sheet(name, 3)


def bits():
    """Debris in one picture, 8 x 3 cells: lumps of earth (neutral, tinted in the game), torn steel, ice crystals."""
    sys.argv[1:] = [OUT]; sys.path.insert(0, HERE); import bpy, bmesh, kit; from mathutils import Vector, noise, Matrix
    s = kit.reset(round(48 * K)); s.cycles.max_bounces = 8; kit.studio(3.4, 1.0); rng = np.random.default_rng(12)
    def earth():
        m, k = kit.new_mat('earth'); P = (k('ShaderNodeTexCoord'), 3); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 5.0, 'Detail': 8.0, 'Roughness': .7}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 22.0, 'Detail': 4.0})
        kit.finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': k.ramp(n, (.3, (.22, .215, .21)), (.7, (.74, .73, .72))), 'Roughness': .95, 'Normal': k('ShaderNodeBump', {'Strength': .8, 'Distance': .06, 'Height': f})})); return m
    def icy():
        m, k = kit.new_mat('ice'); n = k('ShaderNodeTexNoise', {'Vector': (k('ShaderNodeTexCoord'), 3), 'Scale': 3.0, 'Detail': 6.0})
        kit.finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': k.ramp(n, (.35, (.32, .66, .86)), (.65, (.90, .97, 1.0))), 'Roughness': .12, 'Transmission Weight': .35, 'IOR': 1.31, 'Emission Color': (.25, .6, .85, 1), 'Emission Strength': .16, 'Normal': k('ShaderNodeBump', {'Strength': .35, 'Distance': .05, 'Height': n})})); return m
    E, I, ST, DK = earth(), icy(), kit.metal('st', (.34, .33, .32), .42, .9, wear=.8, bump=.4, scale=3), kit.metal('dk', (.07, .065, .06), .6, .7, wear=.6, bump=.5, scale=4)
    turn = lambda ob, x, z: setattr(ob, 'matrix_world', Matrix.Translation((x, 0, z)) @ Matrix.Rotation(rng.uniform(0, 6.28), 4, Vector(rng.standard_normal(3)).normalized()))
    for i in range(8):  # split lumps: a ball cut by random planes, then roughened
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=.40)
        cuts = [(Vector(rng.standard_normal(3)).normalized(), rng.uniform(.17, .34)) for _ in range(11)]
        for v in bm.verts:
            for d, h in cuts: v.co -= d * max(0, v.co.dot(d) - h)
            v.co *= 1 + .16 * noise.fractal(v.co * 5 + Vector((i * 7, 0, 0)), .8, 2, 5)
        turn(kit.mesh('e', bm, E), i, 2); 
    for i in range(8):  # bent plate, bent plate, road wheel, track link, bolt, pipe, plate, spring
        if i in (0, 1, 6):
            bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=24, y_segments=24, size=.40)
            for v in bm.verts:
                a = math.atan2(v.co.y, v.co.x); l = v.co.length; edge = .26 + .13 * noise.noise(Vector((math.cos(a) * 2.3 + i * 5, math.sin(a) * 2.3, 1))) * 1.6; l2 = min(l, edge); v.co.x *= l2 / max(l, 1e-4); v.co.y *= l2 / max(l, 1e-4); v.co.z = .9 * v.co.x ** 2 * (1 + i * .3) + .12 * noise.noise(v.co * 4 + Vector((i, 0, 0)))
            ob = kit.mesh('p', bm, ST if i != 1 else DK); m = ob.modifiers.new('s', 'SOLIDIFY'); m.thickness = .045; turn(ob, i, 1)
        else:
            obs = {2: lambda: [kit.cyl((0, -.09, 0), (0, .09, 0), .33, DK), kit.cyl((0, -.11, 0), (0, .11, 0), .22, ST), kit.cyl((0, -.14, 0), (0, .14, 0), .08, DK)], 3: lambda: [kit.box(0, 0, 0, .62, .34, .10, DK, .03), kit.box(0, 0, .08, .12, .34, .10, ST, .03), kit.cyl((-.31, -.18, 0), (-.31, .18, 0), .07, ST)],
                   4: lambda: [kit.cyl((0, 0, -.2), (0, 0, .2), .09, ST), kit.cyl((0, 0, .2), (0, 0, .34), .18, ST, n=6)], 5: lambda: [kit.tube([(-.36, 0, 0), (-.1, 0, .02), (.12, 0, .12), (.28, .05, .32)], .07, DK)], 7: lambda: [kit.tube([(.16 * math.cos(t * .7), .16 * math.sin(t * .7), -.34 + t * .0145) for t in range(48)], .032, ST)]}[i]()
            M = Matrix.Translation((i, 0, 1)) @ Matrix.Rotation(rng.uniform(.4, 1.2), 4, 'X') @ Matrix.Rotation(rng.uniform(.3, 1.2), 4, 'Z') @ Matrix.Rotation(rng.uniform(-.6, .6), 4, 'Y')
            for o in obs: bpy.context.view_layer.update(); o.matrix_world = M @ o.matrix_world
    for i in range(8):  # 0-3 broken pieces, 4-7 tall crystals that grow from the ground
        def crystal(x, z, h, w, lean, j):
            bm = bmesh.new(); n = 6; ph = rng.uniform(0, 1); R = [[bm.verts.new((math.cos((a + ph) / n * 6.283) * w * q * rng.uniform(.85, 1.1), math.sin((a + ph) / n * 6.283) * w * q, h * zz)) for a in range(n)] for zz, q in ((0, .72), (.18, 1), (.70, .82))]; tip = bm.verts.new((w * .2, 0, h))
            for A, B in zip(R, R[1:]):
                for a in range(n): bm.faces.new((A[a], A[(a + 1) % n], B[(a + 1) % n], B[a]))
            for a in range(n): bm.faces.new((R[-1][a], R[-1][(a + 1) % n], tip))
            bm.faces.new(R[0][::-1]); ob = kit.mesh('c', bm, I, .012, 2, False); return ob
        if i < 4: ob = crystal(0, 0, .72, .17 + .03 * i, 0, i); ob.data.transform(Matrix.Translation((0, 0, -.36))); turn(ob, i, 0); ob.matrix_world = Matrix.Translation((i, 0, 0)) @ Matrix.Rotation(rng.uniform(-.5, .5), 4, 'X') @ Matrix.Rotation(rng.uniform(0, 3), 4, 'Y')
        else:
            for j in range(1 + i % 3 * 2 if i > 4 else 1):
                l = 0 if j == 0 else (-1) ** j * rng.uniform(.25, .6); ob = crystal(0, 0, (.94 if j == 0 else rng.uniform(.4, .7)), .13 if j == 0 else .085, l, j); ob.matrix_world = Matrix.Translation((i, .02 * j, -.48)) @ Matrix.Rotation(l, 4, 'Y')
    kit.camera(3.5, 1, 8, 3, round(128 * max(K, .4)), 0, 0); kit.shot(f'{OUT}/bits.png')


def stills(C=256):
    """Single pictures in one row-major 3 x 2 sheet: shock ring, light burst, electric ring, accretion disk, black hole, glowing cracks."""
    N = C * 2; y, x = (np.mgrid[0:N, 0:N] + .5) / N * 2 - 1; r = np.hypot(x, y); th = np.arctan2(y, x) / (2 * np.pi) % 1; tau = 2 * np.pi
    def field(seed, beta, lo, hi, shape=(512, 512)):  # tileable noise, unit variance
        g = np.random.default_rng(seed); n = np.fft.rfft2(g.standard_normal(shape)); k = np.hypot(np.fft.fftfreq(shape[0])[:, None] * shape[0], np.fft.rfftfreq(shape[1])[None] * shape[1]); k[0, 0] = 1
        o = np.fft.irfft2(n * np.where((k >= lo) & (k <= hi), k ** (-beta), 0), s=shape); return o / o.std()
    def at(F, u, v):  # u, v in turns, wraps
        h, w = F.shape; u = u % 1 * w; v = v % 1 * h; i = u.astype(int) % w; j = v.astype(int) % h; a = u - np.floor(u); b = v - np.floor(v)
        return (F[j, i] * (1 - a) + F[j, (i + 1) % w] * a) * (1 - b) + (F[(j + 1) % h, i] * (1 - a) + F[(j + 1) % h, (i + 1) % w] * a) * b
    white = lambda a: np.dstack([np.ones((N, N, 3)), np.clip(a, 0, 1)]); smooth = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); out = []
    # shock ring: hard front, torn pressure streaks behind it
    F, G = field(1, 1.4, 2, 40), field(2, 1.0, 5, 90); R0 = .90 + .012 * at(F, th, r * 0); d = R0 - r; streak = np.clip(.62 + .34 * at(G, th * 2, r * .12), .1, 1.4)
    out.append(white(np.where(d > 0, .95 * np.exp(-d / .018) + .42 * np.exp(-d / .11) * streak + .10 * np.exp(-d / .3) * streak, np.exp(-(d / .012) ** 2) * .95) * (.80 + .22 * at(F, th, r * 0 + .3))))
    # light burst: uneven rays from a hot heart
    H = field(3, .55, 4, 60, (4, 512))[0]; H2 = field(5, .3, 14, 120, (4, 512))[0]; ln = lambda h: np.interp(th * 512, np.arange(513), np.append(h, h[0])); ray = np.clip(ln(H) * .55 + .35, 0, 2) ** 1.7 + .5 * np.clip(ln(H2) - .6, 0, 2) ** 1.5; reach = .22 + .30 * np.clip(ray, 0, 2.2)
    out.append(white((np.exp(-(r / .13) ** 2) * 1.2 + .5 * np.exp(-r / .13) + ray * np.exp(-r / reach) * .8) * smooth((1 - r) / .35)))
    # electric ring: several wandering threads
    a = np.zeros((N, N))
    for i in range(5): L = .80 + .055 * at(field(10 + i, 1.05, 2, 90, (4, 512)), th, r * 0) + .02 * (i - 2); q = np.abs(r - L); a += (.0045 / (q + .0045)) ** 1.35 * (1.0 if i < 3 else .55) * np.clip(.75 + .4 * at(F, th + i * .3, r * 0 + i * .17), .15, 1.3)
    out.append(white((a + .16 * np.exp(-((r - .80) / .12) ** 2)) * smooth((1 - r) / .1)))
    # accretion disk seen from above: gas sheared into spirals, brightest at the inner rim
    lr = np.log(np.maximum(r, .02)); W = field(21, 1.5, 3, 120); s1 = at(W, th * 2 + lr * .75, lr * .55); s2 = at(W, th * 3 + lr * 1.15 + .4, lr * 1.3 + .2); g = np.clip(.52 + .30 * s1 + .20 * s2, 0, 1.5) ** 1.8
    out.append(white(g * smooth((r - .20) / .10) * (np.exp(-(r - .26).clip(0) / .27)) * 1.35 * smooth((1 - r) / .4)))
    # black hole: shadow, photon ring, and the disk bent over and under it, brighter on the side that turns towards us
    X, Y = x * 1.0, y * 1.0; rr = np.hypot(X, Y); dop = 1 + .55 * -X; tilt = np.hypot(X, (Y - .03) / .17); front = smooth((tilt - .40) / .10) * np.exp(-(tilt - .46).clip(0) / .20) * smooth((1 - tilt) / .3) * np.clip(.8 + .35 * at(W, np.arctan2((Y - .03) / .17, X) / tau * 2, np.log(np.maximum(tilt, .05)) * 1.4), .15, 1.6)
    ring = np.exp(-((rr - .375) / .011) ** 2) * 1.3 + np.where(rr > .375, np.exp(-(rr - .375) / .05) * .75, 0) * (.75 + .35 * -Y) + .14 * np.exp(-((rr - .40).clip(0) / .2)) * (rr > .37) * smooth((1 - rr) / .4)
    front = front * ((Y > -.0) | (rr > .37)); L = (front * 1.25 + ring) * dop; dark = smooth((.392 - rr) / .02); al = np.clip(np.maximum(dark, L), 0, 1); t = np.clip(L, 0, 2.2)[..., None]; col = np.clip(np.array([.62, .20, 1.0]) * t * 1.1 + np.array([1, .86, 1.0]) * np.clip(t - .45, 0, 9) * .9, 0, 1); col = np.where(dark[..., None] > L[..., None], col * 1.0, col / np.maximum(al[..., None], .35)); out.append(np.dstack([np.clip(col, 0, 1), al]))
    # glowing cracks in burnt ground
    V = field(31, 1.25, 4, 70); c = np.exp(-np.abs(at(V, x * .14, y * .14)) / .085) * .8 + np.exp(-np.abs(at(field(32, 1.1, 8, 90), x * .15, y * .15)) / .06) * .4; out.append(white((c * .9 + .22) * smooth((1 - r) / .75) ** 1.3))
    S = Image.new('RGBA', (C * 3, C * 2))
    for i, o in enumerate(out): S.paste(Image.fromarray((o * 255 + .5).astype(np.uint8), 'RGBA').resize((C, C), Image.LANCZOS), (i % 3 * C, i // 3 * C))
    S.save(f'{OUT}/stills.png'); B = Image.new('RGBA', S.size, (40, 50, 70, 255)); B.alpha_composite(S); B.save(f'{OUT}/look-stills.png')


GROUPS = {'boom': boom, 'smoke': smoke, 'dirt': dirt, 'flame': flame, 'mush': mush, 'muzzle': muzzle, 'bits': bits, 'stills': stills}
if __name__ == '__main__':
    OUT = sys.argv[1]; K = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0; os.makedirs(OUT, exist_ok=True); SZ = lambda v: max(48, round(v * max(K, .5)))
    for g in sys.argv[2].split(','): GROUPS[g]()
