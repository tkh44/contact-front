"""Original role equipment fitted to the poses in gen_infantry/gen_units_extra.

All dimensions in metres, X to model left, Y up, Z forward as in the exported
glTF. The builder joins the hardware to the field mesh, including the same
joint masks used by the walking, prone and low-ready animation systems.
"""
from math import cos, sin, pi

import numpy as np


def turn(a):
    return np.array([[cos(a), 0, sin(a)], [0, 1, 0], [-sin(a), 0, cos(a)]])


def lean(a):
    return np.array([[1, 0, 0], [0, cos(a), -sin(a)], [0, sin(a), cos(a)]])


def unit(v):
    return v / np.maximum(1e-8, np.linalg.norm(v, axis=-1, keepdims=True))


def srgb(dye):
    return np.power(np.array(list(bytes.fromhex(dye))) / 255., 2.2)


# Shared untextured islands in the material atlas for velvet, coated alloy and glass.
FINISH = {'matte': (.655, .455), 'metal': (.79, .455), 'glass': (.92, .455)}


class Hardware:
    def __init__(self):
        self.positions, self.normals, self.colours, self.texcoords, self.indices = [], [], [], [], []
        self.count = 0

    def add(self, shape, rows, color, finish='matte', caps=True):
        # Swept octagonal panels and cylinders. Keep flat caps independent
        # of the rounded sides. Long pieces can taper at either end.
        rings = [np.column_stack((shape * [x, y] + [dx, dy], np.full(len(shape), z)))
                 for z, x, y, dx, dy in rows]
        n = len(shape)
        points = np.concatenate(rings)
        normal = []
        faces = []
        for j, ring in enumerate(rings):
            tangent = np.roll(ring, -1, axis=0) - np.roll(ring, 1, axis=0)
            along = rings[min(j + 1, len(rows) - 1)] - rings[max(j - 1, 0)]
            normal.append(unit(np.cross(tangent, along)))
            if j:
                for i in range(n):
                    a, b = (j-1)*n+i, (j-1)*n+(i+1)%n
                    faces.extend(((a,b,b+n), (a,b+n,a+n)))
        if caps:
            start = len(points)
            points = np.concatenate([points, rings[0], rings[-1]])
            normal.extend([np.tile([0, 0, s], (n, 1)) for s in (-1, 1)])
            for i in range(1, n-1):
                faces.extend(((start, start+i+1, start+i), (start+n, start+n+i, start+n+i+1)))
        self.positions.append(points @ self.rot.T + self.at)
        self.normals.append(np.concatenate(normal) @ self.rot.T)
        self.indices.append(np.asarray(faces).ravel() + self.count)
        self.count += len(points)
        self.colours.append(np.tile(srgb(color), (len(points), 1)))
        self.texcoords.append(np.tile(FINISH[finish], (len(points), 1)))

    def frame(self, origin, rotation):
        self.origin = np.array(origin)
        self.basis = rotation

    def place(self, pos, rot):
        self.at = self.origin + self.basis @ pos
        self.rot = self.basis @ rot

    def panel(self, pos, size, color, finish='matte', yaw=0., pitch=0., bevel=.23):
        a, b, c = np.asarray(size) / 2
        self.place(pos, turn(yaw) @ lean(pitch))
        r = 1 - bevel
        shape = np.array([(-r,-1), (r,-1), (1,-r), (1,r), (r,1), (-r,1), (-1,r), (-1,-r)])
        self.add(shape, [(-c,a,b,0,0), (c,a,b,0,0)], color, finish)

    def pipe(self, start, end, radius, color, finish='matte', taper=1., n=8):
        z = unit(np.subtract(end, start))
        y = unit(np.cross(z, [1,0,0] if abs(z[0])<.95 else [0,0,1]))
        self.place(start, np.stack((np.cross(y,z), y, z), axis=1))
        a = np.arange(n)*2*pi/n
        self.add(np.stack((np.cos(a), np.sin(a)), axis=1),
                 [(0,radius,radius,0,0), (np.linalg.norm(np.subtract(end,start)),radius*taper,radius*taper,0,0)],
                 color, finish)

    def arrays(self):
        return tuple(map(np.concatenate, (self.positions,self.normals,self.colours,self.texcoords,self.indices)))


# Pose anchors before centering by the GLB bake. Operator/officer and assault
# poses retain the yaw of their three-man source group.
def frames(pose, east):
    prone = pose == 'prone'
    # Formation X, forward offset, yaw, pelvis, forward lean, skull offset.
    x, z, yaw, h, pitch, dx, dz = {
        'standing': (0,0,0,.944,.126,-.045,.054),
        'prone': (0,-.231 if east else -.222,0,.132,1.31,-.047,.054),
        'crouched': (0,.214,0,.411,.237,-.045,.054),
        'crew': (0,.214,0,.411,.237,-.045,.054),
        'atgm': (0,.014,0,.411,.237,-.01,.054),
        'breach': (-.115,.24,0,.411,.25,-.02,.059),
        'assault': (-.948,-.276,-.176,.91,.219,-.02,.059),
        'operator': (-.621,-.273,-.18,.411,.25,0,.059),
        'officer': (.621,.215,.07,.944,.119,0,.059)
    }[pose]
    body = turn(yaw) @ lean(pitch)
    root = np.array([x,h,z])
    head = root + body @ [dx,.681,dz]
    tilt = {'operator':.39, 'officer':.06, 'assault':.06, 'breach':.06}.get(pose,.039)
    if prone:
        head = np.array([dx,.387,z+.732])
        tilt = -.031
    return (root,body), (head,turn(yaw) @ lean(tilt) @ turn(.24 if pose=='officer' else 0.))


def lower_goggles(pos, indices, pose):
    """Refit the raised visor on the original eastern helmets to eye level.

    Find entire disconnected goggle parts in head coordinates so the adjacent
    optic, mount, helmet shell and webbing remain in their original positions.
    """
    _, (anchor,basis) = frames(pose, True)
    scale = np.array([1., .90 if pose=='prone' else 1., 1.])
    p = (pos/scale-anchor) @ basis
    candidate = np.all((p > [-.11,.022,.071]) & (p < [.11,.11,.18]), axis=1)
    triangles = indices.reshape(-1,3)
    moved = np.zeros(len(p), bool)
    while candidate.any():
        mask = np.zeros(len(p),bool)
        mask[np.argmax(candidate)] = True
        while True:
            group = triangles[mask[triangles].any(1)].ravel()
            if mask[group].all():
                break
            mask[group] = True
        if candidate[mask].all() and np.abs(p[mask,0]).max() > .028:
            moved |= mask
        candidate[mask] = False
    if moved.any():
        pos = pos.copy()
        pos[moved] += (basis @ [0.,-.079,-.024])*scale
    return pos


def equipment(pose, kit, east):
    m = Hardware()
    body, head = frames(pose, east)
    m.frame(*head)
    recon = kit == 'recon'
    heavy = kit == 'heavy'
    shell = ('4c5341' if east else '94825e') if not heavy else ('384339' if east else '645e48')
    pad = '282e2b' if east else '393830'
    buckle = '818275' if east else '978a71'
    tape = 'f34835' if east else 'ffc148'
    polymer = '22292c'
    steel = '41494b'
    lens = '356979' if east else '426f72'

    # A layered helmet rail, battery counterweight, top strobe and
    # a distinctive rear-facing team strip visible from the RTS camera.
    m.panel((0,.052,-.139),(.145,.077,.052),pad,bevel=.34)
    m.panel((0,.055,-.163),(.109,.047,.013),shell)
    m.panel((0,.056,-.171),(.067,.022,.005),tape)
    m.panel((0,.153,-.042),(.075,.03,.104),pad,pitch=.32)
    m.panel((0,.173,-.048),(.048,.016,.058),tape,pitch=.32)
    for s in (-1,1):
        m.panel((s*.119,.039,-.007),(.023,.039,.146),pad,pitch=-.095)
        m.panel((s*.132,.041,-.016),(.011,.015,.093),buckle,'metal',pitch=-.095)
        m.pipe((s*.126,.054,-.066),(s*.136,-.014,-.023),.008,steel,'metal',n=6)
        m.pipe((s*.126,.029,.037),(s*.136,-.016,.017),.007,steel,'metal',n=6)
        # Sealed ear cup with raised pressure pad and hinge boss.
        m.panel((s*.124,-.034,-.012),(.043,.119,.096),polymer,bevel=.44)
        m.panel((s*.145,-.031,-.015),(.024,.091,.081),shell,bevel=.51)
        m.pipe((s*.153,-.032,-.016),(s*.164,-.032,-.016),.017,pad,taper=.85)
    if pose == 'crew':
        # Ear defender boom wraps around the face guard to the throat mic.
        m.pipe((-.151,-.056,.012),(-.139,-.102,.102),.009,polymer,n=6)
        m.pipe((-.139,-.102,.102),(-.053,-.102,.151),.008,steel,'metal',n=6)
        m.panel((-.038,-.101,.152),(.061,.032,.033),polymer,bevel=.51)
    if east or heavy:
        # Flexible throat guard and low face veil, clear of the optic.
        m.place((0,0,0),lean(-pi/2))
        angle = np.arange(12)*pi/6
        m.add(np.stack((np.cos(angle),np.sin(angle)), axis=1),
              [(-.143,.065,.072,0,-.023),(-.109,.084,.093,0,-.026),
               (-.073,.093,.108,0,-.019),(-.043,.093,.108,0,-.015)], '333936' if east else '414237')
        m.panel((0,-.083,.126),(.091,.049,.012),'242a29',bevel=.52)
        for y in (-.077,-.091):
            m.panel((0,y,.133),(.052,.005,.004),'565a50')
    # Retain the H-shaped baseplate on the regular helmet. Patrol optics
    # sit folded high on the brow. Breachers get a wide armored visor rim.
    if recon and pose not in ('officer','operator'):
        y = .136 if east else .112
        m.panel((0,y,.131),(.056,.099,.065),steel,'metal',pitch=.18)
        m.pipe((-.081,y+.029,.164),(.081,y+.029,.164),.017,buckle,'metal')
        m.panel((0,y+.05,.153),(.148,.038,.051),polymer)
        for s in (-1,1):
            # Paired inner and splayed outer objectives with stepped bezels.
            for outside in ([False] if east else [False,True]):
                x = (.089 if outside else .034)*s
                p = np.array([x,y+.06,.147 if outside else .155])
                d = unit(np.array([s*(.34 if outside else .08),.51,1.]))
                m.pipe(p-d*.044,p+d*.034,.029,shell,taper=1.09,n=9)
                m.pipe(p+d*.033,p+d*.062,.033,polymer,n=9)
                m.pipe(p+d*.062,p+d*.066,.023,lens,'glass',n=9)
                m.pipe(p+d*.066+[-.007,.007,0],p+d*.067+[-.007,.007,0],.007,'9ac8c6','glass',n=6)
    elif heavy:
        for s in (-1,1):
            m.panel((s*.063,.03,.118),(.14,.029,.056),pad,'metal',yaw=s*.39)
            m.panel((s*.06,.049,.101),(.13,.035,.053),shell,yaw=s*.40)
        m.panel((0,.088,.135),(.056,.07,.036),steel,'metal')
        m.panel((0,.09,.151),(.036,.042,.011),'939079','metal')

    # Collared carrier. Web straps wrap behind the plate and over both
    # shoulders. Metal fasteners and pull loops sit proud of the cloth.
    m.frame(*body)
    for s in (-1,1):
        x = s*.135
        m.panel((x,.543,-.006),(.062,.044,.219),pad,bevel=.33)
        m.panel((x,.563,.018),(.039,.012,.144),shell)
        m.panel((x,.479,.128),(.062,.069,.025),pad)
        m.panel((x,.487,.143),(.05,.032,.012),buckle,'metal')
        m.panel((x,.487,.151),(.025,.013,.006),pad)
        m.panel((s*.222,.219,-.015),(.034,.165,.116),pad,bevel=.35)
        m.panel((s*.242,.219,-.015),(.012,.083,.101),shell)
        if heavy:
            m.panel((s*.155,.496,-.004),(.118,.163,.275),pad,bevel=.44)
            m.panel((s*.16,.51,-.009),(.117,.145,.265),shell,bevel=.44)
            m.panel((s*.165,.582,-.004),(.053,.008,.185),tape)
    for i in (-1,0,1):
        x = i*.092
        m.panel((x,.278,.202-.017*abs(i)),(.028,.112,.014),pad,yaw=i*.26)
        m.panel((x,.3,.211-.017*abs(i)),(.036,.033,.009),buckle,'metal',yaw=i*.26)
    # Asymmetrical rescue handle, lashing loops and top-of-pack rain flap.
    m.panel((0,.509,-.194),(.245,.042,.161),shell,bevel=.39)
    for s in (-1,1):
        m.panel((s*.08,.527,-.198),(.028,.019,.148),pad)
        m.pipe((s*.051,.522,-.196),(s*.051,.564,-.198),.012,pad,n=6)
    m.pipe((-.059,.563,-.198),(.059,.563,-.198),.013,pad,n=6)
    if heavy:
        m.pipe((-.156,.494,-.249),(.156,.494,-.249),.068,shell,n=10)
        for x in (-.1,.1):
            m.pipe((x-.016,.494,-.249),(x+.016,.494,-.249),.071,pad)
    elif recon:
        m.panel((.193,.379,-.165),(.107,.183,.105),pad)
        m.panel((.193,.379,-.198),(.095,.155,.067),shell)
        m.pipe((.196,.458,-.193),(.202,.511,-.187),.013,polymer,n=6)
        m.pipe((.202,.511,-.187),(.225,.673,-.244),.006,steel,n=5)
    p,n,c,uv,idx = m.arrays()
    if pose == 'prone':
        p[:,1] = np.maximum(0.,p[:,1]*.90)
        n[:,1] /= .90
        n = unit(n)
    return p,n,c,uv,idx
