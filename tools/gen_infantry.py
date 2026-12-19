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
            col[:] = rgb('374936')
            for i, c in enumerate(('23352b','566039','172b25','798053','3e573d','212e21')):
                a = noise(9+i*5) + .62*noise(36) + .47*noise(92) + .23*noise(180)
                a = a[::6, ::6].repeat(6, 0).repeat(6, 1)[:n, :n]
                paint(c, a > (.32, .58, .87, 1.38, .77, 1.16)[i])
        else:
            col[:] = rgb('877e54')
            for i, c in enumerate(('686a40','aba378','535839','836646','42432d','c0b58b')):
                k = (6, 8, 9, 12, 18, 26)[i]
                a = noise(k, k*2) + .45*noise(3*k, 5*k) + .18*noise(9*k, 10*k)
                paint(c, a > (.15,.48,.32,.67,1.08,1.31)[i])
            dye += 5*noise(7)
        rip = thread(x, 32, 1.7)+thread(y, 32, 1.7)
        dye += rip*3 + weave*3.5
        relief += rip*.13 + .14*noise(53)
        # Diagonal puckering where the cloth bunches near the knee and hem.
        wrinkle = np.sin(TAU*(15*y/n+4*x/n)+1.6*noise(12))
        relief += .44*wrinkle*(1+np.cos(TAU*3*y/n))
        dye += 4*wrinkle
        mud = np.clip(1.0 - (1-y/n)*6 + .16*noise(27) + .09*noise(120), 0, .86)
        col += (rgb('645036')-col)*mud[...,None]
        relief += mud*(.23 + grain*.056)
    elif kind == 'vest':
        col[:] = rgb('465137' if east else '756d47')
        # Woven 25 mm rows with rolled edges and interrupted bar tacks.
        edge = thread(y, 64, 6)
        tack = thread(x, 128, 3)*(np.abs((y+32)%64-32)<25)
        seam = thread(y-9, 64, 1.7)*(x%8<5) + thread(y+9, 64, 1.7)*(x%8<5)
        dye += 3*weave - 22*edge - tack*14 + 13*seam + noise(8)*4
        relief += -1.26*edge - .81*tack + .32*seam + .51*np.cos(TAU*y/64)
    elif kind == 'burlap':
        col[:] = rgb('907a53')
        warp = np.sin(TAU*x/8 + .25*noise(32))
        weft = np.sin(TAU*y/8 + .25*noise(29))
        basket = np.maximum(warp, weft) + .65*np.sin(TAU*x/16)*np.sin(TAU*y/16)
        relief = basket*.25 + noise(44)*.15 + grain*.065
        dye += basket*11 + noise(9)*8 + noise(70)*5
        rough = 223
    else:
        col[:] = rgb('30363a')
        scratches = np.maximum(0, noise(12, 512)+noise(45)-2.3)
        dye = 2*grain + noise(22)*3 + scratches*25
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
        Image.fromarray(array).save(path, compress_level=3)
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
        ('sole','Vibram','1b1b19'), ('boot','Waxed leather','40352b'),
        ('black','Polymer','1e2324',.55), ('edge','Burnished edges','535b5b',.39,.62),
        ('lens','Coated optics','24647b',.16,.54), ('glass','Smoked ballistic glass','152c36',.19,.52),
        ('glint','Lens reflection','77b7bd',.19,.6), ('flesh','Skin','ac7352'),
        ('lip','Shadow','55382b'), ('knit','Balaclava','292e2b'), ('glove','Glove suede','4a4435'),
        ('stitch','Burlap seam','796342'), ('tube','Launcher enamel','626643',.55,.33),
        ('clamp','Launcher hardware','343b31',.52,.45), ('trim','Oxide brass','b29a56',.51,.53)
    ]:
        material(*args)
    for e, tag in enumerate(('West','East')):
        c = ('ffbc05','ff182b')[e]
        material(tag+'Tape',tag+' recognition tape', c,.48,.05,.18)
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


class Surface:
    """Each section is (axial station, radii x/y [, centre x/y])."""
    def __init__(self):
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.slots = []
        self.tris = 0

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
             scale=None, v0=.26, warp=None, phase=0., crease=(), dirty_hem=False):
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
        if mat == 'cloth' and len(rows)>6:
            caps = False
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
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for key in self.slots:
            mesh.materials.append(M[key])
        mesh.update()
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
    loft(w,[(-c,a*.63,b*.58),(-c*.22,a,b),(c*.49,a*.95,b*.92),(c,.62*a,.6*b)],mat,min(n,6))


def band(w, h, a, b, width, mat='web', n=8, **kw):
    loft(w,[(h-width/2,a,b),(h+width/2,a,b)],mat,n,caps=False,**kw)


def boot(px, py, pitch, yaw, lift, roll=0):
    # Ground the actual tread extrema, including a raised heel or a trailing toe.
    start = len(B.bm.verts)
    w = Frame((px,py,0)).yaw(yaw).pitch(pitch)
    if roll:
        # Ankle rotation lets the toes splay laterally and the calf lie flat.
        w = Frame(w.p,w.x*cos(roll)-w.y*sin(roll),w.y*cos(roll)+w.x*sin(roll),w.z)
    sole = [(-.084,.060,.147,0,.054),(-.061,.066,.153,0,.054),(-.049,.065,.152,0,.053)]
    loft(w,sole,'sole',bevel=.32,crease=(1,))
    for y in (-.066,.013,.100,.178):
        loft(w.at(0,y),[(-.093,.052,.021),(-.083,.056,.021)],'sole',4,phase=pi/4,
             warp=lambda j,i,x,y,z:(x*1.414,y*1.414,z), hard=True)
    loft(w,[(-.052,.064,.149,0,.054),(-.016,.064,.143,0,.051),
            (.008,.061,.112,0,.025),(.045,.057,.078,0,-.001),(.103,.062,.073,0,-.004)],
         'boot',bevel=.36)
    loft(w.at(0,.135),[(-.048,.066,.073),(-.021,.065,.071),(.001,.058,.047,0,-.01)],
         'glove',6,caps=False,bevel=.36)
    band(w,.086,.067,.080,.031,'sole')
    for j in range(2 if COMPACT else 4):
        d = .128-.018*j
        z = .015+.012*j
        tube(w(-.038,d+.006,z-.005),w(.038,d-.006,z+.005),.004,'sole',4,caps=False)
    B.bm.verts.ensure_lookup_table()
    verts = B.bm.verts[start:]
    dz = lift-min(v.co.z for v in verts)
    for v in verts:
        v.co.z += dz
    return w.p + Z*dz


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
    loft(thigh,[(-.062,.073,.079),(.01,.105,.112),(.20*l,.109,.118,0,-.008),
                (.43*l,.101,.111,0,-.011),(.64*l,.091,.098),(.71*l,.096,.10,.005,-.005),
                (.78*l,.084,.087),(.86*l,.09,.089,-.004),(.98*l,.081,.078),(l+.035,.062,.062)],
         'cloth',8,scale=1.02,v0=.051,dirty_hem=True,
         warp=lambda j,k,x,y,z:(x,y,z+.012*sin(2*k+j) if 4<=j<=7 else z))
    pocket = thigh.at(s*.091,.003,.447*l)
    panel(pocket,(.078,.173,.187),'cloth',.27,True)
    panel(pocket.at(s*.014,0,-.046),(.057,.172,.058),'web',.31)
    if not COMPACT:
        panel(pocket.at(s*.041,0,-.028),(.012,.031,.054),'pad')
    loft(shin,[(-.048,.068,.07),(.04*m,.081,.08),(.22*m,.081,.085),
               (.42*m,.088,.092,0,.013),(.57*m,.079,.083,0,.01),
               (.66*m,.083,.086,.004),(.72*m,.072,.069),(.78*m,.081,.083,-.003),
               (.86*m,.066,.074),(.90*m,.053,.058)],'cloth',7,
         v0=.015,scale=1.02,dirty_hem=True,warp=lambda j,k,x,y,z:(x,y,z+.009*sin(3*k+j) if 4<=j<=8 else z))
    band(thigh,l*.83,.095,.098,.031)
    band(shin,m*.226,.086,.089,.032,n=7)
    guard = axis(knee,thigh.z+shin.z)
    # The outer convex shell is also the ground contact for a kneeling leg.
    grounded = pose=='prone' or (pose=='crouched' and s==1)
    shell = guard.at(0,-.069,0).pitch(pi/2)
    rows = [(-.021,.068,.091),(.004,.079,.099),(.026,.068,.085),(.037,.051,.064)]
    if grounded:
        low = min(shell(a*sin(k*TAU/8),-b*cos(k*TAU/8),h).z for h,a,b in rows for k in range(8))
        shell.p.z -= low
    loft(shell, rows,['web','pad','pad'],8,crease=(1,))
    if not grounded:
        band(shell,.037,.042,.053,.005,'web',6)


def torso(body, prone):
    loft(body,[(-.076,.126,.104),(-.032,.172,.122),(.035,.176,.127),(.109,.155,.108),
               (.145,.166,.121),(.173,.154,.113),(.274,.169,.123),(.409,.203,.139),
               (.492,.217,.125),(.54,.179,.093),(.568,.096,.078)],'cloth',8 if COMPACT else 10,scale=1.05)
    band(body,.105,.174,.127,.065,'web',12)
    panel(body.at(0,.129,.104),(.093,.023,.055),'black')
    # Carrier tapers toward the collarbones. The magazines follow its front arc.
    loft(body,[(.165,.161,.127),(.187,.183,.141),(.304,.191,.151),
               (.421,.192,.15),(.493,.153,.13),(.513,.122,.117)],'vest',10 if COMPACT else 12,scale=1.9)
    for s in (-1,1):
        panel(body.at(s*.140,0,.506),(.085,.245,.075),'web',.39,True)
        if not COMPACT:
            panel(body.at(s*.136,.118,.46),(.069,.044,.084),'pad')
        panel(body.at(s*.183,-.005,.205),(.086,.154,.157),'vest',.32,True)
        band(body.at(s*.184,-.005),.221,.05,.085,.028,'web',bevel=.32)
    for k in (-1,0,1):
        pouch = body.at(k*.092,.159-.017*abs(k),.279).yaw(.26*k)
        panel(pouch.at(0,0,.059),(.077,.058,.09),'black')
        loft(pouch,[(-.091,.039,.029),(-.072,.045,.044),(.036,.045,.041),
                    (.066,.043,.035)],'vest',bevel=.36)
        band(pouch,.044,.046,.044,.024,'web',bevel=.36)
        if not COMPACT:
            panel(pouch.at(0,.041,.03),(.021,.01,.049),'cord',.19)
    panel(body.at(0,.149,.420),(.179,.054,.091),'vest',.31,True)
    panel(body.at(0,.177,.427),(.118,.01,.041),'web')
    # Kidney-shaped day pack with a floating lid and two compression belts.
    bag = body.at(0,-.194,.334)
    loft(bag,[(-.204,.105,.063),(-.169,.15,.087),(-.085,.161,.096),
              (.072,.162,.102),(.158,.145,.092),(.189,.117,.068)],
         'vest',bevel=.43)
    panel(bag.at(0,-.086,-.025),(.233,.091,.229),'vest',.32,True)
    panel(bag.at(0,-.082,.117),(.262,.077,.089),'cloth',.4,True)
    for h in (-.10,.058):
        band(bag.at(0,-.017),h,.166,.123,.029,'web',bevel=.39)
        if not COMPACT:
            panel(bag.at(.086,-.139,h),(.044,.014,.039),'black')
    if not COMPACT:
        for s in (-1,1):
            for h in (-.10,.058):
                panel(bag.at(.155*s,-.043,h),(.026,.045,.038),'black')
        # First-aid identification on the outside of the side pouch.
        for size in ((.008,.076,.022),(.008,.022,.076)):
            panel(body.at(.228,-.005,.203),size,'cord')
    if EAST:
        panel(bag.at(0,-.124,.119),(.156,.014,.029),'tape')
    radio = body.at(-.184,-.125,.358)
    panel(radio,(.085,.101,.196),'web',.28,True)
    panel(radio.at(0,0,.102),(.067,.077,.088),'black')
    tube(radio(0,0,.135),radio(0,0,.182),.012,'edge',6)
    tip = radio(0,0,.176)
    # A swept flexible antenna lies along the pack in the prone pose.
    direction = (-body.z if prone else body.z)
    for j in range(3):
        nxt = tip+direction*.094-X*(.007+j*.009)-body.y*(.012+j*.005)
        tube(tip,nxt,.0047,'black',5,caps=False)
        tip = nxt


def head(h):
    # Jaw angle, cheek planes, temples, brow and occipital curve.
    skin = 'knit' if EAST else 'flesh'
    loft(h,[(-.127,.041,.044,0,.041),(-.108,.066,.073,0,.025),
            (-.075,.079,.09,0,.011),(-.034,.087,.102,0,.005),
            (.012,.09,.104),(.058,.086,.098,0,-.004),(.102,.066,.079)],
         skin,10)
    for s in (-1,1):
        pad(h.at(.088*s,-.009,-.026),.014,.021,.034,skin,6)
    loft(h.at(0,.099),[(-.064,.015,.012),(-.055,.021,.024),(-.039,.015,.024),
                         (-.006,.01,.009)],skin,6)
    if not EAST:
        tube(h(-.023,.099,-.079),h(.023,.099,-.079),.003,'lip',5)
        for s in (-1,1):
            tube(h(s*.07,.054,-.088),h(s*.092,-.003,.011),.009,'web',5)
    else:
        # Narrow opening in the knitted hood below the raised goggles.
        for s in (-1,1):
            orbital = h.at(.03*s,.096,-.012).yaw(.35*s).pitch(-pi/2)
            loft(orbital,[(-.008,.038,.021),(.008,.034,.016)],'flesh',7,phase=pi/2)
            loft(orbital,[(.007,.024,.007),(.010,.021,.005)],'lip',5,phase=pi/2)
    crown = h.at(0,-.008,0)
    rim = -.038 if EAST else .014
    def cover(j,i,x,y,z):
        lift = max(y,0)*(.45 if EAST else .12) if j<2 else 0
        return x, y, z+lift+(.003*cos(i*5+j) if EAST else 0.)
    loft(crown,[(rim,.116,.133),(rim+.017,.122,.142),(.068,.122,.14),
                (.112,.106,.122),(.149,.076,.091),(.165,.039,.046)],
         ['web','cloth','cloth','cloth','cloth'],12,warp=cover,crease=(1,))
    if not EAST:
        loft(crown,[(.059,.125,.143),(.094,.116,.134)],'tape',12,caps=False)
        panel(h.at(0,-.145,.036),(.093,.015,.035),'web')
    else:
        panel(h.at(0,-.148,.018),(.087,.011,.021),'tape')
    for s in (-1,1):
        if not EAST:
            side = h.at(s*.111,-.01,-.032)
            pad(side,.026,.052,.065,'web')
            pad(side.at(s*.018,0,0),.016,.038,.045,'pad',6)
            tube(h(s*.116,-.092,.001),h(s*.122,-.036,.036),.012,'black',5)
            tube(h(s*.122,-.036,.036),h(s*.107,.069,.043),.013,'web',5)
        else:
            pad(h.at(s*.101,-.021,-.028),.022,.06,.055,'cloth',7)
        g = h.at(.048*s,.131 if EAST else .094,.066 if EAST else -.012).yaw(.32*s)
        # One swept frame, gasket and convex tinted lens per eye.
        visor = g.pitch(-pi/2)
        loft(visor,[(-.022,.049,.031),(.013,.056,.034),(.020,.053,.032),
                    (.020,.046,.025),(.028,.038,.022)],
             ['black','web','black','glass'],bevel=.39,crease=(2,3),
             warp=lambda j,i,x,y,z:(x,y-.08*s*x,z-.21*abs(x)))
        tube(g(-.027,.023,.014),g(.011,.027,.017),.0017,'glint',4,caps=False)
    if EAST:
        band(crown,.063,.126,.145,.032,'web',12)
    else:
        tube(h(-.126,.006,-.04),h(-.093,.107,-.084),.004,'black',5)
        tube(h(-.093,.107,-.084),h(-.042,.119,-.083),.008,'black',5)
    mount = h.at(0,.127,.114 if EAST else .057).pitch(-.28)
    panel(mount,(.054,.032,.055),'pad',.35)
    panel(mount.at(0,.018,.004),(.031,.012,.027),'black',.21)


def rifle(w):
    """Weapon basis starts at the butt plate. +Y is the bore axis."""
    def rod(start, end, r, mat='steel', z=0., n=8, x=0.):
        tube(w(x,start,z),w(x,end,z),r,mat,n)
    def part(y,z,size,mat='steel',x=0.,corner=.24):
        panel(w.at(x,y,z),size,mat,corner)
    part(.009,-.025,(.046,.032,.137),'black',corner=.45)
    if EAST:
        rod(.015,.245,.017,z=.006)
        tube(w(0,.02,-.075),w(0,.19,-.006),.013,'black',6)
        part(.215,-.009,(.049,.049,.069),'edge')
    else:
        rod(.015,.244,.018,z=.001)
        loft(w.at(0,.028,-.036).pitch(-pi/2),
             [(0,.023,.05),(.051,.026,.045,0,-.009),(.148,.02,.027,0,-.023)],
             'black',bevel=.26,hard=True)
        part(.14,-.029,(.043,.061,.021),'edge')
    part(.353,-.008,(.057,.278,.087),corner=.13)
    rod(.228,.489,.029,z=.023)
    part(.391,.014,(.009,.096,.022),'black',x=.029)
    part(.367,.004,(.011,.049,.009),'edge',x=.035)
    # A swept grip, trigger bow and segmented magazine with reinforced floor plate.
    grip = w.at(0,.286,-.091).pitch(-.29)
    panel(grip,(.039,.052,.127),'black',.41)
    part(.336,-.074,(.016,.075,.01),'black')
    part(.367,-.057,(.016,.012,.037))
    mag = w.at(0,.42,-.039)
    bend = .069 if EAST else .026
    rows = [(-.19,.019,.046,0,bend),(-.174,.019,.046,0,bend*.82),
            (-.103,.018,.042,0,bend*.27),(-.047,.018,.04,0,.004),(0,.019,.04)]
    loft(mag,rows,['edge','black','black','black'],bevel=.23,crease=(1,))
    if EAST:
        for s in (-1,1):
            for j in (-1,1):
                tube(mag(.019*s,.021*j,-.028),mag(.019*s,.021*j+.017,-.103),.0038,'edge',4,caps=False)
                tube(mag(.019*s,.021*j+.017,-.103),mag(.019*s,.021*j+.059,-.176),.0038,'edge',4,caps=False)
    else:
        for h in (-.097,-.143):
            band(mag.at(0,.009 if h>-.12 else .018),h,.020,.044,.009,'web',bevel=.22)
    stop = .68 if EAST else .721
    loft(w.at(0,.474,-.004).pitch(-pi/2),[(0,.031,.043),(.037,.034,.046),
         (stop-.474,.028,.039)],'steel',bevel=.44,hard=True)
    for s in (-1,1):
        for j in range(2 if COMPACT else 3):
            part(.591+.037*j,.004,(.006,.026,.013),'black',.032*s,.4)
    rod(stop,.825,.012)
    part(stop+.011,.013,(.043,.037,.059),'black')
    if EAST:
        rod(.48,.713,.015,z=.04)
        tube(w(0,.713,.04),w(0,.741,.003),.014,'steel',6)
        part(.782,.031,(.018,.026,.071))
    rod(.813,.884 if EAST else .865,.021,'edge')
    rod(.845,.862,.022,'black')
    rod(.865 if not EAST else .884,.867 if not EAST else .886,.014,'black')
    if not COMPACT:
        for s in (-1,1):
            part(.843,.001,(.004,.019,.012),'black',.021*s)
        # Front sight post and protective ears.
        part(stop,.056,(.012,.015,.05),'steel')
        for s in (-1,1):
            part(stop,.053,(.006,.023,.047),'black',.017*s)
    part(.435,.051,(.04,.417,.012),'black')
    for j in range(5 if COMPACT else 8):
        part(.25+.047*j,.059,(.044,.022,.009),'edge')
    part(.331,.069,(.043,.084,.023))
    rod(.277,.384,.032,'black',.101,10)
    rod(.29,.367,.034,'steel',.101,10)
    for a,b in ((.275,.278),(.383,.386)):
        rod(a,b,.024,'lens',.101,10)
    tube(w(.025,.332,.104),w(.043,.332,.104),.014,'edge',6)


def arm(s, shoulder, hand, prone, support=False):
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
    loft(sleeve,[(-.067,.052,.061),(-.03,.084,.089),(.03,.096,.093),
                 (.25*l,.091,.088),(.53*l,.084,.083),(.67*l,.081,.084),
                 (.753*l,.072,.075),(.823*l,.077,.081),(.951*l,.072,.072),
                 (l+.03,.058,.055)],'cloth',7)
    loft(sleeve,[(.295*l,.092,.0895),(.505*l,.087,.086)],'tape',7,caps=False)
    loft(cuff,[(-.036,.06,.056),(.012,.072,.073),(.18*m,.076,.077),
               (.32*m,.072,.072),(.49*m,.063,.064),(.61*m,.069,.066),
               (.72*m,.058,.059),(.87*m,.061,.054),(m,.044,.046)],'cloth',7)
    band(cuff,m-.005,.05,.047,.04,'web')
    tube(wrist,goal,.038,'glove',7,end=.044)
    pad(hand,.047,.055,.049,'glove',7)
    for k in range(3):
        a=(k-1)*.022
        if support:
            tube(hand(-.024,a,-.023),hand(.039,a,-.019),.013,'web',4)
        else:
            tube(hand(-.026,.031,a),hand(.032,.034,a),.012,'web',5)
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
        targets = (Frame((-.12,.479,.858)),Frame((.258,.495,.864)))
    elif loader:
        spare = Frame((-.075,.388,.729)).yaw(.87).pitch(.39)
        canister(spare,True)
        targets = (spare.at(0,-.302,-.092), spare.at(0,.26,-.09))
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
        rifle(gun)
        targets = (gun.at(-.008,.549 if prone else .506,-.038),gun.at(.008,.274,-.087))
    for s, hand in zip((-1,1),targets):
        arm(s,body(s*.205,0,.493),hand,prone,s==-1 or loader)


def canister(w,spare=False):
    # Longitudinal rings on a common axis keep the metal bands fully concentric.
    length = .57 if spare else .625
    shaft = w.pitch(-pi/2)
    loft(shaft,[(-length,.096,.096),(-length+.026,.105,.105),(-length+.073,.091,.091),
                (length-.073,.091,.091),(length-.026,.105,.105),(length,.096,.096)],
         ['black','clamp','tube','clamp','black'],12,crease=(1,2,3,4))
    for s in (-1,1):
        t = s*length
        tube(w(0,t,0),w(0,t+.008*s,0),.081,'clamp',12,end=.076)
        for h in (.142,length-.139):
            band(shaft,s*h,.096,.096,.031,'clamp',12)
        band(shaft,s*(length-.093),.094,.094,.012,'trim',12)
    if not spare:
        for i in range(7):
            band(shaft,(i-3)*.031,.095,.095,.013,'pad',12)
        tube(w(0,length+.006,0),w(0,length+.011,0),.066,'black',12)
        tube(w(0,length+.011,0),w(0,length+.015,0),.055,'clamp',12)


def launcher():
    base = Frame((.28,.675,.71))
    for dx,dy in ((-.52,.328),(.51,.291),(.119,-.607)):
        foot = base.at(dx,dy,-.69).yaw(math.atan2(dx,dy))
        panel(foot,(.12,.16,.04),'clamp',.37)
        a,b = base(dx*.11,dy*.11,-.016),foot(0,0,.019)
        stock,l = segment(a,b)
        loft(stock,[(0,.041,.041),(.43*l,.041,.041),(.46*l,.029,.029),(l,.027,.027)],
             ['tube','black','edge'],8,crease=(1,2))
        band(stock,l*.42,.046,.046,.054,'clamp')
        tube(base(0,0,-.204),stock(0,0,l*.44),.012,'clamp',6)
    tube(base(0,0,-.237),base(0,0,.136),.056,'clamp',10)
    for z,r,h,m in ((0,.123,.09,'tube'),(.078,.108,.046,'black'),(.128,.09,.052,'tube')):
        tube(base(0,0,z-h*.5),base(0,0,z+h*.5),r,m,12)
    panel(base.at(0,0,.192),(.259,.304,.147),'clamp',.27,True)
    tube(base(-.156,0,.194),base(.157,0,.194),.064,'edge',10)
    w=base.at(0,.065,.336).pitch(.081)
    canister(w)
    for d in (-.147,.147):
        band(w.pitch(-pi/2),d,.106,.106,.042,'black',12)
        panel(w.at(0,d,-.099),(.174,.05,.095),'tube',.22)
    # The sight projects back to the gunner's right eye.
    sight=base.at(-.219,-.072,.322).pitch(.052)
    panel(sight,(.248,.362,.196),'tube',.26,True)
    panel(sight.at(0,.173,0),(.231,.062,.174),'clamp')
    for x,r in ((-.048,.055),(.057,.036)):
        tube(sight(x,.193,.01),sight(x,.242,.01),r,'black',12)
        tube(sight(x,.236,.01),sight(x,.246,.01),r*.78,'edge',12)
        tube(sight(x,.246,.01),sight(x,.247,.01),r*.64,'lens',12)
    tube(sight(0,-.158,0),sight(0,-.251,0),.041,'black',10,end=.056)
    panel(sight.at(-.123,-.028,0),(.022,.169,.126),'clamp')
    for j in range(4):
        panel(sight.at(-.139,-.036+j*.031,0),(.015,.014,.098),'edge')
    for x in (-.12,.258):
        tube(base(-.04,0,.16),V((x,.495,.918)),.022,'clamp',7)
        tube(V((x,.495,.918)),V((x,.478,.794)),.023,'black',7)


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


def assemble(pose, faction):
    global B,EAST,COMPACT
    clear_scene()
    EAST = faction=='severia'
    COMPACT = pose in ('prone','atgm')
    M.update(cloth=M[faction.title()+' ripstop'],vest=M[faction.title()+' PALS'],
             steel=M['Parkerized steel'])
    for label in ('Tape','Ring','Web','Pad','Cord'):
        M[label.lower()] = M[('East' if EAST else 'West')+label]
    for i,(x,y,a) in enumerate(formation(pose)):
        B = Surface()
        fighter(pose,i)
        if pose=='prone':
            # Compress soft cloth against the ground without moving the skeleton.
            for v in B.bm.verts:
                if v.co.z<.015:
                    v.co.z = max(0, v.co.z)**2/.015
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
        for img in g['images']:
            view = g['bufferViews'][img['bufferView']]
            f.seek(bin_offset+view.get('byteOffset',0))
            png = f.read(24)
            assert png[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',png[16:24])==(1024,1024)
    assert len(g['images'])==(12 if 'prone' in path.name else 9)
    nodes = [n for n in g['nodes'] if n['name']=='tactical-ring']
    assert len(nodes)==1 and len(g['meshes'][nodes[0]['mesh']]['primitives'])==1
    count, bounds = 0,[]
    for mesh in g['meshes']:
        for p in mesh['primitives']:
            assert p.get('mode',4)==4
            a = p['attributes']
            assert {'NORMAL','TANGENT','TEXCOORD_0','POSITION'} <= a.keys()
            count += g['accessors'][p['indices']]['count']//3
            pos = g['accessors'][a['POSITION']]
            bounds.extend([pos['min'],pos['max']])
    lo,hi = np.min(bounds,axis=0),np.max(bounds,axis=0)
    fmt = lambda vec: '('+', '.join(f'{x:.5f}' for x in vec)+')'
    print(f'{path.name} | {count:,} triangles | Y-up {fmt(lo)} to {fmt(hi)} | {size:,} bytes',flush=True)
    assert 10000<=count<=17500 and abs(lo[1])<.0001, (path,count,lo)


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
            export_animations=False,export_image_format='AUTO')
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
        stripe = '#ffbc05' if faction=='orelia' else '#ff3446'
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
