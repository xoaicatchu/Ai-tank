"""Packs the frames of vfx.py into the sheets the game loads, pixel for pixel. Usage: python pack_vfx.py FRAMES_DIR DEST"""
import sys, os, glob
from PIL import Image
S, D = sys.argv[1:3]
SHEETS = {'boom': ('boom', 4), 'dirt': ('dirt', 4), 'mush': ('mush', 5), 'smoke': ('smoke', 6), 'flame': ('flame', 6), 'muzzle': ('muzzle', 3), 'nova': ('nova', 4), 'stills': ('still', 3), 'bits': ('bit', 8)}
for n, (pic, cols) in SHEETS.items():
    fs = sorted(glob.glob(f'{S}/{pic}-*.png'))
    if not fs: continue
    w, h = Image.open(fs[0]).size; out = Image.new('RGBA', (cols * w, -(-len(fs) // cols) * h))
    for i, f in enumerate(fs): out.paste(Image.open(f), (i % cols * w, i // cols * h))
    out.save(f'{D}/fx-{n}.webp', quality=88, method=6, alpha_quality=95); print(f'fx-{n}', out.size, os.path.getsize(f'{D}/fx-{n}.webp') // 1024, 'KB')
