"""Flat 2D look for the models: three tones per colour, a light line on the edges and ink outlines. Import after kit."""
import kit
from kit import *
import numpy as np
from PIL import Image, ImageFilter

SUN = Vector((-.38, -.62, .68)).normalized()


def toon(name, col, spec=.0, tones=(.40, .72, 1.0), edge=.16, cuts=(.30, .62)):
    """Colour times one of three tones, chosen by the direction of the surface. No light bounces, so it renders in a blink."""
    m, k = new_mat(name); geo = k('ShaderNodeNewGeometry'); bev = k('ShaderNodeBevel', {'Radius': .05}, samples=8)
    lit = k('ShaderNodeVectorMath', {0: bev, 1: tuple(SUN)}, operation='DOT_PRODUCT'); half = k('ShaderNodeMapRange', {0: (lit, 1), 1: -1.0, 2: 1.0, 3: 0.0, 4: 1.0})
    ao = k('ShaderNodeAmbientOcclusion', {'Distance': .55}, samples=12); t = k.math('MULTIPLY', half, k.ramp((ao, 1), (.0, .55), (.55, 1.0)))
    tone = k.ramp(t, (0.0, tones[0]), (cuts[0] + .16, tones[1]), (cuts[1] + .16, tones[2]), interp='CONSTANT')
    low = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)}); shade = k.ramp((low, 2), (0.0, .76), (.34, 1.0), (.80, 1.17), interp='CONSTANT')
    c = k.mix(1.0, k.mix(1.0, (*col, 1), tone, 'MULTIPLY'), shade, 'MULTIPLY'); d = k('ShaderNodeVectorMath', {0: bev, 1: (geo, 1)}, operation='DOT_PRODUCT')
    rim = k.math('MULTIPLY', k.ramp((d, 1), (0.0, 1.0), (.955, 0.0), interp='CONSTANT'), k.ramp(half, (0.0, 0.0), (.60, 1.0), interp='CONSTANT'))
    c = k.mix(rim, c, k.mix(1.0, c, (edge, edge, edge, 1), 'ADD'))
    if spec: c = k.mix(k.math('MULTIPLY', k.ramp(half, (0.0, 0.0), (.93, 1.0), interp='CONSTANT'), spec), c, (1, 1, 1, 1))
    finish(k, k('ShaderNodeEmission', {'Color': (c, 2), 'Strength': 1.0})); return m


def metal(name, col, rough=.4, metallic=1.0, **_): return toon(name, tuple(min(1, c * 1.15 + .012) for c in col), spec=.35 if metallic > .8 and rough < .4 else 0)
def emit(name, col, power): m, k = new_mat(name); finish(k, k('ShaderNodeEmission', {'Color': (*(min(1, c * .85 + .15) for c in col), 1), 'Strength': 1.0})); return m
def glass(name, col=(.10, .32, .42)): return toon(name, col, spec=.8)
def studio(*a, **k): w = bpy.data.worlds.new('w'); bpy.context.scene.world = w


def ids():
    """Every object in its own flat colour. Ink lines go where two of them meet."""
    m, k = new_mat('ids'); finish(k, k('ShaderNodeEmission', {'Color': (k('ShaderNodeTexWhiteNoise', {'W': k.math('MULTIPLY', (k('ShaderNodeObjectInfo'), 5), 977.0)}, noise_dimensions='1D'), 1), 'Strength': 1.0})); return m


def ink(path, line, inner, col=(16, 18, 30)):
    """Render the frame twice, then draw the outline around the shape (line px) and between its pieces (inner px)."""
    s = bpy.context.scene; vl = bpy.context.view_layer; shot(path); im = Image.open(path).convert('RGBA'); n, den, vt = s.cycles.samples, s.cycles.use_denoising, s.view_settings.exposure
    s.cycles.samples = 1; s.cycles.use_denoising = False; s.view_settings.exposure = 0; s.cycles.pixel_filter_type = 'BOX'; vl.material_override = ids(); shot(path); vl.material_override = None; s.cycles.samples = n; s.cycles.use_denoising = den; s.view_settings.exposure = vt; s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    q = np.asarray(Image.open(path).convert('RGBA')).astype(np.int16); solid = q[..., 3] > 127; e = np.zeros(solid.shape, bool)
    for ax in (0, 1):
        d = (np.abs(np.diff(q[..., :3], axis=ax)).max(-1) > 6); both = (solid[1:] & solid[:-1]) if ax == 0 else (solid[:, 1:] & solid[:, :-1]); d &= both
        if ax == 0: e[:-1] |= d
        else: e[:, :-1] |= d
    return stroke(im, e, line, inner, col)


def grow(mask, px):
    """A round brush of radius px around the mask, with a soft edge."""
    h, w = mask.shape; r = int(px + 2); out = np.zeros((h, w), np.float32); P = np.pad(mask, r)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            a = min(1.0, max(0.0, px + .5 - math.hypot(dx, dy)))
            if a > 0: out = np.maximum(out, P[r + dy:r + dy + h, r + dx:r + dx + w] * a)
    return out


def stroke(im, edges, line, inner, col=(16, 18, 30)):
    a = np.asarray(im).astype(np.float32); al = a[..., 3] / 255; rgb = a[..., :3].copy(); C = np.array(col, np.float32)
    if inner: g = grow(edges, inner)[..., None] * .82; rgb = rgb * (1 - g) + C * g
    # the outline sits behind the picture, so the picture keeps its own soft edge
    g = grow(al > .5, line) if line else al; A = al + g * (1 - al); rgb = (rgb * al[..., None] + C * (g * (1 - al))[..., None]) / np.maximum(A, 1e-4)[..., None]
    return Image.fromarray((np.concatenate([rgb, A[..., None] * 255], -1) + .5).clip(0, 255).astype(np.uint8))


for f in ('metal', 'emit', 'glass', 'studio'): setattr(kit, f, globals()[f])
