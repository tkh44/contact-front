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
    material('lcd', 'Display glass', '123c43', .23, .18, .46)
    material('route', 'Navigation overlay', '67e8c4', .31, .14, .76)
    material('grid', 'Map contours', '28777c', .38, .12, .38)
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
        self.tread = 0

    def loft(self, w, rows, mat, n=8, **kw):
        sleeve = mat == 'cloth' and len(rows)==10 and rows[0][0]==-.067
        if sleeve:
            self.sleeves.append(w)
        if self.lod == 1 and mat == 'tape' and n == 7:
            # The recognition strip is on the outer ballistic shell instead.
            return
        if self.lod:
            count = len(rows)
            if self.lod == 2 and mat == 'sole' and kw.get('phase'):
                self.tread += 1
                if self.tread % 4 in (2,3):
                    return
            if mat == 'cloth' and count >= 9:
                if self.lod == 2:
                    keep = {9:(0,1,2,4,5,8), 10:(0,1,2,4,6,8,9),
                            11:(0,1,2,3,7,8,9,10)}[count]
                    rows = [rows[j] for j in keep]
                    kw['caps'] = False
                    n = 6 if n < 8 else 7
            if kw.get('bevel'):
                if mat=='web' and not kw.get('caps',True) and rows[0][1]>.12:
                    n = 8
                elif count <= 3 and isinstance(mat, str) and mat != 'sole':
                    n = min(n, 4 if self.lod == 2 else 6)
                elif self.lod == 2 and (mat == 'vest' or kw.get('hard')) and count<6:
                    n = min(6, n)
            elif self.lod == 2:
                if count == 2 and n!=12:
                    n = min(n, 8 if n >= 10 else 6)
                if count == 4 and isinstance(mat, str):
                    n = min(n, 5)
                if mat in ('knit', 'flesh') and count == 7:
                    n = 8
        if sleeve:
            # A raised arm can expose the shoulder end of the reference loft.
            mat = ['cloth']*(len(rows)-1)
            kw['caps'] = True
        super().loft(w, rows, mat, n, **kw)


def batch_trims(mesh):
    """Encode solid trim colours per corner, keeping the three PBR sets and IFF.
    A single instance now has six draw calls, irrespective of faction.
    """
    colors = mesh.color_attributes.new(name='Dye', type='BYTE_COLOR', domain='CORNER')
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
    colors.data.foreach_set('color', rgba.ravel())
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
    for i in (-.36,-.12,.12,.36):
        line(i,0,.009,.96,'grid')
        line(0,i,.96,.013,'grid')
    for x,y,a,b in [(-.31,.18,.18,.21),(.25,-.15,.24,.18),(.12,.32,.2,.15),
                    (-.29,-.26,.23,.14),(.31,.19,.12,.08)]:
        line(x,y,a,b,'grid')
    for x,y,a,b in [(-.09,-.19,.017,.41),(.04,.018,.28,.028),(.177,.12,.017,.23),
                    (-.39,.40,.14,.045)]:
        line(x,y,a,b,'route',.002)
    line(.176,.26,.062,.093,'led',.0026)


def rugged(w, width, height):
    panel(w,(width,height,.033),'rubber',.17)
    panel(w.at(0,0,.013),(width-.012,height-.012,.014),'case',.15)
    for s in (-1,1):
        for t in (-1,1):
            panel(w.at(s*(width/2-.014),t*(height/2-.017)),(.035,.04,.047),'black')
    display(w.at(0,0,.021),width-.048,height-.034)


def binoculars(w):
    panel(w,(.136,.061,.037),'case')
    cylinder(w,-.043,.043,.014,'edge',8)
    for s in (-1,1):
        eye = w.at(.046*s,0,0)
        loft(eye.pitch(-pi/2),[(-.075,.025,.025),(-.05,.025,.025),
             (-.039,.033,.033),(.024,.035,.035),(.051,.041,.041),(.074,.041,.041)],
             ['black','case','rubber','pad','black'],10,crease=(1,2,3,4))
        cylinder(eye,.074,.076,.033,'edge')
        cylinder(eye,.076,.078,.028,'lens')
        cylinder(eye.at(-.009,0,.009),.078,.079,.006,'glint',6)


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
    panel(leg,(.081,.133,.191),'web',.32,True)
    panel(leg.at(.012,.006,.038),(.081,.107,.164),'black',.32)
    panel(leg.at(.01,-.045,.108).pitch(-.29),(.049,.151,.053),'steel')
    panel(leg.at(.015,-.101,.093),(.052,.06,.067),'black')
    band(leg.at(-.05,0),-.035,.11,.145,.039,'web',10)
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
        tube(body(.11*s,.066,.53),bino(s*.064,-.028,-.023),.005,'black',5)


def operator(body):
    c = Frame((-.018,.507,.778)).pitch(.70)
    rugged(c,.316,.19)
    panel(c.at(0,0,-.023),(.244,.148,.045),'case',.34)
    panel(c.at(0,0,-.047),(.137,.087,.018),'black')
    for j in range(5):
        panel(c.at((j-2)*.02,0,-.057),(.008,.065,.004),'edge')
    for s in (-1,1):
        panel(c.at(s*.172,-.022,0),(.061,.154,.069),'rubber',.36,True)
        base = c(s*.117,.084,0)
        tip = base + V((s*.045,.048,.195))
        tube(base,tip,.009,'black',7,end=.006)
        tube(base,base+(tip-base)*.26,.015,'edge',7)
        pad(Frame(tip),.007,.007,.009,'black')
        tube(c(.144*s,.021,.019),c(.144*s,.021,.051),.01,'edge',6)
        tube(c(.144*s,.021,.05),c(.144*s,.021,.06),.018,'black',8)
        inf.arm(s,body(.205*s,0,.493),c.at(s*.178,-.038,0),False,True)
    unit = body.at(0,-.30,.367)
    panel(unit,(.32,.182,.465),'web',.26,True)
    panel(unit.at(0,-.09,.017),(.262,.044,.383),'vest',.25)
    panel(unit.at(0,0,.238),(.313,.171,.072),'case')
    for s in (-1,1):
        panel(unit.at(.161*s,-.007,-.058),(.111,.157,.261),'vest',.35,True)
        panel(unit.at(.167*s,-.007,.019),(.114,.163,.067),'pad',.31)
        panel(unit.at(s*.084,-.118,.023),(.033,.019,.385),'web')
        tube(unit(s*.093,0,.266),unit(s*.093,0,.307),.024,'black',8)
    base = unit(.143,0,.25)
    tube(base,base+Z*.136,.016,'black',8)
    for j in range(7):
        tip = base + V((.013+.007*j,-.003-.012*j,.127-.004*j))
        tube(base,tip,.006-.00035*j,'black',6,end=.0057-.00035*j)
        base = tip
    pad(Frame(base),.006,.006,.013,'edge')
    # Cross-pack sling lies outside the radio case, clear of the controls.
    gun = body.at(-.252,-.486,.562).yaw(pi/2).pitch(-.76)
    carbine(gun, sling=True)
    for x,y in [(-.149,.079),(.149,.539)]:
        tube(body(x,-.064,.529),gun(0,y,.04),.012,'web',6)


def carbine(w, sling=False):
    """Short folding stock, hooded reflex sight, canted grip, lamp and suppressor."""
    panel(w.at(0,.018,-.026),(.047,.038,.133),'rubber')
    cylinder(w,.026,.221,.018,'steel',8)
    tube(w(0,.032,-.071),w(0,.171,-.013),.012,'black',6)
    panel(w.at(0,.29,0),(.061,.241,.087),'steel',.21)
    panel(w.at(0,.46,.002),(.066,.18,.074),'black',.32)
    panel(w.at(0,.241,-.081).pitch(-.28),(.039,.055,.126),'black')
    mag = w.at(0,.348,-.033)
    loft(mag,[(-.167,.02,.037,0,.046 if inf.EAST else .023),
              (-.151,.02,.037,0,.038 if inf.EAST else .02),
              (-.066,.019,.034,0,.008),(0,.018,.035)],
         ['edge','black','steel'],6,bevel=.23,crease=(1,2))
    panel(w.at(0,.467,-.068).pitch(.45),(.043,.053,.109),'rubber')
    cylinder(w,.54,.596,.014,'steel',8)
    cylinder(w,.576,.721,.026,'steel',10)
    cylinder(w,.707,.726,.027,'black',10)
    cylinder(w,.726,.728,.013,'rubber',8)
    panel(w.at(0,.369,.048),(.041,.329,.014),'edge')
    panel(w.at(0,.27,.068),(.064,.097,.038),'black')
    panel(w.at(0,.272,.109),(.052,.018,.045),'glass')
    for s in (-1,1):
        panel(w.at(.029*s,.27,.105),(.009,.047,.058),'steel')
    panel(w.at(0,.27,.135),(.063,.045,.009),'black')
    cylinder(w.at(0,0,.106),.282,.284,.005,'led',6)
    lamp = w.at(.046,0,.008)
    cylinder(lamp,.418,.562,.019,'case',8)
    cylinder(lamp,.535,.568,.023,'black',8)
    cylinder(lamp,.568,.57,.017,'glint',8)
    if not sling:
        for s in (-1,1):
            for j in range(3):
                panel(w.at(.033*s,.409+j*.047,.017),(.006,.027,.014),'case')
        panel(w.at(.032,.317,.012),(.008,.086,.024),'black')
        panel(w.at(.037,.298,.011),(.009,.045,.011),'edge')
        band(w.pitch(-pi/2),.606,.027,.027,.012,'edge',8)
    return w.at(-.006,.46,-.062), w.at(.008,.241,-.084)


def thermobaric(body):
    w = Frame(body(.235,.029,.609)).pitch(.018)
    shaft = w.pitch(-pi/2)
    # Moulded transit bumpers, raised sealing rings and a recessed muzzle cover.
    profile = [(-.422,.088),(-.411,.105),(-.366,.105),(-.353,.09),(-.327,.082),
               (.49,.082),(.523,.089),(.538,.104),(.583,.104),(.596,.09)]
    loft(shaft,[(h,r,r) for h,r in profile],
         ['black','rubber','black','clamp','tube','clamp','black','rubber','black'],
         16,crease=tuple(range(1,9)))
    for s,h in [(-1,-.422),(1,.596)]:
        cylinder(w,h if s>0 else h-.006,h+.006 if s>0 else h,.079,'case',16)
        cylinder(w,h+.006 if s>0 else h-.008,h+.008 if s>0 else h-.006,.066,'rubber',16)
        band(shaft,h-.034*s,.108,.108,.012,'black',16)
    for h, r, wid, key in [(-.309,.084,.019,'hazard'),(-.197,.086,.039,'clamp'),
                           (.026,.085,.089,'black'),(.161,.086,.035,'clamp'),
                           (.421,.084,.035,'hazard'),(.462,.084,.012,'hazard')]:
        band(shaft,h,r,r,wid,key,16)
    for j in range(3):
        band(shaft,.29+j*.032,.086,.086,.014,'clamp',12)
    panel(w.at(0,.071,-.083),(.117,.249,.052),'pad',.39,True)
    panel(w.at(0,.212,-.094),(.084,.165,.068),'clamp')
    panel(w.at(0,.196,-.15).pitch(-.13),(.052,.066,.133),'black')
    panel(w.at(-.038,.374,-.082),(.116,.12,.063),'black',.31)
    for y in (.096,.394):
        panel(w.at(-.041,y,.079),(.058,.063,.027),'clamp')
        for s in (-1,1):
            panel(w.at(-.041+s*.019,y,.121),(.008,.015,.071),'black')
        panel(w.at(-.041,y,.155),(.044,.013,.008),'steel')
    for s in (-1,1):
        panel(w.at(s*.082,-.08,0),(.003,.114,.034),'trim')
        for j in range(3):
            panel(w.at(s*.084,-.103+j*.021,0),(.003,.009,.027),'clamp')
    return w.at(-.077,.376,-.102), w.at(.006,.196,-.146)


def assault_kit(body, i):
    # Segmented collar, hanging lower plate and separate floating shoulder shells.
    loft(body,[(.461,.183,.141),(.497,.193,.156),(.559,.154,.135),(.589,.135,.12)],
         ['web','vest','pad'],10,crease=(1,2))
    panel(body.at(0,.147,.515),(.168,.061,.107),'pad',.4,True)
    apron = body.at(0,.158,.166).pitch(.28 if i else .52)
    loft(apron,[(-.245,.068,.023),(-.216,.096,.034),(-.056,.132,.037),(.009,.119,.029)],
         ['web','vest','pad'],6,bevel=.42,crease=(1,2))
    panel(apron.at(0,.034,-.087),(.167,.014,.031),'web')
    for s, sleeve in zip((-1,1),inf.B.sleeves,strict=True):
        # Orient each cap to its posed humerus, down to the biceps.
        shoulder = sleeve.at(.014*s,0,0)
        loft(shoulder,[(-.092,.057,.063),(-.072,.093,.099),(-.012,.112,.126),
                       (.08,.109,.119),(.132,.102,.112),(.149,.096,.107)],
             ['web','pad','vest','tape','web'],8,bevel=.56,crease=(2,3,4))
        panel(shoulder.at(s*.109,0,.034),(.015,.107,.046),'web')
    bag = body.at(0,-.296,.342)
    panel(bag,(.369,.164,.464),'vest',.32,True)
    for s in (-1,1):
        pack = bag.at(.093*s,-.092,-.039)
        panel(pack,(.165,.085,.25),'pad',.32,True)
        panel(pack.at(0,-.024,.079),(.166,.072,.062),'web')
        panel(pack.at(0,-.059,-.026),(.03,.015,.178),'black')
    # Tool heads extend above the pack. Two cross straps bind the shafts.
    s = -1 if i==1 else 1
    rack = bag.at(s*.174,-.069,.015)
    if i == 2:
        tube(rack(0,0,-.245),rack(0,0,.362),.016,'edge',7)
        tube(rack(0,0,.34),rack(.081,0,.394),.021,'steel',7,end=.009)
        panel(rack.at(-.039,0,.355),(.105,.052,.028),'steel')
        panel(rack.at(0,0,-.247),(.056,.023,.087),'steel')
    else:
        for t in (-1,1):
            tube(rack(t*.05,0,-.203),rack(t*.019,0,.277),.012,'steel',6)
            tube(rack(t*.05,0,-.214),rack(t*.042,0,-.092),.018,'rubber',6)
            tube(rack(t*.018,0,.273),rack(-t*.023,0,.351),.017,'edge',6)
            tube(rack(-t*.023,0,.351),rack(-t*.008,0,.397),.017,'steel',6,end=.009)
        cylinder(rack.at(0,0,.306),-.024,.024,.023,'black',8)
    for h in (-.117,.156):
        band(rack,h,.067,.056,.042,'web',6,bevel=.42)


def soldier(role, i, placement):
    single = role.startswith('single')
    breach = role == 'breach'
    inf.B = FieldMesh(2 if single else 1 if breach else 0)
    inf.COMPACT = single or breach
    prone = role == 'single_prone'
    if single:
        inf.fighter('prone' if prone else 'standing',0)
    else:
        low = role == 'operator' or (breach and i == 0)
        pelvis = V((0,0,.411 if low else (.944,.91,.926)[i]))
        body = Frame(pelvis).pitch(-(.25 if low else .119 if not breach else .219))
        for s in (-1,1):
            inf.stance('crouched' if low else 'standing',i,s,pelvis)
        inf.torso(body,False)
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
        # Centre the full firing silhouette, including the muzzle and boot heels.
        mid = (max(v.co.y for v in bm.verts)+min(v.co.y for v in bm.verts))*.5
        for v in bm.verts:
            v.co.y -= mid
            if v.co.z < .015:
                v.co.z = max(0, v.co.z)**2/.015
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
    tube(hub(0,0,.03),hub(0,0,.061),.015,'black',8,end=.011)
    for turn in (0,pi):
        blade = hub.at(0,0,.046).yaw(.68*s+1.28*t+turn).pitch(-pi/2)
        # Camber and sweep switch handedness between adjacent rotors.
        loft(blade,[(.009,.009,.003),(.049,.018,.003),(.143,.013,.002,.013*s*t),
                    (.172,.01,.002,.018*s*t),(.184,.005,.001,.022*s*t)],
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
         (.109,.099,.066),(.166,.087,.048,0,-.009),(.194,.062,.029,0,-.016)],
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
            loft(beam,[(0,.027,.049),(.057,.028,.041),(.075,.021,.032),
                       (length-.044,.017,.024),(length,.021,.034)],
                 ['case','steel','carbon','case'],8,bevel=.46,crease=(1,2,3))
            band(beam,length-.066,.021,.029,.017,'pad',8,bevel=.4)
            rotor(hub,s,t)
            if t > 0:
                tube(hub(0,0,-.034),hub(.007*s,-.017,-.124),.014,'case',6,end=.009)
                tube(hub(.007*s,-.017,-.123),hub(.007*s,.014,-.123),.01,'rubber',6)
    # Pan bearing, suspended yoke, two independent apertures and optical coatings.
    tube(w(0,.107,-.031),w(0,.107,-.079),.053,'black',12)
    g = w.at(0,.135,-.094).pitch(-.20)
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
            if kind.startswith('single'):
                assert len(prims)==6 and all('COLOR_0' in p['attributes'] for p in prims)
            for p in prims:
                assert p.get('mode',4)==4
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
    assert size < (1500000 if single else 4000000)
    minimum,maximum = {'breach':(12000,17500),'officer_drone':(11000,16000)}.get(kind,(2800,3800))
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
