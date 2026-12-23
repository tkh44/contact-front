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
        # Map successive loops to nested polygons in the constant swatch.
        # This also gives caps and tapered walls a finite tangent basis.
        chart = np.concatenate([shape*r for r in np.linspace(.012,.041,len(rows))])
        if caps:
            chart = np.concatenate([chart,shape*.012,shape*.041])
        self.texcoords.append(chart+FINISH[finish])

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
        if max(size)<.055:
            shape = np.array([(-1,-1),(1,-1),(1,1),(-1,1)])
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
        'prone': (0,-.219207585 if east else -.209747612,0,.132,1.31,-.047,.054),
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


def hardware_shading(p, n, c, indices, body, body_indices):
    """Approximate diffuse occlusion with area-weighted triangle discs.
    Evaluate the forward hemisphere against nearby folds and fittings.
    """
    tri = np.concatenate((body[body_indices.reshape(-1,3)],p[indices.reshape(-1,3)]))
    centers = tri.mean(1)
    cross = np.cross(tri[:,1]-tri[:,0], tri[:,2]-tri[:,0])
    area = np.linalg.norm(cross,axis=1)*(.5/pi)
    directions = unit(cross)
    # Cull by local cells first so even complex crew equipment stays cheap.
    cells, ids = np.unique(np.floor(p/.09),axis=0,return_inverse=True)
    for k,cell in enumerate(cells):
        group = np.flatnonzero(ids==k)
        nearby = np.flatnonzero(np.sum((centers-(cell+.5)*.09)**2,axis=1)<.21**2)
        for j in range(0,len(group),48):
            i = group[j:j+48]
            delta = centers[nearby]-p[i,None,:]
            distance2 = np.einsum('ijk,ijk->ij',delta,delta)+.000006
            facing = np.maximum(0,np.einsum('ijk,ik->ij',delta,n[i])-.001)
            back = np.maximum(0,-np.einsum('ijk,jk->ij',delta,directions[nearby]))
            weight = area[nearby]/(distance2+area[nearby])
            occ = (weight*facing*back/distance2*np.maximum(0,1-distance2/.14**2)).sum(1)
            c[i] *= (1-.51*(1-np.exp(-occ)))[:,None]


def equipment(pose, kit, east):
    m = Hardware()
    body, head = frames(pose, east)
    m.frame(*head)
    recon = kit == 'recon'
    heavy = kit == 'heavy'
    shell = ('4c5341' if east else '94825e') if not heavy else ('384339' if east else '645e48')
    pad = '282e2b' if east else '393830'
    buckle = '818275' if east else '978a71'
    tape = '853d36' if east else 'ad8641'
    polymer = '22292c'
    steel = '41494b'
    lens = '356979' if east else '426f72'

    # Fit over the source headset and shroud. The lenses are already at
    # eye level on both factions and never need a post-export translation.
    # Tuck the counterweight around the rear curve. Follow the fall of the
    # crown towards the nape with a shallow IR housing and inset dark window.
    m.panel((0,.043,-.139),(.09,.043,.019),pad,pitch=.09,bevel=.34)
    m.panel((0,.043,-.148),(.071,.031,.006),shell,pitch=.09)
    m.panel((0,.043,-.152),(.041,.005,.002),tape,pitch=.09)
    m.place((0,.154,-.043),lean(-pi/2-.17))
    rim = np.array([(-.7,-1),(.7,-1),(1,-.7),(1,.7),(.7,1),(-.7,1),(-1,.7),(-1,-.7)])
    m.add(rim,[(-.006,.018,.023,0,0),(.003,.017,.022,0,0),
               (.005,.014,.019,0,0),(.005,.009,.011,0,0),
               (.003,.009,.011,0,0)],'272e23',caps=False)
    m.panel((0,.157,-.043),(.019,.001,.023),'111914',pitch=-.17)
    for s in (-1,1):
        x = s*(.122 if east else .116)
        m.pipe((x,.038,-.04),(x*.92,.044,.049),.007,pad,n=6)
        m.pipe((x,.038,-.04),(x*.88,.003,-.079),.007,pad,n=6)
        m.pipe((x,.041,-.029),(x*.95,.045,.031),.004,buckle,'metal',n=6)
        if east:
            m.pipe((s*.094,-.038,-.013),(s*.117,-.038,-.013),.045,polymer,taper=.91)
            m.pipe((s*.116,-.038,-.013),(s*.124,-.038,-.013),.038,shell,taper=.82)
        m.pipe((x,.033,-.024),(s*.124,-.03,-.013),.004,steel,'metal',n=6)
        m.pipe((s*.12,-.03,-.013),(s*.128,-.03,-.013),.011,pad,taper=.85)
    if pose=='crew' and east:
        m.pipe((-.116,-.051,.004),(-.091,-.084,.095),.004,polymer,n=6)
        m.pipe((-.091,-.084,.095),(-.034,-.084,.115),.005,steel,'metal',n=6)
        m.pipe((-.053,-.084,.111),(-.031,-.084,.115),.008,polymer,n=6)
    if recon and pose not in ('officer','operator'):
        y = .095
        m.panel((0,y,.131),(.041,.067,.032),steel,'metal',pitch=.18)
        m.pipe((-.081,y+.029,.164),(.081,y+.029,.164),.017,buckle,'metal')
        m.panel((0,y+.05,.153),(.139,.021,.031),polymer)
        for s in (-1,1):
            # Paired inner and splayed outer objectives with stepped bezels.
            for outside in ([False] if east else [False,True]):
                x = (.078 if outside else .026)*s
                p = np.array([x,y+.06,.147 if outside else .155])
                d = unit(np.array([s*(.34 if outside else .08),.51,1.]))
                m.pipe(p-d*.044,p+d*.034,.022,shell,taper=1.09,n=9)
                m.pipe(p+d*.033,p+d*.062,.025,polymer,n=9)
                m.pipe(p+d*.062,p+d*.066,.018,lens,'glass',n=9)
                m.pipe(p+d*.066+[-.007,.007,0],p+d*.067+[-.007,.007,0],.005,'9ac8c6','glass',n=6)
    elif heavy:
        for s in (-1,1):
            m.pipe((0,.018,.134),(s*.059,.016,.117),.008,pad,'metal',n=6)
            m.pipe((s*.059,.016,.117),(s*.101,.019,.067),.008,pad,'metal',n=6)
            m.pipe((s*.101,.019,.067),(s*.107,.034,.041),.007,shell,n=6)
    m.frame(*body)
    for s in (-1,1):
        x = s*.124
        if heavy:
            # Sweep a thin guard down the existing plate-carrier webbing.
            # Keep the outside edge medial to the sleeve seam in every pose.
            m.place((x,0,0),np.eye(3))
            shape = np.array([(-1,0),(-.8,-1),(.8,-1),(1,0),(.8,1),(-.8,1)])
            m.add(shape,[(-.123,.022,.005,0,.476),(-.074,.034,.007,s*.006,.536),
                         (.007,.038,.008,s*.009,.551),(.082,.032,.007,s*.004,.527),
                         (.122,.022,.005,0,.472)],shell)
        else:
            m.panel((x,.537,-.002),(.046,.016,.117),pad,bevel=.34)
        m.panel((x,.466,.138),(.045,.024,.008),buckle,'metal')
        m.panel((x,.466,.143),(.024,.011,.005),pad)
        m.panel((s*.209,.246,-.013),(.014,.085,.061),pad,bevel=.36)
    for i in (-1,0,1):
        m.panel((i*.085,.275,.193-.01*abs(i)),(.017,.067,.007),pad,yaw=i*.17)
    depth = -.214 if pose in ('assault','breach','operator') else -.169
    for s in (-1,1):
        m.pipe((s*.047,.494,depth),(s*.047,.543,depth),.007,pad,n=6)
    m.pipe((-.052,.543,depth),(.052,.543,depth),.008,pad,n=6)
    if heavy:
        z = depth-.072
        m.pipe((-.134,.472,z),(.134,.472,z),.049,shell,n=12)
        for x in (-.087,.087):
            m.pipe((x-.011,.472,z),(x+.011,.472,z),.052,pad,n=12)
            m.panel((x,.475,z-.05),(.026,.024,.009),buckle,'metal')
        for s in (-1,1):
            m.pipe((s*.134,.472,z),(s*.14,.472,z),.037,pad,taper=.86)
    elif recon and pose!='operator':
        # Clip a control face and antenna spring to the existing radio.
        m.panel((.149,.371,-.165),(.053,.096,.013),pad)
        m.panel((.149,.39,-.173),(.034,.024,.004),steel)
        m.pipe((.147,.469,-.126),(.148,.497,-.129),.011,polymer,taper=.65,n=6)
        for j in range(3):
            m.panel((.149,.361-j*.011,-.173),(.03,.004,.005),buckle)
    p,n,c,uv,idx = m.arrays()
    if pose == 'prone':
        p[:,1] *= .90
        n[:,1] /= .90
        n = unit(n)
    return p,n,c,uv,idx
