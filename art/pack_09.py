"""Menu renders to webp. Usage: python pack_09.py RAW_DIR [DEST]
RAW_DIR holds the output of keyart.py and menu.py. Missing files are skipped, so one picture can be replaced alone.
"""
import sys, os
from PIL import Image
S = sys.argv[1]; D = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../apps/web/src/art')
PLAN = {'home': ('key-home', (1920, 1080), 78), 'home-tall': ('key-home-tall', (900, 1600), 74), 'ui-hangar': ('ui-hangar', (1600, 900), 76), 'ui-logo': ('ui-logo', (900, 436), 86), 'ui-emblem': None}
PLAN |= {n: (f'ui-mode-{n}', (560, 315), 76) for n in ('ranked', 'solo', 'local', 'practice', 'create', 'join')}
total = 0
for src, plan in PLAN.items():
    p = f'{S}/{src}.png'
    if not plan or not os.path.exists(p): continue
    name, size, q = plan; im = Image.open(p); im = im if src == 'ui-logo' else im.convert('RGB')
    if im.size != size: im = im.resize(size, Image.LANCZOS)
    im.save(f'{D}/{name}.webp', quality=q, method=6, alpha_quality=92); n = os.path.getsize(f'{D}/{name}.webp'); total += n; print(name, size, n // 1024, 'KB')
print('total', total // 1024, 'KB')
