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
from mathutils.bvhtree import BVHTree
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
tiles = {'wear':(21,1005,747,1024), 'canvas':(21,258,747,276), A:(21,277,747,1003), M:(21,21,747,256),
         'iff':(779,770,1003,1002), 'stripe':(779,533,1003,765),
         S:(779,266,891,491), T:(892,266,1003,491),
         G:(779,21,891,261), O:(892,21,1003,261), 'soot':(779,495,1003,529),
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
    pal = [rgb(c) for c in (['565e42','6a684a','454334','4c553d'] if olive else
                            ['364639','262f2c','435342','2c3935'])]
    def field(pitch):
        n = math.ceil(1024/pitch)
        grid = rng.standard_normal((n,n), dtype=np.float32)
        return np.asarray(Image.fromarray(grid).resize((1024,1024),
            Image.Resampling.BICUBIC))
    def mask_lines(lines):
        im = Image.new('L', (1024,1024))
        pen = ImageDraw.Draw(im)
        for x,y,dx,dy,w in lines:
            pen.line((x,y,x+dx,y+dy),fill=255,width=w)
        return np.asarray(im,dtype=np.float32)/255
    v,u = np.mgrid[:1024,:1024].astype(np.float32)
    grain, fine, mottling, cloud = (field(k) for k in (1,3,12,43))
    # At 91 px/m the dominant paint islands span about a metre.
    def pattern():
        return field(107)+.27*field(46)+.085*field(17)+.026*field(6)
    p,q = pattern(),pattern()
    color = np.array(pal)[np.where(p>.64,1,np.where(p<-.72,2,np.where(q>.35,3,0)))]
    rough = .76+.009*grain+.025*mottling
    metal = np.full_like(u,.095)
    height = .008*grain+.014*fine+.009*mottling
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
    paint(seams*.86, rgb('120f0c'),.85,.11,-.32)
    paint(edge*(.26+.14*np.sin((u+v)*1.8)),rgb('777469'),.46,.53,.41)
    bolts=((np.mod(u,89)-6)**2+(np.mod(v,116)-9)**2)<6
    paint(bolts*.7,rgb('807e70'),.49,.56,.42)
    streaks = mask_lines([(int(x),int(y),int(rng.integers(-3,4)), -int(rng.integers(7,89)),
                   int(rng.integers(1,5))) for x,y in rng.integers(10,1014,(620,2))])
    paint(streaks*(.17+.035*fine+.065*cloud),rgb('18150f'),.53)
    # Broken paint along the raised seam lips, with a thin oil wash below.
    chips=np.clip(.26+.48*fine+.35*grain+.21*mottling,0,1)
    paint(rect(A)*edge*chips,rgb('918978'),.46,.62,-.09)
    runs=sum(np.roll(streaks,i,axis=1) for i in range(-3,4))/7
    paint(rect(A)*runs*np.clip(.19+.09*mottling+.09*cloud,0,.4),rgb('211e17'),.43)
    # Soft deposits accumulate at the foot of a streak and along panel lines.
    deposits=np.roll(streaks,-2,axis=0)+np.roll(seams,-3,axis=0)
    paint(deposits*(.11+.04*mottling),rgb('302b1c'),.8,.1,.032)
    # Broken wet mud layer, its drier crust and ballistic splashes.
    rise = (v-21)/235
    mud = .46-rise+.18*cloud+.095*mottling+.09*fine+.037*grain
    dry = np.clip(8*mud+.45,0,1)
    clods = np.clip((fine+.51*grain+cloud*.4-1.55)*2.8,0,1)
    lower = rect(M)
    dust=np.clip(.94-rise+.09*mottling+.08*cloud+.035*grain,0,1)
    paint(lower*dust*.64,rgb('988367'),.91,.03,.026)
    paint(lower*np.maximum(dry*.83,clods*(1.5-rise)),
          rgb('716049')+(cloud*7+fine*5)[...,None],.92,.035,.15)
    paint(lower*clods,rgb('887457'),.92,.03,.31)
    damp=np.clip((mud-.22+.04*grain)*4.6,0,1)
    paint(lower*damp,rgb('382e22')+(mottling*5+fine*3)[...,None],.51+.08*fine,.04,.11)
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
                  for x,y in rng.integers(0,1024,(900,2))])
    paint((scuffs+.68*edge)*np.clip(.46+grain*.41,0,1),rgb('979589'),.33,.84,-.11)
    def tile(k, tone, r, m, h=0):
        idx=rect(k)
        color[idx]=rgb(tone)
        rough[idx]=r
        metal[idx]=m
        height[idx]=(.012*grain+.01*fine+h)[idx]
    tile(S,'373b3d',.41,.78)
    tile('rim','797970',.38,.79)
    grain_lines=np.sin(v*1.07+.45*mottling+.19*fine)
    tile('log','684d33',.86,.03,grain_lines*.18)
    paint(rect('log')*np.clip(.43+.49*grain_lines+.12*grain,0,1),rgb('392e23'),.9,.02)
    tile(T,'22211f',.86,.55)
    ribs = np.clip((np.cos(v*.49+.08*fine)-.1)*2.5,0,1)
    paint(rect(T)*ribs,rgb('4e4132'),.81,.15,-.35)
    tile('tyre','242320',.88,.015)
    tile(G,'1c1e1c',.72,.45)
    paint(rect(G)*(v%10<4),rgb('090c0c'),.8,.41,-.75)
    paint(rect(G)*(v%10==5),rgb('54534c'),.5,.56,.32)
    tile('soot','34352f',.62,.52)
    for k in (G,'soot'):
        x,_,a,_=tiles[k]
        plume=np.exp(-((u-(x+a)/2)/(.37*(a-x)))**2)
        paint(rect(k)*(.16+.63*plume+.09*mottling+.06*fine),rgb('0c0d0c'),.92,.06,.028)
    # Anti-reflective glass. Keep the sheen in the roughness map and suppress
    # the granular paint normals and albedo noise on the polished surface.
    tile(O,'152324',.235,.12)
    glass=rect(O)&(v>=128)
    sheen=np.exp(-((u+.65*v-1078)/19)**2)
    paint(glass*sheen,rgb('1b292b'),.175)
    height[glass]=0
    tile('red','b22215',.16,.19)
    tile('light','e7dbba',.13,.22)
    tile('gold','ab7742',.31,.65)
    tile('canvas','505239' if olive else '354036',.89,.02)
    tile('wear','69694e' if olive else '475447',.68,.25)
    paint(rect('wear')*np.clip((fine+.52*grain+.34*cloud-.69)*1.8,0,1),rgb('a19c88'),.36,.77,-.08)
    color += ((grain*2.1+fine*1.5+cloud*2.8+mottling*1.5)*(~glass))[...,None]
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
    # glTF reads this multiply as baseColorTexture * COLOR_0 in linear space.
    ao=nodes.new('ShaderNodeVertexColor')
    ao.layer_name='AO'
    mix=nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1
    link(tex[0],mix.inputs[1])
    link(ao.outputs['Color'],mix.inputs[2])
    link(mix.outputs[0],bs.inputs['Base Color'])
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

def bake_ao(objects):
    """Trace a cosine-weighted hemisphere against the complete assembled model."""
    bpy.context.view_layer.update()
    meshes=[obj for obj in objects if obj.type=='MESH']
    points,triangles=[],[]
    for obj in meshes:
        mesh=obj.data
        first=len(points)
        points.extend(obj.matrix_world@v.co for v in mesh.vertices)
        triangles.extend(tuple(first+i for i in t.vertices) for t in mesh.loop_triangles)
    tree=BVHTree.FromPolygons(points,triangles,all_triangles=True)
    samples=32
    rays=[]
    for i in range(samples):
        t=(i+.5)/samples
        a=i*2.39996323
        rays.append(V((sqrt(t)*cos(a),sqrt(t)*sin(a),sqrt(1-t))))
    first=0
    for obj in meshes:
        mesh=obj.data
        values=np.empty(len(mesh.vertices),dtype='f')
        cache=obj.name in ('Sandbag_Parapet','Pallets_Crates','Munitions_Cases_Cans','Camo_Netting')
        radius=.32 if cache else .65
        for i,vert in enumerate(mesh.vertices):
            p=points[first+i]
            normal=vert.normal
            rotation=Z.rotation_difference(normal)
            origin=p+normal*.003
            occlusion=0
            for ray in rays:
                dist=tree.ray_cast(origin,rotation@ray,radius)[3]
                if dist is not None:
                    occlusion+=(1-dist/radius)**2
            ground=max(0,1-p.z/(.17 if cache else .55))
            values[i]=(1-(.76 if cache else .66)*occlusion/samples)*(1-.23*ground)
        # Filter locally over the mesh, without bridging gaps or long panel edges.
        edges=np.empty(len(mesh.edges)*2,dtype=np.int32)
        mesh.edges.foreach_get('vertices',edges)
        a,b=edges.reshape(-1,2).T
        xyz=np.asarray(points[first:first+len(values)])
        weights=np.exp(-np.linalg.norm(xyz[a]-xyz[b],axis=1)/.1)
        def neighbors(data):
            return (np.bincount(a,weights*data[b],len(values))+
                    np.bincount(b,weights*data[a],len(values)))
        values=(values*3+neighbors(values))/(3+neighbors(np.ones_like(values)))
        colors=mesh.color_attributes.new(name='AO',type='FLOAT_COLOR',domain='POINT')
        rgba=np.ones((len(values),4),dtype='f')
        rgba[:,:3]=values[:,None]
        colors.data.foreach_set('color',rgba.ravel())
        first+=len(values)
        print('  AO',obj.name,values.min().round(3),values.mean().round(3),values.max().round(3),flush=True)

def check_ao(attrs,read):
    colors=read(attrs['COLOR_0'])
    assert len(colors)==len(read(attrs['POSITION']))
    assert np.array_equal(colors[:,0],colors[:,1]) and np.array_equal(colors[:,0],colors[:,2])
    peak=np.iinfo(colors.dtype).max if colors.dtype.kind=='u' else 1
    assert .17*peak<colors[:,0].min()<colors[:,0].max()<=peak
    if colors.shape[1]==4: assert (colors[:,3]==peak).all()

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
        if part.name in ('Hull_ERA_Skirts','Turret_ERA'):
            # Flush mounting faces are hidden against the backing plate.
            steps=[(-h/2,0),(h/2-t,0),(h/2,t)]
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
    plate(c+n*.022,(w-.045,h-.048,.008),'tyre',.016,axes=(u,v,n))
    plate(c+n*.026,(w-.072,h-.07,.007),G,.016,axes=(u,v,n))
    for j in range(count):
        t=(h-.1)*((j+.5)/count-.5)
        plate(c+v*t+n*.038,(w-.079,(h-.1)/count*.46,.024),'soot',axes=slope(angle+.31))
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
    lathe(c,-Y,[(.044,.061),(.061,.052),(.07,.026)],'light',12)
    for side_x in [-.1,.1]:
        q=c+X*side_x
        pipe([q-Z*.105,q-Y*.081+Z*.096,q-Y*.02+Z*.135,q+Y*.102+Z*.108],.013,S,6)
    for dy,dz in ((-.03,-.031),(-.062,.047),(-.046,.121)):
        rod(c-X*.106+Y*dy+Z*dz,c+X*.106+Y*dy+Z*dz,.011,S,6)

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
            for a in (-1,1): stud((s*.607+.226*(i-2),2.846+a*.31,1.486),Z,.018)
        rod((s*.607-.355,2.848,1.502),(s*.607+.355,2.848,1.502),.022,A,6)
        tail((s*1.481,3.266,1.21))
        lamp((s*1.369,-2.964,1.347))
        # Rolled fender edge and short welds across the pressed ribs.
        pipe([(s*1.727,y,z) for y,z in [(-3.39,.931),(-3.237,1.094),
              (-2.819,1.321),(-2.557,1.36)]],.014,'wear',6)
        for dy in (-2.64,-2.35,-2.06,-1.77):
            plate((s*1.432,dy,1.365),(.483,.043,.038),A,.008,.006)
            for x in (1.246,1.617): stud((s*x,dy,1.383),Z,.016,S)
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
            z=.868+(y+3.38)*.52/1.88 + .23-.275*math.exp(-26*t)-.015*sin(pi*t)
            path.append(V((s*(.848-.534*t+.068*sin(pi*t)),y,z)))
        pipe(path,.024,S,6)
        pipe([p+V((.019*cos(i*2.5),0,.019*sin(i*2.5))) for i,p in enumerate(path)],.008,'rim',4)
        for a,b in [(0,2),(16,18)]: rod(path[a],path[b],.033,'rim')
        plate(path[-1]-Z*.061,(.126,.089,.129),A,.014,axes=(u,v,n))
        # Spare cable loop on both rear fenders with keeper straps.
        for i in range(2):
            pts=[V((s*(1.424+(.132-.044*i)*cos(t)),2.199+(.855-.05*i)*sin(t),1.391))
                 for t in np.linspace(0,TAU,25)]
            pipe(pts,.018,S,6)
        for y in (1.734,2.609):
            plate((s*1.424,y,1.412),(.365,.063,.031),A,.012,.006)
            for x in (1.25,1.598):
                plate((s*x,y,1.38),(.031,.063,.058),S)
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
    # A tapered, slightly crooked timber caught in the two steel retainers.
    loft([[(x,3.546+r*cos(t),z+r*sin(t)) for t in np.arange(14)*TAU/14]
          for x,z,r in [(-1.539,.65,.105),(-1.18,.659,.105),(-.49,.671,.098),
                        (.26,.654,.101),(1.18,.659,.098),(1.539,.663,.094)]],'log',True)
    for s in (-1,1):
        rod((s*1.18,3.546,.669),(s*1.18,3.316,.811),.04,S)
        rod((s*1.535,3.546,.657),(s*1.548,3.546,.657),.078,'log',12)
    plate((-1.709,2.459,1.222),(.89,.239,.097),S,.039,.012,side(-1))
    for j in range(7):
        plate((-1.765,2.11+j*.115,1.221),(.038,.041,.183),M)
    # Driver's vision recess, low hood and splash deflector.
    plate((0,-1.858,1.298),(.459,.821,.055),S,.078,axes=(u,v,n))
    plate((0,-1.712,1.373),(.471,.42,.113),A,.071,.023,(u,v,n))
    scope((0,-1.799,1.429),0,.262)
    for s in (-1,1):
        beam((0,-3.329,.968),(s*1.113,-3.098,1.04),.056,.093,A)
        for j in range(4):
            beam((s*(.116+.265*j),-3.306+.055*j,.968+.017*j),
                 (s*(.116+.265*j),-3.194+.055*j,.924+.017*j),.047,.047,S)
    group('Hull_ERA_Skirts')
    for s in (-1,1):
        for j in range(6):
            y=-2.548+j*1.023
            h=.657 if j!=5 else .56
            # Stepped flexible lower apron, vertical panel returns and hinge.
            silhouette=[(-.50,1.303),(.498,1.303),(.486,1.304-h),
                        (.086,1.29-h),(-.065,1.312-h),(-.47,1.32-h)]
            loft([[(s*x,y+dy,z) for dy,z in silhouette] for x in (1.662,1.713)],M)
            plate((s*1.722,y,1.056),(.991,.491,.058),S if j<4 else M,.032,.012,side(s))
            rod((s*1.732,y-.427,1.326),(s*1.732,y+.427,1.326),.031,S,6)
            rod((s*1.749,y-.416,.816),(s*1.749,y+.416,.816),.012,M,5)
            for a in (-.378,.378):
                stud((s*1.75,y+a,1.236),s*X,.027)
                plate((s*1.738,y+a,1.319),(.151,.092,.08),A,.012,axes=side(s))
            if j<4:
                for col in (-1,0,1):
                    center=V((s*1.788,y+col*.322,1.055))
                    for row in (-1,1):
                        q=center+Z*row*.113
                        plate(q,(.302,.208,.096),A if row>0 else M,.009,.012,side(s))
                        stud(q+Z*.059+s*X*.047-Y*.093,s*X,.019,S)
            if j==4: badge((s*1.753,y,1.05),s*Y,Z,.446,.409,'iff')
        # Three stepped glacis courses on a dark continuous mounting rail.
        for i in range(3):
            center=V((s*.632,-3.38,.868))+v*(.499+i*.451)+n*(.043+i*.009)
            plate(center,(1.036,.449,.041),S,.009,axes=(u,v,n))
            seam=center-v*.219+n*.023
            rod(seam-u*.497,seam+u*.497,.011,'wear',5)
            for j in range(4):
                q=center+X*s*(j-1.5)*.258+n*.061
                plate(q,(.241,.428,.094),A,.009,.012,(u,v,n))
                for a in (-1,1):
                    stud(q+(u*s*.073+v*.154)*a+n*.046,n,.018,S)

def port(c,d,r):
    c=V(c)
    lathe(c,d,[(-.017,r),(.022,r),(.031,.84*r),(.031,.68*r),
               (.052,.51*r),(.056,.33*r),(.043,.29*r)],[M,A,S,A,S,'tyre'],12)
    hinge=d.cross(Z).normalized()*.061
    q=c+(Z-d*d.z).normalized()*r*.73+d*.028
    rod(q-hinge,q+hinge,.019,S,6)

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
        # Recessed hatch seal, welded coaming and split hinge straps.
        plate((s*.606,2.219,1.461),(.906,1.703,.021),S,.087)
        plate((s*.606,2.219,1.478),(.874,1.672,.054),A,.08,.013)
        for x in (.192,1.017):
            rod((s*x,1.493,1.504),(s*x,2.944,1.504),.009,'wear',5)
        for y in (1.676,2.745):
            rod((s*.982,y-.109,1.515),(s*.982,y+.109,1.515),.031,S)
            for a in (-1,1):
                q=V((s*.922,y+a*.066,1.519))
                plate(q,(.155,.063,.033),A,.009,.005)
                stud(q-X*s*.041+Z*.016,Z,.015,S)
        for y in (.702,1.489,2.293):
            # Welded loops between the vision blocks on the roof shoulder.
            q=V((s*1.171,y,1.46))
            pipe([q+Y*dy+Z*dz for dy,dz in [(-.085,-.007),(-.071,.062),
                  (.071,.062),(.085,-.007)]],.012,S)
        rod((s*1.239,-.801,1.459),(s*1.239,2.895,1.459),.011,'wear',6)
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
        plate((s*1.387,.21,1.337),(.286,1.087,.029),A,.042,.007)
        for y in (-.13,.56):
            plate((s*1.399,y,1.358),(.26,.048,.021),S)
            plate((s*1.527,y,1.276),(.026,.057,.157),S)
            stud((s*1.539,y,1.246),s*X,.017)
            q=V((s*1.463,y,1.36))
            pipe([q+Y*dy+Z*dz for dy,dz in [(-.073,-.014),(-.066,.039),
                  (.066,.039),(.073,-.014)]],.01,S)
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
    for y in (1.651,2.44):
        plate((0,y,1.553),(.302,.058,.038),A)
        for x in (-.139,.139):
            plate((x,y,1.499),(.024,.058,.086),S)

def antenna(c,height):
    c=V(c)
    lathe(c,Z,[(0,.052),(.058,.048),(.063,.028),(.144,.028),(.186,.016)],S,8)
    rod(c+Z*.168,c+Z*height+Y*.076,.009,S,6,.0035)
    for z in (.083,.112): rod(c+Z*z,c+Z*(z+.012),.032,'rim',6)

def smoke(s,origin,count,plate=plate,lathe=lathe):
    # The four-tube rack wraps the tank flank. The shorter rack is bolted
    # across the cone's forward facet. Keep the tubes clear of the armour.
    c=V(origin)
    yaw=radians(68 if count==4 else 54)
    d=X*(s*sin(yaw))-Y*cos(yaw)
    u=X*(s*cos(yaw))+Y*sin(yaw)
    pitch=.16 if count==4 else .148
    width=count*pitch
    plate(c-d*.045,(width,.102,.119),S,.014,.009,(u,d,Z))
    for sign in (-1,1):
        q=c+u*sign*(width/2-.068)
        plate(q-d*.111,(.083,.161,.164),A,.014,axes=(u,d,Z))
        lathe(q-Z*.054,d,[(-.01,.019),(.012,.019)],'rim',6)
    for j in range(count):
        i=j-(count-1)/2
        start=c+u*(i*pitch)+Z*.031
        az=radians((14 if count==4 else 10)+i*7)
        el=radians(32.5+i*1.6)
        axis=(X*(s*sin(az))-Y*cos(az))*cos(el)+Z*sin(el)
        # Capped breech, clamp, exposed tube and rolled lip surrounding
        # an 81 mm aperture. The last station closes deep inside the cup.
        lathe(start,axis,[(-.056,.045),(-.047,.056),(.007,.056),(.016,.049),
              (.204,.049),(.212,.054),(.254,.054),(.263,.05),(.263,.0405),(.179,.0405)],
              [S,A,S,S,'rim',A,S,'rim','tyre'],12)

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
    # Swivel race and fork. The axle passes through both cheeks and the gun.
    lathe(c,Z,[(-.025,.107),(.036,.107),(.057,.075),(.14,.053),(.164,.079)],
          [A,S,S,A],12)
    p=c+Z*.287
    plate(p-Z*.131,(.211,.208,.046),A,.025,.008)
    rod(p-X*.125,p+X*.125,.032,S,10)
    for s in (-1,1):
        q=p+X*s*.088
        plate(q-Z*.048,(.036,.152,.177),A,.012,.011)
        stud(q+X*s*.035,s*X,.025)
        beam(q-Z*.107-Y*.054,q-Y*.238-Z*.027,.029,.043,A)
    # Pressed receiver with reinforced cover, charging rail and spade grips.
    plate(p,(.144,.585,.148),S,.014,.011)
    plate(p+Z*.083-Y*.031,(.151,.446,.038),S,.012,.007)
    for s in (-1,1):
        plate(p+V((s*.071,.158,.019)),(.015,.199,.026),'rim')
        q=p+V((s*.113,.346,0))
        rod(p+V((s*.043,.277,0)),q,.022,S,6)
        lathe(q,Z,[(-.109,.026),(-.09,.022),(.029,.022),(.043,.027)],'tyre',8)
    pipe([p+V((0,y,z)) for y,z in [(-.387,.031),(-.356,.153),(-.173,.153),(-.152,.091)]],.015,S)
    rod(p+V((0,-.338,.153)),p+V((0,-.192,.153)),.023,'tyre')
    # Jacket ribs, tapered heavy barrel, gas tube and front sight block.
    lathe(p,-Y,[(.279,.059),(.339,.059),(.371,.049),(.639,.044),(.67,.034),
                (1.245,.027),(1.26,.034),(1.335,.034)],S,12)
    for j in range(8):
        a=j*pi/4
        q=p+(X*cos(a)+Z*sin(a))*.046
        rod(q-Y*.366,q-Y*.635,.008,S,5)
    rod(p-Y*.266-Z*.051,p-Y*.828-Z*.051,.024,S,8)
    plate(p-Y*.807-Z*.019,(.078,.076,.114),S,.008)
    plate(p-Y*1.246+Z*.053,(.026,.048,.078),S,.006)
    # Open brake cage. Four narrow longitudinal webs link the baffles,
    # leaving three rows of real vent slots around the recessed bore.
    for t in (1.313,1.378,1.443,1.508):
        lathe(p,-Y,[(t,.018),(t,.049),(t+.024,.049),(t+.024,.018)],
              [S,S,'rim','tyre'],10,loop=True)
    for i in range(4):
        a=pi/4+i*pi/2
        n=X*cos(a)+Z*sin(a)
        plate(p-Y*1.422+n*.036,(.032,.201,.018),S,axes=(Y.cross(n),Y,n))
    # Side saddle and belt box with hinged lid. A feed tray bridges the gap.
    box=p+V((-.244,-.078,-.069))
    plate(box,(.226,.313,.248),A,.018,.012)
    plate(box+Z*.128,(.248,.331,.036),S,.013,.006)
    plate(box-X*.115,(.014,.209,.132),'canvas',.006)
    plate(box+X*.083-Z*.115,(.257,.249,.037),S,.011)
    beam(box+X*.167-Z*.116,p-Z*.119,.045,.046,S)
    plate(p+V((-.131,-.137,.04)),(.147,.168,.048),S,.009)
    for i in range(5):
        q=p+V((-.074,-.198+.03*i,.073))
        rod(q,q-X*.117,.012,'gold',6)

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
    loft(rows,'canvas',True)
    # Recessed steel core, individual sleeve panels and eccentric evacuator.
    hose(c,[(1.784,.101),(3.24,.082),(5.455,.071),(5.512,.086),
            (5.635,.086),(5.65,.074),(5.65,.059),(5.45,.059)],
         [S,S,S,S,S,'rim','tyre'],20)
    for start,end,r in [(1.873,2.519,.124),(3.263,3.932,.108),(3.971,4.662,.101),(4.7,5.373,.094)]:
        hose(c,[(start,r-.011),(start+.024,r),(end-.024,r-.004),(end,r-.015)],A,16)
        for t in (start+.049,end-.095):
            hose(c,[(t,r+.006),(t+.043,r+.006)],S,16)
            plate(c-Y*(t+.02)+Z*r,(.052,.039,.022),'rim')
        rod(c-Y*(start+.072)+X*(r-.004),c-Y*(end-.073)+X*(r-.009),.009,S,5)
    f=c+Z*.033
    hose(f,[(2.478,.102),(2.573,.176),(3.135,.176),(3.245,.092)],[S,A,S],20)
    for t in (2.589,3.082): hose(f,[(t,.182),(t+.041,.182)],S,20)
    plate((0,-5.519,1.973),(.084,.149,.136),S,.017)
    rod((0,-5.594,2.048),(0,-5.437,2.048),.043,A,8)
    rod((0,-5.438,2.048),(0,-5.429,2.048),.03,O,8)
    rod((.339,-1.082,1.879),(.339,-1.609,1.879),.053,S)
    rod((.339,-1.607,1.879),(.339,-1.642,1.879),.032,'tyre')

def cheek_era(s):
    # Paired points on the knife edge and upper heel. The leading stations
    # sweep back 28–33 degrees, then turn progressively into the flank.
    plan=[(.412,-1.635,.405,-1.126),(.665,-1.501,.612,-1.019),
          (.911,-1.359,.795,-.918),(1.141,-1.209,.957,-.811),
          (1.331,-1.022,1.079,-.687),(1.469,-.797,1.158,-.537),
          (1.539,-.547,1.204,-.362),(1.553,-.294,1.218,-.178)]
    stations=[(V((s*x,y,0)),V((s*a,b,0))) for x,y,a,b in plan]
    def section(pair,profile):
        tip,heel=pair
        return [tip.lerp(heel,t)+Z*z for t,z in profile]
    # A recessed continuous saddle shows through the transverse breaks
    # and the shadow slot dividing the upper and lower wedges.
    saddle=[(.13,1.796),(.14,1.84),(.95,2.092),(1.31,2.08),
            (1.33,1.641),(.72,1.591)]
    loft([section(pair,saddle) for pair in stations],S)
    upper=[(.014,1.839),(.014,1.872),(.052,1.893),(.965,2.151),
           (1.015,2.145),(1.092,2.066),(.149,1.836)]
    lower=[(.025,1.811),(.025,1.771),(.062,1.751),(.709,1.564),
           (.851,1.599),(.185,1.813)]
    for a,b in zip(stations,stations[1:]):
        ends=[tuple(v.lerp(w,t) for v,w in zip(a,b)) for t in (.038,.962)]
        for profile in (upper,lower):
            left,right=[part.ring(section(pair,profile)) for pair in ends]
            part.face(left[::-1],A)
            part.face(right,A)
            for j in range(len(left)):
                k='wear' if j==2 else S if j==0 else A
                part.face([left[j-1],left[j],right[j],right[j-1]],k)
        # Bolts follow the local facet rather than a fixed world slope.
        left,right=[section(pair,upper) for pair in ends]
        normal=(right[2]-left[2]).cross(left[3]-left[2]).normalized()*s
        for t in (.21,.79):
            q=left[2].lerp(right[2],t).lerp(left[3].lerp(right[3],t),.73)
            stud(q-normal*.003,normal,.017,S)
    # Shallow roof cassettes overlap the heel just behind the brow.
    for i in range(3):
        for j in range(2):
            if s>0 and i==1: continue
            c=(s*(.235+i*.247),-.85+j*.272+i*.119,2.169+j*.012)
            plate(c,(.231,.254,.069),A,.012,.011,slope(.065))

def tank_turret():
    group('Turret_Casting')
    # Roll the shoulders in below the brow, keeping the neck and trunnion
    # fixed. The casting rises 667 mm above its base (previously 767 mm).
    lathe((0,-.15,1.415),Z,[(0,1.087),(.079,1.124),(.131,1.12)],S,32)
    profile=[(.406,-1.32),(.74,-1.18),(1.04,-.959),(1.231,-.72),
             (1.34,-.427),(1.372,-.08),(1.335,.498),(1.215,.874),
             (1.041,1.176),(.804,1.325),(.48,1.376)]
    rows=[]
    for z,w,d in [(1.486,.82,.854),(1.576,.968,.977),(1.702,1,1),
                  (1.896,.971,.955),(2.038,.899,.857),(2.115,.835,.801),
                  (2.153,.757,.734)]:
        half=[(x*w,y*d,z) for x,y in profile]
        rows.append(half+[(-x,y,z) for x,y,z in reversed(half)])
    loft(rows,A,True)
    plate((0,-1.293,1.846),(.878,.366,.555),S,.082,.053)
    for s in (-1,1):
        plate((s*.357,-1.393,1.846),(.174,.394,.517),A,.044,.033,slope(.21))
        for z in (1.694,2.001):
            stud((s*.364,-1.589-(z-1.846)*.213,z),-Y,.025)
    plate((0,-1.368,2.086),(.831,.424,.103),A,.037,.019,slope(.16))
    plate((0,1.235,1.852),(2.136,.918,.464),A,.129,.043)
    plate((0,1.253,2.091),(2.125,.861,.057),A,.098,.012)
    badge((0,1.31,2.121),X,Y,.597,.579,'iff')
    # Open, wraparound bustle basket with elevated lip and slatted floor.
    for z in (1.616,1.779,1.948,2.115):
        pipe([(x,y,z) for x,y in [(-1.287,.852),(-1.353,1.7),(-1.146,2.093),
             (1.146,2.093),(1.353,1.7),(1.287,.852)]],.023 if z==2.115 else .016,S,6)
    # Shelf at the mounting height of the game-supplied roll and tool case.
    for y in (1.755,1.892,2.026):
        plate((0,y,2.003),(2.114,.089,.033),S,.012)
    for x in (-.931,.931):
        beam((x,1.642,1.983),(x,2.094,1.983),.042,.044,S)
    for x in np.linspace(-1.096,1.096,9):
        pipe([(x,1.449,1.656),(x,2.094,1.616),(x,2.094,2.133)],.018,A,6)
    for s in (-1,1):
        for y in (1.113,1.637):
            pipe([(s*.983,y,1.628),(s*1.34,y,1.615),(s*1.34,y,2.129)],.021,S)
        plate((s*1.265,.683,1.88),(.685,.466,.238),A,.037,.022,side(s))
        badge((s*1.386,.683,1.88),s*Y,Z,.391,.378,'iff',s>0)
        badge((s*.515,1.698,1.879),-X,Z,.368,.369,'stripe')
    group('Turret_ERA')
    for s in (-1,1): cheek_era(s)
    cannon()
    group('Turret_Weapons_Optics')
    for s in (-1,1):
        # Armoured plinth joins the rack to the curved flank.
        plate((s*1.326,.042,1.882),(.214,.577,.198),A,.039,.014)
        smoke(s,(s*1.493,.041,1.95),4)
        antenna((s*.914,1.507,2.104),1.301+.143*s)
    lathe((-.476,.239,2.132),Z,[(0,.412),(.06,.41),(.079,.383),(.151,.36)],[S,A,A],18)
    hatch((-.476,.239,2.277),.358,7)
    hatch((.417,.289,2.146),.321,3)
    sights((.528,-.535,2.316),(-.793,.71,2.09))
    # A bolted shoe straddles the forward lip of the commander's ring.
    plate((-.589,-.082,2.328),(.276,.212,.083),A,.031,.011)
    lathe((-.589,-.082,2.363),Z,[(0,.114),(.036,.114),(.051,.086)],[S,A],12)
    kord((-.589,-.082,2.412))

def autocannon(height,lathe=lathe):
    """Shared trunnion, stepped jacket and open conical brake for both mounts."""
    c=V((0,0,height))
    lathe(c-Y*.822,X,[(-.263,.207),(-.231,.251),(.231,.251),(.263,.207)],A,20)
    for sign in (-1,1):
        lathe(c-Y*.819,X*sign,[(.244,.131),(.281,.131),(.281,.089),(.295,.089)],[S,S,A],12)
    lathe(c,-Y,[(.923,.158),(1.114,.158),(1.14,.139),(1.29,.135),
                (1.326,.106),(1.36,.106),(1.4,.084),(1.87,.078),(1.926,.059),
                (2.72,.049),(2.781,.043),(3.184,.041)],
          [A,A,A,S,S,S,S,S,S,S,S],16)
    for j in range(9):
        y=1.408+j*.052
        lathe(c,-Y,[(y,.078),(y+.006,.094),(y+.024,.094),(y+.03,.078)],S,12)
    for y,r in [(1.14,.146),(1.288,.137),(1.89,.083),(2.701,.057),(3.126,.054)]:
        lathe(c,-Y,[(y,r),(y+.036,r)],S,14)
    lathe(c,-Y,[(3.16,.044),(3.223,.056),(3.337,.078),(3.38,.078),
                (3.403,.066),(3.403,.025),(3.316,.021)],
          [S,S,S,S,'rim','tyre'],16)

def missile():
    group('ATGM_Launcher')
    center=V((-.738,-.09,2.193))
    axes=slope(-.068)
    line=-axes[1]
    up=axes[2]
    # Slim transport canister with rolled end flanges and inset dust caps.
    lathe(center,line,[(-.797,.076),(-.797,.104),(-.78,.111),(-.741,.111),
          (-.733,.093),(.717,.093),(.728,.108),(.767,.108),(.782,.098),
          (.782,.083),(.773,.078)],[S,A,S,S,A,S,A,'wear',S,'canvas'],20)
    rod(center-line*.796,center-line*.803,.065,'tyre',16)
    for t in (-.542,.394):
        lathe(center,line,[(t-.025,.092),(t-.021,.101),(t+.021,.101),(t+.025,.092)],
              [S,S,'rim'],16)
    lathe(center,line,[(.018,.094),(.026,.108),(.096,.108),(.103,.094)],[S,A,S],16)
    plate(center+line*.061+up*.107,(.074,.084,.022),S,.008,axes=axes)
    # Short trunnion on a shoe keyed into the cone, with two cradle arms.
    plate((-.675,-.068,1.995),(.273,.561,.087),A,.043,.012)
    rod((-.871,-.105,2.057),(-.605,-.105,2.057),.046,S,12)
    plate(center-up*.108,(.136,1.141,.044),A,.011,.006,axes)
    for s in (-1,1):
        q=center+X*s*.066-up*.119
        beam((-.738+s*.066,-.095,2.016),q+line*.342,.042,.05,S)
        beam((-.738+s*.066,-.095,2.016),q-line*.26,.042,.05,S)
    # Outboard sight aperture, hood and mounting lug.
    q=V((-.911,-.196,2.114))
    plate(q,(.168,.271,.146),A,.018,.012)
    plate(q-Y*.137,(.136,.021,.114),S,.011)
    plate(q-Y*.149,(.108,.011,.081),O,.008)
    plate(q+Z*.076-Y*.027,(.186,.322,.023),A,.012)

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
                stud(c+u*.113*sign+v*.143+n*.058,n,.017,S)
            if j in (3,4): badge(c+n*.061,u,v,.295,.332,'iff' if j==3 else 'stripe',s>0)
        pipe([(s*.573,.748,1.72),(s*.741,.927,1.72),(s*.721,1.149,1.72),
              (s*.422,1.149,1.72),(s*.422,1.066,1.72)],.019,A)
    # Fixed coaxial machine gun sits in its own recessed mantlet port.
    c=V((.32,-.839,1.819))
    lathe(c,-Y,[(-.13,.098),(.11,.1),(.138,.078),(.138,.056),(.119,.044),
                (.396,.032),(.429,.043),(.48,.042),(.48,.016),(.425,.015)],
          [A,A,S,'tyre',S,S,S,S,'tyre'],12)
    group('Autocannon_30mm')
    autocannon(1.837)
    missile()
    group('Turret_Optics_Smoke')
    for s in (-1,1):
        hatch((s*.301,.083,2.012),.261,5)
        smoke(s,(s*.773,-.612,1.787),3)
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
    bake_ao(objects)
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
                assert np.allclose(png.getpixel((810,605))[1:3],(.41*255,.78*255),atol=12)
            if suffix=='Normal':
                normals=np.asarray(png,dtype='f')[:,:,:3]/127.5-1
                assert np.allclose(np.linalg.norm(normals,axis=2),1,atol=.008)
    nodes=doc['nodes']
    pivot,=[node for node in nodes if node['name']=='Turret']
    kind=path.stem.split('_')[0]
    target={'tank':(0,1.42,.15),'ifv':(0,1.46,.05),'cavalry':(0,2.07,-.451)}[kind]
    gun={'tank':'Cannon_125mm','ifv':'Autocannon_30mm','cavalry':'Heavy_MG'}[kind]
    expected={gun,'Running_Gear'} if kind!='cavalry' else {
        gun,'Wheels_4x4','Passenger_0','Passenger_1','Passenger_2'}
    assert expected.issubset({node['name'] for node in nodes})
    assert np.allclose(pivot['translation'],target) and 'mesh' not in pivot
    assert nodes.index(pivot) in doc['scenes'][doc.get('scene',0)]['nodes']
    lo,hi=np.full(3,np.inf),np.full(3,-np.inf)
    vertices=tris=0
    for i,node in enumerate(nodes):
        assert 'matrix' not in node and np.allclose(node.get('rotation',[0,0,0,1]),[0,0,0,1])
        assert np.allclose(node.get('scale',[1]*3),1)
        if node is pivot: continue
        rotating=i in pivot['children']
        assert rotating==node['name'].startswith(('Turret_','Cannon_','Autocannon_','ATGM_','Heavy_MG'))
        for prim in doc['meshes'][node['mesh']]['primitives']:
            attrs=prim['attributes']
            check_ao(attrs,accessor)
            points=accessor(attrs['POSITION'])+np.array(node.get('translation',[0]*3))
            if rotating: points+=pivot['translation']
            if node['name']==gun: assert points[:,2].max()>(1 if kind=='cavalry' else 3)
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
    assert 18000<=tris<=48000 and 500000<length<9.5*1024**2 and -.005<=lo[1]<=.005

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
                export_apply=True,export_tangents=True,export_vertex_color='NAME',export_vertex_color_name='AO',export_image_format='AUTO',export_cameras=False,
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
