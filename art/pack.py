"""Turns the raw renders into the webp files the game ships. Usage: python pack.py TANKS_DIR PROPS_DIR LAND_DIR DEST"""
import sys, glob, os, re
from PIL import Image
T, P, L, D = sys.argv[1:5]; os.makedirs(D, exist_ok=True)


def put(im, name, q): im.save(f'{D}/{name}.webp', quality=q, method=6, alpha_quality=90)
for f in sorted(glob.glob(T + '/*.png')):
    n = os.path.basename(f)[:-4]
    if re.match(r'^[A-Z]+-(hull|turret|barrel|track|hero)-\w$', n): put(Image.open(f), 'tank-' + n, 90)
for f in sorted(glob.glob(P + '/*.png')):
    n = os.path.basename(f)[:-4]; im = Image.open(f)
    if n.startswith('boom'): continue
    if n == 'hangar': put(im.convert('RGB'), n, 84); continue
    if n.startswith('shell'): im = im.resize((im.width * 2 // 3, im.height * 2 // 3), Image.LANCZOS)
    if n.startswith('tile'): im = im.convert('RGB')
    put(im, n, 86 if n[0] != 't' else 80)
b = sorted(glob.glob(P + '/boom-*.png'))
if b:  # one sheet, 4 x 4 frames of 192 px
    S = Image.new('RGBA', (768, 768))
    for i, f in enumerate(b): S.paste(Image.open(f).resize((192, 192), Image.LANCZOS), (i % 4 * 192, i // 4 * 192))
    put(S, 'boom', 84)
for f in sorted(glob.glob(L + '/*.png')): put(Image.open(f), 'land-' + os.path.basename(f)[:-4], 84)
print(len(os.listdir(D)), 'files', sum(os.path.getsize(f'{D}/{f}') for f in os.listdir(D)) // 1024, 'KB')
