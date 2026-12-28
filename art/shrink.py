"""Last step of every art change: saves the pictures once more at the size and quality the game needs.
python art/shrink.py apps/web/src/art
art/shrink.json remembers what was written, so a picture is never squeezed twice; put a new render in place and only that one is done."""
import glob, hashlib, io, json, os, sys
from multiprocessing import Pool
from PIL import Image, ImageFilter
D = sys.argv[1]; NOTE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shrink.json')
# pattern, largest width, quality, quality of the transparency. The first match counts.
RULES = [('land-*-1', 1360, 48, 40), ('land-*-2', 1400, 50, 40), ('land-*-3', 1600, 53, 40), ('sky-*', 1600, 66, 0), ('fore-*', 1024, 56, 45),
         ('hero-*', 760, 54, 75), ('tank-*', 0, 64, 48), ('icon-*', 0, 66, 60), ('shell-*', 0, 72, 60), ('gear-*', 0, 66, 60),
         ('fx-*', 0, 62, 60), ('prop-*', 0, 56, 38), ('cap-*', 0, 69, 60), ('cloud-*', 0, 72, 60), ('tile-*', 0, 54, 0),
         ('map-*', 720, 57, 0), ('ui-*', 0, 64, 60), ('key-*', 0, 76, 0)]
sha = lambda b: hashlib.sha1(b).hexdigest()[:12]
def solid(im):
    """The black-paint half of a tank: the game takes the outline from the other half, so this one goes without. Colour is carried a little past the edge."""
    a = im.getchannel('A'); out = Image.new('RGB', im.size); full = Image.new('RGBA', im.size); full.paste(im, (0, 0), a.point(lambda v: 255 if v > 200 else 0))
    for r in (12, 5, 2):
        b = full.filter(ImageFilter.GaussianBlur(r)); k = b.getchannel('A'); c = b.convert('RGB'); out.paste(c, (0, 0), k.point(lambda v: 255 if v > 3 else 0))
    out.paste(im.convert('RGB'), (0, 0), a.point(lambda v: 255 if v > 60 else 0)); return out
def work(a):
    f, width, q, aq = a; old = open(f, 'rb').read(); im = Image.open(io.BytesIO(old)); im.load()
    if width and im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    elif im.format == 'WEBP' and len(old) < 1500: return f, sha(old), len(old), len(old)
    if os.path.basename(f).endswith('-a.webp') and 'A' in im.getbands(): im = solid(im)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, alpha_quality=aq or 100, exact=False); new = b.getvalue()
    if im.width == Image.open(io.BytesIO(old)).width and len(new) > len(old) * 0.95: new = old  # nothing to gain, so no second loss
    if new is not old: open(f, 'wb').write(new)
    return f, sha(new), len(old), len(new)
if __name__ == '__main__':
    done = json.load(open(NOTE)) if os.path.exists(NOTE) else {}; todo, seen = [], set()
    for pat, *rule in RULES:
        for f in sorted(glob.glob(f'{D}/{pat}.webp')):
            n = os.path.basename(f)
            if n in seen: continue
            seen.add(n)
            if done.get(n) != sha(open(f, 'rb').read()): todo.append((f, *rule))
    with Pool() as p:
        for f, h, a, b in p.imap(work, todo): done[os.path.basename(f)] = h; print(os.path.basename(f), a >> 10, b >> 10)
    if todo: json.dump({k: done[k] for k in sorted(done) if k in seen}, open(NOTE, 'w'), indent=0)
    print(len(todo), 'done,', sum(os.path.getsize(f) for f in glob.glob(f'{D}/*.webp')) / 1e6, 'MB')
