"""Turns a detailed render into flat brushwork: a Kuwahara filter melts the grain into patches, then the tones are gathered into steps."""
import numpy as np
from PIL import Image


def box(a, r, wrap):
    """Mean over the square [0, r] x [0, r] from every pixel, wrapping sideways (and downwards for tiles)."""
    p = np.pad(a, ((0, r + 1), (0, r + 1), (0, 0)), mode='edge')
    if wrap: p[:, a.shape[1]:] = p[:, :r + 1]
    if wrap == 2: p[a.shape[0]:] = p[:r + 1]
    c = np.pad(p.cumsum(0).cumsum(1), ((1, 0), (1, 0), (0, 0))); h, w = a.shape[:2]; n = r + 1
    return (c[n:n + h, n:n + w] - c[:h, n:n + w] - c[n:n + h, :w] + c[:h, :w]) / n ** 2


def kuwahara(a, r, wrap=0):
    """a: premultiplied float RGBA. Every pixel takes the calmest of the four squares it is a corner of."""
    lum = (a[..., :3] @ np.array([.3, .59, .11]))[..., None]; x = np.concatenate([a, lum, lum ** 2], -1).astype(np.float64); m = box(x, r, wrap); v = m[..., 5] - m[..., 4] ** 2
    def at(q, dy, dx):
        q = np.roll(q, (dy, dx), (0, 1))
        if wrap < 2 and dy: q[:dy] = q[dy:dy + 1]
        if not wrap and dx: q[:, :dx] = q[:, dx:dx + 1]
        return q
    M = np.stack([at(m, dy, dx) for dy in (0, r) for dx in (0, r)]); V = np.stack([at(v, dy, dx) for dy in (0, r) for dx in (0, r)]); w = 1 / (1e-6 + np.maximum(V, 0)) ** 2; w /= w.sum(0)
    return (M[..., :4] * w[..., None]).sum(0)


def steps(rgb, n, soft=.16):
    """Gather the light into n levels but keep the hue; soft leaves a little of the slope between them."""
    l = rgb @ np.array([.3, .59, .11]); q = l * n; f = np.floor(q); t = np.clip((q - f - .5) / soft + .5, 0, 1); k = (f + t) / n
    return rgb * (k / np.maximum(l, 1e-3))[..., None]


def paint(im, width=None, r=3, passes=2, tones=0, sat=1.12, wrap=0, contrast=1.0):
    im = im.convert('RGBA')
    if width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    a = np.asarray(im).astype(np.float64) / 255; a[..., :3] *= a[..., 3:]
    for _ in range(passes): a = kuwahara(a, r, wrap)
    # round the corners that the square brush leaves; the tone steps below bring the edges back
    n = np.arange(-r * 2, r * 2 + 1); g = np.exp(-(n / (r * .62)) ** 2 / 2); g /= g.sum(); p = np.pad(a, ((r * 2,) * 2, (0, 0), (0, 0)), mode='edge'); a = sum(k * p[i:i + a.shape[0]] for i, k in enumerate(g)); p = np.pad(a, ((0, 0), (r * 2,) * 2, (0, 0)), mode='wrap' if wrap else 'edge'); a = sum(k * p[:, i:i + a.shape[1]] for i, k in enumerate(g))
    A = a[..., 3:]; c = a[..., :3] / np.maximum(A, 1e-4)
    if contrast != 1: m = (c * A).sum((0, 1)) / A.sum(); c = m + (c - m) * contrast
    if tones: c = steps(c, tones)
    g = (c @ np.array([.3, .59, .11]))[..., None]; c = np.clip(g + (c - g) * sat, 0, 1); A = np.clip((A - .5) * 2.2 + .5, 0, 1)
    return Image.fromarray((np.concatenate([c, A], -1) * 255 + .5).astype(np.uint8))
