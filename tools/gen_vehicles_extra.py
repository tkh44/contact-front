"""Blender 4.5 build for the Korsar, cargo wreck and field supply cache.
Run with tools/blender/blender --background --python tools/gen_vehicles_extra.py.
Metres, +Z up, nose -Y. Atlas, mesh utilities and studio adapted from gen_armor.
"""
from contextlib import contextmanager, nullcontext
from PIL import ImageFont
import sys
import io
import json
import math
import struct
from pathlib import Path
from math import pi, sin, cos, atan2, radians, sqrt

import bpy
import bmesh
from mathutils import Vector, Matrix
import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'models'
PREVIEW = Path('/tmp/armor_previews')
OUT.mkdir(exist_ok=True, parents=True)
PREVIEW.mkdir(exist_ok=True, parents=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
TAU = 2*pi
A, M, S, T, G, O = 'armor', 'mud', 'steel', 'track', 'grille', 'glass'
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import gen_armor as armor
from gen_armor import atlas, material, rgb, tiles, bake_ao, check_ao
sample=armor.sample.copy()

# Each assembly has one BMesh. Closed lofts share their station vertices.
# A face holds either a material region or explicitly oriented decal coordinates.
class Assembly:
    def __init__(self,name):
        self.name=name
        self.bm=bmesh.new()
        self.zones={}
        self.created=[]
    def ring(self,points):
        row=[self.bm.verts.new(p) for p in points]
        self.created.extend(row)
        return row
    def face(self,verts,k,smooth=False):
        f=self.bm.faces.new(verts)
        f.smooth=smooth
        self.zones[f]=k
    def finish(self,parent,mat):
        bm=self.bm
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        # Flattening the footprint deforms some of the tread quads enough
        # that their two halves need different projection planes.
        if self.name=='Blown_Wheels':
            split=bmesh.ops.triangulate(bm,faces=list(bm.faces))
            for tri,original in split['face_map'].items():
                self.zones[tri]=self.zones[original]
        bm.normal_update()
        uv=bm.loops.layers.uv.new('Atlas')
        for f in bm.faces:
            k=self.zones[f]
            if isinstance(k,dict):
                for l in f.loops: l[uv].uv=k[l.vert]
                continue
            nx,ny,nz=map(abs,f.normal)
            # Metric box projection. A common coordinate frame keeps adjacent
            # armour courses and the vertical dirt line registered.
            if nz>=max(nx,ny): axes=(1,0) if k==M else (0,1)
            elif nx>=ny: axes=(1,2)
            else: axes=(0,2)
            if k in grain_zones and axes==(0,1):
                ext=[max(v.co[j] for v in f.verts)-min(v.co[j] for v in f.verts) for j in axes]
                if ext[1]>ext[0]: axes=(1,0)
            x,y,a,b=sample[k]
            center=f.calc_center_median()
            for j,axis in enumerate(axes):
                coords=[l.vert.co[axis] for l in f.loops]
                if k in prop_zones:
                    # Register adjacent faces in world space, sliding the sample
                    # window only when the mapped polygon would leave its tile.
                    width=(a-x,b-y)[j]
                    density=295 if k in grain_zones else (370 if k=='cloth' else 205)
                    scale=max(width/density,(max(coords)-min(coords))*1.02)
                    offset=.5-round(center[axis]/scale)
                    vals=[offset+q/scale for q in coords]
                    shift=max(0,-min(vals))+min(0,1-max(vals))
                    vals=[q+shift for q in vals]
                elif k=='arch' and axis==2:
                    # The rolled lip catches splash higher than the flat skirt.
                    vals=[min(.98,max(.02,(p-.39)/1.55)) for p in coords]
                elif k==M and axis==2:
                    vals=[min(.995,max(.005,(p+.015)/1.6)) for p in coords]
                elif k in (A,M,'arch'):
                    scale=7.95 if k==A or j==0 else 3.95
                    offset=.5 if axis!=2 else .26
                    if parent and k==A:
                        offset+=.138 if j==0 else -.092
                    vals=[offset+p/scale for p in coords]
                    if min(vals)<0 or max(vals)>1:
                        vals=[.5+(p-center[axis])/scale for p in coords]
                else:
                    extent=max(coords)-min(coords)
                    scale=max(extent*1.05, (.44 if j==0 else .76) if k not in ('log','rim','tyre') else (.7 if j==0 else .2))
                    lo=(min(coords)+max(coords))/2
                    vals=[.5+(p-lo)/scale for p in coords]
                m,n=(x,a) if j==0 else (y,b)
                for l,val in zip(f.loops,vals):
                    l[uv].uv[j]=(m+2+(n-m-4)*val)/1024
        for e in bm.edges:
            if e.is_manifold and e.calc_face_angle(0)>radians(68 if self.name=='Sandbag_Parapet' else 32): e.smooth=False
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
        if parent: bm.transform(Matrix.Translation(-parent.location))
        mesh=bpy.data.meshes.new(self.name)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        if parent: obj.parent=parent
        mesh.materials.append(mat)
        print('  ',self.name,sum(len(p.vertices)-2 for p in mesh.polygons),flush=True)
        return obj

def group(name):
    global part
    part=Assembly(name)
    groups.append(part)

def loft(rings,k=A,smooth=False,cap=True,loop=False,cap_key=None):
    rows=[part.ring(row) for row in rings]
    if cap and not loop:
        part.face(rows[0][::-1],k if isinstance(k,str) else k[0])
        part.face(rows[-1],cap_key or (k if isinstance(k,str) else k[-1]))
    for i,(a,b) in enumerate(zip(rows,rows[1:]+(rows[:1] if loop else []))):
        for j in range(len(a)):
            part.face([a[j-1],a[j],b[j],b[j-1]], k if isinstance(k,str) else k[i],smooth)

def basis(axis):
    w=V(axis).normalized()
    u=(X if abs(w.x)<.9 else Y)
    v=w.cross(u).normalized()
    return v.cross(w),v,w

def lathe(c,axis,profile,k=A,n=12,phase=0,loop=False):
    u,v,w=basis(axis)
    ring=[u*cos(i*TAU/n+phase)+v*sin(i*TAU/n+phase) for i in range(n)]
    loft([[V(c)+w*z+d*r for d in ring] for z,r in profile],k,True,loop=loop)

def rod(a,b,r,k=S,n=8,r2=None):
    d=V(b)-V(a)
    lathe(a,d,[(0,r),(d.length,r if r2 is None else r2)],k,n)

def pipe(points,r,k=S,n=6):
    pts=list(map(V,points))
    rows=[]
    for i,p in enumerate(pts):
        d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        if not i: u=basis(d)[0]
        v=d.cross(u).normalized()
        u=v.cross(d)
        rows.append([p+r*(u*cos(j*TAU/n)+v*sin(j*TAU/n)) for j in range(n)])
    loft(rows,k,True)

def outline(w,d,cut):
    x,y=w/2,d/2
    t=min(cut,x*.95,y*.95)
    if t<=0: return [(-x,-y),(x,-y),(x,y),(-x,y)]
    return [(-x+t,-y),(x-t,-y),(x,-y+t),(x,y-t),(x-t,y),(-x+t,y),(-x,y-t),(-x,-y+t)]

def plate(c,size,k=A,cut=0,bevel=0,axes=(X,Y,Z)):
    u,v,w=axes
    a,b,h=size
    steps=[(-h/2,0),(h/2,0)]
    if bevel:
        t=min(bevel,h*.46,a*.24,b*.24)
        steps=[(-h/2,t),(-h/2+t,0),(h/2-t,0),(h/2,t)]
    bands=[k]*(len(steps)-1)
    if bevel and k==A: bands[-1]='wear'
    loft([[V(c)+u*x+v*y+w*z for x,y in outline(a-2*t,b-2*t,cut)] for z,t in steps],bands,cap_key=k)

def badge(c,u,v,w,h,key='iff',flip=False):
    # Explicit UV corners so a graphic can never cross an atlas seam.
    x,y,a,b=sample[key]
    corners=[(0,0),(1,0),(1,1),(0,1)]
    vs=part.ring([V(c)+u*w*(s-.5)+v*h*(t-.5) for s,t in corners])
    part.face(vs,{vert:((x+3+(a-x-6)*(1-s if flip else s))/1024,
                        (y+3+(b-y-6)*t)/1024) for vert,(s,t) in zip(vs,corners)})

def beam(a,b,width,height,k=A):
    u,v,w=basis(V(b)-V(a))
    plate((V(a)+V(b))/2,(width,height,(V(b)-V(a)).length),k,axes=(u,v,w))

def stud(p,d=Z,r=.019,k='rim'):
    u,v,w=basis(d)
    foot=[V(p)+r*(u*cos(i*pi/3)+v*sin(i*pi/3)) for i in range(6)]
    rows=[part.ring(row) for row in [foot,[q+w*r*.58 for q in foot]]]
    part.face(rows[1],k)
    for i in range(6):
        a,b=rows
        part.face([a[i-1],a[i],b[i],b[i-1]],k)

def side(s):
    return (s*Y,Z,s*X)

def slope(angle):
    return (X,Y*cos(angle)+Z*sin(angle),Z*cos(angle)-Y*sin(angle))

def rect_section(y,coords):
    return [(x,y,z) for x,z in coords]+[(-x,y,z) for x,z in reversed(coords)]

def grill(c,w,h,count,angle=0):
    u,v,n=slope(angle)
    c=V(c)
    # Continuous return to a dark floor just above the deck. The louvres
    # stand clear of the floor, leaving real shadow gaps between blades.
    loft([[c+u*x+v*y+n*z for x,y in outline(w-2*t,h-2*t,cut)]
          for z,t,cut in [(-.016,0,.038),(.036,0,.038),(.044,.01,.032),
                          (.044,.035,.019),(.006,.042,.015)]],[A,'wear',A,S],cap_key=G)
    for j in range(count):
        t=(h-.1)*((j+.5)/count-.5)
        plate(c+v*t+n*.032,(w-.079,(h-.1)/count*.48,.016),S,axes=slope(angle+.42))
    for s in (-1,1):
        for t in (-1,1): stud(c+u*s*(w/2-.031)+v*t*(h/2-.031)+n*.044,n,.013)

def shackle(c,sf):
    c=V(c)
    plate(c,(.17,.116,.124),M,.024)
    pts=[c+Y*sf*.036+Z*.053]
    pts.extend(c+Y*sf*(.119+.067*sin(i*pi/6))+Z*.067*cos(i*pi/6) for i in range(7))
    pipe(pts+[c+Y*sf*.036-Z*.053],.023,S)
    rod(c-X*.103,c+X*.103,.031,'rim')

def lamp(c):
    c=V(c)
    lathe(c,-Y,[(-.112,.089),(.028,.092),(.044,.078),(.046,.061)],[A,S,'rim'],12)
    lathe(c,-Y,[(.047,.061),(.061,.052),(.07,.026)],'light',12)
    for side_x in [-.1,.1]:
        q=c+X*side_x
        pipe([q-Z*.105,q-Y*.081+Z*.096,q-Y*.02+Z*.135,q+Y*.102+Z*.108],.011,A,5)
    for dz in (.047,.121):
        rod(c-X*.106-Y*.08+Z*dz,c+X*.106-Y*.08+Z*dz,.01,A,5)

def tail(c):
    c=V(c)
    plate(c,(.19,.076,.106),S,.018)
    plate(c+Y*.043,(.137,.019,.06),'red',.008)

def scope(c,a=0,w=.126):
    u=X*cos(a)+Y*sin(a)
    v=Z.cross(u)
    plate(c,(w,.095,.097),A,.016,axes=(u,v,Z))
    plate(V(c)-v*.05+Z*.006,(w*.81,.013,.049),O,axes=(u,v,Z))

def hatch(c,r,count=3):
    c=V(c)
    lathe(c,Z,[(0,r),(.039,r),(.049,r*.93),(.067,r*.91),(.082,r*.84)],[A,S,A,A],16)
    for i in range(count):
        a=(i-(count-1)*.5)*.64
        scope(c+V((sin(a),-cos(a),0))*r*.91+Z*.076,a,.124)
    pipe([c+V((dx,.067,z)) for dx,z in [(-.077,.08),(-.065,.118),(.065,.118),(.077,.08)]],.012,S,5)
    rod(c-X*.125+Y*r*.88+Z*.065,c+X*.125+Y*r*.88+Z*.065,.028,A)

def antenna(c,height):
    c=V(c)
    lathe(c,Z,[(0,.052),(.058,.048),(.063,.028),(.144,.028),(.186,.016)],S,8)
    rod(c+Z*.168,c+Z*height+Y*.076,.009,S,6,.0035)
    for z in (.083,.112): rod(c+Z*z,c+Z*(z+.012),.032,'rim',6)

def render(name,objects,cam):

    # Fit the actual projected silhouette, allowing headroom for both aerial tips.
    view=V({'btr_orelia':(-10,-9.3,6.6),'btr_severia':(10,-8.7,5.35),
            'wreck_truck':(10,-8.7,6.4),'crates_ammo':(6,-10,8)}[name]).normalized()
    rot=(-view).to_track_quat('-Z','Y')
    inv=rot.inverted().to_matrix()
    bounds=[]
    for obj in objects:
        if obj.type!='MESH': continue
        verts=np.empty(len(obj.data.vertices)*3,dtype='f')
        obj.data.vertices.foreach_get('co',verts)
        coords=verts.reshape(-1,3)+np.array(obj.matrix_world.translation)
        bounds.append(coords@np.asarray(inv).T)
    points=np.concatenate(bounds)
    size=np.ptp(points,axis=0)
    center=V((points.min(0)+points.max(0))*.5)
    cam.rotation_euler=rot.to_euler()
    cam.location=rot@center+view*18
    cam.data.ortho_scale=max(size[0],size[1]*4/3)*1.106
    path=PREVIEW/(name+'.png')
    bpy.context.scene.render.filepath=str(path)
    result=bpy.ops.render.render(write_still=True)
    assert result=={'FINISHED'}
    with Image.open(path) as im:
        assert im.format=='PNG' and im.size==(800,600)
        assert np.asarray(im).std()>12
    print('Verified studio preview',path,flush=True)


SIGNS=(-1,1)
FRONT=(X,Z,-Y)
grain_zones={'char','pine','green','olive'}
prop_zones=set()

@contextmanager
def local(origin=(0,0,0),yaw=0,rotation=None):
    """Bake a local coordinate frame directly into the current mesh."""
    start=len(part.created)
    yield
    r=rotation if rotation is not None else Matrix.Rotation(yaw,3,'Z')
    for v in part.created[start:]:
        v.co=V(origin)+r@v.co

def handle(c,u,n,w,h,r=.011,k=S):
    pipe([V(c)+u*(a*w)+n*(b*h) for a,b in
          [(-.5,0),(-.46,.86),(.46,1),(.5,0)]],r,k,5)

def section(c,u,v,points,depth,k):
    w=u.cross(v)
    loft([[V(c)+x*u+y*v+z*w for x,y in points] for z in (-depth/2,depth/2)],k)

@contextmanager
def panel_uv(key,axes,origin,span):
    """Project the broad faces before the assembly is bent or rotated."""
    first=len(part.bm.faces)
    yield
    x,y,a,b=sample[key]
    for face in list(part.bm.faces)[first:]:
        face.normal_update()
        if abs(face.normal[3-sum(axes)])<.45: continue
        uv={}
        for vert in face.verts:
            s,t=[(vert.co[i]-lo)/d for i,lo,d in zip(axes,origin,span)]
            uv[vert]=((x+2+s*(a-x-4))/1024,(y+2+t*(b-y-4))/1024)
        part.zones[face]=uv

def jerry(k=A,trim=S):
    # Local origin is the bottom centre. Narrow end faces the pour spout.
    can=k=='can'
    with panel_uv(k,(0,2),(-.166,0),(.332,.425)) if can else nullcontext():
        loft([[(x+dx,y,z) for x,y in outline(w,.166,cut)] for z,w,dx,cut in
              [(0,.304,0,.023),(.016,.332,0,.028),(.364,.332,0,.028),
               (.407,.287,.012,.024),(.425,.187,.048,.021)]],k)
    for sign in SIGNS:
        for slope_sign in SIGNS:
            beam((-.121,.085*sign,.187-slope_sign*.132),
                 (.121,.085*sign,.187+slope_sign*.132),.022,.019,k)
        plate((0,.092*sign,.187),(.072,.061,.014),k,.012,axes=FRONT)
    if can:
        # Crimped steel bottom rim and a recessed filler with a flip latch.
        plate((0,0,.02),(.342,.175,.021),'can_edge',.031)
        rod((-.117,0,.404),(-.14,0,.445),.047,'black',10)
        beam((-.148,-.037,.444),(-.148,.037,.444),.012,.013,'clip')
    for y in (-.045,0,.045):
        pipe([(-.048,y,.415),(-.016,y,.469),(.124,y,.469),(.143,y,.398)],.013,'black' if can else k,5)
    rod((-.103,0,.381),(-.133,0,.437),.042,trim,8)
    beam((-.159,0,.426),(-.098,0,.462),.021,.022,k)

AXLES=(-2.42,-1.12,.58,1.88)
def bogies():
    group('Wheels_8x8')
    for y in AXLES:
        c=V((0,y,.54))
        lathe(c,X,[(-1.2,.067),(-.24,.074),(-.13,.163),(.13,.163),(.24,.074),(1.2,.067)],S,8)
        for s in SIGNS:
            d=s*X
            p=c+1.26*d
            lathe(p,d,[(-.15,.285),(-.202,.386),(-.183,.478),(-.14,.517),
                       (.14,.517),(.186,.478),(.206,.401),(.198,.328),(.17,.286)],'tyre',26,loop=True)
            # Paired, staggered chevrons. The tread blocks taper and break
            # down over the shoulder, with open roots buried in the carcass.
            for i in range(24):
                for side_sign in SIGNS:
                    t=TAU*(i+.12*side_sign)/24
                    out=Y*cos(t)+Z*sin(t)
                    tang=Z*cos(t)-Y*sin(t)
                    rows=[]
                    for x,b,h,w in [(.002,-.046,.553,.041),(.15,.028,.55,.045),(.196,.043,.49,.034)]:
                        q=p+d*x*side_sign+tang*b
                        rows.append(part.ring([q+out*a+tang*f for a,f in
                               [(h-.067,-w),(h,-w*.8),(h,w*.8),(h-.067,w)]]))
                    for a,b in zip(rows,rows[1:]):
                        for j in (1,2,3): part.face([a[j-1],a[j],b[j],b[j-1]],'tyre')
                    for row in (rows[0],rows[-1]): part.face(row,'tyre')
            lathe(p,d,[(.09,.29),(.196,.306),(.21,.293),(.202,.267),(.107,.232),
                       (.095,.203),(.142,.165),(.169,.147),(.174,.103)],
                  [M,'rim',S,M,S,M,A,A],16)
            lathe(p,d,[(.163,.103),(.211,.095),(.23,.07),(.235,.048)],A,10)
            for j in range(8):
                t=j*pi/4
                stud(p+d*.166+(Y*cos(t)+Z*sin(t))*.129,d,.018,'rim')
            pipe([p+d*x+Z*z for x,z in [(.215,.023),(.234,.084),(.214,.24),(.2,.277)]],.014,S,5)
            for h in (-.077,.108):
                for a in SIGNS:
                    beam(c+d*.51+Z*h+Y*.26*a,c+d*1.144+Z*(h-.032),.076,.06,S)
            rod(c+d*1.05-Z*.061,c+d*.811+Z*.448,.057,S,6)
            for i in range(4):
                q=c+d*(.992-i*.031)+Z*(.062+i*.066)
                rod(q,q-.012*d+.027*Z,.087,M,6)
    for v in part.created:
        if v.co.z<.006: v.co.z=0

def hull():
    group('Hull_Armor')
    sample['arch']=sample[M]
    # Keel, submerged chines, shoulder rail and roof edge at each bulkhead.
    stations=[(-3.62,.96,1.025,1.18,1.025,1.11,1.05,1.17),
              (-3.31,.73,.917,1.226,1.10,1.207,1.244,1.304),
              (-2.96,.534,.958,1.256,1.136,1.335,1.248,1.417),
              (-2.71,.455,.988,1.259,1.162,1.423,1.216,1.499),
              (-2.15,.42,1,1.26,1.17,1.452,1.19,1.92),
              (2.72,.42,1,1.26,1.17,1.452,1.19,1.92),
              (3.42,.53,1.13,1.21,1.09,1.392,1.11,1.824),
              (3.62,.86,1.16,1.142,1.056,1.31,1.082,1.677)]
    rings=[]
    for y,z,chine,w,h,outer,roof,top in stations:
        rings.append(part.ring(rect_section(y,[(.38,z),(chine,1.05),(w,h),(outer,h+.076),
            (outer-.008,h+.095),(roof+.011,top-.022),(roof-.014,top)])))
    for a,b in zip(rings,rings[1:]):
        for j,k in enumerate((M,M,M,M,'wear',A,'wear',A,'wear',A,'wear',M,M,M)):
            part.face([a[j-1],a[j],b[j],b[j-1]],k)
    for ring in (rings[0],rings[-1]): part.face(ring,A)
    # Recess the hull behind each tyre. The outer skirt follows each arch.
    for s in SIGNS:
        path=[(-3.49,.919,1.25),(-3.06,.745,1.41)]
        for i,y in enumerate(AXLES):
            path.extend([(y+dy,z,1.464) for dy,z in
                         [(-.615,.716),(-.49,.952),(-.302,1.133),(.302,1.133),(.49,.952),(.606,.716)]])
            if i==1: path.extend([(-.472,.578,1.415),(-.056,.578,1.415)])
        path.extend([(2.62,.689,1.46),(3.34,.741,1.396),(3.546,.93,1.332)])
        def top(y): return min(1.28,1.191+(y+3.49)*.18,1.29-(y-3.28)*.24)
        loft([[(s*x,y,z) for x,z in [(.965,h),(w-.036,h),(w,h+.055),(w,top(y)),(.97,top(y))]]
              for y,h,w in path],M)
        loft([[(s*x,y,z) for x,z in [(w-.043,h),(w+.006,h),(w+.006,h+.047),(w-.043,h+.047)]]
              for y,h,w in path],'arch')
        for y in AXLES:
            # Dark return flange inside the wheel opening.
            loft([[(s*x,y+dy,z+dz) for x,dz in [(1.025,0),(1.47,0),(1.47,.028),(1.025,.028)]]
                  for dy,z in [(-.598,.7),(-.475,.94),(-.3,1.115),(.3,1.115),(.475,.94),(.598,.7)]],'tyre')
        for y in (-1.818,2.49):
            plate((1.242*s,y+.045,.562),(.41,.04,.467),'tyre',.012,axes=slope(.16))
    group('Hull_Details')
    for s in SIGNS:
        d=X*s
        # Recessed glazing on the cab slope with a raised hinged armour visor.
        ang=math.atan2(.421,.56)
        u,v,n=slope(ang)
        c=V((.531*s,-2.425,1.723))
        plate(c,(.933,.558,.062),S,.062,.011,(u,v,n))
        plate(c+.034*n,(.83,.444,.012),O,.046,axes=(u,v,n))
        for sign in SIGNS:
            plate(c+v*.229*sign+n*.046,(.843,.034,.042),'tyre',.009,axes=(u,v,n))
            plate(c+u*.417*sign+n*.046,(.032,.438,.042),'tyre',.009,axes=(u,v,n))
        pivot=c-u*.216*s-v*.228+n*.064
        rod(pivot,pivot+n*.023,.029,S)
        rod(pivot+n*.017,c+u*.053*s-v*.066+n*.064,.012,S)
        rod(c-u*.215*s-v*.13+n*.054,c+u*.317*s+n*.054,.013,'tyre',6)
        hinge=c+v*.251+n*.076
        rod(hinge-X*.471,hinge+X*.471,.034,S)
        for dx in (-.379,0,.379):
            rod(hinge+X*(dx-.077),hinge+X*(dx+.077),.049,A,10)
        u2,v2,n2=slope(.181)
        plate(hinge-v2*.214,(.929,.449,.041),A,.055,.01,(u2,v2,n2))
        for dx in (-.332,.332):
            beam(hinge+X*dx-v*.269,hinge+X*dx-v2*.313,.022,.024,S)
            beam(hinge+X*dx+n2*.029,hinge+X*dx-v2*.388+n2*.029,.036,.024,A)
        hatch((s*.617,-1.737,1.913),.307)
        grill((s*.721,-1.112,1.923),.824,.491,7)
        lamp((s*1.065,-3.144,1.426))
        plate((s*1.061,-3.117,1.326),(.352,.317,.068),A,.044)
        shackle((s*.839,-3.452,.973),-1)
        plate((s*1.061,-3.293,1.264),(.349,.153,.032),A,.014,axes=FRONT)
        badge((s*1.061,-3.311,1.264),X,Z,.325,.141,'stripe')
        # Split door between axle pairs. Capture the incline of the sponson.
        plate((s*1.435,-.27,.953),(.496,.653,.051),S,.049,axes=side(s))
        plate((s*1.47,-.27,.957),(.456,.606,.029),M,.042,axes=side(s))
        v=V((-s*.262,0,.674)).normalized()
        n=(s*Y).cross(v)
        c=V((s*1.337,-.27,1.566))
        plate(c,(.684,.652,.066),S,.076,axes=(s*Y,v,n))
        plate(c+n*.038,(.64,.611,.032),A,.069,axes=(s*Y,v,n))
        port_front=c+n*.072+v*.074
        lathe(port_front,n,[(-.025,.112),(.019,.104),(.023,.08),(.012,.068),(-.006,.061)],
              [S,A,G,O],10)
        for y in (-.476,-.086):
            rod((s*1.484,y-.053,1.26),(s*1.484,y+.053,1.26),.026,S,6)
        handle((s*1.483,-.27,1.124),Y,d,.229,.031)
        handle((s*1.356,-.27,.603),Y,d-Z,.347,.142,.021)
        handle(c+n*.058-v*.148,Y,n,.226,.057)
        for y in (.475,1.216,1.955):
            c=V((s*1.319,y,1.604))
            lathe(c,n,[(-.035,.116),(.026,.118),(.068,.097),(.074,.072),(.032,.056),(.029,.039)],
                  [A,A,S,G,O],14)
            # A sloped steel hood surrounds the narrow recessed episcopes.
            q=c+v*.174
            loft([[q+s*Y*x+v*z+n*t for x,z in outline(w,h,0)]
                  for w,h,t in [(.274,.089,-.021),(.274,.089,.044),
                                (.23,.051,.044),(.211,.039,.012)]],[A,S,G],cap_key=O)
            rod(c-Y*.084+v*.078+n*.052,c+Y*.084+v*.078+n*.052,.021,S,6)
            handle(c+v*.246,Y,n,.3,.073,.015)
            for sign in SIGNS:
                stud(c+Y*sign*.098+n*.042,n,.014)
        handle((s*1.468,1.177,1.206),Y,d,.582,.055,.017)
        for y,key,w in ((-1.457,'iff',.727),(2.536,'stripe',.479)):
            c=V((s*1.329,y,1.588))
            plate(c,(w,.489,.019),A,.023,axes=(s*Y,v,n))
            badge(c+n*.013,s*Y,v,w-.021,.466,key,s>0)
        # Waterjet nozzles let into the transom with steerable vanes.
        c=V((s*.762,3.534,.962))
        lathe(c,Y,[(-.168,.271),(.083,.24),(.112,.222),(.111,.186),(.038,.175)],[M,M,S,'tyre'],16)
        lathe(c,Y,[(.022,.268),(.141,.265),(.164,.241),(.164,.208),(.107,.205)], [M,A,S,S,A],20,loop=True)
        for j in range(8):
            stud(c+Y*.163+.231*(X*cos(j*pi/4)+Z*sin(j*pi/4)),Y,.014)
        for z in (-.125,-.045,.035,.115):
            plate(c+Z*z+Y*.089,(2*sqrt(.181**2-z*z),.093,.019),S,axes=slope(.37))
        tail((s*1.024,3.631,1.322))
        plate((s*.846,3.09,1.982),(.509,.644,.285),A,.047,.023)
        plate((s*.846,3.09,2.124),(.534,.66,.047),A,.029)
        handle((s*.846,3.422,1.995),X,Y,.202,.064)
        with local((s*.41,3.271,1.818),s*.092): jerry()
        badge((s*.656,3.623,1.469),-X,Z,.397,.336,'stripe')
        lathe((s*.544,1.764,1.917),Z,[(-.014,.402),(.024,.4),(.038,.385)],S,20)
        hatch((s*.544,1.764,1.95),.368,2)
        for dx in (-.154,.154):
            plate((s*.544+dx,2.095,1.992),(.078,.185,.067),A,.009,.009)
        for y in (.932,2.408): handle((s*1.096,y,1.922),Y,Z,.323,.063,.016)
    plate((0,3.617,1.318),(.677,.61,.047),A,.07,axes=(-X,Z,Y))
    badge((0,3.644,1.337),-X,Z,.536,.461)
    rod((-.98,3.633,1.69),(.98,3.633,1.69),.038,S)
    for s in SIGNS:
        lathe((s*.981,3.641,1.69),Y,[(-.019,.084),(.022,.084),(.022,.043),(-.019,.043)],A,8,loop=True)
    grill((0,2.555,1.921),1.284,.48,7)
    # Hinged trim vane, bow cable and cutter.
    u,v,n=slope(1.127)
    c=V((0,-3.551,1.154))
    plate(c,(1.666,.407,.066),A,.046,.013,(u,v,n))
    for dz in (-.126,0,.126):
        plate(c+v*dz+n*.044,(1.553,.03,.032),A,axes=(u,v,n))
    for s in SIGNS:
        rod(c+X*s*.584+v*.139,c+X*s*.584+V((0,.489,.205)),.029,S)
        rod(c+X*s*.449-v*.206,c+X*s*.728-v*.206,.04,S)
    pipe([(x,-3.611-.073*(1-x*x),.915-.156*(1-(x/.841)**2))
          for x in np.linspace(-.84,.84,13)],.018,'rim',7)
    rod((-.811,-3.026,1.341),(-.811,-3.082,2.211),.02,S,6,.012)
    beam((-.811,-3.08,2.03),(-.811,-3.179,2.177),.022,.028,S)
    # External exhaust along the starboard rear quarter.
    pipe([(1.032,2.05,1.855),(1.315,2.139,1.757),(1.372,2.297,1.711),
          (1.372,3.259,1.711),(1.388,3.514,1.51)],.067,S,8)
    rod((1.375,2.246,1.718),(1.375,3.299,1.718),.116,G,12)
    for y in (2.26,2.539,3.041,3.242):
        rod((1.375,y,1.718),(1.375,y+.042,1.718),.132,A,10)

TURRET_PARTS={'Turret_RWS_Cradle','Autocannon_30mm','ATGM_Pods','Turret_Optics_Smoke'}
def korsar():
    hull()
    bogies()
    group('Turret_RWS_Cradle')
    lathe((0,-.25,1.914),Z,[(0,.746),(.075,.741),(.088,.664),(.142,.653),(.183,.699)],
          [A,S,S,A],24)
    loft([[(x+shift,y-.19,z) for x,y in outline(w,h,cut)] for z,w,h,cut,shift in
          [(2.062,1.42,1.29,.248,0),(2.233,1.677,1.51,.214,0),
           (2.514,1.53,1.218,.197,.044),(2.63,1.231,.992,.112,.069)]],A)
    for s in SIGNS:
        plate((s*.351,-.762,2.375),(.182,.548,.403),A,.055,.024,slope(.21))
        rod((s*.365,-.813,2.385),(s*.479,-.813,2.385),.125,S,12)
        plate((s*.729,.167,2.37),(.345,.698,.402),A,.052,.016)
        plate((s*.729,.167,2.578),(.356,.702,.046),A,.044)
        badge((s*.904,.167,2.373),s*Y,Z,.516,.347,'iff',s>0)
        handle((s*.721,.528,2.374),X,Y,.196,.055)
    plate((.327,-1.021,2.334),(.168,.27,.168),A,.031)
    rod((.327,-1.121,2.334),(.327,-1.697,2.334),.041,S,10)
    rod((.327,-1.686,2.334),(.327,-1.756,2.334),.054,'tyre',10)
    plate((-.35,-.949,2.229),(.224,.348,.139),S,.019,axes=slope(.39))
    plate((-.35,-1.112,2.169),(.192,.018,.091),G,axes=slope(.39))
    group('Autocannon_30mm')
    armor.autocannon(2.386,lathe)
    group('ATGM_Pods')
    line=V((0,-cos(.082),sin(.082)))
    for s in SIGNS:
        p=V((1.063*s,-.257,2.505))
        lathe(p,line,[(-.744,.107),(-.709,.146),(-.646,.145),(-.633,.119),
              (.621,.119),(.631,.141),(.704,.141),(.733,.124),(.746,.079)],
              [S,A,S,A,S,A,A,A],14)
        for j in range(8):
            t=pi*j/4
            q=p+.121*(X*cos(t)+line.cross(X)*sin(t))
            beam(q-line*.61,q+line*.61,.014,.013,A)
        for t in (-.44,.335):
            rod(p+line*t,p+line*(t+.041),.134,S,12)
            beam(p+line*t-Z*.137,p-X*s*.314-Z*.31,.077,.075,A)
        plate(p-Z*.147,(.241,1.27,.054),A,.035,axes=slope(-.082))
        rod(p-X*s*.42-Z*.211,p-Z*.211,.079,S,10)
        # Outboard splash shields double as recognition plates, clear of the tubes.
        q=p+X*s*.105-Z*.211+Y*.11
        plate(q,(.52,.196,.035),A,.024,axes=side(s))
        badge(q+X*s*.019,s*Y,Z,.321,.183,'stripe')
        for j in SIGNS: stud(q+Y*j*.209+X*s*.018,s*X,.018)
        rod(p+line*.744,p+line*.756,.057,S,10)
    badge((.024,-.228,2.632),X,Y,.327,.343,'iff')
    group('Turret_Optics_Smoke')
    for s in SIGNS:
        # Set the rack forward of the cheek break. Both feet land on the
        # armour, with the outer cup inboard of the missile tray.
        plate((s*.532,-.944,2.187),(.112,.184,.153),A,.016,.008)
        armor.smoke(s,(s*.733,-.998,2.171),3,plate,lathe)
        antenna((s*.504,.281,2.536),.942+s*.103)
    c=V((-.468,-.569,2.608))
    plate(c,(.368,.397,.294),A,.033,.024)
    plate(c-Y*.204,(.289,.217,.028),'tyre',.022,axes=FRONT)
    plate(c+Z*.146-Y*.044,(.404,.474,.038),A,.039)
    for dx,r in ((-.056,.079),(.081,.042)):
        q=c+X*dx-Y*.208
        rod(q,q-Y*.031,r,S,12)
        rod(q-Y*.031,q-Y*.039,r*.78,O,12)
    p=V((.356,-.303,2.721))
    lathe(p,Z,[(-.143,.158),(-.067,.157),(-.046,.139),(.026,.146),(.109,.108),(.144,.043)],
          [A,S,A,A,A],16)
    for dx,r in ((-.046,.062),(.063,.038)):
        q=p+dx*X-Y*.104
        rod(q,q-Y*.053,r,S,12)
        rod(q-Y*.051,q-Y*.06,r*.8,O,12)

def verify(path):
    assert path.is_file()
    data=path.read_bytes()
    magic,ver,length,n,kind=struct.unpack_from('<4s4I',data)
    assert (magic,ver,length,kind)==(b'glTF',2,len(data),0x4e4f534a)
    doc=json.loads(data[20:20+n])
    binary=memoryview(data)[28+n:]
    def view(i):
        b=doc['bufferViews'][i]
        offset=b.get('byteOffset',0)
        return binary[offset:offset+b['byteLength']]
    def read(i):
        a=doc['accessors'][i]
        dim={'VEC3':3,'VEC2':2,'VEC4':4,'SCALAR':1}[a['type']]
        dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
        return np.frombuffer(view(a['bufferView']),dtype,count=a['count']*dim,
                             offset=a.get('byteOffset',0)).reshape(-1,dim)
    assert len(doc['materials'])==1 and len(doc['images'])==3
    mat=doc['materials'][0]
    pbr=mat['pbrMetallicRoughness']
    for key,source in [('BaseColor',pbr['baseColorTexture']),('Normal',mat['normalTexture']),
                       ('MetallicRoughness',pbr['metallicRoughnessTexture'])]:
        img=doc['images'][doc['textures'][source['index']]['source']]
        assert img['name'].endswith(key) and img['mimeType']=='image/png'
        with Image.open(io.BytesIO(view(img['bufferView']))) as png:
            assert png.size==(1024,1024) and png.format=='PNG'
            arr=np.asarray(png,dtype='f')[:,:,:3]
            assert arr.std(axis=(0,1)).max()>1
            # Blender 4.5 counts both sockets of the packed MR map in its
            # sampler warning. Check the actual channels against the source.
            if key=='MetallicRoughness':
                packed=bpy.data.images[img['name']].packed_file.data
                with Image.open(io.BytesIO(packed)) as src:
                    assert np.array_equal(arr[:,:,1:3],np.asarray(src)[:,:,1:3])
            if key=='Normal':
                assert np.allclose(np.linalg.norm(arr/127.5-1,axis=-1),1,atol=.008)
    btr=path.stem.startswith('btr')
    nodes=doc['nodes']
    roots=doc['scenes'][doc.get('scene',0)]['nodes']
    expected={
        'wreck_truck':{'Chassis_Axles','Cab_Wreck','Flatbed_Cargo','Blown_Wheels','Ground_Debris'},
        'crates_ammo':{'Sandbag_Parapet','Pallets_Crates','Munitions_Cases_Cans','Camo_Netting'}
    }
    names=expected.get(path.stem,TURRET_PARTS|{'Turret','Hull_Details','Hull_Armor','Wheels_8x8'})
    assert len(nodes)==len(names) and {node['name'] for node in nodes}==names
    if btr:
        assert 'emissiveTexture' not in mat and not any(mat.get('emissiveFactor',[]))
        pivot,=[a for a in nodes if a['name']=='Turret']
        assert 'mesh' not in pivot and nodes.index(pivot) in roots
        assert np.allclose(pivot['translation'],[0,1.92,.25])
        assert {nodes[i]['name'] for i in pivot['children']}==TURRET_PARTS
        assert len(pivot['children'])==4
    tris=0
    points=[]
    for i,node in enumerate(nodes):
        assert 'matrix' not in node and np.allclose(node.get('rotation',[0,0,0,1]),[0,0,0,1])
        assert np.allclose(node.get('scale',[1,1,1]),1)
        if btr and node is pivot: continue
        rotating=btr and i in pivot['children']
        assert (i in roots)!=rotating and not node.get('children')
        assert np.allclose(node.get('translation',[0]*3),0)
        mesh=doc['meshes'][node['mesh']]
        for prim in mesh['primitives']:
            assert prim.get('mode',4)==4 and prim['material']==0
            attrs=prim['attributes']
            check_ao(attrs,read)
            p=read(attrs['POSITION'])
            points.append(p+np.array(pivot['translation']) if rotating else p)
            if node['name']=='Autocannon_30mm': assert p[:,2].max()>3
            uv=read(attrs['TEXCOORD_0'])
            assert uv.min()>=0 and uv.max()<=1 and np.isfinite(read(attrs['TANGENT'])).all()
            idx=read(prim['indices']).reshape(-1,3)
            assert idx.max()<len(p)
            a,b,c=p[idx].transpose(1,0,2)
            assert (np.linalg.norm(np.cross(b-a,c-a),axis=1)>1e-9).all(),node['name']
            a,b,c=uv[idx].transpose(1,0,2)
            area=(b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(b[:,1]-a[:,1])*(c[:,0]-a[:,0])
            assert (np.abs(area)>1e-12).all(),node['name']
            assert np.allclose(np.linalg.norm(read(attrs['NORMAL']),axis=1),1,atol=.001)
            windows=(WRECK_UV if path.stem=='wreck_truck' else CACHE_UV if not btr else tiles)
            valid=np.zeros(len(idx),dtype=bool)
            px,py=uv[:,0]*1024,(1-uv[:,1])*1024
            for x,y,u,v in windows.values():
                valid|=((px>=x)&(px<=u)&(py>=y)&(py<=v))[idx].all(axis=1)
            assert valid.all(),node['name']
            tris+=len(idx)
    p=np.concatenate(points)
    print(path.name, tris,'triangles,',length,'bytes. glTF bounds:',p.min(0).round(4),p.max(0).round(4),flush=True)
    assert 500000<length<9.5*1024**2 and np.isfinite(p).all() and p[:,1].min()==0
    assert (20000<=tris<=35000 if btr else 10000<=tris<=26000),tris
    assert np.max(np.abs((p.max(0)+p.min(0))[[0,2]]/2))<.03

def build(name):
    global groups
    bpy.ops.wm.read_factory_settings(use_empty=True)
    groups=[]
    turret=None
    if name.startswith('btr'):
        mat=atlas(name.split('_')[1])
        turret=bpy.data.objects.new('Turret',None)
        turret.location=(0,-.25,1.92)
        bpy.context.collection.objects.link(turret)
        korsar()
    else:
        mat=prop_atlas(name)
        (wreck if name=='wreck_truck' else cache)()
    objects=[g.finish(turret if g.name in TURRET_PARTS else None,mat) for g in groups]
    bpy.context.view_layer.update()
    bake_ao(objects)
    if name=='crates_ammo':
        # Deepen contact shadows on the overlapping timber and hardware
        # without tinting the brass, cloth or lettering in open light.
        ao=bpy.data.objects['Pallets_Crates'].data.color_attributes['AO'].data
        values=np.empty((len(ao),4),dtype='f')
        ao.foreach_get('color',values.ravel())
        values[:,:3]=np.maximum(.18,values[:,:3]**1.24)
        ao.foreach_set('color',values.ravel())
    path=OUT/(name+'.glb')
    result=bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_apply=True,
                              export_tangents=True,export_vertex_color='NAME',export_vertex_color_name='AO',export_animations=False,export_image_format='AUTO')
    assert result=={'FINISHED'}
    verify(path)
    render(name,objects,armor.studio())

# Rectangles are in pixels from the lower left. Keep a padded gutter between
# the UV sampling window and the boundary of every atlas swatch.
WRECK_UV={'roof':(0,694,532,1024),'burn':(532,694,708,1024),
          'hood':(0,408,308,694),'door':(308,408,708,694),
          'char':(0,0,708,273),'rubber':(708,678,870,1024),
          'wing':(870,678,1024,1024),
          'rust':(708,405,1024,678),'iron':(708,176,1024,405),'ash':(708,0,1024,176),
          'copper':(0,273,218,408),'soot':(218,273,476,408),'wire':(476,273,706,408)}
CACHE_UV={'olive':(0,799,538,1024),'green':(0,574,538,799),'pine':(0,346,538,574),
          'cloth':(538,539,1024,1024),'tarp':(538,0,1024,539),'steel':(0,97,158,346),
          'can':(158,97,325,310),'can_edge':(158,310,325,346),
          'brass':(325,97,439,346),'clip':(439,97,538,346),
          'label':(0,0,264,97),'amber':(264,0,326,97),'ivory':(326,0,394,97),
          'twine':(394,0,464,97),'black':(464,0,538,97)}

def prop_atlas(name):
    burned=name=='wreck_truck'
    layout=WRECK_UV if burned else CACHE_UV
    prop_zones.update(layout)
    rng=np.random.default_rng(438 if burned else 803)
    color=np.zeros((1024,1024,3),np.float32)
    height=np.zeros((1024,1024),np.float32)
    rough=np.zeros_like(height)
    metal=np.zeros_like(height)
    for key,(x,y,a,b) in layout.items():
        sample[key]=(x+4,y+4,a-4,b-4)
        w,h=a-x,b-y
        v,u=np.mgrid[:h,:w].astype('f')
        def field(s,t=None):
            shape=math.ceil(h/(t or s)),math.ceil(w/s)
            data=rng.standard_normal(shape,dtype='f')
            return np.asarray(Image.fromarray(data).resize((w,h),Image.Resampling.BICUBIC))
        def sat(f): return np.clip(f,0,1)
        def smooth(f): return sat(f)*sat(f)*(3-2*sat(f))
        grain,fine,spots,cloud=[field(t) for t in (1,3,11,39)]
        albedo=color[y:b,x:a]
        r=rough[y:b,x:a]
        m=metal[y:b,x:a]
        relief=height[y:b,x:a]
        def base(tone,rg,mt):
            albedo[:]=rgb(tone)
            r[:]=rg
            m[:]=mt
        def layer(f,tone,rg=None,mt=None,d=0):
            f=np.asarray(sat(f),dtype='f')
            albedo[:]+=(rgb(tone)-albedo)*f[...,None]
            if rg is not None: r[:]+=(rg-r)*f
            if mt is not None: m[:]+=(mt-m)*f
            relief[:]+=d*f
        pits=smooth((.62*grain+fine+.44*spots-1.37)*2)
        wear=fine*.43+spots*.73+cloud+.2*grain
        relief[:]=.019*grain+.039*fine
        if burned and key!='char':
            base(*{'burn':('51503d',.72,.24),'rust':('513a2b',.88,.21),
                   'iron':('342f2a',.65,.64),'copper':('74432b',.59,.74),
                   'wire':('776c5e',.48,.79),'rubber':('1c1b1a',.91,.01),
                   'ash':('675f51',.96,.02),'soot':('121213',.97,.015)}.get(key,('626044',.74,.19)))
            if key in ('roof','door','hood','wing','burn','rust'):
                # Panel-space distances refer to the undistorted sheet, before
                # banking the cab. Flow starts at the hot edge of each opening.
                U,V=(u-6)/(w-12),(v-6)/(h-12)
                edge=np.minimum(np.minimum(U,1-U)*w,np.minimum(V,1-V)*h)
                runs=field(2,39)
                def plume(across,rise,sources):
                    out=np.zeros_like(u)
                    for origin,width,reach,lean in sources:
                        t=sat(rise/reach)
                        drift=lean*t+.037*np.sin(t*8+origin*32)*t
                        lateral=across-origin-drift+(.015*spots+.026*cloud+.006*fine+.009*runs)*(.4+t)
                        core=np.exp(-(lateral/(width*(1.2-t*.84)))**2)
                        out+=core*smooth((1-t)*2.3)
                    return sat(out)
                heat=0
                seam=np.exp(-np.maximum(edge,0)*.19)
                if key=='roof':
                    heat=plume(U,V,[(.16,.113,.48,-.08),(.325,.098,.8,.09),
                                     (.59,.139,.69,.136),(.81,.071,.54,-.053),
                                     (.515,.036,.92,-.047),(.71,.041,.83,.14)])
                    for side in (U,1-U):
                        heat+=plume(V,side,[(.255,.108,.28,.075),(.62,.18,.35,-.19)])
                    dent=np.hypot((U-.623)*1.63,V-.58)
                    seam+=.72*np.exp(-abs(dent-.35)*93)
                elif key=='hood':
                    heat=plume(U,V,[(.21,.091,.71,-.123),(.41,.219,1.21,-.12),
                                     (.67,.174,1.04,.165),(.81,.087,.68,.06)])
                    for crease in (.14,.2,.498,.89):
                        seam+=.88*np.exp(-abs(U-crease)*110)
                    seam+=.76*np.exp(-abs(V-.665)*85)
                elif key=='door':
                    # Recessed stamping, hinge lines and the burnt belt rail.
                    stamp=np.maximum(abs(U-.526)-.368,abs(V-.521)-.294)
                    seam+=np.exp(-abs(stamp)*118)+np.exp(-abs(U-.057)*96)
                    heat=plume(U,1-V,[(.103,.1,.74,.057),(.43,.245,.37,-.12),(.92,.14,.57,-.13)])
                elif key=='wing':
                    # Exhaust-side heat travels out across the arch. Break
                    # through to scale along the rolled lip and both bends.
                    heat=plume(V,U,[(.24,.21,.87,-.14),(.49,.18,.48,.056),(.68,.13,.71,.11)])
                    seam+=np.exp(-abs(U-.923)*74)+.76*np.exp(-abs(V-.213)*97)
                    seam+=.61*np.exp(-abs(V-.722)*109)
                else:
                    seam=0
                scale=.46*spots+.38*fine+.26*grain+.13*runs
                flake=scale+.26*cloud+1.52*seam+1.26*heat-(.68 if key=='burn' else .99)
                if key=='rust': flake+=1.56
                layer(sat(1.2-abs(flake+.09)*7),'968768',.69,.24,.15)
                layer(smooth(flake*8+.5),'38322e',.78,.39,-.18)
                oxide=sat((flake+.18)*3)*sat(.24+.64*seam+.34*fine+.31*runs+.19*grain)
                layer(oxide,'7b482e' if key=='rust' else '965631',.92,.09,.113)
                layer(oxide*pits,'c48248',.92,.06,.073)
                layer(pits*.73,'211e1b',.92,.08,-.31)
                layer(sat(.59-abs(heat-.42)*2)*sat(.73+.28*scale),'443e39',.82,.28,-.05)
                carbon=smooth((heat+.061*runs+.052*fine-.084)*1.51)
                layer(carbon,'111214',.976,.018,.036)
                layer(sat(runs-1.38)*sat(.24+heat)*.42,'827969',.96,.03,.04)
                relief[:]+=.046*fine+.03*grain
            elif key=='rubber':
                layer(sat(wear-.56),'3b3026',.92,.025,.09)
                relief[:]-=sat(.12-abs(np.sin(.28*v+.08*cloud)))*1.48
            elif key in ('iron','wire','copper'):
                layer(sat(wear-.46)*.78,'514036',.88,.28,.135)
                layer(sat(.96-wear)*.49,'1c1b1a',.84,.37)
                layer(pits*.54,'938271',.48,.76,-.28)
            else:
                relief[:]+=.108*fine+.106*grain
                layer(pits,'131313',.98,.02,-.34)
        elif key in grain_zones:
            base(*{'char':('534235',.95,.015),'green':('37402a',.76,.08),
                   'olive':('4b5338',.74,.09),'pine':('99734b',.81,.023)}[key])
            # Distort growth rings around knots. Intermittent split fibres
            # stay aligned to the long axis of each individual board.
            fibres=field(59,1.54)
            warp=v+cloud*3.82+spots*.65
            for i in range(4):
                dx=(u-rng.uniform(0,w))*.34
                dy=v-rng.uniform(0,h)
                dist=np.hypot(dx,dy)
                warp+=dy*2.05*np.exp(-dist*.078)
                layer(np.exp(-dist*.24),'271c12',d=-.39)
            ring=np.sin(warp*.78+field(41,7))*.6+.6*fibres
            layer(sat(.4+ring*.51)*.79,{'char':'211b18','pine':'67482c',
                  'green':'292f1f','olive':'31391f'}[key],d=-.123)
            layer(sat((field(81,1.6)+.19*fine-1.33)*2.74),
                  '110f0e' if key=='char' else '372e1c',d=-.59)
            if key=='char':
                # Four independent grain strips. Bleached ash on long edges,
                # fissures breaking across the fibres in the carbonised skin.
                margin=np.minimum(v%68,68-v%68)
                layer(sat(.49+.27*field(134,12)+.16*fibres),'191717',d=-.11)
                layer(sat((5-margin+2*spots+fine)*.33)*.83,'96836c',d=.09)
                layer(sat((field(1.6,11)-1.6)*2)*sat(.4+spots),'110f0c',d=-.34)
            else:
                layer(sat(field(37,1.2)-1.23)*.57,'bb9b6c',.83,.03,-.12)
                layer(pits*sat(.19+.48*cloud)*.62,'ad9169',.85,.02,-.087)
            relief[:]+=.061*fibres
        elif key in ('cloth','tarp'):
            tarp=key=='tarp'
            base('666544' if tarp else '988767',.955,.005)
            # Alternating warp and weft, with a finer yarn for the duck.
            a=u*(2.11 if tarp else 1.51)+spots*.18
            b=v*(2.06 if tarp else 1.77)+fine*.11
            weave=.38*(np.cos(a)+np.cos(b))+.52*np.sin(a*.5)*np.sin(b*.5)
            relief[:]+=weave*(.095 if tarp else .215)
            if tarp:
                layer(sat(.46+.31*weave+.23*cloud),'515333',d=-.054)
                # Worn folded seam with two parallel rows of lock stitches.
                dx,dy=np.minimum(u-12,w-12-u),np.minimum(v-12,h-12-v)
                hem=np.minimum(dx,dy)
                layer(sat((10-hem)*.9),'4c5034',d=.23)
                thread=sat(1.6-np.minimum(abs(hem-3),abs(hem-8)))
                layer(thread*(np.where(dx<dy,v,u)%6<4),'a29469',d=.25)
                crease=np.sin(u*.067+.7*np.sin(v*.032)+cloud*.53)
                layer(sat((crease-.52)*2)*.36,'363a27',d=-.16)
            else:
                layer(sat(.43+weave*.66+.115*cloud),'726044',d=-.11)
                # Each course gets its own half of the tile. The wrapping
                # starts at the flank, so the underside is at 3/4 of a turn.
                turn=((v%242)-9)/224
                low=sat((-np.sin(TAU*turn)+.14+.13*spots+.09*fine)*1.14)
                layer(low*np.where(v<242,.89,.19),'493822',.97,.01,.08)
                gathers=np.sin(55*turn+u*.073+cloud*.53)
                layer(sat(gathers)*sat((abs(u-w*.5)-134)*.01)*.51,'594a35',d=-.28)
        elif key in ('can','can_edge'):
            base('414c33',.54,.37)
            edge=np.minimum(np.minimum(u,w-u),np.minimum(v,h-v))
            scuff=1 if key=='can_edge' else sat((19-edge)/11)
            layer(scuff*sat((fine+.48*grain-.44)*1.8),'898978',.4,.75,-.08)
            layer(sat(field(17,1.2)-2.18)*.52,'a3a28a',.4,.76,-.06)
            relief[:]*=.41
        elif key=='label':
            base('343b25',.71,.14)
            im=Image.new('L',(w,h))
            draw=ImageDraw.Draw(im)
            draw.text((15,6),'120  HE   //   06',font=ImageFont.load_default(size=32),fill=255)
            draw.text((16,54),'LOT  74-32   •   46 KG',font=ImageFont.load_default(size=21),fill=255)
            ink=np.asarray(im,dtype='f')[::-1]/255
            scuffs=sat(field(13,1)-1.35)+sat(.55*grain+.35*fine-.76)
            layer(ink*sat(1.09-.68*scuffs-.12*spots),'eee1b7',d=.09)
        else:
            base(*{'steel':('3d4633',.48,.55),'brass':('b8923a',.28,.88),
                   'clip':('6b6c5b',.37,.76),'black':('22261e',.57,.48),
                   'twine':('998361',.91,.01),'amber':('e2a936',.63,.13),
                   'ivory':('e2dfc7',.58,.12)}[key])
            if key in ('steel','clip'):
                layer(pits*sat(wear-.1),'734229',.86,.23,-.21)
                layer(sat(field(27,1.3)-1.69),'acaa94',.42,.67,-.09)
            if key=='brass': relief[:]*=.27
            if key=='twine': relief[:]+=.16*np.cos(u*.69+v*.89)
        noise=.32 if key in ('can','can_edge','tarp') else 1
        albedo[:]+=noise*(grain*4.39+fine*2.41+cloud*3.75+spots*2.25)[...,None]
        r[:]+=grain*.009
    dy,dx=np.gradient(height)
    normal=np.stack((-dx,-dy,np.ones_like(dx)),axis=-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    return material(name,color,normal,np.stack((np.ones_like(rough),rough,metal),axis=-1))

def sandbag(length,phase,base):
    # Superelliptical profiles blend the flat bearing surface into soft
    # folded ends. UVs follow the circumference to keep the weave continuous.
    rings=[]
    n=16
    def power(t): return math.copysign(abs(t)**.69,t)
    stations=[(-.5,.25),(-.472,.61),(-.421,.864),(-.315,.974),(-.061,1.036),
              (.207,1.022),(.361,.947),(.426,.81),(.47,.55),(.498,.16)]
    for i,(x,r) in enumerate(stations):
        row=[]
        for j in range(n):
            a=TAU*j/n
            bulge=r*(1+.045*sin(3*a+phase+x*4)+.036*cos(5*a-13*x+phase))
            y=.208*power(cos(a))*bulge+.019*cos(phase+6*x)
            z=.121+.149*power(sin(a))*bulge+.009*sin(7*x+phase)
            # Gather radially towards the bound ends and tuck both sides
            # under the raised seam. Stagger the folds between adjacent bags.
            fold=(abs(x)*2)**3*cos(7*a+phase+17*abs(x))
            y*=1+.11*fold
            z+=.016*fold
            if j in (0,n//2): y*=1.085
            if j in (1,n//2-1,n//2+1,n-1): y*=.93
            # Flatten the bearing face and pinch the cloth just above the
            # welt where the load from the staggered course is greatest.
            pinch=math.exp(-((x-.19*sin(phase))/.27)**2)
            if base:
                if j in (1,7):
                    y*=1-.14*pinch
                    z-=.018*pinch
                if z>.211: z=.211+(z-.211)*.47
            elif j in (9,15):
                y*=1-.09*pinch
                z+=.018*pinch
            row.append((length*x+.021*cos(a*2+phase)*abs(x),y,max(0,z)))
        rings.append(part.ring(row))
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(n):
            coords=[a[j-1],a[j],b[j],b[j-1]]
            uv=[((553+456*(stations[l][0]+.5))/1024,
                 (548+242*(not base)+224*((f+1)/n))/1024)
                for l,f in ((i,j-1),(i,j),(i+1,j),(i+1,j-1))]
            part.face(coords,dict(zip(coords,uv)),True)
    for ring in (rings[0],rings[-1]): part.face(ring,'cloth')
    welt=[ring[0].co.copy() for ring in rings]+[ring[n//2].co.copy() for ring in reversed(rings)]
    pipe(welt+[welt[0]],.007,'twine',4)
    # Splayed pleated mouth held by a tight cord, twisted off the axis.
    neck=sum((v.co for v in rings[-1]),V())/n
    axis=V((1,.37*cos(phase),.36*sin(phase)))
    lathe(neck,axis,[(-.018,.04),(.009,.026),(.026,.024),(.057,.052)],
          ['cloth','twine','cloth'],7)
    q=neck+axis*.014-Y*.022
    pipe([q+Z*.017,q-Y*.013,q+X*.013-Y*.026-Z*.042],.006,'twine',4)
    # Eased compression against the next course, with a level footprint.
    if base:
        for ring in rings:
            for v in ring:
                if v.co.z<.012: v.co.z=0

def parapet():
    group('Sandbag_Parapet')
    rng=np.random.default_rng(478)
    for layer in range(2):
        course=[(s*1.225,y+.082*layer,pi/2*s,.72) for s in SIGNS for y in (-.886,-.205,.473)]
        course += [(x-.053*layer,1.086,pi if i%2 else 0,.711)
                   for i,x in enumerate((-1.02,-.341,.341,1.02))]
        if not layer: course.append((-.818,-1.109,.08,.709))
        for x,y,angle,length in course:
            with local((x+rng.uniform(-.029,.029),y+rng.uniform(-.031,.031),layer*.226),
                       angle+rng.uniform(-.105,.105)):
                sandbag(length,rng.uniform(0,TAU),layer==0)

def pallet():
    for x in (-.393,0,.393):
        plate((x,0,.016),(.128,1.702,.032),'pine')
        for y in (-.754,0,.754): plate((x,y,.066),(.128,.173,.073),'pine')
    for j in range(11):
        y=(j-5)*.155
        plate((0,y,.119),(.961,.136,.039),'pine')
        if j in (0,5,10):
            for s in SIGNS: stud((s*.398,y,.138),Z,.009,'black')

def crate(w,d,h,k,opened=False):
    trim='steel'
    # Corner angles wrap the recessed boards. The open case is hollow.
    if opened:
        plate((0,0,.023),(w,d,.046),k)
        for s in SIGNS:
            plate((0,s*(d/2-.016),h*.5),(w,.032,h),k)
            plate((s*(w/2-.017),0,h*.5),(.034,d-.062,h),k)
    else:
        plate((0,0,h*.5),(w-.014,d-.012,h-.012),k,.023,.009)
    for s in SIGNS:
        for a in SIGNS:
            x=s*(w*.5-.072)
            plate((x,a*d*.5,h*.5),(.088,.049,h),k)
            plate((s*(w*.5-.017),a*(d*.5-.021),h*.5),(.05,.053,h+.006),trim)
            # Folded cap and a toggle clasp with a bright release tab.
            plate((s*(w*.5-.059),a*(d*.5+.026),h-.037),(.116,.014,.06),trim)
            plate((s*w*.286,a*(d*.5+.015),h-.048),(.063,.031,.105),'black')
            plate((s*w*.286,a*(d*.5+.036),h-.037),(.043,.014,.062),'clip')
            stud((s*(w*.5-.078),a*(d*.5+.033),h-.034),a*Y,.013,'clip')
        for z in (.029,h-.026):
            plate((s*w*.5,0,z),(.047,d,.048),k)
        pipe([(s*(w/2+x),y,h*.57+z) for x,y,z in
              [(0,-.112,0),(.042,-.124,-.042),(.053,0,-.079),(.042,.124,-.042),(0,.112,0)]],
             .013,'twine',5)
        for y in (-.112,.112):
            plate((s*w*.5,y,h*.57),(.031,.044,.068),'clip')
        if s==1 and w>.53:
            badge((0,-d*.5-.0015,h*.493),X,Z,min(w*.455,.376),min(h*.661,.135),'label')
    def lid():
        plate((0,d*.5,.024),(w+.024,d+.022,.048),k,.012,.006)
        for s in SIGNS:
            plate((s*(w*.5-.092),d/2,.058),(.114,d+.012,.031),k)
            for z in (.048,-.0005):
                plate((s*w*.255,d/2,z),(.053,d+.016,.003),'black')
            plate((s*w*.255,d/2,.05),(.045,d+.018,.006),'amber')
            plate((s*w*.255,d/2,-.002),(.041,d+.012,.006),'amber')
        if not opened: badge((0,d/2,.0495),X,Y,w*.402,.12,'label')
    if opened:
        with local((0,d/2,h+.023),rotation=Matrix.Rotation(1.328,3,'X')@Matrix.Rotation(pi,3,'Y')):
            lid()
        for s in SIGNS:
            beam((s*w*.467,d*.286,h-.012),(s*w*.467,d*.65,h+d*.35),.014,.019,'clip')
    else:
        with local((0,-d/2,h)): lid()

def rounds():
    for j in range(6):
        x=(j-2.5)*.137
        c=V((x,0,.199))
        lathe(c,Y,[(-.3,.056),(-.282,.056),(-.275,.046),(-.072,.045),
                   (-.047,.039),(.058,.038),(.115,.057),(.199,.054),
                   (.263,.031),(.288,.017),(.31,.012)],
              ['brass']*4+['steel','steel','steel','green','brass','clip'],12)
        rod(c+Y*.131,c+Y*.155,.058,'amber',12)
        for a in (0,pi/2):
            plate(c-Y*.027,(.109,.083,.006),'steel',axes=(X*cos(a)+Z*sin(a),Y,Z*cos(a)-X*sin(a)))
        rod(c-Y*.301,c-Y*.308,.021,'clip',8)
    for y in (-.222,.077,.236):
        plate((0,y,.109),(.854,.032,.107),'pine')

def tube():
    lathe((0,0,0),X,[(-.443,.104),(-.431,.12),(-.389,.121),(-.384,.107),(.382,.107),
                     (.392,.119),(.438,.119),(.447,.095)],['steel','black','clip','steel','clip','black','steel'],16)
    for i in (-.326,-.266,.262,.321):
        rod((i,0,0),(i+.023,0,0),.115,'steel',12)
    rod((-.218,0,0),(-.18,0,0),.108,'amber',16)
    rod((.189,0,0),(.206,0,0),.108,'ivory',16)
    handle((0,0,.103),X,Z,.249,.053,.014,'black')
    for s in SIGNS:
        rod((s*.444,0,0),(s*.452,0,0),.082,'steel',12)
        plate((s*.399,-.112,0),(.082,.022,.039),'clip')

def netting():
    group('Camo_Netting')
    # Cloth passes over the rear stack and turns down onto the revetment.
    path=[(.158,1.109),(.23,1.267),(.407,1.287),(.654,1.288),(.814,1.237),
          (.884,1.136),(.915,.952),(.976,.719),(1.037,.571),(1.192,.541),(1.302,.447)]
    rows=[]
    segments=32
    for i,(y,z) in enumerate(path):
        row=[]
        for j in range(segments+1):
            t=j/segments
            u=i/(len(path)-1)
            x=-1.283+1.563*t+.066*sin(6*u+t*4)+.014*sin(i*1.28+t*13)
            folds=.038*sin(21*t-3*u)+.019*sin(t*36+4*u)+.009*cos(46*t+4*u)
            drop=max(0,(-.956-x)*1.71,(x+.002)*1.54)
            h=z+folds-min(.619,drop)*(1-u**3)+.011*sin(1.6*i+t*16)
            py=y+.039*sin(11*t+i*.29)+folds*.46
            # Keep the folded edge above the upper course, then let the
            # free hem hang past the back of the parapet.
            support=.509-.72*max(0,py-1.187)
            if i in (1,2,3,4) and -1.003<x<.054:
                support=max(support,1.25+.012*cos(t*23))
            if -.044<x<.322 and py<.452:
                support=max(support,1.117)
            row.append((x,py,max(support+.011*sin(t*34),h)))
        rows.append(part.ring(row))
    for i in range(len(rows)-1):
        for j in range(segments):
            coords=[rows[a][b] for a,b in ((i,j),(i,j+1),(i+1,j+1),(i+1,j))]
            part.face(coords,{p:((550+462*c/segments)/1024,(12+515*r/10)/1024)
                for p,(r,c) in zip(coords,((i,j),(i,j+1),(i+1,j+1),(i+1,j)))},True)
    for i in (0,len(rows)-1):
        pipe([p.co.copy() for p in rows[i]],.007,'tarp',4)
    # A taut guy bridges the valleys between successive canvas folds.
    line=[]
    for vert in rows[2]:
        p=vert.co+Z*.012
        while len(line)>1:
            a,b=line[-2:]
            if (b.z-a.z)*(p.x-b.x)>(p.z-b.z)*(b.x-a.x): break
            line.pop()
        line.append(p)
    pipe(line,.009,'twine',5)
    for j,s in ((0,-1),(segments,1)):
        pipe([row[j].co.copy() for row in rows],.008,'tarp',5)
        p=V((-1.467 if s<0 else .654,.733,.005))
        rod(p,p+Z*.574,.017,'clip',6)
        eye=rows[2][j].co.copy()
        lathe(eye,Z,[(-.008,.024),(.008,.024),(.008,.012),(-.008,.012)],'clip',8,loop=True)
        pipe([eye+Z*.014,eye+X*s*.041,p+Z*.549,p+Z*.467],.009,'twine',5)

def cache():
    parapet()
    group('Pallets_Crates')
    for s in SIGNS:
        with local((s*.486,-.074,0),s*.021): pallet()
    stack=[(-.478,-.484,.138,.92,.714,.244,.028,'green'),
           (-.474,.343,.138,.913,.72,.32,-.046,'olive'),
           (-.482,.46,.53,.874,.479,.286,.036,'pine'),
           (-.473,.471,.888,.864,.47,.264,-.042,'green'),
           (.483,.298,.138,.901,.808,.39,-.025,'olive')]
    for x,y,z,w,d,h,a,k in stack:
        with local((x,y,z),a): crate(w,d,h,k)
    with local((-.478,-.479,.455),-.032): crate(.912,.691,.239,'olive',True)
    group('Munitions_Cases_Cans')
    with local((-.478,-.479,.455),-.032): rounds()
    for y,z in ((.126,.72),(.393,.72),(.254,.923)):
        with local((.483,y,z),-.025): tube()
    for x,y,a in ((.251,-.724,-.039),(.648,-.695,.071),(.281,-.451,.088),(.673,-.421,-.062)):
        with local((x,y,.139),a): jerry('can','black')
    netting()

# Wreck. A continuous bank and pitch shift the sprung mass. Wheel centres and
# broken rubber are solved separately so all six contact patches bear weight.
TRUCK_AXLES=(-2.041,1.046,2.138)
def bank():
    for v in part.created:
        x,y,z=v.co
        v.co.z+=.033*y-.068*x-.037*cos(y*1.762)
        v.co.x+=(z-.57)*.042

def chassis():
    group('Chassis_Axles')
    for s in SIGNS:
        # Open C section with a pair of kinked stations either side of impact.
        profile=[(-.084,-.112),(.062,-.112),(.062,.112),(-.084,.112),
                 (-.084,.086),(.041,.086),(.041,-.086),(-.084,-.086)]
        loft([[(s*(.438+x)+dx,y,.723+z+dz) for x,z in profile] for y,dx,dz in
              [(-2.879,.033,-.053),(-1.786,0,0),(.335,0,0),(1.074,-.079,-.052),
               (2.219,.021,.008),(2.9,.038,.046)]],'iron')
        for y in TRUCK_AXLES:
            for i in range(4):
                w=.627-i*.068
                loft([[(s*.657+dx,y+t*w,.488+.11*t*t+.026*i+dz)
                       for dx,dz in outline(.089,.021,0)] for t in (-1,-.55,0,.55,1)],'iron')
            for a in SIGNS:
                rod((s*.441,y+.612*a,.632),(s*.739,y+.612*a,.632),.051,'iron')
                rod((s*.636,y+.115*a,.333),(s*.636,y+.115*a,.691),.016,'wire',5)
            rod((s*.605,y-.059,.367),(s*.51,y+.33,.782),.042,'rust')
            rod((s*.605,y-.059,.367),(s*.557,y+.149,.58),.061,'iron')
        # Running boards, tank straps and broken filler.
        for z in (.542,.763):
            plate((1.008*s,-.69,z),(.343,.814,.057),'iron',.03)
            for j in range(4):
                plate((s*(.919+.058*j),-.69,z+.032),(.024,.746,.018),'rust')
        for y in (-1.012,-.366):
            beam((s*.797,y,.899),(s*1.13,y,.509),.043,.038,'iron')
    for y in (-2.595,-1.537,-.312,.659,1.519,2.651):
        plate((0,y,.736),(1.073,.124,.143),'iron')
    for y in TRUCK_AXLES:
        c=V((0,y,.416))
        lathe(c,X,[(-1.117,.093),(-.302,.092),(-.213,.143),(-.116,.211),
                   (.103,.213),(.2,.153),(.304,.087),(1.12,.096)],'iron',12)
        rod(c-Y*.19,c+Y*.19,.151,'rust',10)
        rod(c+Y*.18,c+Y*.251,.091,'iron')
    for a,b in zip(TRUCK_AXLES,TRUCK_AXLES[1:]):
        rod((0,a,.426),(0,b,.426),.069,'iron',10)
        for y in (a+.297,b-.307): rod((0,y,.426),(0,y+.091,.426),.096,'rust')
    # Torn saddle tank. Split lips and recessed black cavity.
    for s in SIGNS:
        c=V((s*.815,.211,.646))
        lathe(c,Y,[(-.413,.205),(-.367,.248),(.33,.248),(.391,.214)],'burn',12)
        for y in (-.253,.236): rod(c+Y*y,c+Y*(y+.049),.258,'iron',12)
        rod(c+Z*.19,c+Z*.283+s*X*.093,.057,'rust')
        q=c+s*X*.251
        ring=[]
        for j in range(14):
            t=j*TAU/14
            ring.append(q+Y*(.174*cos(t))+Z*(.111*sin(t)))
        part.face(part.ring(ring),'soot')
        for j,p in enumerate(ring):
            tip=(ring[j-1]+p)*.5+X*s*(.065+.044*sin(5*j))+(p-q)*(.44+.39*cos(7*j))
            part.face(part.ring([ring[j-1],p,tip]),'rust')
    bank()

def blown_wheels():
    group('Blown_Wheels')
    for j,y in enumerate(TRUCK_AXLES):
        for s in SIGNS:
            broken=(j==0 and s==1)
            canted=(j==0 and s==-1)
            bare=(j==2 and s==-1)
            z=.282 if broken else (.355 if bare else .442-.046*s+.013*(j-1))
            x=1.008*s
            rotate=Matrix.Rotation(.235 if canted else -.063 if broken else 0,3,'Z')
            rotate=rotate@Matrix.Rotation(.234 if canted else -.105 if broken else .04*s,3,'Y')
            first=len(part.created)
            with local((x,y,z),rotation=rotate):
                d=s*X
                if not broken and not bare:
                    lathe((0,0,0),d,[(-.126,.25),(-.159,.353),(-.161,.438),(-.117,.493),
                         (.114,.493),(.167,.431),(.183,.352),(.125,.248)],'rubber',24,loop=True)
                    for i in range(24):
                        t=TAU*i/24
                        v=Y*cos(t)+Z*sin(t)
                        u=v.cross(X)
                        if (i*7+j*5+s)%11==0: continue
                        for a in SIGNS:
                            plate(v*.492+X*a*.08,(.175,.072,.046),'rubber',
                                  axes=(X*.939+u*.343*a,u*.939-X*.343*a,v))
                else:
                    for i in range(4):
                        r=.285+i*.022
                        lathe((0,0,0),X,[(-.14+.08*i,r),(-.126+.08*i,r+.011),
                              (-.105+.08*i,r)],'wire' if bare else 'rubber',20,loop=True)
                    for i in range(15):
                        t=i*TAU/15
                        out=Y*cos(t)+Z*sin(t)
                        tangent=Z*cos(t)-Y*sin(t)
                        root=out*.26
                        q=out*(.407+.052*sin(i*7))+tangent*.13
                        tip=q+out*(.067+.063*sin(i*3))+tangent*.054-X*(.083*sin(i*4))
                        if broken and i in (0,2,5,6,7,9): continue
                        loft([[p+X*dx+out*dz for dx,dz in outline(w,.045,0)]
                              for p,w in ((root,.252),(q,.211),(tip,.086))],'rubber')
                        if i%3==1:
                            pipe([root+d*.083,q+d*.094,tip+d*.039,
                                  tip+tangent*.062+d*.049-out*.052],.008,'wire',4)
                lathe((0,0,0),d,[(-.166,.256),(.154,.27),(.19,.283),(.199,.253),
                      (.171,.221),(.056,.198),(.061,.156),(.157,.135),(.183,.107)],
                      ['iron','rust','wire','rust','ash','soot','rust','wire'],20)
                lathe((0,0,0),d,[(.178,.083),(.21,.085),(.219,.069),(.213,.052)],
                      ['rust','wire','soot'],10)
                for i in range(8):
                    t=TAU*i/8
                    stud(d*.177+(Z*cos(t)+Y*sin(t))*.116,d,.019,'iron')
            for v in part.created[first:]:
                if v.co.z<.097:
                    v.co.x+=(v.co.x-x)*min(.6,(.097-v.co.z)*1.77)
                    v.co.z=max(0,v.co.z)
    for i in range(6):
        a=i*.41
        with local((1.027+.036*cos(a),-2.06+.36*sin(i*4),0),a-.926):
            loft([[(x+dx,y,z+dz) for dx,dz in outline(.124,.039,0)]
                  for x,y,z in [(0,-.22,.021),(.049,0,.023),(.13,.137,.125),(.254,.16,.057)]],'rubber')

def diesel():
    # Exposed V8, two banks of heads, intake, cracked headers, pulleys and fan.
    plate((0,-2.084,1.109),(.671,1.141,.497),'iron',.083,.04)
    for s in SIGNS:
        with local((s*.239,-2.091,1.375),rotation=Matrix.Rotation(.319*s,3,'Y')):
            plate((0,0,0),(.301,1.002,.189),'rust',.049,.018)
            for i in range(4):
                y=-.364+i*.243
                plate((0,y,.099),(.266,.216,.071),'iron',.029,.016)
                rod((0,y,.115),(0,y,.202),.031,'copper',7)
                pipe([(0,y,.177),(-.114*s,y-.035,.243),(-.219*s,y,.189)],.012,'wire',5)
        for i in range(4):
            y=-2.455+.22*i
            pipe([(s*.241,y,1.343),(s*.409,y,1.308),(s*.476,y+.064,1.125),
                  (s*.456,y+.179,1.091)],.041,'copper',7)
        rod((s*.46,-2.377,1.096),(s*.46,-1.407,1.063),.062,'rust')
    rod((0,-2.589,1.434),(0,-1.663,1.444),.093,'iron',12)
    for x,z,r in ((0,1.143,.128),(-.226,1.317,.083),(.186,1.298,.079)):
        rod((x,-2.566,z),(x,-2.688,z),r,'iron',10)
        rod((x,-2.682,z),(x,-2.704,z),r*.62,'wire',10)
    for j in range(7):
        t=TAU*j/7
        d=X*cos(t)+Z*sin(t)
        beam(V((0,-2.717,1.162))+d*.034,V((0,-2.709,1.162))+d*.258+Y*.043,.068,.033,'iron')
    rod((0,-2.659,1.162),(0,-2.761,1.162),.069,'rust')
    pipe([(.331,-1.704,1.286),(.49,-1.589,1.49),(.411,-1.599,1.586),
          (.197,-1.737,1.631),(.117,-2.168,1.477)],.044,'rubber',8)
    # Twisted core and two torn banks of narrow cooling fins.
    for i in range(26):
        x=-.483+i*.0386
        z=1.525-.148*math.exp(-((x-.172)*7)**2)
        if i in (10,11,12,13,14,15): continue
        beam((x,-2.802,.822),(x+.031*sin(i),-2.785+.018*cos(i),z),.013,.031,'copper')
    for i in range(12):
        z=.879+.047*i
        for s in SIGNS:
            end=.16+.094*sin(3*i) if 3<i<10 else 0
            beam((s*.502,-2.827,z),(s*end,-2.837+.042*sin(i),z+.034*cos(i)),.016,.018,'iron')
    for s in SIGNS:
        beam((s*.546,-2.825,.774),(s*.521,-2.803,1.553-.056*s),.066,.064,'burn')
    pipe([(-.541,-2.828,1.599),(-.203,-2.809,1.57),(.112,-2.873,1.453),
          (.52,-2.827,1.492)],.044,'rust',6)
    # The peeled back bonnet remains on a single hinge along the firewall.
    with panel_uv('hood',(0,1),(-.6,-1.418),(1.17,-1.064)):
        loft([[(x,y+dy,z+dz) for x,dy,dz in [(-.597,.021,-.152),(-.551,0,0),(-.377,-.017,.044),
            (.101,.047,.027),(.491,.024,-.084),(.563,.001,-.143),(.549,0,-.174),
            (.449,.012,-.101),(.092,.052,-.005),(-.37,-.012,.017),(-.531,0,-.011),(-.574,.031,-.158)]]
               for y,z in [(-1.478,1.594),(-1.881,1.791),(-2.13,1.836),(-2.452,2.051)]],'rust')
    # Folded front lip and a snapped stay, above the black radiator cavity.
    pipe([(-.586,-2.431,1.909),(-.55,-2.453,2.052),(-.377,-2.469,2.095),
          (.101,-2.405,2.078),(.491,-2.428,1.967),(.556,-2.451,1.901)],.012,'wire',5)
    pipe([(.51,-1.831,1.677),(.476,-1.995,1.515),(.554,-2.087,1.422)],.014,'rust',5)
    for x in (-.332,.031):
        pipe([(x,-1.522,1.622),(x,-1.873,1.837),(x,-2.13,1.882),(x,-2.452,2.095)],.017,'rust',5)

def cab():
    group('Cab_Wreck')
    diesel()
    plate((0,-.856,.942),(2.021,1.306,.139),'rust',.073,.022)
    plate((0,-1.469,1.282),(1.987,.144,.693),'burn',.051,.022)
    plate((0,-.246,1.386),(1.967,.112,.868),'burn',.043)
    for s in SIGNS:
        plate((s*.763,-.244,2.098),(.424,.114,.586),'burn',.024)
        plate((s*.983,-.353,1.652),(.103,.235,1.455),'burn',.043)
        beam((s*.93,-1.46,1.572),(s*.866,-1.354,2.029),.078,.076,'burn')
        beam((s*.866,-1.354,2.029),(s*.919,-1.344+.035*s,2.365-.06*s),.064,.087,'rust')
        # Hollow seat frames with springs and torn cushion remnants.
        x=s*.512
        for a in SIGNS:
            pipe([(x+a*.252,-1.132,.999),(x+a*.252,-1.14,1.261),
                  (x+a*.252,-.596,1.286),(x+a*.246,-.56,1.729),
                  (x+a*.221,-.511,1.855)],.021,'iron',6)
        for j in range(6):
            z=1.31+j*.097
            pipe([(x-.251,-.556,z),(x-.109,-.503,z-.028),(x+.08,-.604,z+.019),
                  (x+.249,-.55,z)],.011,'wire',5)
        plate((x,-.85,1.253),(.532,.481,.107),'soot',.066,.032)
        # Open wheel arches, torn wing and lamp buckets.
        path=[(-2.861,.834),(-2.781,1.146),(-2.536,1.281),(-1.76,1.267),(-1.401,.982),(-1.337,.745)]
        with panel_uv('wing',(0,1),(s*.486,-2.861),(s*.7,1.524)):
            loft([[(s*x,y,z+dz+(.062*sin(i*4) if s>0 else 0)) for x,dz in
                   [(.486,0),(1.133,.012),(1.186,-.043),(1.182,-.115),(1.145,-.121),(1.126,-.027),(.486,-.044)]]
                  for i,(y,z) in enumerate(path)],'rust')
        p=V((s*.879,-2.815,1.084))
        lathe(p,-Y,[(-.157,.144),(.039,.132),(.06,.111),(.039,.092),(-.021,.074)],
              ['rust','iron','wire','soot'],14)
        for dx in (-.071,0,.071):
            beam(p+X*dx-Z*.136-Y*.074,p+X*dx+Z*.157-Y*.095,.013,.014,'rust')
        beam(p-X*.164-Y*.099,p+X*.164-Y*.106,.017,.018,'iron')
        for a in (-.151,.121):
            rod(p+X*a-Z*.162,p+X*a+Z*.177-Y*.079,.011,'iron',5)
    plate((0,-.239,2.336),(1.783,.126,.152),'rust',.029)
    beam((0,-1.477,1.623),(-.083,-1.365,2.367),.041,.04,'iron')
    plate((0,-1.305,1.514),(1.74,.267,.215),'soot',.037,.019)
    # Exposed instrument bezels and melted wiring below the burnt dash.
    for x,r in ((.304,.064),(.465,.087),(.623,.052)):
        lathe((x,-1.178,1.53),Y,[(0,r),(.025,r),(.032,r*.81),(.013,r*.69)],
              ['iron','wire','soot'],10)
    for j in range(5):
        x=-.23+.051*j
        pipe([(x,-1.189,1.49),(x+.038,-1.11,1.38),
              (x-.018,-1.08,1.195+.065*cos(j)),(x-.068,-1.128,1.136+.063*cos(j))],
             .009,'copper' if j==2 else 'rubber',5)
    # Several irregular triangular fragments still trapped under the seal.
    for x in (-.852,-.783,-.718,-.17,.136,.721,.808):
        part.face(part.ring([(x,-1.476,1.597),(x+.071,-1.472,1.599),
                  (x+.048,-1.438,1.671+.069*cos(29*x))]),'wire')
    wheel=V((.486,-1.065,1.728))
    axis=V((.061,.639,.769)).normalized()
    rod((.466,-1.411,1.324),wheel,.033,'iron')
    lathe(wheel,axis,[(-.019,.197),(.002,.215),(.019,.196),(0,.181)],'rubber',18,loop=True)
    for j in range(3):
        t=j*TAU/3
        rod(wheel,wheel+(X*cos(t)+axis.cross(X)*sin(t))*.19,.014,'wire',5)
    for s in SIGNS:
        with local((s*.983,-1.447,1.586),rotation=Matrix.Rotation(-.401 if s>0 else .04,3,'Z')@
                   Matrix.Rotation(-.119 if s>0 else 0,3,'X')):
            with panel_uv('door',(1,2),(0,-.627),(1.023,.668)):
                section((0,0,0),Y,Z,[(0,-.627),(.96,-.627),(1.023,-.472),(1.011,.014),
                                     (.031,.041)],.079,'rust')
                plate((s*.041,.538,-.279),(.754,.393,.021),'rust',.051,axes=side(s))
            beam((0,.024,.028),(0,1.009,.009),.063,.084,'soot')
            for a,b in [((.025,0),(.12,.716)),((.12,.716),(.573,.771)),
                        ((.573,.771),(1.018,.707)),((1.018,.707),(1.005,-.013)),
                        ((.244,.007),(.273,.728))]:
                # Carbon climbs the window channel to the buckled drip rail.
                p,q=V((0,*a)),V((0,*b))
                beam(p,q,.047,.057,'soot' if min(a[1],b[1])>.6 else 'rust')
                if abs(p.z-q.z)>.5:
                    if p.z>q.z: p,q=q,p
                    beam(p.lerp(q,.34+.15*cos(a[0]*17)),q,.051,.061,'soot')
            pipe([(s*.029,.121,.726),(s*.029,.573,.782),(s*.029,1.02,.717)],.011,'rust',5)
            handle((s*.046,.807,-.098),Y,X*s,.158,.048,.015,'wire')
            for z in (-.482,-.074): rod((s*.051,0,z),(s*.051,0,z+.096),.027,'iron')
            pipe([(s*.058,.147,.059),(s*.253,.122,.244),(s*.268,.063,.427)],.014,'iron',5)
            plate((s*.268,.063,.406),(.162,.043,.247),'rust',.021,.008)
    # Double-skinned buckled cab roof with a bowl-shaped blast dent.
    rows=[]
    for i in range(8):
        y=-1.412+i*.178
        row=[]
        for j in range(11):
            x=(j-5)*.204
            dent=.315*math.exp(-((x-.25)**2+(y+.69)**2)*5.68)
            z=2.48-.102*x*x-.069*(y+.76)**2-dent+.037*sin(i*3+j*5)
            row.append((x,y,z))
        rows.append(row)
    with panel_uv('roof',(0,1),(-1.02,-1.412),(2.04,1.246)):
        loft([[*row,*[(x,y,z-.048) for x,y,z in reversed(row)]] for row in rows],'rust')
    pipe([V(q)-Z*.026 for q in rows[0]],.021,'soot',5)
    pipe([V(q)+Z*.002 for q in rows[0]],.011,'rust',5)
    for s in SIGNS:
        pipe([(s*1.026,row[0][1],row[-1 if s>0 else 0][2]-.031) for row in rows],.024,'rust',5)
    loft([[(x,y+dy,z+dz) for dy,dz in [(-.064,-.117),(-.073,.082),(.057,.11),(.077,-.088)]]
          for x,y,z in [(-1.192,-2.843,.572),(-.846,-2.898,.636),(-.529,-2.867,.649),
                        (.082,-2.911,.635),(.437,-2.793,.588),(.959,-2.933,.505),(1.183,-2.82,.476)]],'rust')
    for s in SIGNS:
        handle((s*.519,-2.926,.626),X,-Y,.184,.126,.027,'iron')
    bank()

def plank(rows,index):
    # Run continuous grain along the board, even on the warped splinters.
    rings=[part.ring(row) for row in rows]
    part.face(rings[0],'ash')
    part.face(rings[-1],'ash')
    length=[0]
    for a,b in zip(rings,rings[1:]):
        length.append(length[-1]+(a[0].co-b[0].co).length)
    start=7+(index*79)%92
    scale=min(316,(701-start)/length[-1])
    low=(index%4)*68+2
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(4):
            verts=[a[j-1],a[j],b[j],b[j-1]]
            part.face(verts,{v:((start+length[t]*scale)/1024,(low+dv)/1024)
                            for v,t,dv in zip(verts,(i,i,i+1,i+1),(0,64,64,0))})

def cargo():
    group('Flatbed_Cargo')
    rng=np.random.default_rng(577)
    for y in (.024,.457,.917,1.591,2.143,2.836):
        plate((0,y,.919),(2.328,.119,.151),'iron',.014)
    for s in SIGNS:
        plate((s*1.097,1.428,.971),(.124,2.972,.137),'rust')
        for y in (.046,.821,1.935,2.877):
            pipe([(s*1.148,y,.881),(s*1.15,y,1.244),
                  (s*(1.168+.078*sin(y*5)),y+.055*cos(y*8),1.781-.11*sin(y*2))],.042,'iron',5)
            for z in (1.031,1.248): stud((s*1.19,y,z),s*X,.023,'wire')
        for j in range(4):
            z=1.135+j*.165
            gap=s==1 and j>0
            pieces=[(-.021,1.067-.118*j),(1.541+.063*j,2.901)] if gap else [(-.021,2.903)]
            for a,b in pieces:
                rows=[]
                for y in (a,.56*a+.44*b,b):
                    split=gap and (.12<y<2.79) and y in (a,b)
                    rows.append([(s*(1.112+.045*sin(y*3+j*.25))+dx,
                                 y+(rng.uniform(-.177,.171) if split else 0),
                                 z+dz+(.084*sin(17*y+j) if split else .016*cos(3*y+j)))
                                for dx,dz in outline(.059,.146,0)])
                plank(rows,j+int(a>0)+s)
        # Bent rear mudguards and torn flaps.
        plate((s*.991,2.697,.704),(.442,.037,.647),'rubber',axes=slope(.146))
    # Longitudinal boards splinter radially away from the shell perforation.
    for j in range(13):
        x=(j-6)*.167
        if abs(x)>.599:
            plank([[(x+dx,y,1.036+dz) for dx,dz in outline(.157,.075,0)]
                   for y in (-.0395,2.8915)],j)
            continue
        for s in SIGNS:
            y0=1.42+s*1.47
            y1=1.34+s*(rng.uniform(.224,.742)-.31*abs(x))
            dz=rng.uniform(.029,.491)
            rows=[]
            for t in (0,.679,.89,1):
                f=max(0,(t-.679)/.321)
                rows.append([(x+dx+f*.054*sin(47*x),y0+t*(y1-y0)+(rng.uniform(-.124,.119) if t==1 else 0),
                             1.036+z+dz*f**1.65) for dx,z in outline(.157,.073,0)])
            plank(rows,j+s)
            for q in rows[-1][:2]:
                beam(q,V(q)+V((.017,-s*.156,.124)),.027,.012,'char')
    for s in SIGNS:
        for j in range(4):
            y=.011 if s<0 else 2.881
            z=1.121+.166*j
            plank([[(x,y+dy+.047*cos(x*5+j)+(.037*j if s>0 else 0),z+dz+.045*sin(x*3+j*.26))
                   for dy,dz in outline(.058,.151,0)] for x in (-1.11,-.473,.298,1.097)],j-s)
        for x in (-.914,0,.914):
            beam((x,y,.962),(x+.031,y+(.129 if s>0 else 0),1.773),.052,.055,'rust')
    # Three differently buckled hoops still attached to the steel sockets.
    for i,(y,shape) in enumerate([
        (.113,[(-1.136,1.48),(-1.142,2.114),(-.943,2.362),(-.565,2.446),(.281,2.407),
               (.997,2.18),(1.13,1.975),(1.123,1.47)]),
        (1.547,[(-1.169,1.35),(-1.284,1.796),(-.831,2.109),(-.537,1.906),(.303,1.432),
                (.795,1.641),(1.214,1.872),(1.142,1.321)]),
        (2.798,[(-1.143,1.418),(-1.192,1.992),(-.841,2.18),(-.399,2.123),(.203,2.217),
                (.874,2.34),(1.16,2.143),(1.118,1.445)])]):
        pipe([(x,y+sin(j*3+i)*(.225 if i==1 else .079),z) for j,(x,z) in enumerate(shape)],.029,'rust',7)
    bank()

def debris():
    group('Ground_Debris')
    rng=np.random.default_rng(607)
    for s in SIGNS:
        with local((s*1.225,.62 if s>0 else -1.31,0),.288*s):
            for x in (-.121,0,.121):
                plate((x,0,.021),(.117,.481,.042),'char')
            for x in (-.148,.148):
                for z in (.089,.19):
                    plate((x,0,z),(.042,.479,.091),'char')
                for y in (-.169,.169): plate((x,y,.135),(.071,.041,.269),'rust')
            plate((0,.218,.128),(.292,.047,.226),'char')
            plate((0,-.221,.093),(.292,.044,.125),'char')
            plate((-.074,0,.265),(.158,.488,.046),'char',axes=slope(.115))
        for i in range(17):
            x=s*rng.uniform(1.025,1.316)
            y=rng.uniform(-2.708,2.64)
            r=rng.uniform(.024,.123)
            with local((x,y,0),rng.uniform(-pi,pi)):
                if i%4:
                    lathe((0,0,0),Z,[(0,r),(.216*r,r*.959),(.698*r,r*.448)],'ash',5)
                else:
                    loft([[(dx*r,y*r,z*r) for y,z in [(-.774,0),(.065,.152),(.721,.084),
                                (.708,.172),(.061,.239),(-.776,.121)]] for dx in (-1.838,1.791)],'rust')
    for i in range(12):
        x=rng.uniform(-.733,.739)
        y=rng.uniform(-2.981,-2.503)
        with local((x,y,0),rng.uniform(-pi,pi)):
            plate((0,0,.014),(.111,.067,.028),'iron',.013)
    pipe([(1.057,.046,.508),(1.229,-.043,.176),(1.354,.007,.025),
          (1.376,.224,.023),(1.442,.35,.043)],.013,'copper',6)

def wreck():
    chassis()
    blown_wheels()
    cab()
    cargo()
    debris()
    # The door, loose flaps and debris project beyond the rigid hull.
    # Centre the complete field prop, including the open door and tailgate.
    verts=[v for g in groups for v in g.created]
    for axis,span in ((0,2.8),(1,5.99)):
        coords=[v.co[axis] for v in verts]
        lo,hi=min(coords),max(coords)
        for v in verts:
            v.co[axis]=(v.co[axis]-(lo+hi)/2)*span/(hi-lo)


if __name__=='__main__':
    for asset in ('btr_orelia','btr_severia','wreck_truck','crates_ammo'):
        build(asset)
    print('All four GLBs and Cycles previews verified.',flush=True)
