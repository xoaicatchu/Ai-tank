"""Six tanks, rendered in layers: track frames, hull, turret, barrel. Usage: python tanks.py OUT [TYPE,...] [preview]"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from kit import *

OUT = sys.argv[1]; ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None; PREVIEW = len(sys.argv) > 3
PAINT = {'RANGER': (.16, .24, .055), 'TITAN': (.20, .23, .26), 'FALCON': (.55, .30, .05), 'PHANTOM': (.10, .07, .19), 'THUNDER': (.05, .16, .38), 'INFERNO': (.42, .05, .02)}
YAW, PITCH = -14, 13
PIVOT = 2.4  # height of the barrel axis in units

class Kit:
    def __init__(s, paint):
        s.paint = metal('paint', paint, .42, .0, wear=.9, bump=.12, scale=.9, dirt=.75)
        s.dark = metal('dark', (.035, .037, .04), .5, .6, wear=.5, scale=2)
        s.steel = metal('steel', (.36, .36, .35), .34, 1, bump=.25, scale=2)
        s.gun = metal('gun', (.10, .105, .11), .32, 1, wear=.7, scale=2)
        s.rubber = metal('rubber', (.018, .017, .016), .8, 0, bump=.3, scale=3, dirt=.6)
        s.link = metal('link', (.13, .115, .10), .45, .9, wear=.9, scale=1.4, dirt=.5)
        s.brass = metal('brass', (.62, .38, .11), .3, 1, scale=3)
        s.glass = glass('glass'); s.canvas = metal('canvas', (.17, .13, .075), .9, 0, bump=.6, scale=3)
        s.lamp = emit('lamp', (1, .85, .55), 5); s.red = emit('red', (1, .06, .02), 3)


def track(k, x0, x1, r, w, phase, wheels, wr, y0, drive=.86):
    """One track: links on a stadium path (dipped at the top), road wheels, sprocket and idler."""
    z = r; L = x1 - x0; per = 2 * L + 2 * math.pi * r; pitch = per / round(per / .46); n = round(per / pitch)
    for i in range(n):
        s = ((i + phase) * pitch) % per
        if s < L: x, zz, a = x0 + s, 0, 0
        elif s < L + math.pi * r: t = (s - L) / r; x, zz, a = x1 + r * math.sin(t), r - r * math.cos(t), -t
        elif s < 2 * L + math.pi * r: q = (s - L - math.pi * r) / L; x, zz, a = x1 - q * L, 2 * r - .10 * math.sin(q * math.pi * 3) ** 2, math.pi
        else: t = (s - 2 * L - math.pi * r) / r; x, zz, a = x0 - r * math.sin(t), r + r * math.cos(t), math.pi - t
        b = box(x, y0, zz, pitch * .86, w, .15, k.link, .03); b.rotation_euler = (0, a, 0)
        g = box(x + .10 * math.sin(a) * -1, y0, zz - .10 * math.cos(a), pitch * .34, w * .94, .12, k.link, .03); g.rotation_euler = (0, a, 0)
    f = y0 - w / 2
    for i in range(wheels):
        x = x0 + (i / (wheels - 1)) * L if wheels > 1 else 0
        cyl((x, f + .02, wr + .12), (x, y0 + w * .4, wr + .12), wr, k.rubber, bevel=.05)
        cyl((x, f - .05, wr + .12), (x, y0, wr + .12), wr * .74, k.paint, bevel=.05); cyl((x, f - .16, wr + .12), (x, y0, wr + .12), wr * .30, k.dark, bevel=.04)
        for j in range(6): t = j / 6 * math.tau + phase * .2; cyl((x + wr * .5 * math.cos(t), f - .10, wr + .12 + wr * .5 * math.sin(t)), (x + wr * .5 * math.cos(t), f, wr + .12 + wr * .5 * math.sin(t)), wr * .075, k.steel, n=10, bevel=0)
    for x, tooth in ((x1, True), (x0, False)):
        cyl((x, f + .05, r), (x, y0 + w * .4, r), r * .62, k.paint if not tooth else k.dark, bevel=.05); cyl((x, f - .10, r), (x, y0, r), r * .26, k.steel, bevel=.04)
        if tooth:
            for j in range(12): t = (j + phase * .8) / 12 * math.tau; o = box(x + r * .70 * math.cos(t), f + .12, r + r * .70 * math.sin(t), .14, .10, .16, k.dark, .02); o.rotation_euler = (0, -t, 0)
    box((x0 + x1) / 2, y0 + w * .3, r, L, .1, r * 1.1, k.dark, .02)


def hatch(k, x, y, z, r): cyl((x, y, z), (x, y, z + .16), r, k.paint, bevel=.05); cyl((x, y, z + .12), (x, y, z + .24), r * .78, k.paint, bevel=.05); box(x - r * .7, y, z + .2, .14, .3, .12, k.dark, .02); torus((x, y, z + .05), (0, 0, 1), r * 1.04, .035, k.dark)
def bolts(k, pts, r=.045):
    for p in pts: ball(*p, r, k.steel)
def lamp(k, x, y, z): cyl((x - .22, y, z), (x, y, z), .17, k.dark, r2=.21, bevel=.02); cyl((x - .02, y, z), (x + .03, y, z), .16, k.lamp, bevel=0)
def rail(k, x0, x1, y, z, h=.22): tube([(x0, y, z), (x0, y, z + h), (x1, y, z + h), (x1, y, z)], .035, k.dark)
def exhaust(k, x, y, z): cyl((x, y, z), (x - .75, y, z + .12), .15, k.dark, bevel=.03); cyl((x - .75, y, z + .12), (x - .95, y, z + .2), .11, k.gun, bevel=.02)
def antenna(k, x, y, z, h=1.5): cyl((x, y, z), (x, y, z + .2), .07, k.dark); tube([(x, y, z + .2), (x - .10, y, z + h * .6), (x - .28, y, z + h)], .018, k.dark)
def mg(k, x, y, z): box(x, y, z + .16, .5, .16, .18, k.gun, .03); cyl((x + .2, y, z + .18), (x + 1.0, y, z + .22), .045, k.gun, n=16); box(x + .02, y - .16, z + .12, .2, .16, .22, k.canvas, .03); cyl((x, y, z - .05), (x, y, z + .12), .05, k.dark)
def smoke(k, x, y, z):
    for i in range(3): cyl((x + i * .24, y, z), (x + i * .24 + .16, y - .20, z + .2), .085, k.dark, n=20, bevel=.02)


# ------------------------------------------------------------------ the six designs; x forward, y away from the viewer
def ranger(k, part):
    if part == 'track': return dict(x0=-2.05, x1=2.05, r=.66, wheels=5, wr=.46)
    if part == 'hull':
        loft('low', [(.75, -2.5, 2.3, 1.05, .1), (1.35, -2.75, 2.75, 1.1, .1)], k.paint); loft('up', [(1.28, -2.85, 2.95, 1.72, .22), (1.55, -2.85, 2.6, 1.72, .22), (2.02, -2.55, 1.35, 1.45, .2)], k.paint, .09)
        for i in range(5): box(-2.02 + i * 1.02, -1.78, 1.22, .96, .09, .52, k.paint, .05)
        bolts(k, [(-2.4 + i * .51, -1.84, 1.36) for i in range(10)]); lamp(k, 2.62, -1.15, 1.72); lamp(k, 2.62, 1.0, 1.72)
        box(-2.1, -.4, 2.1, .85, 1.7, .10, k.dark, .02); [box(-2.42 + i * .16, -.4, 2.17, .07, 1.5, .06, k.gun, .01) for i in range(5)]
        exhaust(k, -2.55, -1.2, 1.75); cyl((-1.1, -1.62, 1.86), (.6, -1.62, 1.86), .06, k.steel); box(.95, -1.5, 1.92, .5, .3, .22, k.canvas, .06)
    if part == 'turret':
        loft('t', [(2.02, -1.45, 1.2, 1.15, .5), (2.35, -1.75, 1.5, 1.32, .55), (2.95, -1.35, .85, .98, .45)], k.paint, .12, 4); loft('bustle', [(2.2, -2.15, -1.3, .85, .15), (2.75, -2.1, -1.2, .8, .15)], k.paint)
        cyl((1.0, 0, PIVOT), (1.62, 0, PIVOT), .52, k.paint, r2=.40, bevel=.07); hatch(k, -.55, -.32, 2.93, .40); mg(k, -.25, .35, 3.05); smoke(k, -.15, -1.3, 2.5); antenna(k, -1.75, .5, 2.75, 1.7); rail(k, -1.9, -1.4, -.86, 2.5); box(.45, -.55, 3.02, .26, .28, .18, k.dark, .03); box(.59, -.55, 3.03, .02, .2, .1, k.glass, 0)
        cyl((-1.95, -.8, 2.86), (-1.95, .6, 2.86), .15, k.canvas, bevel=.05)
    if part == 'barrel': cyl((0, 0, 0), (1.5, 0, 0), .21, k.paint, r2=.185); cyl((1.4, 0, 0), (2.95, 0, 0), .15, k.gun, r2=.13); cyl((1.75, 0, 0), (2.25, 0, 0), .215, k.gun, bevel=.05); cyl((2.86, 0, 0), (3.42, 0, 0), .22, k.gun, bevel=.05); [box(3.14, 0, 0, .10, .6, .26, k.dark, .01)]


def titan(k, part):
    if part == 'track': return dict(x0=-2.55, x1=2.5, r=.70, wheels=7, wr=.40, w=1.0)
    if part == 'hull':
        loft('low', [(.7, -2.9, 2.8, 1.1, .1), (1.45, -3.2, 3.2, 1.15, .1)], k.paint); loft('up', [(1.4, -3.35, 3.35, 1.95, .2), (1.75, -3.35, 3.15, 1.95, .2), (2.42, -3.0, 2.05, 1.62, .25)], k.paint, .10)
        for i in range(4): box(-2.3 + i * 1.53, -2.03, 1.18, 1.45, .16, .95, k.paint, .07); bolts(k, [(-2.3 + i * 1.53 + dx, -2.13, z) for dx in (-.58, .58) for z in (.88, 1.5)], .06)
        for i in range(3): box(2.75 - i * .02, -1.0 + i * 1.0, 1.98, .62, .85, .13, k.paint, .05, (0, 32, 0))
        lamp(k, 3.12, -1.45, 1.62); lamp(k, 3.12, 1.45, 1.62); exhaust(k, -3.05, -1.35, 2.15); exhaust(k, -3.05, -.95, 2.15); box(-2.4, -.3, 2.46, .9, 2, .12, k.dark, .02); [box(-2.72 + i * .17, -.3, 2.55, .08, 1.8, .06, k.gun, .01) for i in range(5)]
        tube([(2.9, -.5, 1.1), (3.25, -.5, 1.0), (3.25, .3, 1.0), (2.9, .3, 1.1)], .07, k.steel)
    if part == 'turret':
        loft('t', [(2.4, -1.9, 1.35, 1.3, .4), (2.6, -2.25, 1.8, 1.55, .45), (3.25, -2.15, 1.55, 1.45, .42), (3.5, -1.8, 1.1, 1.2, .4)], k.paint, .12, 4)
        for i in range(3): box(-1.3 + i * .95, -1.56, 2.98, .86, .15, .62, k.paint, .06); bolts(k, [(-1.3 + i * .95 + dx, -1.66, 3.18) for dx in (-.3, .3)], .055)
        box(1.62, 0, 2.55, .55, 1.6, .95, k.paint, .14); cyl((1.5, 0, PIVOT + .02), (2.15, 0, PIVOT + .02), .56, k.gun, r2=.45, bevel=.08)
        hatch(k, -.7, -.45, 3.48, .46); mg(k, .05, .4, 3.6); smoke(k, .75, -1.5, 3.3); antenna(k, -1.9, .7, 3.3, 1.6); box(-2.45, 0, 2.95, .55, 2.0, .6, k.canvas, .14); [tube([(-2.72, y, 2.7), (-2.75, y, 3.28), (-2.2, y, 3.3)], .04, k.dark) for y in (-.7, 0, .7)]
    if part == 'barrel': cyl((0, 0, 0), (1.5, 0, 0), .34, k.paint, r2=.31, bevel=.05); cyl((1.45, 0, 0), (2.9, 0, 0), .25, k.gun, r2=.235); cyl((1.9, 0, 0), (2.35, 0, 0), .33, k.gun, bevel=.06); box(3.15, 0, 0, .75, .62, .62, k.gun, .12); [box(3.0 + i * .26, 0, 0, .13, .70, .36, k.dark, .02) for i in range(2)]


def falcon(k, part):
    if part == 'track': return dict(x0=-1.75, x1=1.75, r=.62, wheels=4, wr=.52, w=.72)
    if part == 'hull':
        loft('low', [(.7, -2.3, 2.1, .95, .1), (1.2, -2.6, 2.8, 1.0, .1)], k.paint); loft('up', [(1.15, -2.8, 3.1, 1.5, .3), (1.42, -2.8, 2.4, 1.5, .3), (1.85, -2.45, .7, 1.18, .3)], k.paint, .08)
        prism('fin', [(-2.9, 1.5), (-2.1, 1.5), (-2.3, 2.05), (-3.05, 2.15)], -1.5, -1.38, k.paint, .03); prism('stripe', [(1.0, 1.44), (1.45, 1.44), (.95, 1.72), (.5, 1.72)], -1.47, -1.33, k.dark, .01)
        prism('sk', [(-2.3, 1.36), (2.5, 1.30), (2.0, .88), (-2.0, .88)], -1.60, -1.50, k.paint, .04); bolts(k, [(-1.9 + i * .62, -1.62, 1.2) for i in range(7)]); lamp(k, 2.72, -.95, 1.45); lamp(k, 2.72, .8, 1.45)
        cyl((-2.55, -.75, 1.65), (-3.0, -.75, 1.72), .24, k.gun, bevel=.04); cyl((-2.98, -.75, 1.72), (-3.02, -.75, 1.72), .17, emit('jet', (1, .35, .05), 4), bevel=0)
    if part == 'turret':
        loft('t', [(1.85, -1.4, 1.1, .9, .4), (2.15, -1.95, 1.45, 1.05, .45), (2.72, -1.2, .35, .66, .3)], k.paint, .10, 4); prism('spoil', [(-2.3, 2.55), (-1.4, 2.35), (-1.4, 2.5), (-2.25, 2.75)], -.85, .85, k.dark, .04)
        cyl((.75, 0, PIVOT), (1.4, 0, PIVOT), .36, k.gun, r2=.26, bevel=.05); hatch(k, -.6, -.2, 2.7, .34); box(.15, -.45, 2.72, .36, .3, .22, k.dark, .04); box(.34, -.45, 2.74, .02, .22, .12, k.glass, 0); antenna(k, -1.4, .3, 2.5, 1.5); smoke(k, -.5, -.98, 2.35)
    if part == 'barrel': cyl((0, 0, 0), (1.3, 0, 0), .16, k.paint, r2=.13); cyl((1.2, 0, 0), (3.6, 0, 0), .095, k.gun, r2=.08); [cyl((1.5 + i * .3, 0, 0), (1.58 + i * .3, 0, 0), .15, k.dark, bevel=.02) for i in range(4)]; cyl((3.45, 0, 0), (3.85, 0, 0), .15, k.gun, bevel=.04)


def phantom(k, part):
    glow = emit('glow', (.42, .12, 1), 7)
    if part == 'track': return dict(x0=-1.95, x1=1.95, r=.60, wheels=5, wr=.42, w=.78)
    if part == 'hull':
        loft('low', [(.45, -2.3, 2.2, 1.2, .1), (1.0, -3.0, 3.2, 1.72, .1), (1.3, -2.9, 2.9, 1.72, .15), (2.0, -2.2, .8, 1.15, .1)], k.paint, .035, 2)
        prism('g', [(-2.4, 1.17), (2.6, 1.10), (2.5, 1.03), (-2.4, 1.09)], -1.78, -1.70, glow, .0); prism('g2', [(1.05, 1.95), (2.55, 1.42), (2.5, 1.36), (1.0, 1.88)], -1.16, -1.10, glow, 0)
        prism('v', [(-2.75, 1.45), (-2.2, 1.95), (-1.9, 1.95), (-2.45, 1.45)], -1.50, -1.36, k.dark, .02); [box(-2.35 + i * .28, -.2, 2.0, .16, 1.5, .05, k.dark, .01) for i in range(4)]
        box(2.55, 0, 1.42, .3, 1.8, .05, glow, 0, (0, 28, 0))
    if part == 'turret':
        loft('t', [(1.95, -1.7, 1.55, 1.1, .3), (2.2, -1.85, 1.65, 1.15, .3), (3.0, -.75, .15, .45, .12)], k.paint, .035, 2); prism('g', [(-1.6, 2.24), (1.35, 2.24), (1.3, 2.17), (-1.6, 2.17)], -1.17, -1.10, glow, 0); box(1.28, -.35, 2.45, .05, .5, .1, glow, 0, (0, -60, 0)); box(-.3, 0, 3.05, .4, .35, .14, k.dark, .02)
        prism('f', [(-1.9, 2.3), (-1.2, 2.3), (-1.75, 3.15), (-2.1, 3.2)], -.66, -.58, k.paint, .02)
    if part == 'barrel':
        prism('b', [(0, -.32), (3.2, -.24), (3.5, -.1), (3.5, .14), (3.1, .26), (0, .32)], -.28, .28, k.paint, .06); prism('s', [(.7, -.05), (3.3, -.03), (3.3, .05), (.7, .06)], -.31, -.27, glow, 0); cyl((3.42, 0, 0), (3.54, 0, 0), .13, k.dark)


def thunder(k, part):
    glow = emit('glow', (.10, .55, 1), 9)
    if part == 'track': return dict(x0=-2.0, x1=2.0, r=.66, wheels=5, wr=.46)
    if part == 'hull':
        loft('low', [(.72, -2.5, 2.3, 1.05, .1), (1.3, -2.75, 2.8, 1.1, .1)], k.paint); loft('up', [(1.25, -2.95, 2.9, 1.68, .25), (1.6, -2.95, 2.75, 1.68, .25), (2.15, -2.35, 1.6, 1.4, .3)], k.paint, .10)
        for i in range(3): box(-1.5 + i * 1.5, -1.76, 1.25, 1.3, .1, .62, k.paint, .06); box(-1.5 + i * 1.5, -1.83, 1.25, .8, .04, .10, glow, .01)
        for x in (-2.45, -1.95): cyl((x, -1.0, 2.0), (x, -1.0, 2.55), .2, k.dark, bevel=.04); torus((x, -1.0, 2.2), (0, 0, 1), .22, .05, glow); torus((x, -1.0, 2.4), (0, 0, 1), .22, .05, glow)
        tube([(-1.95, -1.0, 2.55), (-1.6, -1.1, 2.75), (-1.2, -1.0, 2.45)], .06, k.brass); lamp(k, 2.72, -1.1, 1.75); lamp(k, 2.72, 1, 1.75); bolts(k, [(-2.6 + i * .65, -1.72, 1.66) for i in range(9)])
    if part == 'turret':
        loft('t', [(2.1, -1.35, 1.15, 1.1, .5), (2.5, -1.65, 1.35, 1.22, .55), (3.1, -1.1, .75, .9, .45)], k.paint, .13, 4); cyl((-.45, 0, 3.0), (-.45, 0, 3.28), .5, k.dark, bevel=.05); torus((-.45, 0, 3.24), (0, 0, 1), .40, .07, glow); ball(-.45, 0, 3.36, .26, k.brass)
        cyl((.85, 0, PIVOT), (1.45, 0, PIVOT), .48, k.dark, r2=.40, bevel=.06); torus((1.44, 0, PIVOT), (1, 0, 0), .36, .05, glow); box(-1.6, -.1, 2.6, .5, 1.5, .6, k.paint, .1); [box(-1.6, -.88, 2.45 + i * .16, .36, .03, .07, glow, 0) for i in range(3)]; smoke(k, .1, -1.18, 2.6)
    if part == 'barrel':
        cyl((0, 0, 0), (1.1, 0, 0), .24, k.paint, bevel=.04); [box(2.2, 0, z, 2.5, .24, .11, k.gun, .03) for z in (-.17, .17)]; cyl((1.0, 0, 0), (3.3, 0, 0), .06, glow, bevel=0); [torus((1.25 + i * .42, 0, 0), (1, 0, 0), .27, .075, k.brass) for i in range(5)]; box(3.4, 0, 0, .22, .34, .56, k.dark, .05)


def inferno(k, part):
    hot = emit('hot', (1, .28, .03), 8)
    if part == 'track': return dict(x0=-2.1, x1=2.1, r=.68, wheels=5, wr=.48)
    if part == 'hull':
        loft('low', [(.72, -2.5, 2.4, 1.05, .1), (1.35, -2.85, 2.9, 1.1, .1)], k.paint); loft('up', [(1.3, -3.0, 3.05, 1.72, .22), (1.65, -3.0, 2.8, 1.72, .22), (2.12, -2.7, 1.7, 1.45, .25)], k.paint, .10)
        for y in (-1.15, -.45): cyl((-2.75, y, 2.42), (-1.35, y, 2.42), .34, k.brass, bevel=.12); [torus((x, y, 2.42), (1, 0, 0), .345, .035, k.dark) for x in (-2.45, -1.65)]
        tube([(-1.35, -1.15, 2.42), (-1.0, -1.2, 2.5), (-.75, -1.15, 2.3)], .07, k.dark); [box(-2.2 + i * 1.12, -1.78, 1.2, 1.04, .1, .55, k.paint, .05) for i in range(5) if i < 5]
        [box(-.6 + i * .22, -1.76, 1.5, .10, .06, .22, hot, .01) for i in range(5)]; lamp(k, 2.8, -1.1, 1.8); lamp(k, 2.8, 1, 1.8); box(3.0, 0, 1.25, .14, 2.6, .5, k.dark, .04); [box(3.1, -1.1 + i * .55, 1.25, .1, .12, .62, k.steel, .03) for i in range(5)]
    if part == 'turret':
        loft('t', [(2.1, -.95, 1.35, 1.1, .4), (2.5, -1.15, 1.65, 1.25, .45), (3.05, -.75, 1.0, .95, .4)], k.paint, .13, 4); cyl((1.1, 0, PIVOT), (1.65, 0, PIVOT), .55, k.dark, r2=.46, bevel=.07); hatch(k, -.1, -.35, 3.02, .4); [box(-.6 + i * .2, -1.24, 2.62, .09, .05, .22, hot, .01) for i in range(4)]; exhaust(k, -1.0, -.6, 2.75); exhaust(k, -1.0, .2, 2.75); antenna(k, -.7, .7, 3.0, 1.3)
    if part == 'barrel':
        cyl((0, 0, 0), (1.3, 0, 0), .29, k.paint, bevel=.05); cyl((1.2, 0, 0), (2.7, 0, 0), .21, k.gun); [torus((1.45 + i * .3, 0, 0), (1, 0, 0), .235, .04, k.dark) for i in range(4)]; cyl((2.6, 0, 0), (3.35, 0, 0), .24, k.gun, r2=.36, bevel=.05); cyl((3.3, 0, 0), (3.37, 0, 0), .27, hot, bevel=0); tube([(.2, -.1, -.34), (1.5, -.1, -.36), (2.7, -.1, -.28)], .06, k.brass)


DESIGN = {f.__name__.upper(): f for f in (ranger, titan, falcon, phantom, thunder, inferno)}
FRAMES = 4


def build(name, part, paint, phase=0.0):
    k = Kit(paint); f = DESIGN[name]
    if part == 'track':
        o = dict(w=.85); o.update(f(k, 'track')); w = o.pop('w')
        for y in (1.25, -1.25): track(k, phase=phase, w=w, y0=y, **o)
    else: f(k, part)


PPU = 34 if PREVIEW else 50


def frame(part):
    """The same boxes the game uses: 96 x 64 px with the ground 6 px above the bottom, and 52 x 16 px for the barrel."""
    if part == 'barrel': camera(2.2, 0, 5.2, 1.6, PPU, 0, 0)
    else: camera(0, 2.6, 9.6, 6.4, PPU, YAW, PITCH)


def made(fn):
    before = set(bpy.data.objects); fn(); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o not in before]


def lights(): studio(3.4, .62)


HERO = 'hero' in sys.argv
for name in ONLY or DESIGN:
    if HERO:  # the whole tank in one large picture for the menus, barrel raised by 14 degrees
        for tag, paint in (('a', (0, 0, 0)), ('b', (.5, .5, .5))):
            s = reset(64); s.view_settings.exposure = -1; lights(); build(name, 'track', (.09, .085, .075)); build(name, 'hull', paint); build(name, 'turret', paint)
            for o in made(lambda: build(name, 'barrel', paint)): o.matrix_world = Matrix.Translation((0, 0, PIVOT)) @ Matrix.Rotation(-R(14), 4, 'Y') @ o.matrix_world
            camera(.55, 2.6, 10.7, 6.4, 110, YAW, PITCH); shot(f'{OUT}/{name}-hero-{tag}.png')
        continue
    if PREVIEW:
        reset(24); lights()
        for p in ('track', 'hull', 'turret'): build(name, p, PAINT[name])
        for o in made(lambda: build(name, 'barrel', PAINT[name])): o.matrix_world = Matrix.Translation((0, 0, PIVOT)) @ Matrix.Rotation(-R(18), 4, 'Y') @ o.matrix_world
        frame('hull'); shot(f'{OUT}/{name}.png'); continue
    # Each painted part is rendered with black and with mid grey paint. The difference is what the player's colour multiplies.
    for tag, paint in (('a', (0, 0, 0)), ('b', (.5, .5, .5))):
        for part in ('hull', 'turret', 'barrel'):
            s = reset(40); s.view_settings.exposure = -1; lights()
            if part == 'barrel': build(name, 'barrel', paint)
            else:
                tr = made(lambda: build(name, 'track', paint)); hu = made(lambda: build(name, 'hull', paint)); tu = made(lambda: build(name, 'turret', paint))
                for o in tr: o.is_holdout = part == 'hull'; o.visible_camera = part == 'hull'
                for o in (tu if part == 'hull' else hu): o.visible_camera = False
            frame(part); shot(f'{OUT}/{name}-{part}-{tag}.png')
    for i in range(FRAMES):
        s = reset(40); s.view_settings.exposure = -1; lights(); build(name, 'track', (.09, .085, .075), i / FRAMES)
        for o in made(lambda: build(name, 'hull', (.2, .2, .2))): o.visible_camera = False
        frame('track'); shot(f'{OUT}/{name}-track-{i}.png')
