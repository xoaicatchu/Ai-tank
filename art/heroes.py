"""The 3/4 tanks of the menus, 1400 px wide. Usage: python heroes.py OUT [TYPE,TYPE] [samples]. Models and light come from tanks.py; pack_heroes in pack_09.py finishes them."""
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
A = sys.argv[:]; OUT = A[1]; SPP = int(A[3]) if len(A) > 3 else 20; os.makedirs(OUT, exist_ok=True)
src = open(f'{HERE}/tanks.py').read(); sys.argv = ['tanks.py', OUT]; exec(compile(src[:src.index("\nif __name__")], 'tanks.py', 'exec'))
for name in A[2].split(',') if len(A) > 2 and A[2] else list(DESIGN):
    # black and mid grey paint: the difference is what the player's colour multiplies
    for tag, paint in (('a', (0, 0, 0)), ('b', (.5, .5, .5))): scene(SPP, -1); make(name, paint, raise_=9); ground(True); lights(HERO_YAW, 9, 152); hero_camera(1400 / 900); shot(f'{OUT}/hero-{name}-{tag}.png')
