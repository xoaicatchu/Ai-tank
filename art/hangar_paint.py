"""Hand finish of the hangar render: enlarged, smoothed into planes, edges drawn again. Usage: python hangar_paint.py RAW_DIR OUT_DIR"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paint import *
im = Image.open(f'{sys.argv[1]}/ui-hangar.png').convert('RGB'); c = np.asarray(im.resize((2560, 1440), Image.LANCZOS), 'f4') / 255
c = calm(c, 9, .0016); c = punch(c, 5, .45); c = punch(c, 2, .9)
# folds: a dark line where the light drops quickly, a light one on its bright side
L = soft(c.mean(-1), 1.4); gy, gx = np.gradient(L); g = np.hypot(gx, gy) / (L + .10); lap = soft(L, 3) - L; e = step(.05, .22, g); c = np.clip(c * (1 - (e * step(0, .02, lap) * .55)[..., None]) + (e * step(0, .02, -lap) * .10)[..., None] * (c + .04), 0, 1)
n = fbm(*np.meshgrid(np.arange(2560) / 90, np.arange(1440) / 26), 5, 5)[..., None]; floor = step(.52, .62, np.arange(1440) / 1440)[:, None, None]; c = c * (1 + floor * (step(.47, .55, n) - .5) * .05)
Image.fromarray((np.clip(c, 0, 1) * 255 + .5).astype('u1')).save(f'{sys.argv[2]}/ui-hangar.png')
