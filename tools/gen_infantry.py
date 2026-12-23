"""Iron Crossing | static, metre-scale infantry sets for Blender 4.5 LTS.

blender -b -P tools/gen_infantry.py                # build, audit and render
blender -b -P tools/gen_infantry.py -- --preview  # render from existing GLBs
blender -b -P tools/gen_infantry.py -- --no-preview
"""
from pathlib import Path
import json
import math
from math import cos, sin, pi, sqrt
import struct
import sys
import tempfile
import time

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
MODELS = HERE.parent / "assets" / "models"
PREVIEW = HERE / "infantry_preview.png"
POSES = ("standing", "crouched", "prone", "sprint", "atgm")
V = Vector
X, F, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
TAU = 2 * pi
M = {}
PACKED_MAPS = {}


def rgb(h):
    return np.array(list(bytes.fromhex(h)), dtype=np.float32)


def linear(h):
    return tuple(float(t) for t in ((rgb(h) / 255 + .055) / 1.055) ** 2.4) + (1.,)


def material(key, name, color, rough=.75, metal=0., emission=0.):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = linear(color)
    mat.use_backface_culling = True
    bs = mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = linear(color)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = rough
    if emission:
        bs.inputs['Emission Color'].default_value = linear(color)
        bs.inputs['Emission Strength'].default_value = emission
    M[key] = mat
    return mat


def tile(folder, key, kind, east=False):
    """Tileable value noise, woven relief and a packed glTF ORM texture."""
    n = 1024
    rng = np.random.default_rng(137 + 17 * east + len(kind))
    y, x = np.indices((n, n), dtype=np.float32)
    def noise(k, ky=None):
        a = rng.standard_normal((ky or k, k), dtype=np.float32)
        # Include neighbours across the repeat boundary when resampling.
        pad = np.pad(a, 2, mode='wrap')
        return np.asarray(Image.fromarray(pad).resize((n, n), Image.Resampling.BICUBIC,
                          box=(2, 2, a.shape[1]+2, a.shape[0]+2)))
    def paint(color, mask):
        col[mask] = rgb(color)
    def thread(t, period, width):
        return np.maximum(0, 1-np.abs((t+period/2) % period-period/2)/width)
    grain = rng.standard_normal((n, n), dtype=np.float32)
    weave = (np.cos(TAU*x/4)*np.sin(TAU*y/8) + np.cos(TAU*y/4)*np.sin(TAU*x/8))
    dye = noise(45)*2.5 + noise(174)*2 + grain*3
    relief = .085*weave + grain*.032
    rough, metal = 201, 0
    col = np.empty((n, n, 3), np.float32)
    if kind == 'uniform':
        if east:
            col[:] = rgb('394932')
            for i, c in enumerate(('243827','53603b','1c3025','88825a','405338','283423')):
                a = noise(9+i*5) + .62*noise(36) + .47*noise(92) + .23*noise(180)
                a = a[::4, ::4].repeat(4, 0).repeat(4, 1)[:n, :n]
                paint(c, a > (.32, .58, .87, 1.38, .77, 1.16)[i])
        else:
            col[:] = rgb('84795b')
            for i, c in enumerate(('696747','a69877','50563d','806249','443d30','c4b693')):
                k = (6, 8, 9, 12, 18, 26)[i]
                a = noise(k, k*2) + .45*noise(3*k, 5*k) + .18*noise(9*k, 10*k)
                paint(c, a > (.15,.48,.32,.67,1.19,1.48)[i])
            dye += 7*noise(7,14)
        rip = thread(x, 32, 1.7)+thread(y, 32, 1.7)
        dye += rip*5 + weave*2.8
        relief += rip*.21 + .11*noise(53)
        # Diagonal puckering where the cloth bunches near the knee and hem.
        wrinkle = np.sin(TAU*(15*y/n+4*x/n)+1.6*noise(12))
        relief += .61*wrinkle*(1+np.cos(TAU*3*y/n))
        dye += 4*wrinkle
        mud = np.clip(0.69 - (1-y/n)*4.7 + .16*noise(27) + .09*noise(120), 0, .86)
        col += (rgb('796447')-col)*mud[...,None]
        relief += mud*(.23 + grain*.056)
    elif kind == 'vest':
        col[:] = rgb('414933' if east else '796b4e')
        # Woven 25 mm rows with rolled edges and interrupted bar tacks.
        edge = thread(y, 64, 8)
        tack = thread(x, 128, 3)*(np.abs((y+32)%64-32)<25)
        seam = thread(y-9, 64, 1.7)*(x%8<5) + thread(y+9, 64, 1.7)*(x%8<5)
        dye += 3*weave - 34*edge - tack*21 + 19*seam + noise(8)*4
        relief += -1.63*edge - 1.05*tack + .47*seam - .43*np.cos(TAU*y/64)
    elif kind == 'burlap':
        col[:] = rgb('907a53')
        warp = np.sin(TAU*x/8 + .25*noise(32))
        weft = np.sin(TAU*y/8 + .25*noise(29))
        basket = np.maximum(warp, weft) + .65*np.sin(TAU*x/16)*np.sin(TAU*y/16)
        relief = basket*.25 + noise(44)*.15 + grain*.065
        dye += basket*11 + noise(9)*8 + noise(70)*5
        rough = 223
    else:
        col[:] = rgb('373c3e')
        scratches = np.maximum(0, noise(7, 512)+noise(41)-2.06)
        dye = 2*grain + noise(22)*3 + scratches*31
        relief = grain*.018 - scratches*.135
        # Wear polishes the phosphated finish along tool marks.
        rough = 132 - 32*scratches
        metal = np.clip(179+noise(28)*12+scratches*53, 0, 255)
    color = np.clip(col + dye[...,None], 0, 255).astype('uint8')
    # Sobel in image coordinates. Image rows run opposite to UV +V.
    def sobel(axis):
        a = np.roll(relief, -1, axis) - np.roll(relief, 1, axis)
        return (np.roll(a, 1, 1-axis)+2*a+np.roll(a, -1, 1-axis))*.25
    normal = np.stack((-sobel(1), sobel(0), np.ones_like(x)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    normal = np.rint(127.5*(normal+1)).astype('uint8')
    orm = np.empty_like(color)
    orm[:,:,0], orm[:,:,2] = 255, metal
    orm[:,:,1] = np.clip(rough+.85*dye+noise(62)*5, 12, 255).astype('uint8')
    mat = material(key, key, 'ffffff')
    graph = mat.node_tree
    bs = graph.nodes.get('Principled BSDF')
    def texture(label, array, ypos):
        path = folder / (key+'_'+label+'.png')
        # Index the fine grain before lossless PNG packing. Preserve a full
        # 1024px weave and share the same maps with the smaller JPEG builds.
        img = Image.fromarray(array)
        if isinstance(path, Path):
            if label=='ORM':
                # Quantize roughness/metal variations below a perceptible step.
                img = Image.fromarray((np.rint(array/8)*8).clip(0,255).astype('uint8'))
            levels = 256 if label=='Normal' or kind=='uniform' else 64
            img = img.quantize(levels, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        img.save(path, compress_level=6)
        img = bpy.data.images.load(str(path))
        if label != 'BaseColor':
            img.colorspace_settings.name = 'Non-Color'
        img.pack()
        node = graph.nodes.new('ShaderNodeTexImage')
        node.location = (-760, ypos)
        node.image = img
        return node.outputs['Color']
    link = graph.links.new
    link(texture('BaseColor', color, 420), bs.inputs['Base Color'])
    normal_node = graph.nodes.new('ShaderNodeNormalMap')
    normal_node.location = (-380, -280)
    link(texture('Normal', normal, -280), normal_node.inputs['Color'])
    link(normal_node.outputs[0], bs.inputs['Normal'])
    split = graph.nodes.new('ShaderNodeSeparateColor')
    split.location = (-380, 70)
    link(texture('ORM', orm, 70), split.inputs[0])
    link(split.outputs['Green'], bs.inputs['Roughness'])
    link(split.outputs['Blue'], bs.inputs['Metallic'])
    PACKED_MAPS[key] = (folder / (key+'_ORM.png')).read_bytes()


def palette(folder):
    for east, label in enumerate(('Orelia', 'Severia')):
        tile(folder, label+' ripstop', 'uniform', east)
        tile(folder, label+' PALS', 'vest', east)
    tile(folder, 'Sackcloth', 'burlap')
    tile(folder, 'Parkerized steel', 'steel')
    for args in [
        ('sole','Vibram','1b1b19'), ('boot','Waxed leather','514334'),
        ('black','Polymer','1e2324',.55), ('edge','Burnished edges','535b5b',.39,.62),
        ('lens','Coated optics','265063',.16,.54), ('glass','Smoked ballistic glass','1c292b',.19,.52),
        ('glint','Lens reflection','739296',.19,.6), ('flesh','Skin','a16a4d',.83),
        ('helmet','6B47 olive enamel','434f38',.72), ('strap','Charcoal webbing','242920',.85),
        ('lip','Shadow','55382b'), ('knit','Balaclava','30362b'), ('glove','Glove suede','4a4435'),
        ('stitch','Burlap seam','796342'), ('tube','Launcher enamel','505637',.72,.15),
        ('clamp','Launcher hardware','303635',.54,.48), ('trim','Oxide brass','b29a56',.51,.53)
    ]:
        material(*args)
    M['flesh'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.
    for e, tag in enumerate(('West','East')):
        c = ('efae19','c52830')[e]
        material(tag+'Tape',tag+' recognition tape', c,.62,.02,.065)
        material(tag+'Ring',tag+' perimeter',('d99614','d12232')[e],.45,.64,.055)
        material(tag+'Web',tag+' webbing',('514e32','313e2a')[e])
        material(tag+'Pad',tag+' armour',('736946','445037')[e],.58)
        material(tag+'Cord',tag+' bindings',('a8976e','79825b')[e])


class Frame:
    """Right, forward, up in the modeller's local coordinates."""
    def __init__(self, p, x=X, y=F, z=Z):
        self.p, self.x, self.y, self.z = V(p), x, y, z

    def __call__(self, x=0., y=0., z=0.):
        return self.p + self.x*x + self.y*y + self.z*z

    def at(self, *v):
        return Frame(self(*v), self.x, self.y, self.z)

    def pitch(self, a):
        return Frame(self.p, self.x, self.y*cos(a)+self.z*sin(a), self.z*cos(a)-self.y*sin(a))

    def yaw(self, a):
        return Frame(self.p, self.x*cos(a)-self.y*sin(a), self.y*cos(a)+self.x*sin(a), self.z)


def axis(p, d, ref=X):
    z = d.normalized()
    if abs(z.dot(ref)) > .985:
        ref = F if abs(z.y) < .9 else Z
    y = z.cross(ref).normalized()
    return Frame(p, y.cross(z), y, z)


def segment(a, b, ref=X):
    return axis(a, b-a, ref), (b-a).length


def contact_shading(mesh, ring, patina):
    """Cosine-weighted Fibonacci rays, once per split normal at each vertex."""
    shade = mesh.color_attributes.new(name='Dye', type='BYTE_COLOR', domain='CORNER')
    rgba = np.ones((len(mesh.loops),4),np.float32)
    if not ring:
        tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                                    [p.vertices[:] for p in mesh.polygons], all_triangles=True)
        rays = []
        for i in range(14):
            a = i*2.39996323
            t = (i+.5)/14
            rays.append((sqrt(1-t)*cos(a),sqrt(1-t)*sin(a),sqrt(t)))
        cache = {}
        normals = mesh.corner_normals
        for i, loop in enumerate(mesh.loops):
            n = normals[i].vector
            key = (loop.vertex_index,*n)
            if key not in cache:
                p = mesh.vertices[key[0]].co + n*.00085
                u = n.orthogonal().normalized()
                v = n.cross(u)
                occ = 0.
                for x,y,z in rays:
                    d = tree.ray_cast(p,u*x+v*y+n*z,.24)[3]
                    if d is not None:
                        occ += 1-d/.24
                cache[key] = 1-.53*occ/len(rays)
            rgba[i,:3] = cache[key] * patina.get(loop.vertex_index, 1.)
    shade.data.foreach_set('color',rgba.ravel())
    mesh.color_attributes.active_color = shade


class Surface:
    """Each section is (axial station, radii x/y [, centre x/y])."""
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.slots = []
        self.tris = 0
        self.weapon = None
        self.patina = {}

    def face(self, vertices, uv, mat, hard=False):
        face = self.bm.faces.new(vertices)
        face.smooth = True
        if mat not in self.slots:
            self.slots.append(mat)
        face.material_index = self.slots.index(mat)
        for loop, pair in zip(face.loops, uv):
            loop[self.uv].uv = pair
            if hard:
                loop.edge.smooth = False
        self.tris += len(vertices)-2

    def loft(self, w, rows, mat, n=8, *, bevel=0., caps=True, hard=False,
             scale=None, v0=.26, warp=None, phase=0., crease=(), dirty_hem=False, tone=None):
        if bevel:
            # Clipped, convex corners. The cross-section stays curved under taper.
            a = 1-bevel
            shape = [(-a,-1),(a,-1),(1,-a),(1,a),(a,1),(-a,1),(-1,a),(-1,-a)]
            if n == 6:
                shape = [(-1,-a),(0,-1),(1,-a),(1,a),(0,1),(-1,a)]
            elif n == 4:
                shape = [(-1,-1),(1,-1),(1,1),(-1,1)]
            else:
                n = 8
        else:
            shape = [(sin(TAU*i/n+phase), -cos(TAU*i/n+phase)) for i in range(n)]
        if scale is None:
            scale = {'vest':1.85, 'steel':3., 'Sackcloth':1.42}.get(mat if isinstance(mat,str) else mat[0], 1.23)
        rings, coords = [], []
        for j, row in enumerate(rows):
            h, rx, ry, dx, dy = (*row, 0., 0.)[:5]
            xy = [(rx*u+dx, ry*v+dy, h) for u,v in shape]
            if warp:
                xy = [warp(j,i,*pt) for i,pt in enumerate(xy)]
            coords.append(xy)
            rings.append([self.bm.verts.new(w(*pt)) for pt in xy])
            if tone:
                for i, vert in enumerate(rings[-1]):
                    self.patina[vert] = tone(j,i)
        # Arc-length UVs with a single seam along the rear generator.
        u = [0.]
        for i in range(n):
            length = sum((V(r[(i+1)%n])-V(r[i])).length for r in coords)/len(rows)
            u.append(u[-1]+length*scale)
        v = v0
        # The lower edge of the uniform swatch carries the dirt gradient.
        # Reverse V on the calves so it falls at the boot as well as the knee.
        if dirty_hem:
            v += scale*sum(sum((a.co-b.co).length for a,b in zip(lo,hi))/n
                           for lo,hi in zip(rings,rings[1:]))
            scale = -scale
        for j, (lo, hi) in enumerate(zip(rings, rings[1:])):
            vn = v + scale*sum((a.co-b.co).length for a,b in zip(lo,hi))/n
            for i in range(n):
                k = (i+1)%n
                self.face([lo[i],lo[k],hi[k],hi[i]],
                          [(u[i],v),(u[i+1],v),(u[i+1],vn),(u[i],vn)],
                          mat if isinstance(mat,str) else mat[j], hard)
                if j in crease:
                    self.bm.edges.get((lo[i],lo[k])).smooth = False
            v = vn
        if caps:
            for j, step in ((0,-1),(-1,1)):
                self.face(rings[j][::step], [(a*scale+.5,b*scale+.5) for a,b,_ in coords[j][::step]],
                          mat if isinstance(mat,str) else mat[j], True)

    def finish(self, name, origin=(0.,0.,0.), yaw=0.):
        bm = self.bm
        # In the soldier frame +X is anatomical right. Facing Blender -Y
        # places the right shoulder at world -X. Scenery is in formation space.
        soldier = name in ('Point', 'Left', 'Right')
        for vert in bm.verts:
            x,y,z = vert.co
            if soldier:
                x = -x
            vert.co = (origin[0]+cos(yaw)*x+sin(yaw)*y,
                       -(origin[1]+cos(yaw)*y-sin(yaw)*x), max(0.,z+origin[2]) if abs(z)<1e-6 else z+origin[2])
        if not soldier:
            bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        bm.normal_update()
        bm.verts.index_update()
        patina = {v.index: value for v, value in self.patina.items()}
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for key in self.slots:
            mesh.materials.append(M[key])
        mesh.update()
        if self.weapon:
            # Tag the exact point range before glTF splits hard edges and UVs.
            mask = mesh.attributes.new('_RIFLE','FLOAT','POINT')
            values = np.zeros(len(mesh.vertices),np.float32)
            values[slice(*self.weapon)] = 1.
            mask.data.foreach_set('value',values)
        contact_shading(mesh, name=='tactical-ring', patina)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def loft(*args, **kwargs):
    B.loft(*args, **kwargs)


def tube(a, b, r, mat, n=7, end=None, caps=True, **kw):
    w, l = segment(a,b)
    loft(w, [(0,r,r),(l,end or r,end or r)], mat,n,caps=caps and r >= .015,**kw)


def panel(w, size, mat, corner=.23, soft=False, **kw):
    a,b,c = (s*.5 for s in size)
    sides = 8 if max(size)>.13 else 6 if max(size)>.082 else 4
    if soft:
        rows = [(-c,.87*a,.85*b),(-c*.04,a,b),(c,.9*a,.88*b)]
    else:
        rows = [(-c,a,b),(c,a,b)]
    loft(w, rows, mat, sides, bevel=corner, hard=not soft, **kw)


def pad(w, a,b,c, mat,n=8):
    loft(w,[(-c,a*.63,b*.58),(-c*.22,a,b),(c*.49,a*.95,b*.92),(c,.62*a,.6*b)],mat,n)


def band(w, h, a, b, width, mat='web', n=8, **kw):
    loft(w,[(h-width/2,a,b),(h+width/2,a,b)],mat,n,caps=False,**kw)


def strip(w, rows, materials):
    """Open fabric patch following the angular stations of its supporting surface."""
    previous = None
    for j, row in enumerate(rows):
        current = [B.bm.verts.new(w(*p)) for p in row]
        if previous:
            v = .26+.04*j
            for i in range(len(current)-1):
                B.face([previous[i],previous[i+1],current[i+1],current[i]],
                       [(.06*i,v-.04),(.06*(i+1),v-.04),
                        (.06*(i+1),v),(.06*i,v)],materials[j-1])
        previous = current


def boot(px, py, pitch, yaw, lift, roll=0):
    # Ground the actual tread extrema, including a raised heel or a trailing toe.
    start = len(B.bm.verts)
    w = Frame((px,py,0)).yaw(yaw).pitch(pitch)
    if roll:
        # Ankle rotation lets the toes splay laterally and the calf lie flat.
        w = Frame(w.p,w.x*cos(roll)-w.y*sin(roll),w.y*cos(roll)+w.x*sin(roll),w.z)
    # Round last with a narrow arch and a broad toe box. The upper pulls
    # rearward over the instep, then flares into the padded collar.
    def last(j,i,x,y,z):
        t = y-.05
        arch = max(0.,1-abs(t+.033)/.066)
        toe = max(0.,(t-.062)/.089)
        return x*(1.14-.24*arch+.07*toe),y,z+.011*arch+.009*toe**2
    loft(w,[(-.081,.059,.151,0,.05),(-.06,.061,.151,0,.05),
            (-.052,.059,.149,0,.05)],['sole','boot'],16,warp=last,crease=(1,))
    for j,(y,r,d) in enumerate([(-.068,.041,.021),(-.024,.052,.022),
                                (.065,.063,.015),(.1,.063,.015),(.135,.056,.015),(.168,.043,.014)]):
        z = -.093+max(0,y-.132)*.19
        loft(w.at(0,y),[(z,r*.93,d*.9),(-.075,r,d)],'sole',6,bevel=.27,hard=True)
    loft(w,[(-.057,.067,.148,0,.05),(-.03,.066,.14,0,.047),
            (-.011,.064,.119,0,.032),(.009,.06,.092,0,.012),
            (.036,.055,.075,0,-.002),(.064,.052,.066,0,-.004),
            (.103,.058,.067,0,-.007)],'boot',12,
         warp=lambda j,i,x,y,z:(x*(1-.12*max(0,1-abs(y-.018)/.06)),y,z+.008*max(0,y-.13)/.07))
    loft(w.at(0,.122),[(-.053,.065,.077),(-.033,.064,.074),
            (-.015,.056,.057,0,-.01),(-.007,.045,.034,0,-.017)],'glove',10,caps=False)
    loft(w,[(-.049,.053,.052,0,-.048),(.016,.052,.047,0,-.046),
            (.063,.048,.038,0,-.038)],'boot',8,caps=False)
    loft(w,[(.064,.056,.065,0,-.005),(.078,.063,.072,0,-.006),
            (.105,.06,.07,0,-.006)],['sole','boot'],10)
    loft(w, [(-.009,.034,.014,0,.132),(.028,.035,.013,0,.084),
             (.084,.032,.011,0,.061)],'glove',6,bevel=.36)
    for j in range(5):
        d,z = [(.137,-.004),(.114,.013),(.093,.029),(.083,.046),(.074,.063)][j]
        for side in (-1,1):
            tube(w(-side*.035,d+.006,z-.005),w(side*.035,d-.006,z+.006),.0026,'sole',4)
    B.bm.verts.ensure_lookup_table()
    verts = B.bm.verts[start:]
    dz = lift-min(v.co.z for v in verts)
    for v in verts:
        v.co.z += dz
    # Keep the ankle pivots of the original stance rig even when a new toe
    # or heel lug changes the lowest point on a planted, pitched boot.
    ankle = {0:.093,-1.31:.2162478,-1.47:.099433,-.28:.1443721,
             -.46:.1716771,-1.15:.2196265,-1.52:.2101689,-.96:.2163539}
    return w.p + Z*(lift+ankle[pitch])


def stance(pose, i, s, pelvis):
    if pose == 'standing':
        step = s * (-1 if i != 1 else 1)
        knee = V((s*.173,.112+.103*step,.494))
        ankle = boot(.196*s,.175*step,0,s*.21,0)
    elif pose == 'crouched':
        if s == -1:
            knee = V((-.184-.017*i,.367-.015*i,.475-.009*i))
            ankle = boot(-.21-.03*i,.35+.025*i,0,-.14-.11*i,0)
        else:
            knee = V((.197,.148,.109))
            ankle = boot(.234,-.284,-1.31,.12,0)
    elif pose == 'prone':
        knee = V((s*(.202+.023*i),-.407,.086))
        ankle = boot(s*(.30+.038*i),-.817,-1.47,-s*.23,0,s*1.405)
    else:
        lead = s == (1,-1,1)[i]
        if lead:
            knee = V((.143*s,(.33,.235,.39)[i],(.566,.47,.65)[i]))
            ankle = boot(.155*s,(.20,.30,.09)[i],(-.28,0,-.46)[i],s*.06,(.012,0,.14)[i])
        else:
            knee = V((.139*s,(-.23,-.18,-.175)[i],(.49,.51,.48)[i]))
            ankle = boot(.157*s,(-.557,-.592,-.464)[i],(-1.15,-1.52,-.96)[i],s*.07,(0,.155,0)[i])
    hip = pelvis+X*(s*.102)
    thigh,l = segment(hip,knee)
    shin,m = segment(knee,ankle)
    # Offset rings pull the fabric over the quadriceps and pinch it at the knee.
    loft(thigh,[(-.064,.076,.085),(.01,.098,.111),(.20*l,.102,.115,0,-.008),
                (.43*l,.096,.109,0,-.009),(.61*l,.087,.094),(.69*l,.089,.098,.003,-.003),
                (.76*l,.079,.084),(.84*l,.082,.086,-.003),(.98*l,.073,.075),(l+.039,.059,.061)],
         'cloth',10,scale=1.02,v0=.09,dirty_hem=True,
         warp=lambda j,k,x,y,z:(x,y,z+.011*sin(2*k+j) if 4<=j<=7 else z))
    pocket = thigh.at(s*.088,.004,.454*l)
    panel(pocket,(.052,.146,.158),'cloth',.35,True)
    panel(pocket.at(s*.014,0,-.047),(.035,.148,.046),'cloth',.31)
    panel(pocket.at(s*.032,0,-.036),(.006,.03,.034),'web')
    loft(shin,[(-.047,.057,.062),(.03*m,.074,.075),(.20*m,.073,.079),
               (.39*m,.079,.088,0,.009),(.55*m,.072,.08,0,.009),
               (.64*m,.076,.082,.004),(.71*m,.065,.068),(.77*m,.074,.08,-.003),
               (.83*m,.069,.073),(.88*m,.056,.062)],'cloth',9,
         v0=.012,scale=1.02,dirty_hem=True,warp=lambda j,k,x,y,z:(x,y,z+.01*sin(3*k+j) if 4<=j<=8 else z))
    band(thigh,l*.837,.084,.088,.021,n=10)
    band(shin,m*.19,.076,.082,.021,n=9)
    guard = axis(knee,thigh.z+shin.z)
    grounded = pose=='prone' or (pose=='crouched' and s==1)
    shell = guard.at(0,-.069,0).pitch(pi/2)
    rows = [(-.026,.062,.083),(.003,.067,.091),(.015,.058,.077),(.023,.044,.058)]
    # Wings wrap the knee, with separate upper/lower articulation seams.
    def contour(j,i,x,y,z):
        return x*(1-.11*y/.09),y,z-4.9*x*x-1.5*y*y
    if grounded:
        low = min(shell(*contour(j,k,a*sin(k*TAU/10),-b*cos(k*TAU/10),h)).z
                  for j,(h,a,b) in enumerate(rows) for k in range(10))
        shell.p.z -= low
    loft(shell,rows,['web','web','pad'],10,warp=contour,crease=(1,2))
    for t in (-1,1):
        for q in (-1,1):
            tube(shell(0,t*.04,.022),shell(q*.041,t*.033,.014),.0022,'web',4)


def torso(body, prone, specialist=False):
    loft(body,[(-.076,.125,.098),(-.028,.167,.119),(.035,.169,.122),(.105,.147,.107),
               (.145,.153,.108),(.178,.143,.102),(.268,.155,.11),(.386,.187,.126),
               (.469,.211,.118),(.507,.214,.102),(.537,.154,.086),(.568,.089,.071)],
         'cloth',12,scale=.94)
    loft(body,[(.076,.163,.119),(.125,.157,.115)],'web',12)
    for t in (-1,1):
        panel(body.at(.101*t,-.103,.101).yaw(-.61*t),(.106,.058,.078),'vest',.34,True)
        panel(body.at(.063*t,.111,.102).yaw(.32*t),(.025,.011,.057),'pad')
    panel(body.at(0,.122,.102),(.069,.017,.045),'black')
    # Back and side armour, then the cut-away corners of the front plate.
    loft(body,[(.163,.154,.117),(.19,.173,.13),(.31,.18,.137),
               (.411,.183,.134),(.474,.15,.116),(.501,.105,.096)],'vest',12,scale=1.74)
    loft(body.at(0,.115),[(.177,.137,.019),(.206,.15,.028),(.395,.148,.032),
         (.484,.102,.022,0,-.008),(.502,.088,.016,0,-.015)],'vest',bevel=.28,crease=(2,))
    if EAST:
        loft(body,[(.477,.152,.119),(.518,.133,.108),(.565,.106,.099),
                   (.571,.093,.088)],['vest','pad','web'],12,crease=(2,))
        if not specialist:
            loft(body.at(0,.112 if prone else .135,.173).pitch(-.19 if prone else .24),[(-.166,.057,.012),(-.143,.077,.016),
                 (-.015,.105,.02),(.01,.099,.016)],['web','vest','web'],bevel=.39)
    for side in (-1,1):
        strap = body.at(side*.126,0,.499)
        loft(strap.pitch(-pi/2),[(-.127,.034,.018,0,.031),(-.072,.036,.018,0,-.024),
             (.008,.035,.018,0,-.035),(.085,.033,.016,0,-.013),
             (.128,.031,.014,0,.045)],'web',6,bevel=.35)
        panel(body.at(side*.122,.124,.459),(.055,.024,.045),'pad')
        pouch = body.at(side*.171,-.012,.242)
        panel(pouch,(.072,.143,.141),'vest',.38,True)
        band(pouch,.022,.039,.075,.021,'web',bevel=.39)
        panel(pouch.at(side*.037,0,.013),(.009,.032,.048),'pad')
    for k in (-1,0,1):
        pouch = body.at(k*.085,.159-.01*abs(k),.273).yaw(.17*k)
        panel(pouch.at(0,0,.044),(.072,.043,.106),'black')
        loft(pouch,[(-.083,.034,.024),(-.071,.041,.033),(.036,.041,.032),
                    (.054,.039,.028)],'vest',bevel=.29)
        band(pouch,.035,.042,.033,.016,'web',bevel=.28)
        tube(pouch(0,-.022,.098),pouch(0,.024,.099),.005,'web',5)
        tube(pouch(0,.024,.099),pouch(0,.034,.042),.004,'web',5)
        panel(pouch.at(0,.034,.057),(.019,.007,.034),'cord')
    panel(body.at(0,.147,.418),(.169,.031,.073),'vest',.32,True)
    panel(body.at(0,.163,.426),(.106,.006,.032),'web')
    for y in (.388,.448):
        panel(body.at(0,.163,y),(.149,.006,.007),'pad')
    if specialist:
        return
    bag = body.at(0,-.169,.335)
    loft(bag,[(-.182,.092,.042),(-.149,.127,.065),(-.056,.142,.073),
              (.07,.138,.072),(.143,.117,.061),(.176,.084,.043)],
         'vest',bevel=.49)
    loft(bag.at(0,-.063),[(-.135,.081,.018),(-.105,.107,.033),(.044,.107,.035),
         (.088,.086,.022)],'vest',bevel=.45)
    for h in (-.093,.046):
        band(bag.at(0,-.014),h,.143,.086,.021,'web',bevel=.47)
        panel(bag.at(.071,-.096,h),(.032,.012,.027),'black')
    panel(bag.at(0,-.065,.109),(.119,.011,.024),'tape' if EAST else 'web')
    radio = body.at(-.147,-.126,.355)
    panel(radio,(.067,.082,.166),'web',.32,True)
    panel(radio.at(0,0,.089),(.061,.063,.054),'black')
    tube(radio(0,0,.103),radio(0,0,.143),.009,'edge',6)
    tip = radio(0,0,.137)
    for j in range(3):
        nxt = tip+body.z*(-.09 if prone else .09)-X*(.005+j*.007)-body.y*(.009+j*.004)
        tube(tip,nxt,.0033,'black',5,caps=False)
        tip = nxt


def head(h):
    skin = 'knit' if EAST else 'flesh'
    def contours(j,i,x,y,z):
        # Square the mandibular angles, lift the zygoma and recess the orbit.
        if j <= 2:
            x *= 1+.14*max(0,1-abs(x)/.068)
        if y > .05:
            y += (.001,.001,.001,.001,-.002,.006,-.004,.004,0,0)[j]*min(1,abs(x)/.032)
        return x,y,z
    def complexion(j,i):
        shade = (.52,.74,.78,.87,.96,1.,.64,.72,.66,.8)[j]
        return shade*(.94+.05*sin(3*i+1.8*j))
    jaw = [(-.126,.035,.042,0,.05),(-.116,.053,.062,0,.039),(-.096,.068,.075,0,.023)]
    if not EAST:
        jaw.append((-.084,.072,.08,0,.022))
    loft(h,jaw+[(-.068,.076,.087,0,.014),(-.042,.08,.096,0,.009),
                (-.021,.084,.093,0,.006),(.007,.085,.103,0,.002),
                (.049,.085,.102),(.094,.071,.084)],skin,14 if EAST else 20,
         warp=None if EAST else contours, tone=None if EAST else complexion)
    loft(h.at(0,.098),[(-.065,.013,.008),(-.057,.019,.021),
         (-.048,.014,.024),(-.022,.01,.014),(.002,.009,.007)],skin,8,
         tone=lambda j,i:(.48,.76,1.,.84,.69)[j])
    if EAST:
        # Knitted cheek panels close beneath a narrow recessed eye opening.
        loft(h,[(-.122,.045,.053,0,.045),(-.089,.074,.091,0,.018),
                (-.057,.081,.105,0,.012),(-.041,.08,.106,0,.007)],'knit',14,
             warp=lambda j,i,x,y,z:(x,y,z+.014*max(0,1-abs(x)/.032) if j==3 else z))
    else:
        for t in (-1,1):
            tube(h(0,.103,-.079),h(.021*t,.098,-.081),.0018,'lip',5)
            tube(h(.026*t,.084,-.123),h(.073*t,.042,-.085),.006,'web',5)
            tube(h(.073*t,.042,-.085),h(.092*t,.017,.016),.006,'web',5)
        tube(h(-.029,.084,-.123),h(.029,.084,-.123),.007,'web',6)
    crown = h.at(0,-.007)
    def cover(j,i,x,y,z):
        # Ear flare below the rear rim on the 6B47. FAST scallops up
        # over the headset and drops low at the nape.
        front = max(0,y/.134)
        side = max(0,1-abs(y+.014)/.095)
        if j < 3:
            z += (1.,1.,.32)[j]*(.062*front-.015*side if EAST else .030*front+.041*side)
            if EAST:
                x *= 1+.057*side
        return x,y,z
    rim = -.036 if EAST else -.013
    def paint(j,i):
        # Rubbed rim and crown, with quieter colour on the broad side panels.
        return (.76,1.,.87,.91,.94,1.,.98)[j] - .055*(1+sin(5*i+3*j))
    loft(crown,[(rim,.111,.133),(rim+.011,.115,.137),(.052,.117,.133),
                (.088,.109,.123),(.121,.091,.104),(.145,.061,.074),(.155,.029,.035)],
         ['web']+['helmet' if EAST else 'cloth']*5,16,warp=cover,crease=(1,),
         tone=paint if EAST else None)
    if EAST:
        # Follow the flare at the ears, leaving the front clear of the shroud.
        angles = [i*TAU/16 for i in range(-5,6)]
        strip(crown, [[((.119+.004*abs(sin(a)))*sin(a),-.139*cos(a),z-.017*abs(sin(a)))
                       for a in angles] for z in (.019,.038)], ['strap'])
    panel(h.at(0,-.143,.027),(.06,.006,.012),'web')
    for t in (-1,1):
        if not EAST:
            ear = h.at(.096*t,-.012,-.028)
            pad(ear,.019,.042,.055,'black',8)
            pad(ear.at(.012*t,0,0),.015,.035,.045,'pad',8)
            tube(h(.104*t,-.079,.002),h(.118*t,-.034,.041),.008,'web',6)
            tube(h(.118*t,-.034,.041),h(.107*t,.05,.047),.008,'web',6)
            tube(h(.119*t,-.022,.04),h(.122*t,-.012,-.021),.004,'edge',5)
        else:
            pad(h.at(t*.092,-.019,-.043),.019,.051,.043,'knit')
            pad(h.at(t*.034,.094,-.017).yaw(t*.38),.034,.009,.019,'flesh')
            tube(h(.11*t,.046,.012),h(.085*t,.051,-.008),.008,'strap',5)
            tube(h(.097*t,.013,-.036),h(.067*t,.068,-.099),.007,'strap',5)
            tube(h(.067*t,.068,-.099),h(.019*t,.082,-.122),.007,'strap',5)
        tube(h(t*.013,.103,.004),h(t*.067,.07,.005),.006,skin,6)
        # A thin doubly curved lens hugs the orbital arc. Only the upper
        # edge carries a brow bar on the western shooting glasses.
        def lens_point(i, upper):
            x,y,w = [(.007,.115,.011),(.019,.115,.017),(.044,.106,.019),
                     (.068,.088,.016),(.081,.064,.01),(.086,.048,.006)][i]
            return h(t*x,y+(.004 if EAST else 0),-.015+upper*(w+(.004 if EAST else 0))+.001*i)
        rows = [[B.bm.verts.new(lens_point(i,u)) for i in range(6)] for u in (-1,1)]
        for i in range(5):
            quad = [rows[0][i],rows[1][i],rows[1][i+1],rows[0][i+1]]
            B.face(quad[::t],[(0,0),(0,.1),(.1,.1),(.1,0)],'glass')
            for u in ((-1,1) if EAST else (1,)):
                tube(lens_point(i,u),lens_point(i+1,u),.0035 if EAST else .0026,'black',5)
        tube(lens_point(5,1),h(t*.092,-.029,.003),.004,'black',5)
        tube(lens_point(0,1),h(0,.116,-.009),.0035,'black',5)
        if EAST:
            tube(lens_point(0,-1),lens_point(0,1),.003,'black',5)
            tube(lens_point(5,-1),lens_point(5,1),.003,'black',5)
    if not EAST:
        tube(h(-.119,-.006,-.042),h(-.091,.089,-.079),.0029,'black',5)
        tube(h(-.091,.089,-.079),h(-.044,.111,-.082),.004,'black',5)
        tube(h(-.056,.107,-.081),h(-.031,.113,-.082),.007,'black',6)
    mount = h.at(0,.119,.067).pitch(-.31)
    loft(mount,[(-.026,.028,.008),(-.018,.03,.009),(.026,.018,.009)],'clamp' if EAST else 'pad',6,bevel=.29)
    panel(mount.at(0,.01,.001),(.029,.007,.03),'black')
    panel(mount.at(0,.015,.006),(.023,.005,.007),'edge')


def rifle(w, short=False):
    """Carbine family in bore coordinates. Short receivers share the same
    furniture and controls, with a shorter stock, barrel and reflex optic."""
    offset = .033 if short else 0.
    def part(y,z,size,mat='steel',x=0.):
        panel(w.at(x,y,z),size,mat,.29)
    def rod(a,b,r,mat='steel',z=0.,x=0.,n=8):
        loft(w.at(x,0,z).pitch(-pi/2),[(a,r,r),(b,r,r)],mat,n)
    bore = w.pitch(-pi/2)
    rear = .218-offset
    part(.012,-.028,(.036,.023,.116),'black')
    rod(.018,rear+.01,.014,'steel',.004)
    if EAST:
        tube(w(0,.019,-.072),w(0,rear-.03,-.008),.011,'black',7)
        part(rear,-.007,(.037,.023,.052),'edge')
        rod(.03,rear-.051,.016,'black',.004)
    else:
        loft(bore,[(.021,.019,.047,0,.025),(.055,.021,.038,0,.015),
                   (.139-offset,.018,.022,0,.002)],'black',bevel=.37,hard=True)
        part(.105-offset,-.029,(.025,.055,.011),'edge')
    grip = .274-offset
    mag_y = .405-1.52*offset
    front = mag_y+.052
    part((rear+front)/2,-.014,(.036,front-rear,.045))
    loft(bore,[(rear,.018,.016,0,-.012),(rear+.026,.02,.018,0,-.012),
               (front,.017,.015,0,-.012)],'steel',10,crease=(1,))
    part(grip+.069,.006,(.004,.084,.015),'black',.019)
    part(grip+.05,.004,(.005,.036,.006),'edge',.022)
    if EAST:
        for j in range(4):
            band(bore.at(0,-.011),rear+.054+j*.037,.021,.019,.006,'edge',10)
    else:
        tube(w(.018,grip+.025,.009),w(.032,grip-.003,.009),.008,'edge',6)
        part(grip+.016,.004,(.014,.016,.026),'steel',.021)
        loft(w.at(0,mag_y,-.032),[(-.034,.024,.043),(-.026,.023,.041),
             (.011,.02,.038)],'steel',bevel=.25,crease=(1,))
    loft(w.at(0,grip,-.035),[(-.109,.016,.022,0,-.029),(-.098,.018,.022,0,-.027),
         (-.062,.016,.021,0,-.018),(0,.015,.021)],'black',bevel=.39)
    part(grip+.039,-.062,(.013,.059,.007),'black')
    part(grip+.067,-.046,(.013,.007,.037))
    tube(w(0,grip+.041,-.031),w(0,grip+.036,-.052),.003,'black',4)
    mag = w.at(0,mag_y,-.032)
    curve = .073 if EAST else .023
    def sweep(j,i,x,y,z):
        # Turn the magazine floor normal along the tangent of the bend.
        return x,y+curve*(z/.18)**2,z-(2*curve*z/.18**2)*y
    loft(mag,[(z,.016 if j<2 else .015,.036 if j<2 else .034)
              for j,z in enumerate((-.179,-.168,-.132,-.091,-.05,.005))],
         ['edge','black','black','black','black'],bevel=.23,warp=sweep,crease=(1,))
    for t in (-1,1):
        if EAST:
            for y in (-.017,.009):
                line = [mag(*sweep(0,0,t*.015,y,z)) for z in (-.164,-.12,-.073,-.03)]
                for a,b in zip(line,line[1:]):
                    tube(a,b,.002,'edge',4)
        else:
            for z in (-.086,-.125,-.158):
                tube(mag(*sweep(0,0,t*.015,-.031,z)),mag(*sweep(0,0,t*.015,.031,z)),.002,'edge',4)
    stop = (.548 if short else .663) if EAST else (.562 if short else .706)
    muzzle = .593 if short else .813
    loft(bore,[(front-.007,.022,.025,0,.004),(front+.018,.024,.027,0,.004),
         (stop,.022,.024,0,.004)],'black' if EAST else 'steel',8,phase=pi/8,hard=True)
    for t in (-1,1):
        for j in range(4 if short else 6):
            part(front+.021+j*(stop-front-.031)/(3 if short else 5),-.005,
                 (.003,.017 if short else .024,.007),'steel' if EAST else 'black',.022*t)
    rod(stop-.005,muzzle+.012,.009)
    rail_end = front if EAST else stop
    part((rear+rail_end)/2,.031,(.022,rail_end-rear,.008),'black')
    teeth = 10 if EAST else 19
    for j in range(teeth):
        part(rear+.01+j*(rail_end-rear-.02)/(teeth-1),.037,(.024,.011,.005),'edge')
    if EAST:
        rod(front-.01,stop+.016,.01,'steel',.025)
        tube(w(0,stop+.005,.026),w(0,stop+.032,0),.011,'steel',7)
        post = muzzle-.02
        part(post,.021,(.012,.016,.048))
        loft(bore.at(0,-.046),[(post-.005,.012,.012),(post+.005,.012,.012),
             (post+.005,.009,.009),(post-.005,.009,.009),(post-.005,.012,.012)],
             'black',10,caps=False,crease=(1,2,3))
    else:
        part(stop+.006,.004,(.026,.028,.03),'black')
        tube(w(0,stop-.077,-.023),w(0,stop-.122,-.061),.014,'black',7)
    if short:
        rod(.581,.721,.019)
        for y in (.591,.605,.709):
            band(bore,y,.02,.02,.007,'black')
        rod(.721,.723,.009,'black')
        rod(.434,.556,.013,'black',.004,.034)
        rod(.53,.567,.016,'steel',.004,.034)
        rod(.567,.568,.012,'glint',.004,.034)
        part(.265,.045,(.045,.069,.016),'black')
        sight = w.at(0,.267,.071).pitch(-pi/2)
        loft(sight,[(-.012,.022,.023),(.012,.022,.023),(.012,.018,.019),(.006,.018,.019)],
             ['steel','black','black'],bevel=.41,caps=False,crease=(1,2))
        part(.271,.071,(.036,.003,.036),'glass')
        rod(.273,.274,.003,'led',.071,0.,6)
    else:
        tip = .886 if EAST else .867
        rod(muzzle,tip,.014 if EAST else .012)
        rod(muzzle+.006,muzzle+.016,.015,'edge')
        rod(tip,tip+.001,.008,'black')
        for t in (-1,1):
            for j in range(2 if EAST else 3):
                part(muzzle+.026+j*(.021 if EAST else .009),0,
                     (.003,.014 if EAST else .005,.014),'black',(.014 if EAST else .012)*t)
        part(.321,.048,(.034,.072,.019),'steel')
        optic = w.at(0,0,.072).pitch(-pi/2)
        loft(optic,[(.265,.019,.019),(.28,.022,.022),(.324,.018,.018),
             (.355,.025,.025),(.382,.025,.025)],['black','steel','steel','black'],10,crease=(1,2,3))
        rod(.382,.383,.019,'lens',.072)
        rod(.264,.265,.015,'glass',.072)
        tube(w(.015,.321,.074),w(.028,.321,.074),.009,'edge',7)
    return w.at(-.006,.46,-.048),w.at(.008,grip,-.084)


def control(s):
    return Frame((-.12 if s<0 else .218,.464,.85))


def arm(s, shoulder, hand, prone, support=False, duty=None):
    goal = hand.p
    reach = (goal-shoulder).normalized()
    length = (goal-shoulder).length
    down = V((.62*s,-.12,-1))
    bend = (down-reach*down.dot(reach)).normalized()
    upper, lower = .317,.304
    along = .5*(length+(upper**2-lower**2)/length)
    elbow = shoulder+reach*along+bend*sqrt(max(.003,upper**2-along**2))
    if prone:
        elbow = V((.254*s, .852 if s<0 else .689,.07))
    wrist = goal+(elbow-goal).normalized()*.07
    sleeve,l = segment(shoulder,elbow)
    cuff,m = segment(elbow,wrist)
    loft(sleeve,[(-.067,.058,.064),(-.03,.083,.085),(.03,.089,.088),
                 (.25*l,.086,.084),(.53*l,.079,.078),(.67*l,.081,.084),
                 (.753*l,.072,.075),(.823*l,.077,.081),(.951*l,.072,.072),
                 (l+.03,.058,.055)],'cloth',9)
    loft(sleeve,[(.31*l,.088,.086),(.486*l,.083,.082)],'tape',9,caps=False)
    loft(cuff,[(-.036,.06,.056),(.012,.072,.073),(.18*m,.076,.077),
               (.32*m,.072,.072),(.49*m,.063,.064),(.61*m,.069,.066),
               (.72*m,.058,.059),(.87*m,.061,.054),(m,.044,.046)],'cloth',9)
    band(cuff,m-.005,.05,.047,.04,'web')
    if duty == 'gunner':
        # Palm to the outside, fingers hooked across the front of the grip.
        grip = control(s)
        tube(wrist,goal,.031,'glove',7,end=.023)
        pad(hand,.026,.037,.049,'glove')
        for z in (-.03,-.01,.01,.03):
            tube(grip(.044*s,.02,z),grip(.014*s,.034,z),.011,'glove',5)
            tube(grip(.014*s,.034,z),grip(-.016*s,.028,z),.01,'web',5)
        tube(grip(.042*s,-.021,.014),grip(.006*s,-.034,.033),.013,'glove',6)
        return
    if duty == 'loader':
        # Palm cradles the underside, fingertips curl up the far wall.
        tube(wrist,goal,.035,'glove',7,end=.027)
        pad(hand,.042,.045,.027,'glove')
        for y in (-.03,-.01,.01,.03):
            tube(hand(-.022,y,.009),hand(-.064,y,.029),.011,'glove',5)
            tube(hand(-.064,y,.029),hand(-.086,y,.059),.011,'web',5)
        tube(hand(.027,-s*.026,0),hand(.064,-s*.036,.045),.014,'glove',6)
        return
    tube(wrist,goal,.038,'glove',7,end=.044)
    pad(hand,.042,.045,.043,'glove',8)
    for k in range(3):
        a=(k-1)*.022
        if support:
            tube(hand(-.029,a,-.032),hand(.034,a,-.03),.012,'web',6)
        else:
            tube(hand(-.027,.036,a),hand(.03,.038,a),.012,'web',6)
    tube(hand(-s*.034,-.03,.012),hand(-s*.04,.016,.032),.014,'glove',5)


def fighter(pose,i):
    prone = pose=='prone'
    run = pose=='sprint'
    low = pose=='standing' and i==1
    operator = pose=='atgm' and i==0
    loader = pose=='atgm' and i==1
    stance_name = 'crouched' if pose=='atgm' else pose
    elevation,lean = {'standing':((.944,.919,.936)[i],(.126,.153,.192)[i]),'crouched':((.411,.396,.405)[i],(.237,.289,.221)[i]),
                      'sprint':((.865,.877,.838)[i],(.41,.35,.49)[i]),
                      'prone':(.132,1.31)}[stance_name]
    pelvis = V((0,0,elevation))
    body = Frame(pelvis).pitch(-lean)
    for s in (-1,1):
        stance(stance_name,i,s,pelvis)
    torso(body,prone)
    shoulder = body(0,0,.51)
    if prone:
        skull = Frame((.047,.732,.387)).pitch(.031)
    else:
        skull = Frame(body(.045,.054,.681)).pitch(-.119 if run or loader else -.039)
        if operator:
            skull.p.x = .01
    throat = body(0,0,.51)
    neck, l = segment(throat,skull(0,-.018,-.023))
    loft(neck,[(0,.083,.078),(.37*l,.088,.087),(.48*l,.075,.078),
               (.72*l,.067,.069),(l,.067,.067)],'knit' if EAST else 'web')
    head(skull)
    if operator:
        targets = [control(s).at(s*.044,0,0) for s in (-1,1)]
    elif loader:
        spare = Frame((-.045,.439,.795)).yaw(1.45).pitch(.21)
        canister(spare,True)
        targets = [spare.at(.009,y,-.106) for y in (-.28,.285)]
        sling = Frame((.248,-.159,1.005)).yaw(.32).pitch(-1.275)
        rifle(sling)
        tube(body(.14,.035,.506),sling(0,.49,.04),.014,'web',5)
        tube(body(.14,.035,.506),sling(0,.071,.04),.014,'web',5)
    else:
        if prone:
            gun = Frame((.129,.486,.292)).yaw(-.091).pitch(.012)
        elif run:
            gun = Frame(shoulder+V((.21,.179,-.172))).yaw(-.931).pitch(.396+.058*i)
        elif low:
            gun = Frame(shoulder+V((.137,.008,.036))).yaw(-.225).pitch(-.276)
        else:
            gun = Frame(shoulder+V((.126,.014,.048))).yaw(-.113).pitch(.012 if i!=2 else .032)
        start = len(B.bm.verts)
        rifle(gun)
        if pose=='crouched' and i==0:
            B.weapon = start,len(B.bm.verts)
        targets = (gun.at(-.008,.549 if prone else .506,-.038),gun.at(.008,.274,-.087))
    for s, hand in zip((-1,1),targets):
        arm(s,body(s*.205,0,.493),hand,prone,s==-1,
            'gunner' if operator else 'loader' if loader else None)


def canister(w,spare=False):
    # Longitudinal rings on a common axis keep the metal bands fully concentric.
    length = .57 if spare else .625
    shaft = w.pitch(-pi/2)
    profile = [(0,.082),(.009,.092),(.032,.092),(.041,.087),(.067,.078),
               (.155,.078),(length-.163,.078)]
    loft(shaft,[(-length+a,r,r) for a,r in profile]+[(length-a,r,r) for a,r in reversed(profile)],
         ['black','black','steel','clamp']+['tube']*5+['clamp','steel','black','black'],12,
         crease=(1,2,3,4,9,10,11,12),
         tone=lambda j,i:(.72 if j in (4,6,7,9) else .93)+.07*sin(i*4+j*3))
    for s in (-1,1):
        t = s*length
        tube(w(0,t,0),w(0,t+.008*s,0),.072,'clamp',12,end=.068)
        for offset in (.012,.021,.03):
            band(shaft,t-s*offset,.095,.095,.004,'sole',12)
        for h in (.142,length-.139):
            band(shaft,s*h,.082,.082,.023,'steel',12)
            band(shaft,s*(h+.009),.083,.083,.003,'edge',12)
        band(shaft,s*(length-.093),.08,.08,.009,'trim',12)
        for j in range(2):
            band(shaft,s*(length-.184-.023*j),.081,.081,.008,'clamp',12)
        panel(w.at(.08,s*.142,0),(.014,.059,.035),'black')
        panel(w.at(.089,s*.142,0),(.008,.04,.014),'edge')
        for j,width in enumerate((.027,.012,.006,.019)):
            panel(w.at(s*.078,s*(.237+j*.034),0),(.002,width,.019),'trim' if j!=1 else 'black')
    for t in (-1,1):
        tube(w(0,.14*t,.074),w(0,.101*t,.109),.009,'clamp',6)
    tube(w(0,-.103,.109),w(0,.103,.109),.011,'black',7)
    if not spare:
        for i in range(5):
            band(shaft,(i-2)*.035,.082,.082,.009,'clamp',12)
        loft(shaft,[(length+.006,.066,.066),(length+.011,.066,.066),
             (length+.015,.055,.055)],['black','clamp'],12,crease=(1,))


def launcher():
    base = Frame((.28,.675,.71))
    for dx,dy in ((-.52,.328),(.51,.291),(.119,-.607)):
        foot = base.at(dx,dy,-.69).yaw(math.atan2(dx,dy))
        loft(foot,[(-.02,.053,.077),(-.009,.051,.074),(.014,.031,.044,0,-.011)],
             ['black','clamp'],bevel=.4,crease=(1,))
        panel(foot.at(0,.063,.002).pitch(.34),(.092,.018,.026),'edge')
        a,b = base(dx*.11,dy*.11,-.016),foot(0,0,.019)
        stock,l = segment(a,b)
        loft(stock,[(0,.033,.033),(.43*l,.031,.031),(.46*l,.022,.022),(l,.018,.018)],
             ['clamp','black','steel'],8,crease=(1,2))
        band(stock,l*.42,.036,.036,.046,'steel')
        band(stock,l*.399,.037,.037,.005,'edge')
        band(stock,l*.47,.025,.025,.015,'black')
        panel(stock.at(.034,0,l*.42),(.018,.026,.048),'edge')
        band(stock,l*.948,.023,.023,.021,'clamp')
        tube(base(0,0,-.204),stock(0,0,l*.44),.012,'clamp',6)
    tube(base(0,0,-.237),base(0,0,.136),.056,'clamp',10)
    for z,r,h,m in ((0,.123,.09,'steel'),(.078,.108,.046,'black'),(.128,.09,.052,'clamp')):
        tube(base(0,0,z-h*.5),base(0,0,z+h*.5),r,m,12)
    panel(base.at(0,0,.192),(.259,.304,.147),'steel',.27,True,scale=2.4)
    tube(base(-.156,0,.194),base(.157,0,.194),.064,'edge',10)
    for t in (-1,1):
        tube(base(t*.151,0,.194),base(t*.17,0,.194),.049,'clamp',12)
        tube(base(t*.169,0,.194),base(t*.177,0,.194),.027,'black',8)
    for j in range(10):
        a = j*TAU/10
        panel(base.at(.105*sin(a),.105*cos(a),.078).yaw(a),(.022,.014,.036),'edge')
    w=base.at(0,.065,.426).pitch(.081)
    canister(w)
    for d in (-.147,.147):
        band(w.pitch(-pi/2),d,.086,.086,.028,'steel',12)
        panel(w.at(0,d,-.134),(.174,.05,.148),'clamp',.22)
        tube(w(-.095,d,-.113),w(.095,d,-.113),.021,'steel',8)
    # The sight projects back to the gunner's right eye.
    sight=base.at(-.219,-.072,.322).pitch(.052)
    loft(sight.pitch(-pi/2),[(-.18,.077,.062),(-.132,.102,.085),(.091,.111,.083),
         (.16,.103,.08),(.183,.094,.07)],['steel','tube','clamp','black'],bevel=.45,crease=(1,3),
         tone=lambda j,i:.88+.1*cos(3*i+j))
    panel(sight.at(0,.173,0),(.202,.046,.147),'clamp')
    for x,r in ((-.042,.05),(.052,.031)):
        loft(sight.at(x,0,.01).pitch(-pi/2),[(.193,r,r),(.257,r,r),(.257,r*.83,r*.83),
             (.23,r*.83,r*.83)],['black','clamp','black'],12,crease=(1,2),caps=False)
        loft(sight.at(x,0,.01).pitch(-pi/2),[(.227,r*.85,r*.85),(.231,r*.78,r*.78),
             (.233,r*.68,r*.68),(.235,r*.43,r*.43)],['black','lens','glass'],12,crease=(1,))
        glint = sight.at(x-r*.32,0,.01+r*.31).pitch(-pi/2)
        loft(glint,[(.233,r*.08,r*.08),(.236,r*.065,r*.065)],'glint',5)
    tube(sight(0,-.158,0),sight(0,-.237,0),.041,'black',10,end=.056)
    tube(sight(0,-.237,0),sight(0,-.255,0),.056,'black',12,end=.047)
    panel(sight.at(-.108,-.028,0),(.022,.169,.126),'clamp')
    for j in range(4):
        panel(sight.at(-.123,-.036+j*.031,0),(.015,.014,.098),'edge')
    for s in (-1,1):
        grip = control(s)
        tube(base(-.04,0,.16),grip(0,0,.074),.02,'steel',7)
        tube(grip(0,0,-.06),grip(0,0,.074),.018,'black',8)
        band(grip,.062,.022,.022,.012,'edge')


def parapet():
    # Two courses in running bond. Each sack has its own sag and lopsided ears.
    rng = np.random.default_rng(849)
    for tier,count in enumerate((7,6)):
        for i in range(count):
            x = (i-(count-1)/2)*.469
            yc = 1.21 - .094*x*x - .025*tier
            h = .068+.124*tier
            w = Frame((x,yc,h)).yaw(.185*x+rng.uniform(-.07,.07))
            w = Frame(w.p,w.y,w.z,w.x)
            r = rng.uniform(.130,.148)
            q = rng.uniform(-.014,.014)
            def sag(j,k,a,b,z):
                # Gravity flattens the underside. Gather cloth toward the seams.
                a += .008*sin(4*k+j+2*i)
                b += .005*cos(k*3+i+j)+q*z+.007*(z/.27)**2
                return a,max(-.068,b),z+.006*cos(k*3+i)
            loft(w,[(-.266,r*.71,.014),(-.229,r*.92,.052),(-.132,r,.071),
                    (.005,r*1.06,.074),(.165,r,.068),(.226,r*.94,.048),(.266,r*.72,.013)],
                 'Sackcloth',8,warp=sag)
            for s in (-1,1):
                tube(w(-r*.68,.006,s*.266),w(r*.68,.006,s*.266),.006,'stitch',4,caps=False)


def formation(pose):
    if pose=='prone':
        return [(0,-.105,0),(-1.061,-.228,-.125),(1.061,-.279,.142)]
    if pose=='atgm':
        return [(0,.014,0),(-1.013,-.367,-.178),(1.124,-.387,.29)]
    return [(0,.214,0),(-1.134,-.256,-.245),(1.134,-.396,.312)]


def rings(pose):
    for x,y,a in formation(pose):
        if pose=='prone':
            x, y = x+.206*sin(a), y+.206*cos(a)
        # One continuous bevel across the upper face, open underneath.
        loft(Frame((x,y,0)),[(.001,.46,.46),(.005,.455,.455),
             (.005,.405,.405),(.001,.40,.40)],'ring',32,caps=False,crease=(1,2))


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj,do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users==0:
            bpy.data.meshes.remove(mesh)


def settle_prone(bm):
    # Compress fabric against the ground without collapsing triangles.
    for v in bm.verts:
        if v.co.z < .015 and abs(v.co.z)>1.e-6:
            v.co.z = .015*math.exp((v.co.z-.015)/.015)


def assemble(pose, faction):
    global B,EAST
    clear_scene()
    EAST = faction=='severia'
    M.update(cloth=M[faction.title()+' ripstop'],vest=M[faction.title()+' PALS'],
             steel=M['Parkerized steel'])
    for label in ('Tape','Ring','Web','Pad','Cord'):
        M[label.lower()] = M[('East' if EAST else 'West')+label]
    for i,(x,y,a) in enumerate(formation(pose)):
        B = Surface()
        fighter(pose,i)
        if pose=='prone':
            settle_prone(B.bm)
        if i==0 and pose=='atgm':
            launcher()
        B.finish(('Point','Left','Right')[i],(x,y,0),a)
    if pose=='prone':
        B=Surface()
        parapet()
        B.finish('Parapet')
    B=Surface()
    rings(pose)
    B.finish('tactical-ring')
    for ob in bpy.context.scene.objects:
        low = min(v.co.z for v in ob.data.vertices)
        if ob.name not in ('tactical-ring','Parapet'):
            assert abs(low)<.0001, (ob.name,low)
        assert low>-.0001, (ob.name,low)


def audit(path):
    """Inspect the serialized GLB, including each material primitive and PNG."""
    with path.open('rb') as f:
        magic,version,size,length,kind = struct.unpack('<4sIII4s',f.read(20))
        assert magic==b'glTF' and version==2 and size==path.stat().st_size and kind==b'JSON'
        g = json.loads(f.read(length))
        bin_offset = f.tell()+8
        f.seek(bin_offset)
        binary = f.read()
        for img in g['images']:
            view = g['bufferViews'][img['bufferView']]
            f.seek(bin_offset+view.get('byteOffset',0))
            png = f.read(24)
            assert png[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',png[16:24])==(1024,1024)
    assert len(g['images'])==(12 if 'prone' in path.name else 9)
    nodes = [n for n in g['nodes'] if n['name']=='tactical-ring']
    assert len(nodes)==1 and len(g['meshes'][nodes[0]['mesh']]['primitives'])==1
    def data(index):
        entry = g['accessors'][index]
        view = g['bufferViews'][entry['bufferView']]
        dtype = {5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[entry['componentType']]
        offset = view.get('byteOffset',0)+entry.get('byteOffset',0)
        assert 'byteStride' not in view
        return np.frombuffer(binary,dtype,view['byteLength']//np.dtype(dtype).itemsize,
                             offset).reshape(entry['count'],-1)

    count, bounds = 0,[]
    for mesh in g['meshes']:
        for p in mesh['primitives']:
            assert p.get('mode',4)==4
            a = p['attributes']
            assert {'NORMAL','TANGENT','TEXCOORD_0','POSITION','COLOR_0'} <= a.keys()
            tri = data(p['indices']).reshape(-1,3)
            count += len(tri)
            xyz,uv,norm,tan,color = (data(a[k]) for k in ('POSITION','TEXCOORD_0','NORMAL','TANGENT','COLOR_0'))
            assert all(len(t)==len(xyz) and np.isfinite(t).all() for t in (xyz,uv,norm,tan,color))
            assert np.allclose(np.linalg.norm(norm,axis=1),1,atol=.001)
            if mesh['name']=='tactical-ring':
                assert np.all(color == (np.iinfo(color.dtype).max if color.dtype.kind=='u' else 1))
            x,y,z = xyz[tri].transpose(1,0,2)
            assert np.all(np.linalg.norm(np.cross(y-x,z-x),axis=1)>1e-11)
            x,y,z = uv[tri].transpose(1,0,2)
            u,v = y-x,z-x
            assert np.all(np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0])>1e-11)
            pos = g['accessors'][a['POSITION']]
            bounds.extend([pos['min'],pos['max']])
    lo,hi = np.min(bounds,axis=0),np.max(bounds,axis=0)
    fmt = lambda vec: '('+', '.join(f'{x:.5f}' for x in vec)+')'
    print(f'{path.name} | {count:,} triangles | Y-up {fmt(lo)} to {fmt(hi)} | {size:,} bytes',flush=True)
    assert 10000<=count<=36000 and size<9.5*1024**2 and abs(lo[1])<.0001, (path,count,lo)


def export_team(path):
    """Preserve both channels of the authored PNGs in Blender 4.5.

    Its exporter counts shader sockets instead of distinct samplers, even
    when roughness and metallic share a single texture. Give it one socket,
    then replace the auto-generated white-blue PNGs with our packed originals.
    """
    links = []
    try:
        for key in PACKED_MAPS:
            tree = M[key].node_tree
            socket = tree.nodes.get('Principled BSDF').inputs['Metallic']
            links.append((tree, socket.links[0].from_socket, socket))
            tree.links.remove(socket.links[0])
            socket.default_value = 1.
        result = bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
            export_texcoords=True,export_normals=True,export_tangents=True,export_materials='EXPORT',
            export_animations=False,export_image_format='AUTO',
            export_vertex_color='ACTIVE',export_attributes=True)
        assert result=={'FINISHED'}
    finally:
        for tree,source,target in links:
            tree.links.new(source,target)
    raw = path.read_bytes()
    json_size = struct.unpack_from('<I',raw,12)[0]
    doc = json.loads(raw[20:20+json_size])
    binary = memoryview(raw)[28+json_size:]
    replacements = {}
    for mat in doc['materials']:
        if mat['name'] in PACKED_MAPS:
            pbr = mat['pbrMetallicRoughness']
            assert pbr.get('metallicFactor',1)==1
            texture = doc['textures'][pbr['metallicRoughnessTexture']['index']]
            idx = doc['images'][texture['source']]['bufferView']
            replacements[idx] = PACKED_MAPS[mat['name']]
    payload = bytearray()
    for i,view in enumerate(doc['bufferViews']):
        start = view.get('byteOffset',0)
        data = replacements.get(i, binary[start:start+view['byteLength']])
        view.update(byteOffset=len(payload),byteLength=len(data))
        payload.extend(data)
        payload.extend(bytes(-len(payload)%4))
    doc['buffers'][0]['byteLength'] = len(payload)
    meta = json.dumps(doc,separators=(',',':')).encode()
    meta += b' '*(-len(meta)%4)
    with path.open('wb') as out:
        out.write(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(payload),len(meta),b'JSON'))
        out.write(meta)
        out.write(struct.pack('<I4s',len(payload),b'BIN\x00'))
        out.write(payload)


def build():
    MODELS.mkdir(exist_ok=True,parents=True)
    for pose in POSES:
        for faction in ('orelia','severia'):
            assemble(pose,faction)
            path = MODELS/f'infantry_{pose}_{faction}.glb'
            export_team(path)
            audit(path)


def studio(scene, azimuth, altitude, width, height):
    # Fit to projected vertices, not the bounding box corners. Preserve metre scale.
    eye = V((sin(azimuth)*cos(altitude),-cos(azimuth)*cos(altitude),sin(altitude)))
    rotation = (-eye).to_track_quat('-Z','Y')
    inverse = rotation.inverted()
    projected = [inverse @ (ob.matrix_world @ v.co)
                 for ob in scene.objects if ob.type=='MESH' for v in ob.data.vertices]
    lo,hi = np.min(projected,axis=0),np.max(projected,axis=0)
    centre = rotation @ V((lo+hi)*.5)
    camera_data = bpy.data.cameras.new('Studio')
    camera_data.type = 'ORTHO'
    camera_data.ortho_scale = max((hi[0]-lo[0])*1.095,(hi[1]-lo[1])*width/height*1.13)
    cam = bpy.data.objects.new('Studio',camera_data)
    scene.collection.objects.link(cam)
    cam.rotation_euler = rotation.to_euler()
    cam.location = centre+eye*10
    scene.camera = cam
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.001))
    bpy.context.object.data.materials.append(material('floor','Slate seamless','555f66',.94))
    scene.world = bpy.data.worlds.new('Cool fill')
    scene.world.use_nodes = True
    world = scene.world.node_tree.nodes.get('Background')
    world.inputs[0].default_value = (.46,.54,.68,1)
    world.inputs[1].default_value = .52
    for p, power, size, color in [
        ((-3.5,-4.2,5.1),660,3.2,(1.,.88,.73)),
        ((3.,-2.,3.),320,3.,(.78,.89,1.)),
        ((.2,3.4,4.3),900,2.8,(.87,.92,1.))]:
        data = bpy.data.lights.new('Softbox','AREA')
        data.energy,data.shape,data.size,data.color = power,'DISK',size,color
        ob = bpy.data.objects.new('Softbox',data)
        ob.location = V(p)
        ob.rotation_euler = (V((0,0,.56))-ob.location).to_track_quat('-Z','Y').to_euler()
        scene.collection.objects.link(ob)


def preview(folder):
    views = [('standing','orelia',-.435,.225),('crouched','severia',-.55,.255),
             ('prone','orelia',-.535,.399),('atgm','severia',.51,.33)]
    width,height = 1200,736
    sheet = Image.new('RGB',(width*2,1600),'#191f23')
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default(size=25)
    for i,(pose,faction,az,alt) in enumerate(views):
        # Reimport to exercise the exact normals, transforms and PBR maps in the delivery.
        bpy.ops.wm.read_factory_settings(use_empty=True)
        path = MODELS/f'infantry_{pose}_{faction}.glb'
        bpy.ops.import_scene.gltf(filepath=str(path))
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'
        scene.cycles.device = 'CPU'
        scene.cycles.samples = 24
        scene.cycles.max_bounces = 4
        scene.cycles.use_denoising = True
        scene.render.resolution_x,scene.render.resolution_y = width,height
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGB'
        scene.view_settings.view_transform = 'AgX'
        scene.view_settings.look = 'AgX - Medium High Contrast'
        studio(scene,az,alt,width,height)
        scene.render.filepath = str(folder / 'view.png')
        bpy.ops.render.render(write_still=True)
        x,y = width*(i%2),800*(i//2)
        with Image.open(scene.render.filepath) as tile_image:
            sheet.paste(tile_image,(x,y))
        stripe = '#efae19' if faction=='orelia' else '#ff3446'
        draw.rectangle((x+28,y+height+22,x+71,y+height+41),fill=stripe)
        draw.text((x+90,y+height+31),faction.upper()+'    /    '+pose.upper(),
                  font=font,fill='#eff1ee',anchor='lm')
    draw.rectangle((width-2,0,width+1,1599),fill='#191f23')
    sheet.save(PREVIEW)
    print('Studio sheet saved to',PREVIEW,flush=True)


def main():
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    start = time.monotonic()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory(prefix='iron-crossing-') as tmp:
        folder = Path(tmp)
        if '--preview' not in args or not all((MODELS/f'infantry_{p}_{f}.glb').exists()
                for p in POSES for f in ('orelia','severia')):
            palette(folder)
            build()
        if '--no-preview' not in args:
            preview(folder)
    print(f'Completed in {time.monotonic()-start:.1f}s',flush=True)


if __name__=='__main__':
    main()
