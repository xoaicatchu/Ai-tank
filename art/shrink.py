"""Last step: saves the big pictures once more, smaller. python art/shrink.py apps/web/src/art"""
import glob, os, sys
from PIL import Image
D = sys.argv[1]
RULES = [('land-*-1', 1600, 66), ('land-*-2', 1600, 68), ('land-*-3', 1800, 70), ('sky-*', 1600, 74), ('fore-*', 1024, 60), ('hero-*', 760, 72)]
for pat, width, q in RULES:
    for f in glob.glob(f'{D}/{pat}.webp'):
        im = Image.open(f); im.load()
        if im.width <= width: continue  # already done
        a = os.path.getsize(f); im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        im.save(f, quality=q, method=6, alpha_quality=70, exact=False); print(os.path.basename(f), a >> 10, os.path.getsize(f) >> 10)
