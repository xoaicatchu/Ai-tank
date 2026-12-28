"""Turns the painted ground into the webp files the game ships. Usage: python pack_07.py RAW_DIR DEST"""
import sys, glob, os
from PIL import Image
S, D = sys.argv[1:3]; total = 0
for f in sorted(glob.glob(S + '/tile-*.png') + glob.glob(S + '/cap-*.png')):
    n = os.path.basename(f)[:-4]; im = Image.open(f); cap = n.startswith('cap'); assert im.size == ((2048, 192) if cap else (1024, 1024)), n
    o = f'{D}/{n}.webp'; im.convert('RGBA' if cap else 'RGB').save(o, quality=90 if cap else 88, method=6, alpha_quality=100); total += os.path.getsize(o); print(n, os.path.getsize(o) // 1024, 'KB')
print('total', total // 1024, 'KB')
