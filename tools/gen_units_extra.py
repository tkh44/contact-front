"""Iron Crossing | extra infantry. Blender 4.5 LTS, metres.
blender -b --python-exit-code 1 -P tools/gen_units_extra.py
Append -- --no-preview to build and check only, or -- --preview to recheck/render.
"""
import io
import json
import os
from pathlib import Path
import struct
import sys
from math import pi, sin, cos

import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from mathutils import Vector as V

HERE = Path(__file__).resolve().parent
MODELS = HERE.parent / 'assets' / 'models'
PREVIEW = HERE / 'units_extra_preview.png'
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
import gen_infantry as inf
from gen_infantry import (Frame, Z, M, loft, band, panel, tube, pad,
                          segment, material)

KINDS = ('officer_drone', 'breach', 'single_soldier', 'single_prone')
FACTIONS = ('orelia', 'severia')
PIVOT = (0., 2.4, .15)  # glTF


class Swatch(io.BytesIO):
    """Pillow writes the reference swatch here. Blender reads a RAM-only JPEG."""
    def __init__(self, name):
        super().__init__()
        self.name = name
        self.fd = os.memfd_create(name)

    def __str__(self):
        self.seek(0)
        with Image.open(self) as source:
            im = source.resize((512, 512), Image.Resampling.LANCZOS)
        jpg = io.BytesIO()
        im.save(jpg, 'JPEG', quality=85, subsampling=0, optimize=True)
        os.write(self.fd, jpg.getvalue())
        return '/proc/self/fd/' + str(self.fd)

    def read_bytes(self):
        return os.pread(self.fd, os.fstat(self.fd).st_size, 0)


class Swatches(dict):
    def __truediv__(self, name):
        if name not in self:
            self[name] = Swatch(name)
        return self[name]


def palette():
    # Keep the original noise seeds, exact dyes, stitch relief and surface response.
    bank = Swatches()
    try:
        inf.palette(bank)
        for img in bpy.data.images:
            for name, swatch in bank.items():
                if img.filepath == '/proc/self/fd/' + str(swatch.fd):
                    img.name = img.filepath = name[:-4] + '.jpg'
                    assert tuple(img.size) == (512, 512) and img.packed_file
    finally:
        for swatch in bank.values():
            os.close(swatch.fd)
    material('matte', 'Dyed gear', 'ffffff', .73)
    material('polish', 'Optics and fittings', 'ffffff', .26, .53)
    material('case', 'Graphite housing', '424b4c', .44, .26)
    material('carbon', 'Carbon spars', '191e21', .36, .28)
    material('rubber', 'Elastomer', '15181a', .83)
    material('hazard', 'Safety stencil', 'f4aa25', .52, .09)
    material('lcd', 'Display glass', '202e2c', .53, .05, .10)
    material('route', 'Navigation overlay', '91b49c', .47, .03, .24)
    material('grid', 'Map contours', '435b55', .51, .04, .12)
    material('soot', 'Exhaust residue', '141614', .94)
    material('eo', 'Dichroic coating', '2379bb', .12, .46, .22)
    for side, c in zip(FACTIONS, ('ffbc05', 'ff182b')):
        material(side, side.title() + ' beacon', c, .23, .08, 2.2)
    for k, opacity in [('wash', .052), ('tip', .11)]:
        mat = material(k, 'Rotor sweep ' + k, '657379', .42, .2)
        mat.use_backface_culling = False
        mat.surface_render_method = 'BLENDED'
        mat.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = opacity


class FieldMesh(inf.Surface):
    """Thin out loft stations on fabric folds and small hardware, keeping hard seams."""
    def __init__(self, lod):
        super().__init__()
        self.lod = lod
        self.sleeves = []

    def loft(self, w, rows, mat, n=8, **kw):
        sleeve = mat == 'cloth' and len(rows)==10 and rows[0][0]==-.067
        if sleeve:
            self.sleeves.append(w)
        if self.lod == 1 and mat == 'tape' and not kw.get('caps', True):
            rows = [(.103,.087,.085),(.145,.084,.083)]
        if self.lod == 2:
            if mat=='cloth' and len(rows)>=9:
                n = min(n,8 if len(rows)<12 else 10)
            elif mat=='sole' and len(rows)==2 and kw.get('bevel'):
                n = 4  # square-cut tread blocks
            elif mat=='tape':
                n = 8  # Match the sleeve's angular stations.
            elif kw.get('bevel') and isinstance(mat,str) and len(rows)<=3:
                n = min(n,4 if kw.get('hard') else 6)
            elif len(rows)==2 and n<=8:
                n = min(n,6)
        super().loft(w, rows, mat, n, **kw)


def batch_trims(mesh):
    """Encode solid trim colours per corner, keeping the three PBR sets and IFF.
    A single instance now has six draw calls, irrespective of faction.
    """
    colors = mesh.color_attributes['Dye']
    old = list(mesh.materials)
    slots = [M[k] for k in ('cloth','vest','steel','tape','matte','polish')]
    indices = []
    rgba = np.ones((len(mesh.loops), 4), np.float32)
    for face in mesh.polygons:
        mat = old[face.material_index]
        if mat in slots[:4]:
            indices.append(slots.index(mat))
        else:
            indices.append(5 if mat in [M[k] for k in ('lens','glint','glass','edge')] else 4)
            rgba[face.loop_start:face.loop_start+face.loop_total] = mat.diffuse_color
    ao = np.empty_like(rgba)
    colors.data.foreach_get('color',ao.ravel())
    colors.data.foreach_set('color',(rgba*ao).ravel())
    mesh.color_attributes.active_color = colors
    mesh.materials.clear()
    for m in slots:
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index', np.array(indices, dtype=np.int32))
    mesh.update()


def cylinder(w, start, end, r, mat, n=10, end_r=None):
    """Lathe along the sight line, including caps on tiny optics."""
    loft(w.pitch(-pi/2), [(start,r,r),(end,end_r or r,end_r or r)], mat, n)


def display(w, width, height):
    # Screen plane is local XY. Its raised traces stay readable at grazing angles.
    def line(x, y, a, b, c, z=.001):
        panel(w.at(x*width, y*height, z), (a*width, b*height, .0012), c)
    line(0,0,1,1,'lcd',0)
    for i in (-.4,-.2,0,.2,.4):
        line(i,0,.009,.96,'grid')
        line(0,i,.96,.013,'grid')
    for x,y,a,b in [(-.31,.18,.18,.21),(.25,-.15,.24,.18),(.12,.32,.2,.15),
                    (-.29,-.26,.23,.14),(.31,.19,.12,.08)]:
        line(x,y,a,b,'grid')
    for x,y,a,b in [(-.09,-.19,.017,.41),(.04,.018,.28,.028),(.177,.12,.017,.23),
                    (-.39,.40,.14,.045)]:
        line(x,y,a,b,'route',.002)
    line(.176,.26,.062,.093,'trim',.0026)
    for x,y in [(-.09,-.38),(-.09,.018),(.177,.018)]:
        line(x,y,.035,.051,'route',.0025)


def rugged(w, width, height):
    panel(w,(width,height,.018),'rubber',.17)
    panel(w.at(0,0,.008),(width-.01,height-.01,.007),'case',.15)
    for s in (-1,1):
        for t in (-1,1):
            panel(w.at(s*(width/2-.014),t*(height/2-.017)),(.026,.03,.027),'black')
    display(w.at(0,0,.012),width-.036,height-.027)


def binoculars(w):
    panel(w,(.101,.043,.021),'clamp')
    cylinder(w,-.043,.043,.011,'steel',8)
    wheel = w.at(0,0,.017)
    cylinder(wheel,-.026,.006,.015,'rubber',10)
    for y in (-.021,-.013,-.005,.003):
        band(wheel.pitch(-pi/2),y,.016,.016,.003,'case',10)
    for s in (-1,1):
        eye = w.at(.041*s,0,0)
        loft(eye.pitch(-pi/2),[(-.075,.025,.025),(-.05,.025,.025),
             (-.039,.033,.033),(.024,.035,.035),(.051,.041,.041),(.074,.041,.041)],
             ['black','case','rubber','clamp','black'],12,crease=(1,2,3,4))
        cylinder(eye,-.083,-.069,.028,'rubber')
        cylinder(eye,-.084,-.083,.021,'glass')
        barrel = eye.pitch(-pi/2)
        for j in range(5):
            band(barrel,-.031+.011*j,.035+j*.0004,.035+j*.0004,.004,'black',12)
        band(barrel,.051,.042,.042,.006,'case',12)
        loft(barrel,[(.073,.041,.041),(.084,.041,.041),(.084,.034,.034),
                     (.075,.032,.032)],['rubber','steel','black'],12,crease=(1,2),caps=False)
        cylinder(eye,.074,.075,.032,'glass',12)
        cylinder(eye,.075,.076,.026,'lens',12)
        cylinder(eye.at(-.01,0,.01),.076,.077,.004,'glint',6)


def officer(body):
    # Hinge along the bottom of the chest mount. The map faces up and outward.
    tablet = body.at(0,.27,.384).pitch(-.57)
    panel(body.at(0,.178,.399),(.225,.049,.106),'black')
    tube(tablet(-.122,-.074,0),tablet(.122,-.074,0),.016,'edge',8)
    rugged(tablet,.222,.155)
    for s in (-1,1):
        tube(body(s*.115,.147,.462),tablet(.11*s,.047,0),.004,'web',5)
    # Drop-leg pistol, retention strap and swept grip.
    leg = Frame((.224,-.016,.736)).pitch(.16)
    loft(leg,[(-.088,.021,.034),(-.059,.028,.043),(.048,.031,.053),
              (.082,.029,.051)],['black','web','black'],bevel=.41)
    panel(leg.at(.029,0,.027),(.012,.055,.041),'pad')
    panel(leg.at(.002,.024,.063),(.034,.037,.127),'steel')
    panel(leg.at(.01,-.045,.108).pitch(-.29),(.035,.129,.04),'steel')
    panel(leg.at(.015,-.101,.093),(.036,.038,.055),'black')
    band(leg.at(-.05,0),-.035,.086,.108,.029,'web',10)
    tube(body(.174,0,.114),leg(0,-.009,.07),.022,'web',6)
    # Right hand cups the field glasses, the extended left index gives direction.
    bino = Frame((.119,.357,1.487)).yaw(-.19).pitch(-.14)
    binoculars(bino)
    hand = Frame((-.356,.675,1.474)).yaw(-.29).pitch(.045)
    inf.arm(-1,body(-.205,0,.493),hand,False,True)
    inf.arm(1,body(.205,0,.493),bino.at(.079,.002,-.026),False)
    tube(hand(.017,.022,.027),hand(.02,.113,.026),.016,'glove',7,end=.012)
    pad(hand.at(.02,.111,.026),.012,.015,.012,'glove')
    tube(hand(.026,.002,.018),hand(.042,.039,.058),.014,'glove',6)
    for s in (-1,1):
        lug = bino(.068*s,-.032,-.019)
        panel(Frame(lug),(.013,.012,.014),'steel')
        fold = body(.115*s,.16,.497)
        tube(body(.087*s,.025,.552),fold,.003,'strap',5)
        tube(fold,lug,.003,'strap',5)


def operator(body):
    c = Frame((-.018,.507,.778)).pitch(.70)
    rugged(c,.316,.19)
    loft(c,[(-.042,.098,.052),(-.029,.127,.069),(-.007,.144,.082)],
         'case',bevel=.41)
    panel(c.at(0,0,-.047),(.137,.087,.018),'black')
    for j in range(5):
        panel(c.at((j-2)*.02,0,-.057),(.01,.065,.004),'rubber')
    for s in (-1,1):
        panel(c.at(.093*s,-.089,-.014),(.036,.013,.026),'black')
        panel(c.at(.093*s,-.096,-.014),(.021,.005,.01),'steel')
        for j in range(3):
            panel(c.at(.145*s,-.017-.014*j,.015),(.012,.008,.006),'clamp')
        loft(c.at(s*.167,0).pitch(-pi/2),[(-.105,.019,.024),(-.076,.028,.031),
             (.025,.036,.034),(.069,.028,.027)],'rubber',8)
        tube(c(s*.117,.084,0),c(s*.117,.098,.004),.016,'black',8)
        tube(c(.144*s,.021,.008),c(.144*s,.021,.023),.02,'black',8)
        base = c(s*.117,.084,0)
        tip = base + V((s*.045,.048,.195))
        tube(base,tip,.009,'black',7,end=.006)
        tube(base,base+(tip-base)*.26,.015,'edge',7)
        pad(Frame(tip),.007,.007,.009,'black')
        tube(c(.144*s,.021,.019),c(.144*s,.021,.051),.01,'edge',6)
        tube(c(.144*s,.021,.05),c(.144*s,.021,.06),.018,'black',8)
        inf.arm(s,body(.205*s,0,.493),c.at(s*.178,-.038,0),False,True)
    unit = body.at(0,-.203,.349)
    loft(unit,[(-.203,.095,.047),(-.176,.136,.079),(-.069,.151,.088),
               (.13,.136,.08),(.182,.116,.06),(.2,.089,.046)],'vest',bevel=.41)
    loft(unit.at(0,-.065),[(-.145,.083,.032),(-.104,.108,.044),
               (.098,.111,.04),(.14,.079,.023)],'web',bevel=.46)
    panel(unit.at(0,0,.182),(.212,.112,.048),'case',.35)
    for j in range(5):
        panel(unit.at((j-2)*.017,-.056,.185),(.008,.006,.025),'rubber')
    for t in (-1,1):
        band(unit.at(0,-.013),t*.084,.148,.099,.021,'strap',bevel=.4)
        panel(unit.at(.067*t,-.109,0),(.021,.007,.212),'strap')
        panel(unit.at(.067*t,-.114,.084),(.031,.011,.041),'rubber')
        panel(unit.at(.067*t,-.121,.083),(.021,.005,.014),'steel')
        panel(unit.at(.083*t,-.057,.184),(.024,.01,.039),'black')
        panel(unit.at(.083*t,-.064,.183),(.016,.005,.015),'edge')
        tube(unit(t*.072,0,.199),unit(t*.072,0,.227),.015,'black',8)
    base = unit(.072,0,.22)
    tube(base,base+Z*.095,.01,'black',8)
    for j in range(7):
        tip = base + V((.013+.007*j,-.003-.012*j,.127-.004*j))
        tube(base,tip,.006-.00035*j,'black',6,end=.0057-.00035*j)
        base = tip
    pad(Frame(base),.006,.006,.013,'edge')
    # Cross-pack sling lies outside the radio case, clear of the controls.
    gun = body.at(-.252,-.359,.562).yaw(pi/2).pitch(-.76)
    carbine(gun)
    for x,y in [(-.149,.079),(.149,.539)]:
        tube(body(x,-.064,.529),gun(0,y,.04),.012,'web',6)


def carbine(w):
    return inf.rifle(w,short=True)


def thermobaric(body):
    w = Frame(body(.235,.029,.609)).pitch(.018)
    shaft = w.pitch(-pi/2)
    # Moulded transit bumpers, raised sealing rings and a recessed muzzle cover.
    profile = [(-.422,.088),(-.411,.105),(-.366,.105),(-.353,.09),(-.327,.082),
               (.49,.082),(.523,.089),(.538,.104),(.583,.104),(.596,.09)]
    loft(shaft,[(h,r,r) for h,r in profile],
         ['soot','rubber','steel','clamp','tube','clamp','steel','rubber','soot'],
         16,crease=tuple(range(1,9)),tone=lambda j,k:.91+.09*cos(3*k+j) if 2<=j<=7 else .62+.18*sin(5*k))
    for s,h in [(-1,-.422),(1,.596)]:
        lip = [(0,.086),(.007,.084),(.008,.074),(.002,.064)]
        rows = [(h+s*d,r,r) for d,r in lip]
        loft(shaft,rows[::s],['steel','clamp','soot'][::s],16,crease=(1,2),caps=False,
             tone=lambda j,k:.76+.18*sin(5*k+2*j))
        cylinder(w,min(h,h+.002*s),max(h,h+.002*s),.065,'soot',16)
        band(shaft,h-.034*s,.108,.108,.012,'black',16)
    for h, r, wid, key in [(-.309,.084,.019,'hazard'),(-.197,.086,.039,'steel'),
                           (.026,.085,.089,'black'),(.161,.086,.035,'steel'),
                           (.421,.084,.035,'hazard'),(.462,.084,.012,'hazard')]:
        band(shaft,h,r,r,wid,key,16)
    for j in range(6):
        band(shaft,.254+j*.026,.085,.085,.008,'clamp',16)
    sight = w.at(-.079,.211,.058)
    cylinder(sight,-.074,.052,.021,'black')
    cylinder(sight,.038,.072,.026,'steel')
    cylinder(sight,.072,.073,.02,'lens')
    cylinder(sight,-.084,-.068,.025,'rubber')
    panel(sight.at(.019,0,-.015),(.044,.078,.032),'steel')
    panel(w.at(0,.071,-.083),(.117,.249,.052),'pad',.39,True)
    panel(w.at(0,.212,-.094),(.084,.165,.068),'clamp')
    loft(w.at(0,.196,-.15).pitch(-.15),[(-.066,.021,.028),(-.053,.022,.026),
         (.017,.017,.023),(.06,.022,.029)],'black',bevel=.39)
    tube(w(0,.219,-.169),w(0,.256,-.123),.006,'steel',5)
    panel(w.at(-.038,.374,-.082),(.116,.12,.063),'black',.31)
    for y in (.096,.394):
        panel(w.at(-.041,y,.079),(.058,.063,.027),'steel')
        for s in (-1,1):
            panel(w.at(-.041+s*.019,y,.121),(.008,.015,.071),'clamp')
        panel(w.at(-.041,y,.155),(.044,.013,.008),'steel')
    for s in (-1,1):
        panel(w.at(s*.082,-.08,0),(.003,.114,.034),'trim')
        for j in range(3):
            panel(w.at(s*.084,-.103+j*.021,0),(.003,.009,.027),'clamp')
    return w.at(-.077,.376,-.102), w.at(.006,.196,-.146)


def assault_kit(body, i):
    # Bias the collar down at the throat.
    loft(body,[(.467,.164,.124),(.504,.159,.13),(.561,.133,.112),(.588,.105,.104)],
         ['web','vest','pad'],12,crease=(1,2),
         warp=lambda j,k,x,y,z:(x,y,z-.032*max(0,y/.13)*j/3))
    apron = body.at(0,.142,.166).pitch(.18 if i else .45)
    loft(apron,[(-.214,.055,.013),(-.186,.081,.02),(-.064,.108,.022),(.006,.105,.019)],
         ['web','vest','pad'],8,bevel=.43,crease=(1,2))
    for z in (-.09,-.057):
        panel(apron.at(0,.022,z),(.158,.006,.012),'web')
    for t, sleeve in zip((-1,1),inf.B.sleeves,strict=True):
        # Bound Kevlar flap on just the outer three facets of the sleeve.
        # Match the nine-sided cloth exactly and tuck both ends into it.
        angles = [k*2*pi/9 for k in (range(1,5) if t>0 else range(-4,0))]
        rows = []
        for z,rx,ry in ((.006,.086,.085),(.014,.092,.091),(.036,.094,.093),
                        (.085,.09,.088),(.094,.085,.083)):
            row = []
            for k,a in enumerate(angles):
                tuck = .006 if k in (0,3) else 0.
                row.append(((rx-tuck)*sin(a),-(ry-tuck)*cos(a),
                            z+(.021 if z<.04 else -.014)*cos(a)**2))
            rows.append(row)
        inf.strip(sleeve,rows,['web','pad','vest','web'])
    bag = body.at(0,-.213,.34)
    loft(bag,[(-.2,.089,.048),(-.169,.13,.072),(-.071,.151,.088),
              (.102,.145,.082),(.168,.126,.069),(.201,.089,.048)],'vest',bevel=.46)
    for t in (-1,1):
        pack = bag.at(.064*t,-.078,-.023)
        loft(pack,[(-.131,.039,.02),(-.103,.059,.036),(.059,.058,.034),
             (.092,.051,.028)],'pad',bevel=.4)
        panel(pack.at(0,-.033,.048),(.107,.013,.028),'strap')
        panel(pack.at(0,-.036,-.02),(.023,.008,.164),'strap')
        panel(pack.at(0,-.042,.042),(.034,.009,.043),'steel')
        panel(pack.at(0,-.047,.042),(.023,.004,.023),'rubber')
        panel(pack.at(0,-.05,.042),(.026,.004,.006),'edge')
    for z in (-.098,.112):
        band(bag.at(0,-.012),z,.152,.102,.022,'strap',bevel=.39)
    s = -1 if i==1 else 1
    rack = bag.at(s*.125,-.078,.006)
    if i == 2:
        tube(rack(0,0,-.245),rack(0,0,.362),.016,'edge',7)
        tube(rack(0,0,.34),rack(.081,0,.394),.021,'steel',7,end=.009)
        panel(rack.at(-.039,0,.355),(.105,.052,.028),'steel')
        for t in (-1,1):
            tube(rack(0,0,-.217),rack(.019*t,0,-.264),.012,'steel',6,end=.009)
        band(rack,.302,.019,.019,.026,'black',8)
    else:
        for t in (-1,1):
            tube(rack(t*.05,0,-.203),rack(t*.019,0,.277),.012,'steel',6)
            tube(rack(t*.05,0,-.214),rack(t*.042,0,-.092),.018,'rubber',6)
            tube(rack(t*.018,0,.273),rack(-t*.023,0,.351),.017,'edge',6)
            tube(rack(-t*.023,0,.351),rack(-t*.008,0,.397),.017,'steel',6,end=.009)
        cylinder(rack.at(0,0,.306),-.024,.024,.023,'black',8)
    for h in (-.117,.156):
        band(rack,h,.056,.032,.026,'web',8,bevel=.42)


def soldier(role, i, placement):
    single = role.startswith('single')
    breach = role == 'breach'
    inf.B = FieldMesh(2 if single else 1 if breach else 0)
    prone = role == 'single_prone'
    if single:
        inf.fighter('prone' if prone else 'standing',0)
    else:
        low = role == 'operator' or (breach and i == 0)
        pelvis = V((0,0,.411 if low else (.944,.91,.926)[i]))
        body = Frame(pelvis).pitch(-(.25 if low else .119 if not breach else .219))
        for s in (-1,1):
            inf.stance('crouched' if low else 'standing',i,s,pelvis)
        inf.torso(body,False,breach or role=="operator")
        skull = Frame(body(.02 if breach else 0,.059,.681))
        skull = skull.pitch(-.39 if role=='operator' else -.06).yaw(-.24 if role=='officer' else 0)
        neck, length = segment(body(0,0,.51),skull(0,-.018,-.023))
        loft(neck,[(0,.081,.079),(.065,.093,.089),(length,.069,.069)],
             'knit' if inf.EAST else 'web')
        inf.head(skull)
        if inf.EAST:
            tube(skull(-.113,0,-.033),skull(-.083,.107,-.081),.005,'black',5)
            tube(skull(-.083,.107,-.081),skull(-.039,.12,-.076),.009,'black',6)
        if role == 'officer':
            officer(body)
        elif role == 'operator':
            operator(body)
        else:
            if i == 0:
                hands = thermobaric(body)
            else:
                gun = Frame(body(.121,.048,.544)).yaw(-.123).pitch(-.115 if i==1 else .016)
                hands = carbine(gun)
            for s, hand in zip((-1,1),hands):
                inf.arm(s,body(.205*s,0,.493),hand,False,s==-1)
            assault_kit(body,i)
    bm = inf.B.bm
    if prone:
        # Lock the original crawl origin independently of barrel and boot length.
        mid = .219207585 if inf.EAST else .209747612
        inf.settle_prone(bm)
        for v in bm.verts:
            v.co.y -= mid
            v.co.z *= .90
    x,y,yaw = placement
    ob = inf.B.finish(('Point','Left','Right')[i],(x,y,0),yaw)
    ob.name = ob.data.name = ('Rifleman' if single else
        ('Breacher','Assault L','Assault R')[i] if breach else role.title())
    if single:
        batch_trims(ob.data)
    print(ob.name,len(ob.data.polygons),flush=True)
    assert abs(min(v.co.z for v in ob.data.vertices)) < .00001


def rings(positions):
    inf.B = FieldMesh(0)
    for x,y,yaw in positions:
        loft(Frame((x,y,0)),[(.001,.457,.457),(.004,.451,.451),
             (.004,.415,.415),(.001,.41,.41)],'ring',28,caps=False,crease=(1,2))
    inf.B.finish('tactical-ring')


def rotor(hub, s, t):
    loft(hub,[(-.051,.024,.024),(-.035,.038,.038),(-.009,.039,.039),
              (0,.034,.034),(.009,.036,.036),(.033,.034,.034),(.037,.025,.025)],
         ['black','case','steel','trim','carbon','edge'],12,crease=(1,2,3,4,5))
    band(hub,-.028,.039,.039,.008,'led' if t<0 else 'black',12)
    band(hub,.021,.036,.036,.006,'black',12)
    for k in range(6):
        vent = hub.at(0,0,.034).yaw(k*pi/3)
        panel(vent.at(0,.022,0),(.006,.012,.004),'rubber')
    tube(hub(0,0,.03),hub(0,0,.061),.015,'black',8,end=.011)
    for turn in (0,pi):
        blade = hub.at(0,0,.046).yaw(.68*s+1.28*t+turn).pitch(-pi/2)
        # Camber and sweep switch handedness between adjacent rotors.
        loft(blade,[(.009,.009,.003),(.049,.018,.003),(.125,.014,.002,.01*s*t),
                    (.168,.011,.002,.021*s*t),(.184,.004,.001,.031*s*t)],
             ['carbon','black','edge','pad'],4,bevel=.2,
             warp=lambda j,k,x,y,z:(x,y+s*t*.21*x*(1-j*.19),z))
    loft(hub,[(.044,.184,.184),(.044,.169,.169),(.044,.022,.022)],
         ['tip','wash'],32,caps=False)


def aircraft():
    # Identity child transforms keep the complete aircraft in pivot-local space.
    parent = bpy.data.objects.new('Drone_Body',None)
    bpy.context.collection.objects.link(parent)
    parent.location = (PIVOT[0],-PIVOT[2],PIVOT[1])
    inf.B = FieldMesh(0)
    w = Frame((0,0,0))
    loft(w.pitch(-pi/2),[(-.215,.052,.032),(-.186,.08,.055),(-.078,.09,.069),
         (.109,.092,.063),(.166,.087,.048,0,-.009),(.194,.062,.029,0,-.016)],
         ['black','case','carbon','case','black'],8,bevel=.53,crease=(1,3,4))
    loft(w.at(0,-.045,.051),[(-.021,.083,.139),(.018,.079,.138),(.032,.064,.119)],
         ['black','case'],bevel=.32,crease=(1,))
    for i in range(4):
        panel(w.at((i-1.5)*.019,-.081,.084),(.013,.006,.003),'led' if i<3 else 'black')
    for s in (-1,1):
        for j in range(4):
            panel(w.at(s*.09,-.062+.027*j,.015),(.009,.014,.04),'black')
        cylinder(w.at(s*.042,0,.016),.18,.198,.016,'edge',8)
        cylinder(w.at(s*.042,0,.016),.198,.201,.012,'glass',8)
        for t in (-1,1):
            hub = Frame((s*(.314+.016*t),.224*t,.032+.018*t))
            beam, length = segment(w(s*.065,t*.091,-.004),hub(0,0,-.018),Z)
            loft(beam,[(0,.027,.049),(.057,.028,.041),(.075,.017,.028),
                       (length-.044,.014,.019),(length,.021,.034)],
                 ['case','steel','carbon','case'],8,bevel=.46,crease=(1,2,3))
            band(beam,length-.066,.021,.029,.017,'pad',8,bevel=.4)
            rotor(hub,s,t)
            if t > 0:
                tube(hub(0,0,-.034),hub(.007*s,-.017,-.124),.014,'case',6,end=.009)
                tube(hub(.007*s,-.017,-.123),hub(.007*s,.014,-.123),.01,'rubber',6)
    # Pan bearing, suspended yoke, two independent apertures and optical coatings.
    tube(w(0,.107,-.031),w(0,.107,-.079),.053,'black',12)
    g = w.at(0,.135,-.094).pitch(-.20)
    for s in (-1,1):
        tube(w(s*.047,.107,-.064),g(.079*s,0,0),.012,'black',8)
        tube(g(.084*s,0,0),g(.09*s,0,0),.022,'rubber',10)
    tube(g(-.086,0,0),g(.086,0,0),.032,'edge',10)
    loft(g,[(-.046,.047,.036),(-.029,.071,.054),(.028,.071,.054),(.045,.051,.039)],
         'case',8,bevel=.4,crease=(1,2))
    for s, r in [(-1,.033),(1,.024)]:
        lens = g.at(.031*s,0,0)
        for a,b,k,c in [(.044,.061,1,'black'),(.061,.067,.89,'edge'),
                        (.067,.07,.75,'eo' if s<0 else 'lens'),(.07,.071,.48,'glass')]:
            cylinder(lens,a,b,r*k,c,12)
        cylinder(lens.at(-.006,0,.008),.071,.072,.004,'glint',6)
    panel(w.at(0,.196,.022),(.037,.006,.01),'led')
    craft = inf.B.finish('ISR airframe')
    craft.parent = parent


def bind(faction):
    inf.EAST = faction == 'severia'
    M.update(cloth=M[faction.title()+' ripstop'],vest=M[faction.title()+' PALS'],
             steel=M['Parkerized steel'],led=M[faction])
    for label in ('Tape','Ring','Web','Pad','Cord'):
        M[label.lower()] = M[('East' if inf.EAST else 'West')+label]


def assemble(kind):
    inf.clear_scene()
    if kind == 'officer_drone':
        positions = [(.621,.215,.07),(-.621,-.273,-.18)]
        for i, role in enumerate(('officer','operator')):
            soldier(role,i,positions[i])
        rings(positions)
        aircraft()
    elif kind == 'breach':
        positions = [(-.115,.24,0),(-.948,-.276,-.176),(.948,-.248,.296)]
        for i, p in enumerate(positions):
            soldier(kind,i,p)
        rings(positions)
    else:
        soldier(kind,0,(0,0,0))
    bpy.context.view_layer.update()


def export(path):
    # Both metallic and roughness read from a single packed JPEG sampler.
    # Blender counts the two sockets as two nodes. Verify the shared source below.
    result = bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_yup=True,
        export_texcoords=True, export_normals=True, export_tangents=True,
        export_materials='EXPORT', export_animations=False,
        export_image_format='JPEG', export_image_quality=85,
        export_vertex_color='ACTIVE')
    assert result == {'FINISHED'}


def audit(path, kind):
    """Measure actual indexed triangles, resolving parent-relative transforms."""
    raw = path.read_bytes()
    magic, version, size, length, tag = struct.unpack_from('<4sIII4s',raw)
    assert (magic,version,size,tag)==(b'glTF',2,len(raw),b'JSON')
    g = json.loads(raw[20:20+length])
    binary = memoryview(raw)[28+length:]

    def view(i):
        entry = g['bufferViews'][i]
        start = entry.get('byteOffset',0)
        return binary[start:start+entry['byteLength']]

    def data(i):
        a = g['accessors'][i]
        fmt = {5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']]
        width = {'SCALAR':1, 'VEC2':2, 'VEC3':3, 'VEC4':4}[a['type']]
        assert 'byteStride' not in g['bufferViews'][a['bufferView']]
        return np.frombuffer(view(a['bufferView']),fmt,count=a['count']*width,
                             offset=a.get('byteOffset',0)).reshape((-1,width))

    assert len(g['images'])==9
    for m in g['materials']:
        if 'normalTexture' not in m:
            continue
        pbr = m['pbrMetallicRoughness']
        for tex,suffix in [(pbr['baseColorTexture'],'BaseColor'),
                           (m['normalTexture'],'Normal'),
                           (pbr['metallicRoughnessTexture'],'ORM')]:
            img = g['images'][g['textures'][tex['index']]['source']]
            assert img['name']==m['name']+'_'+suffix
            if suffix=='ORM' and m['name'] in inf.PACKED_MAPS:
                assert view(img['bufferView'])==inf.PACKED_MAPS[m['name']]
    for img in g['images']:
        assert img['mimeType']=='image/jpeg'
        with Image.open(io.BytesIO(view(img['bufferView']))) as image:
            assert image.format=='JPEG' and image.size==(512,512)
            image.load()
            if img['name'].endswith('_ORM'):
                _,rough,metal = np.asarray(image).mean(axis=(0,1))
                assert 100 < rough < 225
                assert 140 < metal < 210 if 'steel' in img['name'] else metal < 10

    bounds, names = [], []
    total = 0
    def visit(idx, offset, flying=False):
        nonlocal total
        node = g['nodes'][idx]
        name = node['name']
        names.append(name)
        # All rotations and scale are baked into local vertices before export.
        assert not {'matrix','rotation','scale'} & node.keys()
        origin = offset + node.get('translation',[0.,0.,0.])
        if name=='Drone_Body':
            assert node.get('children') and np.allclose(origin,PIVOT,atol=1e-6)
            flying = True
        if 'mesh' in node:
            prims = g['meshes'][node['mesh']]['primitives']
            if name=='tactical-ring':
                assert len(prims)==1
                tint = g['accessors'][prims[0]['attributes']['COLOR_0']]
                assert np.all(data(prims[0]['attributes']['COLOR_0']) == (65535 if tint['componentType']==5123 else 1))
            if kind.startswith('single'):
                assert len(prims)==6 and all('COLOR_0' in p['attributes'] for p in prims)
            for p in prims:
                assert p.get('mode',4)==4 and 'COLOR_0' in p['attributes']
                a = p['attributes']
                pos,uv,norm,tan = (data(a[k]) for k in ('POSITION','TEXCOORD_0','NORMAL','TANGENT'))
                assert all(np.isfinite(t).all() and len(t)==len(pos) for t in (pos,uv,norm,tan))
                assert np.allclose(np.linalg.norm(norm,axis=1),1,atol=.001)
                tri = data(p['indices']).reshape(-1,3)
                assert tri.max()<len(pos)
                total += len(tri)
                u,v = (uv[tri[:,j]]-uv[tri[:,0]] for j in (1,2))
                assert np.all(np.abs(u[:,0]*v[:,1]-u[:,1]*v[:,0])>1e-11), (path,name,p['material'])
                aa,bb = (pos[tri[:,j]]-pos[tri[:,0]] for j in (1,2))
                assert np.all(np.linalg.norm(np.cross(aa,bb),axis=1)>1.e-11)
                low,high = pos.min(axis=0)+origin,pos.max(axis=0)+origin
                bounds.extend((low,high))
                assert (low[1]>2.1 if flying else high[1]<2.1)
        for child in node.get('children',[]):
            visit(child,origin,flying)

    for root in g['scenes'][g['scene']]['nodes']:
        visit(root,np.zeros(3))
    lo,hi = np.min(bounds,axis=0),np.max(bounds,axis=0)
    fmt = lambda p: '('+', '.join(f'{x:.6f}' for x in p)+')'
    print(f'{path.name} | {total:,} tris | {size:,} bytes | glTF {fmt(lo)} to {fmt(hi)}',flush=True)
    single = kind.startswith('single')
    assert abs(lo[1]) < 1.e-6
    assert size < 9.5*1024**2
    minimum,maximum = {'breach':(12000,33000),'officer_drone':(11000,27000)}.get(kind,(4500,8000))
    assert minimum <= total <= maximum
    assert names.count('Drone_Body') == int(kind=='officer_drone')
    assert names.count('tactical-ring') == int(not single)
    if single:
        assert len(names)==1 and abs(hi[1]-(.5 if kind=='single_prone' else 1.78)) < .045
    return total,lo,hi


def import_check(path, kind):
    total,lo,hi = audit(path, kind)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert bpy.ops.import_scene.gltf(filepath=str(path)) == {'FINISHED'}
    bpy.context.view_layer.update()
    objects = bpy.context.scene.objects
    meshes = [o for o in objects if o.type=='MESH']
    assert sum(len(o.data.polygons) for o in meshes)==total
    assert all(o.data.uv_layers.active and not o.data.validate(verbose=True) for o in meshes)
    assert len(bpy.data.images)==9
    assert all(tuple(i.size)==(512,512) and i.has_data and i.packed_file for i in bpy.data.images)
    points = np.array([o.matrix_world @ v.co for o in meshes for v in o.data.vertices])
    yup = points[:,[0,2,1]] * (1,1,-1)
    assert np.allclose(yup.min(axis=0),lo,atol=1e-6)
    assert np.allclose(yup.max(axis=0),hi,atol=1e-6)
    if kind=='officer_drone':
        drone = objects['Drone_Body']
        assert np.allclose(drone.matrix_world.translation,(0,-.15,2.4),atol=1e-6)
        assert objects['ISR airframe'].parent==drone
    print('Re-import OK |',path.name,flush=True)


VIEWS = [
    ('officer_drone','orelia',-.50,.33,'COMMAND & RECON'),
    ('breach','severia',-.56,.38,'URBAN BREACH'),
    ('single_soldier','orelia',-.765,.19,'RIFLEMAN  /  STANDING'),
    ('single_prone','severia',-.925,.425,'RIFLEMAN  /  PRONE'),
]


def render(az, alt, width, height, samples):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_x,scene.render.resolution_y = width,height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    inf.studio(scene,az,alt,width,height)
    bpy.ops.render.render()
    fd = os.memfd_create('panel.png')
    try:
        bpy.data.images['Render Result'].save_render('/proc/self/fd/'+str(fd),scene=scene)
        with Image.open(io.BytesIO(os.pread(fd,os.fstat(fd).st_size,0))) as im:
            return im.convert('RGB')
    finally:
        os.close(fd)


def preview(scale=1, samples=24):
    widths = [1060//scale,1560//scale]
    height,footer = 1110//scale,82//scale
    sheet = Image.new('RGB',(sum(widths),2*(height+footer)),'#151b1f')
    draw = ImageDraw.Draw(sheet)
    def font(size):
        try:
            return ImageFont.truetype('/usr/share/fonts/Adwaita/AdwaitaMono-Bold.ttf',size//scale)
        except OSError:
            return ImageFont.load_default(size=size//scale)
    for i, (kind, faction, az, alt, caption) in enumerate(VIEWS):
        path = MODELS/f'{kind}_{faction}.glb'
        import_check(path,kind)
        width = widths[i%2]
        x,y = widths[0]*(i%2),(height+footer)*(i//2)
        sheet.paste(render(az,alt,width,height,samples),(x,y))
        color = '#ffbc05' if faction=='orelia' else '#ff394b'
        cy = y+height+footer//2
        draw.rectangle((x+31//scale,cy-12//scale,x+75//scale,cy+12//scale),fill=color)
        draw.text((x+100//scale,cy),faction.upper(),font=font(29),fill=color,anchor='lm')
        draw.text((x+295//scale,cy),caption,font=font(29),fill='#eff2ef',anchor='lm')
    draw.rectangle((widths[0]-2,0,widths[0]+1,sheet.height),fill='#151b1f')
    sheet.save(PREVIEW)
    print('Saved', PREVIEW, flush=True)


def main():
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if '--preview' not in args:
        palette()
        for kind in KINDS:
            for faction in FACTIONS:
                bind(faction)
                assemble(kind)
                export(MODELS/f'{kind}_{faction}.glb')
    for kind in KINDS:
        for faction in FACTIONS:
            if '--no-preview' in args or (kind,faction) not in [v[:2] for v in VIEWS]:
                import_check(MODELS/f'{kind}_{faction}.glb',kind)
    if '--no-preview' not in args:
        preview()


if __name__=='__main__':
    main()
