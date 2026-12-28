"""DESTROYED_CITY scenery: every building is made of real floors, columns and facade parts, then broken. Cycles, seamless.
Usage: /root/bl/r scene_city.py RAW LAYERS [scale] [samples]      LAYERS: 0 far skyline in the sky, 1, 2, 3, fore"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import numpy as np, time
from pack_05 import ss, SIZE
from scene_desert import W, n3, raw_mesh, put, field, grid, at, boulder, shoot

CONC, PANEL, GLASS, STEEL, DARK, FIRE, BRICK, REBAR, SOIL = range(9)


class Soup:
    """Thousands of boxes in one mesh. Each has a material, a random tone and an amount of soot."""
    def __init__(s, seed): s.r = random.Random(seed); s.c = []; s.h = []; s.m = []; s.k = []; s.t = []; s.s = []
    def add(s, x, y, z, a, b, c, mat, M=None, soot=0., tone=None): s.c.append((x, y, z)); s.h.append((a / 2, b / 2, c / 2)); s.m.append(M or Matrix.Identity(3)); s.k.append(mat); s.t.append(s.r.random() if tone is None else tone); s.s.append(soot)
    def beam(s, p, q, t, mat, soot=0., t2=None): p, q = Vector(p), Vector(q); d = q - p; s.add(*((p + q) / 2), t, t2 or t, d.length, mat, d.to_track_quat('Z', 'Y').to_matrix(), soot)
    def mesh(s, name, mats):
        n = len(s.c); C = np.array(s.c)[:, None]; H = np.array(s.h)[:, None]; M = np.array([[list(r) for r in m] for m in s.m]); B = np.array([(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)])[None]
        v = np.einsum('nij,nkj->nki', M, B * H) + C; q = np.array([(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])[None] + np.arange(n)[:, None, None] * 8
        me = raw_mesh(name, v.reshape(-1, 3), q.reshape(-1, 4), None); [me.materials.append(m) for m in mats]; me.polygons.foreach_set('material_index', np.repeat(s.k, 6).astype(np.int32)); me.polygons.foreach_set('use_smooth', np.zeros(n * 6, bool))
        for nm, a in (('tone', s.t), ('soot', s.s)): me.attributes.new(nm, 'FLOAT', 'POINT').data.foreach_set('value', np.repeat(a, 8).astype(np.float32))
        return me


# ------------------------------------------------------------------ buildings
def tower(sp, w, d, floors, fh=.8, bay=.8, style='glass', cut=(.0, 0, 0), bites=(), peel=.9, seed=0, x0=0., y0=0., z0=0., fire=.0, roof=True, lean=0.):
    """One block. cut = (floors lost at the top, slope along x, slope along y); bites = (x, y, z, radius) blown out of it.
    The skin goes first, then the floor plates, last the columns, so every hole shows slabs, stubs and bent steel."""
    r = sp.r; nx, ny = max(2, round(w / bay)), max(2, round(d / bay)); bx, by = w / nx, d / ny; H = floors * fh; tone = r.random()
    def hurt(x, y, z):  # > 0 gone, just below 0 damaged
        j = float(n3(x, y, z, .16, 0, seed)) - .5; k = float(n3(x, y, z, .45, 0, seed + 3)) - .5; q = z - (H - cut[0] * fh + cut[1] * x + cut[2] * y) + j * 7 * min(1, cut[0] * .25) + k * 2.4 * min(1, cut[0]) if cut[0] else -9
        for a, b, c, R_ in bites: q = max(q, R_ - math.sqrt((x - a) ** 2 + (y - b) ** 2 + ((z - c) * .8) ** 2) + j * 4 + k * 2.2)
        return q
    q = np.array([[[hurt((i + .5) * bx - w / 2, (j + .5) * by - d / 2, k * fh) for j in range(ny)] for i in range(nx)] for k in range(floors + 1)]); alive = lambda k, i, j: 0 <= i < nx and 0 <= j < ny and 0 <= k <= floors and q[k, i, j] < 0
    hot = lambda i, j, k: float(n3(i * 1.0, j * 1.0, k * 1.3, .22, 0, seed + 8)); burn = lambda i, j, k: fire > 0 and hot(i, j, k) > .79 - fire * .75 and r.random() < .6  # fires spread to neighbours, they do not dot the wall
    fx = lambda i: x0 + (i + .5) * bx - w / 2; fy = lambda j: y0 + (j + .5) * by - d / 2
    for k in range(floors + 1):
        z = z0 + k * fh
        for i in range(nx):
            for j in range(ny):
                if q[k, i, j] >= 0: continue
                edge = i in (0, nx - 1) or j in (0, ny - 1); near = q[k, i, j] > -1.5; soot = float(np.clip(1 + q[k, i, j] / 3.2, 0, 1)) * .8
                if not (edge or near or q[min(k + 1, floors), i, j] > -2.2): continue
                gone = [(a, b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= i + a < nx and 0 <= j + b < ny and not alive(k, i + a, j + b)]
                sag = -.10 * fh * float(np.clip(1 + q[k, i, j] / 1.2, 0, 1)); sp.add(fx(i), fy(j), z + sag, bx * 1.01, by * 1.01, fh * .17, CONC, soot=soot, tone=tone * .5 + .2)
                for a, b in gone:  # torn plate: loose lumps on bent bars
                    for _ in range(2):
                        l = bx * r.uniform(.15, .55); u = r.uniform(-.4, .4); M = Matrix.Rotation(r.uniform(-.1, .8) * (1 if a or b else 0), 3, Vector((-b, a, 0)) if False else Vector((b * -1, a, 0)).normalized()); sp.add(fx(i) + a * (bx / 2 + l * .4) + b * u * bx, fy(j) + b * (by / 2 + l * .4) + a * u * by, z + sag - l * .15, l if a else bx * r.uniform(.2, .5), l if b else by * r.uniform(.2, .5), fh * .14, CONC, M, soot)
                    for _ in range(3):
                        u = r.uniform(-.5, .5); p = Vector((fx(i) + a * bx / 2 + b * u * bx, fy(j) + b * by / 2 + a * u * by, z + sag)); e = p + Vector((a, b, 0)) * bx * r.uniform(.3, .9) + Vector((r.uniform(-.15, .15), r.uniform(-.15, .15), r.uniform(-.7, .25) * bx)); sp.beam(p, e, .035 * bx + .012, REBAR, .5); sp.beam(e, e + Vector((a * .1, b * .1, -r.uniform(.1, .6))) * bx, .03 * bx + .012, REBAR, .5)
                if k < floors and (i % 2 == 0 or i == nx - 1) and (j % 2 == 0 or j == ny - 1): full = alive(k + 1, i, j); hh = fh if full else fh * r.uniform(.25, .9); sp.add(fx(i), fy(j), z + hh / 2, bx * .22, by * .22, hh, CONC, soot=soot); (not full) and [sp.beam((fx(i) + u * bx, fy(j) + u * by, z + hh), (fx(i) + u * bx * 2.2, fy(j) + u * by, z + hh + r.uniform(.2, .6) * fh), .03 * bx + .012, REBAR) for u in (-.07, .07)]
                if k < floors and alive(k + 1, i, j):
                    if (i % 3 == 1 and near): sp.add(fx(i), fy(j), z + fh / 2, .06 * bx, by, fh, PANEL, soot=soot)
                    if not edge and q[k, i, j] > -2.6 and burn(i, j, k): sp.add(fx(i), fy(j) + by * .2, z + fh * .35, bx * .8, by * .3, fh * .5, FIRE)
    # dark service core keeps daylight from shining straight through
    top = [k for k in range(floors + 1) if q[k, nx // 2, ny // 2] < 0]
    mid = q[:, nx // 2 - 1:nx // 2 + 2, ny // 2 - 1:ny // 2 + 2].max((1, 2)); n_ = next((k for k in range(floors + 1) if mid[k] > -.8), floors + 1) - 1
    if top and nx > 3 and ny > 3 and n_ > 1: sp.add(x0, y0, z0 + n_ * fh / 2, w * .3, d * .3, n_ * fh, DARK, soot=.55)
    # skin
    for k in range(floors):
        z = z0 + k * fh
        for side in range(4):
            n, a, b = (nx, bx, d / 2) if side in (0, 2) else (ny, by, w / 2)
            for i in range(n):
                ci, cj = ((i, 0), (nx - 1, i), (i, ny - 1), (0, i))[side]; g = max(q[k, ci, cj], q[k + 1, ci, cj]); u = (i + .5) * a - n * a / 2; soot = float(np.clip(1 + (g + .3) / 3.5, 0, 1)); lost = g > -peel * (.35 + 1.3 * r.random()) or r.random() < .02
                N = ((0, -1), (1, 0), (0, 1), (-1, 0))[side]; T = (abs(N[1]), abs(N[0]))
                def pc(du, out, dz, la, th, lz, mat, tilt=0., tn=None, roll=0.):  # piece of facade: along, outwards, up
                    M = Matrix.Rotation(roll, 3, Vector((N[0], N[1], 0))) @ Matrix.Rotation(tilt, 3, Vector((-N[1], N[0], 0))) if tilt or roll else None
                    sp.add(x0 + N[0] * (b + out) + T[0] * (u + du), y0 + N[1] * (b + out) + T[1] * (u + du), z + dz, la if T[0] else th, la if T[1] else th, lz, mat, M, soot, tn)
                if lost:
                    if g < -.1 and r.random() < .40 and g > -2.4:
                        if style in ('glass', 'ribbon'): t_ = r.choice((.04, .10, .22, .50)); l_ = fh * r.uniform(.7, .95); pc(0, math.sin(t_) * l_ / 2 + .04, fh - math.cos(t_) * l_ / 2, a * .94, .05, l_, PANEL if r.random() < .5 else GLASS, -t_, tn=tone, roll=r.choice((0, 0, 0, .10, -.12))); pc(-a / 2, .02, fh * .5, .05, .05, fh, STEEL)  # a loose sheet still hangs by its upper edge from the floor above
                        else: pc(r.uniform(-.2, .2) * a, 0, fh * .2, a * r.uniform(.3, .9), .16, fh * r.uniform(.2, .5), CONC if style == 'grid' else BRICK)
                    if g < -.4 and burn(ci, cj, k): pc(0, -a * .6, fh * .4, a * .85, .1, fh * .55, FIRE)
                    continue
                lit = g > -6 and burn(ci, cj, k); broke = r.random() < .16 + .5 * soot
                if style == 'glass':
                    pc(0, .0, fh * .13, a, .07, fh * .26, PANEL, tn=tone); (lit and pc(0, -.12, fh * .6, a * .9, .05, fh * .66, FIRE)); (not lit and not broke and pc(0, -.02, fh * .63, a, .04, fh * .74, GLASS, r.uniform(-.012, .012), roll=0)); pc(-a / 2, .06, fh / 2, .06, .10, fh, STEEL, tn=.6)
                    if broke and not lit: pc(r.uniform(-.2, .2) * a, -.02, fh * .32, a * r.uniform(.2, .6), .03, fh * .22, GLASS); pc(0, -a * .75, fh * .5, a, .05, fh, DARK)
                elif style == 'grid':
                    pc(-a / 2, .10, fh / 2, a * .24, .34, fh, CONC, tn=tone); pc(0, .03, fh * .14, a, .22, fh * .30, CONC, tn=tone); pc(0, .12, fh * .30, a * .8, .30, fh * .05, CONC, tn=tone)
                    pc(0, -.14, fh * .62, a * .8, .05, fh * .74, FIRE if lit else DARK if broke else GLASS); pc(0, -.08, fh * .62, .045, .05, fh * .7, STEEL)
                elif style == 'ribbon':
                    pc(0, .10, fh * .22, a, .26, fh * .44, PANEL, tn=tone); pc(0, .24, fh * .45, a, .10, fh * .05, CONC, tn=tone); pc(0, -.05, fh * .70, a, .05, fh * .52, FIRE if lit else DARK if broke else GLASS); pc(-a / 2, 0, fh * .70, .07, .09, fh * .52, STEEL)
                else:  # old masonry: thick piers, tall narrow windows, belts
                    pc(-a / 2, .05, fh / 2, a * .52, .30, fh, BRICK, tn=tone); pc(0, .02, fh * .11, a, .24, fh * .30, BRICK, tn=tone); pc(0, .12, fh * .27, a * .62, .22, fh * .06, CONC, tn=.8); pc(0, .10, fh * .95, a * .62, .20, fh * .08, CONC, tn=.8); pc(0, -.12, fh * .6, a * .5, .05, fh * .66, FIRE if lit else DARK if broke else GLASS)
                    if k % 5 == 4: pc(0, .20, fh * .98, a, .42, fh * .16, CONC, tn=.8)
                    if i % 3 == 0: pc(-a / 2, .24, fh / 2, a * .20, .20, fh, CONC, tn=.75)
    if roof and not cut[0]:
        z = z0 + H; [sp.add(x0 + a * w / 2, y0 + b * d / 2, z + .22 * fh, w + .3 if b else .22, d + .3 if a else .22, fh * .55, CONC if style != 'glass' else PANEL, tone=tone) for a, b in ((0, -1), (0, 1), (1, 0), (-1, 0))]
        for _ in range(5): a, b = r.uniform(-.35, .35) * w, r.uniform(-.35, .35) * d; hh = r.uniform(.5, 1.4) * fh; sp.add(x0 + a, y0 + b, z + hh / 2, r.uniform(.6, 1.7), r.uniform(.6, 1.4), hh, PANEL)
    return H


def mast(sp, x, y, z, h, w=.45, mat=STEEL, bend=0.):
    """Lattice mast; bend pushes its top sideways."""
    n = max(3, int(h / w / 1.1)); P = lambda k, a, b: Vector((x + a * w / 2 * (1 - .5 * k / n) + bend * (k / n) ** 2.2, y + b * w / 2 * (1 - .5 * k / n), z + h * k / n - abs(bend) * .35 * (k / n) ** 3)); c = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for k in range(n):
        for i, (a, b) in enumerate(c): e = c[(i + 1) % 4]; sp.beam(P(k, a, b), P(k + 1, a, b), .055, mat); sp.beam(P(k, a, b), P(k + 1, *e) if k % 2 else P(k, *e), .035, mat); sp.beam(P(k, *e), P(k + 1, a, b), .03, mat)
def truss(sp, p, q, w, mat, t=.07):
    p, q = Vector(p), Vector(q); d = (q - p); n = max(3, int(d.length / w)); up = Vector((0, 0, 1)) * w; sd = d.cross(up).normalized() * w * .45; A = lambda k: p + d * k / n
    for k in range(n):
        for s_ in (sd, -sd): sp.beam(A(k) + s_, A(k + 1) + s_, t, mat); sp.beam(A(k) + s_, A(k + .5) + up, t * .6, mat); sp.beam(A(k + .5) + up, A(k + 1) + s_, t * .6, mat)
        sp.beam(A(k) + sd, A(k) - sd, t * .5, mat); k < n - 1 and sp.beam(A(k + .5) + up, A(k + 1.5) + up, t, mat)
def crane(sp, x, y, z, h, jib=11., back=4., yaw=0., broken=False):
    mast(sp, x, y, z, h, .75, STEEL); c, s_ = math.cos(yaw), math.sin(yaw); at_ = lambda u, v: (x + u * c, y + u * s_, z + h + v); sp.add(x, y, z + h + .35, 1.1, 1.1, .7, PANEL); sp.add(*at_(.9, -.1), .7, .7, .9, GLASS); top = at_(0, 3.0); mast(sp, x, y, z + h + .6, 2.4, .5)
    if broken: truss(sp, at_(.5, .5), at_(jib * .45, .7), .6, STEEL); truss(sp, at_(jib * .45, .7), at_(jib * .62, -5.0), .55, STEEL); sp.beam(top, at_(jib * .42, 1.2), .04, STEEL)
    else: truss(sp, at_(.5, .5), at_(jib, .9), .6, STEEL); sp.beam(top, at_(jib * .8, 1.4), .04, STEEL); sp.beam(top, at_(jib * .4, 1.2), .04, STEEL); sp.beam(at_(jib * .7, .8), at_(jib * .7, -4), .035, STEEL); sp.add(*at_(jib * .7, -4.2), .3, .3, .5, STEEL)
    truss(sp, at_(-.5, .5), at_(-back, .5), .5, STEEL); sp.beam(top, at_(-back, 1), .04, STEEL); sp.add(*at_(-back, 0), 1.2, .9, 1.3, CONC)
def rubble(sp, H, x, y, n, where, size=.6, rng=None):
    r = sp.r; c = 0
    for _ in range(n * 14):
        if c >= n: break
        a, b = r.uniform(-W / 2, W / 2), r.uniform(y[0], y[-1])
        if r.random() > where(a, b): continue
        c += 1; s_ = size * (.25 + r.random() ** 3 * 2.2); z = at(H, x, y, a, b); M = Matrix.Rotation(r.uniform(0, 6.3), 3, 'Z') @ Matrix.Rotation(r.gauss(0, .5), 3, 'X') @ Matrix.Rotation(r.gauss(0, .4), 3, 'Y'); k = r.choices((CONC, PANEL, BRICK, STEEL), (6, 1, .9, .8))[0]
        for q in ((-W, 0, W) if abs(a) > W / 2 - 4 else (0,)): sp.add(a + q, b, z + s_ * .1, s_ * r.uniform(.7, 1.9), s_ * r.uniform(.5, 1.2), s_ * (.22 if r.random() < .6 else .6), k, M, soot=r.uniform(0, .5))
        if r.random() < .25: p = Vector((a, b, z)); e = p + Vector((r.gauss(0, 1), r.gauss(0, .5), r.uniform(.4, 1.6))) * s_ * 1.6; sp.beam(p, e, .05, REBAR); sp.beam(e, e + Vector((r.gauss(0, .5), 0, r.gauss(.1, .4))) * s_, .05, REBAR)


def highway(sp, x, y, z, spans, L=9., yaw=0.):
    """Elevated road. spans is a string: = whole, \\ or / fallen at one end, . missing."""
    r = sp.r; c, s_ = math.cos(yaw), math.sin(yaw)
    for i, k in enumerate(spans):
        X = lambda u: (x + (i * L + u) * c, y + (i * L + u) * s_); p = X(0); near = i == 0 or spans[i - 1] in '.' or k == '.'
        if not (i and spans[i - 1] == '.' and k == '.'):
            sp.add(p[0], p[1], z / 2 - .8 - 4, 1.15, 1.5, z - 1.6 + 8, CONC, soot=.3, tone=.1); [sp.add(p[0] + u, p[1] - .8, z / 2 - 4.8, .12, .14, z + 6.4, CONC, soot=.5, tone=0.) for u in (-.4, .4)]; a = (p[0], p[1], z - 1.25); sp.add(*a, 1.35, 5.4, .75, CONC, soot=.3, tone=.1); sp.add(a[0], a[1], z - 1.75, 1.25, 3.4, .5, CONC, soot=.3, tone=.1)
            if k == '.' or (i and spans[i - 1] == '.'): [sp.beam((a[0] + r.uniform(-.4, .4), a[1] + u, z - .9), (a[0] + r.uniform(-1, 1), a[1] + u * 1.1, z + r.uniform(-.1, .8)), .05, REBAR) for u in np.linspace(-2, 2, 9)]
        if k == '.': continue
        dz = {'=': (0, 0), '\\': (0, -z * .72), '/': (-z * .72, 0)}[k]; n = 9; torn = [(0 if i == 0 or spans[i - 1] != '=' or dz[0] else 9), (0 if i == len(spans) - 1 or spans[i + 1] != '=' or dz[1] else 9)]
        P = lambda u, v, h: Vector((X(u * L)[0] - s_ * v, X(u * L)[1] + c * v, z + dz[0] * (1 - u) + dz[1] * u + h)); d = P(1, 0, 0) - P(0, 0, 0); G = d.length; d.normalize(); M = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(-math.asin(d.z), 3, 'Y')
        for j in range(n):
            for v in range(6):
                u = (j + .5) / n; e = min(j + torn[0], n - 1 - j + torn[1])
                if e < 1.6 and r.random() < .5 - .28 * e: [sp.beam(P(u, (v - 2.5) * .95 + w_, 0), P(u, (v - 2.5) * .95 + w_, 0) + Vector((r.uniform(-.8, .8), 0, r.uniform(-.8, .3))), .05, REBAR) for w_ in (-.3, 0, .3)]; continue
                sp.add(*P(u, (v - 2.5) * .95, -.2), G / n * 1.01, .96, .30, CONC if v in (0, 5) else DARK, M, soot=.35, tone=.1)
            if min(j + torn[0], n - 1 - j + torn[1]) > .5:
                [sp.add(*P((j + .5) / n, v, .22), G / n * .97, .16, .62, CONC, M, soot=r.uniform(.1, .5), tone=r.uniform(0, .4)) for v in (-2.85, 2.85) if r.random() < .93]; [sp.add(*P((j + .5) / n, v, -.72), G / n * 1.01, .35, .85, CONC, M, soot=.45, tone=.1) for v in (-1.8, 0, 1.8)]
        if k == '=':
            for u in (.25, .75): a = P(u, 2.7, .3); t = r.uniform(-.06, .06) if r.random() < .7 else .45; e = a + Vector((t * 2.6, 0, 2.6)); sp.beam(a, e, .15, STEEL); sp.beam(e, e + Vector((1.1, -.8, .25)), .11, STEEL); sp.add(e.x + 1.4, e.y - .9, e.z + .24, .75, .3, .14, PANEL)
def car(sp, x, y, z, yaw=0., s_=1., roll=0., long=1.):
    M = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(roll, 3, 'X'); q = lambda a, b, c: Vector((x, y, z)) + M @ (Vector((a, b, c)) * s_); t = sp.r.random()
    sp.add(*q(0, 0, .42), 2.5 * s_ * long, 1.05 * s_, .38 * s_, PANEL, M, .6, t); sp.add(*q(-.1, 0, .76), 1.35 * s_ * long, .92 * s_, .36 * s_, DARK if long == 1 else PANEL, M, .6, t); sp.add(*q(-.1, 0, .96), 1.2 * s_ * long, .88 * s_, .06 * s_, PANEL, M, .6, t); [sp.add(*q(a * long, b, .2), .42 * s_, .16 * s_, .42 * s_, DARK, M) for a in (-.8, .8) for b in (-.5, .5)]


# ------------------------------------------------------------------ materials and light
def mats():
    def base(name, c1, c2, rough, metal_=0., streak=.6, spec=.3, bump=.35, dust=.5):
        m, k = new_mat(name); geo = k('ShaderNodeNewGeometry'); co = (k('ShaderNodeTexCoord'), 3); up = k('ShaderNodeSeparateXYZ', {0: (geo, 1)}); tn = k('ShaderNodeAttribute', attribute_name='tone'); so = k('ShaderNodeAttribute', attribute_name='soot'); P = (geo, 0)
        n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .55, 'Detail': 9.0, 'Roughness': .7}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 5.0, 'Detail': 6.0, 'Roughness': .7}); st = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: P, 3: (2.6, 2.6, .10)}), 'Scale': 1.0, 'Detail': 5.0, 'Roughness': .65})
        col = k.mix((tn, 2), c1, c2); col = k.mix(k.math('MULTIPLY', k.ramp(n, (.40, 0.0), (.66, 1.0)), .45), col, tuple(c * .5 for c in c1)); col = k.mix(k.math('MULTIPLY', k.ramp(st, (.48, 0.0), (.66, 1.0)), streak), col, (.045, .038, .034)); col = k.mix(k.math('MULTIPLY', k.ramp((up, 2), (.6, 0.0), (.9, 1.0)), dust), col, (.36, .30, .245))
        col = k.mix(k.math('MULTIPLY', (so, 2), k.ramp(n, (.25, .35), (.6, .95))), col, (.018, .015, .014)); b = k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Roughness': rough, 'Metallic': metal_, 'Specular IOR Level': spec, 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': .12, 'Height': k.math('ADD', f, k.math('MULTIPLY', n, .6))})}); finish(k, b); return m
    g, k = new_mat('glass'); P = (k('ShaderNodeNewGeometry'), 0); tn = k('ShaderNodeAttribute', attribute_name='tone'); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': .8, 'Detail': 5.0}); so = k('ShaderNodeAttribute', attribute_name='soot')
    col = k.mix((tn, 2), (.030, .055, .070), (.085, .12, .135)); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (col, 2), 'Metallic': .55, 'Specular IOR Level': .9, 'Roughness': k.math('ADD', k.math('MULTIPLY', k.ramp(n, (.35, 0.0), (.7, 1.0)), .35), k.math('ADD', k.math('MULTIPLY', (so, 2), .4), .07)), 'Normal': k('ShaderNodeBump', {'Strength': .10, 'Distance': .2, 'Height': n})}))
    fi, k = new_mat('fire'); P = (k('ShaderNodeNewGeometry'), 0); n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': 2.4, 'Detail': 4.0}); finish(k, k('ShaderNodeEmission', {0: k.ramp(n, (.30, (.4, .02, .0)), (.50, (1, .13, .008)), (.68, (1, .38, .05))), 1: k.math('MULTIPLY', k.ramp(n, (.36, .06), (.66, 1.0)), 5.5)}))
    return [base('concrete', (.34, .31, .285), (.56, .51, .455), .9), base('panel', (.20, .235, .26), (.52, .49, .45), .55, .15), g, base('steel', (.10, .085, .075), (.28, .17, .10), .6, .5, .5), base('dark', (.012, .012, .014), (.035, .033, .034), .95, 0, 0, .1, dust=.15), fi, base('brick', (.27, .115, .075), (.46, .27, .18), .92), base('rebar', (.12, .055, .03), (.22, .10, .05), .8, .4, 0, dust=0), base('ground', (.085, .075, .07), (.12, .105, .095), .95, 0, .3, dust=.18, bump=.8)]
def light(sun=9.5, sky=.95, az=-58, el=22):
    """The sun has broken through under the clouds on the left; the rest of the sky is a cold grey dome."""
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree); v = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)}); n = k('ShaderNodeTexNoise', {'Vector': k('ShaderNodeMapping', {0: (k('ShaderNodeTexCoord'), 0), 3: (1.5, 1.5, 5)}), 'Scale': 1.3, 'Detail': 5.0})
    g = k.ramp(k('ShaderNodeMapRange', {0: k.math('ADD', (v, 2), k.math('MULTIPLY', k.math('SUBTRACT', n, .5), .25)), 1: -1., 2: 1.}), (.44, (.16, .13, .11)), (.50, (.95, .62, .38)), (.60, (.42, .44, .50)), (1., (.30, .37, .50))); lf = k('ShaderNodeMapRange', {0: (v, 0), 1: .5, 2: -1., 3: .7, 4: 1.9}); k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: g, 1: k.math('MULTIPLY', lf, sky)})})
    d = Vector((math.sin(R(az)) * math.cos(R(el)), -math.cos(R(az)) * math.cos(R(el)), math.sin(R(el)))); l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.color = (1, .66, .38); l.angle = R(1.5); o = link(bpy.data.objects.new('sun', l)); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()


def ground(seed, near, far, amp, base=0.):
    x, y, X, Y = grid(near, far, .22); rng = np.random.default_rng(seed); from scene_desert import per
    H = (per(rng, X, Y, 7, 6) - .45) * amp + (per(rng, X, Y, 30, 4) - .5) * amp * .25 + base; return x, y, X, Y, H


def scene(layer):
    light(); M = mats(); T = lambda sd, x, y, rz=0., s=1., tilt=(0, 0), z=0., **k: _t(M, sd, x, y, rz, s, tilt, z, **k)
    if layer == '0':
        r = random.Random(4); x = -56
        while x < 56:
            h = r.uniform(8, 13.5) * (.62 + .5 * abs((x + 18) / 50)); w = r.uniform(3, 6); k = r.choice(('glass', 'grid', 'ribbon', 'brick')); T(int(x * 10) + 900, x, r.uniform(20, 45), r.uniform(-35, 35), w=w, d=w * r.uniform(.6, 1), floors=int(h / .62), fh=.62, bay=.62, style=k, cut=(r.choice((0, 2, 4, 7)), r.uniform(-.7, .7), 0), bites=[(r.uniform(-2, 2), -w / 2, r.uniform(.5, .9) * h, r.uniform(1, 2.2))]); x += w * r.uniform(.75, 1.5)
        return dict(h=400, w=1920, pitch=3, cz=9.4, near=0, far=60)
    if layer == '1':
        # heights are kept low round x = -22, where the sun stands
        B = lambda sd, x, y, rz, top, s_=1.22, tilt=(0, 0), **k: T(sd, x, y, rz, s_, tilt, top - k['floors'] * k['fh'] * s_ * math.cos(R(tilt[1])), **k)  # placed by the height of the top
        B(1, 13.5, 9, -30, 33.0, w=9, d=7.5, floors=30, fh=.88, bay=.88, style='grid', cut=(7, .55, 0), bites=[(4.5, -4, 14, 3.0), (-4.5, -4, 21, 2.4)], fire=.12)
        B(2, 28.5, 5, 24, 32.6, tilt=(3, -17), w=7.2, d=7.2, floors=34, fh=.86, bay=.8, style='glass', cut=(2, -.5, 0), bites=[(-3.6, -3.6, 20, 3.2), (3, -3.6, 25, 2.2)], fire=.09, peel=1.5)
        B(3, 41, 18, -24, 28.5, w=7.5, d=7, floors=24, fh=.95, bay=.95, style='brick', bites=[(-3, -3.5, 19, 2.8), (3.5, -3, 21, 2.2)], fire=.10)
        B(4, -46, 9, 32, 33.5, w=8.4, d=8, floors=33, fh=.88, bay=.86, style='ribbon', cut=(5, -.6, 0), bites=[(3.8, -4, 21, 3.0)], fire=.10)
        B(5, -35.5, 22, -36, 27.0, w=6.4, d=6.4, floors=24, fh=.92, bay=.9, style='brick', cut=(2, .5, 0), bites=[(3, -3, 17, 2.0)])
        B(6, -26, 15, 20, 23.6, w=7.5, d=6, floors=20, fh=.88, bay=.88, style='grid', cut=(4, .7, 0), bites=[(0, -3, 13, 2.2)], fire=.14)
        B(7, -13.5, 24, -27, 25.0, w=8, d=6, floors=22, fh=.88, bay=.8, style='glass', bites=[(-4, -3, 18.5, 2.8), (3, -3, 14, 2)])
        B(8, -3.5, 13, 34, 30.0, w=6.2, d=6.2, floors=27, fh=.9, bay=.8, style='ribbon', cut=(8, 1.0, 0), bites=[(-2, -3, 15, 2.6)], fire=.10)
        B(9, 5, 30, -18, 29.6, 1.1, w=5.6, d=5.6, floors=31, fh=.86, bay=.86, style='glass', bites=[(2.4, -3, 26, 2.2)])
        B(10, 36, 34, 32, 27.5, 1.1, w=6.4, d=6.4, floors=29, fh=.86, bay=.86, style='grid', cut=(5, -.7, 0), bites=[(-2, -3, 20, 2.6)])
        B(12, 47.5, 30, 28, 28.5, 1.1, w=5.5, d=5.5, floors=28, fh=.88, bay=.8, style='glass', cut=(3, .8, 0))
        sp = Soup(61); crane(sp, -20.5, 18, 0, 24.5, 11.5, 4.2, math.radians(-14)); crane(sp, 43.5, 12, 0, 25.5, 9, 4, math.radians(200), True); mast(sp, 5, 30, 29, 3.4, .45, bend=.9); put(sp.mesh('cranes', M), 0, 0, 0)
        x, y, X, Y, H = ground(5, -24, 40, 5); field('g', H, x, y, M[SOIL]); return dict(pitch=5, cz=17.2, near=-4, far=48)
    if layer == '2':
        x, y, X, Y, H = ground(6, -30, 30, 5, 2); H -= .5 * np.clip(-Y - 4, 0, None); field('g', H, x, y, M[SOIL])
        sp = Soup(71); highway(sp, -36, 1, 20.6, '==\\..==', 10.2, math.radians(3)); car(sp, -29, .6, 20.8, .1, 1.15); car(sp, -24, 2, 20.8, .4, 1.1); car(sp, 24, 3.6, 20.8, -.2, 1.15); rubble(sp, H, x, y, 900, lambda a, b: .5 if b < 14 else .15, .9); put(sp.mesh('road', M), 0, 0, 0)
        T(11, -45, 9, 26, w=11, d=8, floors=13, fh=1.55, bay=1.4, style='brick', cut=(3.5, .6, 0), bites=[(4, -4, 14, 3.4)], fire=.05)
        T(12, 3.5, 14, -24, w=9, d=8, floors=10, fh=1.55, bay=1.5, style='grid', cut=(4, -.8, 0), bites=[(-3, -4, 9, 3.2)], fire=.10)
        T(13, 46, 7, -30, w=9, d=8, floors=15, fh=1.5, bay=1.4, style='ribbon', cut=(4, -.9, 0), bites=[(-4, -4, 16, 3.6)], fire=.05)
        return dict(pitch=8, cz=9.4, near=-12, far=60)
    if layer == '3':
        x, y, X, Y, H = ground(8, -26, 20, 6, 1); H += 5 * np.exp(-((X + 34) / 9) ** 2 - ((Y - 3) / 6) ** 2) + 4 * np.exp(-((X - 30) / 10) ** 2 - ((Y - 2) / 6) ** 2); H -= .55 * np.clip(-Y - 3, 0, None); field('g', H, x, y, M[SOIL])
        T(21, -38, 6, 24, w=10, d=8, floors=5, fh=2.3, bay=2.2, style='grid', cut=(2.4, .9, 0), bites=[(4, -4, 5, 2.5)], fire=.08); T(22, 34, 7, -28, w=11, d=8, floors=6, fh=2.2, bay=2.0, style='brick', cut=(3, -.8, 0), bites=[(-4, -4, 7, 3)], fire=.06)
        sp = Soup(81); rubble(sp, H, x, y, 2600, lambda a, b: .25 + .7 * math.exp(-((a + 32) / 13) ** 2) + .7 * math.exp(-((a - 30) / 13) ** 2), .75); [car(sp, a, b, at(H, x, y, a, b) - .2, q, 1.9, t, l) for a, b, q, t, l in ((-14, 0, .4, .1, 1), (8, 2, -.3, .15, 1), (16, -3, 2.6, -.2, 1.6))]; put(sp.mesh('r', M), 0, 0, 0); return dict(pitch=9, cz=-1.8, near=-14, far=60)
    x, y, X, Y, H = ground(9, -26, 8, 3, 1); H += 4 * ss(18, 46, np.abs(X)) - .5 * np.clip(-Y, 0, None); field('g', H, x, y, M[SOIL]); sp = Soup(91); rubble(sp, H, x, y, 420, lambda a, b: (.1 + .9 * ss(14, 40, abs(a))) * (b > -3), 1.5)
    for a, l in ((-44, 7), (-38, 5), (-31, 3.5), (40, 6), (46, 8), (30, 3.5), (12, 2), (-14, 1.8)):
        for _ in range(5): p = Vector((a + sp.r.gauss(0, .7), 0, at(H, x, y, a, 0) - .5)); e = p + Vector((sp.r.gauss(0, .25), 0, 1)) * l * sp.r.uniform(.5, 1); sp.beam(p, e, .14, REBAR); sp.beam(e, e + Vector((sp.r.gauss(0, .8), 0, sp.r.uniform(-.4, .5))) * l * .35, .12, REBAR)
    put(sp.mesh('r', M), 0, 0, 0); return dict(pitch=6, cz=5.8, near=-14, far=60)
def _t(M, sd, x, y, rz, s, tilt, z, **k): sp = Soup(sd); tower(sp, seed=sd * 1.7, **k); put(sp.mesh('b', M), x, y, z, s, rz, tilt)


if __name__ == '__main__':
    OUT = sys.argv[1]; SCALE = float(sys.argv[3]) if len(sys.argv) > 3 else 1; N = int(sys.argv[4]) if len(sys.argv) > 4 else 32
    for layer in sys.argv[2].split(','):
        t = time.time(); reset(N); q = scene(layer); print(layer, 'built', round(time.time() - t), 's', flush=True); shoot(f'{OUT}/DESTROYED_CITY-{layer}', q.get('h') or SIZE[layer if layer == 'fore' else int(layer)], SCALE, q['pitch'], q['cz'], q['near'], q['far'], q.get('w', 2048), N)
