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
    cloud, med, fine, grit = field(5),field(19),field(85),field(n)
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
            rough=.63+.1*fine if kind!='mud' else .87+.06*med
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
        Image.fromarray(data).save(buf,'JPEG',quality=92 if suffix=='Normal' and resolution==512 else 88,subsampling=0 if suffix=='Normal' and resolution==512 else 2)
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


def girder(a,b,width,height,t,mat='oxide',c=WHITE,u=None):
    w,h=width/2,height/2
    shape=[(-w,-h),(w,-h),(w,-h+t),(t/2,-h+t),(t/2,h-t),(w,h-t),
           (w,h),(-w,h),(-w,h-t),(-t/2,h-t),(-t/2,-h+t),(-w,-h+t)]
    section(a,b,shape,mat,c,u)


def lathe(a,axis,rings,mat,c=WHITE,n=10,smooth=True,caps=True,repeat=None):
    e,f,w=basis(axis)
    a=V(a)
    dirs=[e*cos(i*tau/n)+f*sin(i*tau/n) for i in range(n)]
    sc=SCALE[mat]
    rep=repeat or max(.1,tau*max(r for _,r in rings)/sc)
    for (z,r),(zz,rr) in zip(rings,rings[1:]):
        col=tint(c,.72) if mat=='cast' and rr>r+.01 and zz-z<.05 else c
        for i in range(n):
            j=(i+1)%n
            q,s=dirs[i],dirs[j]
            nr=[(d*(zz-z)+w*(r-rr)).normalized() for d in (q,s,s,q)] if smooth else None
            l,h=i*rep/n,(i+1)*rep/n
            face([a+w*z+q*r,a+w*z+s*r,a+w*zz+s*rr,a+w*zz+q*rr],mat,col,
                 [(l,z/sc),(h,z/sc),(h,zz/sc),(l,zz/sc)],nr)
    if caps:
        for (z,r),order in [(rings[0],reversed(dirs)),(rings[-1],dirs)]:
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
            face([rows[q][l] for q,l in idx],'jute',c,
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
    half=1.012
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
    support=min((arm[0][0]*a+arm[0][1]*b).z for a,b in profile)
    o=Z*(half/sqrt(3)-support+.017)
    for j,(u,v,w) in enumerate(arm):
        p,q=o-w*half,o+w*half
        # Sheared corners and notches cut into both outstanding toes.
        def end(t,s,k):
            inset=(.049 if k in (2,3,4,5) else .029 if k in (8,9,10) else 0)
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
        shoe=[(-.113,-.104),(.117,-.104),(.117,-.024),(.089,0),(.117,.024),
              (.117,.104),(-.113,.104),(-.113,.022),(-.087,0),(-.113,-.022)]
        section(foot,foot+Z*.03,shoe,'oxide',u=(cos(az),sin(az),0))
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
    center=o+w*.72-u*.166
    rod(center+u*.05,center+u*.13,.023,'oxide')
    pipe([center+.092*(w*cos(i*tau/22)+u*sin(i*tau/22)) for i in range(22)],.017,'oxide',closed=True)
    # Concertina snags on two rising arms. Short twisted barbs sit on the wire.
    a,b=[o+q[2]*.77 for q in arm[:2]]
    e,f,h=basis(b-a)
    def coil(t):
        r=.153+.025*sin(4*pi*t)
        return a.lerp(b,t)+r*(e*cos(t*9*tau)+f*sin(t*9*tau))-Z*(.147*sin(pi*t))
    pipe([coil(i/153) for i in range(154)],.005,'oxide',n=5)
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
    for i,steps in enumerate([1,1,6,13,1,4,1,2,1,1,1]):
        p,q=V(trace[i]),V(trace[i+1])
        for j in range(steps):
            rows.append((*p.lerp(q,j/steps),i))
    rows.append((*trace[-1],11))
    def point(x,row):
        y,z,i=rows[row]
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


def save():
    xyz=np.array([tuple(p) for tris in batches.values() for tri in tris for p in tri[0]])
    lo,hi=xyz.min(0),xyz.max(0)
    center=V(((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]))
    print(asset, {k:len(v) for k,v in batches.items()},'tris',len(xyz)//3,'span',hi-lo,flush=True)
    for kind,tris in batches.items():
        index={}
        faces=[]
        uv=[]
        normals=[]
        colors=[]
        for tri,tex,ns,c in tris:
            faces.append([index.setdefault(tuple(p-center),len(index)) for p in tri])
            uv.extend(tex)
            normals.extend(ns)
            colors.extend([(*c,1.)]*3)
        mesh=bpy.data.meshes.new(asset+'_'+kind)
        mesh.from_pydata(list(index),[],faces)
        mesh.update()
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
            idx=array(p['indices']).reshape(-1,3)
            total+=len(idx)
            verts=array(a['POSITION'])
            positions.append(verts)
            tang=array(a['TANGENT'])
            assert np.isfinite(tang).all() and np.linalg.norm(tang[:,:3],axis=1).min()>.9
            uv=array(a['TEXCOORD_0'])[idx].astype(float)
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
