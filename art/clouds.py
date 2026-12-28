"""Three clouds with drawn edges: round heads one before the other, each in three clean tones. Neutral grey 70..245, the game gives them their colours.
Usage: python clouds.py OUT  (numpy only)"""
import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props import noise, step
L = np.array((-.52, .66, .54)); SS = 2


def cloud(i, H=420):
    w = (250, 190, 300)[i]; r = np.random.default_rng((5, 21, 8)[i]); W = int(H * w / 100); y, x = np.mgrid[0:H * SS, 0:W * SS]; x = (x + .5) / H / SS * 100; y = 100 - (y + .5) / H / SS * 100; B = []
    # heads: big ones at the back, smaller ones lower down in front
    for k in range((26, 19, 30)[i]):
        t = r.uniform(-1, 1); env = (1 - abs(t) ** 1.7) * (66, 60, 26)[i]; q = r.uniform(.45, 1); B.append((w / 2 + t * w * .37, 20 + env * q, (8 + 13 * (1 - abs(t)) * r.uniform(.6, 1)) * (1, 1, .8)[i]))
    B.sort(key=lambda b: -b[1]); g = np.zeros(x.shape); a = np.zeros(x.shape); wob = lambda s, f, k: (noise(x, y, f, s, 4) - .5) * k; dx, dy = wob(3 + i, .09, 8) + wob(6, .35, 2.6), wob(4 + i, .09, 8) + wob(7, .35, 2.6); flatb = 14 + wob(9, .05, 6)
    for cx, cy, q in B:
        u, v = (x + dx - cx) / q, (y + dy - cy) / (q * .92); d = 1 - np.hypot(u, v); d = np.minimum(d, (y - flatb) / q); m = d > 0
        k = u * L[0] + v * L[1] + np.sqrt(np.clip(1 - u * u - v * v, 0, 1)) * L[2]; k = k * .62 + .46 * (cy + v * q - 22) / 55 + .06; t = .34 + .30 * step(k, .26, .33) + .24 * step(k, .54, .60) + .12 * step(k, .82, .87); t = t * .8 + np.clip(k, 0, 1) * .2
        c = np.clip(d * q * H * SS / 100 / 1.5, 0, 1); g = g * (1 - c) + t * c; a = np.maximum(a, c)
    # a thin light line where the cloud stands against the sky towards the sun
    s = 5; e = a * (1 - np.roll(a, (s, s), (0, 1))); g = np.clip(g + e * .25, 0, 1); im = np.dstack([70 + 175 * g] * 3 + [a * 255]).astype(np.uint8); im = Image.fromarray(im, 'RGBA').resize((W, H), Image.LANCZOS); return im.crop(im.getchannel('A').point(lambda v: 255 * (v > 3)).getbbox())
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for i in range(3): im = cloud(i); im.save(f'{sys.argv[1]}/cloud-{i}.png'); print(i, im.size, flush=True)
