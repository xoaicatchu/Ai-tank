"""Shared Blender helpers: modelling primitives, materials, lights and rendering. 1 unit = 10 game pixels."""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix

R = math.radians


def reset(samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 5; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False; s.cycles.adaptive_threshold = 0.03
    s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    s.render.use_persistent_data = True
    return s


def link(ob, mat=None, col=None):
    (col or bpy.context.scene.collection).objects.link(ob)
    if mat: ob.data.materials.append(mat)
    return ob


def mesh(name, bm, mat, bevel=0.0, seg=3, smooth=True):
    me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me), mat)
    if bevel:
        m = ob.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = R(25); m.harden_normals = True
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=R(40)) if not bevel else None
    return ob


def loft(name, secs, mat, bevel=0.08, seg=3):
    """Armour body from horizontal slices (z, x0, x1, half width, corner cut)."""
    bm = bmesh.new(); rings = []
    for z, x0, x1, w, c in secs:
        c = min(c, w * 0.9, (x1 - x0) * 0.45)
        pts = [(x0 + c, -w), (x1 - c, -w), (x1, -w + c), (x1, w - c), (x1 - c, w), (x0 + c, w), (x0, w - c), (x0, -w + c)]
        rings.append([bm.verts.new((x, y, z)) for x, y in pts])
    for a, b in zip(rings, rings[1:]):
        for i in range(8): bm.faces.new((a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return mesh(name, bm, mat, bevel, seg)


def prism(name, pts, y0, y1, mat, bevel=0.06, seg=3):
    """Side profile (x, z) pushed through y."""
    bm = bmesh.new(); a = [bm.verts.new((x, y0, z)) for x, z in pts]; b = [bm.verts.new((x, y1, z)) for x, z in pts]; n = len(pts)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(a[::-1]); bm.faces.new(b)
    return mesh(name, bm, mat, bevel, seg)


def box(x, y, z, sx, sy, sz, mat, bevel=0.05, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    ob = mesh('box', bm, mat, bevel, 2); ob.location = (x, y, z); ob.rotation_euler = [R(a) for a in rot]; return ob


def cyl(p, q, r, mat, r2=None, n=40, bevel=0.03):
    p, q = Vector(p), Vector(q); d = q - p; bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    ob = mesh('cyl', bm, mat, bevel, 2); ob.matrix_world = Matrix.Translation((p + q) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); return ob


def ball(x, y, z, r, mat, s=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=r); ob = mesh('ball', bm, mat); ob.location = (x, y, z); ob.scale = s; return ob


def torus(p, axis, r, t, mat, n=48):
    bm = bmesh.new(); rings = []
    for i in range(n):
        a = i / n * math.tau; rings.append([bm.verts.new(((r + t * math.cos(b / 12 * math.tau)) * math.cos(a), (r + t * math.cos(b / 12 * math.tau)) * math.sin(a), t * math.sin(b / 12 * math.tau))) for b in range(12)])
    for i in range(n):
        for b in range(12): bm.faces.new((rings[i][b], rings[(i + 1) % n][b], rings[(i + 1) % n][(b + 1) % 12], rings[i][(b + 1) % 12]))
    ob = mesh('torus', bm, mat); ob.matrix_world = Matrix.Translation(p) @ Vector(axis).to_track_quat('Z', 'Y').to_matrix().to_4x4(); return ob


def tube(pts, r, mat):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for a, p in zip(sp.points, pts): a.co = (*p, 1)
    return link(bpy.data.objects.new('tube', cu), mat)


class Nodes:
    def __init__(s, tree): s.t = tree; s.n = tree.nodes; s.l = tree.links
    def __call__(s, kind, _in=None, **kw):
        n = s.n.new(kind)
        for k, v in kw.items(): setattr(n, k, v)
        for k, v in (_in or {}).items():
            if isinstance(v, tuple) and len(v) == 2 and hasattr(v[0], 'outputs'): s.l.new(v[0].outputs[v[1]], n.inputs[k])
            elif hasattr(v, 'outputs'): s.l.new(v.outputs[0], n.inputs[k])
            else: n.inputs[k].default_value = v
        return n
    def ramp(s, fac, *stops, interp='LINEAR'):
        n = s('ShaderNodeValToRGB', {0: fac}); n.color_ramp.interpolation = interp; e = n.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for a, (p, c) in zip(e, stops): a.position = p; a.color = (*c, 1) if isinstance(c, (tuple, list)) else (c, c, c, 1)
        return n
    def mix(s, f, a, b, mode='MIX'):
        n = s('ShaderNodeMix', data_type='RGBA', blend_type=mode); 
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, tuple) and len(v) == 2 and hasattr(v[0], 'outputs'): s.l.new(v[0].outputs[v[1]], n.inputs[i])
            elif hasattr(v, 'outputs'): s.l.new(v.outputs[2 if v.bl_idname == 'ShaderNodeMix' else 0], n.inputs[i])
            else: n.inputs[i].default_value = v if i == 0 or len(v) == 4 else (*v, 1)
        return n
    def math(s, op, a, b=0.0): return s('ShaderNodeMath', {0: a, 1: b}, operation=op)


def new_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes.clear(); k = Nodes(m.node_tree); return m, k


def finish(k, bsdf): k('ShaderNodeOutputMaterial', {0: bsdf})


def metal(name, col, rough=0.4, metallic=1.0, wear=0.0, bump=0.15, scale=6.0, dirt=0.0):
    """Metal or painted steel with scratches on the edges, uneven gloss and dust that gathers low down."""
    m, k = new_mat(name); co = k('ShaderNodeTexCoord'); P = (co, 3)
    n = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale, 'Detail': 8.0, 'Roughness': 0.62}); f = k('ShaderNodeTexNoise', {'Vector': P, 'Scale': scale * 7, 'Detail': 4.0})
    base = k.mix(k.ramp(n, (0.35, 0.0), (0.7, 0.35)), col, tuple(c * 0.72 for c in col)); mt = metallic
    if wear:
        bev = k('ShaderNodeBevel', {'Radius': 0.09}, samples=6); geo = k('ShaderNodeNewGeometry'); dot = k('ShaderNodeVectorMath', {0: bev, 1: (geo, 1)}, operation='DOT_PRODUCT')
        edge = k.math('MULTIPLY', k.ramp((dot, 1), (0.90, 1.0), (0.985, 0.0)), k.ramp(n, (0.42, 0.0), (0.58, 1.0))); edge = k.math('MULTIPLY', edge, wear)
        base = k.mix(edge, base, (0.42, 0.40, 0.37)); mt = k('ShaderNodeMix', {0: edge, 2: metallic, 3: 0.9})
    if dirt:
        z = k('ShaderNodeSeparateXYZ', {0: P}); g = k.math('MULTIPLY', k('ShaderNodeMapRange', {0: (z, 2), 1: 2.2, 2: 0.0, 3: 0.0, 4: 1.0}), k.ramp(n, (0.3, 0.25), (0.65, 1.0)))
        base = k.mix(k.math('MULTIPLY', g, dirt), base, (0.17, 0.115, 0.07))
    b = k('ShaderNodeBsdfPrincipled', {'Base Color': (base, 2), 'Metallic': mt, 'Roughness': k('ShaderNodeMapRange', {0: n, 1: 0.3, 2: 0.7, 3: max(0.08, rough - 0.12), 4: min(1.0, rough + 0.16)}), 'Normal': k('ShaderNodeBump', {'Strength': bump, 'Distance': 0.02, 'Height': f})})
    finish(k, b); return m


def emit(name, col, power):
    m, k = new_mat(name); finish(k, k('ShaderNodeEmission', {'Color': (*col, 1), 'Strength': power})); return m


def glass(name, col=(0.02, 0.05, 0.08)):
    m, k = new_mat(name); finish(k, k('ShaderNodeBsdfPrincipled', {'Base Color': (*col, 1), 'Roughness': 0.06, 'Metallic': 0.3, 'Coat Weight': 1.0})); return m


def studio(sun=3.6, sky=0.9, warm=(1, 0.93, 0.82)):
    """Outdoor-looking light: warm key from above, cool sky fill, a rim from behind and a dim ground."""
    s = bpy.context.scene; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes.clear(); k = Nodes(w.node_tree)
    z = k('ShaderNodeSeparateXYZ', {0: (k('ShaderNodeTexCoord'), 0)}); g = k.ramp((z, 2), (0.0, (0.10, 0.085, 0.07)), (0.47, (0.20, 0.19, 0.18)), (0.53, (0.75, 0.86, 1.0)), (0.75, (0.36, 0.55, 0.95)))
    k('ShaderNodeOutputWorld', {0: k('ShaderNodeBackground', {0: g, 1: sky})})
    def light(kind, rot, e, col, size):
        d = bpy.data.lights.new('l', kind); d.energy = e; d.color = col; d.angle = R(size); o = link(bpy.data.objects.new('l', d)); o.rotation_euler = [R(a) for a in rot]
    light('SUN', (38, -14, 0), sun, warm, 6); light('SUN', (-58, 10, 0), sun * 0.75, (0.8, 0.9, 1), 10)


def camera(cx, cz, w, h, ppu, yaw=0, pitch=0):
    """Orthographic frame centred on (cx, 0, cz); w and h in units."""
    s = bpy.context.scene; d = bpy.data.cameras.new('c'); d.type = 'ORTHO'; d.ortho_scale = max(w, h); d.clip_end = 500; o = link(bpy.data.objects.new('c', d))
    m = Matrix.Rotation(R(yaw), 4, 'Z') @ Matrix.Rotation(R(90 - pitch), 4, 'X'); up = m.to_3x3() @ Vector((0, 1, 0)); c = Vector((0, 0, 0)) + m.to_3x3() @ Vector((cx, cz, 0))
    o.matrix_world = Matrix.Translation(c + m.to_3x3() @ Vector((0, 0, 60))) @ m; s.camera = o
    s.render.resolution_x = round(w * ppu); s.render.resolution_y = round(h * ppu); return o


def shot(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
