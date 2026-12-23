"""Open reconnaissance truck. Run tools/blender/blender -b -t 6 -P tools/gen_cavalry.py.
Uses the armor workshop's faction PBR atlas, in metres with -Y forward.
"""
import sys
from pathlib import Path
from math import pi, cos, sin
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import gen_armor as a
from gen_armor import (bpy, V, X,Y,Z, A,M,S,T,G,O, group, plate, rod, pipe, beam, lathe,
                       lamp, tail, stud, slope, antenna, badge, loft, rect_section, kord)

def tyre(c,axis):
    c=V(c)
    u,v,w=a.basis(axis)
    lathe(c,w,[(-.155,.247),(-.184,.31),(-.158,.435),(-.13,.46),
               (.13,.46),(.158,.435),(.184,.31),(.155,.247)],'tyre',28,loop=True)
    lathe(c,w,[(-.14,.22),(-.13,.255),(.162,.255),(.175,.239),(.135,.199),(.125,.105),(.193,.09)],
          [S,A,'rim',S,A,S],20)
    lathe(c,w,[(.19,.082),(.21,.075),(.214,.065)],[S,'rim'],10)
    for i in range(24):
        t=i*pi/12
        radial=u*cos(t)+v*sin(t)
        tangent=v*cos(t)-u*sin(t)
        for sign in (-1,1):
            # Offset herringbone tread wrapping over the sidewall shoulder.
            rows=[]
            for depth,offset,r in ((.004,-.033,.48),(.129,.029,.478),(.173,.043,.429)):
                p=c+w*sign*depth+tangent*(offset+sign*.013)
                rows.append([p+tangent*dx+radial*(r+dr) for dx,dr in
                             [(-.043,-.04),(-.037,0),(.037,0),(.043,-.04)]])
            loft(rows,'tyre')
        if i%3==0:
            stud(c+radial*.115+w*.131,w,.015)
            rod(c+radial*.182+w*.13,c+radial*.182+w*.146,.036,'tyre',8)

def seat(x,y):
    # Padded seats with separate bolsters, lower shell and headrest.
    plate((x,y,.85),(.53,.53,.175),'tyre',.065,.034)
    plate((x,y+.25,1.15),(.52,.15,.68),'tyre',.052,.04,slope(-.10))
    plate((x,y+.29,1.56),(.324,.12,.21),S,.025,.035)

def curved(c,sections,k,n=12):
    # Anatomical cross sections, offset fore/aft to follow posture.
    loft([a.ellipse(c+Z*z+Y*dy,w,d,n) for z,dy,w,d in sections],k,True)

def crew(x,y,driver=False):
    c=V((x,y,1.16))
    curved(c,[(-.225,.02,.159,.117),(-.106,.014,.159,.128),(.079,0,.187,.134),
              (.175,-.01,.207,.121),(.225,-.021,.161,.107),(.261,-.023,.083,.076)],A)
    # Wrap the rib cage with a webbing belt and a clipped-corner plate bag.
    curved(c,[(-.159,-.008,.182,.144),(-.126,-.016,.192,.158),(.13,-.03,.191,.155),
              (.19,-.034,.144,.134),(.211,-.032,.111,.117)],'canvas',10)
    curved(c,[(-.118,-.015,.199,.165),(-.024,-.022,.199,.166)],M,10)
    plate(c+V((0,-.162,.035)),(.281,.262,.059),'canvas',.031,axes=(X,Z,-Y))
    for z in (.042,.081,.12):
        plate(c+V((0,-.192,z)),(.235,.015,.016),'wear')
    for i in range(-1,2):
        p=c+V((i*.085,-.211,-.061))
        plate(p,(.078,.065,.146),M,.012)
        plate(p-Y*.031+Z*.041,(.075,.019,.053),'canvas')
        plate(p-Y*.042+Z*.017,(.022,.008,.054),'tyre')
        stud(p-Y*.045+Z*.006,-Y,.008)
    wheel=c+V((0,-.37,.062))
    axis=V((0,.79,.613)).normalized()
    if driver:
        lathe(wheel,axis,[(-.015,.153),(.001,.166),(.016,.154),(.001,.14)],'tyre',16,loop=True)
        rod(wheel-axis*.306,wheel,.028,S)
        for t in (0,pi,1.5*pi):
            rod(wheel,wheel+(X*cos(t)+axis.cross(X)*sin(t))*.15,.014,S,6)
    for sign in (-1,1):
        d=sign*X
        strap=c+d*.122
        loft([[strap+X*dx+Y*dy+Z*z+n*thick for dx,thick in
               [(-.032,0),(.032,0),(.032,.018),(-.032,.018)]]
              for dy,z,n in [(.099,.137,Y),(.043,.216,Z),(-.046,.23,Z),
                             (-.144,.19,Z-Y),(-.186,.13,-Y),(-.181,.04,-Y)]],M)
        plate(strap-Y*.201+Z*.126,(.066,.017,.044),S)
        plate(strap-Y*.211+Z*.126,(.045,.009,.019),'wear')
        shoulder=c+d*.191+Z*.143
        elbow=c+d*.219-Y*(.145 if driver else .091)-Z*.061
        hand=wheel+d*.15 if driver else c+d*.067-Y*.298-Z*.097
        # Rounded deltoid to elbow, overlapping cuff and gloved hand.
        axis1=(elbow-shoulder).normalized()
        axis2=(hand-elbow).normalized()
        upper=(elbow-shoulder).length
        lathe(shoulder,axis1,[(-.061,.03),(-.036,.066),(.015,.085),(.101,.079),
              (.118,.072),(.13,.083),(.162,.08),(.17,.07),(upper,.069),(upper+.039,.045)],
              [A,A,A,A,'canvas','canvas',M,A,A],12)
        patch=shoulder+d*.078-Y*.034-Z*.04
        plate(patch,(.095,.097,.021),'canvas',.014,axes=a.side(sign))
        plate(patch+d*.011+Z*.023,(.009,.071,.012),'wear')
        length=(hand-elbow).length
        lathe(elbow,axis2,[(-.039,.041),(.026,.073),(.083,.068),(length-.061,.049),
              (length-.04,.053),(length-.023,.044)],[A,A,A,'canvas','tyre'],12)
        lathe(hand,axis2,[(-.052,.034),(-.017,.048),(.032,.046),(.058,.023)],'tyre',8)
        rod(hand-d*.033+Z*.014,hand-d*.037+Z*.031+axis2*.04,.019,'tyre',6)
        knee=c+d*.121-Y*.344-Z*.147
        lathe(knee,Y,[(-.071,.043),(-.037,.081),(.078,.086),(.306,.102),(.409,.081)],A,12)
        lathe(knee,-Y,[(.026,.078),(.064,.073),(.086,.048)],['tyre',M],8)
        for z in (-.017,.017):
            plate(knee-Y*.087+Z*z,(.071,.006,.009),'canvas')
        ankle=knee+Y*.066-Z*.124
        rod(knee,ankle,.075,'canvas',8,.059)
        # Tucked heels keep the soles just above the floor at z=.8005.
        plate(ankle-Y*.042-Z*.07,(.131,.231,.03),'tyre',.026)
        plate(ankle-Y*.042-Z*.027,(.126,.222,.071),'tyre',.03)
        rod(ankle-Z*.039,ankle+Z*.057,.066,'tyre',8)
        for j in range(3):
            plate(ankle-Y*(.065-.003*j)+Z*(.01+.016*j),(.075,.014,.008),S)
    head=c+V((0,-.073 if driver else -.048,.381))
    curved(head,[(-.172,.032,.104,.098),(-.144,.025,.111,.105),
                 (-.126,.024,.092,.096),(-.096,.015,.097,.092)],'canvas')
    first=len(a.part.bm.verts)
    curved(head,[(-.18,.034,.07,.067),(-.119,-.006,.075,.09),
                 (-.068,-.007,.099,.116),(.035,0,.111,.128),(.098,.015,.09,.101)],'tyre')
    curved(head,[(-.132,.011,.088,.103),(-.106,-.009,.092,.111),
                 (-.092,-.008,.09,.109),(-.064,-.012,.102,.12),
                 (-.036,-.009,.103,.124),(-.022,-.005,.096,.12)],'canvas',12)
    plate(head-Y*.114-Z*.105,(.058,.03,.032),'tyre',.009)
    for j in (-1,0,1):
        plate(head+X*j*.019-Y*(.13-.004*abs(j))-Z*.058,(.008,.009,.032),'soot')
    # Curved, wraparound visor in a rubber gasket, with a raised nose bridge.
    for k,depth,h in [('tyre',.143,.046),(O,.15,.034)]:
        rows=[]
        for j in range(-4,5):
            t=j*.284
            p=head+X*(.116*sin(t))-Y*(depth*cos(t))
            rows.append([p+Y*dy+Z*(z+.014+.014*(j==0 and z<0))
                         for dy,z in [(.013,-h),(0,-h),(0,h),(.013,h)]])
        loft(rows,k,True)
    # High-cut helmet with swept temples, lower rear rim and headset cups.
    rows=[]
    for z,w,d,cut in [(.039,.133,.153,1),(.051,.138,.159,.9),(.098,.136,.155,.43),
                      (.144,.113,.126,.1),(.172,.076,.087,0),(.183,.033,.037,0)]:
        rows.append([head+V((w*cos(t),d*sin(t)+.006,z+cut*(.032*cos(2*t)-.028*sin(t))))
                     for t in [j*pi/8 for j in range(16)]])
    loft(rows,['canvas',A,A,A,A],True)
    plate(head+V((0,-.145,.103)),(.077,.029,.075),S,.008)
    plate(head+V((0,-.162,.103)),(.045,.012,.044),'tyre')
    plate(head+V((0,-.17,.116)),(.046,.012,.012),'rim')
    for sign in (-1,1):
        pipe([head+V((sign*w,dy,z)) for w,dy,z in
              [(.108,-.044,.002),(.099,-.064,-.062),(.066,-.098,-.098),(0,-.119,-.106)]],
             .011,'tyre',5)
        p=head+X*sign*.11
        lathe(p,X*sign,[(-.014,.053),(.021,.065),(.044,.058),(.051,.04)],['tyre','canvas',A],12)
        plate(p+X*sign*.051,(.048,.033,.009),'canvas',.008,axes=a.side(sign))
        # Stepped ARC rail follows the temple and turns down behind the ear.
        rail=p+X*sign*.021
        plate(rail+Z*.091,(.025,.136,.034),S)
        beam(rail+Y*.058+Z*.094,rail+Y*.095+Z*.032,.024,.032,S)
        for j in (-1,0,1):
            plate(rail+X*sign*.014+Y*j*.04+Z*.091,(.009,.022,.014),'tyre')
        beam(p-Y*.021+Z*.046,rail+Z*.087,.018,.021,S)
    if driver:
        pipe([head+V((-.144,0,-.02)),head+V((-.117,-.11,-.068)),
              head+V((-.039,-.142,-.068))],.008,S,5)

    # The driver watches the road. Scouts cover different sectors.
    yaw=0 if driver else (.31 if y<0 else (-.16 if x==0 else x*.85))
    rotation=a.Matrix.Rotation(yaw,3,'Z')@a.Matrix.Rotation(-.055 if driver else .033,3,'X')
    verts=a.part.bm.verts
    verts.ensure_lookup_table()
    for i in range(first,len(verts)):
        verts[i].co=head+rotation@(verts[i].co-head)

def shock(s,y):
    # Inboard lower eye and a live coil housed behind the arch lip.
    sign=1 if y<0 else -1
    p=V((s*1.054,y+sign*.487,.525))
    q=V((s*1.068,y+sign*.381,1.025))
    u,v,w=a.basis(q-p)
    lathe(p,w,[(0,.043),(.127,.043),(.139,.024),(.404,.024),(.49,.046)],
          [S,S,'rim',S],9)
    for t in (.134,.434):
        rod(p+w*t,p+w*(t+.022),.078,S,10)
    pipe([p+w*(.153+.28*i/48)+.062*(u*cos(i*pi/4)+v*sin(i*pi/4))
          for i in range(49)],.011,'rim',5)
    rod((s*.932,y,.48),p,.032,S)

def hood():
    # All three intakes share the slope of the rear bonnet panel.
    axes=slope(.1362)
    _,along,up=axes
    base=V((0,-1.501,1.229))
    def panel(x,y,z,size,key,cut=0,bevel=0):
        plate(base+X*x+along*y+up*z,size,key,cut,bevel,axes)
    panel(0,0,.004,(.879,.902,.018),'tyre',.09)
    panel(0,0,.037,(.84,.856,.067),A,.085,.016)
    panel(0,0,.071,(.697,.581,.015),G,.022)
    for i in range(7):
        p=base+along*((i-3)*.079)+up*.086
        plate(p,(.645,.042,.015),S,.006,axes=slope(.419))
        plate(p-along*.021-up*.005,(.637,.009,.014),'tyre')
    for s in (-1,1):
        panel(s*.62,.139,.002,(.017,1.14,.009),'tyre')
        panel(s*.598,.139,.007,(.026,1.14,.018),'wear')
        panel(s*.514,.141,.004,(.129,.359,.017),G,.014)
        for i in range(6):
            plate(base+X*s*.514+along*(.016+i*.05)+up*.019,
                  (.117,.036,.013),A,axes=slope(.54))
        # Toggle catches straddle the shut line.
        for y in (-.304,.539):
            panel(s*.628,y,.019,(.145,.067,.034),S,.009)
            panel(s*.625,y,.042,(.091,.041,.022),'wear')
            p=base+X*s*.579+along*y+up*.052
            rod(p-along*.043,p+along*.043,.015,'rim',6)
        for y in (-.33,.33):
            stud(base+X*s*.369+along*y+up*.07,up,.015)
    panel(0,-.416,.003,(1.246,.016,.009),'tyre')

def brush_guard():
    # Feet bolt to the bumper outside the winch. Keep both lamps exposed.
    pipe([(-.495,-2.362,.67),(-.495,-2.415,1.052),
          (-.419,-2.416,1.137),(.419,-2.416,1.137),(.495,-2.415,1.052),
          (.495,-2.362,.67)],.034,S,9)
    rod((-.491,-2.402,.919),(.491,-2.402,.919),.022,S)
    plate((0,-2.179,.486),(1.305,.43,.047),S,.068,axes=slope(-.5))
    for i in range(-2,3):
        plate((i*.179,-2.186,.466),(.073,.307,.031),M,.017,axes=slope(-.5))
    for s in (-1,1):
        pipe([(s*.49,-2.412,1.041),(s*.817,-2.377,1.041),
              (s*.889,-2.337,.982),(s*.913,-2.265,.784),(s*.773,-2.273,.69)],.025,S,8)
        plate((s*.49,-2.361,.71),(.115,.106,.134),M,.012)
        p=V((s*.336,-2.403,.63))
        plate(p,(.079,.137,.109),S,.013)
        rod(p-X*.108-Y*.061,p+X*.108-Y*.061,.022,'rim',8)
        pipe([p+V((dx,-.061-.037*t,dz)) for dx,t,dz in
              [(-.073,0,0),(-.073,.8,-.068),(-.048,1,-.109),(.048,1,-.109),
               (.073,.8,-.068),(.073,0,0)]],.018,'gold',7)

def arch(s,y):
    plate((s*.94,y,1.043),(.523,1.11,.084),A,.069,.018)
    plate((s*1.04,y,.997),(.309,1.044,.023),M,.03)
    plate((s*1.191,y,1.038),(.035,.993,.064),M,.012)
    for j in range(-2,3):
        stud((s*1.161,y+j*.216,1.084),Z,.014,S)
    for sign in (-1,1):
        plate((s*.931,y+sign*.589,.895),(.487,.36,.062),M,.026,axes=slope(-sign*1.033))
    # Flexible trailing flap and its clamp, well outside the tread sweep.
    plate((s*1.013,y+.662,.618),(.344,.033,.3),'tyre',axes=slope(.084))
    plate((s*1.013,y+.676,.505),(.346,.038,.26),M,axes=slope(.084))
    plate((s*1.013,y+.675,.737),(.35,.035,.044),S)
    for dx in (-.122,.122):
        stud((s*1.013+dx,y+.692,.737),Y,.013)

def recovery_board(s):
    # Paired traction boards lashed across the back half of each sill.
    c=V((s*1.014,.503,.926))
    for offset in (-.016,.014):
        plate(c+s*X*offset,(.658,.186,.029),M,.038,axes=a.side(s))
    for j in range(-4,5):
        plate(c+s*X*.037+Y*j*.063,(.023,.026,.132),'wear')
    for y in (-.194,.194):
        p=c+Y*y
        plate(p+s*X*.052,(.016,.043,.216),'tyre')
        for z in (-.102,.102):
            plate(p+Z*z,(.117,.043,.014),'tyre')
        plate(p+s*X*.062+Z*.031,(.015,.053,.043),S)
        plate(p+s*X*.071+Z*.031,(.007,.03,.019),'rim')

def cargo(s):
    # Webbed field pack, compression straps, side pocket and fuel can.
    p=V((s*.547,1.478,1.403))
    curved(p,[(-.021,0,.168,.211),(.046,0,.212,.251),(.249,.01,.209,.237),
              (.323,.024,.18,.206),(.366,.04,.111,.169)],'canvas')
    for offset in (-.098,.098):
        pipe([p+X*offset+Y*y+Z*z for y,z in [(-.22,.018),(-.22,.24),(-.14,.338),
              (0,.367),(.175,.352),(.226,.216),(.226,.015)]],.021,'tyre',5)
    plate(p+X*s*.193+Z*.131,(.083,.286,.193),A,.027,.023)
    # Fuel cans stand on the rear corners, either side of the spare.
    q=V((s*.656,2.032,1.28))
    plate(q-Z*.013,(.342,.232,.046),S,.016)
    plate(q+Z*.17,(.28,.174,.361),A,.022,.023)
    for sign in (-1,1):
        for side in (-1,1):
            beam(q+V((-.106,side*.086,.17+sign*.124)),
                 q+V((.106,side*.086,.17-sign*.124)),.019,.018,A)
    pipe([q+V((dx,0,z)) for dx,z in [(-.03,.344),(-.03,.4),(.09,.4),(.114,.341)]],.017,A)
    rod(q-X*.096+Z*.34,q-X*.096+Z*.377,.034,S)
    plate(q+Z*.183,(.308,.212,.043),'tyre',.013)
    plate(q+Y*.111+Z*.183,(.071,.014,.06),'rim')
    plate(q+Y*.12+Z*.183,(.045,.009,.029),S)
    for dx in (-.134,.134):
        plate(q+V((dx,-.098,.095)),(.034,.026,.224),S)

    # A low steel ammunition chest sits on the outer rear fender.
    box=V((s*1.058,1.552,1.207))
    plate(box,(.263,.483,.244),A,.02,.013)
    plate(box+Z*.122,(.276,.498,.042),S,.014)
    plate(box+Z*.147,(.246,.46,.016),M,.014)
    for y in (-.157,.157):
        plate(box+Y*y+X*s*.133+Z*.064,(.022,.054,.116),S)
        plate(box+Y*y+X*s*.148+Z*.047,(.012,.041,.028),'rim')
    pipe([box+V((0,dy,z)) for dy,z in
          [(-.098,.149),(-.074,.186),(.074,.186),(.098,.149)]],.012,S)

def spare_mount():
    c=V((0,2.396,1.385))
    for s in (-1,1):
        beam((s*.394,2.18,.641),(s*.062,2.183,1.396),.075,.069,S)
    rod(c-Y*.245,c-Y*.124,.105,S,10)
    tyre(c,Y)
    lathe(c,Y,[(.207,.056),(.224,.083),(.245,.061),(.26,.061)],['rim',S,S],8)
    rod(c+Y*.25-X*.136,c+Y*.25+X*.136,.018,'rim',7)

def bedroll():
    # Canvas roll with compressed ends and two cinch straps between the packs.
    c=V((0,1.554,1.559))
    lathe(c,X,[(-.315,.105),(-.29,.142),(-.181,.149),(-.159,.138),
               (0,.155),(.159,.138),(.181,.149),(.29,.142),(.315,.105)],'canvas',14)
    for s in (-1,1):
        p=c+X*s*.163
        rod(p-X*.025,p+X*.025,.151,'tyre',14)
        plate(p+Z*.149,(.061,.055,.014),S)
        plate(p+Z*.156,(.041,.03,.008),'wear')
        plate(p-Y*.001-Z*.139,(.062,.336,.024),S)

def lightbar():
    c=V((0,-.362,2.081))
    plate(c,(1.164,.123,.107),S,.018,.009)
    for sign in (-1,1):
        plate(c+Z*sign*.044-Y*.065,(1.107,.053,.019),S)
        plate(c+X*sign*.561-Y*.064,(.036,.052,.099),S)
        stud(c+X*sign*.561-Y*.09,-Y,.012)
    for i in range(-6,7):
        p=c+X*i*.084
        plate(p-Y*.069,(.071,.022,.062),O,.009)
        plate(p+X*.042-Y*.073,(.013,.036,.077),S)
        plate(p+Z*.057+Y*.008,(.017,.097,.019),S)
    for z in (-.028,0,.028):
        plate(c+Y*.07+Z*z,(1.083,.036,.012),S)

def gun_ring():
    center=V((0,.451,2.021))
    for r in (.331,.424):
        lathe(center,Z,[(0,r-.034),(0,r),(.058,r),(.058,r-.034)],S,24,loop=True)
    # The saddle spans both cage rails. Its bearing face meets the Kord's
    # pedestal at 2.085 - .025, with room for the full 25 mm recoil stroke.
    plate(center-Z*.009,(1.622,.148,.052),S,.022)
    lathe(center,Z,[(.017,.158),(.028,.158),(.039,.144)],['rim',S],20)
    for i in range(8):
        arm=X*cos(i*pi/4)+Y*sin(i*pi/4)
        beam(center+arm*.31+Z*.027,center+arm*.402+Z*.027,.041,.032,S)
        stud(center+arm*.406+Z*.057,Z,.013)
    for s in (-1,1):
        rod((s*.81,.205,2.034),(s*.327,.205,2.034),.04,S)
        rod((s*.805,-.375,2.024),(s*.272,.147,2.032),.029,S)
        pipe([(s*x,.451+y,z) for x,y,z in [(.81,-.22,2.037),(.725,-.168,2.151),
              (.725,.207,2.151),(.81,.26,2.037)]],.021,S,8)

def body():
    group('Chassis')
    plate((0,0,.527),(1.56,4.12,.31),M,.25,.069)
    plate((0,-.01,.722),(1.91,4.13,.157),A,.14,.044)
    plate((0,-.71,1.01),(1.69,.326,.472),A,.06,.045)
    # Sloping nose, radiator, inset slats, recovery winch and tow eyes.
    loft([rect_section(y,[(0.76,.684),(.872,.828),(.814,z-.067),(.663,z)])
          for y,z in [(-2.23,1.10),(-1.93,1.17),(-.77,1.329)]],A)
    hood()
    plate((0,-2.24,.893),(1.085,.056,.344),G,.02)
    for i in range(-5,6):
        plate((i*.092,-2.277,.897),(.027,.041,.313),M,.006)
    plate((0,-2.296,.646),(1.656,.181,.163),S,.052,.02)
    rod((-.252,-2.37,.739),(.252,-2.37,.739),.089,S,12)
    for i in range(12):
        x=(i-6)*.025
        rod((x,-2.37,.739),(x+.019,-2.37,.739),.092,'rim',10)
    for x in (-.195,.195):
        plate((x,-2.373,.749),(.074,.215,.214),S,.016,.013)
    plate((0,-2.44,.736),(.312,.089,.062),'rim',.01)
    brush_guard()
    for s in (-1,1):
        c=V((s*.687,-2.22,.919))
        lathe(c,-Y,[(-.039,.119),(.081,.115),(.088,.1),(.081,.088),(.029,.082)],
              [S,S,'rim','tyre'],14)
        lamp(c)
        for dx in (-.051,.051):
            rod(c+X*dx-Y*.098-Z*.095,c+X*dx-Y*.098+Z*.104,.009,S,6)
        # Open sides, front and rear wheel arches, frame rails, suspension.
        for y in (-1.56,1.56):
            shock(s,y)
            rod((0,y,.48),(s*1.012,y,.48),.083,T,9)
            for off in (-1,1):
                rod((s*.508,y+off*.351,.383),(s*.972,y,.489),.043,S)
            arch(s,y)
        plate((s*.94,.009,.529),(.456,1.776,.084),M,.02)
        for j in range(12):
            plate((s*1.067,(j-5.5)*.14,.574),(.16,.029,.017),'tyre')
        rod((s*1.14,-.922,.511),(s*1.14,.922,.511),.04,S)
        plate((s*.927,.044,.92),(.106,1.795,.353),A,.019,.027)
        plate((s*.929,.019,.716),(.125,1.752,.157),M,.017)
        plate((s*.967,.019,.613),(.105,1.743,.092),M,.014)
        recovery_board(s)
        for y in (-.424,.55):
            for i in range(4): stud((s*.979,y-.325+i*.213,.818),s*X)
            pipe([(s*.96,y-.143,1.037),(s*1.013,y-.143,1.087),(s*1.013,y+.143,1.087),(s*.96,y+.143,1.037)],.014,S)
        badge((s*.984,-.47,.938),s*Y,Z,.29,.238)
        # Cage bends, sockets, pillar braces, wing mirrors and tie points.
        pipe([(s*.903,-.792,.91),(s*.889,-.774,1.309),(s*.81,-.427,1.971),
              (s*.81,-.32,2.037),(s*.81,.984,2.037),(s*.83,1.177,1.927),(s*.91,1.797,1.083)],.043,S,10)
        for y in (.193,1.03):
            rod((s*.919,y,1.019),(s*.81,y,2.037),.039,S,10)
            rod((s*.919,y,1.019),(s*.903,y,1.152),.055,S,8)
        pipe([(s*.883,-.734,1.309),(s*1.155,-.761,1.488),(s*1.157,-.757,1.595)],.018,S)
        plate((s*1.156,-.765,1.566),(.151,.065,.213),A,.016,.017)
        plate((s*1.156,-.729,1.566),(.129,.017,.19),O,.014)
        tail((s*.688,2.198,.834))
        plate((s*.678,2.18,1.082),(.273,.037,.088),M,.015)
        rod((s*.578,2.21,1.085),(s*.778,2.21,1.085),.024,S)
        seat(.425*s,-.181)
        crew(.425*s,-.181,s<0)
        seat(.542*s,.62)
    seat(0,.62)
    for y in (-.367,.998): rod((-.809,y,2.034),(.809,y,2.034),.04,S)
    rod((0,-.771,1.262),(0,-.365,2.032),.027,S)
    rod((- .879,-.749,1.312),(.879,-.749,1.312),.039,S)
    for s in (-1,1):
        rod((s*.787,1.011,2.02),(0,1.019,1.01),.034,S)
    lightbar()
    gun_ring()
    plate((0,1.637,1.02),(1.734,1.077,.487),A,.057,.033)
    plate((0,1.46,1.322),(1.585,.719,.195),M,.06,.027)
    bedroll()
    for s in (-1,1):
        cargo(s)
        # Low side rails and load bars behind the rotating pintle.
        pipe([(s*.806,.919,2.034),(s*.79,.985,2.098),(s*.77,1.427,2.098),
              (s*.813,1.488,1.237)],.027,S)
        rod((s*.78,1.425,2.092),(s*.825,1.149,1.943),.023,S)
    for y in (1.044,1.232,1.417):
        rod((-.781,y,2.072),(.781,y,2.072),.024,S)
    spare_mount()
    antenna((-.867,1.958,1.124),1.524)
    plate((0,2.141,.578),(1.984,.182,.137),S,.02)
    group('Wheels_4x4')
    for s in (-1,1):
        for y in (-1.56,1.56): tyre((s*1.015,y,.48),s*X)
    for index,x in enumerate((-.542,.542,0)):
        group(f'Passenger_{index}')
        crew(x,.62)
    group('Heavy_MG')
    kord((0,.451,2.085))

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    a.groups=[]
    body()
    mount=bpy.data.objects.new('Turret',None)
    mount.location=(0,.451,2.07)
    bpy.context.collection.objects.link(mount)
    materials={f:a.atlas(f) for f in ('orelia','severia')}
    objects=[part.finish(mount if part.name=='Heavy_MG' else None,materials['orelia']) for part in a.groups]
    wheels=next(obj for obj in objects if obj.name=='Wheels_4x4')
    for v in wheels.data.vertices:
        if v.co.z<.003: v.co.z=0
    a.bake_ao(objects)
    for faction,mat in materials.items():
        for obj in objects: obj.data.materials[0]=mat
        bpy.context.view_layer.update()
        path=a.OUT/f'cavalry_{faction}.glb'
        bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',
            export_yup=True,export_apply=True,export_tangents=True,export_image_format='AUTO',
            export_vertex_color='NAME',export_vertex_color_name='AO',
            export_cameras=False,export_animations=False,export_lights=False)
        a.inspect_glb(path)

    cam=a.studio()
    for faction,mat in materials.items():
        for obj in objects: obj.data.materials[0]=mat
        a.render('cavalry_'+faction,objects,cam)

if __name__=='__main__': main()
