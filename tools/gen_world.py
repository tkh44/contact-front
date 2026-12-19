"""IRON CROSSING | procedural civilian buildings, river crossing and woodland.
Run with Blender 4.5 in background mode. All distances are metres, Z is up.
"""
import io
import json
import math
import os
import random
import struct
from math import cos, sin, pi, tau, sqrt
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector as V, Matrix
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'assets/models'
TEX = Path('/home/tkh/.gemini/antigravity-cli/brain/40170f35-25a1-4ff2-b6ce-9c76ec97815b/scratch/tex_world')
N = 1024
Y, X = np.mgrid[:N, :N].astype('f') / N
U = random.uniform
pick = random.choice
Z = V((0, 0, 1))
WHITE = (1., 1., 1.)
MATS = {}
# Physical repeat lengths. Dedicated UV islands below isolate the atlas regions.
SCALE = dict(panel=2.4, iron=1.4, oak=1.92, tile=2.1, wall=2.4, slate=2.2, brick=1.6,
             timber=1.25, sack=.62, dust=1.8, glass=1.3, cut=1, steel=1.6,
             pier=2, water=5, road=5.2, birch=2.4, pine=1.2, gold=1.2,
             needles=1, soil=2.3, granite=1.65)
NAMES = dict(panel='Concrete_Panel', iron='Rusted_Metal', oak='Interior_Floor',
             tile='Landing_Terrazzo', wall='Interior_Wall', slate='Brick_Roof', brick='Stack_Brick',
             timber='Weathered_Wood', sack='Hessian', dust='Rubble_Brick_Dust',
             glass='Slate_Glass', cut='Section', steel='Riveted_Bridge_Steel',
             pier='Formwork_Concrete', water='Siversk_River', road='Cracked_Wet_Asphalt',
             birch='Silver_Birch', pine='Pine_Bark', gold='Autumn_Birch',
             needles='Spruce_Bough', soil='Forest_Duff', granite='Mossy_Granite')


def sat(v):
    return np.clip(v, 0, 1)


def mix(a, b, t):
    a, b = np.asarray(a, 'f'), np.asarray(b, 'f')
    return a + (b-a)*t[..., None]


def noise(w, h=None):
    """Periodic bicubic value noise, optionally stretched along the grain."""
    h = h or w
    a = np.random.uniform(-1, 1, (h, w)).astype('f')
    a = Image.fromarray(np.pad(a, 2, mode='wrap'))
    return np.asarray(a.resize((N, N), Image.Resampling.BICUBIC, box=(2, 2, w+2, h+2)))


def fb(w, h=None, octaves=4):
    return sum(noise(w << i, (h or w) << i)*(.53**i) for i in range(octaves))


def strokes(kind):
    """Variable-width branching fissures, lenticels, or overlapping leaf sprays."""
    rng = random.Random(172 + list(NAMES).index(kind))
    r = rng.uniform
    im = Image.new('RGB', (N, N))
    draw = ImageDraw.Draw(im)

    def crack(x, y, a, steps, width):
        for _ in range(steps):
            a += r(-.65, .65)
            p, q = x+cos(a)*r(3, 14), y+sin(a)*r(3, 14)
            draw.line((x, y, p, q), (255,)*3, width)
            if width > 1 and r(0, 1) < .11:
                crack(p, q, a+r(.5, 1.4), 9, width-1)
            x, y = p, q

    if kind in ('road', 'wall', 'panel', 'dust'):
        for _ in range(19 if kind == 'road' else 10):
            crack(r(0, N), r(0, N), r(0, tau), 42, 3 if kind == 'road' else 2)
    elif kind == 'birch':
        for _ in range(1200):
            x, y = r(0, N), r(0, N)
            w, h = r(4, 60), r(.6, 4)
            draw.polygon([(x, y), (x+w*.4, y-h), (x+w, y+r(-2, 2)), (x+w*.3, y+h)],
                         (int(r(90, 255)),)*3)
    else:
        spruce = kind == 'needles'
        for _ in range(460 if spruce else 1900 if kind == 'gold' else 210):
            x, y, a = r(0, N), r(0, N), r(0, tau)
            for j in range(48 if spruce else 7):
                x, y = x+cos(a)*(2 if spruce else 10), y+sin(a)*(2 if spruce else 10)
                b = a + (-1)**j*r(.35, 1.6)
                l = r(11, 38) * (.64 if kind == 'soil' else 1)
                dx, dy = cos(b)*l, sin(b)*l
                t = r(.53, 1.15)
                c = rng.choice([(233, 158, 37), (250, 190, 56), (182, 86, 16),
                                (246, 207, 87)] if not spruce else [(66, 98, 59), (47, 79, 60), (93, 119, 65)])
                c = tuple(int(v*t) for v in c)
                if spruce:
                    draw.line((x, y, x+dx, y+dy), c, rng.randint(1, 3))
                else:
                    draw.polygon([(x, y), (x+dx*.35-dy*.36, y+dy*.35+dx*.36),
                                  (x+dx, y+dy), (x+dx*.35+dy*.36, y+dy*.35-dx*.36)],
                                 c, outline=tuple(v//2 for v in c))
                    draw.line((x, y, x+dx*.78, y+dy*.78), tuple(int(v*.75) for v in c))
        if kind == 'soil':
            for _ in range(2900):
                x, y, a = r(0, N), r(0, N), r(0, tau)
                draw.line((x, y, x+cos(a)*21, y+sin(a)*21), (125, 88, 40))
    return np.asarray(im).astype('f')


def surface(k):
    """Return albedo (sRGB bytes), micro-height, roughness, metalness and AO."""
    np.random.seed(810 + list(NAMES).index(k))
    n, f, g = fb(5), fb(39), noise(1024)
    drip = fb(100, 4)
    pits = sat((-g-.58)*3)
    h = .27*f+.23*g
    col = np.array([168, 161, 143], 'f') + (14*n+9*f+9*g)[..., None]
    rough, metal, ao = .82+.06*f, 0., 1-.08*pits
    if k in ('panel', 'pier', 'dust'):
        joint = np.minimum(X % .5, .5-X % .5)
        seam = sat(1-joint*230)
        runs = sat(drip-.18)*sat(.66+n*.5+cosine(Y)*.35)
        col = mix(col, [98, 68, 40], .45*runs)
        col -= (seam*18+pits*24)[..., None]
        h -= seam*.7+pits*.44
        if k == 'pier':
            line = sat(1-abs(((Y+.001*f)*10) % 1-.5)*27)
            col -= (line*30+8*fb(5, 140)+10)[..., None]
            h += .24*noise(8, 160)-line*.7
        else:
            cracks = strokes(k)[:, :, 0]/255
            col *= (1-cracks*.52)[..., None]
            h -= cracks*.95
            if k == 'dust':
                col = mix(col, [113, 64, 43], sat(n*.64+.2*f+.2))
                h += f*.86
        rough = .78+.17*sat(.5+f*.4)
    elif k in ('iron', 'steel', 'slate'):
        steel = k == 'steel'
        bolts = np.hypot((X*4) % 1-.5, ((Y*16) % 1-.5)/4)
        rivet = sat((.028-bolts)*135)
        runs = sat((.047-abs((X*4) % 1-.5))*22)*sat(drip+.45)
        rust = sat((n*.54+f*.39+drip*.23+.55*runs+.13*g-(.68 if steel else .44))*5)
        base = [50, 56, 62] if steel else [129, 141, 141]
        col = base+(9*n+6*f+6*g+28*rivet+14*sat(drip-.7))[..., None]
        col = mix(col, [140, 66, 29]+(27*f+20*g)[..., None], rust)
        h = .08*g+rust*(.35*f+.32*g-.26)+rivet*1.6
        rough = .38+.18*sat(.5+f*.4)+.29*rust
        metal = (.65+.2*sat(.5+f*.45))*(1-rust)+.08*rust
        if k == 'slate':
            col = [101, 109, 111]+(13*n+9*drip+8*g+6*f)[..., None]
            h, rough, metal = .16*g+.18*f, .79+.06*n, 0.
    elif k in ('timber', 'oak'):
        a, b = (X+Y)*12, (X-Y)*12
        # Parquet blocks interlock on a diagonal stair-step grid.
        along = (np.floor(a)+np.floor(b)) % 8 < 4
        s = np.where(along, a, b)
        t = np.where(along, b, a)
        u = ((s+np.floor(t)) % 8) % 4
        grain_field = fb(14, 221)
        grain = grain_field[(t*N/12).astype(int) % N, (s*N/12).astype(int) % N]
        if k == 'timber':
            t, u, grain = Y*7, X*2, fb(7, 145)
        joint = sat((.045-np.minimum(np.minimum(t % 1, 1-t % 1), np.minimum(u, 4-u)))*28)
        hue = np.sin(np.floor(t)*73+np.floor((s+np.floor(t))/4)*22) if k == 'oak' else n
        col = [154, 105, 64]+(grain*16+g*6+13*hue-53*joint)[..., None]
        h = .17*grain+.08*g-.64*joint
        rough = .42+.26*sat(.52+.32*grain+.5*joint)
    elif k == 'tile':
        tile = sat((.033-abs((X*6) % 1-.5))*32)+sat((.033-abs((Y*6) % 1-.5))*32)
        checker = (np.floor(X*6+.5)+np.floor(Y*6+.5)) % 2
        col = [157, 151, 136]+(f*8+g*15-25*checker-45*tile)[..., None]
        h, rough = .18*g-tile*.72, .55+.12*sat(f)
    elif k == 'wall':
        cracks = strokes(k)[:, :, 0]/255
        stripe = cosine(X*54)*cosine(Y*32)
        col = [211, 197, 166]+(7*stripe+6*n+4*g-71*cracks)[..., None]
        h = .08*g+.06*stripe-.5*cracks
    elif k == 'brick':
        row = np.floor(Y*18)
        j = np.minimum(abs(((X*6+row*.5) % 1)-.5)*3, abs((Y*18) % 1-.5))
        mortar = sat((.066-j+.018*f)*50)
        col = mix([143, 70, 44]+(n*17+g*16+12*f)[..., None], [182, 165, 139], mortar)
        h -= mortar*1.25
    elif k == 'sack':
        weave = cosine(X*147+.17*n)*cosine(Y*158+.11*f)
        col = [153, 136, 95]+(weave*18+n*13+g*9+f*9)[..., None]
        h = weave*.34+.12*g
    elif k in ('glass', 'cut'):
        glass = k == 'glass'
        col = ([22, 32, 41] if glass else [44, 42, 40])+((n+drip)*2 if glass else g*.6)[..., None]
        h, rough, metal, ao = g*.002, .10 if glass else .91, .15 if glass else 0., 1.
    elif k == 'water':
        waves = fb(14, 64)+.45*fb(66, 21)+.45*cosine(31*Y+3*n+7*X)
        foam = sat((abs(Y-.5)-.395)*12)*sat(waves+f*.5)
        col = [17, 34, 43]+(waves*4+foam*61)[..., None]
        h, rough, metal, ao = waves*.68, .09+.07*foam, .05, 1.
    elif k == 'road':
        crack = strokes(k)[:, :, 0]/255
        wet = sat((n+.13*f-.04)*5)
        tire = abs(abs(X-.5)-.26)
        track = sat((.068-tire)*110)*sat(.61+.44*drip+.33*f)
        tread = sat((.35-abs((Y*32+tire*6) % 1-.5))*22)*track
        paint = sat((.0105-abs(X-.5))*760)*((Y % .5)<.29)
        edge = sat((.012-abs(abs(X-.5)-.461))*780)
        wear = sat(.86+.58*g+.51*f+.23*n)
        col = [69, 67, 64]+(f*9+g*21-wet*24)[..., None]
        col = mix(col, [116, 91, 64], .42*track+.45*tread)
        col = mix(mix(col, [226, 177, 57], paint*wear), [203, 197, 166], edge*wear)
        col *= (1-.79*crack)[..., None]
        rough = .88-.73*wet*(1-.69*track)
        h = (.36*g+.19*f)*(1-.85*wet)-crack*1.7+.32*tread+.15*paint
    elif k in ('pine', 'birch'):
        plate = fb(17, 6)+.32*fb(80, 19)
        furrow = sat((.165-abs(plate))*8)
        h = .5*plate+.3*drip+.22*g-1.3*furrow
        col = [103, 69, 48]+(17*n+13*f+12*g-47*furrow+11*drip)[..., None]
        if k == 'birch':
            dark = strokes(k)[:, :, 0]/255
            paper = fb(5, 155)
            mask = sat((.89-Y+.05*f+.03*drip)*12)
            white = [224, 218, 198]+(paper*13+7*f+6*g)[..., None]
            col = mix(col*.64, mix(white, [37, 32, 29], dark), mask)
            h = h*(1-mask)+(.15*paper+.07*g-.81*dark)*mask
    elif k in ('gold', 'needles', 'soil', 'granite'):
        if k in ('soil', 'granite'):
            moss = sat(n*1.55+.52*f+.21*g+.24)
            base = [82, 58, 38] if k == 'soil' else [120, 117, 109]
            col = mix(base, [85, 94, 43], moss)+(f*19+g*15+8*n)[..., None]
            h = .57*f+.34*g+.81*moss
            rough = .65+.21*sat(.38+n+.24*f)
        else:
            col = ([142, 75, 15] if k == 'gold' else [24, 47, 29])+(8*f+9*n)[..., None]
            rough = (.65 if k == 'gold' else .58)+.2*sat(.5+.4*f)
        if k != 'granite':
            leaves = strokes(k)
            mask = (leaves[:, :, 0]>0).astype('f')
            col = mix(col, leaves, mask*(.59 if k == 'soil' else 1))
            h += leaves[:, :, 0]/166+mask*.31
    ao = sat(ao-.12*sat(-h))
    color = np.clip(col*(.7+.3*ao[..., None]), 0, 255).astype('uint8')
    dx = (np.roll(h, 1, 1)-np.roll(h, -1, 1))*.5
    dy = (np.roll(h, -1, 0)-np.roll(h, 1, 0))*.5
    normals = np.stack((dx, dy, np.ones_like(dx)), axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    orm = np.stack(np.broadcast_arrays(ao, rough, metal), axis=-1)
    return color, np.rint(127.5+127.5*normals).astype('uint8'), np.rint(sat(orm)*255).astype('uint8')


def cosine(x):
    return np.cos(tau*x)


def packed(name, data):
    png = Image.fromarray(data)
    path = TEX / (name+'.png')
    if DISK:
        png.save(path, compress_level=4)
        img = bpy.data.images.load(str(path))
        img.pack()
    else:
        buf = io.BytesIO()
        png.save(buf, format='PNG', compress_level=4)
        img = bpy.data.images.new(name, width=N, height=N, alpha=False)
        img.source = 'FILE'
        img.filepath_raw = str(path)
        img.pack(data=buf.getvalue(), data_len=buf.tell())
    img.name = name
    return img


def material(k):
    if k in MATS:
        return MATS[k]
    name = NAMES[k]+'_1K'
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, link = mat.node_tree.nodes, mat.node_tree.links.new
    p = nodes.get('Principled BSDF')
    p.inputs['Coat Weight'].default_value = {'glass': .5, 'water': .7}.get(k, 0)
    p.inputs['Coat Roughness'].default_value = .1
    tex = []
    for i, (kind, data) in enumerate(zip(('BaseColor', 'Normal', 'ORM'), surface(k))):
        t = nodes.new('ShaderNodeTexImage')
        t.image = packed(name+'_'+kind, data)
        t.image.colorspace_settings.name = 'Non-Color' if i else 'sRGB'
        t.location = (-740, 350-350*i)
        tex.append(t.outputs['Color'])
    normal = nodes.new('ShaderNodeNormalMap')
    normal.location = (-390, 0)
    normal.inputs['Strength'].default_value = .91
    sep = nodes.new('ShaderNodeSeparateColor')
    sep.mode = 'RGB'
    sep.location = (-400, -350)
    link(tex[0], p.inputs['Base Color'])
    link(tex[1], normal.inputs['Color'])
    link(normal.outputs['Normal'], p.inputs['Normal'])
    link(tex[2], sep.inputs[0])
    link(sep.outputs[1], p.inputs['Roughness'])
    link(sep.outputs[2], p.inputs['Metallic'])
    occ = nodes.new('ShaderNodeGroup')
    occ.node_tree = OCC
    occ.location = (-100, -570)
    link(sep.outputs[0], occ.inputs['Occlusion'])
    MATS[k] = mat
    return mat


# Geometry is batched by function, with one material slot per finish. Per-corner
# linear tints provide local patina and contact shadows without extra draw calls.
class Batch:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.tint = self.bm.loops.layers.float_color.new('Color')
        self.custom = self.bm.faces.layers.int.new('strip')
        self.slots = {}

    def verts(self, pts):
        return [self.bm.verts.new(p) for p in pts]

    def face(self, vs, k, c=WHITE, smooth=False, uv=None):
        f = self.bm.faces.new(vs)
        f.material_index = self.slots.setdefault(k, len(self.slots))
        f.smooth = smooth
        f[self.custom] = int(uv is not None)
        rgba = (*c, 1.) if isinstance(c, (tuple, list, np.ndarray)) else (c, c, c, 1.)
        for i, loop in enumerate(f.loops):
            loop[self.tint] = rgba
            if uv is not None:
                loop[self.uv].uv = uv[i]

    def finish(self):
        bm = self.bm
        bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=.000001)
        bmesh.ops.triangulate(bm, faces=list(bm.faces), quad_method='BEAUTY')
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area()<1e-10], context='FACES')
        bm.normal_update()
        keys = list(self.slots)
        for f in bm.faces:
            if f[self.custom]:
                a, b, d = (l[self.uv].uv.copy() for l in f.loops)
                if abs((b-a).cross(d-a)) > 1e-10:
                    continue
            # Right-handed box mapping in metres, vertical texture axis up.
            k = keys[f.material_index]
            i = max(range(3), key=lambda j: abs(f.normal[j]))
            u, v = ((1, 2), (0, 2), (0, 1))[i]
            sign = (1 if f.normal[i]>0 else -1)*(-1 if i == 1 else 1)
            for loop in f.loops:
                p = loop.vert.co
                s, t = p[u]*sign, p[v]
                coord = (s/SCALE.get(k, 1.), t/SCALE.get(k, 1.))
                if k == 'road' and i == 2:
                    coord = (p.x/5.2+.5, p.y/5.0+.5)
                elif k == 'water' and i == 2:
                    coord = (p.x/5, p.y/10.8+.5)
                loop[self.uv].uv = coord
        mesh = bpy.data.meshes.new(self.name)
        for key in keys:
            mesh.materials.append(material(key))
        bm.faces.layers.int.remove(self.custom)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        mesh.color_attributes.active_color_index = 0
        mesh.color_attributes.render_color_index = 0
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)


def group(name=None):
    global B
    if B:
        B.finish()
    B = Batch(name) if name else None


def quad(pts, k, c=WHITE):
    B.face(B.verts(pts), k, c)


def join_rings(a, b, k, c=WHITE, smooth=False):
    for i in range(len(a)):
        j = (i+1) % len(a)
        B.face([a[i], a[j], b[j], b[i]], k, c, smooth)


def solid(pts, offset, k, c=WHITE):
    """Extrude a concave planar outline. Accept either winding."""
    pts = list(map(V, pts))
    off = V(offset)
    if sum(p.cross(q).dot(off) for p, q in zip(pts, pts[1:]+pts[:1])) < 0:
        pts.reverse()
    a, b = B.verts(pts), B.verts([p+off for p in pts])
    B.face(a[::-1], k, c)
    join_rings(a, b, k, c)
    B.face(b, k, c)


def rotation(angle, axis='Z'):
    return Matrix.Rotation(angle, 3, axis)


def box(center, size, k='panel', c=WHITE, bevel=0, rot=None):
    x, y, z = (d*.5 for d in size)
    o = V(center)
    bevel = min(bevel, x*.85, y*.85, z*.85)
    rings = []
    levels = [(-z, 0), (z, 0)] if not bevel else [
        (-z, bevel), (-z+bevel, 0), (z-bevel, 0), (z, bevel)]
    for h, inset in levels:
        a, b = x-inset, y-inset
        q = bevel*(.32 if inset else 1.)
        xy = [(-a, -b), (a, -b), (a, b), (-a, b)] if not q else [
            (-a+q, -b), (a-q, -b), (a, -b+q), (a, b-q),
            (a-q, b), (-a+q, b), (-a, b-q), (-a, -b+q)]
        pts = [V((i, j, h)) for i, j in xy]
        ring = B.verts([o+(rot@p if rot else p) for p in pts])
        if rings:
            join_rings(rings[-1], ring, k, c)
        rings.append(ring)
    B.face(rings[0][::-1], k, c)
    B.face(rings[-1], k, c)


def frame(a, b, up):
    d = (V(b)-V(a)).normalized()
    if abs(d.dot(up)) > .995:
        up = V((0, 1, 0))
    w = V(up).cross(d).normalized()
    return Matrix((d, w, d.cross(w))).transposed()


def beam(a, b, w, h, k='iron', c=WHITE, bevel=0, up=Z):
    a, b = V(a), V(b)
    box((a+b)*.5, ((b-a).length, w, h), k, c, bevel, frame(a, b, up))


def tube(path, radii, k='iron', c=WHITE, n=7, smooth=True, caps=True, base=False):
    """Parallel-transport sweep with a continuous unwrapped bark/pipe strip."""
    pts = list(map(V, path))
    r = radii if isinstance(radii, (tuple, list)) else [radii]*len(path)
    axis, distance = None, 0
    for j, p in enumerate(pts):
        d = (pts[min(j+1, len(pts)-1)]-pts[max(j-1, 0)]).normalized()
        if axis is None:
            axis = V((1, 0, 0)) if abs(d.x)<.9 else V((0, 1, 0))
        axis = (axis-d*axis.dot(d)).normalized()
        side = d.cross(axis)
        ring = B.verts([p+r[j]*(axis*cos(tau*i/n)+side*sin(tau*i/n)) for i in range(n)])
        if j:
            distance += (p-pts[j-1]).length
        v = distance/SCALE[k]
        if k == 'birch':
            v = .01+distance*.126 if base else .32+distance*.115
        if j:
            for i in range(n):
                l = (i+1) % n
                width = min(1., max(.09, tau*r[0]/SCALE[k]))
                a, b = i/n*width, (i+1)/n*width
                B.face([prev[i], prev[l], ring[l], ring[i]], k, c, smooth,
                       [(a, old), (b, old), (b, v), (a, v)])
        elif caps:
            B.face(ring[::-1], k, c)
        prev, old = ring, v
    if caps:
        B.face(ring, k, c)


def rod(a, b, r=.025, k='iron', c=WHITE, n=7):
    tube([a, b], r, k, c, n)


def blob(o, radii, k, c=WHITE, n=8, rows=4, warp=.09, power=1., rot=None, smooth=True):
    """Perturbed superellipsoid with distinct poles, avoiding collapsed UV caps."""
    def sp(v):
        return math.copysign(abs(v)**power, v)

    def point(x, y, z):
        p = V([d*v for d, v in zip(radii, (x, y, z))])*U(1-warp, 1+warp)
        return V(o)+(rot@p if rot else p)

    lo, hi = B.verts([point(0, 0, -1), point(0, 0, 1)])
    for i in range(1, rows):
        a = pi*(i/rows-.5)
        ring = B.verts([point(sp(cos(a)*cos(tau*j/n)), sp(cos(a)*sin(tau*j/n)), sp(sin(a)))
                        for j in range(n)])
        if i == 1:
            for j in range(n):
                B.face([lo, ring[(j+1) % n], ring[j]], k, c, smooth)
        else:
            join_rings(prev, ring, k, c, smooth)
        prev = ring
    for j in range(n):
        B.face([prev[j], prev[(j+1) % n], hi], k, c, smooth)


DARK = (.16, .17, .18)
RUST = (.55, .28, .14)
WOOD = (.62, .53, .41)
OLIVE = (.24, .36, .16)
BLUE = (.28, .53, .68)


def crate(x, y, z, angle=0):
    rot = rotation(angle)
    def part(a, b, h, size, k='timber', c=OLIVE):
        box(V((x, y, z))+rot@V((a, b, h)), size, k, c, rot=rot)
    part(0, 0, .153, (.69, .37, .29))
    part(0, 0, .318, (.72, .39, .046))
    for s in (-1, 1):
        part(s*.248, 0, .18, (.052, .402, .35), 'iron', DARK)
        part(s*.353, 0, .17, (.023, .17, .038), 'iron', .35)
    part(0, -.194, .23, (.095, .027, .11), 'iron', .4)


def sandbags(x, y, z, count=5, courses=3, angle=0, scale=1):
    rot = rotation(angle)
    for j in range(courses):
        for i in range(count-j % 2):
            a = (i-(count-1-j % 2)*.5)*.495*scale
            p = V((x, y, z))+rot@V((a, .29*a*a, (.087+j*.143)*scale))
            blob(p, (.278*scale, .187*scale, .1*scale), 'sack', U(.68, 1.02),
                 8, 4, .061, .54, rot@rotation(.51*a+U(-.09, .09))@rotation(U(-.08, .08), 'Y'))


def corrugated(a, b, run, waves, k='iron', c=WHITE, depth=.018):
    """Folded sheet with a returned lip and exposed thickness along its eave."""
    a, b, run = V(a), V(b), V(run)
    normal = (b-a).cross(run).normalized()
    if normal.z < 0:
        a, b, normal = b, a, -normal
    for i in range(waves*2+1):
        p = a.lerp(b, i/(waves*2))+normal*depth*(i % 2)
        edge = B.verts([p-normal*.025, p, p+run])
        if i:
            for j in range(2):
                B.face([prev[j], edge[j], edge[j+1], prev[j+1]], k, c)
        prev = edge


# Series 1-464 style precast housing. Local facade coordinates run along each
# elevation, with positive depth always pointing out of the wall.
def facade(side, storey, cut, ruin):
    z = .38+storey*2.4
    front, rear = side == 0, side == 2
    long = front or rear
    rot = rotation(side*pi/2)
    o = rot@V((0, -2.85 if long else -5.45, z))
    top = 1.87 if cut else 2.4

    def pt(a, d, h):
        return o+rot@V((a, -d, h))

    def part(a, d, h, size, k='panel', c=WHITE, bev=0):
        box(pt(a, d, h), size, k, c, bev, rot)

    def bar(a, b, r=.024, c=DARK):
        rod(pt(*a), pt(*b), r, 'iron', c)

    def wall(a, w, lo, hi, c):
        if hi <= lo:
            return
        end = hi-.025 if cut and hi == top else hi
        part(a, 0, (end+lo)*.5, (w, .3, end-lo), 'panel', c, .014)
        if cut and hi == top:
            part(a, 0, hi-.014, (w+.006, .307, .028), 'cut')

    for i in range(4 if long else 2):
        pitch = 2.72 if long else 2.70
        a = (i-(1.5 if long else .5))*pitch
        door = front and i in (1, 2) and storey == 0
        balcony = long and i in (0, 3) and storey > 0
        stair = front and i in (1, 2) and storey > 0
        blown = ruin and ((front and i >= 2) or side == 1 or (rear and i == 0 and storey > 0))
        if blown:
            if storey == 0 or (front and i == 2) or (side == 1 and i == 1) or (rear and i == 0):
                hh = (1.46 if storey == 0 else .75) if side == 1 else (2.22 if i == 2 else .75)
                if side == 1 and i == 1:
                    hh = 2.35
                profile = [(-1.35, 0), (1.35, 0)]
                for j in range(13):
                    u = 1-j/12 if side == 1 or rear else j/12
                    profile.append((1.35-2.7*j/12, max(.075, min(2.39, hh*(.14+.94*u)+U(-.34, .28)))))
                if side == 1 and storey:
                    profile = [(.49*x+.68, h) for x, h in profile]
                solid([pt(a+x, -.15, h) for x, h in profile], rot@V((0, -.30, 0)), 'panel', .52)
                for j in range(1, 10, 2):
                    u, h = profile[2+j]
                    tube([pt(a+u, 0, h-.07), pt(a+u, 0, h+.18), pt(a+u+.27, .16, h+.34)], .013, 'iron', RUST, 5)
            continue
        w = 1.18 if door else 1.09 if stair else 1.72 if balcony else 1.5 if long else 1.07
        low = 0 if door or balcony else .52 if stair else .76
        high = min(top, 2.13 if door else 1.79 if stair else 2.04)
        tint = U(.82, 1.)*(.69 if ruin and i == 1 else 1)
        # Full-depth jambs, spandrel and head surround a real void.
        jamb = (pitch-w)*.5
        for s in (-1, 1):
            wall(a+s*(w+jamb)*.5, jamb-.009, .008, top, tint)
        if low:
            wall(a, w+.008, .008, low, tint)
        if not door and not low:
            wall(a+.344, w-.68, .008, .75, tint)
        wall(a, w+.008, high, top, tint)
        part(a-pitch/2, 0, top*.5, (.015, .26, top), 'panel', .22)
        if high < top-.11:
            part(a, .135, high+.055, (w+.17, .065, .108), 'panel', .83)
        if door:
            part(a, -.052, high/2, (w, .112, high), 'iron', (.12, .23, .22), .016)
            for edge in (-1, 1):
                part(a+edge*w*.5, .039, high/2, (.073, .096, high), 'iron', .18)
            part(a-.716, .171, 1.34, (.127, .047, .262), 'iron', .21, .008)
            for j in range(4):
                part(a-.716, .2, 1.273+j*.042, (.073, .018, .019), 'iron', .85)
            window = 1.60 if cut else 1.68
            for h in (.45, 1.03, window):
                part(a, .013, h, (.92, .04, .47), 'iron', .19, .014)
            part(a, .038, window, (.78, .02, .37), 'glass')
            for j in range(-4, 5):
                part(a+j*.08, .052, window, (.01, .01, .37), 'iron', .6)
            for j in (-1, 0, 1):
                part(a, .052, window+j*.095, (.78, .01, .01), 'iron', .6)
            bar((a+.39, .09, .85), (a+.39, .09, 1.17), .021, .7)
            for j in range(3):
                h = (j+1)*.38/3
                part(a, .35+(2-j)*.29, h/2-.38, (1.64, .54, h), 'panel', .75, .018)
            if not cut:
                part(a, .65, 2.185, (2.15, 1.23, .135), 'panel', .88, .021)
                part(a, .65, 2.26, (2.19, 1.26, .033), 'iron', .45)
                for s in (-1, 1):
                    bar((a+s*.88, .15, 1.52), (a+s*.88, 1.05, 2.13), .036)
                part(a, .62, 2.07, (.32, .2, .1), 'iron', .19, .021)
                part(a, .62, 2.01, (.26, .155, .061), 'panel', (1., .87, .54), .02)
            continue
        broken = ruin and (front or side == 3 and i == 0 or rear and i == 1)
        frame_c = .54 if broken else U(.86, 1)
        split = a-w*.5+(.68 if balcony else w*.37)
        for xx in (a-w/2+.034, a+w/2-.034, split):
            part(xx, -.035, (low+high)/2, (.068, .092, high-low), 'panel', frame_c)
        for x0, x1, sill in ((a-w/2, split, low), (split, a+w/2, .75 if balcony else low)):
            mid, span = (x0+x1)/2, x1-x0
            if sill:
                part(mid, .08, sill-.036, (span+.062, .32, .072), 'panel', .95)
                part(mid, .19, sill+.007, (span+.06, .17, .022), 'iron', .58)
            for h in ([sill+.034, high-.036] if high<top else [sill+.034]):
                part(mid, -.03, h, (span, .1, .063), 'panel', frame_c)
            if not broken:
                # Rebate and interior glazing stops on both casements.
                for edge in (-1, 1):
                    part(mid+edge*(span/2-.049), -.003, (high+sill)/2,
                         (.019, .046, high-sill), 'wall', .96)
                part(mid, -.067, (sill+high)*.5, (span-.052, .026, high-sill-.05), 'glass', U(.65, 1))
                part(mid, -.012, high-.32, (span, .064, .042), 'panel', frame_c)
            else:
                for j in range(4):
                    x = x0+.026+j*(span-.052)/4
                    solid([pt(x, -.07, sill+.03), pt(x+(span-.052)/4, -.07, sill+.03),
                           pt(x+.047, -.07, sill+U(.09, .38))], rot@V((0, .016, 0)), 'glass')
                bar((x0, -.02, high-.31), (mid, .12, high-.55), .018)
        if broken:
            # Feather soot into the same concrete texture as the facade.
            # The dark base follows the lintel and lightens up each streak.
            strips = []
            for j in range(15):
                x = a+w*(j/14-.5)
                falloff = sin(pi*j/14)
                height = min(.69, 2.397-high)
                h = .134+(height-.134)*U(.42, 1.)*falloff
                strips.append(B.verts([pt(x, .154, high+.105), pt(x, .154, high+h)]))
            for j in range(14):
                f = B.bm.faces.new([strips[j][0], strips[j+1][0], strips[j+1][1], strips[j][1]])
                f.material_index = B.slots['panel']
                for loop, t in zip(f.loops, (j, j+1, j+1, j)):
                    value = tint if loop.vert == strips[t][1] else tint*(1-.976*sin(t*pi/14)**.42)
                    loop[B.tint] = (value, value*.94, value*.89, 1.)
        if balcony:
            part(a, .56, .005, (2.23, 1.02, .136), 'panel', .74, .017)
            for s in (-1, 1):
                x = a+1.054*s
                for d in (.24, .64, 1.026):
                    bar((x, d, .056), (x, d, 1.01), .021, RUST)
                bar((x, .15, 1.), (x, 1.03, 1.), .029, RUST)
            for j in range(13):
                x = a+(j-6)*.173
                bar((x, 1.025, .12), (x, 1.025, 1.), .014, RUST)
            for h in (.15, .88, .994):
                part(a, 1.025, h, (2.16, .04, .039), 'iron', RUST)
            part(a, 1.025, 1.035, (2.22, .081, .051), 'timber', WOOD)
            corrugated(pt(a-.96, 1.046, .19), pt(a+.37, 1.046, .19),
                       (0, 0, .61), 13, c=BLUE if i == 0 else (.51, .39, .29))
            if storey == 2:
                corrugated(pt(a-1.15, 1.21, 2.11), pt(a+1.15, 1.21, 2.11),
                           rot@V((0, 1.13, .22)), 18, 'slate')
                for s in (-1, 1):
                    bar((a+s, 1.025, 1.), (a+s, 1.025, 2.15), .021)
        elif not stair and (i+side+storey) % 3 == 0 and not broken:
            part(a+.37, .34, .416, (.73, .34, .49), 'panel', .94, .024)
            for j in range(8):
                part(a+.32, .516, .26+.043*j, (.51, .032, .016), 'iron', DARK)
            for s in (-1, 1):
                part(a+.37+s*.26, .31, .15, (.045, .5, .043), 'iron', .34)
            tube([pt(a+.72, .38, .41), pt(a+.84, .34, .41), pt(a+.84, .15, .68)], .022)


def services(height, ruin):
    for x in (-5.47, 5.47):
        for s in (-1, 1):
            h = height if not ruin or x < 0 else (1.41 if s < 0 else 3.85)
            box((x, s*2.85, (.38+h)/2), (.305, .318, h-.38), 'panel', .77, .016)
            tube([(x, s*3.28, .12), (x, s*3.095, .27), (x, s*3.095, h-.16),
                  (x, s*3.18, h-.045)], .057, 'iron', .6, 9)
            for t in np.arange(.62, h-.09, 1.24):
                box((x, s*3.06, t), (.144, .152, .048), 'iron', .32)
    gas = (1., .68, .085)
    end = .23 if ruin else 5.21
    tube([(-5.22, -3.16, .2), (-5.22, -3.16, .78), (-5.11, -3.16, .89),
          (-2.59, -3.16, .89), (-2.53, -3.16, 1.), (-2.53, -3.16, height-.06)], .041, 'iron', gas)
    if height > 2.8:
        tube([(-5.24, -3.17, 2.71), (end, -3.17, 2.71), (end, -3.17, height-.1)], .041, 'iron', gas)
    for x in (-2.31, .14):
        box((x, -3.085, 1.46), (.27, .17, .43), 'iron', .54, .017)
        box((x, -3.18, 1.46), (.224, .028, .36), 'iron', .7)
        rod((x, -3.08, .2), (x, -3.08, 1.33), .018)


def roof(ruin):
    group('Roof • rafters' if ruin else 'Roof • hip and services')
    peak, eave, ridge = 9.15, 7.74, 2.59
    for s in (-1, 1):
        for j in range(-10, 11):
            x = j*.534
            if ruin and x > U(-1.4, .65):
                continue
            beam((x, 3.13*s, 7.618), (max(-ridge, min(ridge, x)), 0, peak-.162),
                 .1, .145, 'timber', .48)
        beam((-5.7, s*3.13, 7.71), (.06 if ruin else 5.7, s*3.13, 7.71), .126, .13, 'iron', .42)
        if not ruin or s < 0:
            beam((s*5.74, -3.13, 7.71), (s*5.74, 3.13, 7.71), .13, .13, 'iron', .45)
        for end in (-1, 1):
            if ruin and end > 0:
                continue
            rod((end*ridge, 0, peak+.032), (end*5.74, s*3.15, eave+.03), .082, 'iron', .63, 9)
    for side in range(4):
        if ruin and side == 1:
            continue
        long = side % 2 == 0
        rot = rotation(side*pi/2)
        half = 5.74 if long else 3.15
        for j in range(3):
            # Overlapping rows of folded fibre cement clipped to each hip.
            start, stop = j*1.05, min(3.15, (j+1)*1.05+.055)
            offset = 0 if long else ridge
            steps = round(half/.049)
            for i in range(steps+1):
                x = (2*i/steps-1)*half
                if ruin and long and (x if side == 0 else -x)>-1.45-.37*j+U(-.1, .1):
                    prev = None
                    continue
                depth = min(stop, half-abs(x))
                if depth <= start+.001:
                    prev = None
                    continue
                def p(d):
                    return rot@V((x, -3.15-offset+d, eave+(peak-eave)*d/3.15+.031*(i % 2)+j*.017))
                pair = B.verts([p(start), p(depth)])
                if i and prev:
                    B.face([prev[0], pair[0], pair[1], prev[1]], 'slate', .81+.04*((i//18+j) % 5))
                prev = pair
    rod((-ridge, 0, peak+.06), (.05 if ruin else ridge, 0, peak+.06), .102, 'iron', .53, 10)
    for x, y in ((-3.48, -.73), (-.98, .72), (3.28, .45)):
        if ruin and x > -2:
            continue
        box((x, y, 8.91), (.73, .55, 1.64), 'brick', .91, .023)
        for z in (9.276, 9.61):
            box((x, y, z), (.772, .592, .042), 'brick', .64)
        box((x, y, 9.72), (.86, .66, .106), 'panel', .78, .015)
        for a in (-.27, .27):
            for b in (-.19, .19):
                box((x+a, y+b, 9.86), (.094, .094, .24), 'brick')
        box((x, y, 10.), (.94, .71, .093), 'panel', .72, .017)
    if ruin:
        return
    box((1.49, -1.28, 8.52), (1.11, .96, .78), 'slate', .7, .035)
    box((1.49, -1.28, 8.94), (1.24, 1.1, .085), 'iron', .59, .02)
    box((1.49, -1.772, 8.71), (.76, .041, .27), 'iron', DARK)
    for x, s in [(-2.35, 1), (2.12, -1)]:
        rod((x, 0, 8.9), (x, 0, 10.73), .024)
        rod((x-.81, 0, 10.64), (x+.86, 0, 10.64), .018)
        for j in range(8):
            a = x+s*(j-3.5)*.21
            rod((a, -.42+j*.025, 10.66), (a, .42-j*.025, 10.66), .012, n=5)
        for t in (-1, 1):
            rod((x, 0, 10.09), (x, t*1.21, 8.68), .008, n=4)


def staircase(z, up):
    # Two opposed flights and a common landing inside a 2.1 m shaft.
    base = z if up else z-2.4
    box((0, 2.39, base+1.12), (2.03, .65, .16), 'panel', .65, .014)
    for s in (-1, 1):
        h = base+(1.2 if s == 1 else 0)
        count = 4 if up and s == 1 else 8
        for i in range(count):
            y = (2.-i*.196) if s == 1 else (.625+i*.196)
            box((s*.51, y, h+i*.15+.045), (.94, .205, .21), 'panel', .84)
            box((s*.51, y-.09*(-s), h+i*.15+.151), (.95, .026, .018), 'iron', .36)
            if i % 2 == 0:
                height = min(z+1.825, h+i*.15+.9)
                rod((s*.076, y, h+i*.15+.14), (s*.076, y, height), .021)
        y0 = .625 if s < 0 else 2.
        y1 = y0-s*(count-1)*.196
        rod((s*.076, y0, min(z+1.825, h+.9)), (s*.076, y1, min(z+1.825, h+.9+(count-1)*.15)), .037, 'timber')
        beam((s*.51, y0, h-.043), (s*.51, y1, h-.043+(count-1)*.15), .9, .106, 'panel', .55)


def furniture(s, z, ruin=False):
    x = s*3.36
    box((x, 1.49, z+.707), (1.19, .74, .082), 'timber', .84, .02)
    for a in (-.5, .5):
        for b in (-.29, .29):
            box((x+a, 1.49+b, z+.344), (.067, .069, .687), 'timber', WOOD)
    # Overturned slatted chair.
    rot = rotation(s*.34)@rotation(pi*.5, 'X')
    for a in (-.195, .195):
        for b in (-.19, .19):
            h = .91 if b > 0 else .44
            box(V((x+s*1.03, 1.78, z+.234))+rot@V((a, b, h/2)), (.04, .04, h), 'timber', WOOD, rot=rot)
    for h in (.43, .68, .82):
        box(V((x+s*1.03, 1.78, z+.234))+rot@V((0, 0 if h == .43 else .19, h)),
            (.45, .45 if h == .43 else .04, .065), 'timber', .96, rot=rot)
    for i in range(3):
        y = .93+i*.56
        box((s*5.01, y, z+.42), (.51, .55, .84), 'timber', .64)
        box((s*4.74, y, z+.45), (.044, .51, .71), 'wall', (.52, .68, .56), .012)
        box((s*4.703, y-.15, z+.7), (.043, .11, .033), 'iron', .34)
    box((s*4.98, 1.49, z+.87), (.62, 1.77, .073), 'panel', .98, .012)
    if ruin:
        return
    # Cast-iron radiator sections, headers and valve under the side window.
    for j in range(11):
        y = -1.98+j*.082
        box((s*5.166, y, z+.354), (.172, .056, .54), 'wall', .71, .019)
        box((s*5.067, y, z+.354), (.04, .037, .414), 'panel', .89, .008)
    for h in (.158, .55):
        rod((s*5.159, -2.14, z+h), (s*5.159, -.94, z+h), .033, 'iron', .59, 9)
    tube([(s*5.159, -.94, z+.55), (s*5.159, -.86, z+.55),
          (s*5.159, -.86, z+.04)], .026, 'iron', .51, 8)
    for a in (-.56, .56):
        box((s*4.54+a, -.78, z+.77), (.061, .31, 1.54), 'timber', WOOD)
    for i in range(5):
        box((s*4.54, -.78, z+.07+i*.36), (1.1, .31, .05), 'timber', .68)
        if i < 4:
            for j in range(6):
                h = U(.18, .29)
                box((s*4.54-.45+j*.105, -.79, z+.096+i*.36+h*.5), (.097, .25, h),
                    'wall', pick((BLUE, RUST, OLIVE, DARK, WOOD)), .005)
    sandbags(s*4.01, -2.31, z, 5, 5, scale=.84)
    crate(s*4.31, -1.62, z, s*.18)


def interior(level, ruin=False):
    z = .38+2.4*level
    group('Occupied rooms '+str(level+1))
    if not ruin:
        for s in (-1, 1):
            box((s*3.2, 0, z-.076), (4.2, 5.43, .152), 'oak')
        box((0, -1.09, z-.076), (2.2, 3.24, .152), 'tile')
        for s in (-1, 1):
            # Narrow corridor tile overlay with brass thresholds.
            box((s*3.2, 0, z+.002), (4.2, 1.07, .006), 'tile')
            for y, dx in ((-.54, 3.04), (.54, 2.48)):
                box((s*dx, y, z+.008), (.86, .142, .019), 'timber', .74, .005)
        if level == 0:
            box((0, 1.62, z-.075), (2.2, 2.18, .15), 'tile')
        staircase(z, level == 0)
    for s in ((-1,) if ruin else (-1, 1)):
        def partition(x, y, w, d, color):
            height = U(.72, 1.85) if ruin else 1.845
            for a, b, k, c in [(0, .71, 'wall', color), (.71, height, 'wall', .98),
                                (0, .093, 'timber', WOOD), (.68, .735, 'timber', .58)]:
                extra = .027 if k == 'timber' else 0
                box((x, y, z+(a+b)/2), (w+extra, d+extra, b-a), k, c)
            if not ruin:
                box((x, y, z+1.856), (w+.01, d+.01, .028), 'cut')
        partition(s*1.14, 1.625, .13, 2.2, BLUE)
        partition(s*2.07, -1.62, .12, 2.19, OLIVE)
        for t in (-1, 1):
            y = t*.544
            start = 1.09 if t > 0 else 2.01
            door = 2.48 if t > 0 else 3.04
            for lo, hi in ((start, door-.44), (door+.44, 5.31)):
                partition(s*(lo+hi)/2, y, hi-lo, .119, BLUE if t > 0 else (.7, .48, .31))
            if ruin and t < 0:
                continue
            for dx in (-.44, .44):
                box((s*(door+dx), y, z+.924), (.085, .176, 1.848), 'timber', .65, .01)
            hinge = V((s*(door-.389), y, z))
            rot = rotation(s*t*U(.68, 1.16))
            for h, w, d, height in ((.9, .794, .052, 1.8), (.411, .64, .081, .57), (1.247, .64, .081, .816)):
                box(hinge+rot@V((s*.397, 0, h)), (w, d, height), 'timber', .85 if w>.7 else .66, .012, rot)
            rod(hinge+rot@V((s*.729, -.08, .94)), hinge+rot@V((s*.729, .08, .94)), .039, 'iron', .72)
        furniture(s, z, ruin)


def destruction():
    group('Sheared decks and reinforcement')
    for floor in range(1, 4):
        z = .38+2.4*floor
        edge = 1.43-floor*.47
        outline = [(-5.54, -2.97), (edge, -2.97)]
        for j in range(1, 15):
            y = -2.97+j*.416
            x = edge+max(0, y+.18)*1.15+U(-.32, .27)
            if y > 1.05:
                x = 5.54-U(0, .14)
            outline.append((x, y))
        outline += [(-5.54, 2.97)]
        solid([(x, y, z-.175) for x, y in outline], (0, 0, .175), 'panel', .54)
        if floor < 3:
            B.face(B.verts([(x, y, z+.004) for x, y in outline]), 'oak', .46)
        for j in range(1, 15):
            x, y = outline[j]
            if x > 5:
                continue
            tube([(x-.26, y, z-.092), (x+.19, y, z-.078),
                  (x+.39, y+U(-.12, .12), z+U(-.33, .21)),
                  (x+U(.46, .81), y+.14, z+U(-.47, .25))], .016, 'iron', RUST, 5)
        for j in range(2):
            y = -2.83+j*1.75
            length = U(2.16, 3.24)
            rot = rotation(U(.38, .68), 'Y')@rotation(U(-.17, .17), 'X')
            origin = V((edge-.15, y, z-.17))
            pts = [(0, 0), (.64, .04), (length-.28, -.09), (length, .19),
                   (length-.19, .36), (length+.12, .77), (length-.3, .91),
                   (length-.16, 1.32), (.66, 1.64), (0, 1.39)]
            solid([origin+rot@V((x, b, 0)) for x, b in pts], rot@V((0, 0, -.165)), 'panel', .68)
            # Spalled aggregate along the unsupported edge, with two scales
            # of damage to break the continuous slab silhouette.
            for q in range(12):
                b = .09+q*.096
                p = origin+rot@V((length-.14+.11*sin(9*b), b, -.083))
                blob(p, (.109, .094, .075), 'dust', U(.43, .74), 5, 3, .26, .75, rot, False)
            for b in (.33, .76, 1.05):
                tube([origin+rot@V((length+a, b+d, h)) for a, d, h in
                      [(-.63, 0, -.08), (.13, 0, -.082), (.29, .1, -.23), (.36, .16, -.41)]],
                     .014, 'iron', RUST, 5)
    for level in (0, 1, 2):
        interior(level, True)
        # Wallpaper torn back where the blast crossed the rear rooms.
        z = .38+2.4*level
        for x in (1.24, 3.41):
            points = [(1.41, 0), (2.7, 0), (2.7, 2.19), (2.41, 2.17),
                      (2.31, 1.77), (2.13, 1.88), (2.07, 1.27), (1.81, 1.09),
                      (1.89, .88), (1.61, .66), (1.7, .32), (1.41, .21)]
            solid([(x, y, z+h) for y, h in points], (.105, 0, 0), 'wall',
                  (.57, .55, .41) if level % 2 else (.38, .53, .51))
            box((x+.05, 2.17, z+.072), (.15, 1.11, .144), 'timber', .35)
            for y, h in points[4:10:2]:
                tube([(x+.052, y+.12, z+h-.1), (x+.052, y-.15, z+h+.065),
                      (x+.17, y-.31, z+h-.08)], .014, 'iron', RUST, 5)
        for j in range(22):
            x, y = U(.35, 5.1), U(1.44, 2.61)
            size = U(.066, .245)
            blob((x, y, z+size*.21), (size, size*.61, size*.41), 'dust', U(.31, .84),
                 6, 3, .23, .67, rotation(U(0, tau)), False)
    group('Fallen balcony and scree')
    for i in range(11):
        x = .18+i*.181
        rod((x, -3.13, 5.16-.75*x), (x+.24, -3.52, 6.03-.9*x), .02, 'iron', RUST)
    for h, d, slope in [(5.16, -3.13, .75), (6.03, -3.52, .90)]:
        tube([(x+(.24 if h>6 else 0), d, h-slope*x) for x in (.18, 1.05, 2.03)], .04, 'iron', RUST)
    def mound(x, y):
        return max(0., 1-((x-3.27)/3.02)**2-((y+1.02)/2.72)**2)**.82*1.83
    for j in range(14):
        r = 1-j/14
        pts = []
        for i in range(42):
            x, y = 3.27+3.02*r*cos(tau*i/42), -1.02+2.72*r*sin(tau*i/42)
            pts.append((x, y, 0 if j == 0 else mound(x, y)*U(.78, 1.09)))
        ring = B.verts(pts)
        if j:
            join_rings(prev, ring, 'dust', U(.51, .82))
        prev = ring
    B.face(prev, 'dust')
    for i in range(156):
        a, r = U(0, tau), sqrt(U(.015, .99))
        x, y = 3.27+2.86*r*cos(a), -1.02+2.54*r*sin(a)
        z = mound(x, y)
        size = U(.16, .54)*(1-.39*r)
        rot = rotation(a+U(-1, 1))@rotation(U(-.59, .59), 'Y')@rotation(U(-.39, .39), 'X')
        if i < 84:
            blob((x, y, max(size*.81, z)), (size, size*.68, size*.39), 'panel', U(.32, .92),
                 6, 3, .24, .56, rot, False)
        else:
            box((x, y, max(.144, z+.125)), (.26, .136, .089), 'brick', U(.54, 1), .012, rot)
    for i in range(18):
        x, y = U(1.29, 5.02), U(-2.89, .8)
        z = max(.54, mound(x, y)-.026)
        beam((x-.81, y-.24, z-.32), (x+.8, y+.56, z+.37), .107, .16, 'timber', .46)
        tube([(x+j*.17, y+sin(j)*.28, z+cos(j)*.29) for j in range(6)], .016, 'iron', RUST, 5)
    for i in range(5):
        x, y = U(1.37, 4.92), U(-2.8, -.26)
        z = mound(x, y)+.012
        corrugated((x-.45, y, z), (x+.51, y, z+.2), (.19, .93, .41), 9, 'slate', .55)


def apartment(state):
    random.seed(128)
    ruin = state == 'rubbled'
    levels = {'cutaway1': 1, 'cutaway2': 2}.get(state, 3)
    cut = levels != 3
    height = .38+2.4*levels-(.53 if cut else 0)
    group('Plinth and ventilation')
    box((0, 0, .157), (11.19, 5.99, .314), 'panel', .37, .026)
    box((0, 0, .333), (11.35, 6.14, .071), 'panel', .72, .015)
    for s in (-1, 1):
        for j in range(-4, 5):
            box((j*1.31, s*2.997, .159), (.021, .017, .292), 'panel', .1)
        for x in (-4.1, -2.89, 0, 2.89, 4.1):
            box((x, s*3.004, .16), (.62, .034, .188), 'iron', .08)
            for j in range(6):
                box((x-.245+j*.098, s*3.027, .16), (.023, .031, .187), 'iron', .45)
    for level in range(levels):
        group('Panel housing • floor '+str(level+1))
        exposed = cut and level == levels-1
        if not ruin and level and not exposed:
            box((0, 0, .325+level*2.4), (10.64, 5.44, .11), 'panel', .63)
        for side in range(4):
            facade(side, level, exposed, ruin)
        if not exposed:
            z = .38+2.4*(level+1)
            for s in (-1, 1):
                length = 11.24 if not ruin else 5.63
                box(((length-11.24)/2, s*2.97, z-.038), (length, .126, .078), 'panel', .57)
                if not ruin or s < 0:
                    box((s*5.58, 0, z-.038), (.085, 5.96, .078), 'panel', .57)
    group('Utilities')
    services(height-.026 if cut else height, ruin)
    if cut:
        for s in (-1, 1):
            for t in (-1, 1):
                box((s*5.47, t*2.85, height-.014), (.31, .325, .028), 'cut')
        interior(levels-1)
    else:
        length = 5.75 if ruin else 11.51
        for z, w, h, c in [(7.618, 6.15, .09, .69), (7.69, 6.27, .079, .92)]:
            box(((length-11.51)/2, 0, z), (length, w, h), 'panel', c, .016)
        roof(ruin)
        if ruin:
            destruction()


def setup():
    global B, DISK, OCC
    B = None
    bpy.ops.wm.read_factory_settings(use_empty=True)
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        TEX.mkdir(parents=True, exist_ok=True)
        DISK = os.access(TEX, os.W_OK)
    except OSError:
        DISK = False
    print('Texture backing:', TEX if DISK else 'packed memory PNGs', flush=True)
    OCC = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    OCC.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')


def verify(path):
    raw = path.read_bytes()
    magic, version, size, length, kind = struct.unpack_from('<4s4I', raw)
    assert magic == b'glTF' and version == 2 and size == len(raw) > 500000
    doc = json.loads(raw[20:20+length])
    data = memoryview(raw)[28+length:]
    views, access = doc['bufferViews'], doc['accessors']
    for img in doc['images']:
        start = views[img['bufferView']].get('byteOffset', 0)
        assert img['mimeType'] == 'image/png' and struct.unpack_from('>II', data, start+16) == (N, N)
    for mat in doc['materials']:
        p = mat['pbrMetallicRoughness']
        assert 'baseColorTexture' in p and 'metallicRoughnessTexture' in p and 'normalTexture' in mat
        assert mat['occlusionTexture']['index'] == p['metallicRoughnessTexture']['index']
    def array(i):
        a = access[i]
        v = views[a['bufferView']]
        dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
        offset = v.get('byteOffset', 0)+a.get('byteOffset', 0)
        return np.frombuffer(data, dt, a['count']*int(a['type'][-1] if a['type'] != 'SCALAR' else 1), offset).reshape(a['count'], -1)
    tri, bounds, invalid = 0, [], 0
    colors = set()
    for mesh in doc['meshes']:
        for pr in mesh['primitives']:
            attrs = pr['attributes']
            assert {'POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'COLOR_0'} <= attrs.keys(), attrs
            colors.update(np.unique(array(attrs['COLOR_0'])[:, 0]).tolist())
            pos = access[attrs['POSITION']]
            if mesh['name'] == 'bridge-deck':
                assert abs(pos['max'][1]-2.) < .0001
                assert np.allclose(np.array([pos['min'], pos['max']])[:, [0, 2]], [[-2.6, -7.5], [2.6, 7.5]])
            if mesh['name'].startswith('Canopy_'):
                mat = doc['materials'][pr['material']]
                assert mat.get('alphaMode', 'OPAQUE') == 'OPAQUE'
                assert mat['name'] in ('Autumn_Birch_1K', 'Spruce_Bough_1K')
            bounds.append([pos['min'], pos['max']])
            idx = array(pr['indices']).reshape(-1, 3)
            xyz = array(attrs['POSITION'])[idx].astype('d')
            assert np.all(np.linalg.norm(np.cross(xyz[:, 1]-xyz[:, 0], xyz[:, 2]-xyz[:, 0]), axis=1)>1e-11)
            uv = array(attrs['TEXCOORD_0'])[idx].astype('d')
            a, b = uv[:, 1]-uv[:, 0], uv[:, 2]-uv[:, 0]
            invalid += np.count_nonzero(abs(a[:, 0]*b[:, 1]-a[:, 1]*b[:, 0]) < 1e-12)
            assert np.isfinite(array(attrs['TANGENT'])).all()
            tri += len(idx)
    assert len(colors) > 5, 'Missing material tints'
    low = np.min(bounds, 0)[0]
    high = np.max(bounds, 0)[1]
    if path.stem.startswith('apartment_cutaway'):
        assert abs(high[1]-(2.25 if path.stem.endswith('1') else 4.65)) < .0001
    expected = set()
    if path.stem == 'bridge':
        expected.add('bridge-deck')
    if path.stem == 'forest':
        expected = {f'Canopy_{sp}_{i+1:02}' for sp, count in [('Birch', 5), ('Pine', 4)] for i in range(count)}
    for key in ('nodes', 'meshes'):
        names = [v['name'] for v in doc[key] if v['name'].startswith('Canopy_') or v['name']=='bridge-deck']
        assert sorted(names) == sorted(expected), names
    print(f'{path.name} {size:,} bytes | {tri:,} tris | {len(doc["images"])} PNG | {low.round(4)} to {high.round(4)} | bad UV {invalid} | {sorted(expected)}', flush=True)
    return tri, low, high, invalid


def save(name):
    group()
    path = OUT / (name+'.glb')
    # Blender 4.5 gathers a sampler per socket, even when R, G and B all
    # resolve to the very same Image Texture node. Deduplicate only sampler
    # inputs, leaving the exporter's channel packing and diagnostics intact.
    from io_scene_gltf2.blender.exp.material import texture
    original = texture.__gather_sampler

    def unique_sampler(sockets, settings):
        if len(sockets) > 1:
            nodes = [texture.get_texture_node_from_socket(s, settings) for s in sockets]
            if all(n and n.shader_node == nodes[0].shader_node for n in nodes):
                sockets = sockets[:1]
        return original(sockets, settings)

    texture.__gather_sampler = unique_sampler
    try:
        bpy.ops.export_scene.gltf(
            filepath=str(path), export_format='GLB', export_yup=True,
            export_apply=True, export_texcoords=True, export_normals=True,
            export_tangents=True, export_materials='EXPORT', export_image_format='AUTO',
            export_vertex_color='NAME', export_vertex_color_name='Color',
            export_all_vertex_colors=False, export_draco_mesh_compression_enable=False,
        )
    finally:
        texture.__gather_sampler = original
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh)
    return verify(path)


# Siversk crossing ------------------------------------------------------------
def girder(a, b, width, height, gauge=.032, c=WHITE):
    a, b = V(a), V(b)
    up = frame(a, b, Z)@Z
    beam(a, b, gauge, height-gauge, 'steel', c)
    for s in (-1, 1):
        d = up*(height-gauge)*.5*s
        beam(a+d, b+d, width, gauge, 'steel', c)


def river():
    group('Siversk • current')
    for j in range(52):
        y = -5.4+10.8*j/51
        pts = []
        for i in range(40):
            x = -3.75+7.5*i/39
            z = .146+.012*sin(y*12+x*3+sin(x*4))+.005*sin(14*x+6*y)+U(-.003, .003)
            pts.append((x, y, z))
        row = B.verts(pts)
        if j:
            for i in range(39):
                B.face([prev[i], prev[i+1], row[i+1], row[i]], 'water', WHITE, True)
            for i in (0, -1):
                a, b = prev[i].co, row[i].co
                quad([(a.x, a.y, 0), (b.x, b.y, 0), b, a][::1 if i else -1], 'water', .49)
        prev = row
    box((0, 0, .018), (7.5, 10.8, .036), 'water', .42)
    group('Abutments • wing walls and bearings')
    for s in (-1, 1):
        profile = [(4.79, 0), (6.38, 0), (6.38, 1.91), (5.72, 1.91),
                   (5.72, 1.344), (5.02, 1.344)]
        solid([(-3.37, s*y, z) for y, z in profile], (6.74, 0, 0), 'pier', .71)
        box((0, s*5.375, 1.335), (6.9, .72, .135), 'pier', .84, .025)
        box((0, s*4.886, .207), (6.76, .24, .406), 'pier', (.25, .33, .18), .018)
        box((0, s*6.92, .938), (6.18, 1.36, 1.876), 'dust', .56, .04)
        # The short approach slopes start beyond the level deck contract.
        solid([(-2.6, s*y, z) for y, z in ((7.5, 1.84), (7.6, 1.84),
               (7.6, 1.977), (7.5, 2.0))], (5.2, 0, 0), 'road', .84)
        for t in (-1, 1):
            x, y = t*3.05, s*5.4
            for z in (1.43, 1.656):
                box((x, y, z), (.59, .49, .059), 'steel', .74, .011)
            rod((x-.25, y, 1.54), (x+.25, y, 1.54), .112, 'steel', RUST, 12)
            for a in (-.182, .182):
                box((x+a, y, 1.536), (.062, .33, .21), 'steel', .96, .018)
            beam((t*3.214, s*5.86, .84), (t*3.55, s*7.53, .84), .318, 1.68, 'pier', .77, .032)
            beam((t*3.214, s*5.86, 1.71), (t*3.55, s*7.53, 1.71), .36, .112, 'pier', .91, .018)
            solid([(t*2.9, s*a, h) for a, h in [(6.12, 0), (7.57, 0), (7.57, 1.61), (6.12, 1.86)]],
                  (t*.5, 0, 0), 'dust', .59)
            for j in range(23):
                x, y = t*U(2.48, 3.49), s*U(4.41, 5.8)
                d = U(.085, .275)
                blob((x, y, d*.73), (d, d*.83, d*.54), 'dust', U(.37, .9),
                     7, 4, .2, .76, rotation(U(0, pi)), False)


def roadway():
    group('bridge-deck')
    # Radial topology leaves a real hole in the carriageway, with road UVs
    # independent of the crater tessellation. Each corner is explicitly sampled.
    o = V((-.7, 3.8, 0))
    corners = [V((x, y, 2)) for x, y in [(-2.6, -7.5), (2.6, -7.5), (2.6, 7.5), (-2.6, 7.5)]]
    outer = [p.lerp(corners[(i+1) % 4], j/12) for i, p in enumerate(corners) for j in range(12)]
    prev = B.verts(outer)
    lower = B.verts([(p.x, p.y, 1.879) for p in outer])
    join_rings(lower, prev, 'road', .44)
    B.face(lower[::-1], 'road', .37)
    angles = [math.atan2(p.y-o.y, p.x-o.x) for p in outer]
    irregular = [U(.83, 1.09) for _ in angles]
    for radius, z, tint in [(1.08, 2, 1.), (.783, 2.003, .34), (.625, 2.043, .14),
                            (.53, 1.984, .24), (.455, 1.897, .085)]:
        ring = B.verts([o+V((cos(a)*radius*q, sin(a)*radius*q, z+(U(-.038, .041) if z==2.043 else 0)))
                        for a, q in zip(angles, irregular)])
        join_rings(prev, ring, 'road', tint)
        prev = ring
        if radius == 1.08:
            # Keep the driving mesh at exactly 2 m. The raised broken rim
            # belongs to the shell strike, sharing the deck's perimeter loop.
            boundary = [v.co.copy() for v in prev]
            group('Shell strike • crater lip')
            prev = B.verts(boundary)
    B.face(prev, 'road', .045)
    group('Shell strike • exposed deck')
    for j in range(-2, 3):
        p = j*.152
        rod((-.7+p, 3.38, 1.936), (-.7+p, 4.22, 1.936), .012, 'iron', RUST, 5)
        rod((-1.15, 3.8+p, 1.95), (-.25, 3.8+p, 1.95), .012, 'iron', RUST, 5)
    for i in range(43):
        a, d, r = U(0, tau), U(.63, 1.45), U(.036, .127)
        blob((-.7+d*cos(a), 3.8+d*sin(a), 2.016), (r, r*.75, r*.49), 'road', U(.21, .87),
             5, 3, .23, .72, rotation(a), False)
    group('Deck • stringers, kerbs and walkways')
    for j in range(-2, 3):
        girder((j*1.24, -5.8, 1.796), (j*1.24, 5.8, 1.796), .18, .191, .023)
    for j in range(-3, 4):
        girder((-3.18, j*1.8, 1.68), (3.18, j*1.8, 1.68), .253, .277)
    for s in (-1, 1):
        x = s*2.775
        for i in range(15):
            box((x, i-7, 2.018), (.355, .992, .284), 'pier', U(.72, .98), .014)
        for z in (2.55, 2.922):
            rod((s*2.736, -7.48, z), (s*2.736, 7.48, z), .03, 'steel', 1., 8)
        for j in range(-10, 11):
            y = j*.74
            rod((s*2.736, y, 2.142), (s*2.736, y, 2.92), .026, 'steel')
            if j < 10:
                beam((s*2.736, y, 2.54), (s*2.736, y+.74, 2.906), .024, .031, 'steel')
        box((0, s*5.75, 2.002), (5.194, .054, .009), 'steel', .56)


def gusset(x, y, z, top):
    # Scalloped chamfered edges and staggered rows of domed hot rivets.
    h = -1 if top else 1
    shape = [(-.375, -.127), (.375, -.127), (.408, -.076), (.408, .108),
             (.161, .378), (-.161, .378), (-.408, .108), (-.408, -.076)]
    s = 1 if x > 0 else -1
    for t in (-1, 1):
        outer = x+s*t*.169
        solid([(outer, y+u, z+h*v) for u, v in shape], (s*t*.034, 0, 0), 'steel', 1.)
        for u, v in [(-.32, -.047), (-.16, -.047), (0, -.047), (.16, -.047), (.32, -.047),
                     (-.28, .077), (0, .077), (.28, .077), (-.109, .222), (.109, .222),
                     (-.083, .31), (.083, .31)]:
            p = V((outer+.03*s*t, y+u, z+h*v))
            tube([p, p+V((.022*s*t, 0, 0)), p+V((.03*s*t, 0, 0))],
                 [.033, .029, .016], 'steel', U(.94, 1.35), 6, caps=False)
            # Close the small crown of the rivet.
            end = p.x+.03*s*t
            disk = [(end, p.y+.016*cos(i*tau/6), p.z+.016*sin(i*tau/6)) for i in range(6)]
            B.face(B.verts(disk[::s*t]), 'steel', 1.24)


def truss():
    group('Pratt • paired chords, eye bars and laced posts')
    for s in (-1, 1):
        x = 3.05*s
        for t in (-1, 1):
            girder((x+.09*t, -5.4, 2.05), (x+.09*t, 5.4, 2.05), .147, .261, .03)
            girder((x, t*5.4, 2.05), (x, t*3.6, 5.15), .33, .297, .042)
        girder((x, -3.6, 5.15), (x, 3.6, 5.15), .354, .277, .039)
        box((x, 0, 5.303), (.293, 7.23, .041), 'steel', 1.23, .009)
        for j in range(-2, 3):
            y = 1.8*j
            for t in (-1, 1):
                box((x, y+t*.111, 3.6), (.23, .041, 3.09), 'steel', .92)
                for i in range(12):
                    v = .102*(-1)**i
                    beam((x+t*.093, y+v, 2.16+i*.24), (x+t*.093, y-v, 2.4+i*.24), .035, .046, 'steel', 1.1)
        for a, b in [(-2, -1), (-1, 0), (2, 1), (1, 0), (0, -1), (0, 1)]:
            for t in (-1, 1):
                xx = x+t*(.116 if a else .058)
                beam((xx, 1.8*a, 5.15), (xx, 1.8*b, 2.05), .037, .122 if a else .079, 'steel', .91)
    group('Pratt • gussets and rivets')
    for x in (-3.05, 3.05):
        for j in range(-3, 4):
            gusset(x, j*1.8, 2.05, False)
            if abs(j) != 3:
                gusset(x, j*1.8, 5.15, True)
    group('Portal knees and wind bracing')
    for j in range(-2, 3):
        y = j*1.8
        girder((-3.05, y, 5.124), (3.05, y, 5.124), .19, .252 if abs(j)==2 else .144, .026)
        if j < 2:
            for t in (-1, 1):
                rod((-2.96*t, y, 5.173+.03*t), (2.96*t, y+1.8, 5.173+.03*t), .032, 'steel')
        if abs(j) == 2:
            for s in (-1, 1):
                girder((s*3.04, y, 4.13), (s*1.99, y, 5.11), .162, .144, .025)
                for i in range(4):
                    u = 2.24+i*.196
                    beam((s*u, y, 5.039), (s*(u+.16), y, 5.1-(u-1.88)*.91), .046, .052, 'steel')


def checkpoint():
    group('Roadblock • chicane and checkpoint')
    for x, y, angle in [(1.42, -4.24, -.35), (-1.46, -.86, .34), (1.44, 2.24, -.36)]:
        rot, origin = rotation(angle), V((x, y, 2))
        def p(a, b, h):
            return origin+rot@V((a, b, h))
        profile = [(-.316, .104), (.316, .104), (.316, .18), (.14, .44),
                   (.097, .797), (.064, .83), (-.064, .83), (-.097, .792), (-.14, .44), (-.316, .18)]
        solid([p(-.94, b, h) for b, h in profile], rot@V((1.88, 0, 0)), 'pier', .97)
        for a, w in [(-.776, .328), (0, .68), (.776, .328)]:
            box(p(a, 0, .053), (w, .627, .106), 'pier', .65, .009, rot)
        for s in (-1, 1):
            tube([p(s*.55+a, 0, z) for a, z in [(-.075, .8), (-.063, .9), (0, .934), (.063, .9), (.075, .8)]],
                 .014, 'iron', RUST, 6)
            for i in range(4):
                a = -.81+i*.455
                quad([p(a, s*.141, .445), p(a+.17, s*.141, .445), p(a+.37, s*.102, .768),
                      p(a+.2, s*.102, .768)][::-s], 'iron', (.82, .53, .08))
        for j in range(7):
            blob(p(U(-.87, .87), U(-.45, -.31), .039), (.065, .05, .033), 'pier', .67, 5, 3, .16, .66, smooth=False)
    for s in (-1, 1):
        x, y = 1.69*s, s*5.77
        sandbags(x, y, 2, 4, 3, pi if s < 0 else 0, .83)
        crate(x, y+.59*s, 2, .14)
        o = V((-1.56*s, y+.44*s, 2.625))
        for d in [V((.54, .24, .55)), V((-.54, -.24, .55)), V((-.31, .76, .08))]:
            girder(o-d, o+d, .145, .161, .029, (.84, .46, .27))
        box(o, (.286, .263, .245), 'steel', .92, .017)


def bridge():
    random.seed(719)
    river()
    roadway()
    truss()
    checkpoint()


# The clearing and each tree share the same analytic height field. Heights
# include the root mounds, but roll off smoothly at the island boundary.
BIRCHES = [(-3.82, -2.46, 5.53), (-2.79, 2.85, 6.33), (.54, 2.81, 6.76),
           (3.34, 1.01, 5.98), (2.58, -2.86, 5.74)]
PINES = [(-4.22, .63, 6.86), (-.96, 4.58, 6.19), (3.03, 3.38, 7.28), (4.63, -1.27, 6.37)]
ROCKS = [(-2.94, -.79, .84), (-2.11, -3.58, .69), (2.12, 1.99, .77),
         (3.95, -2.34, .63), (.87, 4.37, .72)]


def ground(x, y):
    r = math.hypot(x, y)
    fade = max(0., min(1., (6.1-r)/1.21))
    t = min(1., max(0., (r-1.28)/1.15))
    h = .044+.009*sin(x*2+y)+.008*cos(y*3)
    h += t*(.142+.055*sin(2*x+y)+.056*sin(2.4*y-x)+.036*cos(x*5-y*3)+.023*sin(9*x+4*y))
    for a, b, _ in BIRCHES+PINES:
        h += .204*math.exp(-3.87*((x-a)**2+(y-b)**2))
    h += .106*math.exp(-12*(y+1.56-.21*x*x)**2-1.06*x**4)
    return max(.023, h)*fade*fade*(3-2*fade)


def radial(a, distance, h=0):
    return V((distance*cos(a), distance*sin(a), h))


def terrain():
    group('Duff • clearing and root mounds')
    center = B.verts([(0, 0, ground(0, 0))])[0]
    count = 68
    for j in range(1, 29):
        pts = []
        for i in range(count):
            angle = (i+.16*(j % 2))*tau/count
            r = 6.1*j/28
            if j < 28:
                r += U(-.044, .044)
            x, y = r*cos(angle), r*sin(angle)
            pts.append((x, y, 0 if j == 28 else ground(x, y)))
        ring = B.verts(pts)
        for i in range(count):
            k = (i+1) % count
            col = U(.84, 1.03) if j < 27 else .57
            if j == 1:
                B.face([center, ring[i], ring[k]], 'soil', col, True)
            else:
                B.face([prev[i], ring[i], ring[k], prev[k]], 'soil', col, True)
        prev = ring
    group('Glacial erratics')
    for x, y, size in ROCKS:
        o = V((x, y, ground(x, y)))
        planes = [(radial(i*2.4, 1, U(-.3, 1)).normalized(), U(.69, .93)) for i in range(9)]
        def facet(p):
            scale = min([1.]+[d/max(.01, p.dot(n)) for n, d in planes])
            v = p*scale*U(.95, 1.046)
            v.z *= .71
            v.y *= .81
            v.z = max(-o.z/size+.018, v.z+.108)
            return o+v*size
        for j in range(9):
            a = -1.13+j*.294
            ring = B.verts([facet(radial(tau*(i+.24*(j % 2))/18, cos(a), sin(a))) for i in range(18)])
            if j:
                join_rings(prev, ring, 'granite', .61+j*.052, j in (2, 3, 6, 8))
            else:
                B.face(ring[::-1], 'granite', .46)
            prev = ring
        B.face(prev, 'granite', (.81, .94, .53))
        for j in range(5):
            a = U(0, tau)
            u, v = x+cos(a)*size*.81, y+sin(a)*size*.75
            d = U(.069, .184)
            blob((u, v, ground(u, v)+.032), (d, d*.74, d*.5), 'granite', .73, 6, 3, .22, .7, smooth=False)


def deadfall():
    group('Deadfall • peeling bark and polypores')
    a, b = V((-4.17, 2.07, .401)), V((-.95, 1.65, .343))
    direction = (b-a).normalized()
    across = direction.cross(Z).normalized()
    up = across.cross(direction).normalized()
    # A fibrous irregular rim, annular end grain and a recessed hollow.
    tube([a, a.lerp(b, .42)+Z*.034, b-direction*.15], [.219, .194, .173], 'birch', .91, 14, caps=False)
    circles = []
    for length, radius in [(-.17, .173), (.012, .168), (.012, .119), (-.211, .094)]:
        pts = []
        for i in range(18):
            t = i*tau/18
            d = length+U(-.071, .083) if length > 0 else length
            pts.append(b+direction*d+(across*cos(t)-up*sin(t))*radius*U(.94, 1.06))
        ring = B.verts(pts)
        if circles:
            join_rings(circles[-1], ring, 'birch' if len(circles)==1 else 'timber', (1., .92, .79) if length>0 else .21)
        circles.append(ring)
    B.face(circles[-1], 'timber', .06)
    rod(a, a+direction*.035, .211, 'timber', .52, 14)
    for j in range(8):
        p = a.lerp(b, U(.1, .84))+across*U(.116, .194)+Z*U(.012, .13)
        d = U(.056, .114)
        blob(p, (d, d, d*.32), 'timber', (.75, .51, .31), 8, 4, .06)
        blob(p-Z*.019, (d*.94, d*.93, d*.16), 'wall', .92, 7, 3)
    for j in range(7):
        p = a.lerp(b, .09+j*.114)+Z*.191
        blob(p, (.265, .13, .057), 'soil', (.54, .88, .29), 8, 4, .18, .77, rotation(-.24))
        start = p+across*.074
        tube([start, start+across*.08-Z*.027, start+across*.14-Z*.1], [.037, .029, .017], 'birch', .96, 5)
    tube([a.lerp(b, .35), a.lerp(b, .35)+V((.03, .19, .26)), a.lerp(b, .35)+V((.09, .24, .44))],
         [.092, .069, .047], 'birch', .86, 7)


def roots(x, y, kind, size):
    origin = V((x, y, ground(x, y)-.08))
    for i in range(5):
        a = i*tau/5+U(-.39, .39)
        pts = [origin+Z*.31]
        for d in (.225, .42, .69):
            p = origin+radial(a+U(-.18, .18), d)
            p.z = ground(p.x, p.y)+.044-d*.09
            pts.append(p)
        tube(pts, [size*.71, size*.58, size*.34, .018], kind, .68, 6, base=True)
    return origin


def birch_pad(p, a, width, depth, h, tint):
    """Lobed foliage shell with a ragged skirt of individual leaf sprays."""
    rot = rotation(a)@rotation(U(-.41, .18), 'Y')
    def pt(t, r, v):
        return p+rot@V((width*r*cos(t), depth*r*sin(t), h*v))
    low, high = B.verts([pt(0, 0, -.71), pt(.2, .14, 1.06)])
    n = 11
    for row, (radius, height) in enumerate(((.76, -.42), (1., .04), (.75, .59))):
        ring = B.verts([pt(tau*(i+row*.24)/n, radius*U(.71, 1.26), height+U(-.27, .26)) for i in range(n)])
        for i in range(n):
            j = (i+1) % n
            if row == 0:
                B.face([low, ring[j], ring[i]], 'gold', tint*.46, True)
            else:
                B.face([prev[i], prev[j], ring[j], ring[i]], 'gold', tint*(.56+row*.20)*U(.74, 1.12), True)
            if row == 1 and i % 2 == 0:
                t = (i+.69)*tau/n
                tip = B.verts([pt(t, U(1.04, 1.29), U(-.79, -.33))])[0]
                B.face([ring[i], tip, ring[j]], 'gold', tint*.84)
                # Paired leaflets break up the broad silhouette of a spray.
                for sign in (-1, 1):
                    pivot = tip.co.lerp(ring[i].co, .21)
                    end = tip.co+V((.093*cos(t+sign), .093*sin(t+sign), -.085))
                    wing = radial(t+pi*.5, .049)
                    B.face(B.verts([pivot-wing, end, pivot+wing]), 'gold', tint*.92)
            if row == 2:
                B.face([ring[i], ring[j], high], 'gold', tint*1.09, True)
        prev = ring


def birch_tree(idx, x, y, height):
    group(f'Birch • stem {idx:02}')
    o = roots(x, y, 'birch', .173)
    lean = radial(U(0, tau), U(.21, .51))
    def stem(t):
        return o+Z*(height*t)+lean*t+V((.094*sin(8*t), .081*sin(11*t), 0))
    ts = (0, .048, .18, .34, .48, .61, .76, .9, 1.)
    tube([stem(t) for t in ts], [.249, .163, .131, .105, .09, .075, .058, .037, .014],
         'birch', 1., 10, base=True)
    pads = []
    phase = U(0, tau)
    for i in range(4):
        a = phase+i*2.396+U(-.22, .22)
        start = stem(.421+i*.049)
        d, h = U(.73, 1.15), U(1.37, 2.01)
        path = [start, start+radial(a, .31*d, .29*h), start+radial(a-.13, .69*d, .54*h),
                start+radial(a+.065, .89*d, .83*h), start+radial(a, d, h)]
        tube(path, [.081, .064, .051, .036, .015], 'birch', .91, 7)
        pads.append((path[-1], a))
        for j in range(3):
            b = a+(-1)**j*U(.51, 1.42)
            start = path[1+j]
            mid = start+radial(b, U(.26, .44), U(.18, .42))
            end = mid+radial(b+.24, U(.23, .47), U(.19, .46))
            tube([start, mid, end], [.037, .022, .007], 'birch', .79, 5)
            pads.append((end, b))
            if j == 1:
                pads.append((mid, a))
    for i in range(7):
        a = phase+2.399*i
        p = stem(.713+i*.044)
        tip = p+radial(a, .69-.071*i, .19)
        tube([p, tip], [.038, .012], 'birch', .92, 5)
        pads.append((tip, a))
    group(f'Canopy_Birch_{idx:02}')
    for p, a in pads:
        size = U(.43, .748)
        shade = U(.72, 1.19)
        birch_pad(p, a, size, size*U(.61, .91), size*U(.59, .94),
                  np.array([shade, shade*U(.62, 1.18), shade*U(.57, 1.13)]))


def bough(o, a, length, width, fall, tint):
    """Ridged, swept pine spray. Split serrated edges droop below the spine."""
    def point(t, w, h):
        curve = -fall*(1-(1-t)**2)+length*.16*t**6
        return o+radial(a, length*t, curve+h)+radial(a+pi/2, w*width)
    start = B.verts([point(0, 0, 0)])[0]
    for j in range(1, 8):
        t = j/8
        reach = sin(pi*t)**.61*(1.19 if j % 2 else .69)
        shape = [(-1, -.42), (0, .48), (1, -.42), (0, -.72)]
        ring = B.verts([point(t+(U(-.05, .09) if w else 0), reach*w*U(.78, 1.17),
                              width*reach*h+U(-.035, .035)) for w, h in shape])
        if j == 1:
            for i in range(4):
                B.face([start, ring[i], ring[(i+1) % 4]], 'needles', tint*.61, True)
        else:
            for i in range(4):
                b = (i+1) % 4
                B.face([prev[i], ring[i], ring[b], prev[b]], 'needles', tint*(1.07 if i < 2 else .57), True)
            if j % 2:
                for i, s in [(0, -1), (2, 1)]:
                    tip = B.verts([point(t+.091, s*reach*1.34, -width*U(.74, 1.17))])[0]
                    B.face([prev[i], ring[i], tip][::s], 'needles', tint*.91)
        prev = ring
    end = B.verts([point(1.05, .02, .043)])[0]
    for i in range(4):
        B.face([ring[i], end, ring[(i+1) % 4]], 'needles', tint, True)


def pine_tree(idx, x, y, height):
    group(f'Pine • stem {idx:02}')
    o = roots(x, y, 'pine', .206)
    lean = radial(U(0, tau), .22)
    def stem(t):
        return o+Z*(height*t)+lean*t*t+radial(t*6, .056*t)
    tube([stem(t) for t in (0, .048, .19, .39, .63, .81, .94, 1)],
         [.287, .198, .157, .122, .088, .052, .029, .008], 'pine', .94, 10)
    phase = U(0, tau)
    pads = []
    for j in range(7):
        t = .354+.101*j
        for i in range(5+(j % 2)):
            a = phase+tau*i/(5+j % 2)+j*2.39+U(-.16, .16)
            p = stem(t+U(-.037, .032))
            length = (1.72-j*.162)*U(.84, 1.13)
            fall = length*U(.21, .39)
            if i < 2:
                tube([p, p+radial(a, length*.43, -fall*.68), p+radial(a, length*.81, -fall*.93)],
                     [.058-.005*j, .032-.003*j, .009], 'pine', .78, 6)
            pads.append((p, a, length, length*.334, fall, U(.83, 1.12)+j*.037))
    for j in range(3):
        a = phase+j*2.4
        p = stem(.21+j*.034)
        tube([p, p+radial(a, .32, -.09), p+radial(a+.22, .62, -.04)], [.044, .026, .009], 'pine', .78, 5)
    group(f'Canopy_Pine_{idx:02}')
    for args in pads:
        bough(*args)
    for i in range(4):
        bough(stem(.957), phase+i*pi*.5, .32, .14, -.282, 1.31)


def understory():
    group('Bracken and tuft grass')
    for j in range(142):
        x, y, _ = pick(BIRCHES+PINES+ROCKS)
        a, r = U(0, tau), U(.38, 1.19)
        x, y = x+r*cos(a), y+r*sin(a)
        if not 1.82 < math.hypot(x, y) < 5.69:
            continue
        o = V((x, y, ground(x, y)-.019))
        for i in range(8):
            a = U(0, tau)
            w = radial(a+pi/2, U(.012, .026))
            tip = o+radial(a, U(.064, .29), U(.11, .39))
            mid = o.lerp(tip, .52)+Z*.068
            vs = B.verts([o-w, o+w, mid+w*.65, mid-w*.65, tip])
            c = pick(((.51, .63, .24), (.65, .57, .21), (.72, .4, .18)))
            B.face(vs[:4], 'wall', c)
            B.face([vs[3], vs[2], vs[4]], 'wall', c)
        if j % 5 == 0:
            for i in range(5):
                a = i*2.399+j
                prev = o
                for q in range(1, 6):
                    t = q/5
                    p = o+radial(a, t*.4, .21*sin(t*2.44)+t*.083)
                    for s in (-1, 1):
                        tip = p+radial(a+s*.94, (.121-.059*t), .025)
                        B.face(B.verts([prev, p, tip][::s]), 'gold', (.79, .62, .38))
                    prev = p


def forest():
    random.seed(412)
    terrain()
    deadfall()
    understory()
    group('Recon scrape • fieldworks')
    sandbags(0, -1.54, .127, 5, 2, scale=.86)
    crate(-1.33, -.82, .091, -.43)
    for s in (-1, 1):
        p = V((s*.54, -1.675, .18))
        tube([p, p+V((s*.46, .13, .068)), p+V((s*.81, .29, .03))], [.026, .017, .008], 'pine', .71, 5)
        for i in range(3):
            bough(p+V((s*.18*i, .048*i, .049)), (0 if s>0 else pi)+s*U(-.48, .48), .489, .143, .044, .9)
    for i, tree in enumerate(BIRCHES, 1):
        birch_tree(i, *tree)
    for i, tree in enumerate(PINES, 1):
        pine_tree(i, *tree)


def main():
    setup()
    results = []
    for state in ('intact', 'cutaway2', 'cutaway1', 'rubbled'):
        apartment(state)
        results.append(save('apartment_'+state))
    bridge()
    results.append(save('bridge'))
    forest()
    results.append(save('forest'))
    for tri, lo, hi, invalid in results:
        assert 18000 <= tri <= 45000 and not invalid
        assert abs(lo[1]) < .0001 and max(abs((lo+hi)[[0, 2]])) < 1.05


if __name__ == '__main__':
    main()
