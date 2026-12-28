"""Packs the frames of vfx.py into the sheets the game loads. Usage: python pack_vfx.py FRAMES_DIR DEST"""
import sys, os, glob
import numpy as np
from PIL import Image
S, D = sys.argv[1:3]
# name: columns, cell size, quality of colour, quality of the cover, share of the foot that fades out into the ground
SHEETS = {'boom': (5, 224, 224, 81, 72, 0), 'dirt': (5, 192, 192, 60, 66, .05), 'mush': (4, 320, 360, 78, 71, .04), 'smoke': (4, 128, 128, 66, 66, 0), 'flame': (8, 96, 144, 76, 70, .09), 'muzzle': (3, 160, 100, 84, 80, 0)}


def put(im, name, q, aq):
    a = np.array(im); a[..., 3][a[..., 3] < 3] = 0; Image.fromarray(a).save(f'{D}/fx-{name}.webp', quality=q, method=6, alpha_quality=aq); print(f'fx-{name}', im.size, os.path.getsize(f'{D}/fx-{name}.webp') // 1024, 'KB')


for n, (cols, w, h, q, aq, foot) in SHEETS.items():
    fs = [f for f in sorted(glob.glob(f'{S}/{n}-*.png'))]
    if not fs: continue
    out = Image.new('RGBA', (cols * w, -(-len(fs) // cols) * h)); fade = np.ones(h); k = round(h * foot)
    if k: fade[-k:] = np.linspace(1, 0, k)
    ex = np.minimum(1, (np.minimum(np.arange(w), w - 1 - np.arange(w))) / 5) if n not in ('muzzle',) else np.minimum(1, (w - 1 - np.arange(w)) / 5); ey = np.minimum(1, np.arange(h) / 5)
    for i, f in enumerate(fs):  # nothing may touch the border of its cell, or a straight cut shows
        im = Image.open(f); im = im if im.size == (w, h) else im.resize((w, h), Image.LANCZOS); a = np.array(im).astype(float); a[..., 3] *= fade[:, None] * ex[None] * ey[:, None]
        if n in ('boom', 'smoke', 'muzzle'): a[..., 3] *= np.minimum(1, np.arange(h)[::-1] / 5)[:, None]
        out.paste(Image.fromarray(a.astype(np.uint8), 'RGBA'), (i % cols * w, i // cols * h))
    put(out, n, q, aq)
if os.path.exists(f'{S}/stills.png'): put(Image.open(f'{S}/stills.png'), 'stills', 60, 60)
if os.path.exists(f'{S}/bits.png'):
    b = Image.open(f'{S}/bits.png'); cw = b.width / 8; put(b.resize((640, 240), Image.LANCZOS), 'bits', 80, 80)
