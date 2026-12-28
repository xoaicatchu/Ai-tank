"""Turns the ground renders into the webp files the game ships. Usage: python pack_07.py RAW_DIR DEST"""
import sys, glob, os
from PIL import Image
import numpy as np
S, D = sys.argv[1:3]; total = 0
for f in sorted(glob.glob(S + '/tile-*.png') + glob.glob(S + '/cap-*.png')):
    n = os.path.basename(f)[:-4]; im = Image.open(f); cap = n.startswith('cap')
    im = im.convert('RGBA').resize((1024, 96), Image.LANCZOS) if cap else im.convert('RGB').resize((512, 512), Image.LANCZOS)
    if cap:  # the lower edge crumbles away into the soil instead of ending in a line
        a = np.asarray(im).astype(np.float32); x = np.arange(1024) / 1024 * 2 * np.pi; y = np.arange(96)[:, None]; end = (62 if 'DESERT' in n or 'MOON' in n else 84) + 5 * np.sin(5 * x + 1) + 4 * np.sin(13 * x) + 3 * np.sin(37 * x + 2); a[..., 3] *= np.clip((end - y) / 16, 0, 1); im = Image.fromarray(a.astype(np.uint8), 'RGBA')
    o = f'{D}/{n}.webp'; im.save(o, quality=82 if cap else 76, method=6, alpha_quality=90); total += os.path.getsize(o); print(n, os.path.getsize(o) // 1024, 'KB')
print('total', total // 1024, 'KB')
