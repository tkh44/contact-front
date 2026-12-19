"""Standalone Blender 4.5 build for the Korsar, cargo wreck and field supply cache.
Run with tools/blender/blender --background --python tools/gen_vehicles_extra.py.
Metres, +Z up, nose -Y. Atlas, mesh utilities and studio adapted from gen_armor.
"""
from contextlib import contextmanager
from PIL import ImageFont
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
# Pixel bounds measured from bottom left. Narrow strips in the service tiles
# provide material samples for unpainted trim, lenses, timber and tyre walls.
tiles = {A:(21,277,747,1003), M:(21,21,747,256),
         'iff':(779,770,1003,1002), 'stripe':(779,533,1003,765),
         S:(779,266,891,491), T:(892,266,1003,491),
         G:(779,21,891,261), O:(892,21,1003,261),
         'rim':(782,269,888,293), 'log':(782,298,888,330),
         'tyre':(895,269,1000,313), 'red':(895,24,1000,58),
         'light':(895,62,1000,98), 'gold':(895,102,1000,126)}
sample = dict(tiles)
sample.update({S:(781,334,889,489), T:(894,317,1001,489), O:(894,131,1001,259)})
def rgb(h):
    return np.array(list(bytes.fromhex(h)), dtype=np.float32)

def atlas(faction):
    rng = np.random.default_rng(7204 if faction=='orelia' else 8842)
    olive = faction == 'orelia'
    pal = [rgb(c) for c in (['4e5638','7c7045','373426','3f482e'] if olive else
                            ['253829','19261c','3c513a','1f2523'])]
    def field(pitch, pixel=False):
        n = math.ceil(1024/pitch)
        grid = rng.standard_normal((n,n), dtype=np.float32)
        return np.asarray(Image.fromarray(grid).resize((1024,1024),
            Image.Resampling.NEAREST if pixel else Image.Resampling.BICUBIC))
    def mask_lines(lines):
        im = Image.new('L', (1024,1024))
        pen = ImageDraw.Draw(im)
        for x,y,dx,dy,w in lines:
            pen.line((x,y,x+dx,y+dy),fill=255,width=w)
        return np.asarray(im,dtype=np.float32)/255
    v,u = np.mgrid[:1024,:1024].astype(np.float32)
    grain, fine, mottling, cloud = (field(k) for k in (1,3,12,43))
    # Nested macro patches, pixel steps and broken clusters of single pixels.
    def pattern():
        return (field(41 if olive else 24) + .52*field(13 if olive else 9, True)
                + .36*field(5 if olive else 3,True) + .16*field(2,True))
    p,q = pattern(),pattern()
    color = np.array(pal)[np.where(p>.64,1,np.where(p<-.72,2,np.where(q>.35,3,0)))]
    rough = .71+.024*grain+.04*mottling
    metal = np.full_like(u,.18)
    height = .017*grain+.022*fine+.011*mottling
    def paint(alpha, tone, r=None, m=None, relief=0):
        f=np.clip(alpha,0,1).astype(np.float32)
        color[:] += (tone-color)*f[...,None]
        if r is not None: rough[:] += (r-rough)*f
        if m is not None: metal[:] += (m-metal)*f
        height[:] += relief*f
    def rect(k):
        x,y,a,b=tiles[k]
        return (u>=x)&(u<a)&(v>=y)&(v<b)
    seams = mask_lines([(x,y,w,0,2) for x,y,w in [(35,446,202),(237,446,209),
                       (320,718,318),(128,873,138),(482,562,245)]]+
                       [(x,y,0,h,2) for x,y,h in [(237,446,102),(482,562,156),(128,785,88)]])
    edge = np.roll(seams,2,axis=0)+np.roll(seams,2,axis=1)
    paint(seams*.69, rgb('120f0c'),.85,.11,-.32)
    paint(edge*(.26+.14*np.sin((u+v)*1.8)),rgb('777469'),.46,.53,.41)
    bolts=((np.mod(u,89)-6)**2+(np.mod(v,116)-9)**2)<6
    paint(bolts*.7,rgb('807e70'),.49,.56,.42)
    streaks = mask_lines([(int(x),int(y),int(rng.integers(-3,4)), -int(rng.integers(7,89)),
                   int(rng.integers(1,5))) for x,y in rng.integers(10,1014,(480,2))])
    paint(streaks*(.12+.07*fine+.09*cloud),rgb('18150f'),.53)
    # Soft deposits accumulate at the foot of a streak and along panel lines.
    deposits=np.roll(streaks,-2,axis=0)+np.roll(seams,-3,axis=0)
    paint(deposits*(.15+.07*mottling),rgb('302b1c'),.8,.1,.032)
    # Broken wet mud layer, its drier crust and ballistic splashes.
    rise = (v-21)/235
    mud = .46-rise+.18*cloud+.095*mottling+.09*fine+.037*grain
    dry = np.clip(8*mud+.45,0,1)
    clods = np.clip((fine+.51*grain+cloud*.4-1.55)*2.8,0,1)
    lower = rect(M)
    paint(lower*np.maximum(dry,clods*(1.5-rise)),
          rgb('5b4c39')+(cloud*6+fine*4)[...,None],.92,.035,.15)
    paint(lower*clods,rgb('705f49'),.92,.03,.31)
    paint(lower*np.clip((mud-.21)*6,0,1),rgb('2d241b'),.38,.05,.11)
    height[:] += lower*dry*(.065*grain+.13*fine)
    for k in ('iff','stripe'):
        x,y,a,b = tiles[k]
        inside = rect(k)
        tx,ty = (u-x)/(a-x),(v-y)/(b-y)
        paint(inside*.78,pal[0],.67,.16)
        if olive:
            if k=='iff':
                d=tx+.98*abs(ty-.5)
                insignia = (d>.575)&(d<.855)&(abs(ty-.5)<.383)
            else:
                insignia = (abs(tx-.5)<.18)|((abs(tx-.5)>.24)&(abs(tx-.5)<.28))
            paint(inside*insignia,rgb('f2b822'),.59,.09,.046)
        else:
            t=tx-.19*(ty-.5)
            paint(inside*(abs(t-.5)<.345),rgb('ebe8df'),.61,.1,.04)
            paint(inside*(abs(t-.5)<.215),rgb('cc282a'),.58,.1,.019)
        stud=(abs(abs(tx-.5)-.44)**2+abs(abs(ty-.5)-.44)**2)
        paint(inside*(stud<.00065),rgb('24251e'),.57,.6,-.14)
        paint(inside*(stud<.00036),rgb('85816b'),.4,.71,.53)
        paint(inside*clods*np.clip(.64-ty,0,1),rgb('50402d'),.9,.04,.17)
    scuffs=mask_lines([(int(x),int(y),int(rng.integers(-12,13)),int(rng.integers(-6,7)),1)
                  for x,y in rng.integers(0,1024,(2000,2))])
    paint((scuffs+.27*edge)*np.clip(.46+grain*.41,0,1),rgb('979589'),.33,.84,-.11)
    def tile(k, tone, r, m, h=0):
        idx=rect(k)
        color[idx]=rgb(tone)
        rough[idx]=r
        metal[idx]=m
        height[idx]=(.012*grain+.01*fine+h)[idx]
    tile(S,'2a2e31',.36,.82)
    tile('rim','797970',.38,.79)
    tile('log','705238',.86,.03,np.sin(v*2+.5*mottling)*.12)
    tile(T,'22211f',.86,.55)
    ribs = np.clip((np.cos(v*.49+.08*fine)-.1)*2.5,0,1)
    paint(rect(T)*ribs,rgb('4e4132'),.81,.15,-.35)
    tile('tyre','242320',.88,.015)
    tile(G,'1c1e1c',.72,.45)
    paint(rect(G)*(v%10<4),rgb('090c0c'),.8,.41,-.75)
    paint(rect(G)*(v%10==5),rgb('54534c'),.5,.56,.32)
    tile(O,'12362e',.08,.25)
    paint(rect(O)*np.clip((u-921+.43*(v-177))*.025,0,1),rgb('203c48'))
    paint(rect(O)*np.exp(-((u+v*.65-1078)/12)**2)*.7,rgb('629c97'))
    tile('red','b22215',.16,.19)
    tile('light','e7dbba',.13,.22)
    tile('gold','ab7742',.31,.65)
    color += (grain*4.6+fine*2.4+cloud*3+mottling*2.2)[...,None]
    rough += grain*.013
    dy,dx=np.gradient(height)
    normal=np.stack((-dx,-dy,np.ones_like(dx)),axis=-1)
    normal /= np.linalg.norm(normal,axis=2,keepdims=True)
    mr = np.stack((np.ones_like(u),rough,metal),axis=-1)
    return material(faction,color,normal,mr)

def material(faction,color,normal,mr):
    images=[]
    for name,pixels in [('BaseColor',color),('Normal',127.5+127.5*normal),('MetallicRoughness',255*mr)]:
        buf=io.BytesIO()
        Image.fromarray(np.clip(pixels[::-1]+.5,0,255).astype('uint8')).save(buf,'PNG')
        img=bpy.data.images.new(faction+'_'+name,1024,1024,alpha=False)
        img.source='FILE'
        img.filepath_raw='//'+img.name+'.png'
        img.colorspace_settings.name='sRGB' if name=='BaseColor' else 'Non-Color'
        img.pack(data=buf.getvalue(),data_len=buf.tell())
        assert img.size[:]==(1024,1024)
        images.append(img)
    mat=bpy.data.materials.new(faction.replace('_',' ').title()+' | Field PBR')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    link=mat.node_tree.links.new
    bs=nodes.get('Principled BSDF')
    tex=[]
    for i,img in enumerate(images):
        node=nodes.new('ShaderNodeTexImage')
        node.image=img
        node.location=(-760,340-310*i)
        tex.append(node.outputs[0])
    link(tex[0],bs.inputs['Base Color'])
    n=nodes.new('ShaderNodeNormalMap')
    n.location=(-380,0)
    link(tex[1],n.inputs['Color'])
    link(n.outputs[0],bs.inputs['Normal'])
    sep=nodes.new('ShaderNodeSeparateColor')
    sep.location=(-380,-270)
    link(tex[2],sep.inputs[0])
    link(sep.outputs[1],bs.inputs['Roughness'])
    link(sep.outputs[2],bs.inputs['Metallic'])
    return mat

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
                elif k==M and axis==2:
                    vals=[min(.995,max(.005,(p+.015)/1.6)) for p in coords]
                elif k in (A,M):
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

def loft(rings,k=A,smooth=False,cap=True,loop=False):
    rows=[part.ring(row) for row in rings]
    if cap and not loop:
        part.face(rows[0][::-1],k if isinstance(k,str) else k[0])
        part.face(rows[-1],k if isinstance(k,str) else k[-1])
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
    loft([[V(c)+u*x+v*y+w*z for x,y in outline(a-2*t,b-2*t,cut)] for z,t in steps],k)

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
    plate(c,(w,h,.046),A,.038,.008,(u,v,n))
    plate(c+n*.023,(w-.072,h-.07,.009),G,.016,axes=(u,v,n))
    for j in range(count):
        t=(h-.1)*((j+.5)/count-.5)
        plate(c+v*t+n*.036,(w-.079,(h-.1)/count*.43,.024),S,axes=slope(angle+.31))
    for s in (-1,1):
        for t in (-1,1): stud(c+u*s*(w/2-.036)+v*t*(h/2-.035)+n*.023,n,.013)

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

def smoke(s,origin,count):
    c=V(origin)
    d=V((s*.72,-.694,0))
    u=V((.694,s*.72,0))
    plate(c,(.435,.115,.188),A,.027,axes=(u,d,Z))
    for j in range(count):
        a=j%3-1
        row=j//3
        start=c+u*(a*.136+.039*row)+Z*(row*.127-.048)
        axis=(d+u*(a*.18)+Z*(.632+.195*row)).normalized()
        rod(start,start+axis*.236,.053,S,9)
        rod(start+axis*.215,start+axis*.249,.057,'tyre',9)

def hose(c,profile,k,n=16):
    # Forward barrel turning with individual materials on the sleeve sections.
    lathe(c,-Y,profile,k,n)

def autocannon():
    group('Autocannon_30mm')
    c=V((0,0,2.386))
    lathe(c-Y*.822,X,[(-.263,.207),(-.231,.251),(.231,.251),(.263,.207)],A,20)
    for s in (-1,1):
        rod(c-Y*.819+X*s*.244,c-Y*.819+X*s*.281,.131,S,14)
        rod(c-Y*.819+X*s*.28,c-Y*.819+X*s*.295,.089,A,12)
    hose(c,[(.922,.119),(1.115,.113),(1.198,.071),(1.737,.068),(1.806,.051),
            (2.822,.043),(3.17,.041),(3.228,.058)],S)
    for j in range(10):
        y=1.212+j*.047
        rod(c-Y*y,c-Y*(y+.019),.081,S,12)
    # Triangulated support cage with tapered top chords and an underslung gas return.
    for s in (-1,1):
        def chord(t,top):
            return c+V((s*(.092-.048*t),-1.079-1.685*t,(.116 if top else -.105)*(1-.6*t)))
        for top in (True,False):
            beam(chord(0,top),chord(1,top),.032,.03,A)
        for j in range(7):
            beam(chord(j/7,j%2),chord((j+1)/7,1-j%2),.021,.027,A)
    rod(c-Y*1.066-Z*.107,c-Y*2.807-Z*.069,.025,S)
    plate(c-Y*2.79-Z*.024,(.143,.145,.181),A,.013,.012)
    # Open slots between both baffles, with two longitudinal connecting webs.
    for y in (3.177,3.299,3.412):
        lathe(c,-Y,[(y,.068),(y+.012,.077),(y+.038,.069),(y+.038,.028),(y,.028)],
              [S,S,'rim','tyre',S],14,loop=True)
    for s in (-1,1):
        plate(c-Y*3.311+Z*s*.053,(.071,.263,.027),S,.012)
    rod(c-Y*3.17,c-Y*3.187,.028,'tyre',10)

def studio():
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=16
    scene.cycles.use_adaptive_sampling=False
    scene.cycles.use_denoising=True
    scene.render.resolution_x=800
    scene.render.resolution_y=600
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.film_transparent=False
    scene.view_settings.exposure=-.32
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    world=bpy.data.worlds.new('Softbox')
    scene.world=world
    world.use_nodes=True
    world.node_tree.nodes['Background'].inputs['Color'].default_value=(.62,.71,.86,1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value=.66
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.001))
    floor=bpy.context.object
    mat=bpy.data.materials.new('Slate')
    mat.diffuse_color=(.185,.207,.23,1)
    mat.roughness=.88
    floor.data.materials.append(mat)
    for loc,energy,size,col in [((-5.7,-4,5.9),1280,5.6,(1,.896,.762)),
              ((5,-2,5),820,4.5,(.76,.855,1)),((1,6,6),1450,4.1,(1,.959,.871))]:
        bpy.ops.object.light_add(type='AREA', location=loc)
        light=bpy.context.object
        light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
        light.data.energy=energy
        light.data.shape='DISK'
        light.data.size=size
        light.data.color=col
    bpy.ops.object.camera_add()
    cam=bpy.context.object
    cam.data.type='ORTHO'
    scene.camera=cam
    return cam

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

def jerry(k=A,trim=S):
    # Local origin is the bottom centre. Narrow end faces the pour spout.
    loft([[(x+dx,y,z) for x,y in outline(w,.166,cut)] for z,w,dx,cut in
          [(0,.304,0,.023),(.016,.332,0,.028),(.364,.332,0,.028),
           (.407,.287,.012,.024),(.425,.187,.048,.021)]],k)
    for sign in SIGNS:
        for slope_sign in SIGNS:
            beam((-.121,.083*sign,.187-slope_sign*.132),
                 (.121,.083*sign,.187+slope_sign*.132),.018,.013,k)
        plate((0,.085*sign,.187),(.072,.061,.009),k,.012,axes=FRONT)
    for y in (-.045,0,.045):
        pipe([(-.048,y,.415),(-.016,y,.469),(.124,y,.469),(.143,y,.398)],.013,k,5)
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
        rings.append(part.ring(rect_section(y,[(.38,z),(chine,1.05),(w,h),(outer,h+.076),(roof,top)])))
    for a,b in zip(rings,rings[1:]):
        for j in range(10):
            part.face([a[j-1],a[j],b[j],b[j-1]],M if j in (0,1,2,3,7,8,9) else A)
    for ring in (rings[0],rings[-1]): part.face(ring,A)
    # Recess the hull behind each tyre. The outer skirt follows each arch.
    for s in SIGNS:
        path=[(-3.49,.919,1.25),(-3.06,.745,1.41)]
        for i,y in enumerate(AXLES):
            path.extend([(y+dy,z,1.464) for dy,z in
                         [(-.615,.79),(-.373,1.109),(.358,1.109),(.602,.79)]])
            if i==1: path.extend([(-.472,.578,1.415),(-.056,.578,1.415)])
        path.extend([(2.62,.689,1.46),(3.34,.741,1.396),(3.546,.93,1.332)])
        def top(y): return min(1.28,1.191+(y+3.49)*.18,1.29-(y-3.28)*.24)
        loft([[(s*x,y,z) for x,z in [(.965,h),(w-.036,h),(w,h+.055),(w,top(y)),(.97,top(y))]]
              for y,h,w in path],M)
        loft([[(s*x,y,z) for x,z in [(w-.043,h),(w+.006,h),(w+.006,h+.047),(w-.043,h+.047)]]
              for y,h,w in path],M)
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
        plate(c+.036*n,(.848,.462,.019),O,.048,axes=(u,v,n))
        hinge=c+v*.251+n*.076
        rod(hinge-X*.471,hinge+X*.471,.034,S)
        u2,v2,n2=slope(.064)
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
        lathe(port_front,n,[(0,.112),(.019,.104),(.023,.08),(.032,.068)], [S,A,S],10)
        for y in (-.476,-.086):
            rod((s*1.484,y-.053,1.26),(s*1.484,y+.053,1.26),.026,S,6)
        handle((s*1.483,-.27,1.124),Y,d,.229,.031)
        handle((s*1.356,-.27,.603),Y,d-Z,.347,.142,.021)
        handle(c+n*.058-v*.148,Y,n,.226,.057)
        for y in (.475,1.216,1.955):
            c=V((s*1.319,y,1.604))
            lathe(c,n,[(-.035,.116),(.026,.118),(.054,.085),(.058,.065),(.044,.043)],
                  [A,A,S,'tyre'],12)
            rod(c-Y*.084+v*.078+n*.052,c+Y*.084+v*.078+n*.052,.021,S,6)
            handle(c+v*.246,Y,n,.24,.056)
        for y,key,w in ((-1.457,'iff',.727),(2.536,'stripe',.479)):
            c=V((s*1.329,y,1.588))
            plate(c,(w,.489,.019),A,.023,axes=(s*Y,v,n))
            badge(c+n*.013,s*Y,v,w-.021,.466,key,s>0)
        # Waterjet nozzles let into the transom with steerable vanes.
        c=V((s*.762,3.534,.962))
        lathe(c,Y,[(-.168,.271),(.083,.24),(.112,.222),(.111,.186),(.038,.175)],[M,M,S,'tyre'],16)
        for z in (-.125,-.045,.035,.115):
            plate(c+Z*z+Y*.089,(2*sqrt(.181**2-z*z),.093,.019),S,axes=slope(.37))
        tail((s*1.024,3.631,1.322))
        plate((s*.846,3.09,1.982),(.509,.644,.285),A,.047,.023)
        plate((s*.846,3.09,2.124),(.534,.66,.047),A,.029)
        handle((s*.846,3.422,1.995),X,Y,.202,.064)
        with local((s*.41,3.271,1.818),s*.092): jerry()
        badge((s*.656,3.623,1.469),-X,Z,.397,.336,'stripe')
        hatch((s*.544,1.764,1.917),.368,2)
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
    plate((-.442,-.949,2.229),(.288,.348,.139),S,.019,axes=slope(.39))
    plate((-.442,-1.112,2.169),(.232,.018,.091),'tyre',axes=slope(.39))
    autocannon()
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
        smoke(s,(s*.696,-.785,2.191),3)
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
            p=read(attrs['POSITION'])
            points.append(p+np.array(pivot['translation']) if rotating else p)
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
    assert 500000<length<8500000 and np.isfinite(p).all() and abs(p[:,1].min())<=.006
    assert (20000<=tris<=30000 if btr else 10000<=tris<=22000),tris
    if path.stem=='crates_ammo': assert tris<=18000
    assert length<7500000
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
    path=OUT/(name+'.glb')
    result=bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_apply=True,
                              export_tangents=True,export_animations=False,export_image_format='AUTO')
    assert result=={'FINISHED'}
    verify(path)
    render(name,objects,studio())

# Rectangles are in pixels from the lower left. Keep a padded gutter between
# the UV sampling window and the boundary of every atlas swatch.
WRECK_UV={'burn':(0,408,706,1024),'char':(0,0,706,273),'rubber':(708,678,1024,1024),
          'rust':(708,405,1024,678),'iron':(708,176,1024,405),'ash':(708,0,1024,176),
          'copper':(0,273,218,408),'soot':(218,273,476,408),'wire':(476,273,706,408)}
CACHE_UV={'olive':(0,799,538,1024),'green':(0,574,538,799),'pine':(0,346,538,574),
          'cloth':(538,539,1024,1024),'net':(538,0,1024,539),'steel':(0,97,325,346),
          'brass':(325,97,439,346),'clip':(439,97,538,346),
          'label':(0,0,264,97),'amber':(264,0,326,97),'ivory':(326,0,394,97),
          'twine':(394,0,464,97),'black':(464,0,538,97)}

def prop_atlas(name):
    burned=name=='wreck_truck'
    layout=WRECK_UV if burned else CACHE_UV
    prop_zones.update(layout)
    rng=np.random.default_rng(438 if burned else 803)
    color=np.empty((1024,1024,3),np.float32)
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
        grain,fine,spots,cloud,large=[field(t) for t in (1,3,11,39,111)]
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
        if key in ('burn','rust','iron','wire','copper','ash','soot','rubber'):
            base(*{'burn':('525338',.69,.25),'rust':('572d1c',.91,.16),
                   'iron':('342f2a',.65,.64),'copper':('74432b',.59,.74),
                   'wire':('776c5e',.48,.79),'rubber':('1c1b1a',.91,.01),
                   'ash':('49423b',.96,.02),'soot':('191818',.95,.04)}[key])
            if key in ('burn','rust'):
                oxide=wear+.74*large
                chipped=smooth(4*(oxide+.77)) if key=='burn' else np.ones_like(v)
                layer(chipped,'4a2517',.92,.09,-.18)
                layer(chipped*sat(.59+spots*.47+.27*fine),'6e3820',.89,.14,.081)
                layer(chipped*sat((fine+.23*grain+.4*spots-1.08)*.81),'a04e24',.88,.11,.23)
                layer(smooth(.5-abs(oxide+.82)*3),'807569',.48,.81,-.13)
                layer(pits,'2e201d',.94,.08,-.39)
                layer(smooth((field(72)+.62*cloud+.25*spots+.114*fine+.09*grain+.29)*2),
                      '191818',.95,.022,.018)
                layer(sat(field(3,67)-1.32)*.24,'131311',.94,.04)
                relief[:]+=.076*fine+.042*grain
            elif key=='rubber':
                layer(sat(wear-.56),'3b3026',.92,.025,.09)
                relief[:]-=sat(.12-abs(np.sin(.28*v+.08*cloud)))*1.48
            elif key in ('iron','wire','copper'):
                layer(sat(wear-.46)*.78,'683922',.88,.28,.135)
                layer(sat(.96-wear)*.49,'1c1b1a',.84,.37)
                layer(pits*.54,'938271',.48,.76,-.28)
            else:
                relief[:]+=.108*fine+.106*grain
                layer(pits,'131313',.98,.02,-.34)
        elif key in grain_zones:
            base(*{'char':('24201d',.95,.015),'green':('37402a',.76,.08),
                   'olive':('4b5338',.74,.09),'pine':('8f7350',.81,.023)}[key])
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
            layer(sat(.4+ring*.51)*.71,{'char':'3d3228','pine':'6e563a',
                  'green':'292f1f','olive':'31391f'}[key],d=-.123)
            layer(sat((field(81,1.6)+.19*fine-1.33)*2.74),
                  '110f0e' if key=='char' else '372e1c',d=-.59)
            if key!='char':
                layer(pits*sat(.48+cloud)*.75,'ad9169',.85,.02,-.087)
            relief[:]+=.061*fibres
        elif key=='cloth':
            base('8b7c60',.94,.013)
            warp=np.cos(u*1.52+spots*.184)
            weft=np.cos(v*1.51+fine*.09)
            over=np.sin(.76*u)*np.sin(.755*v)
            weave=.41*(warp+weft)+.46*over
            layer(sat(.48+weave*.71+.19*cloud),'72644b',d=-.25)
            layer(sat((.24-v/h+.086*cloud+.052*fine)*5.8),'53412e',.96,.017,.074)
            relief[:]+=.167*weave+.038*grain
        elif key=='net':
            base('424d31',.89,.04)
            layer(smooth(5*(cloud+.5*spots-.39)),'5e573a')
            layer(smooth(4*(-cloud+.42*fine-.47)),'293221')
            # Interlocking die-cut lobes and black, recessed backing mesh.
            cell=(u+3.2*spots+13*(v//17))%27-13.5
            cut=(v+1.9*spots)%17-8.5
            d=np.hypot(cell*.81,cut)-6
            layer(sat(1.26-abs(d))*sat(3-cut),'12180d',d=-.71)
            layer(sat(1-abs(d+1.65))*sat(3-cut)*.51,'7d784d',d=.39)
            relief[:]+=.14*np.sin(u*1.61)*np.cos(v*1.58)
        elif key=='label':
            base('343b25',.71,.14)
            im=Image.new('L',(w,h))
            draw=ImageDraw.Draw(im)
            draw.text((15,6),'120  HE   //   06',font=ImageFont.load_default(size=32),fill=255)
            draw.text((16,54),'LOT  74-32   •   46 KG',font=ImageFont.load_default(size=21),fill=255)
            layer(np.asarray(im,dtype='f')[::-1]/255*sat(1.19+.23*grain),'e0d7ae',d=.09)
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
        albedo[:]+=(grain*4.39+fine*2.41+cloud*3.75+spots*2.25)[...,None]
        r[:]+=grain*.009
    dy,dx=np.gradient(height)
    normal=np.stack((-dx,-dy,np.ones_like(dx)),axis=-1)
    normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
    return material(name,color,normal,np.stack((np.ones_like(rough),rough,metal),axis=-1))

def sandbag(length,phase,base):
    # Superelliptical profiles blend the flat bearing surface into soft
    # folded ends. UVs follow the circumference to keep the weave continuous.
    rings=[]
    n=12
    def power(t): return math.copysign(abs(t)**.69,t)
    stations=[(-.5,.36),(-.456,.802),(-.321,.977),(-.061,1.036),
              (.231,1.021),(.413,.889),(.485,.483),(.505,.21)]
    for i,(x,r) in enumerate(stations):
        row=[]
        for j in range(n):
            a=TAU*j/n
            bulge=r*(1+.045*sin(3*a+phase+x*4)+.036*cos(5*a-13*x+phase))
            y=.208*power(cos(a))*bulge+.019*cos(phase+6*x)
            z=.121+.149*power(sin(a))*bulge+.009*sin(7*x+phase)
            if j in (0,6): y*=1.065
            if j in (1,5): y*=.949
            row.append((length*x+.021*cos(a*2+phase)*abs(x),y,max(0,z)))
        rings.append(part.ring(row))
    for i,(a,b) in enumerate(zip(rings,rings[1:])):
        for j in range(n):
            coords=[a[j-1],a[j],b[j],b[j-1]]
            uv=[((559+407*(stations[l][0]+.5))/1024,
                 (552+447*((f+1)/n))/1024)
                for l,f in ((i,j-1),(i,j),(i+1,j),(i+1,j-1))]
            part.face(coords,dict(zip(coords,uv)),True)
    for ring in (rings[0],rings[-1]): part.face(ring,'cloth')
    for j in (0,6):
        pipe([rings[i][j].co.copy() for i in (0,2,3,5,7)],.006,'twine',4)
    lathe((length*.498,0,.128),X,[(-.012,.039),(.015,.03),(.057,.067)],['twine','cloth'],6)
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
    for i,(y,z) in enumerate(path):
        row=[]
        for j in range(17):
            t=j/16
            u=i/(len(path)-1)
            x=-1.283+1.563*t+.066*sin(6*u+t*4)+.027*sin(i*4+j*2)
            folds=.033*sin(21*t-3*u)+.019*sin(t*42+4*u)+.021*cos(51*t+4*u)
            drop=max(0,(-.932-x)*1.71,(x+.064)*1.54)
            h=z+folds-min(.619,drop)*(1-u**3)+.016*sin(2*i+j)
            py=y+.039*sin(11*t+i*.29)+folds*.46
            # Keep the folded edge above the upper course, then let the
            # free hem hang past the back of the parapet.
            support=.509-.72*max(0,py-1.187)
            if i in (1,2,3,4) and -.979<x<.012:
                support=max(support,1.235+.012*cos(t*23))
            if -.044<x<.322 and py<.452:
                support=max(support,1.117)
            row.append((x,py,max(support+.011*sin(t*34),h)))
        rows.append(part.ring(row))
    for i in range(len(rows)-1):
        for j in range(16):
            if i in (0,9) and (i+3*j)%11==0: continue
            coords=[rows[a][b] for a,b in ((i,j),(i,j+1),(i+1,j+1),(i+1,j))]
            part.face(coords,{p:((550+462*c/16)/1024,(12+515*r/10)/1024)
                for p,(r,c) in zip(coords,((i,j),(i,j+1),(i+1,j+1),(i+1,j)))},True)
    for i in (0,len(rows)-1):
        pipe([p.co.copy() for p in rows[i]],.007,'green',4)
    for j,s in ((0,-1),(16,1)):
        pipe([row[j].co.copy() for row in rows],.008,'green',5)
        p=V((-1.467 if s<0 else .654,.733,.005))
        rod(p,p+Z*.574,.017,'clip',6)
        pipe([rows[4][j].co.copy(),p+Z*.549,p+Z*.467],.008,'twine',5)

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
    for i,(x,y,a) in enumerate(((.251,-.724,-.039),(.648,-.695,.071),(.281,-.451,.088),(.673,-.421,-.062))):
        with local((x,y,.139),a): jerry('steel' if i!=2 else 'green','clip')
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
                lathe((0,0,0),d,[(-.166,.256),(.154,.27),(.19,.283),(.199,.253),
                      (.171,.221),(.056,.198),(.061,.156),(.157,.135),(.183,.107)],
                      ['iron','rust','wire','rust','iron','soot','rust','iron'],16)
                rod(d*.178,d*.216,.083,'rust',10,.069)
                for i in range(8):
                    t=TAU*i/8
                    stud(d*.17+(Z*cos(t)+Y*sin(t))*.116,d,.017,'wire')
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
    loft([[(x,y+dy,z+dz) for x,dy,dz in [(-.597,.021,-.152),(-.551,0,0),(-.377,-.017,.044),
            (.101,.047,.027),(.491,.024,-.084),(.563,.001,-.143),(.549,0,-.174),
            (.449,.012,-.101),(.092,.052,-.005),(-.37,-.012,.017),(-.531,0,-.011),(-.574,.031,-.158)]]
           for y,z in [(-1.478,1.594),(-1.881,1.791),(-2.13,1.836),(-2.452,2.051)]],'burn')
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
        loft([[(s*x,y,z+dz+(.062*sin(i*4) if s>0 else 0)) for x,dz in
               [(.486,0),(1.133,.012),(1.186,-.043),(1.182,-.115),(1.145,-.121),(1.126,-.027),(.486,-.044)]]
              for i,(y,z) in enumerate(path)],'burn')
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
            section((0,0,0),Y,Z,[(0,-.627),(.96,-.627),(1.023,-.472),(1.011,.014),
                                 (.031,.041)],.079,'burn')
            plate((s*.041,.538,-.279),(.754,.393,.021),'burn',.051,axes=side(s))
            for a,b in [((.025,0),(.12,.716)),((.12,.716),(.573,.771)),
                        ((.573,.771),(1.018,.707)),((1.018,.707),(1.005,-.013)),
                        ((.244,.007),(.273,.728))]:
                beam((0,*a),(0,*b),.041,.049,'rust')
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
    loft([[*row,*[(x,y,z-.048) for x,y,z in reversed(row)]] for row in rows],'burn')
    for s in SIGNS:
        pipe([(s*1.026,row[0][1],row[-1 if s>0 else 0][2]-.031) for row in rows],.024,'rust',5)
    loft([[(x,y+dy,z+dz) for dy,dz in [(-.064,-.117),(-.073,.082),(.057,.11),(.077,-.088)]]
          for x,y,z in [(-1.192,-2.843,.572),(-.846,-2.898,.636),(-.529,-2.867,.649),
                        (.082,-2.911,.635),(.437,-2.793,.588),(.959,-2.933,.505),(1.183,-2.82,.476)]],'rust')
    for s in SIGNS:
        handle((s*.519,-2.926,.626),X,-Y,.184,.126,.027,'iron')
    bank()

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
                loft(rows,'char')
        # Bent rear mudguards and torn flaps.
        plate((s*.991,2.697,.704),(.442,.037,.647),'rubber',axes=slope(.146))
    # Longitudinal boards splinter radially away from the shell perforation.
    for j in range(13):
        x=(j-6)*.167
        if abs(x)>.599:
            plate((x,1.426,1.036),(.157,2.931,.075),'char')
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
            loft(rows,'char')
            for q in rows[-1][:2]:
                beam(q,V(q)+V((.017,-s*.156,.124)),.027,.012,'char')
    for s in SIGNS:
        for j in range(4):
            y=.011 if s<0 else 2.881
            z=1.121+.166*j
            loft([[(x,y+dy+.047*cos(x*5+j)+(.037*j if s>0 else 0),z+dz+.045*sin(x*3+j*.26))
                   for dy,dz in outline(.058,.151,0)] for x in (-1.11,-.473,.298,1.097)],'char')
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
