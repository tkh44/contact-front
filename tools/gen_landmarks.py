"""IRON CROSSING | Siversk Bridge, map 01. Run with Blender 4.5 --background --python.
All distances in metres. Meshes and packed JPEGs are built entirely in memory.
"""
import io
import json
import math
import random
import struct
from pathlib import Path
from math import sin, cos, pi, sqrt, atan2, hypot, tau
import bpy
import numpy as np
from PIL import Image, ImageDraw
from mathutils import Vector as V, geometry
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'models'
X, Y, Z = V((1,0,0)), V((0,1,0)), V((0,0,1))
rng = random.Random()
rand = rng.uniform
clip = np.clip
WHITE = (1., 1., 1.)
DARK = (.19,.21,.21)
OLIVE = (.42,.52,.34)
TEAL = (.19,.49,.47)
CREAM = (1.13,1.08,.9)


def tint(c, f):
    return tuple(a*f for a in c)


def texture(kind, n):
    """Periodic fields in UV space. Height derivatives use the glTF +Y convention."""
    r = np.random.default_rng(7100 + sum(map(ord,kind)))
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
    if kind in ('cast','road','stone','gravel','mud','spall','plaster'):
        streak = field(132,6)*.45+field(43,3)*.6
        stain = clip(streak*.48+cloud*.28-.2,0,1)
        rgb = add((164,158,143),17*fb+6*grit-24*pits-23*stain)
        h = .13*med+.12*fine+.07*grit-.43*pits
        if kind=='cast':
            joint = clip(1.4-ridge(y*3)*65+fine*.17,0,1)
            ties = clip(1.2-18*np.hypot(ridge(x*5),ridge(y*6-.32)),0,1)
            rgb = add(rgb,-22*joint-37*ties-9*streak+6*field(21,1))
            h -= .5*joint+.8*ties
        elif kind=='plaster':
            loss=clip((fb+.21*grit-.53)*6,0,1)
            rgb=mix(add((215,200,168),12*fb+5*grit-22*stain),rgb-25,loss)
            h=h*.55-loss*.7
        elif kind in ('stone','gravel','mud','spall'):
            # Jittered periodic stone cells, gaps and worn bevels.
            freq={'stone':6,'gravel':29,'mud':42,'spall':22}[kind]
            u,v=x*freq,y*(freq*2 if kind=='stone' else freq)
            if kind=='stone':
                v=v+.027*fine+.016*grit
                u=u+.5*(np.floor(v)%2)+.021*med+.015*grit
                d=np.minimum(ridge(u)*1.8,ridge(v))
                val=r.uniform(-1,1,(2*freq,freq))[np.floor(v).astype(int)%(2*freq),np.floor(u).astype(int)%freq]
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
            edge=clip(d*10,0,1)
            bg={'gravel':(105,99,85),'mud':(92,72,48),'stone':(146,138,120),'spall':(129,121,106)}[kind]
            rgb=add(bg,24*val+18*fb+8*grit-30*(1-edge))
            rgb=mix(rgb,(65,70,43),clip(stain+cloud*.4-.38,0,.68))
            ao=.73+.27*edge
            h=h*.74+edge*.97+.32*val
            rough=.61+.071*med+.026*fine if kind!='mud' else .87+.06*med
        elif kind=='road':
            # One full front elevation, with sun-bleached stencil and rubber transfer.
            ends=(abs(x-.5)>.353)&(y>.073)&(y<.69)
            worn=clip(1.23+.43*fb+.24*grit-1.2*pits,0,1)
            bands=mix((40,39,32),(225,169,42),clip(80*(((x*11-y*2.6)%1)-.5),0,1))
            rgb=mix(rgb,add(bands,13*fb+6*grit),ends*worn)
            for cx,cy,rad in [(.26,.23,.053),(.57,.57,.07),(.78,.09,.037),(.43,.74,.05)]:
                drip=clip(1-abs(x-cx+.002*med)/rad*3,0,1)*clip((y-cy)*5,0,1)
                rgb=mix(rgb,(105,51,24),drip*clip(.48+streak*.33,0,1))
            for a,b in [(.34,.55),(.68,.71)]:
                k=y-b+.35*(x-a)+.007*fine
                rub=clip(1-abs(k)*8,0,1)*clip(1-abs(x-a)*4,0,1)
                rgb=mix(rgb,(22,22,20),rub*clip(.73+.29*field(9,200)+.14*grit,0,1))
            h-=.15*marks(320,9)
    elif kind=='brick':
        v=y*28+.027*fine+.028*grit
        u=x*9+.5*(np.floor(v)%2)+.009*fine+.011*grit
        lot=r.uniform(-1,1,(28,9))[np.floor(v).astype(int)%28,np.floor(u).astype(int)%9]
        edge=clip((np.minimum(ridge(u)*3,ridge(v))-.038)*18,0,1)
        rgb=mix(add((170,158,134),18*fb),add((151,77,49),lot*23+17*fb+6*grit-14*pits),edge)
        rgb=add(rgb,-12*field(80,4)-7*med)
        h=.85*edge+.15*fine+.12*grit-.22*pits+.1*lot
        ao=.82+.18*edge
    elif kind in ('steel','zinc','roof','oxide'):
        scratch=marks(n*2,n*.009)
        salt=field(240)
        m=fb+.18*salt+.08*grit+.19*field(76,5)
        threshold={'steel':.34,'zinc':.97,'roof':.72,'oxide':-.2}[kind]
        rust=clip((m-threshold)*5,0,1)
        base={'steel':(71,78,66),'zinc':(145,152,148),'roof':(69,105,99),'oxide':(78,75,64)}[kind]
        rgb=mix(add(base,15*fb+6*grit+6*salt),add((144,68,31),19*fine-28*fb+8*grit),rust)
        rgb=mix(rgb,(184,175,152),scratch*.68)
        metal=clip((.72 if kind!='roof' else .49)-.66*rust+.4*scratch+.06*salt,0,1)
        rough=.45+.37*rust+.07*fb-.16*scratch
        h=(.06*grit+.06*salt+.17*fine)*(.38+rust)+.36*rust-.32*scratch
    elif kind=='wood':
        flow=x+.009*field(7,4)+.005*field(24,3)
        fibre=field(n//2,7)*.58+field(91,5)*.7
        grain=np.sin(flow*tau*80+fibre)
        cracks=clip((fibre-1.59)*2.4,0,1)
        rgb=add((179,151,115),18*fb+12*fibre+6*grain+5*grit-53*cracks)
        h=.13*fibre+.095*grain-.52*cracks+.05*grit
    elif kind=='jute':
        u=x*82+.11*med
        v=y*74+.11*field(21)
        warp=np.cos(tau*u)
        weft=np.cos(tau*v)
        t=.5+.5*np.sin(pi*u)*np.sin(pi*v)
        weave=(warp*t+weft*(1-t))*.6+.24*(warp+weft)
        seam=clip(1-ridge(y*2)*26,0,1)
        thread=seam*np.cos(tau*x*48)
        rgb=add((177,157,113),16*fb+19*weave+7*grit-38*seam+15*thread)
        h=.44*weave+.066*grit-.58*seam+.4*thread
        rough=.92-.04*weave
    else:
        assert kind=='glass'
        rgb=add((46,66,73),8*fb+4*field(87,4))
        rough=.18+.07*fb
        metal=.33+0*x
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
        Image.fromarray(data).save(buf,'JPEG',optimize=True,quality=92 if suffix=='Normal' and resolution==512 else 88,subsampling=0 if suffix=='Normal' and resolution==512 else 2)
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


SCALE={'cast':3.36,'stone':2.65,'brick':2.24,'wood':1.55,'glass':1.6,
       'zinc':2.4,'roof':2.3,'gravel':1.8,'mud':1.15,'spall':.47,'steel':1.1,
       'oxide':1.5,'plaster':2.5,'jute':.7,'road':3.2}


def start(name,seed):
    global asset, resolution, batches, mats
    asset=name
    resolution=512 if name.startswith('cover') else 1024
    rng.seed(seed)
    batches={}
    mats={}
    bpy.ops.wm.read_factory_settings(use_empty=True)


def face(points, mat, c=WHITE, uv=None, normals=None):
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
        data.append(((a,b,d),coords,tuple(normals[k] for k in ids) if normals else (no,)*3,c))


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
    for i,j in zip(range(-1,len(poly)-1),range(len(poly))):
        face([a+ring[i],a+ring[j],b+ring[j],b+ring[i]],mat,c)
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


def twisted(path,shape,c):
    # Continuous longitudinal webs, with mitred sections at changes of slope.
    rows=[]
    for j,p in enumerate(path):
        w=(path[min(len(path)-1,j+1)]-path[max(0,j-1)]).normalized()
        f=w.cross(X).normalized()
        e=f.cross(w)
        rows.append([p+e*x+f*y for x,y in shape])
    for a,b in zip(rows,rows[1:]):
        for j in range(len(shape)):
            face([a[j-1],a[j],b[j],b[j-1]],'oxide',c)
    for tri in geometry.tessellate_polygon([[V((s,t,0)) for s,t in shape]]):
        a,b,d=[V(shape[i]) for i in tri]
        if abs((b-a).cross(d-a))>1e-9:
            face([rows[0][i] for i in reversed(tri)],'oxide',c)
            face([rows[-1][i] for i in tri],'oxide',c)


def lathe(a,axis,rings,mat,c=WHITE,n=10,smooth=True,caps=True,repeat=None):
    e,f,w=basis(axis)
    a=V(a)
    dirs=[e*cos(i*tau/n)+f*sin(i*tau/n) for i in range(n)]
    sc=SCALE[mat]
    rep=repeat or max(.1,tau*max(r for _,r in rings)/sc)
    for (z,r),(zz,rr) in zip(rings,rings[1:]):
        col=tint(c,.72) if mat=='cast' and rr>r+.01 and zz-z<.05 else c
        if mat=='cast' and z<.8:
            col=tint(c,.63)
        for i in range(n):
            j=(i+1)%n
            q,s=dirs[i],dirs[j]
            nr=[(d*(zz-z)+w*(r-rr)).normalized() for d in (q,s,s,q)] if smooth else None
            l,h=i*rep/n,(i+1)*rep/n
            face([a+w*z+q*r,a+w*z+s*r,a+w*zz+s*rr,a+w*zz+q*rr],mat,col,
                 [(l,z/sc),(h,z/sc),(h,zz/sc),(l,zz/sc)],nr)
    if caps:
        ends=[(rings[0],reversed(dirs)),(rings[-1],dirs)]
        for (z,r),order in (ends[1:] if caps=='top' else ends):
            face([a+w*z+d*r for d in order],mat,c)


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
    for q,s in [(0,.74),(.41,1),(.87,.67)]:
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
            row.append((w*rad*f(cos(a))*rand(.96,1),d*rad*f(sin(a))*rand(.96,1),
                        0 if rad==1 else height*rand(.61,1)))
        rows.append(row)
    for j in range(n):
        face([(0,0,height),rows[0][j-1],rows[0][j]],mat)
        for a,b in zip(rows,rows[1:]):
            face([a[j-1],b[j-1],b[j],a[j]],mat)
        face([(0,0,0),rows[-1][j],rows[-1][j-1]],mat)


def bag(p,length,width,height,az,c,lite=False):
    """Compressed fabric rings, with a pulled neck and an off-centre gathered ear."""
    u,v=V((cos(az),sin(az),0)),V((-sin(az),cos(az),0))
    n=6 if lite else 10
    rings=[(-1,.23),(-.78,.87),(0,1),(.73,.88),(1,.22)] if lite else [
        (-1,.31),(-.89,.74),(-.62,.95),(-.21,1.02),(.24,1),(.64,.94),(.83,.69),(.90,.19),(1,.34)]
    rows=[]
    def power(a,b):
        return math.copysign(abs(a)**b,a)
    bow,twist=rand(-.026,.026),rand(-.18,.18)
    for s,rad in rings:
        row=[]
        for j in range(n):
            a=tau*j/n
            h=rad*rand(.94,1.055)
            y=width*.5*h*power(cos(a),.79)+bow*(1-s*s)
            z=height*.5*(h*power(sin(a),.72)+.16*s*s+twist*s*cos(a)-.085*(1-s*s))
            if j in (0,n//2):
                y*=.945
            row.append(V(p)+u*(.5*length*(s+.023*sin(3*a+s)))+v*y+Z*z)
        rows.append(row)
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
            col=tint(c,.54) if not lite and i==6 else c
            face([rows[q][l] for q,l in idx],'jute',col,
                 [((rings[q][0]+1)*.5,t/n) for (q,_),t in zip(idx,(j,j+1,j+1,j))],
                 [normals[q][l] for q,l in idx])
    face(rows[0][::-1],'jute',c)
    face(rows[-1],'jute',c)


def sandbags():
    start('cover_sandbags',54)
    skirt(1.79,.662,.053,'mud',32)
    for layer in range(5):
        for row in range(2):
            count=5+(layer+row)%2
            pitch=3.34/count
            for j in range(count):
                if layer==4 and abs(j-(count-1)/2)<.91:
                    continue
                x=(j-(count-1)/2)*pitch+rand(-.025,.025)
                y=-.47+.206*x*x+.395*row+rand(-.017,.017)
                az=atan2(.412*x,1)+rand(-.068,.068)
                c=tint(rng.choice([(1,.98,.91),(.84,.88,.75),(.94,.86,.69)]),
                       [.54,.78,.89,1,1.06][layer]*rand(.87,1.07))
                bag((x,y,.135+layer*.171+rand(-.009,.009)),pitch*1.12/cos(az),
                    rand(.455,.49),rand(.226,.247),az,c)
    for side in (-1,1):
        x=side*1.05
        beam((x,.34,.005),(x+side*.046,.44,.85),.125,.083,'wood',(.49,.39,.27),.014,X)
    box((0,.389,.193),(.73,.393,.31),'wood',OLIVE,.016)
    for j in range(4):
        box((0,.235+j*.101,.36),(.75,.095,.036),'wood',tint(OLIVE,rand(.85,1.12)))
    for x in (-.247,.247):
        box((x,.39,.389),(.056,.424,.037),'wood',OLIVE)
        box((x,.596,.196),(.056,.025,.35),'wood',OLIVE)
        box((x,.613,.30),(.07,.015,.117),'steel')
    box((0,.6,.198),(.17,.018,.034),'steel')
    for _ in range(12):
        rock((rand(-1.2,1.2),rand(-.64,-.54),0),(.045,.029,.038),'mud',n=5)


def hedgehog():
    start('cover_hedgehog',45)
    # Three mutually perpendicular axes, with matching rolled sections at the feet.
    half=.975
    arm=[]
    profile=[(-.07,-.065),(-.065,-.07),(.067,-.07),(.07,-.067),(.07,-.060),
             (.067,-.057),(-.047,-.057),(-.057,-.047),(-.057,.067),
             (-.06,.07),(-.067,.07),(-.07,.067)]
    for j in range(3):
        a=tau*j/3+pi/12
        w=V((sqrt(2/3)*cos(a),sqrt(2/3)*sin(a),sqrt(1/3)))
        e=V((-sin(a),cos(a),0))
        f=w.cross(e)
        u=(e-f).normalized()
        v=w.cross(u)
        arm.append((u,v,w))
    def shear(k):
        return .049 if k in (2,3,4,5) else .029 if k in (8,9,10) else 0
    support=min((arm[0][0]*a+arm[0][1]*b).z+shear(k)/sqrt(3)
                for k,(a,b) in enumerate(profile))
    o=Z*(half/sqrt(3)-support+.021)
    for j,(u,v,w) in enumerate(arm):
        p,q=o-w*half,o+w*half
        # Sheared corners and notches cut into both outstanding toes.
        def end(t,s,k):
            inset=shear(k)
            return o+w*s*(half-inset)+u*t[0]+v*t[1]
        for s in (-1,1):
            ring=[end(t,s,k) for k,t in enumerate(profile)]
            for tri in geometry.tessellate_polygon([[V((a,b,0)) for a,b in profile]]):
                face([ring[k] for k in (tri if s>0 else reversed(tri))],'oxide')
        for k in range(len(profile)):
            face([end(profile[i],s,i) for i,s in [(k-1,-1),(k,-1),(k,1),(k-1,1)]],
                 'steel',WHITE if k not in (3,5,9,11) else (1.72,1.57,1.38))
        foot=p-Z*p.z
        az=atan2(w.y,w.x)
        shoe=[(-.155,-.125),(.151,-.125),(.151,-.024),(.123,0),(.151,.024),
              (.151,.125),(-.155,.125),(-.155,.022),(-.127,0),(-.155,-.022)]
        shoe=[(x*1.28,y*1.36) for x,y in shoe]
        section(foot,foot+Z*.03,shoe,'oxide',u=(cos(az),sin(az),0))
        radial=V((cos(az),sin(az),0))
        perp=Z.cross(radial)
        for side in (-1,1):
            root=foot+perp*side*.037+Z*.028
            section(root+perp*.008,root-perp*.008,
                    [(-.066,0),(.124,0),(.069,.093),(-.031,.057)],'steel',u=radial)
            pipe([root+radial*t+Z*.003 for t in (-.076,.048,.126)],.009,'oxide')
        for d,g in [(u,v),(v,u)]:
            # Cleat outside each flange. Bolts go through the cleat and the angle.
            mid=o-d*.084
            beam(mid-w*.246,mid+w*.246,.186,.028,'steel',(.79,.81,.74),.007,g)
            for t in (-.194,-.113,.122,.201):
                center=mid+w*t-g*.009
                rod(center-d*.014,center-d*.021,.032,'oxide',n=10)
                rod(center-d*.019,center-d*.04,.024,'steel',(.86,.84,.77),6,False)
                rod(center-d*.038,center-d*.046,.012,'oxide',n=6)
            for s in (-1,1):
                path=[mid+w*(-.23+.046*i)+g*(s*.089+rand(-.002,.002))+d*.008 for i in range(11)]
                pipe(path,.008,'oxide',n=4)
        for t in (-.78,.79):
            for d,g in ((u,v),(v,u)):
                rod(o+w*t-d*.074+g*.01,o+w*t-d*.069+g*.01,.015,'oxide',DARK,8)
    u,v,w=arm[0]
    center=o+w*.848-u*.177
    rod(center+u*.05,center+u*.13,.023,'oxide')
    pipe([center+.092*(w*cos(i*tau/22)+u*sin(i*tau/22)) for i in range(22)],.017,'oxide',closed=True)
    # Concertina snags on two rising arms. Short twisted barbs sit on the wire.
    a,b=[o+q[2]*.861 for q in arm[:2]]
    e,f,h=basis(b-a)
    def coil(t):
        r=.244+.152*math.exp(-((t-.13)/.165)**2)+.026*sin(4*pi*t)
        return a.lerp(b,t)+r*(e*cos(t*9*tau)+f*sin(t*9*tau))-Z*(.131*sin(pi*t))
    pipe([coil(i/153) for i in range(154)],.005,'oxide',n=5)
    for j,(u,v,w) in enumerate(arm[:2]):
        anchor=o+w*.861
        wrap=[anchor+.102*(u*cos(k*tau/14)+v*sin(k*tau/14))+w*(k-14)*.0022
              for k in range(29)]
        pipe(wrap+[coil(j)],.005,'oxide',n=5)
    for i in range(34):
        t=(i+.2)/34
        p=coil(t)
        d=(coil(t+.002)-coil(t-.002)).normalized()
        k=d.cross(h).normalized()
        pipe([p-k*.039-d*.016,p+k*.009-d*.007,p-k*.008+d*.009,p+k*.036+d*.021],.0036,'oxide',n=4)


def jersey():
    start('cover_jersey',208)
    cuts=[(-1.08,.81,.168,.163,.105),(-.53,.43,.19,.144,.094),
          (.39,.3,.18,.159,.102),(.89,.933,.222,.16,.107)]
    # Develop the front, crown and rear as a continuous folded strip.
    trace=[(-.32,0),(-.32,.075),(-.3025,.10),(-.1415,.33),(-.089,.915),
           (-.068,.945),(.068,.945),(.089,.915),(.1415,.33),(.3025,.10),(.32,.075),(.32,0)]
    columns=sorted(set([round(-1.6+i*.05,5) for i in range(65)]+[-1.04,-.68,.68,1.04]))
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
                t=max(t,depth*max(0,min(1,(1-d+rand(-.143,.143))*2.7))*rand(.82,1.11))
        if i<5:
            y+=t
            z-=t*max(0,(z-.845)*6.7)
        elif i==5:
            z-=t*.81
        return V((x,y,z)),t
    grid=[[point(x,j) for j in range(len(rows))] for x in columns]
    for i,(x,xx) in enumerate(zip(columns,columns[1:])):
        hole=.68<abs((x+xx)/2)<1.04
        for j,(y,z,k) in enumerate(rows[:-1]):
            if hole and (k<2 or k>=9):
                continue
            verts=[grid[l][s] for l,s in ((i,j),(i+1,j),(i+1,j+1),(i,j+1))]
            pts=[p for p,_ in verts]
            damage=sum(t for _,t in verts)/4
            if damage>.007:
                face(pts,'spall',tint(WHITE,rand(.69,.98) if damage>.045 else rand(.88,1.16)))
            elif k==5:
                face(pts,'spall',(1.28,1.28,1.26))
            else:
                face(pts,'road',uv=[(.5+p.x/3.2,.985-p.z*.99) for p in pts])
        d,h=(.3025,.10) if hole else (.32,0)
        face([(x,-d,h),(x,d,h),(xx,d,h),(xx,-d,h)],'spall')
    for side in (-1,1):
        for x,s in [(.68,1),(1.04,-1)]:
            poly=[(-.32,0),(.32,0),(.32,.075),(.3025,.1),(-.3025,.1),(-.32,.075)]
            face([(x*side,y,z) for y,z in (poly if s*side>0 else poly[::-1])],'spall')
        poly=[(side*1.6,y,z) for y,z in trace]
        # End faces have a concave toe. Triangulate in the YZ plane.
        for tri in geometry.tessellate_polygon([[V((y,z,0)) for y,z in trace]]):
            a,b,c=[V(poly[t]) for t in tri]
            face([a,b,c] if (b-a).cross(c-a).x*side>0 else [a,c,b],'spall',(1.16,1.16,1.13))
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
        a=V((cx-w,stem(z)+.045,z))
        b=V((cx+w,stem(z)+.045,z))
        rod(a,b,.011,'oxide')
        for j in range(11):
            p=a.lerp(b,.22+j*.056)
            rod(p,p+X*.005,.013,'oxide',n=5)
        pipe([(cx+.021,stem(k)+.052,k) for k in (z-.105,z-.034,z,min(z+.097,.933))],.009,'oxide')
    for _ in range(24):
        x=rng.choice(cuts)[0]+rand(-.24,.24)
        s=rand(.014,.063)
        rock((x,-rand(.296,.365),0),(s,s*.66,s*.8),'spall',tint(WHITE,rand(.82,1.23)),5)


LIMITS={'grain_silo':(16000,28000,6),'rural_house':(12000,22000,6),
        'ruined_trestle':(16000,28000,6),'cover_sandbags':(5000,10000,3),
        'cover_jersey':(3500,7500,2.5),'cover_hedgehog':(4000,8000,2.5)}


def read_glb(path):
    buf=path.read_bytes()
    magic,version,size,jlen,jtype=struct.unpack_from('<4s4I',buf)
    assert magic==b'glTF' and size==len(buf) and version==2 and jtype==0x4e4f534a
    return json.loads(buf[20:20+jlen]),buf[20+jlen:]


def contact_shading():
    """Short-range, deterministic hemisphere occlusion baked into vertex colours."""
    verts=[p for tris in batches.values() for tri,*_ in tris for p in tri]
    tree=BVHTree.FromPolygons(verts,[(i,i+1,i+2) for i in range(0,len(verts),3)],all_triangles=True)
    limit=.113 if resolution==512 else .38
    cache={}
    rays=[]
    for i in range(12):
        a=i*2.39996323
        z=sqrt((i+.5)/12)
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
            cache[key]=1-.55*occ/len(rays)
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
        for tri,tex,ns,c in tris:
            faces.append([index.setdefault(tuple((p-center)*scale),len(index)) for p in tri])
            uv.extend(tex)
            normals.extend((n*normal_scale).normalized() for n in ns)
            colors.extend([(*tint(c,shade(p,n)),1.) for p,n in zip(tri,ns)])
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


def pitched(x,y,z,length,run,rise,mat='roof',color=WHITE,seams=20):
    for sign in (-1,1):
        a=V((x,y+sign*run,z))
        b=V((x,y,z+rise))
        beam(a,b,length,.094,mat,color,u=X)
        for i in range(seams+1):
            off=X*(length*(i/seams-.5))+Z*.065
            beam(a+off,b+off,.028,.049,mat,tint(color,.82),u=X)
        box(a-Z*.072,(length+.05,.105,.195),'wood',(.54,.44,.36))
        for s in (-1,1):
            off=X*s*(length/2+.012)
            beam(a+off-Z*.032,b+off-Z*.032,.085,.204,'wood',CREAM,u=X)
    rod((x-length/2-.075,y,z+rise+.025),(x+length/2+.075,y,z+rise+.025),.098,mat,color,10)


def house_window(p,e,d,w,h,shutter=True):
    def trim(a,z,l,b,th,f,c=CREAM,mat='wood',bev=0):
        panel(p+e*a+Z*z+d*f,e,d,l,b,th,mat,c,bev)
    trim(0,0,w,h,.038,-.142 if shutter else -.026,WHITE,'glass')
    for s in (-1,1):
        trim(s*(w/2-.062),0,.118,h,.163,-.072,TEAL)
        trim(0,s*(h/2-.053),w,.105,.155,-.074,TEAL)
        trim(s*(w/2+.037),0,.10,h+.172,.07,.032,TEAL,bev=.012)
        trim(s*(w/2+.04),0,.029,h+.16,.039,.077,CREAM)
    trim(0,0,.078,h,.101,-.04 if shutter else .021)
    for z in (-h*.142,h*.174):
        trim(0,z,w,.042,.077,-.068 if shutter else .012)
    trim(0,-h/2-.066,w+.36,.13,.31,.065,CREAM)
    trim(0,-h/2+.006,w+.402,.027,.344,.069,(.84,.86,.79),'roof')
    trim(0,h/2+.055,w+.29,.108,.172,.038,TEAL)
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
            panel(mid+side*((i-1.5)*w*.118),side,normal,w*.114,h,.051,'wood',tint(TEAL,rand(.65,1.12)),.006)
        for t in (-1,1):
            panel(mid+Z*t*h*.345+normal*.036,side,normal,w*.47,.094,.049,'wood',TEAL)
            panel(hinge+side*.095+Z*t*h*.345+normal*.068,side,normal,.223,.038,.023,'roof',DARK)
            rod(hinge+Z*(t*h*.345-.076),hinge+Z*(t*h*.345+.076),.022,'roof',DARK,n=6)
        beam(mid-side*w*.185-Z*.386+normal*.037,mid+side*w*.185+Z*.386+normal*.037,
             .044,.087,'wood',tint(TEAL,.85),u=normal)


def house_wall(d,dist,half,centers,door=False):
    e=Z.cross(d)
    def slab(a,b,low,high,mat='plaster',depth=.265):
        if b-a>.0001 and high-low>.0001:
            panel(d*(dist-depth/2)+e*((a+b)/2)+Z*((high+low)/2),e,d,b-a,high-low,depth,mat)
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
            box((s*(3.922+.006*(i%2)),0,z),(.134,2*run,.155),'wood',tint(TEAL,rand(.72,1.06)))
        for t in (-1,1):
            beam((s*4.03,t*2.87,3.688),(s*4.03,0,6.06),.104,.148,'wood',CREAM,u=X)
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
        section((s*.833,-1.81,4.637),(s*.896,-1.81,4.637),[(0,0),(1.39,1.14),(0,1.14)],'wood',TEAL,Y)
        a,b=V((s*.974,-1.19,5.714)),V((0,-1.19,6.246))
        beam(a,b,1.832,.104,'roof',u=Y)
        beam(a-Y*.932,b-Y*.932,.078,.141,'wood',CREAM,u=Y)
        for j in range(1,4):
            p=a.lerp(b,j/4)
            beam(p-Y*.913+Z*.061,p+Y*.915+Z*.061,.032,.039,'roof')
    section((0,-1.895,5.69),(0,-1.80,5.69),[(-.89,0),(0,.526),(.89,0)],'wood',TEAL,X)
    box((0,-1.817,5.127),(1.743,.145,1.132),'wood',TEAL)
    house_window(V((0,-2.002,5.126)),X,-Y,1.224,.94,False)
    # Rain cap, lead flashing and corbelled chimney head.
    box((2.54,.966,5.731),(.641,.625,1.735),'brick')
    for z,w in [(6.29,.719),(6.391,.775),(6.521,.791)]:
        box((2.54,.966,z),(w,w,.118),'brick',(.87,.81,.81),.022)
    beam((2.54,.516,5.795),(2.54,1.424,5.051),.85,.093,'roof',DARK,u=X)
    for a in (-1,1):
        for b in (-1,1):
            box((2.54+a*.267,.966+b*.267,6.685),(.046,.046,.252),'roof',DARK)
        beam((2.54+a*.472,.966,6.775),(2.54,.966,6.893),.94,.046,'roof',u=Y)
    # Porch on the south facade.
    for j in range(3):
        h=.48-.16*j
        box((0,-3.23-.242*j,h/2),(2.97-j*.39,1.237+.013*j,h),'cast',(.8,.78,.73),.041)
    box((0,-2.546,1.678),(1.214,.12,2.397),'wood',(.44,.30,.19))
    for x in (-.643,.643):
        box((x,-2.647,1.69),(.136,.21,2.46),'wood',TEAL,.017)
    for x in (-.277,.277):
        for z,h in [(1.044,.796),(2.128,1.112)]:
            box((x,-2.621,z),(.475,.065,h),'wood',(.65,.44,.28),.019)
            box((x,-2.663,z),(.375,.037,h-.102),'wood',(.41,.28,.155))
    box((.41,-2.713,1.546),(.078,.043,.25),'roof',DARK)
    rod((.426,-2.756,1.57),(.278,-2.756,1.57),.031,'roof')
    for s in (-1,1):
        x=s*1.302
        lathe((x,-3.738,.48),Z,[(0,.131),(.189,.131),(.24,.101),(.73,.097),(.784,.12),
            (.85,.099),(.91,.068),(1.12,.094),(1.31,.065),(1.947,.083),(2.04,.132),(2.295,.132)],'wood',CREAM,8,False)
        for direction in (-X*s,Y):
            p=V((x,-3.738,0))
            beam(p+Z*2.75,p+direction*.576+Z*2.75,.124,.187,'wood',TEAL)
            for t in (.29,.54):
                beam(p+Z*(2.742-t),p+direction*t+Z*2.742,.065,.076,'wood',TEAL)
            for z in (.615,1.353):
                beam(p+Z*z,p+direction*(.73 if direction.x else .977)+Z*z,.092,.084,'wood',TEAL)
            for i in range(1,6):
                base=p+direction*((.12 if direction.x else .161)*i)+Z*.645
                lathe(base,Z,[(0,.038),(.18,.037),(.3,.059),(.437,.026),(.65,.04)],'wood',CREAM,6,False)
    box((0,-3.774,2.804),(3.13,.172,.205),'wood',TEAL)
    for i in range(19):
        x=(i-9)*.159
        box((x,-3.831,2.676),(.109,.078,.13+.045*(i%2)),'wood',CREAM,.016)
    corrugated((-1.655,-4.024,2.92),(1.655,-2.53,3.326),32,'roof')
    for j in range(4):
        box((-.9,-2.844,2.357+j*.073),(.236,.189,.019),'roof',DARK)
    lathe((-.9,-2.819,2.277),Z,[(0,.087),(.053,.111),(.32,.111),(.363,.146)],'glass',(2,1.7,.95),10)
    # Birch billets in a plank-sided lean-to.
    for x in (4.072,5.216):
        z=2.362-(x-4.072)*.38
        for y in (.47,2.558):
            box((x,y,z/2),(.107,.107,z),'wood',(.57,.42,.28))
    for y in (.47,2.558):
        for j in range(9):
            box((4.654,y,.169+j*.178),(1.214,.073,.144),'wood',tint(WHITE,rand(.51,.78)))
    beam((3.9,1.537,2.468),(5.436,1.537,1.902),2.521,.084,'roof',u=Y)
    for i in range(8):
        for j in range(10-i//4):
            p=V((5.198+rand(-.066,.07),.637+.19*j+.078*(i%2),.11+.166*i+rand(-.014,.014)))
            rad=rand(.077,.106)
            rod(p-X*rand(.83,1.108),p,rad,'wood',tint(CREAM,rand(.64,.96)),8,False)
            rod(p,p+X*.009,rad*.828,'wood',(1.2,.97,.74),7,False)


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
    box((0,0,.117),(14.5,10.5,.234),'cast',(.56,.53,.47),.106)
    for i in range(6):
        for j in range(4):
            box(((i-2.5)*2.412,(j-1.5)*2.62,.261),(2.393,2.6,.072),'cast',tint(WHITE,rand(.66,.92)))
    box((-3.881,-.051,.456),(6.37,8.99,.388),'cast',(.66,.65,.61),.066)
    for x in (-6.32,-4.81,-3.25,-1.53):
        box((x,-4.564,.517),(.32,.088,.23),'zinc',DARK,.022)
    section((-.732,-2.729,.295),(-.732,-4.475,.295),
            [(0,0),(3.102,0),(0,.356)],'cast',(.79,.77,.74),X)
    for x in (3.04,4.935,6.326):
        box((x,-4.464,.403),(.93,.244,.23),'cast',(.88,.82,.64),.065)
        for s in (-1,1):
            box((x+s*.268,-4.464,.524),(.108,.201,.02),'zinc',DARK)
    for x in (1.29,4.94):
        for y in (-.806,2.862):
            p=V((x,y,0))
            rings=[(.295,1.758),(.775,1.758),(.855,1.70)]
            for z in (2.24,4.48,6.72,8.96,11.12):
                rings.extend([(z-.048,1.70),(z,1.676),(z+.043,1.70)])
            rings.append((11.256,1.70))
            lathe(p,Z,rings,'cast',tint(WHITE,rand(.88,1)),36,repeat=3)
            for j in range(8):
                v=V((cos(j*pi/4),sin(j*pi/4),0))
                beam(p+v*1.705+Z*.82,p+v*1.705+Z*11.262,.071,.046,'zinc',(.39,.39,.36),u=Z.cross(v))
            lathe(p,Z,[(11.221,1.749),(11.361,1.749),(12.015,.284)],'zinc',(.79,.8,.79),36)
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
        for j in range(6):
            box((x+s*.303,y+.151,1.086+j*1.889),(.052,.347,.053),'zinc',DARK)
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
    box((1.428,1.03,12.602),(10.52,1.349,1.582),'zinc',(.58,.69,.70))
    for j in range(66):
        x=-3.783+j*.16
        for y in (.33,1.73):
            box((x,y,12.048),(.044,.072,.411),'zinc',(.63,.69,.68))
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
    box((-4.281,1.651,4.274),(5.149,4.708,7.251),'brick')
    for s in (-1,1):
        for d,dist,half in [(Y*s,2.354,2.574),(X*s,2.574,2.354)]:
            e=Z.cross(d)
            origin=V((-4.281,1.651,0))+d*dist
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
    lathe(p,Z,[(2.215,.115),(2.538,.115),(3.91,.596),(5.734,.596),(5.967,.233)],'zinc',(.68,.71,.70),18)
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
    for j in range(3):
        for i in range(4-j%2):
            bag((-6.487+i*.569+.254*(j%2),-4.026,.771+j*.197),.661,.43,.269,rand(-.081,.081),tint(WHITE,rand(.65,.88)),True)


def pier(y,broken):
    # Battered courses follow a polygonal cutwater on the upstream (west) end.
    outline=[(-2.85,0),(-1.689,-.923),(1.645,-.923),(2.109,-.62),
             (2.224,0),(2.109,.62),(1.645,.923),(-1.689,.923)]
    courses=7 if broken else 11
    for j in range(courses):
        z=.068+.378*j
        scale=1.013-j*.021
        base=[V((x*scale,y+dy*scale,z)) for x,dy in outline]
        top=[V((x*(scale-.021),y+dy*(scale-.021),z+.378)) for x,dy in outline]
        color=[(.34,.38,.265),(.51,.555,.39),(.71,.72,.59)][j] if j<3 else tint(WHITE,rand(.82,1))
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
                col=tint(color,rand(.78,1.15))
                face(poly,'stone',col)
                for t in range(4):
                    face([poly[t],poly[t-1],(v,w,s,r)[t-1],(v,w,s,r)[t]],'stone',tint(col,.64))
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
        section((0,y,4.192),(0,y,4.474),[(x*.886,t*.933) for x,t in outline],'stone',(.86,.84,.78),X)
        for x in (-1.276,1.276):
            box((x,y,4.521),(.673,1.048,.149),'oxide',DARK,.071)
            for dy in (-.272,.272):
                rod((x-.256,y+dy,4.627),(x+.256,y+dy,4.627),.095,'oxide',n=10)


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
                    lathe(v-X*side*.036,X*side,[(0,.025),(.055,.021)],'oxide',(.8,.78,.7),5,caps='top')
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
                face([a,b,b+d,a+d*.58],'oxide')
                face([pt-Z*.009 for pt in (a+d*.58,b+d,b,a)],'oxide',(.6,.59,.57))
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
        beam(a,b,.236,.156,'wood',tint((.41,.329,.265),rand(.72,1.18)),.022)
        for side in (-1,1):
            p=xyz(.763*side,k-skew*.48*side,.657)
            box(p,(.318,.206,.034),'oxide',DARK)
            for t in (-1,1):
                rod(p+X*t*.123,p+X*t*.123+Z*.065,.025,'oxide',n=6)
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
        twisted(path,i_profile(.132,.161,.035),(.84,.82,.76))
        twisted([p+Z*.083 for p in path],rect(.082,.026),(1.36,1.42,1.49))


def trestle():
    start('ruined_trestle',911)
    skirt(3.086,7.735,.175,'gravel',76)
    for _ in range(105):
        y=rand(-7.41,7.41)
        x=rand(-2.972,2.972)*(1-abs(y/7.753)**3)**.334
        r=rand(.064,.269)
        rock((x,y,.042),(r,r*rand(.54,1.05),r*rand(.55,1.198)),'gravel',
             tint(WHITE,rand(.59,1.265)),n=5)
    pier(-4.8,False)
    pier(1.788,True)
    for _ in range(34):
        a=rand(0,tau)
        x,y=2.337*cos(a),1.607+rand(1.153,2.672)*sin(a)
        box((x,y,.225),(rand(.31,.643),rand(.265,.475),rand(.267,.411)),
            'stone',tint(WHITE,rand(.49,.876)),.063,rand(-.86,.9))
    for j in range(5):
        x=rand(-2.25,2.25)
        beam((x,-1.647,.199),(x+rand(-.843,.371),rand(-.075,.711),.252),
             .178,.159,'wood',(.36,.266,.193),.024)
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
