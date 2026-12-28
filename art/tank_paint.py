"""The six battle tanks as painted 2D side views. Usage: python tank_paint.py WORK DEST [TYPE,...]   (needs node with playwright on NODE_PATH)

On an upright phone a tank is about 200 real pixels wide, so one screen pixel is about two picture pixels here. Rules that follow from it:
nothing thinner than 4 px, no more than a dozen details per tank, three clear values (light top, mid side, dark under), and a
contour in a dark tone of the paint itself. 5 px per game px; ground line y=290, barrel axis at (240, 170).

Every part is drawn twice, with black and with grey paint: art.ts multiplies the difference by the player's colour."""
import sys, os, math, random, subprocess
import numpy as np
from PIL import Image

GREY = .25
def enc(v): v = min(1., max(0., v)); return v * 12.92 if v <= .0031308 else 1.055 * v ** (1 / 2.4) - .055
def dec(h): return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))]
P = 'paint'; STEEL = '7d8087'; GUN = '4b4f57'; DARK = '24262b'; CREAM = 'f1e6c8'; YEL = 'ffb81f'; ORA = 'ff7a1a'; RED = 'c8281c'; CYA = '38dcff'; VIO = 'b45cff'; COP = 'c8743a'; CAN = '9a8455'
L = (-.42, -.907)


class Pic:
    def __init__(s, w, h, grey, id='i'): s.id = id; s.w, s.h, s.g, s.o, s.d, s.n = w, h, grey, [], [], 0; s.r = random.Random(7)
    # colour: f scales the light on it, add is light that does not take the colour of the paint (sky and sun on the surface)
    def c(s, m, f=1., add=0.):
        if m == P: v = [s.g * .74 * f * t for t in ((1.03, 1., .93) if f > 1 else (.92, .97, 1.12))]
        else: v = [q * f for q in dec(m)]
        return '#' + ''.join('%02x' % round(255 * enc(q + add * t)) for q, t in zip(v, (1.06, 1., .88)))
    def uid(s): s.n += 1; return f'{s.id}{s.n}'
    def raw(s, x): s.o.append(x)
    def grad(s, a, b, stops):
        i = s.uid(); s.d.append(f'<linearGradient id="{i}" gradientUnits="userSpaceOnUse" x1="{a[0]}" y1="{a[1]}" x2="{b[0]}" y2="{b[1]}">' + ''.join(f'<stop offset="{o}" stop-color="{c}"' + (f' stop-opacity="{q[0]}"' if q else '') + '/>' for o, c, *q in stops) + '</linearGradient>'); return f'url(#{i})'
    def poly(s, p, fill, stroke=None, w=0, op=1, clip=None, close=True):
        s.raw(f'<path d="M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + ('Z' if close else '') + f'" fill="{fill}"' + (f' stroke="{stroke}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"' if stroke else '') + (f' opacity="{op}"' if op != 1 else '') + (f' clip-path="url(#{clip})"' if clip else '') + '/>')
    def line(s, p, stroke, w, op=1, clip=None): s.poly(p, 'none', stroke, w, op, clip, False)
    def clip(s, p): i = s.uid(); s.d.append(f'<clipPath id="{i}"><path d="M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in p) + 'Z"/></clipPath>'); return i
    def circ(s, x, y, r, fill, stroke=None, w=0, op=1): s.raw(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}"' + (f' stroke="{stroke}" stroke-width="{w}"' if stroke else '') + (f' opacity="{op}"' if op != 1 else '') + '/>')

    def plate(s, p, m=P, f=1., b=5, out=3.8, top=1.2, low=.66, brush=True, add=0., wear=True):
        """One armour plate: contour, a body that darkens downwards, and a bevel whose every side is lit by its own direction."""
        n = len(p); area = sum(p[i][0] * p[(i + 1) % n][1] - p[(i + 1) % n][0] * p[i][1] for i in range(n)); p = p if area > 0 else p[::-1]
        ys = [q[1] for q in p]; xs = [q[0] for q in p]; y0, y1 = min(ys), max(ys); E = []
        if out: s.poly(p, s.c(m, .10, .002), s.c(m, .10, .002), out * 2)
        s.poly(p, s.grad((0, y0), (0, y1), [(0, s.c(m, f * top, add + .010)), (.45, s.c(m, f, add + .004)), (1, s.c(m, f * low, add))]))
        k = s.clip(p)
        if brush and (max(xs) - min(xs)) * (y1 - y0) > 1500:  # broad brush marks: the surface looks painted, not filled
            for _ in range(int((max(xs) - min(xs)) / 26) + 1):
                x = s.r.uniform(min(xs), max(xs)); y = s.r.uniform(y0, y1); l = s.r.uniform(16, 44); lit = s.r.random() < .55
                s.line([(x, y), (x + l, y - l * .22)], '#fff' if lit else '#000', s.r.uniform(5, 11), .07 if lit else .10, k)
        for i in range(n):
            a, c = p[i], p[(i + 1) % n]; d = math.hypot(c[0] - a[0], c[1] - a[1]) or 1; E.append(((c[1] - a[1]) / d, -(c[0] - a[0]) / d))
        q = []
        for i in range(n):  # mitred inset
            n0, n1 = E[i - 1], E[i]; det = n0[0] * n1[1] - n0[1] * n1[0]; d0 = n0[0] * p[i][0] + n0[1] * p[i][1] - b; d1 = n1[0] * p[i][0] + n1[1] * p[i][1] - b
            q.append((p[i][0] - n0[0] * b, p[i][1] - n0[1] * b) if abs(det) < .12 else ((d0 * n1[1] - d1 * n0[1]) / det, (n0[0] * d1 - n1[0] * d0) / det))
        for i in range(n):
            j = (i + 1) % n; k2 = E[i][0] * L[0] + E[i][1] * L[1]; g = f * (1 + 1.55 * k2 if k2 > 0 else 1 + .68 * k2)
            s.poly([p[i], p[j], q[j], q[i]], s.c(m, g, add + (.085 * k2 * k2 if k2 > 0 else 0)), clip=k)
        if wear and m == P:  # paint rubbed off along the upper edges, in a few short bright strokes
            for i in range(n):
                a, c = p[i], p[(i + 1) % n]; d = math.hypot(c[0] - a[0], c[1] - a[1])
                if E[i][1] < -.6 and d > 40:
                    for _ in range(int(d / 45)): t = s.r.uniform(.05, .9); w = s.r.uniform(6, 15) / d; s.line([(a[0] + (c[0] - a[0]) * v, a[1] + (c[1] - a[1]) * v + 2.4) for v in (t, t + w)], s.c('d8d2c4', .9), 3.2, .85, k)
        return k
    def facet(s, p, f, k=None, edge=0):
        """A plane inside a plate: one clean value, with a lit fold on its upper side if wanted."""
        y0, y1 = min(q[1] for q in p), max(q[1] for q in p); s.poly(p, s.grad((0, y0), (0, y1), [(0, s.c(P, f * 1.12, .02 if f > 1.2 else .004)), (1, s.c(P, f * .84, .008 if f > 1.2 else 0))]), clip=k)
        if f > 1.9: s.line([p[0], p[1]], s.c(P, f * 1.5, .16), 6, clip=k)
        if edge: s.line([p[0], p[1]], s.c(P, f * 1.9 + .3, .05), edge, clip=k)
    def seam(s, p, w=3.4): s.line([(x + 1.4, y + 1.8) for x, y in p], s.c(P, 1.7, .03), w * .8, .7); s.line(p, s.c(P, .14), w)
    def dust(s, p, y0, y1, op=.5):
        """Dry mud thrown up by the tracks: a wash that thickens downwards and a few clots."""
        k = s.clip(p); xs = [q[0] for q in p]; s.poly(p, s.grad((0, y0), (0, y1), [(0, '#8d7452', 0), (.55, '#8d7452', op * .45), (1, '#7a6245', op)]))
        for _ in range(int((max(xs) - min(xs)) / 13)): x = s.r.uniform(min(xs), max(xs)); y = y1 - s.r.random() ** 2 * (y1 - y0) * .8; w = s.r.uniform(3, 8); s.poly([(x - w, y), (x - w * .3, y - w * .55), (x + w * .6, y - w * .4), (x + w, y + w * .2), (x, y + w * .5)], '#a58c66' if s.r.random() < .4 else '#5f4b35', op=.6, clip=k)
    def mg(s, x, y, l=52):  # roof machine gun, held level
        s.poly([(x - 4, y), (x + 8, y), (x + 6, y + 16), (x - 2, y + 16)], s.c(GUN, .6), s.c(GUN, .1), 5); s.poly([(x - 18, y - 6), (x + 14, y - 6), (x + 14, y + 5), (x - 18, y + 5)], s.c(GUN, .9), s.c(GUN, .1), 5); s.line([(x - 17, y - 4), (x + 13, y - 4)], s.c(GUN, 3., .05), 3); s.line([(x + 14, y - 1), (x + l, y - 1)], s.c(GUN, .1), 8.5); s.line([(x + 14, y - 1.5), (x + l, y - 1.5)], s.c(GUN, 1.9, .03), 4)

    def tube(s, x0, x1, y, r0, r1=None, m=GUN, f=1., out=3.8):
        """A round part lying along x: hard light band high up, dark belly, thin bounce light at the bottom."""
        r1 = r0 if r1 is None else r1; p = [(x0, y - r0), (x1, y - r1), (x1, y + r1), (x0, y + r0)]; R = max(r0, r1)
        if out: s.poly(p, s.c(m, .10, .002), s.c(m, .10, .002), out * 2)
        G = [(0, 1.0, .01), (.10, 1.9, .07), (.20, 2.7, .17), (.32, 2.1, .08), (.38, 1.25, .01), (.5, .95, 0), (.74, .42, 0), (.9, .30, 0), (1, .60, .008)]
        s.poly(p, s.grad((0, y - R), (0, y + R), [(o, s.c(m, f * v, a)) for o, v, a in G])); return p
    def post(s, x, y0, y1, r, m, f=1., out=4):
        p = [(x - r, y0), (x + r, y0), (x + r, y1), (x - r, y1)]
        if out: s.poly(p, s.c(m, .1), s.c(m, .1), out * 2)
        s.poly(p, s.grad((x - r, 0), (x + r, 0), [(0, s.c(m, f * .9)), (.28, s.c(m, f * 2.1, .10)), (.5, s.c(m, f)), (1, s.c(m, f * .3))]))
    def ball(s, x, y, r, m, f=1., out=4):
        if out: s.circ(x, y, r + out, s.c(m, .1))
        i = s.uid(); s.d.append(f'<radialGradient id="{i}" gradientUnits="userSpaceOnUse" cx="{x - r * .35}" cy="{y - r * .45}" r="{r * 1.5}"><stop offset="0" stop-color="{s.c(m, f * 2.2, .16)}"/><stop offset=".35" stop-color="{s.c(m, f * 1.2, .01)}"/><stop offset="1" stop-color="{s.c(m, f * .28)}"/></radialGradient>'); s.circ(x, y, r, f'url(#{i})')
    def bolt(s, x, y, m=P, r=3.6, f=1.): s.circ(x, y + 1.6, r + 1.2, s.c(m, f * .16)); s.circ(x, y, r, s.c(m, f * 1.9, .05))
    def slot(s, x, y, w, h, n=3):  # engine louvres
        for i in range(n): s.poly([(x + i * 11, y), (x + i * 11 + 6, y), (x + i * 11 + 6 - 3, y + h), (x + i * 11 - 3, y + h)], '#0c0d10')
    def lamp(s, x, y, m='fff0c0', r=7): s.circ(x, y, r + 4, s.c(GUN, .3)); s.circ(x, y, r, s.c(m, .9)); s.circ(x - r * .3, y - r * .3, r * .5, '#fff')
    def glow(s, p, m, w=6): s.line(p, s.c(m, .16), w + 5); s.line(p, s.c(m, 1.), w); s.line(p, s.c(m, 1.2, .5), w * .36)
    def num(s, t, x, y, h=27, m=CREAM, skew=0):  # block digits: 5 px strokes stay whole on the phone
        G = {'0': [[(0, 0), (1, 0), (1, 2), (0, 2), (0, 0), (.5, 0)]], '1': [[(.1, .3), (.6, 0), (.6, 2)]], '2': [[(0, 0), (1, 0), (1, 1), (0, 1), (0, 2), (1, 2)]], '3': [[(0, 0), (1, 0), (1, 2), (0, 2)], [(.25, 1), (1, 1)]], '5': [[(1, 0), (0, 0), (0, 1), (1, 1), (1, 2), (0, 2)]], '7': [[(0, 0), (1, 0), (.45, 2)]], '9': [[(1, 1), (0, 1), (0, 0), (1, 0), (1, 2), (0, 2)]]}
        w = h * .56
        for c, b0 in ((s.c(P, .13), 11), (s.c(m, .95), 5.6)):
          for i, ch in enumerate(t):
            for g in G[ch]: s.raw('<path d="M' + 'L'.join(f'{x + i * (w + 9) + a * w + (2 - b) * skew:.1f} {y + b * h / 2:.1f}' for a, b in g) + f'" fill="none" stroke="{c}" stroke-width="{b0}" stroke-linejoin="miter"/>')
    def shade(s, p, op=.45): s.poly(p, '#05060a', op=op)
    def chips(s, pts):  # bare steel where the paint has been knocked off
        for x, y, w in pts: s.poly([(x, y), (x + w * .5, y - 2.5), (x + w, y), (x + w * .7, y + 4), (x + w * .2, y + 3)], s.c('b9b6ae', 1.)); s.line([(x + w * .2, y + 5), (x + w * .75, y + 5.6)], '#000', 2, .4)
    def svg(s): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{s.w}" height="{s.h}" viewBox="0 0 {s.w} {s.h}"><defs>{"".join(s.d)}</defs>{"".join(s.o)}</svg>'


# ------------------------------------------------------------------ running gear (no paint). One link is 22 px and passes in four frames
LINK = 22
def track(s, wheels, r, ends, fr, disc='8b8a88', rolls=()):
    """wheels: x of the road wheels; ends: (x, y, r) of drive and idler wheel. A wheel with n holes turns exactly one hole per link."""
    T = 12; circles = [(x, 290 - T - r, r) for x in wheels] + list(ends); pts = [(x + (q + T / 2) * math.cos(a), y + (q + T / 2) * math.sin(a)) for x, y, q in circles for a in np.linspace(0, 2 * math.pi, 180, endpoint=False)]
    pts = sorted(set(pts)); cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    def half(q):
        h = []
        for p in q:
            while len(h) > 1 and cr(h[-2], h[-1], p) <= 0: h.pop()
            h.append(p)
        return h[:-1]
    H = half(pts) + half(pts[::-1]); H.append(H[0]); H = np.array(H); d = np.r_[0, np.cumsum(np.hypot(*np.diff(H, axis=0).T))]; at = lambda t: (np.interp(t % d[-1], d, H[:, 0]), np.interp(t % d[-1], d, H[:, 1]))
    s.poly(H[:-1], '#0b0b0e', '#0b0b0e', T + 8)
    n = round(d[-1] / LINK); q = d[-1] / n; sg = 1 if at(5)[0] > at(0)[0] or at(5)[1] < at(0)[1] else 1
    for i in range(n):
        t = (i + fr / 4 * sg) * q; a, b = np.array(at(t)), np.array(at(t + q - 6)); u = b - a; l = np.hypot(*u); u /= l; m = np.array([u[1], -u[0]])  # m points outwards
        if m @ ((a + b) / 2 - H.mean(0)) < 0: m = -m
        up = -m[1]; f = 1.5 if up > .4 else 1.05 if m[0] < -.3 else .72 if up > -.6 else .8
        s.poly([a - m * 5, b - m * 5, b + m * 4, a + m * 4], s.c('77706a', f)); mid = (a + b) / 2
        s.poly([mid - u * 5 + m * 3, mid + u * 5 + m * 3, mid + u * 4 + m * 7.5, mid - u * 4 + m * 7.5], s.c('77706a', f * 1.35, .01))
        s.line([a - m * 4, b - m * 4], s.c('c2b8a8', 1.0), 2.6, .8)
    def wheel(x, y, r, holes, teeth=False):
        a0 = fr / 4 * 2 * math.pi / holes; s.circ(x, y, r + 1, '#0b0b0e'); s.circ(x, y, r - 1, s.c('3c3c43', 1.)); s.raw(f'<path d="M{x - r * .78:.1f} {y - r * .42:.1f}A{r * .89:.1f} {r * .89:.1f} 0 0 1 {x + r * .5:.1f} {y - r * .73:.1f}" fill="none" stroke="{s.c("85858c", 1.)}" stroke-width="3.6" stroke-linecap="round"/>')
        q = r * .72; s.circ(x, y, q + 2.5, '#0d0d10'); s.circ(x, y, q, s.grad((x - q * .5, y - q), (x + q * .4, y + q), [(0, s.c(disc, 1.9, .05)), (.45, s.c(disc, 1.25)), (1, s.c(disc, .55))]))
        for i in range(holes): a = a0 + i * 2 * math.pi / holes; s.circ(x + q * .66 * math.cos(a), y + q * .66 * math.sin(a), max(2.7, q * .16), '#1c1c21')
        s.circ(x, y, q - 1, 'none', s.grad((x - q * .5, y - q), (x + q * .5, y + q), [(0, s.c(disc, 3.2, .16)), (.5, s.c(disc, 2.)), (1, s.c(disc, .8))]), 3.2)
        s.circ(x, y, q * .36, '#17171b'); s.circ(x - .6, y - .8, q * .27, s.c(disc, 2.0, .08))
    for x, y, q in ends: wheel(x, y, q, 6)
    for x, y in rolls: s.circ(x, y, 9, '#0b0b0e'); s.circ(x, y, 6, s.c(disc, .8))
    n = round(2 * math.pi * r / LINK)
    for x in wheels: wheel(x, 290 - T - r, r, n)


def skirt(s, x0, x1, y0, y1, n, f=.92, cut=9, m=P):
    """Side armour in a few big plates with a dark gap between them."""
    w = (x1 - x0) / n; s.shade([(x0 + 2, y1), (x1 - 2, y1), (x1 - 8, y1 + 13), (x0 + 8, y1 + 13)], .55)
    for i in range(n): a, b = x0 + i * w + 1.2, x0 + (i + 1) * w - 1.2; s.plate([(a, y0), (b, y0), (b, y1 - cut), (b - cut, y1), (a + cut, y1), (a, y1 - cut)], m, f, 4, 3.4)
    s.dust([(x0, y0), (x1, y0), (x1, y1 - 2), (x0, y1 - 2)], y0 + 4, y1)
    return w


# ------------------------------------------------------------------ the tanks: track, hull, turret, barrel
def deck(s, side, top, k=1.75):
    """The hull above the tracks: a dark flank and a light sloping deck."""
    s.plate(side, P, .55, 4); s.plate(top, P, k, 5, top=1.35, low=.62)

def ranger(part, s, fr=0):
    if part == 'track': track(s, [128, 180, 232, 284, 336], 24.5, [(84, 238, 17), (390, 238, 17)], fr)
    if part == 'hull':
        deck(s, [(64, 206), (340, 206), (416, 220), (398, 240), (78, 240), (62, 224)], [(72, 191), (322, 191), (418, 216), (412, 223), (64, 218), (62, 204)])
        s.slot(92, 196, 6, 12, 5); s.seam([(166, 193), (164, 216)]); s.seam([(334, 196), (322, 217)])
        k = s.clip([(78, 217), (366, 217), (366, 243), (78, 243)]); skirt(s, 78, 366, 217, 243, 4, .84, 8)
        for q in ([(96, 217), (142, 217), (124, 243), (86, 243)], [(206, 217), (258, 217), (274, 243), (226, 243)], [(318, 217), (352, 217), (362, 243), (330, 243)]): s.poly(q, s.c(P, .32), op=.8, clip=k)
        s.lamp(392, 226, r=6); s.tube(50, 78, 210, 8, m=GUN); s.poly([(50, 204), (55, 204), (55, 216), (50, 216)], '#08080a')
    if part == 'turret':
        s.shade([(160, 193), (326, 193), (308, 201), (172, 201)], .65)
        s.tube(106, 150, 143, 11, m=CAN); s.line([(119, 132), (119, 155)], s.c(CAN, .2), 5); s.line([(138, 132), (138, 155)], s.c(CAN, .2), 5); s.line([(108, 140), (148, 140)], s.c(CAN, 2.1), 3, .8)
        s.plate([(100, 155), (160, 153), (160, 182), (114, 182)], P, .5, 4); [s.line([(x, 158), (x + 2, 180)], s.c(P, .12), 4) for x in (116, 131, 146)]
        s.line([(150, 128), (134, 62)], '#17181b', 5.6); s.line([(150, 128), (134, 62)], s.c(STEEL, 2.2, .03), 2.2)
        s.mg(232, 100); s.plate([(206, 125), (211, 114), (258, 114), (264, 125)], P, 1.2, 4); s.poly([(238, 117), (252, 117), (252, 123), (238, 123)], '#10242c')
        k = s.plate([(158, 125), (272, 125), (334, 163), (328, 174), (300, 193), (176, 193), (150, 178), (146, 150)], P, 1., 4)
        s.facet([(158, 125), (272, 125), (290, 136), (152, 136)], 2.3, k); s.facet([(146, 176), (332, 170), (300, 194), (170, 194)], .42, k); s.facet([(272, 125), (336, 163), (330, 173), (290, 172), (278, 134)], 1.45, k, 0)
        s.poly([(170, 136), (214, 136), (200, 158), (218, 176), (176, 178), (184, 156)], s.c(P, .34), op=.85, clip=k); s.poly([(254, 136), (280, 136), (286, 172), (246, 174), (262, 154)], s.c(P, .34), op=.85, clip=k); s.seam([(279, 135), (289, 172), (276, 192)])
        s.num('07', 203, 143, 26)
    if part == 'barrel':
        s.plate([(20, 38), (58, 33), (74, 32), (92, 40), (92, 61), (74, 68), (58, 67), (20, 62)], P, .85, 5); s.tube(88, 196, 50, 11, 10.5, P, 1.); s.tube(122, 154, 50, 15, m=P, f=1.1); s.tube(188, 220, 50, 16.5, m=GUN, f=1.1); [s.poly([(x, 38), (x + 5, 38), (x + 5, 62), (x, 62)], '#08080a') for x in (195, 207)]

def titan(part, s, fr=0):
    if part == 'track': track(s, [112, 156, 200, 244, 288, 332], 21, [(76, 236, 18), (376, 236, 18)], fr)
    if part == 'hull':
        for x in (72, 96): s.post(x, 158, 200, 9, GUN); s.poly([(x - 6, 157), (x + 6, 157), (x + 3, 165), (x - 3, 165)], '#050507')
        deck(s, [(56, 204), (340, 204), (396, 216), (396, 244), (68, 244), (54, 226)], [(60, 186), (334, 186), (394, 208), (392, 217), (54, 214), (54, 196)])
        w = skirt(s, 66, 370, 212, 250, 4, .78, 10)
        for i in range(4): s.bolt(80 + i * w, 222); s.bolt(52 + (i + 1) * w, 222)
        s.plate([(376, 222), (398, 222), (398, 238), (376, 238)], GUN, .8, 3); q = [(396, 208), (412, 194), (432, 198), (420, 226), (421, 254), (436, 284), (404, 284), (394, 256)]; s.plate(q, GUN, 1.5, 5); s.line([(414, 200), (408, 226), (410, 256)], s.c(GUN, 4., .05), 4, .8)
        q = [(396, 262), (424, 262), (436, 284), (404, 284)]; s.poly(q, s.c(YEL, .8)); k = s.clip(q)
        for i in range(4): s.poly([(388 + i * 17, 286), (397 + i * 17, 286), (411 + i * 17, 260), (402 + i * 17, 260)], '#15130f', clip=k)
        s.lamp(372, 203, r=6)
    if part == 'turret':
        s.shade([(138, 188), (330, 188), (314, 197), (150, 197)], .65)
        s.plate([(108, 132), (146, 124), (146, 178), (118, 178)], P, .5, 4); [s.line([(112, y), (144, y - 2)], s.c(P, .1), 4) for y in (146, 160)]
        s.mg(226, 74, 60); s.plate([(178, 100), (186, 86), (240, 86), (248, 100)], P, 1.2, 4); s.poly([(216, 89), (234, 89), (234, 96), (216, 96)], '#10242c')
        k = s.plate([(162, 100), (276, 100), (330, 134), (330, 172), (308, 188), (152, 188), (136, 172), (140, 122)], P, .9, 5); s.facet([(162, 100), (276, 100), (302, 116), (150, 116)], 2.2, k); s.facet([(136, 176), (332, 170), (308, 190), (150, 190)], .4, k); s.facet([(290, 116), (332, 134), (332, 170), (306, 174), (302, 124)], 1.35, k)
        for i in range(3): x = 147 + i * 51; s.plate([(x, 122), (x + 47, 122), (x + 47, 172), (x + 38, 180), (x + 9, 180), (x, 172)], P, .98, 5, 3.2); s.bolt(x + 10, 132); s.bolt(x + 37, 132)
        s.num('03', 203, 142, 25)
    if part == 'barrel': s.plate([(20, 36), (56, 34), (72, 24), (88, 24), (104, 32), (104, 68), (88, 75), (72, 75), (56, 66), (20, 64)], P, .8, 6); s.tube(98, 170, 50, 18, m=GUN, f=1.2); s.tube(112, 126, 50, 22, m=GUN, f=1.); s.tube(160, 204, 50, 26, 27, m=GUN, f=1.15); [s.poly([(x, 30), (x + 7, 30), (x + 7, 70), (x, 70)], '#08080a') for x in (170, 185)]

def falcon(part, s, fr=0):
    if part == 'track': track(s, [128, 200, 272, 344], 31.5, [(80, 240, 14), (396, 240, 13)], fr, '9a9792')
    if part == 'hull':
        s.tube(46, 84, 203, 13, 15, GUN, 1.1); s.poly([(43, 192), (50, 191), (50, 215), (43, 214)], s.c(ORA, 1.), '#1a0f0a', 4); s.poly([(44, 198), (50, 198), (50, 208), (44, 208)], s.c('ffe9a0', 1.))
        s.plate([(74, 206), (330, 206), (434, 224), (386, 236), (90, 234), (72, 220)], P, .42, 4)
        k = s.plate([(84, 193), (300, 193), (436, 222), (412, 228), (78, 220), (68, 208)], P, 1., 4); s.facet([(84, 193), (300, 193), (436, 222), (300, 205), (70, 205)], 2., k)
        s.poly([(66, 209), (296, 209), (420, 223), (400, 229), (290, 217), (66, 215)], s.c(CREAM, .8), clip=k); s.dust([(74, 218), (400, 228), (386, 236), (90, 234)], 214, 238, .4)
        s.slot(104, 196, 6, 8, 5); s.seam([(300, 195), (286, 206)]); s.lamp(398, 224, r=5)
    if part == 'turret':
        s.shade([(160, 189), (330, 189), (306, 196), (172, 196)], .65)
        k = s.plate([(78, 108), (112, 106), (150, 166), (150, 187), (114, 187)], P, .85, 5); s.poly([(76, 104), (112, 104), (121, 120), (83, 124)], s.c(RED, 1.1), clip=k); s.line([(83, 111), (109, 110)], s.c(RED, 3., .1), 4); s.seam([(100, 150), (138, 148)])
        s.plate([(204, 149), (216, 135), (248, 135), (264, 149)], '24505f', 1.5, 4); s.line([(219, 140), (244, 140)], '#d8f6ff', 3.4, .8)
        k = s.plate([(176, 148), (262, 148), (346, 178), (322, 189), (166, 189), (142, 174)], P, 1., 4); s.facet([(176, 148), (262, 148), (346, 178), (262, 164), (156, 164)], 2.1, k); s.facet([(142, 180), (350, 180), (322, 191), (160, 191)], .42, k)
        s.poly([(148, 169), (300, 169), (330, 176), (330, 180), (148, 177)], s.c(CREAM, .8), clip=k); s.seam([(262, 150), (268, 187)]); s.line([(166, 150), (150, 92)], '#17181b', 5.6); s.line([(166, 150), (150, 92)], s.c(STEEL, 2.2, .03), 2.2)
    if part == 'barrel':
        s.plate([(20, 36), (88, 38), (108, 44), (108, 57), (88, 63), (20, 65)], P, .95, 4); s.tube(104, 224, 50, 7.5, m=GUN, f=1.45)
        for x in (112, 127, 142, 157): s.tube(x, x + 8, 50, 11.5, m=GUN, f=1.25, out=2.6)
        s.tube(214, 246, 50, 12.5, m=GUN, f=1.15); [s.poly([(x, 40), (x + 5, 40), (x + 5, 60), (x, 60)], '#08080a') for x in (221, 233)]

def phantom(part, s, fr=0):
    if part == 'track': track(s, [126, 178, 230, 282, 334], 24.5, [(84, 242, 15), (386, 242, 15)], fr, '7a7788')
    if part == 'hull':
        k = s.plate([(54, 212), (440, 222), (392, 246), (330, 252), (112, 252), (72, 240)], P, .55, 4, low=.6)
        for x in (96, 170, 244, 318): s.facet([(x, 214), (x + 52, 216), (x + 36, 254), (x + 14, 254)], .92, k)
        k = s.plate([(100, 187), (286, 187), (442, 220), (52, 212)], P, 1.2, 4); s.facet([(100, 187), (286, 187), (330, 196), (170, 204), (76, 200)], 2.5, k); s.facet([(286, 187), (442, 220), (300, 214)], 1.8, k)
        s.glow([(62, 218), (424, 227)], VIO, 5.6); s.poly([(382, 233), (412, 232), (396, 242), (376, 243)], s.c('f4eaff', 1.), s.c(P, .1), 3); s.slot(116, 192, 6, 8, 3)
    if part == 'turret':
        s.shade([(130, 185), (340, 185), (316, 192), (144, 192)], .65)
        for x, h, f in ((84, 100, .55), (122, 108, .85)): k = s.plate([(x, h), (x + 20, h + 4), (x + 62, 162), (x + 56, 184), (x + 30, 184)], P, f, 4); s.facet([(x, h), (x + 20, h + 4), (x + 62, 162), (x + 44, 160)], f * 1.9, k)
        k = s.plate([(198, 130), (258, 130), (356, 177), (326, 187), (134, 187), (120, 176)], P, .5, 4); s.facet([(198, 130), (258, 130), (240, 158), (120, 176)], 1.15, k); s.facet([(198, 130), (258, 130), (254, 138), (184, 140)], 2.6, k); s.facet([(258, 130), (356, 177), (240, 158)], 1.7, k)
        s.glow([(216, 173), (326, 177)], VIO, 5.4); s.plate([(210, 131), (220, 120), (244, 120), (254, 131)], '3a2f55', 1.5, 3, 3); s.poly([(162, 172), (186, 166), (186, 176), (166, 180)], s.c(VIO, .9, .1), s.c(P, .1), 4)
    if part == 'barrel':
        s.plate([(20, 38), (66, 34), (84, 34), (96, 42), (96, 58), (84, 66), (66, 64), (20, 60)], P, .8, 5); s.tube(90, 210, 50, 5, m=VIO, f=1.4, out=2.6); s.line([(92, 49), (208, 49)], '#f6e8ff', 3)
        s.plate([(84, 31), (194, 31), (224, 42), (84, 43)], P, 1.5, 4, 3.4); s.plate([(84, 57), (224, 58), (194, 69), (84, 69)], P, .5, 4, 3.4)

def thunder(part, s, fr=0):
    if part == 'track': track(s, [128, 180, 232, 284, 336], 24.5, [(84, 238, 17), (390, 238, 17)], fr, '8b94a0')
    if part == 'hull':
        deck(s, [(62, 206), (344, 206), (414, 222), (396, 242), (78, 242), (60, 224)], [(70, 190), (330, 190), (414, 216), (408, 223), (60, 218), (60, 202)])
        s.seam([(332, 194), (320, 216)]); skirt(s, 78, 368, 216, 244, 3, .8)
        for x in (92, 189): s.poly([(x, 222), (x + 54, 222), (x + 54, 236), (x, 236)], '#07111c', '#07111c', 5); [(s.poly([(x + 1 + i * 18, 223), (x + 15 + i * 18, 223), (x + 15 + i * 18, 235), (x + 1 + i * 18, 235)], s.c(CYA, .62, .0)), s.line([(x + 2 + i * 18, 225), (x + 14 + i * 18, 225)], '#d6fbff', 3)) for i in range(3)]
        s.poly([(340, 218), (300, 218), (290, 243), (326, 243)], s.c(YEL, .82), op=.95); s.poly([(328, 218), (318, 218), (306, 243), (316, 243)], '#15130f'); s.lamp(390, 225, 'bff2ff', 6)
    if part == 'turret':
        s.shade([(152, 189), (328, 189), (308, 197), (166, 197)], .65)
        s.plate([(92, 168), (158, 164), (158, 188), (100, 188)], GUN, 1.1, 4); s.post(122, 98, 168, 13, DARK, 1.4, 3)
        for i, y in enumerate((158, 144, 130)): s.tube(100 + i * 2, 144 - i * 2, y, 6, m=COP, f=1.25, out=2.8)
        s.poly([(107, 109), (137, 109), (137, 121), (107, 121)], s.c(CYA, .75), '#07202e', 5); s.line([(109, 113), (135, 113)], '#e4fdff', 4); s.tube(94, 150, 99, 9, m=STEEL, f=1.1); s.tube(108, 136, 86, 5, m=STEEL, f=.8, out=3)
        s.line([(148, 154), (176, 158)], '#0a0a0d', 9); s.line([(148, 152), (176, 156)], s.c('4a4d55', 1.5), 3.4)
        s.plate([(214, 131), (221, 118), (262, 118), (270, 131)], P, 1.2, 4); s.poly([(242, 122), (257, 122), (257, 128), (242, 128)], '#10242c')
        k = s.plate([(182, 131), (270, 131), (328, 162), (322, 176), (302, 189), (174, 189), (150, 174), (154, 152)], P, 1., 4); s.facet([(182, 131), (270, 131), (290, 142), (170, 142)], 2.3, k); s.facet([(148, 178), (330, 172), (302, 191), (170, 191)], .42, k); s.facet([(272, 131), (330, 162), (322, 173), (290, 174), (278, 140)], 1.45, k); s.seam([(279, 142), (289, 173), (278, 188)])
        s.poly([(240, 144), (208, 166), (226, 166), (214, 186), (256, 160), (236, 160), (252, 144)], s.c(YEL, .95), s.c(P, .1), 3.4); s.num('5', 176, 147, 25)
    if part == 'barrel':
        s.plate([(20, 38), (58, 32), (76, 30), (92, 38), (92, 62), (76, 69), (58, 67), (20, 62)], P, .85, 5); s.tube(88, 212, 50, 8.5, m=CYA, f=.55, out=3.8); s.line([(92, 48), (212, 48)], '#dffcff', 3.6)
        for x in (97, 122, 147, 172): s.tube(x, x + 13, 50, 16.5, m=GUN if x in (122, 172) else COP, f=1.25, out=3)
        s.plate([(194, 29), (226, 35), (228, 43), (194, 42)], STEEL, 1.2, 3, 3.4); s.plate([(194, 58), (228, 57), (226, 65), (194, 71)], STEEL, .5, 3, 3.4)

def inferno(part, s, fr=0):
    if part == 'track': track(s, [128, 180, 232, 284, 336], 24.5, [(84, 238, 17), (390, 238, 17)], fr, '8d8279')
    if part == 'hull':
        deck(s, [(62, 206), (346, 206), (412, 216), (404, 244), (78, 244), (60, 224)], [(70, 190), (336, 190), (412, 211), (408, 220), (60, 218), (60, 202)])
        skirt(s, 78, 370, 216, 244, 3, .8); k = s.clip([(60, 191), (336, 191), (410, 212), (404, 242), (370, 242), (86, 242)])
        for m, e, g in (('8e1c08', -5, 1.), (ORA, 2, .85), (YEL, 9, .9)): s.poly([(414, 204 + e), (344, 204 + e), (268 + e * 3, 209 + e * .5), (316, 215 + e * .45), (232 + e * 4, 226 + e * .2), (304, 230), (254 + e * 4, 241 - e * .3), (330, 243 - e * .5), (372, 250 - e), (414, 246 - e)], s.c(m, g), clip=k)
        s.seam([(273, 219), (273, 240)], 3)
        for i in range(3): s.poly([(396, 224 + i * 9), (416, 224 + i * 9), (416, 229 + i * 9), (396, 229 + i * 9)], s.c(STEEL, 1.5 - i * .3), '#101013', 4)
        s.lamp(388, 211, r=6)
    if part == 'turret':
        s.shade([(152, 189), (326, 189), (306, 197), (166, 197)], .65)
        s.plate([(82, 180), (160, 180), (160, 190), (88, 190)], GUN, .8, 3)
        for y in (167, 137):
            s.ball(80, y, 14, RED, .75, 3.8); s.tube(80, 150, y, 14, m=RED, f=.95); s.ball(81, y, 13.4, RED, .75, 0)
            for x in (97, 131): s.poly([(x - 3, y - 15), (x + 3, y - 15), (x + 3, y + 15), (x - 3, y + 15)], s.grad((0, y - 15), (0, y + 15), [(0, s.c(GUN, 1.)), (.25, s.c(GUN, 3.2, .05)), (1, s.c(GUN, .3))]))
        s.poly([(106, 158), (122, 158), (122, 174), (106, 174)], s.c(YEL, .85)); s.poly([(114, 161), (120, 171), (108, 171)], '#1a1408')
        s.line([(150, 137), (170, 142), (176, 156)], '#0d0a08', 9); s.line([(150, 136), (170, 141), (176, 155)], s.c(COP, 1.7), 4)
        s.mg(226, 100, 44); s.plate([(196, 126), (203, 114), (246, 114), (254, 126)], P, 1.2, 4)
        k = s.plate([(174, 126), (268, 126), (324, 160), (320, 176), (300, 189), (176, 189), (154, 174), (156, 146)], P, 1., 4); s.facet([(174, 126), (268, 126), (286, 137), (164, 137)], 2.3, k); s.facet([(150, 178), (326, 172), (300, 191), (172, 191)], .42, k); s.facet([(270, 126), (326, 160), (320, 173), (290, 174), (278, 136)], 1.45, k)
        s.num('13', 172, 144, 25)
        for i in range(3): s.poly([(230 + i * 17, 146), (240 + i * 17, 146), (237 + i * 17, 170), (227 + i * 17, 170)], s.c(ORA, .95), '#1c0d06', 5); s.line([(235 + i * 17, 148), (233 + i * 17, 161)], s.c('ffe27a', 1.), 3)
    if part == 'barrel':
        s.plate([(20, 38), (58, 31), (74, 29), (92, 37), (92, 63), (74, 70), (58, 67), (20, 62)], P, .85, 5); s.tube(88, 160, 50, 12, m=GUN, f=1.3)
        for x in (100, 121): s.tube(x, x + 9, 50, 16.5, m=COP, f=1.2, out=3)
        s.tube(148, 194, 50, 14, 25, m=GUN, f=1.25); s.tube(188, 200, 50, 26, m=COP, f=.9, out=3.6); s.poly([(199, 30), (204, 31), (204, 69), (199, 70)], s.c(ORA, 1.)); s.poly([(200, 40), (204, 41), (204, 59), (200, 60)], s.c('ffe99a', 1.))

TANKS = {'RANGER': ranger, 'TITAN': titan, 'FALCON': falcon, 'PHANTOM': phantom, 'THUNDER': thunder, 'INFERNO': inferno}
SHOT = """const {chromium}=require('playwright'),fs=require('fs'),d=process.argv[2];(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1440,height:1280},deviceScaleFactor:3});
for(const f of fs.readdirSync(d).filter(f=>f.endsWith('.html'))){await p.setContent(fs.readFileSync(d+'/'+f,'utf8'));await p.screenshot({path:d+'/'+f.slice(0,-4)+'png',omitBackground:true})}await b.close()})()"""
CELL = [f'{p}-{v}' for p in ('hull', 'turret', 'barrel') for v in 'ab'] + [f'track-{i}' for i in range(4)]

def main():
    W, D = sys.argv[1:3]; types = sys.argv[3].split(',') if len(sys.argv) > 3 else list(TANKS); os.makedirs(W, exist_ok=True); os.makedirs(D, exist_ok=True)
    for t in types:  # all pictures of a tank in one sheet of 480 x 320 cells
        o = ''
        for i, n in enumerate(CELL): part, v = n.split('-'); s = Pic(480, 320, GREY if v == 'b' else 0, f'{part[0]}{v}_'); TANKS[t](part, s, int(v)) if part == 'track' else TANKS[t](part, s); o += s.svg().replace('<svg ', f'<svg style="position:absolute;left:{i % 3 * 480}px;top:{i // 3 * 320}px" ')
        open(f'{W}/{t}.html', 'w').write('<body style="margin:0;background:transparent">' + o)
    open(f'{W}/shot.js', 'w').write(SHOT); subprocess.run(['node', f'{W}/shot.js', W], check=True)
    def load(im, n):  # three times too large, averaged in linear light
        i = CELL.index(n); w, h = (280, 100) if 'barrel' in n else (480, 320); x, y = i % 3 * 1440, i // 3 * 960
        a = np.asarray(im.crop((x, y, x + w * 3, y + h * 3))).astype(np.float32) / 255; al = a[..., 3:]; c = a[..., :3]; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
        box = lambda q: q.reshape(h, 3, w, 3, -1).mean((1, 3)); A = box(al); return box(c * al) / np.maximum(A, 1e-6), A
    def save(n, c, A):
        c = np.clip(c, 0, 1); c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
        im = Image.fromarray((np.dstack([c, A]) * 255).round().astype('uint8'), 'RGBA'); im.save(f'{D}/{n}.webp', quality=92, method=6, alpha_quality=100); return os.path.getsize(f'{D}/{n}.webp')
    tot = 0
    for t in types:
        im = Image.open(f'{W}/{t}.png').convert('RGBA')
        for part in ('hull', 'turret', 'barrel'): (a, A), (b, _) = load(im, part + '-a'), load(im, part + '-b'); tot += save(f'tank-{t}-{part}-a', a / 2, A) + save(f'tank-{t}-{part}-b', a / 2 + np.maximum(b - a, 0) * .25 / GREY, A)
        for i in range(4): c, A = load(im, f'track-{i}'); tot += save(f'tank-{t}-track-{i}', c, A)
    print(tot // 1024, 'KB')
if __name__ == '__main__': main()
