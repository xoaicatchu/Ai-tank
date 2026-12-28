"""The logo: chiselled letters with straight planes, drawn from the outline of the typeface. Usage: python logo.py OUT   (Chromium-free; needs a FreeType with woff2)"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import *
from PIL import ImageDraw, ImageFont
FONT = os.environ.get('LOGO_FONT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../apps/web/node_modules/@fontsource/saira-condensed/files/saira-condensed-latin-800-normal.woff2')
W, H = 2400, 1162

def dist(m, B):
    """Distance to the nearest empty pixel, exact up to B."""
    g = np.where(m, 1e4, 0).astype('f4'); up = g.copy()
    for i in range(1, m.shape[0]): up[i] = np.minimum(up[i], up[i - 1] + 1)
    for i in range(m.shape[0] - 2, -1, -1): up[i] = np.minimum(up[i], up[i + 1] + 1)
    d = np.minimum(up, B + 9) ** 2; out = d.copy()
    for k in range(1, B + 2):
        out[:, k:] = np.minimum(out[:, k:], d[:, :-k] + k * k); out[:, :-k] = np.minimum(out[:, :-k], d[:, k:] + k * k)
    return np.sqrt(out)
def word(text, size, x, y, shear=.18, gap=10):
    f = ImageFont.truetype(FONT, size); im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for ch in text: d.text((x, y), ch, 255, f, anchor='ls'); x += d.textlength(ch, f) + gap
    return np.asarray(im.transform((W, H), Image.AFFINE, (1, shear, -shear * y, 0, 1, 0), Image.BICUBIC), 'f4') / 255
def cut(c, a, m, tones, B, y0, y1):
    """One word: bevel planes lit from the upper left, a bright front face with a hard horizon, a thin light edge between them."""
    d = dist(m > .5, B); s = soft(np.minimum(d, B) / B, 2.0) * B; gy, gx = np.gradient(s); q = np.hypot(gx, gy) + 1e-3; L = (gx / q * .50 + gy / q * .86); yy = np.clip((np.arange(H)[:, None] - y0) / (y1 - y0), 0, 1); hi, top, mid, low, dark = tones
    face = np.where((yy < .52)[..., None], top * (1 - yy[..., None] / .52) + mid * (yy[..., None] / .52), low * (1 - (yy[..., None] - .52) / .48) + top * ((yy[..., None] - .52) / .48)); face = np.broadcast_to(face, (H, W, 3))
    t = np.clip(L * .5 + .5, 0, 1)[..., None]; bev = np.where(t > .5, mid * (2 - 2 * t) + hi * (2 * t - 1), dark * (1 - 2 * t) + mid * 2 * t); k = np.clip(d - B + .5, 0, 1)[..., None]; o = bev * (1 - k) + face * k
    e = np.clip(1 - abs(d - B - 1.5) / 2.2, 0, 1)[..., None] * (.35 + .65 * t); o = o * (1 - e) + hi * e; m = m[..., None]; return c * (1 - m) + o * m, np.maximum(a, m[..., 0])
def main(out):
    q = lambda *h: [rgb(i) for i in h]; tank = word('TANK', 760, 640, 600, gap=26); leg = word('LEGENDS', 500, 520, 985, gap=16); both = np.maximum(tank, leg); c = np.zeros((H, W, 3), 'f4') + rgb('#0b1016'); a = np.zeros((H, W), 'f4')
    # emblem: a ring of track links with a standing shell, cut from the same metal
    Y, X = np.mgrid[0:H, 0:W].astype('f4'); cx, cy, R = 415, 420, 330; r, an = np.hypot(X - cx, Y - cy), np.arctan2(Y - cy, X - cx); n = 16; f = abs(((an / 6.28318 * n) % 1) - .5) * 6.28318 * r / n; aa = lambda v: np.clip(v + .5, 0, 1)
    ring = np.maximum(aa(R - 34 - r) * aa(r - R + 78), aa(R - r) * aa(r - R + 96) * aa(44 - f)); u, v = X - cx, Y - cy; g = np.where(v < -30, 92 * np.sqrt(np.clip(1 - ((-30 - v) / 190) ** 2.0, 0, 1)), 92); shell = aa(g - abs(u)) * aa(v + 222) * aa(196 - v); gap = aa(5 - abs(v - 0)) ; groove = aa(5 - abs(v - 152)); shell_tip, shell_case = shell * (v < 0) * (1 - gap), shell * (v >= 0) * (1 - gap) * (1 - groove)
    wing = np.zeros((H, W), 'f4')
    for j in range(3):
        for sd in (1, -1): U_ = u * sd; top = -40 + j * 66 - (U_ - 112) * .42; wing = np.maximum(wing, aa(U_ - 112) * aa(218 - j * 26 - U_) * aa(v - top) * aa(top + 44 - v))
    emb = np.maximum(np.maximum(ring, shell), wing); solid = np.maximum(both, np.maximum(emb, aa(R - 40 - r)))
    # dark plate around everything, with its own lit rim
    out_d = dist(solid < .5, 40); plate = np.clip(34 - out_d + .5, 0, 1); a = plate; s = soft(np.minimum(out_d, 34) / 34, 3) ; gy, gx = np.gradient(s); L = -(gx * .5 + gy * .86) / (np.hypot(gx, gy) + 1e-4); rim = np.clip(1 - abs(out_d - 29) / 4, 0, 1); c = c + (rim * np.clip(.35 - L * .65, .08, 1))[..., None] * rgb('#8fa3b8'); inner = aa(R - 40 - r); c = c * (1 - inner[..., None]) + (rgb('#1a2532') * (1 - (r / R)[..., None] * .6)) * inner[..., None]
    steel = q('#ffffff', '#f3f7fb', '#b9c6d4', '#8797a8', '#3a4756'); gold = q('#fff6cf', '#ffe08a', '#ffbd3a', '#f08a16', '#8a3a06'); red = q('#ffd9c4', '#ff8a5a', '#e8492a', '#b8281a', '#5a0f10')
    c, a = cut(c, a, ring, q('#f2f6fa', '#c3ceda', '#93a2b2', '#6d7c8d', '#2b3643'), 13, cy - R, cy + R); c, a = cut(c, a, wing, steel, 12, cy - 90, cy + 180); c, a = cut(c, a, shell_case, gold, 16, cy, cy + 200); c, a = cut(c, a, shell_tip, red, 16, cy - 220, cy)
    # cast shadow of the lower word on the upper one
    sh_ = np.roll(soft(leg, 5), -10, 0); c, a = cut(c, a, tank, steel, 24, 600 - 530, 600); c = c * (1 - (np.clip(soft(np.clip(18 - dist(leg < .5, 22), 0, 1), 1), 0, 1) * (1 - leg))[..., None] * .82); c, a = cut(c, a, leg, gold, 18, 985 - 350, 985)
    im = Image.fromarray((np.dstack([np.clip(c, 0, 1), a]) * 255 + .5).astype('u1'), 'RGBA'); print(im.getchannel('A').getbbox()); b = im.getchannel('A').getbbox(); im = im.crop((b[0] - 6, b[1] - 6, b[2] + 6, b[3] + 6)); im.resize((1200, round(1200 * im.height / im.width)), Image.LANCZOS).save(f'{out}/ui-logo.png'); print(im.size)
main(sys.argv[1])
