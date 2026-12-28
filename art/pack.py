"""Turns the raw pictures into the small webp files the game ships. Usage: python pack.py TANKS PROPS GROUND LAND DEST"""
import sys, glob, os, re
from PIL import Image
from paint import paint
T, P, G, L, D = sys.argv[1:6]; os.makedirs(D, exist_ok=True); [os.remove(f) for f in glob.glob(D + '/*.webp')]


def put(im, name, q): im.save(f'{D}/{name}.webp', quality=q, method=6, alpha_quality=85)
def each(d, pat): return [(f, os.path.basename(f)[:-4]) for f in sorted(glob.glob(d + '/*.png')) if re.match(pat, os.path.basename(f))]
for f, n in each(T, r'[A-Z]+-(hull|turret|barrel|track)-\w\.'): put(Image.open(f), 'tank-' + n, 82)
for f, n in each(P, r'(prop|gear)-'): put(Image.open(f), n, 80)
for f, n in each(P, r'shell-'): im = Image.open(f); put(im.resize((im.width * 2 // 3, im.height * 2 // 3), Image.LANCZOS), n, 82)
for f, n in each(G, r'(tile|cap|cloud|boom)'): put(Image.open(f), n, 80)
# far scenery: brushwork without lines, so that the inked pieces in front stand out
for f, n in each(L, r'[A-Z_]+-\d\.'): im = paint(Image.open(f), None, 3 if 'CITY' in n else 6, 1 if 'CITY' in n else 2, 0 if 'CITY' in n else 13, 1.15, 1); put(im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS), 'land-' + n, 76)
print(len(os.listdir(D)), 'files', sum(os.path.getsize(f'{D}/{f}') for f in os.listdir(D)) // 1024, 'KB')
