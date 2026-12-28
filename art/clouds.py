"""Three clouds with drawn edges: round heads that grow out of one body, in clean tones. Neutral grey 70..245, the game gives them their colours.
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
    for k in range((46, 34, 44)[i]):
        t = r.uniform(-1, 1) * (1 if k % 3 else .55); env = (1 - abs(t) ** 1.7) * (66, 60, 26)[i]; q = r.uniform(.45, 1); B.append((w / 2 + t * w * .34, 20 + env * q, (6 + 12 * (1 - abs(t)) * r.uniform(.45, 1)) * (1, 1, .8)[i]))
    B += [(w / 2 + q * w * .36, 21 + 5 * (1 - abs(q)), 9 + 9 * (1 - abs(q))) for q in np.linspace(-1, 1, 11)]  # one body holds the heads together
    B.sort(key=lambda b: -b[1]); g = np.zeros(x.shape); a = np.zeros(x.shape); wob = lambda s, f, k: (noise(x, y, f, s, 4) - .5) * k; dx, dy = wob(3 + i, .09, 8) + wob(6, .35, 2.6), wob(4 + i, .09, 8) + wob(7, .35, 2.6); flatb = 14 + wob(9, .05, 6)
    for cx, cy, q in B:
        u, v = (x + dx - cx) / q, (y + dy - cy) / (q * .92); d = 1 - np.hypot(u, v); d = np.minimum(d, (y - flatb) / q); m = d > 0
        k = u * L[0] + v * L[1] + np.sqrt(np.clip(1 - u * u - v * v, 0, 1)) * L[2]; k = k * .62 + .46 * (cy + v * q - 22) / 55 + .06; t = .42 + .24 * step(k, .24, .32) + .22 * step(k, .50, .57) + .12 * step(k, .78, .84); t = t * .8 + np.clip(k, 0, 1) * .2
        c = np.clip(d * q * H * SS / 100 / 1.5, 0, 1); s = c * np.where(a > .5, step(v * .8 - u * .45, -.45, .30), 1)  # a head dissolves into the body on its lower right side
        g = g * (1 - s) + t * s; a = np.maximum(a, c)
    # a thin light line where the cloud stands against the sky towards the sun
    s = 5; e = a * (1 - np.roll(a, (s, s), (0, 1))); g = np.clip(g + e * .25, 0, 1); im = np.dstack([70 + 175 * g] * 3 + [a * 255]).astype(np.uint8); im = Image.fromarray(im, 'RGBA').resize((W, H), Image.LANCZOS); return im.crop(im.getchannel('A').point(lambda v: 255 * (v > 3)).getbbox())
if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for i in map(int, sys.argv[2:] or '012'): im = cloud(i); im.save(f'{sys.argv[1]}/cloud-{i}.png'); print(i, im.size, flush=True)
