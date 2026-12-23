"""IRON CROSSING | Siversk Bridge, map 01. Run with Blender 4.5 --background --python.
All distances in metres. Meshes and packed JPEGs are built entirely in memory.
"""
import io
import json
import math
import os
import random
import struct
from pathlib import Path
from math import sin, cos, pi, sqrt, atan2, hypot, tau
import bpy
import numpy as np
from PIL import Image, ImageDraw
from mathutils import Vector as V, geometry
from mathutils.bvhtree import BVHTree

OUT = Path(os.environ.get('LANDMARKS_OUT', Path(__file__).resolve().parents[1] / 'assets' / 'models'))
X, Y, Z = V((1,0,0)), V((0,1,0)), V((0,0,1))
rng = random.Random()
rand = rng.uniform
clip = np.clip
WHITE = (1., 1., 1.)
DARK = (.19,.21,.21)
OLIVE = (.42,.52,.34)
PINE = (.24,.34,.285)
PUTTY = (.88,.86,.78)

# Shared physical coordinates for the spall mesh and its runoff on the elevation.
IMPACTS = [(-1.08,.81,.168,.163,.105),(-.53,.43,.19,.144,.094),
           (.39,.3,.18,.159,.102),(.89,.933,.222,.16,.107)]
POUR_RINGS = (2.24,4.48,6.72,8.96,11.12)
BEARINGS = (-1.276,1.276)


def tint(c, f):
    return tuple(min(1.,a*f) for a in c)


def texture(kind, n):
    """Periodic fields in UV space. Height derivatives use the glTF +Y convention."""
    r = np.random.default_rng(7100 + sum(map(ord,kind)))
    rear=kind=='road_back'
    if rear:
        kind='road'
    y,x = np.mgrid[0:n,0:n].astype('f')/n
    def field(w,h=None):
        h = h or w
        a = r.standard_normal((h,w),dtype='f')
        # Wrapped bicubic samples avoid a hard edge at repeat boundaries.
        return np.asarray(Image.fromarray(np.pad(a,2,mode='wrap')).resize(
            (n,n), Image.Resampling.BICUBIC, box=(2,2,w+2,h+2)))
    cloud, med, fine, grit = field(5),field(19),field(85),field(min(n,612))
    fb = .47*cloud+.32*med+.18*fine+.11*grit
    def mix(a,b,w):
        return np.array(a,'f')+(np.array(b,'f')-np.array(a,'f'))*clip(w,0,1)[...,None]
    def add(rgb, v):
        return np.array(rgb,'f') + v[...,None]
    def ridge(u):
        return abs((u+.5)%1-.5)
    def marks(count, length, width=1):
        mask=Image.new('L',(n,n))
        pen=ImageDraw.Draw(mask)
        for _ in range(count):
            a,b=r.random(2)*n
            dx,dy=r.normal(size=2)*length
            pen.line((a,b,a+dx,b+dy),int(r.uniform(60,255)),width)
        return np.asarray(mask)/255.
    metal = 0*x
    ao = 1+0*x
    rough = .79+.055*fb
    pits = clip((-fine-.55*grit-1.63)*1.7,0,1)
    if kind in ('cast','apron','road','stone','gravel','mud','spall','plaster'):
        streak = field(132,6)*.45+field(43,3)*.6
        stain = clip(streak*.48+cloud*.28-.2,0,1)
        rgb = add((164,158,143),17*fb+6*grit-24*pits-23*stain)
        h = .13*med+.12*fine+.07*grit-.43*pits
        if kind=='cast':
            course=y*3
            joint=clip(1.28-ridge(course)*79+.09*fine,0,1)
            # JPEG rows run downwards. Dirt collects just below the lip.
            bleed=np.exp(-19*(course%1))*clip(.76+.27*streak+.09*fine,0,1)
            ties = clip(1.2-18*np.hypot(ridge(x*5),ridge(y*6-.32)),0,1)
            trails=.62*field(81,2)+.38*field(236,3)
            rgb=add((142,139,131),14*fb+8*grit-29*pits-23*stain-14*trails
                    -29*joint-27*bleed-38*ties+5*field(21,1))
            ao=1-.32*joint-.17*bleed-.36*ties
            h=1.18*h-.72*joint-.8*ties+.1*bleed
            if asset=='grain_silo':
                wash=clip(.73*trails+.44*streak+.13*fine-.18,0,1)
                lip=np.exp(-8*(course%1))*clip(.64+.5*trails+.18*grit,0,1)
                oxide=clip(field(107,2)+.26*streak-.96,0,1)
                rgb=add(rgb,-23*wash-25*lip-12*joint)
                rgb=mix(rgb,add((92,61,39),8*grit),oxide*(.38+.46*lip))
                ao*=1-.25*lip-.16*joint
                h-=.24*joint
        elif kind=='apron':
            # Horizontal paving collects puddles and grit instead of wash lines.
            oil=clip(.65*cloud+.42*med+.14*fine+.08*grit-.19,0,1)
            scores=marks(470,n*.028)
            rgb=add((132,128,118),17*fb+8*grit-31*pits-26*scores)
            rgb=mix(rgb,add((55,51,43),7*grit),.81*oil)
            rough-=.24*oil
            h-=.36*scores+.12*oil
            ao-=.24*pits+.18*scores
        elif kind=='plaster':
            loss=clip((fb+.17*grit+.16*streak-.65)*5,0,1)
            rgb=mix(add((183,176,157),13*fb+5*grit-29*stain-6*streak),rgb-33,loss)
            h=h*.67-loss*.8
            ao=1-.14*loss
        elif kind in ('stone','gravel','mud','spall'):
            # Jittered periodic stone cells, gaps and worn bevels.
            freq={'stone':6,'gravel':29,'mud':42,'spall':22}[kind]
            u,v=x*freq,y*(freq*2 if kind=='stone' else freq)
            if kind=='stone':
                v=v+.027*fine+.016*grit
                u=u+.5*(np.floor(v)%2)+.021*med+.015*grit
                d=np.minimum(ridge(u)*1.8,ridge(v))
                val=r.uniform(-.31,.31,(2*freq,freq))[np.floor(v).astype(int)%(2*freq),np.floor(u).astype(int)%freq]
            else:
                near=0*x+8
                second=near.copy()
                val=x*0
                lut=r.uniform(.08,.92,(freq,freq,3)).astype('f')
                for i in (-1,0,1):
                    for j in (-1,0,1):
                        a,b=np.floor(u)+i,np.floor(v)+j
                        q=lut[a.astype(int)%freq,b.astype(int)%freq]
                        dist=np.hypot(u-a-q[:,:,0],v-b-q[:,:,1])
                        val=np.where(dist<near,q[:,:,2]*2-1,val)
                        second=np.minimum(second,np.maximum(near,dist))
                        near=np.minimum(near,dist)
                d=(second-near)*.49+.02*fine
            masonry=kind=='stone'
            edge=clip((d-.012)*13 if masonry else d*10,0,1)
            bg={'gravel':(81,77,68),'mud':(79,64,47),'stone':(137,132,120),'spall':(198,191,174)}[kind]
            rgb=add(bg,22*val+14*fb+8*grit-27*(1-edge))
            if masonry:
                # Recess the joints without increasing block-to-block contrast.
                recess=1-clip((d-.009)*23,0,1)
                moss=clip(.52*cloud+.38*med+.23*fine+.13*grit-.39,0,1)
                rgb=add(rgb,-11*streak-16*stain-31*recess)
                rgb=mix(rgb,add((62,64,45),9*grit),.63*moss)
            if kind in ('gravel','mud'):
                rgb=mix(rgb,(53,53,37),clip(stain+cloud*.4-.38,0,.55))
            ao=1-(.42 if masonry else .27)*(1-edge)
            h=h*.74+edge*(1.31 if masonry else .97)+.32*val
            if masonry:
                ao*=1-.38*recess-.13*moss
                h+=.55*edge-.47*recess
            rough=(.52 if kind=='gravel' else .79)+.064*med+.026*fine
        elif kind=='road':
            # One full front elevation, with sun-bleached stencil and rubber transfer.
            mx,mz=(x-.5)*3.2,(.98-y)*.945/.96
            splash=clip((.26-mz)*4.6+.26*fb+.13*fine+.08*grit,0,1)
            ties=clip(1.5-np.hypot(ridge(4*x)*34,(abs(mz-.52)-.215)*70),0,1)
            scores=marks(330,12)
            rgb=add((151,148,138),17*fb+7*grit-25*pits-16*stain-35*ties+4*field(3,126))
            dist=np.minimum(abs(mx)-1.14,np.minimum(mz-.027,.886-mz))
            ends=clip(dist*90+.3*grit,0,1)
            chips=clip((.59-dist*6),0,.75)+.49*splash+1.32*pits+1.14*scores
            worn=clip(1.22+.45*fb+.22*grit-chips,0,1)
            bands=mix((42,41,37),(187,143,57),clip(72*(((x*11+y*2.6)%1)-.5),0,1))
            rgb=mix(rgb,add(bands,14*fb+7*grit),ends*worn)
            for cx,cz,w,_,_ in (() if rear else IMPACTS):
                for dx,rad in [(-.42,.014),(.09,.029),(.34,.009)]:
                    fall=cz-mz
                    drip=np.exp(-abs(mx-cx-w*dx+.004*med)/rad)*clip(1.2-1.55*fall,0,1)
                    rgb=mix(rgb,(76,49,33),drip*(fall>0)*clip(.78+.23*streak,0,1))
            transfers=[(.61,.69,.61,.105),(.77,.65,-.41,.079)] if rear else [
                (.218,.44,-.59,.068),(.404,.507,.64,.083),(.533,.569,.87,.054),(.708,.49,-.46,.072)]
            for a,b,slope,span in transfers:
                k=y-b-slope*(x-a)+2*(x-a)**2+.003*fine
                rub=clip(1-abs(k)*22,0,1)*clip(1.28-abs(x-a)/span,0,1)
                tread=clip(.48+.28*np.cos(tau*k*116)+.38*med+.25*fine+.19*grit,0,1)
                rgb=mix(rgb,(36,34,29),rub*tread)
            edge=np.minimum(.945-mz,1.6-abs(mx))
            chip=clip((.046-edge)*19+.38*fine+.29*grit,0,1)
            rgb=add(rgb,-32*chip-17*pits+9*scores)
            rgb=mix(rgb,add((56,45,33),8*fine+10*grit),splash*.92)
            ao-=.31*chip+.16*pits
            rough-=.18*splash
            h+=.12*ends*worn-.23*scores-.65*ties-.94*chip-.32*pits
    elif kind=='brick':
        v=y*28+.027*fine+.028*grit
        u=x*9+.5*(np.floor(v)%2)+.009*fine+.011*grit
        lot=r.uniform(-1,1,(28,9))[np.floor(v).astype(int)%28,np.floor(u).astype(int)%9]
        edge=clip((np.minimum(ridge(u)*3,ridge(v))-.038)*18,0,1)
        mill=asset=='grain_silo'
        brick=(119,84,69) if mill else (132,83,65)
        mortar=(84,78,67) if mill else (126,118,104)
        rgb=mix(add(mortar,14*fb),add(brick,lot*18+16*fb+7*grit-18*pits),edge)
        rgb=add(rgb,-9*field(80,4)-6*med-17*clip(field(39,2)-.47,0,1))
        h=1.22*edge+.15*fine+.12*grit-.29*pits+.13*lot
        ao=.64+.36*edge
        if mill:
            ao-=.17*(1-edge)
            rgb=add(rgb,-21*clip(field(57,3)+.18*fine-.44,0,1))
    elif kind in ('steel','zinc','roof','oxide'):
        scratch=marks(n*2,n*.009)
        salt=field(240)
        # Long runs of oxide leach from standing seams and riveted laps.
        base,exposure,sheen={
            'steel':((73,72,69),.17,.71),'oxide':((76,72,68),.32,.54),
            'roof':((70,83,74),.11,.34),'zinc':((106,105,99),.13,.59)}[kind]
        run=.63*field(148,3)+.37*field(53,2)
        seam=np.exp(-ridge(x*6+.009*med)*16)
        scale=clip(.48+.27*field(31,5)+.13*fine,0,1)
        rust=clip(exposure+.11*fb+.09*run+.48*clip(run-.65,0,1)
                  +seam*scale*.92+.055*salt,0,.94)
        rgb=mix(add(base,10*fb+4*grit+4*salt-5*run),
                add((104,76,55),9*fine+6*grit-8*cloud),rust)
        rgb=add(rgb,-13*seam*scale)
        rgb=mix(rgb,(155,150,139),scratch*.48)
        metal=clip(sheen*(1-.94*rust)+.27*scratch+.03*salt,0,1)
        rough=(.61 if kind=='roof' else .47)+.38*rust+.046*fb-.18*scratch
        ao=1-.14*seam*scale
        h=(.07*grit+.07*salt+.19*fine)*(.42+rust)+.28*rust-.24*scratch-.15*seam
        if kind=='steel' and asset=='ruined_trestle':
            # Wheels burnish away the scale, leaving fine longitudinal scoring.
            score=field(224,3)
            rgb=add((124,121,115),6*fb+5*score-14*rust)
            h=.061*score+.026*grit
            rough=.32+.067*score
            metal=.84-.14*rust
            ao=1+0*x
    elif kind=='fracture':
        # One atlas for the small areas of exposed heartwood and torn metal.
        fibre=field(152,5)
        cut=x>.5
        rgb=mix(add((205,170,115),14*fibre+7*fb),add((231,229,218),8*med+5*fibre),cut)
        metal=.78*cut
        rough=np.where(cut,.31,.83)+.044*fb
        h=np.where(cut,.044,.27)*fibre+.03*med
    elif kind=='wood':
        flow=x+.009*field(7,4)+.005*field(24,3)
        fibre=field(n//2,7)*.58+field(91,5)*.7
        grain=np.sin(flow*tau*80+fibre)
        cracks=clip((fibre-1.59)*2.4,0,1)
        wood=(117,106,91) if asset=='ruined_trestle' else (173,160,136)
        rgb=add(wood,17*fb+13*fibre+8*grain+5*grit-53*cracks)
        h=.2*fibre+.16*grain-.71*cracks+.07*grit
        if asset=='rural_house':
            flakes=clip((.74*fb+.32*fibre+.17*grit-.84)*5,0,1)
            rgb=mix(rgb,add((116,102,84),11*fibre),flakes)
            h-=.53*flakes
    elif kind=='jute':
        u=x*82+.11*med
        v=y*74+.11*field(21)
        warp=np.cos(tau*u)
        weft=np.cos(tau*v)
        t=.5+.5*np.sin(pi*u)*np.sin(pi*v)
        weave=(warp*t+weft*(1-t))*.6+.24*(warp+weft)
        side=ridge(y*2+.005*med)*.5
        end=abs(x-.047+.002*fine)
        dist=np.minimum(side,end)
        seam=clip(1-(dist/.019)**2,0,1)
        stitch=np.where(side<end,x*43+y*3,y*39+x*3)
        thread=seam*clip(1.3-ridge(stitch)*4.8,0,1)
        fold=np.exp(-abs(dist-.021)*171)
        rgb=add((143,129,95),15*fb+27*weave+6*grit-41*seam+61*thread-36*fold)
        h=.99*weave+.096*grit+.94*seam+1.32*thread-.77*fold
        ao=1-.39*fold-.12*(1-weave)-.14*(seam-thread)
        rough=.95-.025*weave
    else:
        assert kind=='glass'
        rgb=add((39,47,50),7*fb+5*field(87,4))
        rough=.24+.066*fb
        metal=.14+0*x
        h=.018*med
    du=np.roll(h,1,1)-np.roll(h,-1,1)
    dv=np.roll(h,-1,0)-np.roll(h,1,0)
    norm=np.stack([du,dv,1.65+0*x],2)
    norm=norm/np.linalg.norm(norm,axis=2,keepdims=True)
    orm=np.stack([ao,rough,metal],2)
    return [clip(a,0,255).astype('uint8') for a in (rgb,127.5*(1+norm),orm*255)]


def material(kind):
    if kind in mats:
        return mats[kind]
    m=bpy.data.materials.new(kind)
    m.use_nodes=True
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    bs=nodes.get('Principled BSDF')
    for suffix,data in zip(('Color','Normal','ORM'),texture(kind,resolution)):
        buf=io.BytesIO()
        detail=suffix=='Normal' and resolution==512
        quality=92 if detail else 88
        if asset=='ruined_trestle' and suffix!='Normal':
            quality=83
        Image.fromarray(data).save(buf,'JPEG',optimize=True,quality=quality,subsampling=0 if detail else 2)
        raw=buf.getvalue()
        name=kind+'_'+suffix
        img=bpy.data.images.new(name,resolution,resolution,alpha=False)
        img.filepath_raw=name+'.jpg'
        img.pack(data=raw,data_len=len(raw))
        img.source='FILE'
        if suffix!='Color':
            img.colorspace_settings.name='Non-Color'
        node=nodes.new('ShaderNodeTexImage')
        node.image=img
        if suffix=='Color':
            link(node.outputs[0],bs.inputs['Base Color'])
        elif suffix=='Normal':
            normal=nodes.new('ShaderNodeNormalMap')
            link(node.outputs[0],normal.inputs['Color'])
            link(normal.outputs[0],bs.inputs['Normal'])
        else:
            sep=nodes.new('ShaderNodeSeparateColor')
            link(node.outputs[0],sep.inputs[0])
            link(sep.outputs[1],bs.inputs['Roughness'])
            link(sep.outputs[2],bs.inputs['Metallic'])
    mats[kind]=m
    return m


SCALE={'cast':3.36,'apron':3.72,'stone':2.65,'brick':2.24,'wood':1.55,'glass':1.6,
       'zinc':2.4,'roof':8.54/4,'gravel':1.8,'mud':1.15,'spall':.47,'steel':1.1,
       'oxide':1.5,'plaster':2.5,'jute':.7,'road':3.2,'road_back':3.2}


def start(name,seed):
    global asset, resolution, batches, mats
    asset=name
    resolution=512 if name.startswith('cover') else 1024
    rng.seed(seed)
    batches={}
    mats={}
    bpy.ops.wm.read_factory_settings(use_empty=True)


def face(points, mat, c=WHITE, uv=None, normals=None, colors=None):
    """Triangulate first, choosing the most stable planar projection per triangle."""
    p=list(map(V,points))
    data=batches.setdefault(mat,[])
    for i in range(1,len(p)-1):
        ids=(0,i,i+1)
        a,b,d=(p[k] for k in ids)
        no=(b-a).cross(d-a)
        if no.length<1.e-9:
            continue
        no.normalize()
        coords=[uv[k] for k in ids] if uv else None
        if coords:
            (l,m),(u,v),(s,t)=coords
            if abs((u-l)*(t-m)-(s-l)*(v-m))<1e-9:
                coords=None
        if not coords:
            axis=max(range(3),key=lambda j:abs(no[j]))
            u,v=((1,2),(0,2),(0,1))[axis]
            if mat=='wood' and axis==2:
                u,v=1,0
            coords=[(q[u]/SCALE[mat],q[v]/SCALE[mat]) for q in (a,b,d)]
        data.append(((a,b,d),coords,tuple(normals[k] for k in ids) if normals else (no,)*3,
                     tuple(colors[k] for k in ids) if colors else (c,)*3))


def basis(w):
    w=V(w).normalized()
    u=(Z if abs(w.z)<.94 else Y).cross(w).normalized()
    return u,w.cross(u),w


def section(a,b,poly,mat,c=WHITE,u=None,cap=True):
    """Sweep a CCW section along a beam, including concave L and I profiles."""
    a,b=V(a),V(b)
    e,f,w=basis(b-a)
    if u is not None:
        f=w.cross(V(u)).normalized()
        e=f.cross(w)
    ring=[e*s+f*t for s,t in poly]
    offset=0
    for i,j in zip(range(-1,len(poly)-1),range(len(poly))):
        uv=None
        if mat=='wood':
            # Grain follows the cut of each board, even on fallen sleepers.
            end=offset+(ring[i]-ring[j]).length/SCALE[mat]
            length=(b-a).length/SCALE[mat]
            uv=[(offset,0),(end,0),(end,length),(offset,length)]
            offset=end
        face([a+ring[i],a+ring[j],b+ring[j],b+ring[i]],mat,c,uv)
    if cap:
        for tri in geometry.tessellate_polygon([[V((s,t,0)) for s,t in poly]]):
            l,m,h=[V(poly[i]) for i in tri]
            if abs((m-l).cross(h-l))<1e-9:
                continue
            face([a+ring[i] for i in reversed(tri)],mat,c)
            face([b+ring[i] for i in tri],mat,c)


def rect(w,h,b=0):
    x,y=w/2,h/2
    b=min(b,.85*x,.85*y)
    if b<=0:
        return [(-x,-y),(x,-y),(x,y),(-x,y)]
    return [(-x+b,-y),(x-b,-y),(x,-y+b),(x,y-b),(x-b,y),(-x+b,y),(-x,y-b),(-x,-y+b)]


def beam(a,b,width,depth,mat,c=WHITE,bev=0,u=None):
    section(a,b,rect(width,depth,bev),mat,c,u)


def box(p,size,mat,c=WHITE,bev=0,az=0):
    w,d,h=size
    p=V(p)
    beam(p-Z*h/2,p+Z*h/2,w,d,mat,c,bev,(cos(az),sin(az),0))


def i_profile(width,height,t):
    w,h=width/2,height/2
    shape=[(-w,-h),(w,-h),(w,-h+t),(t/2,-h+t),(t/2,h-t),(w,h-t),
           (w,h),(-w,h),(-w,h-t),(-t/2,h-t),(-t/2,-h+t),(-w,-h+t)]
    return shape


def girder(a,b,width,height,t,mat='oxide',c=WHITE,u=None):
    section(a,b,i_profile(width,height,t),mat,c,u)


def shear_face(points):
    uv=[(.56,.12),(.92,.12),(.92,.88),(.56,.88)]
    face(points,'fracture',uv=uv[:len(points)])


def twisted(path,shape,c,mat='oxide',tear=None):
    # Continuous longitudinal webs, with mitred sections at changes of slope.
    rows=[]
    for j,p in enumerate(path):
        w=(path[min(len(path)-1,j+1)]-path[max(0,j-1)]).normalized()
        f=w.cross(X).normalized()
        e=f.cross(w)
        rows.append([p+e*x+f*y for x,y in shape])
    for a,b in zip(rows,rows[1:]):
        for j in range(len(shape)):
            face([a[j-1],a[j],b[j],b[j-1]],mat,c)
    if tear is not None:
        # Curl the cut inward over the last centimetres to catch grazing light.
        tangent=(path[tear]-path[1 if tear==0 else -2]).normalized()
        end=rows[tear]
        lip=[path[tear]+(p-path[tear])*.83+tangent*(.048+.021*sin(i*4.3))
             for i,p in enumerate(end)]
        a,b=(lip,end) if tear==0 else (end,lip)
        for i in range(len(shape)):
            shear_face([a[i-1],a[i],b[i],b[i-1]])
        rows[tear]=lip
    for tri in geometry.tessellate_polygon([[V((s,t,0)) for s,t in shape]]):
        a,b,d=[V(shape[i]) for i in tri]
        if abs((b-a).cross(d-a))>1e-9:
            for k,order in ((0,reversed(tri)),(-1,tri)):
                pts=[rows[k][i] for i in order]
                if k==tear:
                    shear_face(pts)
                else:
                    face(pts,mat,c)


LADDER_FEET=tuple(1.086+j*1.889 for j in range(6))


def drum_color(center,d,height,c):
    """Rain tracks from cap ribs, service brackets and ladder anchors."""
    angle=atan2(d.y,d.x)
    rim=smoothstep(8.22,11.29,height)
    ribs=max(0,cos(12*angle))**3
    mounts=0
    if center.x>4 and center.y<0 and d.y<-.91:
        track=max(0,1-abs(abs(d.x)*1.7-.303)*6)
        below=min((z-height for z in LADDER_FEET if z>=height),default=2)
        mounts=track*(1-smoothstep(0,1.65,below))
        mounts=max(mounts,rim*max(0,1-abs(d.x+.51)*5))
    if d.y*center.y<0:
        mounts=max(mounts,max(0,1-abs(d.x+.48)*5)*smoothstep(6.5,11.12,height))
    lip=max((1-smoothstep(.032,.38,z-height) for z in POUR_RINGS if height<=z),default=0)
    wet=1-smoothstep(.29,1.98+.17*sin(5*angle+center.y),height)
    shadow=(1-.83*wet)*(1-rim*(.29+.32*ribs))*(1-lip*(.26+.13*ribs))
    rust=.65*mounts+.22*ribs*rim
    return tuple(a*shadow*(1-rust*k)*(1-wet*m)
                 for a,k,m in zip(c,(.58,.89,1.08),(0,.09,.25)))


def lathe(a,axis,rings,mat,c=WHITE,n=10,smooth=True,caps=True,repeat=None,end_color=None):
    e,f,w=basis(axis)
    a=V(a)
    dirs=[e*cos(i*tau/n)+f*sin(i*tau/n) for i in range(n)]
    sc=SCALE[mat]
    rep=repeat or max(.1,tau*max(r for _,r in rings)/sc)
    for (z,r),(zz,rr) in zip(rings,rings[1:]):
        col=tint(c,.54) if mat=='cast' and rr<r and zz-z<.05 else c
        for i in range(n):
            j=(i+1)%n
            q,s=dirs[i],dirs[j]
            nr=[(d*(zz-z)+w*(r-rr)).normalized() for d in (q,s,s,q)] if smooth else None
            l,h=i*rep/n,(i+1)*rep/n
            colors=None
            if mat=='cast':
                colors=[drum_color(a,d,t,col) for d,t in ((q,z),(s,z),(s,zz),(q,zz))]
            face([a+w*z+q*r,a+w*z+s*r,a+w*zz+s*rr,a+w*zz+q*rr],mat,col,
                 [(l,z/sc),(h,z/sc),(h,zz/sc),(l,zz/sc)],nr,colors)
    if caps:
        ends=[(rings[0],reversed(dirs)),(rings[-1],dirs)]
        for (z,r),order in (ends[1:] if caps=='top' else ends):
            face([a+w*z+d*r for d in order],mat,end_color if end_color and order is dirs else c)


def rod(a,b,r,mat,c=WHITE,n=8,smooth=True):
    vec=V(b)-V(a)
    lathe(a,vec,[(0,r),(vec.length,r)],mat,c,n,smooth)


def pipe(points,r,mat,c=WHITE,n=6,closed=False):
    pts=list(map(V,points))
    rings=[]
    for i,p in enumerate(pts):
        v=pts[(i+1)%len(pts)] if closed or i+1<len(pts) else p
        a=pts[i-1] if closed or i else p
        w=(v-a).normalized()
        if not i:
            e,f,_=basis(w)
        else:
            f=w.cross(e).normalized()
            e=f.cross(w)
        rings.append([e*cos(j*tau/n)+f*sin(j*tau/n) for j in range(n)])
    distance=0
    for i in range(len(pts) if closed else len(pts)-1):
        k=(i+1)%len(pts)
        end=distance+(pts[i]-pts[k]).length/SCALE[mat]
        for j in range(n):
            l=(j+1)%n
            ns=[rings[i][j],rings[i][l],rings[k][l],rings[k][j]]
            face([p+d*r for p,d in zip((pts[i],pts[i],pts[k],pts[k]),ns)],mat,c,
                 [(t*r*tau/n/SCALE[mat],s) for t,s in [(j,distance),(j+1,distance),(j+1,end),(j,end)]],ns)
        distance=end


def rock(p,rad,mat,c=WHITE,n=7):
    x,y,z=p
    w,d,h=rad
    rows=[]
    profile=[(0,1.26),(.44,.88),(.81,.48)] if mat=='mud' else [(0,.74),(.41,1),(.87,.67)]
    for q,s in profile:
        pts=[]
        for j in range(n):
            a=tau*(j+.12*q+rand(-.09,.09))/n
            size=s*rand(.83,1.12)
            pts.append(V((x+w*size*cos(a),y+d*size*sin(a),z+h*(q+rand(-.11,.11) if q else 0))))
        rows.append(pts)
    for low,high in zip(rows,rows[1:]):
        for j in range(n):
            face([low[j-1],low[j],high[j],high[j-1]],mat,c)
    face(rows[0][::-1],mat,c)
    for j in range(n):
        face([rows[-1][j-1],rows[-1][j],(x,y,z+h)],mat,c)


def skirt(w,d,height,mat,n=48):
    rows=[]
    for rad in (.27,.56,.83,1):
        row=[]
        for i in range(n):
            a=i*tau/n
            f=lambda t: math.copysign(abs(t)**.62,t)
            x=w*rad*f(cos(a))*rand(.96,1)
            y=d*rad*f(sin(a))*rand(.96,1)
            z=0 if rad==1 else height*rand(.61,1)
            if mat=='mud':
                # Scallop the perimeter and bank the soil against the curved wall.
                y*=1+.057*sin(9*a)+.046*cos(13*a)
                z*=.76+.31*sin(7*a)+.14*cos(11*a)
            row.append((x,y,z))
        rows.append(row)
    for j in range(n):
        face([(0,0,height),rows[0][j-1],rows[0][j]],mat)
        for a,b in zip(rows,rows[1:]):
            face([a[j-1],b[j-1],b[j],a[j]],mat)
        face([(0,0,0),rows[-1][j],rows[-1][j-1]],mat)


def bag(p,length,width,height,az,c,lite=False):
    """Compressed fabric rings, with a pulled neck and an off-centre gathered ear."""
    u,v=V((cos(az),sin(az),0)),V((-sin(az),cos(az),0))
    n=6 if lite else 8
    # Separate breadth and loft. The sewn end flattens sideways, the mouth
    # gathers in both directions and folds back out beyond the binding.
    rings=[(-1,.81,.13),(-.85,.94,.76),(-.44,1,.98),(.25,1,.97),
           (.68,.88,.79),(.85,.15,.17),(1,.37,.32)] if lite else [
        (-1,.84,.11),(-.925,.86,.52),(-.75,.98,.89),(-.36,1.02,1),
        (-.09,.96,.94),(.22,1.03,1),(.59,.95,.92),(.77,.70,.69),
        (.855,.174,.19),(.892,.168,.17),(1,.43,.36)]
    rows,colors=[],[]
    def power(a,b):
        return math.copysign(abs(a)**b,a)
    bow,twist=rand(-.026,.026),rand(-.18,.18)
    for i,(s,breadth,loft) in enumerate(rings):
        row,shades=[],[]
        for j in range(n):
            a=tau*j/n
            side,up=cos(a),sin(a)
            fold=sin(3*a+5*s)*(.17 if s>.72 or s<-.84 else .045)
            pinch=.095 if i==4 and not lite and abs(side)>.9 else 0
            y=width*.5*breadth*power(side,.51)*(1+fold-pinch)+bow*(1-s*s)
            z=loft*power(up,.49)*(1+fold+rand(-.061,.048))
            z+=.21*s*s+twist*s*side-.106*(1-s*s)+.09*sin(2*a+6*s)
            along=s+.028*sin(3*a+s)+(.14*(1-abs(side)) if i==0 else 0)
            if s==1:
                along+=.048*sin(3*a)
                z+=.16*side
            if s>=.855:
                y+=width*.49*twist*(s-.855)/.145
                z+=.21*(s-.855)/.145
            row.append(V(p)+u*(.5*length*along)+v*y+Z*(height*.5*z))
            shade=(.48+.52*smoothstep(-.95,.17,up))*(1-pinch*2.4)
            if lite:
                shades.append(tint(c,.81*shade*(.68 if i==0 else 1)))
                continue
            altitude=p[2]+height*.5*z+.031*sin(6*s+2*a+az)
            wet=1-smoothstep(.115,.447,altitude)
            shade=(.23+.77*smoothstep(-.84,.32,up))*(1-pinch*3.3)
            if p[2]<.57 or (p[2]<.71 and abs(p[0])>.51):
                shade*=1-.38*smoothstep(.46,.98,up)
            shade*=.36 if .83<s<.93 else .56 if i==0 or s==.77 else .77 if s==1 else 1
            shades.append(tuple(a*shade*(1-k*wet) for a,k in zip(c,(.78,.83,.89))))
        rows.append(row)
        colors.append(shades)
    normals=[]
    for i,row in enumerate(rows):
        ns=[]
        for j in range(n):
            around=row[(j+1)%n]-row[j-1]
            along=rows[min(i+1,len(rows)-1)][j]-rows[max(i-1,0)][j]
            ns.append(around.cross(along).normalized())
        normals.append(ns)
    for i in range(len(rows)-1):
        for j in range(n):
            k=(j+1)%n
            idx=[(i,j),(i,k),(i+1,k),(i+1,j)]
            binding=not lite and i==8
            face([rows[q][l] for q,l in idx],'jute',c,
                 [((rings[q][0]+1)*.5,t/n) for (q,_),t in zip(idx,(j,j+1,j+1,j))],
                 [normals[q][l] for q,l in idx],
                 [tint(colors[q][l],.23 if binding else .65 if i==len(rings)-3 else 1) for q,l in idx])
    face(rows[0][::-1],'jute',colors=colors[0][::-1])
    face(rows[-1],'jute',colors=colors[-1])


def sandbags():
    start('cover_sandbags',54)
    skirt(1.83,.749,.152,'mud',32)
    for layer in range(5):
        for row in range(2):
            count=5+(layer+row)%2 if layer<2 else 5
            pitch=(3.34-.084*layer)/count
            for j in range(count):
                if layer==4 and abs(j-(count-1)/2)<.91:
                    continue
                x=(j-(count-1)/2)*pitch+rand(-.025,.025)+.058*(-1)**(layer+row)
                y=-.47+.206*x*x+.395*row+rand(-.017,.017)
                az=atan2(.412*x,1)+rand(-.068,.068)
                c=tint(rng.choice([(.97,.96,.91),(.76,.84,.71),(.94,.84,.71)]),
                       [.76,.9,.93,.98,1][layer]*rand(.86,1.04))
                bag((x,y,.139+layer*.171+rand(-.009,.009)),pitch*1.146/cos(az),
                    rand(.445,.478),rand(.215,.233),az+pi*((j+row+layer)%2),c)
    for side in (-1,1):
        x=side*1.05
        beam((x,.34,.005),(x+side*.046,.44,.85),.125,.083,'wood',(.49,.39,.27),.014,X)
    box((0,.389,.181),(.73,.393,.334),'wood',OLIVE,.016)
    for j in range(4):
        box((0,.235+j*.101,.36),(.75,.095,.036),'wood',tint(OLIVE,rand(.85,1.12)))
    for x in (-.247,.247):
        box((x,.39,.389),(.056,.424,.037),'wood',OLIVE)
        box((x,.596,.196),(.056,.025,.35),'wood',OLIVE)
        box((x,.613,.30),(.07,.015,.117),'steel')
    box((0,.6,.198),(.17,.018,.034),'steel')
    for j in range(32):
        x=rand(-1.55,1.55)
        y=(-.654 if j<24 else .092)+.194*x*x
        bank=j%3==0
        r=rand(.122,.212) if bank else rand(.033,.092)
        rock((x,y+rand(-.064,.053),0),(r,r*.81,r*rand(.74,1.14)),
             'mud',tint(WHITE,rand(.56,.94)),5)


def hedgehog():
    start('cover_hedgehog',45)
    # Three mutually perpendicular axes, with matching rolled sections at the feet.
    half=.975
    axes=[V((sqrt(2/3)*cos(a),sqrt(2/3)*sin(a),sqrt(1/3)))
          for a in (tau*j/3+pi/12 for j in range(3))]
    o=Z*(half/sqrt(3)+.087)
    profile=i_profile(.19,.196,.023)
    for j,w in enumerate(axes):
        u=axes[(j+1)%3]
        v=w.cross(u).normalized()
        # Each flange is clipped to the foot plate. Small bevels expose the
        # torch-cut end grain on the opposite end without weakening the web.
        rings=[]
        for sign,bevel in [(-1,0),(1,0),(1,1)]:
            row=[]
            for k,(x,y) in enumerate(profile):
                cut=.015*sin(k*4+j)+.092*x+.067*y
                t=sign*half if sign<0 else half+cut-.009*(1-bevel)
                p=o+w*t+(u*x+v*y)*(1-.072*bevel)
                p.z=max(.024,p.z)
                row.append(p)
            rings.append(row)
        for k in range(len(profile)):
            for i in (0,1):
                low,high=rings[i:i+2]
                col=(.81,.66,.53) if k in (3,5,9,11) else WHITE
                face([low[k-1],low[k],high[k],high[k-1]],'oxide' if i else 'steel',col)
        # Split the web and both flanges explicitly. A generic triangulator
        # can span three collinear vertices along the inside of a flange.
        for tri in [(0,1,3),(1,2,3),(0,3,10),(0,10,11),(10,3,4),(10,4,9),
                    (7,8,9),(7,9,4),(7,4,6),(6,4,5)]:
            face([rings[0][k] for k in reversed(tri)],'oxide')
            face([rings[-1][k] for k in tri],'oxide',(.94,.82,.68))

        radial=V((w.x,w.y,0)).normalized()
        perp=Z.cross(radial)
        foot=-radial*(half*sqrt(2/3)-.036)
        section(foot,foot+Z*.03,rect(.382,.324,.032),'steel',(.76,.72,.65),radial)
        for side in (-1,1):
            root=foot+perp*side*.056+Z*.028
            section(root+perp*.01,root-perp*.01,
                    [(-.115,0),(.135,0),(.094,.143),(-.025,.088)],'oxide',u=radial)
            pipe([root+radial*t+Z*.004 for t in (-.118,.048,.137)],.009,'oxide')

        # The three axes also define the planes of the six gussets. Each one
        # overlaps a flange of one beam and both flange edges of its neighbour.
        plate=[(-.29,-.081),(-.081,-.29),(.081,-.29),(.29,-.081),
               (.29,.081),(.081,.29),(-.081,.29),(-.29,.081)]
        for side in (-1,1):
            d=v*side
            mid=o+d*.094
            section(mid,mid+d*.022,plate,'steel',(.83,.79,.72),w)
            for sign in (-1,1):
                for axis,across in [(w,u),(u,w)]:
                    p=mid+d*.021+axis*sign*.228+across*.044
                    rod(p,p+d*.009,.034,'oxide',n=10)
                    rod(p+d*.008,p+d*.033,.026,'steel',n=6,smooth=False)
                    rod(p+d*.032,p+d*.041,.013,'oxide',n=6)
                    p=mid+d*.021+axis*sign*.18-across*.044
                    lathe(p,d,[(0,.021),(.009,.02),(.015,.012)],'oxide',WHITE,6,caps='top')
                path=[mid+w*(sign*(.289+rand(-.002,.002)))+u*(i*.019-.076)+d*.005
                      for i in range(9)]
                pipe(path,.009,'oxide',(.57,.49,.43),n=5)

    # Coils terminate on two tight turns around the actual I-section corners.
    a,b=[o+w*.838 for w in axes[:2]]
    e,f,h=basis(b-a)
    wire=[]
    for i in range(163):
        t=i/162
        r=.225+.054*sin(t*3*pi)+.018*cos(t*7*pi)
        wire.append(a.lerp(b,t)+r*(e*cos(t*9*tau)+f*sin(t*9*tau))-Z*(.115*sin(pi*t)))
    pipe(wire,.0042,'zinc',n=5)
    for j,anchor in enumerate((a,b)):
        w,u=axes[j],axes[j+1]
        v=w.cross(u)
        wrap=[anchor+.133*(u*cos(k*tau/16)+v*sin(k*tau/16))+w*(k-16)*.0025
              for k in range(33)]
        pipe(wrap+[wire[-1 if j else 0]],.0042,'zinc',n=5)
    for i in range(2,len(wire)-1,4):
        p=wire[i]
        d=(wire[i+1]-wire[i-1]).normalized()
        k=d.cross(h).normalized()
        # Stamped razor pairs, with hooked tips and a common crimp on the core.
        for s in (-1,1):
            poly=[p+d*x*s+k*y*s for x,y in [(-.016,-.002),(.014,-.002),
                  (.029,.036),(.002,.019),(-.002,.009)]]
            face(poly,'zinc')
            face(poly[::-1],'zinc')
        pipe([p-d*.011,p+d*.011],.0065,'steel',n=5)


def jersey():
    start('cover_jersey',208)
    cuts=IMPACTS
    # Develop the front, crown and rear as a continuous folded strip.
    trace=[(-.32,0),(-.32,.075),(-.3025,.10),(-.1415,.33),(-.089,.915),
           (-.068,.945),(.068,.945),(.089,.915),(.1415,.33),(.3025,.10),(.32,.075),(.32,0)]
    scuppers=[-1.04,-.68,.68,1.04]
    grid_x=[round(-1.6+i*3.2/56,5) for i in range(57)]
    columns=sorted(scuppers+[x for x in grid_x if min(abs(x-v) for v in scuppers)>.018])
    rows=[]
    for i,steps in enumerate([1,1,8,17,1,4,1,2,1,1,1]):
        p,q=V(trace[i]),V(trace[i+1])
        for j in range(steps):
            rows.append((*p.lerp(q,j/steps),i))
    rows.append((*trace[-1],11))
    def point(x,row):
        y,z,i=rows[row]
        # Break grid alignment without perturbing the F-profile or scupper edges.
        if 2<=i<=5 and abs(x)<1.415 and rows[row-1][2]==i:
            if abs(abs(x)-1.04)>.071 and abs(abs(x)-.68)>.055:
                x+=rand(-.018,.018)
            if i in (2,3):
                dz=rand(-.011,.011)
                z+=dz
                y+=dz*(.7 if i==2 else .08974)
        t=0
        for cx,cz,w,h,depth in cuts:
            d=hypot((x-cx)/w,(z-cz)/h)
            if i==5:
                d=hypot((x-cx)/w,(y+.068)/.106+(z-cz)/h)
            if i<=5:
                rim=1-d+.089*sin(7*atan2(z-cz,x-cx))+rand(-.155,.155)
                t=max(t,depth*max(0,min(1,rim*3.55))*rand(.81,1.13))
        if i in (4,5,6):
            # Small losses from the arris, biased towards the lifting ends.
            corner=smoothstep(1.43,1.6,abs(x))
            wear=max(0,sin(45*x+17*y)+.53*cos(83*x-33*y)-.48)
            z-=(.012*wear+.018*corner)*smoothstep(.018,.067,abs(y))
        skin_point=V((x,y,z))
        if i<5:
            y+=t
            z-=t*max(0,(z-.845)*6.7)
        elif i==5:
            z-=t*.81
        return V((x,y,z)),t,skin_point
    grid=[[point(x,j) for j in range(len(rows))] for x in columns]
    def skin(pts,k):
        if k==5:
            face(pts,'spall',colors=[tint(WHITE,.38+.34*smoothstep(.012,.068,abs(p.y)))
                                     for p in pts])
        else:
            face(pts,'road' if k<5 else 'road_back',
                 uv=[(.5+p.x/3.2,.02+.96*p.z/.945) for p in pts])
    def fracture(tri,k):
        # Split each straddling triangle along the actual break. Shared edges
        # get the same lip point regardless of traversal direction.
        outer,inner=[],[]
        for j,(p,t,rest) in enumerate(tri):
            q,u,prev=tri[j-1]
            if (t>.012)!=(u>.012):
                a,b=(q,rest) if t>u else (p,prev)
                lip=a.lerp(b,.29+.12*sin(71*a.x+117*b.z))
                outer.append(lip)
                inner.append((lip,WHITE))
            if t>.012:
                inner.append((p,tint(WHITE,1-.962*smoothstep(.006,.077,t))))
            else:
                outer.append(p)
        if outer:
            skin(outer,k)
        if inner:
            pts,cols=zip(*inner)
            face(pts,'spall',colors=cols)
    for i,(x,xx) in enumerate(zip(columns,columns[1:])):
        hole=.68<abs((x+xx)/2)<1.04
        for j,(y,z,k) in enumerate(rows[:-1]):
            if hole and (k<2 or k>=9):
                continue
            verts=[grid[l][s] for l,s in ((i,j),(i+1,j),(i+1,j+1),(i,j+1))]
            if max(t for _,t,_ in verts)>.012:
                fracture(verts[:3],k)
                fracture(verts[2:]+verts[:1],k)
            else:
                skin([p for p,_,_ in verts],k)
        d,h=(.3025,.10) if hole else (.32,0)
        face([(x,-d,h),(x,d,h),(xx,d,h),(xx,-d,h)],'spall',DARK)
    for side in (-1,1):
        for x,s in [(.68,1),(1.04,-1)]:
            poly=[(-.32,0),(.32,0),(.32,.075),(.3025,.1),(-.3025,.1),(-.32,.075)]
            face([(x*side,y,z) for y,z in (poly if s*side>0 else poly[::-1])],'spall',DARK)
        poly=[p for p,_,_ in grid[0 if side<0 else -1]]
        # End faces have a concave toe. Triangulate in the YZ plane.
        for tri in geometry.tessellate_polygon([[V((p.y,p.z,0)) for p in poly]]):
            a,b,c=[V(poly[t]) for t in tri]
            normal=(b-a).cross(c-a)
            if abs(normal.x)>1e-7:
                face([a,b,c] if normal.x*side>0 else [a,c,b],'spall',(.39,.38,.36))
        x=side*1.6
        for z in (.225,.66):
            pipe([(x,0,z-.059),(x+side*.063,0,z-.059),(x+side*.085,0,z-.036),
                  (x+side*.085,0,z+.036),(x+side*.063,0,z+.059),(x,0,z+.059)],.014,'oxide',n=8)
        rod((x+side*.045,0,.128),(x+side*.045,0,.774),.014,'oxide')
        rod((x+side*.045,0,.765),(x+side*.045,0,.784),.025,'oxide')
    for cx,cz,w,h,_ in cuts:
        def stem(z):
            return -.1415+(.7 if z<.33 else .09)*(z-.33)
        z=min(cz,.882)
        bend=rand(.031,.053)*(-1 if cx<0 else 1)
        def bar(t):
            arc=sin(pi*t)
            k=z+bend*arc*arc+.012*sin(t*tau)
            return V((cx+w*2.16*(t-.5),stem(k)+.055-.079*arc*arc,k))
        pipe([bar(j/10) for j in range(11)],.012,'oxide',n=7)
        for j in range(9):
            t=.18+j*.08
            pipe([bar(t-.008),bar(t+.008)],.015,'oxide',(.72,.61,.49),n=6)
        cross=[]
        for j in range(8):
            t=j/7
            k=z-h*1.11+(min(.929,z+h*1.14)-z+h*1.11)*t
            cross.append((cx+.021+.034*sin(tau*t),stem(k)+.062-.061*sin(pi*t),k))
        pipe(cross,.011,'oxide',n=6)
    for _ in range(31):
        x=rng.choice(cuts)[0]+rand(-.24,.24)
        s=rand(.021,.079)
        rock((x,-rand(.32,.419),0),(s,s*.72,s*.84),'spall',tint(WHITE,rand(.32,.55)),5)


LIMITS={'grain_silo':(16000,28000,6),'rural_house':(12000,22000,6),
        'ruined_trestle':(16000,28000,6),'cover_sandbags':(5000,10000,3),
        'cover_jersey':(3500,7500,2.5),'cover_hedgehog':(4000,8000,2.5)}


def read_glb(path):
    buf=path.read_bytes()
    magic,version,size,jlen,jtype=struct.unpack_from('<4s4I',buf)
    assert magic==b'glTF' and size==len(buf) and version==2 and jtype==0x4e4f534a
    return json.loads(buf[20:20+jlen]),buf[20+jlen:]


def smoothstep(low,high,value):
    t=max(0,min(1,(value-low)/(high-low)))
    return t*t*(3-2*t)


def weather(kind,p,n,c):
    """Low-frequency gravity and exposure effects in metres, before envelope fit."""
    x,y,z=p
    strength=1.
    if asset=='rural_house':
        if kind in ('brick','plaster','wood','cast'):
            strength=.26+.74*smoothstep(.08,.99,z+.065*sin(4*x+3*y))
            if abs(y)>2.42 and z<3.98:
                strength*=1-.47*smoothstep(3.19,3.81,z)
            if y<-2.4 and abs(x)<1.64:
                strength*=1-.37*smoothstep(2.43,2.96,z)
                if kind=='wood' and y<-2.76:
                    strength*=.46+.54*smoothstep(.49,1.28,z)
                if kind=='cast' and y<-2.72:
                    strength*=.66+.17*smoothstep(.08,.51,z)
            if kind=='brick' and z>6:
                strength*=1-.88*smoothstep(6.02,6.58,z+.035*sin(13*x+9*y))
            if kind=='wood' and x>4 and .25<y<2.8:
                strength*=1-.39*smoothstep(1.36,1.96,z+.38*(x-5.216))
        if kind=='roof':
            if n.z<-.4:
                strength=.43
            if z>6.65:
                strength*=.52+.23*smoothstep(6.74,6.89,z)
            if x>3.84 and .18<y<2.86 and 1.8<z<2.55:
                strength*=.62+.38*smoothstep(3.9,5.24,x)
    elif asset=='grain_silo':
        if kind=='brick':
            strength=.23+.77*smoothstep(.61,2.16,z+.12*sin(4*x-3*y))
            strength*=1-.36*smoothstep(7.22,7.86,z)
        if kind=='zinc':
            if 11.2<z<12.02 and min(abs(x-1.29),abs(x-4.94))<1.78:
                strength=.66+.34*smoothstep(11.2,11.9,z)
            if n.z<-.4:
                strength*=.64
    elif asset=='ruined_trestle' and kind in ('stone','gravel'):
        water=smoothstep(.06,1.61,z+.076*sin(4*x+3*y)+.04*cos(7*y))
        if kind=='stone':
            # The collapsed pier retains a shorter stain below the lost bearing.
            top=4.474 if y<0 else 2.72
            fall=max(0,top-z)
            offset=x+.023*sin(6*z+y)
            dx=min(abs(offset-seat) for seat in BEARINGS)
            flow=max(1-smoothstep(.025,.135,dx),
                     .72*(1-smoothstep(.018,.083,abs(dx-.234))))
            rust=(.34*(1-smoothstep(.04,.46,dx))+.66*flow)*(1-smoothstep(.16,2.68,fall))
            patch=smoothstep(-.58,1.66,sin(3*x+1.87*z)+cos(4*y-3*z)+.53*sin(7*x+5*z))
            return tuple(a*(b+(1-b)*water)*(1-rust*r)*(1-patch*m)
                         for a,b,r,m in zip(c,(.29,.31,.205),(.46,.78,.9),(.37,.33,.45)))
        strength=.78+.13*sin(3*x+y)
    elif asset=='cover_jersey' and kind in ('road','road_back','spall'):
        wet=1-smoothstep(.014,.265,z+.018*sin(21*x+4*y))
        return tuple(a*(1-wet*k) for a,k in zip(c,(.55,.61,.69)))
    elif asset=='cover_sandbags' and kind in ('steel','wood'):
        strength=.36+.64*smoothstep(.025,.27,z)
    return tint(c,strength)


def contact_shading():
    """Short-range, deterministic hemisphere occlusion baked into vertex colours."""
    verts=[p for tris in batches.values() for tri,*_ in tris for p in tri]
    tree=BVHTree.FromPolygons(verts,[(i,i+1,i+2) for i in range(0,len(verts),3)],all_triangles=True)
    limit=.135 if resolution==512 else .45
    cache={}
    rays=[]
    for i in range(14):
        a=i*2.39996323
        z=sqrt((i+.5)/14)
        r=sqrt(1-z*z)
        rays.append((r*cos(a),r*sin(a),z))
    def sample(p,n):
        key=(*p,*n)
        if key not in cache:
            e,f,g=basis(n)
            source=p+g*.0015
            occ=0
            for x,y,z in rays:
                dist=tree.ray_cast(source,e*x+f*y+g*z,limit)[3]
                if dist is not None:
                    occ+=1-dist/limit
            cache[key]=1-.68*occ/len(rays)
        return cache[key]
    return sample


def save():
    xyz=np.array([tuple(p) for tris in batches.values() for tri in tris for p in tri[0]])
    lo,hi=xyz.min(0),xyz.max(0)
    center=V(((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]))
    # Fit overall envelopes including eaves, rubble, and coupling pins.
    # Preserve the 640 mm barrier toe and the orthonormal hedgehog axes.
    envelopes={'cover_jersey':(3.2,None,.96),'rural_house':(9.6,7.2,6.8),
               'ruined_trestle':(6.2,15.5,5.4),'cover_sandbags':(3.6,1.35,.92)}
    target=envelopes.get(asset,(None,None,None))
    scale=V(tuple(length/span if length else 1 for length,span in zip(target,hi-lo)))
    normal_scale=V(tuple(1/value for value in scale))
    print(f'Building {asset} ({sum(map(len,batches.values())):,} triangles)',flush=True)
    shade=contact_shading()
    for kind,tris in batches.items():
        index={}
        faces=[]
        uv=[]
        normals=[]
        colors=[]
        for tri,tex,ns,cols in tris:
            faces.append([index.setdefault(tuple((p-center)*scale),len(index)) for p in tri])
            uv.extend(tex)
            normals.extend((n*normal_scale).normalized() for n in ns)
            colors.extend((*tint(weather(kind,p,n,c),shade(p,n)),1.) for p,n,c in zip(tri,ns,cols))
        mesh=bpy.data.meshes.new(asset+'_'+kind)
        mesh.from_pydata(list(index),[],faces)
        mesh.update()
        assert not mesh.validate(verbose=True), f'Invalid source geometry: {mesh.name}'
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv',np.asarray(uv,'f').ravel())
        attr=mesh.color_attributes.new(name='Weathering',type='BYTE_COLOR',domain='CORNER')
        attr.data.foreach_set('color',np.asarray(colors,'f').ravel())
        mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
        mesh.normals_split_custom_set(normals)
        mesh.materials.append(material(kind))
        obj=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.collection.objects.link(obj)
    path=OUT/(asset+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,
        export_apply=True,export_texcoords=True,export_normals=True,export_tangents=True,
        export_materials='EXPORT',export_image_format='JPEG',export_jpeg_quality=88,
        export_vertex_color='ACTIVE',export_draco_mesh_compression_enable=False)
    # Blender exports G/B only. Bind the packed red AO channel to the same sampler.
    doc,binary=read_glb(path)
    for m in doc['materials']:
        slot=m['pbrMetallicRoughness']['metallicRoughnessTexture']
        m['occlusionTexture']={'index':slot['index']}
    s=json.dumps(doc,separators=(',',':')).encode()
    s+=b' '*(-len(s)%4)
    path.write_bytes(struct.pack('<4s4I',b'glTF',2,len(s)+len(binary)+20,len(s),0x4e4f534a)+s+binary)


def verify(name):
    path=OUT/(name+'.glb')
    doc,binary=read_glb(path)
    def array(i):
        a=doc['accessors'][i]
        view=doc['bufferViews'][a['bufferView']]
        size={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
        fmt={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        offset=8+view.get('byteOffset',0)+a.get('byteOffset',0)
        return np.frombuffer(binary,fmt,count=a['count']*size,offset=offset).reshape(-1,size)
    for m in doc['materials']:
        pbr=m['pbrMetallicRoughness']
        for slot in (m['normalTexture'],pbr['baseColorTexture'],pbr['metallicRoughnessTexture']):
            img=doc['images'][doc['textures'][slot['index']]['source']]
            assert img['mimeType']=='image/jpeg' and 'bufferView' in img
            view=doc['bufferViews'][img['bufferView']]
            off=view.get('byteOffset',0)+8
            im=Image.open(io.BytesIO(binary[off:off+view['byteLength']]))
            dim=512 if name.startswith('cover') else 1024
            assert im.size==(dim,dim)
            im.verify()
    positions=[]
    total=bad=0
    for node in doc['nodes']:
        assert not {'rotation','translation','scale','matrix'}.intersection(node)
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            a=p['attributes']
            assert 'COLOR_0' in a and 'NORMAL' in a
            assert 'KHR_draco_mesh_compression' not in p.get('extensions',{})
            idx=array(p['indices']).reshape(-1,3)
            total+=len(idx)
            verts=array(a['POSITION'])
            positions.append(verts)
            tang=array(a['TANGENT'])
            assert np.isfinite(tang).all() and np.linalg.norm(tang[:,:3],axis=1).min()>.9
            uv=array(a['TEXCOORD_0'])[idx].astype(float)
            assert np.isfinite(uv).all()
            ab,ac=uv[:,1]-uv[:,0],uv[:,2]-uv[:,0]
            bad+=int((abs(ab[:,0]*ac[:,1]-ab[:,1]*ac[:,0])<1.e-10).sum())
            v=verts[idx].astype(float)
            assert np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1).min()>1.e-10
    xyz=np.concatenate(positions)
    lo,hi=xyz.min(0),xyz.max(0)
    assert abs(lo[1])<.00001 and max(abs((hi+lo)[[0,2]]))<.0001
    size=path.stat().st_size/1e6
    fmt=lambda v:'('+', '.join(f'{q:6.3f}' for q in v)+')'
    print(f'{path.name:23} {size:5.2f} {total:6d} {len(doc["images"]):5} {bad:5}   {fmt(lo)}  {fmt(hi)}',flush=True)
    low,high,mb=LIMITS[name]
    return .2<size<mb and low<=total<=high and bad==0


def panel(o,e,d,w,h,depth,mat,c=WHITE,bev=0):
    beam(V(o)-Z*h/2,V(o)+Z*h/2,w,depth,mat,c,bev,e)


def surface(origin,u,v,xs,ys,mat,color):
    """Subdivide a plane at stain boundaries, keeping continuous world UVs."""
    rows=[[(origin+u*x+v*y,color(x,y)) for x in xs] for y in ys]
    for a,b in zip(rows,rows[1:]):
        for i in range(len(xs)-1):
            pts,cols=zip(a[i],a[i+1],b[i+1],b[i])
            face(pts,mat,colors=cols)


def pitched(x,y,z,length,run,rise,mat='roof',color=WHITE,seams=20):
    for sign in (-1,1):
        a=V((x,y+sign*run,z))
        b=V((x,y,z+rise))
        beam(a,b,length,.094,mat,color,u=X)
        for i in range(seams+1):
            off=X*(length*(i/seams-.5))+Z*.065
            seam=tint(color,rand(.61,.89))
            beam(a+off,b+off,.028,.049,mat,seam,u=X)
        box(a-Z*.072,(length+.05,.105,.195),'wood',(.54,.44,.36))
        for s in (-1,1):
            off=X*s*(length/2+.012)
            beam(a+off-Z*.032,b+off-Z*.032,.085,.204,'wood',PUTTY,u=X)
    rod((x-length/2-.075,y,z+rise+.025),(x+length/2+.075,y,z+rise+.025),.098,mat,color,10)


def house_window(p,e,d,w,h,shutter=True):
    def trim(a,z,l,b,th,f,c=PUTTY,mat='wood',bev=0):
        panel(p+e*a+Z*z+d*f,e,d,l,b,th,mat,c,bev)
    trim(0,0,w,h,.038,-.177 if shutter else -.026,(.71,.76,.79),'glass')
    for s in (-1,1):
        trim(s*(w/2-.062),0,.118,h,.196,-.089,tint(PINE,.49))
        trim(0,s*(h/2-.053),w,.105,.195,-.092,tint(PINE,.38))
        trim(s*(w/2+.037),0,.10,h+.172,.07,.032,PINE,bev=.012)
        trim(s*(w/2+.04),0,.029,h+.16,.039,.077,PUTTY)
    trim(0,0,.078,h,.101,-.04 if shutter else .021)
    for z in (-h*.142,h*.174):
        trim(0,z,w,.042,.077,-.068 if shutter else .012)
    trim(0,-h/2-.066,w+.36,.13,.31,.065,tint(PUTTY,.69))
    trim(0,-h/2+.006,w+.402,.027,.344,.069,(.64,.62,.56),'roof')
    trim(0,h/2+.055,w+.29,.108,.172,.038,PINE)
    trim(0,h/2+.122,w+.37,.042,.213,.044)
    if not shutter:
        return
    for i in range(12):
        trim((i-5.5)*.113,h/2+.242,.107,.178,.057,.003,tint(WHITE,rand(.79,1.12)),'brick')
    for s in (-1,1):
        angle=rand(.12,.55)
        side=e*s*cos(angle)+d*sin(angle)
        normal=d*cos(angle)-e*s*sin(angle)
        hinge=p+e*s*(w/2+.11)+d*.09
        mid=hinge+side*w*.237
        for i in range(4):
            panel(mid+side*((i-1.5)*w*.118),side,normal,w*.114,h,.051,'wood',tint(PINE,rand(.65,1.12)),.006)
        for t in (-1,1):
            panel(mid+Z*t*h*.345+normal*.036,side,normal,w*.47,.094,.049,'wood',PINE)
            panel(hinge+side*.095+Z*t*h*.345+normal*.068,side,normal,.223,.038,.023,'roof',DARK)
            rod(hinge+Z*(t*h*.345-.076),hinge+Z*(t*h*.345+.076),.022,'roof',DARK,n=6)
        beam(mid-side*w*.185-Z*.386+normal*.037,mid+side*w*.185+Z*.386+normal*.037,
             .044,.087,'wood',tint(PINE,.85),u=normal)


def house_wall(d,dist,half,centers,door=False):
    e=Z.cross(d)
    def slab(a,b,low,high,depth=.265):
        if b-a>.0001 and high-low>.0001:
            origin=d*dist
            xs=[a,b]
            if high==1.12:
                xs=[a,a+.075,a+.17,b-.24,b-.12,b]
            zs=[low]+[z for z in (.78,1.14,3.21,3.49) if low<z<high]+[high]
            def stain(x,z):
                if high!=1.12:
                    return WHITE
                drip=.41 if x in (a+.075,b-.12) else .12
                return tint(WHITE,1-drip*smoothstep(.65,1.12,z))
            surface(origin,e,Z,xs,zs,'plaster',stain)
            front=[origin+e*x+Z*z for x,z in ((a,low),(b,low),(b,high),(a,high))]
            back=[p-d*depth for p in front]
            face(back[::-1],'plaster')
            for i in range(4):
                face([front[i],front[i-1],back[i-1],back[i]],'plaster',(.44,.42,.37))
    edge=-half
    for x in centers:
        entry=door and x==0
        w,h,z=(1.23,2.43,.48) if entry else (1.16,1.53,1.12)
        a,b=x-w/2,x+w/2
        slab(edge,a,.48,3.82)
        slab(a,b,.48,z)
        slab(a,b,z+h,3.82)
        if not entry:
            house_window(d*dist+e*x+Z*(z+h/2),e,d,w,h)
        edge=b
    slab(edge,half,.48,3.82)
    for z,h,th,mat in [(.58,.20,.10,'brick'),(.71,.061,.111,'cast'),(3.47,.17,.088,'brick'),(3.603,.081,.127,'wood')]:
        panel(d*dist+Z*z,e,d,2*half+.13,h,th,mat)
    for s in (-1,1):
        for k in range(17):
            w=.44 if (k+int(d.x!=0))%2 else .288
            panel(d*(dist+.019)+Z*(.789+k*.16)+e*s*(half-w/2+.035),
                  e,d,w,.151,.069,'brick',tint(WHITE,rand(.82,1.1)))
    if abs(d.y):
        for x in (-2.42,2.42):
            p=e*x+d*dist+Z*.255
            panel(p,e,d,.7,.264,.07,'roof',(.14,.12,.1))
            for i in range(7):
                panel(p+e*((i-3)*.089)+d*.05,e,d,.023,.267,.034,'roof')
            panel(p+Z*.149,e,d,.805,.058,.122,'cast')


def house():
    start('rural_house',71)
    box((0,0,.24),(7.98,5.43,.48),'cast',(.46,.43,.38),.064)
    box((0,0,.468),(8.055,5.5,.086),'cast',(.74,.7,.67),.075)
    for s in (-1,1):
        house_wall(Y*s,2.63,3.91,[-2.42,0,2.42],s<0)
        house_wall(X*s,3.91,2.63,[-1.255,1.255])
        # Lapped horizontal gable cladding.
        for i in range(16):
            z=3.815+.146*i
            run=(6.14-z)/.817
            box((s*(3.922+.006*(i%2)),0,z),(.134,2*run,.155),'wood',tint(PINE,rand(.72,1.06)))
        for t in (-1,1):
            beam((s*4.03,t*2.87,3.688),(s*4.03,0,6.06),.104,.148,'wood',PUTTY,u=X)
        house_window(V((s*4.02,0,4.735)),Y*s,X*s,.83,1.032,False)
    pitched(0,0,3.592,8.54,3.07,2.548,seams=24)
    for s in (-1,1):
        for i in range(17):
            x=(i-8)*.51
            beam((x,s*2.49,3.906),(x,s*3.04,3.44),.113,.154,'wood',(.57,.45,.31),u=X)
        y=s*3.156
        arc=[(.096*cos(a*pi/10),-.096*sin(a*pi/10)) for a in range(10,-1,-1)]
        arc += [(.078*cos(a*pi/10),-.078*sin(a*pi/10)) for a in range(11)]
        section((-4.27,y,3.531),(4.27,y,3.531),arc,'roof',(.63,.69,.62),Y)
        for i in range(11):
            box(((i-5)*.792,y,3.463),(.042,.221,.03),'roof',DARK)
        x=3.704*s
        pipe([(x,y,3.50),(x,y,3.25),(x,s*2.79,2.989),(x,s*2.79,.353),(x,s*2.975,.19)],
             .066,'roof',n=10)
        for z in (.57,1.69,2.93):
            rod((x,s*2.79,z),(x,s*2.79,z+.052),.081,'roof',DARK)
    # Dormer cheeks are triangular where the main pitch intersects.
    for s in (-1,1):
        section((s*.833,-1.81,4.637),(s*.896,-1.81,4.637),[(0,0),(1.39,1.14),(0,1.14)],'wood',PINE,Y)
        a,b=V((s*.974,-1.19,5.714)),V((0,-1.19,6.246))
        beam(a,b,1.832,.104,'roof',u=Y)
        beam(a-Y*.932,b-Y*.932,.078,.141,'wood',PUTTY,u=Y)
        for j in range(1,4):
            p=a.lerp(b,j/4)
            beam(p-Y*.913+Z*.061,p+Y*.915+Z*.061,.032,.039,'roof')
    section((0,-1.895,5.69),(0,-1.80,5.69),[(-.89,0),(0,.526),(.89,0)],'wood',PINE,X)
    box((0,-1.817,5.127),(1.743,.145,1.132),'wood',PINE)
    house_window(V((0,-2.002,5.126)),X,-Y,1.224,.94,False)
    # Rain cap, lead flashing and corbelled chimney head.
    box((2.54,.966,5.731),(.641,.625,1.735),'brick')
    for z,w in [(6.29,.719),(6.391,.775),(6.521,.791)]:
        box((2.54,.966,z),(w,w,.118),'brick',(.77,.75,.73),.022)
    beam((2.54,.516,5.795),(2.54,1.424,5.051),.85,.093,'roof',DARK,u=X)
    for a in (-1,1):
        for b in (-1,1):
            box((2.54+a*.267,.966+b*.267,6.685),(.046,.046,.252),'roof',DARK)
        beam((2.54+a*.472,.966,6.775),(2.54,.966,6.893),.94,.046,'roof',(.37,.32,.28),u=Y)
    # Porch on the south facade.
    aged_trim=(.56,.515,.417)
    for j in range(3):
        h=.48-.16*j
        box((0,-3.23-.242*j,h/2),(2.97-j*.39,1.237+.013*j,h),'cast',(.8,.78,.73),.041)
    box((0,-2.546,1.678),(1.214,.12,2.397),'wood',(.44,.30,.19))
    for x in (-.643,.643):
        box((x,-2.647,1.69),(.136,.21,2.46),'wood',PINE,.017)
    for x in (-.277,.277):
        for z,h in [(1.044,.796),(2.128,1.112)]:
            box((x,-2.621,z),(.475,.065,h),'wood',(.65,.44,.28),.019)
            box((x,-2.663,z),(.375,.037,h-.102),'wood',(.41,.28,.155))
    box((.41,-2.713,1.546),(.078,.043,.25),'roof',DARK)
    rod((.426,-2.756,1.57),(.278,-2.756,1.57),.031,'roof')
    for s in (-1,1):
        x=s*1.302
        lathe((x,-3.738,.48),Z,[(0,.131),(.189,.131),(.24,.101),(.73,.097),(.784,.12),
            (.85,.099),(.91,.068),(1.12,.094),(1.31,.065),(1.947,.083),(2.04,.132),(2.295,.132)],'wood',aged_trim,8,False)
        for direction in (-X*s,Y):
            p=V((x,-3.738,0))
            beam(p+Z*2.75,p+direction*.576+Z*2.75,.124,.187,'wood',PINE)
            for t in (.29,.54):
                beam(p+Z*(2.742-t),p+direction*t+Z*2.742,.065,.076,'wood',PINE)
            for z in (.615,1.353):
                beam(p+Z*z,p+direction*(.73 if direction.x else .977)+Z*z,.092,.084,'wood',PINE)
            for i in range(1,6):
                base=p+direction*((.12 if direction.x else .161)*i)+Z*.645
                lathe(base,Z,[(0,.038),(.18,.037),(.3,.059),(.437,.026),(.65,.04)],'wood',aged_trim,6,False)
    box((0,-3.774,2.804),(3.13,.172,.205),'wood',PINE)
    for i in range(19):
        x=(i-9)*.159
        box((x,-3.831,2.676),(.109,.078,.13+.045*(i%2)),'wood',aged_trim,.016)
    corrugated((-1.655,-4.024,2.92),(1.655,-2.53,3.326),32,'roof')
    for j in range(4):
        box((-.9,-2.844,2.357+j*.073),(.236,.189,.019),'roof',DARK)
    lathe((-.9,-2.819,2.277),Z,[(0,.087),(.053,.111),(.32,.111),(.363,.146)],'glass',(1,.86,.65),10)
    # Birch billets in a plank-sided lean-to.
    for x in (4.072,5.216):
        z=2.362-(x-4.072)*.38
        for y in (.47,2.558):
            box((x,y,z/2),(.107,.107,z),'wood',(.57,.42,.28))
    for y in (.47,2.558):
        for j in range(9):
            box((4.654,y,.169+j*.178),(1.214,.073,.144),'wood',tint(WHITE,rand(.51,.78)))
    beam((3.9,1.537,2.468),(5.436,1.537,1.902),2.521,.084,'roof',(.78,.72,.7),u=Y)
    for i in range(8):
        for j in range(10-i//4):
            p=V((5.198+rand(-.066,.07),.637+.19*j+.078*(i%2),.11+.166*i+rand(-.014,.014)))
            rad=rand(.077,.106)
            length=rand(.83,1.108)
            lathe(p-X*length,X,[(0,rad),(length-.009,rad),(length,rad*.828)],
                  'wood',tint(PUTTY,rand(.64,.96)),7,False,end_color=(1,.89,.7))


def corrugated(low,high,count,mat='zinc'):
    x,y,z=low
    xx,yy,zz=high
    for i in range(count*4):
        a=x+(xx-x)*i/(count*4)
        b=x+(xx-x)*(i+1)/(count*4)
        f,g=[.044 if j%4 in (1,2) else 0 for j in (i,i+1)]
        p=[(a,y,z+f),(b,y,z+g),(b,yy,zz+g),(a,yy,zz+f)]
        c=tint(WHITE,.86 if i%4==3 else 1.)
        face(p,mat,c)
        face([V(pt)-Z*.014 for pt in reversed(p)],mat,tint(c,.59))
        for j,k in ((1,0),(3,2)):
            face([p[j],p[k],V(p[k])-Z*.014,V(p[j])-Z*.014],mat,c)


def industrial_window(p,d,w,h,cols,rows):
    e=Z.cross(d)
    p=V(p)
    panel(p,e,d,w,h,.05,'glass')
    for i in range(cols+1):
        edge=i in (0,cols)
        panel(p+e*w*(i/cols-.5)+d*.041,e,d,.092 if edge else .04,
              h+.09,.115 if edge else .053,'zinc',DARK)
    for j in range(rows+1):
        edge=j in (0,rows)
        panel(p+Z*h*(j/rows-.5)+d*.046,e,d,w,.089 if edge else .04,
              .114 if edge else .063,'zinc',DARK)


def railing(a,b,n,skip_first=False):
    a,b=V(a),V(b)
    for j in range(int(skip_first),n+1):
        p=a.lerp(b,j/n)
        beam(p,p+Z*.92,.043,.043,'zinc',DARK)
    for z in (.45,.895):
        beam(a+Z*z,b+Z*z,.047,.047,'zinc',(.65,.47,.22))


def silo():
    start('grain_silo',104)
    # Jointed apron and elevated dispatch bay.
    box((0,0,.117),(14.5,10.5,.234),'apron',(.56,.53,.47),.106)
    drums=[(x,y) for x in (1.29,4.94) for y in (-.806,2.862)]
    for i in range(6):
        for j in range(4):
            x,y=(i-2.5)*2.412,(j-1.5)*2.62
            col=tint(WHITE,rand(.67,.84))
            # Open top: the subdivided apron is the slab surface itself.
            section((x,y,.225),(x,y,.297),rect(2.393,2.6),'apron',col,X,False)
            def footprint(u,v):
                px,py=x+u,y+v
                dist=min(hypot(px-a,py-b) for a,b in drums)
                bay=hypot(max(0,abs(px+3.881)-3.185),max(0,abs(py+.051)-4.495))
                wet=min(smoothstep(1.67,2.76,dist),smoothstep(0,1.16,bay))
                dirt=.14+.71*wet+.055*sin(4*px+3*py)
                return tint((col[0],col[1]*.94,col[2]*.83),dirt)
            steps=7 if i>=2 else 3
            surface(V((x,y,.297)),X,Y,[2.393*(s/steps-.5) for s in range(steps+1)],
                    [2.6*(s/steps-.5) for s in range(steps+1)],'apron',footprint)
    # The canopy and tyre paths leave overlapping wet patches on the raised bay.
    def bay_stain(x,y):
        tracks=min(abs(x+5.22),abs(x+3.31))
        tire=1-smoothstep(.12,.53,tracks)
        wall=1-smoothstep(0,1.35,abs(y+.86))
        return tint((.46,.415,.35),.88-.31*tire-.39*wall+.12*sin(2*x-4*y))
    section((-3.881,-.051,.262),(-3.881,-.051,.65),rect(6.37,8.99),'apron',(.32,.29,.25),X,False)
    surface(V((0,0,.65)),X,Y,[-7.066,-6.3,-5.71,-5.22,-4.8,-3.77,-3.31,-2.85,-1.7,-.696],
            [-4.546,-4.1,-3.45,-2.8,-2.2,-1.6,-.86,-.51,1.4,3.65,4.444],'apron',bay_stain)
    for x in (-6.32,-4.81,-3.25,-1.53):
        box((x,-4.564,.517),(.32,.088,.23),'zinc',DARK,.022)
    section((-.732,-2.729,.295),(-.732,-4.475,.295),
            [(0,0),(3.102,0),(0,.356)],'apron',(.42,.39,.34),X)
    for x in (3.04,4.935,6.326):
        box((x,-4.464,.403),(.93,.244,.23),'cast',(.88,.82,.64),.065)
        for s in (-1,1):
            box((x+s*.268,-4.464,.524),(.108,.201,.02),'zinc',DARK)
    for x in (1.29,4.94):
        for y in (-.806,2.862):
            p=V((x,y,0))
            rings=[(.295,1.758),(.775,1.758),(.855,1.70),(1.25,1.70),(1.82,1.70)]
            for z in POUR_RINGS:
                rings.append((z-.38,1.70))
                rings.extend([(z-.048,1.70),(z,1.676),(z+.043,1.70)])
            rings.append((11.256,1.70))
            if x>4 and y<0:
                rings.extend((z+off,1.70) for z in LADDER_FEET for off in (0,.075))
                rings.sort()
            lathe(p,Z,rings,'cast',tint(WHITE,rand(.88,1)),36,repeat=3)
            for j in range(8):
                v=V((cos(j*pi/4),sin(j*pi/4),0))
                beam(p+v*1.705+Z*.82,p+v*1.705+Z*11.262,.071,.046,'zinc',(.39,.39,.36),u=Z.cross(v))
            lathe(p,Z,[(11.221,1.749),(11.361,1.749),(11.68,1.035),(12.015,.284)],
                  'zinc',(.92,.9,.84),36,repeat=5)
            for j in range(12):
                v=V((cos(j*pi/6),sin(j*pi/6),0))
                beam(p+v*1.744+Z*11.373,p+v*.231+Z*12.059,.038,.048,'zinc')
            lathe(p,Z,[(11.953,.257),(12.225,.257),(12.267,.347),(12.413,.066)],'zinc',DARK,12)
    # Access landing between the last ladder rung and the service walk.
    box((4.56,-2.22,11.852),(1.286,1.088,.114),'zinc',(.54,.52,.47))
    for x in (4.062,5.085):
        beam((x,-2.653,11.817),(x,-2.181,10.898),.087,.092,'zinc',DARK)
    railing((3.969,-2.717,11.91),(3.969,-1.702,11.91),2)
    railing((5.145,-2.717,11.91),(5.145,-1.702,11.91),2)
    # Fixed ladder and rolled flat-bar cage on the leading silo.
    x,y=4.94,-2.703
    for s in (-1,1):
        box((x+s*.303,y,6.11),(.049,.065,11.61),'zinc',(.53,.44,.33))
        for z in LADDER_FEET:
            box((x+s*.303,y+.151,z),(.052,.347,.053),'zinc',DARK)
    for j in range(38):
        box((x,y,.615+j*.298),(.633,.042,.044),'zinc',(.63,.58,.48))
    def cage(a,z):
        return (x+.429*cos(a),y-.459*sin(a),z)
    for j in range(9):
        pipe([cage(pi*i/12,2.94+j*1.091) for i in range(13)],.025,'zinc',(.59,.42,.23),4)
    for j in range(7):
        beam(cage(pi*j/6,2.93),cage(pi*j/6,11.70),.031,.038,'zinc',(.62,.52,.35))
    # Interconnecting steelwork, covered conveyor and lateral service bridges.
    for s in (-1,1):
        y=1.03+s*.676
        girder((-3.8,y,11.526),(6.65,y,11.526),.19,.377,.042,'zinc',DARK)
        for j in range(13):
            x=-3.783+.798*j
            beam((x,y,11.415),(x+.79,y,10.715 if j<6 else 11.714),.054,.053,'zinc',DARK)
        girder((-3.767,y,10.671),(1.346,y,10.671),.13,.146,.026,'zinc',DARK)
        for j in range(6):
            x=-3.776+.8*j
            beam((x,y,10.693),(x+.793,y,11.446),.055,.052,'zinc',DARK)
        for j in range(6):
            industrial_window((-2.921+1.568*j,y+s*.057,12.624),Y*s,1.306,.689,3,2)
        for x in (-3.652,-2.341):
            girder((x,y,7.907),(x,y,11.594),.151,.15,.03,'zinc',DARK)
    box((1.428,1.03,11.798),(10.588,1.49,.181),'zinc',(.48,.48,.43))
    box((1.428,1.03,12.602),(10.52,1.349,1.582),'zinc',(.67,.64,.58))
    for j in range(66):
        x=-3.783+j*.16
        for y in (.33,1.73):
            box((x,y,12.048),(.044,.072,.411),'zinc',(.53,.50,.45))
    for s in (-1,1):
        beam((1.42,1.03+s*.903,13.334),(1.42,1.03,13.739),10.96,.099,'zinc',(.64,.65,.61),u=X)
    for x in (1.29,4.94):
        for s in (-1,1):
            p=V((x,1.03,0))
            a=p+Y*s*.554+Z*12.46
            b=p+Y*s*1.687+Z*11.884
            rod(a,b,.159,'zinc',n=12)
            for t in (.146,.865):
                rod(a.lerp(b,t),a.lerp(b,t+.05),.202,'zinc',DARK)
            box((x-.612,1.03+s*1.738,12.066),(.639,2.207,.116),'zinc')
            railing((x-.912,1.03+s*.676,12.12),(x-.912,1.03+s*2.836,12.12),3)
            for k in range(3):
                beam((x-.818,1.03+s*(.72+k*.686),12.049),
                     (x-.818,1.03+s*(1.383+k*.686),11.556),.071,.077,'zinc',DARK)
    # Brick mill block with inset window bays framed by piers and cast spandrels.
    for s in (-1,1):
        for d,dist,half in [(Y*s,2.354,2.574),(X*s,2.574,2.354)]:
            e=Z.cross(d)
            origin=V((-4.281,1.651,0))+d*dist
            xs=sorted({-half,0,half}|{sign*(half*.5+off) for sign in (-1,1)
                      for off in (-1.056,-.92,-.79,0,.71,.87,1.023)})
            def runoff(x,z):
                dx=abs(abs(x)-half*.5)
                stream=max(0,1-abs(dx-.9)*6)
                wet=max(smoothstep(7.14,7.87,z),max(0,1-abs(z-3.96)*2.9))
                for sill in ((4.83,) if d.y<0 else (1.54,4.83)):
                    if z<=sill:
                        wet=max(wet,smoothstep(sill-1.19,sill,z)*(.34+.84*stream))
                return tint(WHITE,1-.64*wet)
            surface(origin,e,Z,xs,[.648,1.06,1.54,1.79,2.16,3.59,3.96,4.27,
                                  4.83,5.03,7.24,7.89],'brick',runoff)
            for j in (-1,0,1):
                panel(origin+e*j*half+Z*4.239+d*.06,e,d,.248,7.215,.258,'brick')
            for z in (2.68,5.967):
                if d.y<0 and z<4:
                    continue
                for j in (-1,1):
                    p=origin+e*j*(half*.5)+Z*z
                    industrial_window(p+d*.041,d,1.76,1.946,4,3)
                    for t in (-1,1):
                        panel(p+Z*t*1.068+d*.093,e,d,2.023,.154,.263,'cast')
    for z in (4.106,7.912):
        box((-4.281,1.651,z),(5.687,5.222,.212),'cast',(.76,.76,.73),.061)
    box((-4.28,1.65,8.071),(5.472,5.01,.119),'zinc',DARK)
    railing((-6.954,-.821,8.131),(-6.954,4.141,8.131),5)
    railing((-6.954,-.821,8.131),(-1.6,-.821,8.131),6,True)
    # Shutter slats and channel tracks.
    box((-4.269,-.905,2.263),(3.61,.13,3.211),'zinc',(.44,.5,.49))
    for j in range(21):
        box((-4.269,-.999,.738+.148*j),(3.626,.054,.055),'zinc',(.29,.33,.33))
    for s in (-1,1):
        box((-4.269+s*1.856,-.994,2.309),(.132,.168,3.292),'zinc',DARK)
    # Cyclone separator and return duct beside the loading door.
    p=V((-1.305,-1.597,0))
    lathe(p,Z,[(2.215,.115),(2.538,.115),(3.91,.596),(5.734,.596),(5.967,.233)],'zinc',(.7,.68,.62),18)
    for z in (3.91,5.657):
        rod(p+Z*z,p+Z*(z+.091),.625,'zinc',DARK,16)
    pipe([p+Z*5.957,p+Z*6.421,p+Z*6.638-X*.232,(-2.487,-1.597,6.638),
          (-2.703,-1.36,6.638),(-2.703,-.561,6.638)],.192,'zinc',n=12)
    pipe([p+X*.33+Z*4.906,(-.976,-.141,4.906),(-1.238,.156,4.906),(-1.81,.156,4.906)],.204,'zinc',n=10)
    for s in (-1,1):
        beam(p+X*s*.5+Z*.65,p+X*s*.5+Z*4.005,.078,.078,'zinc',DARK)
    # Open-web canopy, fascia and retractable truck spout.
    corrugated((-7.162,-4.507,3.874),(-1.863,-.847,4.452),31)
    for x in (-6.843,-2.152):
        girder((x,-4.179,.654),(x,-4.179,3.884),.202,.19,.036,'zinc',DARK)
        box((x,-4.179,.708),(.347,.336,.115),'cast')
        beam((x,-4.394,3.86),(x,-.834,4.386),.103,.116,'zinc',DARK)
        beam((x,-4.304,3.472),(x,-.794,3.974),.077,.08,'zinc',DARK)
        for i in range(8):
            beam((x,-4.307+i*.43,3.47+.066*i+.37*(i%2)),
                 (x,-4.307+(i+1)*.43,3.536+.066*i+.37*((i+1)%2)),.064,.064,'zinc',DARK)
    for j in range(4):
        box((-4.491,-4.309+j*1.104,3.829+j*.172),(5.245,.075,.098),'zinc',DARK)
    lathe((-4.495,-2.561,0),Z,[(2.608,.224),(3.204,.224),(3.837,.586),(4.082,.586)],'zinc',(.51,.49,.41),14)
    for j in range(4):
        rod((-4.495,-2.561,2.658+j*.13),(-4.495,-2.561,2.705+j*.13),.252,'zinc',DARK)
    for j in range(4):
        for i in range(5-j%2):
            bag((-6.42+i*.572+.27*(j%2),-4.192+rand(-.025,.025),.762+j*.182),
                .686,.44,.245,rand(-.09,.09)+pi*(i%2),tint(WHITE,rand(.66,.92)),True)
        for i in range(2):
            bag((-6.703,-3.731+i*.56+.09*(j%2),.762+j*.182),.68,.46,.246,
                pi/2+rand(-.1,.1),tint(WHITE,rand(.62,.88)),True)


def pier(y,broken):
    # Battered courses follow a polygonal cutwater on the upstream (west) end.
    outline=[(-2.85,0),(-1.689,-.923),(1.645,-.923),(2.109,-.62),
             (2.224,0),(2.109,.62),(1.645,.923),(-1.689,.923)]
    courses=7 if broken else 11
    # Sample the centre and two rivulet edges at each seat on both elevations.
    lines=[x+dx for x in BEARINGS for dx in (-.36,-.235,-.13,0,.13,.235,.36)]
    def stained_face(poly,col):
        a,b,c,d=poly
        left,right=(a.x+d.x)/2,(b.x+c.x)/2
        cuts=[0,1]
        if abs(right-left)>.1:
            cuts.extend((x-left)/(right-left) for x in lines
                        if min(left,right)+.008<x<max(left,right)-.008)
        cuts.sort()
        for l,r in zip(cuts,cuts[1:]):
            face([a.lerp(b,l),a.lerp(b,r),d.lerp(c,r),d.lerp(c,l)],'stone',col)
    for j in range(courses):
        z=.068+.378*j
        scale=1.013-j*.021
        base=[V((x*scale,y+dy*scale,z)) for x,dy in outline]
        top=[V((x*(scale-.021),y+dy*(scale-.021),z+.378)) for x,dy in outline]
        color=tint(WHITE,rand(.94,.98))
        if broken and j>=5:
            color=tint(color,.66 if j==5 else .48)
        for i in range(len(outline)):
            a,b=base[i-1],base[i]
            c,d=top[i-1],top[i]
            pieces=5 if (a-b).length>2 else 2
            for l in range(pieces):
                low,hi=l/pieces,(l+1)/pieces
                v,w=a.lerp(b,low),a.lerp(b,hi)
                r,s=c.lerp(d,low),c.lerp(d,hi)
                if broken and j==6:
                    r+=Z*rand(-.295,.255)
                    s+=Z*rand(-.295,.255)
                off=(w-v).cross(Z).normalized()*rand(.013,.046)
                poly=[v+off+Z*.01,w+off+Z*.01,s+off-Z*.009,r+off-Z*.009]
                col=tint(color,rand(.95,1.01))
                stained_face(poly,col)
                for t in range(4):
                    face([poly[t],poly[t-1],(v,w,s,r)[t-1],(v,w,s,r)[t]],'stone',tint(col,.51))
                if j==courses-1:
                    face([r,s,(0,y,z+.31)],'stone',col)
    if broken:
        for _ in range(19):
            x=rand(-1.844,1.71)
            p=(x,y+rand(-.585,.585),2.324)
            rock(p,(rand(.198,.491),rand(.177,.351),rand(.377,.704)),'stone',tint(WHITE,rand(.32,.78)))
        for i in range(11):
            x=rand(-1.61,1.464)
            p=V((x,y+rand(-.697,.619),2.404))
            v=p+Z*rand(.517,1.164)+X*rand(-.242,.293)
            rod(p,v,.033,'oxide',n=6)
            rod(v-Z*.083,v,.069,'oxide',n=6,smooth=False)
    else:
        cap=[V((x*.886,y+t*.933,4.474)) for x,t in outline]
        col=(.86,.84,.78)
        for a,b in zip(cap[-1:]+cap[:-1],cap):
            stained_face([a-Z*.282,b-Z*.282,b,a],col)
        stained_face([cap[i] for i in (1,2,6,7)],col)
        for ids in ((7,0,1),(2,3,4,5,6)):
            face([cap[i] for i in ids],'stone',col)
        face([p-Z*.282 for p in reversed(cap)],'stone',tint(col,.47))
        for x in BEARINGS:
            box((x,y,4.521),(.673,1.048,.149),'oxide',DARK,.071)
            for dy in (-.272,.272):
                rod((x-.256,y+dy,4.627),(x+.256,y+dy,4.627),.095,'oxide',n=10)


def sleeper(a,b,damaged=False):
    """A split follows the grain, leaving interlocking slivers on the torn end."""
    a,b=V(a),V(b)
    c=tint((.61,.58,.54),rand(.74,1.03))
    if not damaged:
        beam(a,b,.236,.156,'wood',c,.019)
        return
    u,v,w=basis(b-a)
    root=b-w*rand(.12,.24)
    beam(a,root,.226,.151,'wood',c,.014)
    for i in range(7):
        p=root+u*((i-3)*.031)-w*.009
        high=rand(.046,.074)
        tip=p+w*rand(.055,.31)+v*rand(-.037,.049)
        ring=[p+u*x+v*y for x,y in rect(.031,high*2)]
        edge=[tip-u*.012,tip+u*.012]
        col=tint(WHITE,rand(.74,1))
        for j in range(4):
            pts=[ring[j],ring[(j+1)%4]]
            pts+=([edge[1],edge[0]],[edge[1]],[edge[0],edge[1]],[edge[0]])[j]
            tx=.035+i*.058
            uv=[(tx,0),(tx+.054,0),(tx+.048,.86),(tx+.006,.86)]
            root_col=tint(col,.32 if j%2==0 else .56)
            face(pts,'fracture',uv=uv[:len(pts)],colors=[root_col,root_col,col,col][:len(pts)])


def deck(broken):
    # Local coordinates along the railway, with progressive lateral buckling.
    begin,end,div=(.552,7.395,10) if broken else (-7.605,-2.557,8)
    def xyz(x,k,h):
        y=begin+k*(end-begin)
        if broken:
            z=3.328-.483*(y-begin)+.054*sin(4*pi*k)
            return V((x+.216*sin(pi*k)+.19*k,y,z+h+.091*x*sin(k*6.31)))
        return V((x,y,4.621+h-.082*max(0,(k-.757)*4)**2))
    for side in (-1,1):
        x=side*1.276
        twisted([xyz(x,i/div,.245) for i in range(div+1)],i_profile(.31,.509,.047),WHITE)
        for z in (.064,.431):
            twisted([xyz(x+side*.134,i/div,z) for i in range(div+1)],rect(.055,.093),(.77,.73,.68))
        for i in range(div):
            a,b=i/div,(i+1)/div
            # Wide flanges and stiffener pairs flanking the girder web.
            for s in (-1,1):
                beam(xyz(x+s*.07,a,.033),xyz(x+s*.07,a,.472),.123,.051,'oxide',u=X)
            for j in range(3):
                for h in (.064,.431):
                    v=xyz(x+side*.161,a+(j+.39)/(div*3),h)
                    lathe(v-X*side*.036,X*side,[(0,.025),(.055,.021)],'oxide',(.85,.66,.48),5,caps='top')
            # Remnant of a pony truss. The near chord has folded into the ford.
            if broken:
                def node(k):
                    sag=(.30 if side<0 else .93)*k*k
                    return xyz(side*(1.472+.215*k*k),k,.62+1.084*(1-k*.389)-sag+.119*sin(13*k+side))
                apex=node(a)
                base=xyz(side*1.472,a,.413)
                if not (i==6 and side>0):
                    girder(apex,node(b),.164,.177,.032,'oxide',u=X)
                if i%2==0:
                    beam(base,apex,.121,.092,'oxide',u=X)
                beam(base if i%2==0 else apex,node(b) if i%2==0 else xyz(side*1.472,b,.413),
                     .089,.071,'oxide',u=X)
                poly=[(-.146,-.065),(-.041,-.187),(.13,-.082),(.148,.078),(-.132,.096)]
                section(apex-X*.077,apex+X*.077,poly,'oxide',(.71,.64,.56),Y)
                for t in (-.064,.064):
                    u=apex+Y*t+X*side*.079
                    rod(u,u+X*side*.022,.024,'oxide',n=6)
            elif i<5:
                p=xyz(x+side*.341,a,.48)
                beam(p,p+Z*.417,.042,.043,'oxide')
                beam(p+Z*.417,xyz(x+side*.341,b,.897),.042,.037,'oxide')
                beam(xyz(x,a,.4),p,.094,.088,'oxide')
        for h in (0,.461):
            k=0 if broken else 1
            p=xyz(x,k,h)
            for j in range(4):
                a=p+X*(j-2)*.074
                b=a+X*.072
                d=V((rand(-.08,.11),(-1 if broken else 1)*rand(.109,.45),rand(-.215,.101)))
                l,r=a+d*.58,b+d
                strip=[a,b,r,l]
                if broken:
                    strip.reverse()
                face(strip,'oxide',(.97,.75,.54))
                face([pt-Z*.009 for pt in reversed(strip)],'oxide',(.6,.59,.57))
                lip=[l,r,r+d*.17-Z*.004,l+d*.095-Z*.004]
                underside=[r-Z*.009,l-Z*.009,lip[3],lip[2]]
                shear_face(lip[::-1] if broken else lip)
                shear_face(underside[::-1] if broken else underside)
    for j in range(div):
        a,b=j/div,(j+1)/div
        girder(xyz(-1.27,a,.281),xyz(1.27,a,.281),.148,.232,.031,'oxide',u=Y)
        for s in (-1,1):
            beam(xyz(-1.25*s,a,.163),xyz(1.25*s,b,.163),.091,.065,'oxide')
    # Uneven axe-hewn sleepers. Gaps near the shear reveal the cross-bracing.
    count=13 if broken else 10
    for j in range(count):
        if broken and j in (1,8):
            continue
        k=(j+.28)/count
        skew=rand(-.021,.027) if broken else rand(-.008,.008)
        shift=rand(-.139,.161) if broken else 0
        a,b=xyz(-1.561+shift,k+skew,.574),xyz(1.561+shift,k-skew,.574)
        damaged=j<4 if broken else j>=count-3
        sleeper(a,b,damaged)
        for side in (-1,1):
            p=xyz(.763*side,k-skew*.48*side,.657)
            box(p,(.318,.206,.034),'oxide',(.39,.33,.27))
            for t in (-1,1):
                lathe(p+X*t*.123,Z,[(0,.019),(.043,.019),(.047,.033),(.065,.032)],
                      'oxide',(.71,.64,.55),5,False,'top')
    for side in (-1,1):
        x=side*.763
        path=[xyz(x,i/div,.738) for i in range(div+1)]
        if broken:
            p=path[0]
            path=[p+V((side*.386,-1.048,-.256)),p+V((side*.198,-.596,.131))]+path
        else:
            p=path[-1]
            path.extend(p+V((side*.317*t*t,t*(1.423 if side<0 else 1.846),-1.447*t*t-.167*t))
                        for t in (.203,.424,.661,.86,1))
        tear=0 if broken else -1
        twisted(path,i_profile(.132,.161,.035),(.84,.82,.76),tear=tear)
        twisted([p+Z*.083 for p in path],rect(.082,.026),WHITE,'steel',tear)


def trestle():
    start('ruined_trestle',911)
    skirt(3.086,7.735,.175,'gravel',76)
    for _ in range(105):
        y=rand(-7.41,7.41)
        x=rand(-2.972,2.972)*(1-abs(y/7.753)**3)**.334
        r=rand(.064,.269)
        rock((x,y,.042),(r,r*rand(.54,1.05),r*rand(.55,1.198)),'gravel',
             tint(WHITE,rand(.61,1)),n=5)
    pier(-4.8,False)
    pier(1.788,True)
    for _ in range(34):
        a=rand(0,tau)
        x,y=2.337*cos(a),1.607+rand(1.153,2.672)*sin(a)
        box((x,y,.225),(rand(.31,.643),rand(.265,.475),rand(.267,.411)),
            'stone',tint(WHITE,rand(.49,.876)),.063,rand(-.86,.9))
    for j in range(5):
        x=rand(-2.25,2.25)
        sleeper((x,-1.647,.173),(x+rand(-.843,.371),rand(-.075,.711),.202),True)
    deck(False)
    deck(True)


def main():
    for build in (silo,house,trestle,sandbags,jersey,hedgehog):
        build()
        save()
    print('\nGLB                     MB    Tris  Maps BadUV   Min (X, Y, Z) metres       Max (X, Y, Z) metres')
    results=[verify(name) for name in LIMITS]
    assert all(results), 'Asset outside budget or invalid UVs'
    print('Verified six centered Y-up landmarks with embedded JPEG PBR maps.')


if __name__=='__main__':
    main()
