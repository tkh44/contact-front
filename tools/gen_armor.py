"""Build the Volk and Viper variants. Run with blender --background --python tools/gen_armor.py.
All dimensions are metres. Geometry is authored in hull space, with forward along -Y.
"""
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
    mat=bpy.data.materials.new(faction.title()+' | Weathered armour')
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
    def ring(self,points):
        return [self.bm.verts.new(p) for p in points]
    def face(self,verts,k,smooth=False):
        f=self.bm.faces.new(verts)
        f.smooth=smooth
        self.zones[f]=k
    def finish(self,parent,mat):
        bm=self.bm
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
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
            x,y,a,b=sample[k]
            center=f.calc_center_median()
            for j,axis in enumerate(axes):
                coords=[l.vert.co[axis] for l in f.loops]
                if k==M and axis==2:
                    vals=[min(.995,max(.005,(p+.015)/1.6)) for p in coords]
                elif k in (A,M):
                    scale=7.95 if k==A or j==0 else 3.95
                    offset=.5 if axis!=2 else .26
                    if parent and k==A and self.name!='Cannon_125mm':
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
            if e.is_manifold and e.calc_face_angle(0)>radians(32): e.smooth=False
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
        if part.name=='Hull_ERA_Skirts':
            # Flush mounting faces are hidden against the backing plate.
            steps=[(-h/2,0),(h/2-t,0),(h/2,t)]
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

def ellipse(c,rx,ry,n=32,power=1):
    def f(a): return math.copysign(abs(a)**power,a)
    return [V(c)+X*rx*f(cos(i*TAU/n))+Y*ry*f(sin(i*TAU/n)) for i in range(n)]

def belt_path(circles):
    """Envelope of support functions c.n+r. A change of maximizer gives
    the two contact points of an exact external bitangent, even for unequal radii."""
    events=[-pi/2,1.5*pi]
    for i,(a,r) in enumerate(circles):
        for b,t in circles[:i]:
            d=b-a
            if abs(r-t)>=d.length: continue
            phi=atan2(d.y,d.x)
            for sign in (-1,1):
                events.append((phi+sign*math.acos((r-t)/d.length)+pi/2)%TAU-pi/2)
    events.sort()
    arcs=[]
    for a,b in zip(events,events[1:]):
        if b-a<1e-7: continue
        d=V((cos((a+b)/2),sin((a+b)/2)))
        idx=max(range(len(circles)),key=lambda i:circles[i][0].dot(d)+circles[i][1])
        if arcs and idx==arcs[-1][0]: arcs[-1][2]=b
        else: arcs.append([idx,a,b])
    points=[]
    for j,(idx,a,b) in enumerate(arcs):
        c,r=circles[idx]
        nxt,nr=circles[arcs[(j+1)%len(arcs)][0]]
        steps=math.ceil((b-a)/.164)
        for i in range(steps):
            t=a+(b-a)*i/steps
            points.append(c+r*V((cos(t),sin(t))))
        d=V((cos(b),sin(b)))
        start,end=c+d*r,nxt+d*nr
        sag=(start.y>.8 and end.y>.8 and abs(b-pi/2)<.01)
        for i in range(8 if sag else 1):
            f=i/8
            points.append(start.lerp(end,f)-V((0,.024*sin(pi*f)**2)))
    return points

def tracks(s,xc,width,circles,count):
    x=s*xc
    pts=belt_path(circles)
    def position(p): return V((x,p.x,p.y))
    def norm(v): return V((0,v.y,-v.x)).normalized()
    segments=[b-a for a,b in zip(pts,pts[1:]+pts[:1])]
    lengths=[v.length for v in segments]
    rows=[]
    for i,p in enumerate(pts):
        out=norm(segments[i].normalized()+segments[i-1].normalized())
        rows.append([position(p)+X*width*a+out*b for a,b in
                     [(-.465,0),(.465,0),(.465,.023),(-.465,.023)]])
    loft(rows,T,loop=True)
    pitch=sum(lengths)/count
    def at(t):
        t%=sum(lengths)
        for p,d,l in zip(pts,segments,lengths):
            if t<=l: return p+d*(t/l)
            t-=l
        return pts[0]
    for i in range(count):
        dist=i*pitch
        p=position(at(dist))
        delta=at(dist+.47*pitch)-at(dist-.47*pitch)
        out=norm(delta)
        fwd=V((0,delta.x,delta.y)).normalized()
        # Taper the shoe shoulder at the pin line and forge the grouser into it.
        profile=[(-.427,.018),(.427,.018),(.483,.035),(.155,.036),
                 (.095,.05),(-.11,.05),(-.18,.036),(-.483,.035)]
        loft([[p+X*a*width+fwd*b*pitch+out*z for b,z in profile] for a in (-.5,.5)],T)
        base=part.ring([p+X*a+fwd*b for a,b in [(-.024,-.032),(.024,-.032),(.024,.032),(-.024,.032)]])
        tip=part.bm.verts.new(p-out*.079)
        for j in range(4): part.face([base[j-1],base[j],tip],S)
    # Seat the outer edges of entry/exit shoes precisely on the datum.
    for vert in part.bm.verts:
        if vert.co.z<.0001: vert.co.z=0

def wheel(s,x,y,z,r):
    c=V((s*x,y,z))
    d=s*X
    # Outer tyre, rolled lip, concavity, hub casting and raised cap in one turning.
    # The twin rolling surfaces have a 66 mm central guide-horn channel.
    lathe(c,d,[(t*r,h*r) for t,h in [(-.53,1),(-.035/r,1),(-.033/r,.684),
        (.033/r,.684),(.035/r,1),(.49,1),(.53,.805),(.57,.765),(.41,.57),
        (.455,.34),(.615,.29),(.64,.239)]],['tyre','tyre',S,'tyre','tyre','tyre',M,M,M,S,M],24)
    for j in range(6):
        a=j*TAU/6
        u=Y*cos(a)+Z*sin(a)
        v=d.cross(u)
        # pressed gusset ridge
        loft([[c+u*r*t+d*r*h+v*r*w for w,h in [(-.069,b),(.069,b),(0,b+.083)]]
              for t,b in [(.31,.438),(.72,.505)]],M)
        stud(c+d*r*.638+u*r*.173,d,.015,'rim')
    # Suspension trailing arm and axle.
    beam(c-d*r*.39,c-d*(x-.81)+Y*.29+Z*.16,.102,.105,M)
    rod(c-d*r*.4,c-d*(x-.83),.112,S,6)

def end_wheels(s,xc,drive,idler):
    d=s*X
    y,z,r=drive
    c=V((s*xc,y,z))
    # Build the drive spider as thirteen sectors with through holes.
    # The curved flank samples run from root fillet to pitch circle to tip.
    pitch=TAU/13
    def radial(t):
        return Y*cos(t)+Z*sin(t)
    teeth=[(-.5,.848),(-.29,.859),(-.209,.927),(-.133,1),(.133,1),(.209,.927),(.29,.859)]
    rims=[]
    for depth in (-.105,.113):
        root=c+d*depth
        outer=part.ring([root+radial((j+u)*pitch)*r*h for j in range(13) for u,h in teeth])
        inner=part.ring([root+radial((j-.5)*pitch)*r*.39 for j in range(13)])
        holes=[]
        for j in range(13):
            u=radial(j*pitch)
            v=X.cross(u)
            # Ten perimeter vertices per sector. The corresponding inner
            # loop forms the lips of the machined aperture.
            outline_ring=[outer[(7*j+i)%91] for i in range(8)]+[inner[(j+1)%13],inner[j]]
            hole=part.ring([root+r*(u*(.607+.139*cos(a))+v*.1*sin(a)) for a in
                            [-.87,-.6,-.38,-.14,.14,.38,.6,.87,2.25,4.033]])
            holes.append(hole)
            for i in range(10):
                part.face([outline_ring[i-1],outline_ring[i],hole[i],hole[i-1]],S if i in (3,4,5) else M)
        rims.append([outer,inner]+holes)
    for a,b in zip(*rims):
        for i in range(len(a)): part.face([a[i-1],a[i],b[i],b[i-1]],S)
    lathe(c,d,[(-.11,r*.422),(.136,r*.422),(.19,r*.366),(.207,r*.31)],M,16)
    for j in range(8): stud(c+d*.206+radial(j*pi/4)*r*.238,d,.014)
    y,z,r=idler
    c=V((s*xc,y,z))
    lathe(c,d,[(-.129,r*.89),(-.11,r),(.113,r),(.136,r*.89),(.085,r*.76),
               (.074,r*.32),(.176,r*.27)],['rim',S,M,M,'tyre',M],20)
    for j in range(8):
        u=Y*cos(j*pi/4)+Z*sin(j*pi/4)
        beam(c+u*r*.22+d*.106,c+u*r*.91+d*.114,.055,.045,M)

def running(tank):
    xc,width=(1.397,.545) if tank else (1.273,.391)
    r=.34 if tank else .28
    stations=[-2.15,-1.29,-.46,.405,1.22,2.05] if tank else [-2.08,-1.22,-.41,.39,1.18,2.06]
    drive,idler=((2.84,.50,.346),(-2.88,.52,.318)) if tank else ((-2.76,.48,.336),(2.82,.48,.323))
    rollers=[(y,.847 if tank else .791,.117) for y in (-1.61,0,1.61)]
    circles=[(V((y,z)),rad) for y,z,rad in [(y,r+.05,r) for y in stations]+[drive,idler]+rollers]
    group('Running_Gear')
    for s in (-1,1):
        for y in stations: wheel(s,xc,y,r+.05,r)
        end_wheels(s,xc,drive,idler)
        for y,z,rad in rollers:
            rod((s*(xc-.124),y,z),(s*(xc+.127),y,z),rad,'tyre',10)
    group('Tracks')
    for s in (-1,1): tracks(s,xc,width,circles,72 if tank else 70)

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

def hull(tank):
    group('Hull_Armor')
    if tank:
        stations=[(-3.38,.846,.868,1.18),(-3.06,.567,.956,1.22),(-2.68,.38,1.058,1.24),
                  (-1.5,.38,1.38,1.24),(1.05,.38,1.38,1.24),(3.04,.38,1.38,1.24),(3.38,.706,1.305,1.2)]
    else:
        stations=[(-3.36,.86,.88,1.39),(-2.89,.633,1.006,1.449),(-2.2,.36,1.194,1.468),
                  (-1.54,.36,1.36,1.47),(-.84,.36,1.46,1.47),(2.94,.36,1.46,1.47),(3.32,.53,1.392,1.423)]
    rows=[]
    for y,base,top,w in stations:
        shoulder=min(.95,base+.77*(top-base))
        rows.append(rect_section(y,[(.843,base),(.986,base+.14*(top-base)),
             (1.035,shoulder-.024*(top-base)),(w,shoulder),
             (w-(.036 if tank else .167)*(top-shoulder)/.51,top-.035*(top-base)),
             (w-(.078 if tank else .207)*(top-shoulder)/.51,top)]))
    loft(rows,A)
    # Lower tub side plates are separate from the painted deck.
    for f in part.bm.faces:
        if f.calc_center_median().z<.93: part.zones[f]=M
    if tank:
        plate((0,2.16,1.384),(2.46,2.293,.136),A,.122,.022)
        for s in (-1,1):
            plate((s*1.409,.19,1.181),(.586,6.12,.356),A,.124,.04)
            # forward sloping fender
            loft([rect_section_local(s*1.402,y,.335,z) for y,z in
                 [(-3.397,.929),(-3.24,1.092),(-2.82,1.319),(-2.54,1.36)]],M)
    lathe((0,-.15 if tank else -.05,1.355 if tank else 1.422),Z,
          [(0,1.067 if tank else .843),(.053,1.124 if tank else .86),
           (.07,1.11 if tank else .855)],S,32)

def rect_section_local(x,y,w,z):
    return [(x+a,y,z+b) for a,b in [(-w,-.099),(w,-.099),(w,0),(-w,0)]]

def tank_body():
    group('Hull_Details')
    angle=atan2(.52,1.88)
    u,v,n=slope(angle)
    for s in (-1,1):
        grill((s*.632,1.815,1.463),1.091,1.011,12)
        plate((s*.607,2.846,1.46),(1.103,.762,.054),A,.075,.01)
        for i in range(5):
            for a in (-1,1): stud((s*.607+.226*(i-2),2.846+a*.31,1.489),Z,.018)
        rod((s*.607-.355,2.848,1.502),(s*.607+.355,2.848,1.502),.022,A,6)
        tail((s*1.481,3.266,1.21))
        lamp((s*1.369,-2.964,1.347))
        for dx in (-.19,0,.19):
            pipe([(s*1.401+dx,y,z) for y,z in [(-3.33,1.017),(-3.218,1.123),(-2.81,1.337)]],.018,M,5)
        shackle((s*.854,-3.26,.772),-1)
        shackle((s*.87,3.319,.739),1)
        # curved doubled tow rope with crimp ferrules and a spiral strand
        path=[]
        for i in range(19):
            t=i/18
            # Climb over the bow lip, then drape down onto the ERA rack.
            y=-3.439+1.43*t
            z=.86+(y+3.38)*.52/1.88 + .159-.18*math.exp(-18*t)-.014*sin(pi*t)
            path.append(V((s*(.848-.534*t+.068*sin(pi*t)),y,z)))
        pipe(path,.024,S,6)
        pipe([p+V((.019*cos(i*2.5),0,.019*sin(i*2.5))) for i,p in enumerate(path)],.008,'rim',4)
        for a,b in [(0,2),(16,18)]: rod(path[a],path[b],.033,'rim')
        plate(path[-1]-Z*.042,(.126,.089,.088),A,.014,axes=(u,v,n))
        # Drums with rolled seams, pressed steel ends and hold-down bands.
        c=V((s*.743,3.553,1.12))
        lathe(c,X,[(-.501,.229),(-.48,.265),(.48,.265),(.501,.229)],A,20)
        for a in (-.463,-.249,.249,.463):
            rod(c+X*(a-.014),c+X*(a+.014),.276,A,14)
        for a in (-.354,.354):
            rod(c+X*(a-.029),c+X*(a+.029),.279,S,14)
            beam(c+X*a+V((0,-.327,-.404)),c+X*a+V((0,.173,-.246)),.087,.062,M)
        for d in (-1,1):
            rod(c+X*d*.498,c+X*d*.508,.189,A,14)
        pipe([c+V((-s*.24,0,.254)),c+V((-s*.24,0,.325)),c+V((-s*.446,-.18,.32)),
              c+V((-s*.474,-.32,.308))],.023,S)
        rod((s*1.14,3.546,.659),(s*1.22,3.546,.659),.113,S,12)
    rod((-1.539,3.546,.659),(1.539,3.546,.659),.106,'log',12,.092)
    plate((-1.709,2.459,1.222),(.89,.239,.097),S,.039,.012,side(-1))
    for j in range(7):
        plate((-1.765,2.11+j*.115,1.221),(.038,.041,.183),M)
    # Driver's vision recess, low hood and splash deflector.
    plate((0,-1.858,1.298),(.459,.821,.055),S,.078,axes=(u,v,n))
    plate((0,-1.712,1.373),(.471,.42,.113),A,.071,.023,(u,v,n))
    scope((0,-1.799,1.429),0,.262)
    for s in (-1,1):
        beam((0,-3.218,.925),(s*1.113,-2.849,1.031),.04,.056,A)
    group('Hull_ERA_Skirts')
    for s in (-1,1):
        for j in range(6):
            y=-2.548+j*1.023
            h=.657 if j!=5 else .56
            # Stepped flexible lower apron, vertical panel returns and hinge.
            silhouette=[(-.50,1.303),(.498,1.303),(.486,1.304-h),
                        (.086,1.29-h),(-.065,1.312-h),(-.47,1.32-h)]
            loft([[(s*x,y+dy,z) for dy,z in silhouette] for x in (1.662,1.713)],M)
            plate((s*1.722,y,1.056),(.991,.491,.058),M,.032,.012,side(s))
            rod((s*1.732,y-.427,1.326),(s*1.732,y+.427,1.326),.031,S,6)
            for a in (-.378,.378):
                stud((s*1.754,y+a,1.236),s*X,.027)
                plate((s*1.738,y+a,1.319),(.151,.092,.08),A,.012,axes=side(s))
            if j<4:
                for a in [-.244,.244]:
                    plate((s*1.756,y+a,1.057),(.471,.439,.073),M,.037,.015,side(s))
                    for b in [-.177,.177]:
                        stud((s*1.792,y+a+b,1.217),s*X,.015,S)
                    if j==2:
                        badge((s*1.795,y+a,1.054),s*Y,Z,.398,.383,'iff' if a<0 else 'stripe',s>0)
            if j==4: badge((s*1.753,y,1.05),s*Y,Z,.384,.425,'stripe')
        for i in range(3):
            for j in range(3):
                t=.389+i*.487+.084*j
                center=V((s*(.387+j*.336),-3.38,.86))+v*t+n*.065
                a=-s*.19
                axes=(u*cos(a)+v*sin(a),v*cos(a)-u*sin(a),n)
                plate(center,(.317,.443,.103),A,.021,.011,axes)
                for side_x in (-1,1): stud(center+axes[0]*.109*side_x+axes[1]*.145+n*.052,n,.014,S)

def port(c,d,r):
    c=V(c)
    lathe(c,d,[(-.017,r),(.022,r),(.031,.84*r),(.031,.68*r),
               (.052,.51*r),(.056,.33*r),(.043,.29*r)],[M,A,S,A,S,'tyre'],12)
    hinge=d.cross(Z).normalized()*.061
    rod(c+Z*r*.73+d*.033-hinge,c+Z*r*.73+d*.033+hinge,.019,S,6)

def ifv_body():
    group('Hull_Details')
    angle=atan2(.48,1.82)
    u,v,n=slope(angle)
    # Pressed wave breaker. Two formed rails and the intervening webs
    # leave real drain slots between the stamped ribs.
    trim=slope(.346)
    c=V((0,-3.149,.978))
    for offset,w in [(-.068,.337),(.202,.069)]:
        plate(c+trim[1]*offset,(2.611,w,.064),M,.019,.011,trim)
    for j in range(-7,8):
        x=j*.165
        plate(c+X*x+trim[1]*.134,(.112,.068,.062),M,axes=trim)
        plate(c+X*x+trim[2]*.042,(.053,.406,.039),M,.014,axes=trim)
    for s in (-1,1):
        plate(c+X*(s*1.257)+trim[1]*.134,(.096,.068,.062),M,axes=trim)
    for s in (-1,1):
        rod((s*.894,-3.324,.945),(s*1.22,-3.324,.945),.041,S)
        beam((s*.959,-3.046,1.06),(s*.959,-2.795,1.079),.065,.064,S)
        shackle((s*.887,-3.143,.761),-1)
        plate((s*1.216,-2.733,1.059),(.229,.214,.095),M,.031,.012)
        lamp((s*1.216,-2.733,1.158))
        tail((s*1.291,3.309,1.152))
    grill((-.64,-2.284,1.193),.97,1.121,14,angle)
    grill((-.735,-1.388,1.395),.895,.464,6,.143)
    for i in range(4):
        x=.12+.263*i
        plate((x,-2.658,1.08),(.066,.621,.044),A,.021,.008,(u,v,n))
    for x,y,z,r in [(.663,-1.841,1.292,.352),(.808,-1.022,1.43,.278)]:
        lathe((x,y,z-.095),Z,[(0,r),(.163,r*.994),(.179,r*.932)],A,16)
        hatch((x,y,z+.078),r*.923)
    plate((-1.411,-1.825,1.245),(.254,1.126,.238),M,.079,.041)
    for i in range(8):
        plate((-1.547,-2.231+i*.117,1.251),(.035,.058,.141),S,axes=slope(.32))
    for s in [-1,1]:
        # Cant the gun ports with the sloping troop-cell sides.
        d=(X*s+Z*.33).normalized()
        for y in [1.051,1.889,2.718]:
            port((s*1.386,y,1.201),d,.131)
            scope((s*1.182,y,1.506),s*pi/2,.208)
            plate((s*1.139,y,1.47),(.274,.346,.057),A,.032,.01)
        plate((s*.606,2.219,1.469),(.874,1.672,.054),A,.08,.013)
        for y in (1.676,2.745):
            rod((s*.982,y-.109,1.506),(s*.982,y+.109,1.506),.031,S)
        pipe([(s*.48+dx,2.949,1.49+dz) for dx,dz in [(-.081,0),(-.081,.069),(.081,.069),(.081,0)]],.014,S)
        # Formed full-length mudguard and flexible terminal flaps.
        plate((s*1.303,.014,.983),(.491,6.44,.113),M,.072,.019)
        for z in (.958,1.016):
            rod((s*1.547,-3.053,z),(s*1.547,3.075,z),.019,A,6)
        for end in (-1,1):
            loft([[(x,y*end,z) for x,z in [(s*1.093,h),(s*1.517,h),(s*1.517,h-.04),(s*1.093,h-.04)]]
                  for y,h in [(3.097,1.018),(3.248,.909),(3.293,.63)]],'tyre')
        for j in range(7):
            y=-2.604+j*.863
            plate((s*1.504,y,.837),(.838,.342,.092),M,.045,.017,side(s))
            for z in [.721,.943]:
                for dy in [-.347,.347]: stud((s*1.55,y+dy,z),s*X,.017,S)
            if j in (2,3,5):
                badge((s*1.552,y,.839),s*Y,Z,.346,.309,'iff' if j==2 else 'stripe',s>0)
        plate((s*1.387,.21,1.193),(.276,1.078,.287),M,.053,.017)
        for y in (-.13,.56):
            plate((s*1.399,y,1.341),(.26,.048,.021),S)
            plate((s*1.527,y,1.268),(.026,.057,.137),S)
            stud((s*1.539,y,1.246),s*X,.017)
        # Fuel-cell troop doors: rounded superelliptic pressings and recessed gasket.
        center=V((s*.501,3.31,.966))
        for depth,rx,rz,k in [(0,.497,.454,S),(.023,.468,.432,M)]:
            rows=[]
            for off,scale in [(-.023,1),(.031,1),(.085,.94),(.15,.76),(.182,.46)]:
                if k==S and off>.031: break
                rows.append([center+Y*(depth+off)+X*p.x+Z*p.y for p in ellipse((0,0,0),rx*scale,rz*scale,20,.52)])
            loft(rows,k,True)
        for z in (.704,1.194):
            rod((s*.964,3.383,z-.103),(s*.964,3.383,z+.103),.043,S)
            plate((s*.904,3.418,z),(.232,.098,.106),M,.022)
        edge=[(-.425,-.137),(.425,-.137),(.425,.11),(.402,.14)]
        for j in range(2,-3,-1):
            x=j*.147
            edge.extend([(x+.041,.14),(x+.036,.065),(x-.036,.065),(x-.041,.14)])
        edge.extend([(-.402,.14),(-.425,.11)])
        loft([[(s*.502+x,3.401+y,z) for x,y in edge] for z in (.446,.506)],S)
        shackle((s*1.025,3.293,.649),1)
    port((.531,3.497,1.124),Y,.112)
    rod((0,3.334,.961),(0,3.475,.961),.055,S)
    rod((-.179,3.478,.886),(.179,3.478,1.036),.026,'rim')
    # Pioneer shovel and pry bar, retained on the roof between the rear hatches.
    rod((-.083,1.459,1.524),(-.083,2.546,1.524),.026,'log')
    plate((-.083,2.661,1.532),(.198,.341,.038),S,.062,.008)
    rod((.092,1.493,1.517),(.092,2.948,1.517),.019,S)
    for y in (1.651,2.44): plate((0,y,1.553),(.302,.058,.038),A)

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

def sights(thermal,citv):
    c=V(thermal)
    plate(c,(.35,.324,.289),A,.032,.021)
    plate(c-Y*.166,(.281,.022,.213),'tyre',.008)
    plate(c-Y*.18,(.237,.012,.162),O,.005)
    for s in (-1,1):
        a=s*.472
        plate(c+V((s*.173,-.232,0)),(.027,.148,.203),A,.007,axes=(X*cos(a)+Y*sin(a),Y*cos(a)-X*sin(a),Z))
    plate(c+Z*.15-Y*.025,(.396,.391,.036),A,.022)
    c=V(citv)
    lathe(c,Z,[(0,.147),(.063,.147),(.073,.101),(.199,.094),(.222,.135),(.39,.135),(.409,.118)],
          [A,S,S,A,A,A],12)
    plate(c+V((0,-.128,.309)),(.185,.048,.146),S,.013)
    plate(c+V((0,-.155,.309)),(.154,.013,.104),O,.006)

def kord(c):
    c=V(c)
    lathe(c,Z,[(0,.081),(.058,.079),(.072,.044),(.214,.033)],S,8)
    p=c+Z*.235
    plate(p,(.113,.505,.116),S,.018,.009)
    plate(p+Z*.064,(.094,.359,.029),S,.009)
    for s in (-1,1):
        pipe([p+V((s*.074,y,z)) for y,z in [(-.185,0),(-.087,-.121),(.044,-.143),(.128,-.092),(.142,0)]],.019,A,5)
        rod(p+V((s*.079,.254,-.086)),p+V((s*.079,.254,.036)),.018,'tyre',6)
    rod(p+V((-.094,.253,0)),p+V((.094,.253,0)),.017,S,6)
    lathe(p,-Y,[(.235,.041),(.528,.038),(.543,.024),(.975,.019),(.989,.032),(1.067,.038)],S,10)
    for i in range(6):
        rod(p-Y*(.273+i*.042),p-Y*(.288+i*.042),.043,'tyre',6)
    plate(p+V((-.165,-.033,-.065)),(.201,.261,.224),A,.019,.01)
    plate(p+V((-.165,-.033,.053)),(.216,.279,.027),S,.014)
    for i in range(5):
        rod(p+V((-.079,-.111+.026*i,.01)),p+V((-.155,-.111+.026*i,.01)),.011,'gold',5)

def hose(c,profile,k,n=16):
    # Forward barrel turning with individual materials on the sleeve sections.
    lathe(c,-Y,profile,k,n)

def cannon():
    group('Cannon_125mm')
    c=V((0,0,1.851))
    # Soft canvas boot with an irregular, drooping cross section.
    rows=[]
    for j,(y,r) in enumerate([(1.103,.337),(1.348,.318),(1.428,.254),(1.492,.269),(1.572,.201),
                              (1.654,.222),(1.747,.141),(1.803,.149),(1.869,.115)]):
        rows.append([c-Y*y+V((1.153*cos(t),0,sin(t)))*r*(1+.044*sin(5*t+j))-
                     Z*.031*sin(j*pi/8) for t in [i*TAU/16 for i in range(16)]])
    loft(rows,A,True)
    hose(c,[(1.8,.122),(2.463,.107),(2.55,.094),(3.23,.091),(4.33,.089),(5.308,.076),
            (5.433,.081),(5.584,.076),(5.65,.071),(5.65,.058),(5.48,.056)],
            [A,S,A,A,A,S,A,S,'rim','tyre'],20)
    hose(c+Z*.042,[(2.523,.109),(2.581,.153),(3.128,.153),(3.206,.105)],A,18)
    for y,r in [(1.87,.129),(2.418,.119),(2.64,.159),(3.079,.159),(3.284,.104),
                (4.297,.101),(4.383,.099),(5.326,.089),(5.538,.087)]:
        rod(c-Y*y,c-Y*(y+.041),r,S,12)
        plate(c-Y*(y+.021)+Z*r,(.052,.037,.022),'rim')
    plate((0,-5.519,1.973),(.069,.137,.102),S,.017)
    rod((0,-5.594,2.02),(0,-5.437,2.02),.043,A,8)
    rod((0,-5.433,2.02),(0,-5.429,2.02),.03,O,8)
    rod((.339,-1.082,1.879),(.339,-1.609,1.879),.053,S)
    rod((.339,-1.611,1.879),(.339,-1.642,1.879),.032,'tyre')

def tank_turret():
    group('Turret_Dome')
    rows=[]
    for z,rx,ry,cy,shape in [(1.42,1.018,1.059,-.15,.94),(1.492,1.181,1.314,-.061,.84),
           (1.671,1.294,1.359,-.014,.82),(1.865,1.266,1.342,.002,.79),
           (2.065,1.122,1.228,.029,.78),(2.193,.939,1.035,.053,.83),(2.221,.819,.927,.056,.87)]:
        rows.append(ellipse((0,cy,z),rx,ry,32,shape))
    loft(rows,A,True)
    plate((0,1.252,1.856),(2.095,.934,.528),A,.157,.057)
    plate((0,1.285,2.125),(2.117,.881,.049),A,.116)
    badge((0,1.32,2.153),X,Y,.693,.692,'iff')
    # Welded standoff basket and vertical return braces.
    for z in (1.62,1.79,1.971):
        pipe([(x,y,z) for x,y in [(-1.1,1.015),(-1.202,1.685),(-1.035,1.939),
                (1.035,1.939),(1.202,1.685),(1.1,1.015)]],.018,A,5)
    for x in (-.984,-.518,0,.518,.984):
        pipe([(x,1.601,1.596),(x,1.944,1.607),(x,1.944,2.012)],.017,S,5)
    for s in (-1,1):
        plate((s*1.167,.697,1.829),(.723,.429,.252),A,.046,.022,side(s))
        badge((s*1.296,.697,1.829),s*Y,Z,.389,.384,'stripe',s>0)
        badge((s*.515,1.722,1.879),-X,Z,.368,.369,'stripe')
    group('Turret_ERA')
    for s in (-1,1):
        # Six wedge modules follow the tangent of each swept-back cheek.
        for j in range(6):
            a=.255+.231*j
            direction=V((s*sin(a),-cos(a),0))
            tangent=V((s*cos(a),sin(a),0))
            c=V((0,-.058,1.828))+direction*1.258
            section=[(-.116,-.236),(.253,-.148),(.367,-.04),(.178,.155),(-.122,.31),(-.213,.249)]
            loft([[c+tangent*t*(1+depth/1.258)+direction*depth+Z*z for depth,z in section]
                  for t in (-.138,.138)],A)
            if j==3:
                edge=(Z*.195-direction*.189).normalized()
                badge(c+direction*.276+Z*.059,tangent,edge,.284,.251,'iff',True)
            beam(c-Z*.221,c+direction*.226-Z*.193,.071,.057,S)
            for t in [-.093,.093]:
                stud(c+tangent*t+direction*.059+Z*.215,(direction*.48+Z*.88),.019,S)
        for j in range(3):
            for i in range(2):
                plate((s*(.292+j*.233),-.839+i*.292+.063*j,2.209+.024*i-.009*j),
                      (.217,.271,.085),A,.023,axes=slope(.12))
    cannon()
    group('Turret_Weapons_Optics')
    for s in (-1,1):
        smoke(s,(s*1.273,-.074,1.936),6)
        antenna((s*.914,1.507,2.137),1.486+.143*s)
    hatch((-.476,.239,2.214),.359,7)
    hatch((.417,.289,2.212),.321,3)
    sights((.551,-.553,2.381),(-.794,.664,2.143))
    kord((-.59,-.123,2.283))

def autocannon():
    group('Autocannon_30mm')
    c=V((0,0,1.837))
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

def missile():
    group('ATGM_Launcher')
    center=V((-.738,-.09,2.287))
    line=V((0,-cos(.092),sin(.092)))
    lathe(center,line,[(-.827,.098),(-.787,.135),(-.753,.106),(-.653,.117),
         (.675,.117),(.699,.132),(.75,.132),(.789,.121),(.813,.093),(.834,.046)],
         [S,S,A,A,S,A,A,A,A],20)
    rod(center-line*.831,center-line*.835,.077,'tyre',16)
    for j in range(12):
        a=j*pi/6
        off=(X*cos(a)+line.cross(X)*sin(a))*.116
        rod(center+off-line*.627,center+off+line*.646,.008,A,5)
    for t in (-.666,-.416,.09,.485,.661):
        rod(center+line*t,center+line*(t+.037),.128,S,16)
    plate(center+V((0,-.009,-.139)),(.215,1.467,.074),A,.021,.014,slope(-.092))
    rod((-.946,-.123,2.097),(-.55,-.123,2.097),.075,S,12)
    for s in (-1,1):
        x=-.738+.123*s
        beam((x,.287,1.973),(x,-.123,2.112),.081,.061,A)
        beam((x,-.313,1.969),(x,-.123,2.112),.087,.058,A)
    rod((-.738,-.207,2.056),(-.738,-.631,2.184),.034,'rim')
    rod((-.738,-.207,2.056),(-.738,-.444,2.121),.053,S)
    plate((-.759,-.036,2.03),(.334,.697,.096),A,.043,.014)

def ifv_turret():
    group('Turret_Cone')
    lathe((0,-.05,1.46),Z,[(0,.774),(.076,.923),(.139,.927),(.471,.741),
                            (.535,.68),(.556,.613)],A,32)
    plate((0,.802,1.794),(1.242,.584,.382),A,.096,.036)
    plate((0,.802,1.993),(1.205,.552,.043),A,.083)
    badge((0,.807,2.017),X,Y,.474,.459)
    badge((0,1.097,1.798),-X,Z,.437,.332,'stripe')
    for s in (-1,1):
        for j in range(5):
            a=.543+j*.399
            d=V((s*sin(a),-cos(a),0))
            u=V((cos(a),s*sin(a),0))
            n=(d+Z*.499).normalized()
            v=n.cross(u)
            c=V((0,-.05,1.754))+d*.847
            plate(c,(.321,.396,.119),A,.028,.014,(u,v,n))
            for sign in (-1,1):
                stud(c+u*.113*sign+v*.143+n*.06,n,.017,S)
            if j in (3,4): badge(c+n*.061,u,v,.295,.332,'iff' if j==3 else 'stripe',s>0)
        pipe([(s*.573,.748,1.72),(s*.741,.927,1.72),(s*.721,1.149,1.72),
              (s*.422,1.149,1.72),(s*.422,1.066,1.72)],.019,A)
    autocannon()
    missile()
    group('Turret_Optics_Smoke')
    for s in (-1,1):
        hatch((s*.301,.083,2.012),.261,5)
        smoke(s,(s*.761,-.503,1.793),3)
        antenna((s*.467,.951,2.009),1.222+.115*s)
    sights((.347,-.516,2.104),(.485,.53,1.989))

def build(vehicle,mat):
    global groups
    groups=[]
    tank=vehicle=='tank'
    turret=bpy.data.objects.new('Turret',None)
    turret.location=(0,-.15,1.42) if tank else (0,-.05,1.46)
    bpy.context.collection.objects.link(turret)
    running(tank)
    hull(tank)
    if tank: tank_body()
    else: ifv_body()
    split=len(groups)
    if tank: tank_turret()
    else: ifv_turret()
    objects=[g.finish(turret if i>=split else None,mat) for i,g in enumerate(groups)]
    bpy.context.view_layer.update()
    return [turret]+objects

def inspect_glb(path):
    # Check the binary delivered to the viewer, including the actual accessors,
    # node hierarchy and embedded texture bindings after Blender's conversions.
    blob=path.read_bytes()
    magic,version,length,jslen,kind=struct.unpack_from('<4s4I',blob)
    assert magic==b'glTF' and version==2 and length==len(blob) and kind==0x4e4f534a
    doc=json.loads(blob[20:20+jslen])
    buf=memoryview(blob)[28+jslen:]
    def view(idx):
        v=doc['bufferViews'][idx]
        start=v.get('byteOffset',0)
        return buf[start:start+v['byteLength']]
    def accessor(index):
        a=doc['accessors'][index]
        dim={'VEC3':3,'VEC2':2,'VEC4':4,'SCALAR':1}[a['type']]
        dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']]
        return np.frombuffer(view(a['bufferView']),dtype,count=a['count']*dim,
                             offset=a.get('byteOffset',0)).reshape(-1,dim)
    assert len(doc['images'])==3
    m=doc['materials'][0]
    p=m['pbrMetallicRoughness']
    maps=[p['baseColorTexture'],p['metallicRoughnessTexture'],m['normalTexture']]
    assert len({doc['textures'][item['index']]['source'] for item in maps})==3
    for item,suffix in zip(maps,('BaseColor','MetallicRoughness','Normal')):
        img=doc['images'][doc['textures'][item['index']]['source']]
        assert img['name'].endswith(suffix)
        assert img['mimeType']=='image/png'
        with Image.open(io.BytesIO(view(img['bufferView']))) as png:
            assert png.size==(1024,1024)
            png.load()
            if suffix=='MetallicRoughness':
                # Sample gunmetal to verify green roughness and blue metalness.
                assert np.allclose(png.getpixel((810,605))[1:3],(.36*255,.82*255),atol=12)
            if suffix=='Normal':
                normals=np.asarray(png,dtype='f')[:,:,:3]/127.5-1
                assert np.allclose(np.linalg.norm(normals,axis=2),1,atol=.008)
    nodes=doc['nodes']
    pivot,=[node for node in nodes if node['name']=='Turret']
    target=(0,1.42,.15) if path.stem.startswith('tank') else (0,1.46,.05)
    assert np.allclose(pivot['translation'],target) and 'mesh' not in pivot
    assert nodes.index(pivot) in doc['scenes'][doc.get('scene',0)]['nodes']
    lo,hi=np.full(3,np.inf),np.full(3,-np.inf)
    vertices=tris=0
    for i,node in enumerate(nodes):
        assert 'matrix' not in node and np.allclose(node.get('rotation',[0,0,0,1]),[0,0,0,1])
        assert np.allclose(node.get('scale',[1]*3),1)
        if node is pivot: continue
        rotating=i in pivot['children']
        assert rotating==node['name'].startswith(('Turret_','Cannon_','Autocannon_','ATGM_'))
        for prim in doc['meshes'][node['mesh']]['primitives']:
            attrs=prim['attributes']
            points=accessor(attrs['POSITION'])+np.array(node.get('translation',[0]*3))
            if rotating: points+=pivot['translation']
            uv=accessor(attrs['TEXCOORD_0'])
            assert np.isfinite(uv).all() and uv.min()>=0 and uv.max()<=1
            assert np.isfinite(accessor(attrs['TANGENT'])).all()
            indices=accessor(prim['indices']).ravel()
            count=len(indices)
            faces=indices.reshape(-1,3)
            a,b,c=uv[faces].transpose(1,0,2)
            determinant=(b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(c[:,0]-a[:,0])*(b[:,1]-a[:,1])
            assert (np.abs(determinant)>1.e-12).all(),node['name']
            # A triangle must fit entirely in one of the four regions or
            # service sub-tiles. The glTF exporter flips the atlas V axis.
            px=uv[:,0]*1024
            py=(1-uv[:,1])*1024
            valid=np.zeros(len(faces),dtype=bool)
            for x,y,u,v in sample.values():
                inside=(px>=x)&(px<=u)&(py>=y)&(py<=v)
                valid |= inside[faces].all(axis=1)
            assert valid.all(),node['name']
            assert count%3==0 and prim.get('mode',4)==4
            tris+=count//3
            vertices+=len(points)
            lo=np.minimum(lo,points.min(axis=0))
            hi=np.maximum(hi,points.max(axis=0))
            if node['name']=='Tracks': assert abs(points[:,1].min())<=.005
    print(f'{path.name}  {tris:,} triangles  {vertices:,} vertices  {length:,} bytes\n'
          f'  glTF bounds {lo.round(6)} to {hi.round(6)}  Turret {target}\n'
          f'  Blender bounds {np.array([lo[0],-hi[2],lo[1]]).round(6)} to '
          f'{np.array([hi[0],-lo[2],hi[1]]).round(6)}',flush=True)
    assert 18000<=tris<=35000 and length>500000 and -.005<=lo[1]<=.005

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
    for obj in objects: obj.hide_render=False
    # Fit the actual projected silhouette, allowing headroom for both aerial tips.
    view=V((-10,-9.3,6.6) if 'orelia' in name else (10,-9,5.55)).normalized()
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
    bpy.ops.render.render(write_still=True)
    with Image.open(path) as im: assert im.size==(800,600)
    for obj in objects: obj.hide_render=True

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials={f:atlas(f) for f in ('orelia','severia')}
    batches={}
    for vehicle in ('tank','ifv'):
        objects=build(vehicle,materials['orelia'])
        batches[vehicle]=objects
        for faction,material in materials.items():
            for obj in objects:
                if obj.type=='MESH': obj.data.materials[0]=material
            path=OUT/f'{vehicle}_{faction}.glb'
            bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
                export_apply=True,export_tangents=True,export_image_format='AUTO',export_cameras=False,
                export_animations=False,export_lights=False)
        # Unlink the batch so it cannot enter the subsequent export. Keep its geometry for studio shots.
        for obj in objects:
            bpy.context.collection.objects.unlink(obj)
            obj.name=vehicle+'_'+obj.name
            if obj.type=='MESH': obj.data.name=obj.name
    for vehicle in batches:
        for faction in materials: inspect_glb(OUT/f'{vehicle}_{faction}.glb')
    cam=studio()
    for vehicle,objects in batches.items():
        for obj in objects: bpy.context.collection.objects.link(obj)
        bpy.context.view_layer.update()
        for faction,mat in materials.items():
            for obj in objects:
                if obj.type=='MESH': obj.data.materials[0]=mat
            render(vehicle+'_'+faction,objects,cam)
    print('Verified four armour GLBs and four studio previews.',flush=True)

# ENTRY
if __name__=='__main__':
    main()
