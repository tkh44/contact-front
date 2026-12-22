"""Open reconnaissance truck. Run tools/blender/blender -b -t 4 -P tools/gen_cavalry.py.
Uses the armor workshop's faction PBR atlas, in metres with -Y forward.
"""
import sys
from pathlib import Path
from math import pi, cos, sin
sys.path.insert(0,str(Path(__file__).resolve().parent))
import gen_armor as a
from gen_armor import (bpy, V, X,Y,Z, A,M,S,T,G,O, group, plate, rod, pipe, beam, lathe,
                       lamp, tail, stud, slope, antenna, badge, loft, rect_section, kord)

def tyre(c,axis):
    c=V(c)
    u,v,w=a.basis(axis)
    lathe(c,w,[(-.155,.247),(-.184,.31),(-.158,.435),(-.13,.46),
               (.13,.46),(.158,.435),(.184,.31),(.155,.247)],'tyre',28,loop=True)
    lathe(c,w,[(-.14,.22),(-.13,.255),(.162,.255),(.175,.239),(.135,.199),(.125,.105),(.193,.09)],M,20)
    lathe(c,w,[(.19,.082),(.21,.075),(.214,.065)],S,10)
    for i in range(24):
        t=i*pi/12
        radial=u*cos(t)+v*sin(t)
        tangent=v*cos(t)-u*sin(t)
        for sign in (-1,1):
            center=c+radial*.456+w*(sign*.084)+tangent*(sign*.016)
            plate(center,(.084,.162,.045),T,.013,axes=(tangent,w,radial))
        if i%3==0:
            stud(c+radial*.115+w*.131,w,.015)
            rod(c+radial*.182+w*.13,c+radial*.182+w*.146,.036,'tyre',8)

def seat(x,y):
    # Padded seats with separate bolsters, lower shell and headrest.
    plate((x,y,.85),(.53,.53,.175),'tyre',.065,.034)
    plate((x,y+.25,1.15),(.52,.15,.68),'tyre',.052,.04,slope(-.10))
    plate((x,y+.29,1.56),(.324,.12,.21),S,.025,.035)

def crew(x,y,driver=False):
    c=V((x,y,1.15))
    lathe(c,Z,[(-.23,.158),(-.04,.182),(.175,.221),(.25,.123)],A,9)
    plate(c-Y*.134,(.33,.166,.398),M,.061,.035)
    for i in range(-1,2): plate(c+V((i*.095,-.225,-.05)),(.087,.08,.155),A,.015,.013)
    for side in (-1,1):
        p=c+V((side*.22,0,.138))
        q=c+V((side*.27,-.17,-.072))
        hand=c+V((side*.129,-.365,.028 if driver else -.136))
        rod(p,q,.084,A,8,.069)
        rod(q,hand,.073,M,9,.048)
        rod(hand,hand-Y*.07,.054,'tyre')
        rod(c+V((side*.092,0,-.178)),c+V((side*.128,-.407,-.196)),.102,A,8,.086)
    head=c+V((0,-.05,.37))
    lathe(head,Z,[(-.144,.066),(-.075,.113),(.054,.128),(.114,.073)],'tyre',12)
    plate(head-Y*.113,(.203,.057,.076),S,.021,.01)
    for sign in (-1,1):
        plate(head+V((.048*sign,-.143,0)),(.084,.025,.054),O,.011,.008)
        plate(head+X*(.128*sign),(.05,.105,.135),M,.017,.012)
    lathe(head,Z,[(.037,.148),(.083,.153),(.145,.119),(.187,.056)],A,14)
    plate(head+V((0,-.144,.091)),(.072,.043,.086),S,.012)
    if not driver:
        for sign in (-1,1): rod(head+V((.042*sign,-.17,.154)),head+V((.042*sign,-.201,.246)),.034,S,8)

def body():
    group('Chassis')
    plate((0,0,.527),(1.56,4.12,.31),M,.25,.069)
    plate((0,-.01,.722),(1.91,4.13,.157),A,.14,.044)
    plate((0,-.71,1.01),(1.69,.326,.472),A,.06,.045)
    # Sloping nose, radiator, inset slats, recovery winch and tow eyes.
    loft([rect_section(y,[(0.76,.684),(.872,.828),(.814,z-.067),(.663,z)])
          for y,z in [(-2.23,1.10),(-1.93,1.17),(-.77,1.329)]],A)
    plate((0,-1.501,1.259),(.84,.856,.071),A,.085,.016,slope(.131))
    for i in range(6):
        plate((0,-1.761+i*.064,1.264+i*.0085),(.614,.039,.019),G,.012,axes=slope(.131))
    plate((0,-2.24,.893),(1.085,.056,.344),G,.02)
    for i in range(-5,6):
        plate((i*.092,-2.277,.897),(.027,.041,.313),M,.006)
    plate((0,-2.296,.646),(1.656,.181,.163),S,.052,.02)
    rod((-.252,-2.37,.739),(.252,-2.37,.739),.089,T,12)
    plate((0,-2.44,.736),(.312,.089,.062),'rim',.01)
    for s in (-1,1):
        pipe([(s*.231,-2.38,.55),(s*.314,-2.456,.467),(s*.393,-2.38,.547)],.024,'gold')
        lamp((s*.683,-2.22,.912))
        # Open sides, front and rear wheel arches, frame rails, suspension.
        for y in (-1.56,1.56):
            rod((0,y,.48),(s*1.012,y,.48),.083,T,9)
            for off in (-1,1):
                rod((s*.508,y+off*.351,.383),(s*.972,y,.489),.043,S)
            plate((s*.94,y,1.043),(.523,1.11,.084),A,.069,.018)
            for sign in (-1,1):
                plate((s*.931,y+sign*.589,.895),(.487,.36,.062),M,.026,axes=slope(-sign*1.033))
        plate((s*.94,.009,.529),(.456,1.776,.084),G,.02)
        rod((s*1.14,-.922,.511),(s*1.14,.922,.511),.04,S)
        plate((s*.927,.044,.92),(.106,1.795,.353),A,.019,.027)
        for y in (-.424,.55):
            for i in range(4): stud((s*.981,y-.325+i*.213,.818),s*X)
            pipe([(s*.96,y-.143,1.037),(s*1.013,y-.143,1.087),(s*1.013,y+.143,1.087),(s*.96,y+.143,1.037)],.014,S)
        badge((s*.984,-.47,.938),s*Y,Z,.29,.238)
        # Cage bends, sockets, pillar braces, wing mirrors and tie points.
        pipe([(s*.903,-.792,.91),(s*.889,-.774,1.309),(s*.81,-.427,1.971),
              (s*.81,-.32,2.037),(s*.81,.984,2.037),(s*.83,1.177,1.927),(s*.91,1.797,1.083)],.043,A,8)
        for y in (.193,1.03):
            rod((s*.919,y,1.019),(s*.81,y,2.037),.039,A,8)
            rod((s*.919,y,1.019),(s*.903,y,1.152),.055,S,8)
        pipe([(s*.883,-.734,1.309),(s*1.155,-.761,1.488),(s*1.157,-.757,1.595)],.018,S)
        plate((s*1.156,-.765,1.566),(.151,.065,.213),A,.016,.017)
        plate((s*1.156,-.729,1.566),(.129,.017,.19),O,.014)
        tail((s*.746,2.144,.834))
        seat(.425*s,-.181)
        crew(.425*s,-.181,s<0)
        seat(.542*s,.62)
    seat(0,.62)
    for y in (-.367,.205,.998): rod((-.809,y,2.034),(.809,y,2.034),.04,A)
    rod((0,-.771,1.262),(0,-.365,2.032),.027,A)
    rod((- .879,-.749,1.312),(.879,-.749,1.312),.039,S)
    for s in (-1,1):
        rod((s*.787,1.011,2.02),(0,1.019,1.01),.034,S)
        rod((s*.805,-.375,2.024),(0,.205,2.036),.029,S)
    plate((0,-.362,2.078),(1.164,.133,.091),S,.024)
    for i in range(-6,7): plate((i*.082,-.431,2.078),(.064,.027,.052),'light',.006)
    plate((0,1.637,1.02),(1.734,1.077,.487),A,.057,.033)
    plate((0,1.46,1.322),(1.585,.719,.195),M,.06,.027)
    for s in (-1,1):
        plate((s*.564,1.536,1.538),(.433,.641,.35),A,.034,.025)
        for off in (-.159,.159): plate((s*.567,1.539+off,1.546),(.449,.034,.359),S)
    # Spare wheel stands behind the cargo bed.
    tyre((0,2.155,1.385),Y)
    antenna((-.867,1.958,1.124),1.524)
    plate((0,2.141,.578),(1.984,.182,.137),S,.02)
    for r in (.331,.424): lathe((0,.451,2.021),Z,[(0,r-.034),(0,r),(.058,r),(.058,r-.034)],S,20,loop=True)
    group('Wheels_4x4')
    for s in (-1,1):
        for y in (-1.56,1.56): tyre((s*1.015,y,.48),s*X)
    for index,x in enumerate((-.542,.542,0)):
        group(f'Passenger_{index}')
        crew(x,.62)
    group('Heavy_MG')
    kord((0,.451,2.085))
    plate((0,.394,2.132),(.405,.238,.11),A,.04,.018)
    plate((0,.416,2.421),(.093,.126,.063),O,.014)

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    a.groups=[]
    body()
    mount=bpy.data.objects.new('Turret',None)
    mount.location=(0,.451,2.07)
    bpy.context.collection.objects.link(mount)
    for faction in ('orelia','severia'):
        mat=a.atlas(faction)
        if faction=='orelia':
            objects=[part.finish(mount if part.name=='Heavy_MG' else None,mat) for part in a.groups]
        for obj in objects: obj.data.materials[0]=mat
        bpy.context.view_layer.update()
        bpy.ops.export_scene.gltf(filepath=str(a.OUT/f'cavalry_{faction}.glb'),export_format='GLB',
            export_yup=True,export_apply=True,export_tangents=True,export_image_format='AUTO',
            export_cameras=False,export_animations=False,export_lights=False)

if __name__=='__main__': main()
