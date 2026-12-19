"""Bake the terrain library with Blender's bundled Python. Units are texels.

All fields live on a torus, including the support of the small raster brushes.
The six independent jobs have fixed seeds and can run in any order.
"""
import io
import math
from pathlib import Path
import subprocess
import sys
import time

import numpy as np
from PIL import Image, ImageFile

HERE = Path(__file__).resolve()
OUT = HERE.parents[1] / 'assets' / 'textures' / 'terrain'
CHECK = Path('/tmp/terrain_pbr_3x3_check.jpg')
N = 1024
T = math.tau
F = np.float32
X = np.arange(N, dtype=F)[None, :]
Y = X.T
KINDS = ('albedo', 'normal', 'roughness')
RNG = None


def clip(x):
    return np.clip(x, 0., 1.)


def smooth(a, b, x):
    t = clip((x-a)/(b-a))
    return t*t*(3-2*t)


def mix(a, b, t):
    return a + (b-a)*t


def rgb(value):
    return np.asarray(value, dtype=F)


def paint(base, color, mask):
    return mix(base, rgb(color), mask[..., None])


def wrap(x):
    return x - N*np.rint(x/N)


def rand(a=0, b=1):
    return RNG.uniform(a, b)


def pick(palette):
    return palette[RNG.integers(len(palette))]


def white(shape=(N, N)):
    return RNG.standard_normal(shape, dtype=F)


def lattice(freq, fy=None):
    """Separable cubic interpolation, wrapping all four taps on both axes."""
    fy = fy or freq
    grid = white((fy, freq))
    for count in (freq, fy):
        u = X[0]*(count/N) + rand()
        i = u.astype(np.int32)
        t = (u-i).astype(F)
        a, b, c, d = (grid[:, (i+j) % count] for j in (-1, 0, 1, 2))
        grid = (b + .5*t*((c-a) + t*((2*a-5*b+4*c-d) + t*(3*(b-c)+d-a)))).T
    return np.ascontiguousarray((grid-grid.mean()) / max(grid.std(), .001), dtype=F)


def fb(freq, levels=4, falloff=.56, fy=None):
    out = lattice(freq, fy)
    for i in range(1, levels):
        out += falloff**i*lattice(freq << i, (fy or freq) << i)
    return out/out.std()


def cells(x, y, count):
    """Distances to two nearest jittered Voronoi sites and a mineral ID."""
    jitter = RNG.uniform(.08, .92, (2, count, count)).astype(F)
    ids = white((count, count))
    pitch = N/count
    xi = np.floor(x/pitch).astype(np.int32)
    yi = np.floor(y/pitch).astype(np.int32)
    d1 = np.full((N, N), 1e9, F)
    d2 = d1.copy()
    val = np.zeros_like(d1)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            ix, iy = (xi+i) % count, (yi+j) % count
            dx = wrap(x-(ix.astype(F)+jitter[0, iy, ix])*pitch)
            dy = wrap(y-(iy.astype(F)+jitter[1, iy, ix])*pitch)
            d = dx*dx+dy*dy
            val = np.where(d < d1, ids[iy, ix], val)
            d2 = np.minimum(d2, np.maximum(d1, d))
            d1 = np.minimum(d1, d)
    return np.sqrt(d1), np.sqrt(d2)-np.sqrt(d1), val


def gaussian_spectrum():
    k = np.fft.fftfreq(N).astype(F)
    return -2*math.pi**2*(k[:, None]**2+k[None, :N//2+1]**2)


def relief(h):
    """Scale-separated crevice occlusion and a little diffuse crown light."""
    spec = np.fft.rfft2(h)
    k = gaussian_spectrum()
    cavity = np.zeros_like(h)
    for r, weight in ((1.45, .23), (5., .105), (17., .035)):
        delta = np.fft.irfft2(spec*np.exp(k*r**2)).astype(F)-h
        cavity += weight*np.maximum(delta, -.32)
    return np.clip(np.exp(-cavity), .45, 1.09)


class Ground:
    def __init__(self):
        self.large = fb(4, 5)
        self.mid = fb(17, 5, .66)
        self.small = fb(64, 3, .72)
        self.fine = lattice(290)
        self.grain = white()
        self.speck = white()
        # A graded mix of hard crushed mineral facets, sand and tiny pits.
        d, edge, mineral = cells(X+.46*self.fine, Y+.41*self.grain, 230)
        self.chip = smooth(.0, 1.6, edge)
        self.mineral = self.chip*mineral
        self.pit = smooth(1.55, 2.45, self.fine+.44*self.grain)
        self.texture = (self.mineral*7.5 + self.chip*6 - 3 + self.fine*3.8
                        + self.grain*5.8 + self.speck*2.7 - self.pit*15)
        self.bump = (.12*self.mineral + .17*self.chip + .08*self.fine
                     + .12*self.grain - .28*self.pit)
        self.water = np.zeros_like(self.grain)

    def base(self, color, variation, height, rough):
        self.c = rgb(color) + variation[..., None]
        self.h = height.astype(F)
        self.r = np.broadcast_to(rough, self.h.shape).astype(F).copy()

    def layer(self, mask, color, height, rough):
        self.c = paint(self.c, color, mask)
        self.h = mix(self.h, height, mask)
        self.r = mix(self.r, rough, mask)

    def flood(self, depth, tint, halo=1.2, opacity=.52, level=0.):
        damp = smooth(-halo, .04, depth)
        w = smooth(-.055, .105, depth)
        self.c *= (1-.22*damp[..., None])
        self.r = mix(self.r, 87+8*self.mid, damp)
        water_color = rgb(tint) + (self.large*2.3+self.mid*1.1)[..., None]
        self.c = paint(self.c, water_color, w*opacity)
        self.r = mix(self.r, 28+2.8*self.mid, w)
        self.h = mix(self.h, level+.009*self.fine, w)
        self.water = w

    def stamp(self, idx, a, color, dh, rough, cover=True):
        self.c[idx] = paint(self.c[idx], color, a)
        self.h[idx] += dh*a
        self.r[idx] = mix(self.r[idx], rough, a)
        if cover:
            self.water[idx] *= 1-a

    def maps(self, strength=1.):
        # Band-limit subpixel debris before differencing. Preserve a little of
        # the finest relief and avoid spending the JPEG budget on random slopes.
        h = self.h
        for axis in (0, 1, 0, 1):
            h = .5*h+.25*(np.roll(h, 1, axis)+np.roll(h, -1, axis))
        h = mix(h, self.h, .085)
        dx = -.5*strength*(np.roll(h, -1, 1)-np.roll(h, 1, 1))
        dy = .5*strength*(np.roll(h, -1, 0)-np.roll(h, 1, 0))
        z = 1/np.sqrt(1+dx*dx+dy*dy)
        n = np.stack((dx*z, dy*z, z), axis=2)
        light = mix(relief(h), 1, self.water)
        c = self.c*light[..., None]
        r = np.clip(self.r, 18, 242)
        return [byte(c), byte(128+127.5*n), np.repeat(byte(r)[..., None], 3, axis=2)]


def byte(a):
    return np.clip(np.rint(a), 0, 255).astype('uint8')


def patch(cx, cy, length, width, angle):
    """Minimal unwrapped local chart. Modulo indexing folds it over the seams."""
    ca, sa = math.cos(angle), math.sin(angle)
    rx = math.ceil(abs(ca)*length+abs(sa)*width+1)
    ry = math.ceil(abs(sa)*length+abs(ca)*width+1)
    ix = np.arange(round(cx)-rx, round(cx)+rx+1)
    iy = np.arange(round(cy)-ry, round(cy)+ry+1)
    x, y = ix[None, :].astype(F)-cx, iy[:, None].astype(F)-cy
    return (iy[:, None] % N, ix[None, :] % N), x*ca+y*sa, y*ca-x*sa


def points(weight, count):
    p = np.broadcast_to(weight, (N, N)).ravel().astype('float64')
    indices = RNG.choice(N*N, size=count, p=p/p.sum())
    return zip(indices % N, indices // N)


GRAVEL = [(123, 115, 98), (92, 88, 78), (67, 65, 60), (152, 143, 126), (73, 69, 62)]
STRAW = [(145, 116, 57), (108, 90, 44), (113, 106, 58), (85, 76, 39), (171, 142, 76)]


def gravel(g, weight, count, size, palette=GRAVEL, clod=False):
    for x, y in points(weight, count):
        l = 1.1 + rand()**2*size
        w = l*rand(.45, .95)
        idx, u, v = patch(x, y, l+1, w+1, rand(0, T))
        a, b = u/l, v/w
        d = np.maximum(abs(a)*.93+abs(b)*.37, abs(a*.29-b))
        d = np.maximum(d, abs(a*.62+b*.79)) + g.grain[idx]*.081
        crown = clip(1-d)
        alpha = clip(.5+(1-d)*w)
        c = rgb(pick(palette))*rand(.77, 1.11)
        color = c*(.72+.36*smooth(0, .36, crown))[..., None]+g.texture[idx][..., None]*.74
        g.stamp(idx, alpha, color, (crown**.55)*min(w*.68, 3.6),
                (135 if clod else 192)+g.grain[idx]*13)


def blade(g, x, y, length, radius, angle, color, bend=0., rise=.5, rough=163,
          bark=False, root=False, rod=False):
    idx, u, v = patch(x, y, length*.5+radius, radius*1.7+abs(bend), angle)
    s = u/length+.5
    v = v-bend*(1-4*(s-.5)**2)
    if bark or root:
        v += np.sin(u*.23)*radius*.14+g.small[idx]*radius*.15
    rad = radius*(1.-(.0 if rod else .41 if bark or root else .85)*s)
    if root:
        rad *= 1+.17*g.small[idx]
    d = np.minimum(rad-abs(v), length*np.minimum(s, 1-s))
    alpha = clip(d+.54)
    crown = np.sqrt(clip(1-(v/np.maximum(rad, .2))**2))
    shade = .71+.36*crown
    if bark:
        bands = np.sin(u*1.14 + 1.6*g.small[idx] + .23*v)
        shade *= 1-.74*smooth(.58, .97, bands+.23*g.grain[idx])
    if rod:
        shade *= 1+.22*np.sin(u*1.75+v*.94)
    if root:
        shade *= 1+.17*np.sin(v*2+g.fine[idx]*.7)
    c = rgb(color)*shade[..., None]+(g.grain[idx]*6)[..., None]
    g.stamp(idx, alpha, c, rise*(.28+.72*crown), rough+g.grain[idx]*6)


def litter(g, weight, count, size=1., needles=False):
    palette = [(104, 61, 31), (137, 79, 39), (81, 51, 29), (134, 96, 53)] if needles else STRAW
    for x, y in points(weight, count):
        a = rand(0, T)
        blade(g, x, y, rand(8, 32)*size, rand(.48, 1.26), a, pick(palette),
              rand(-1.8, 1.8), rand(.24, .72))


LEAVES = [(216, 140, 33), (188, 98, 21), (226, 171, 46), (155, 70, 21),
          (164, 100, 31), (193, 126, 31), (227, 161, 37), (125, 63, 28)]


def leaves(g, weight, count, scale=1.):
    for x, y in points(weight, count):
        l = rand(7, 16)*scale
        w = l*rand(.43, .78)
        idx, u, v = patch(x, y, l*1.62, w*1.42+1, rand(0, T))
        s = (u/l+1)*.5
        v += rand(-.25, .25)*w*np.sin(s*3.4)
        side = v/w
        # Broad cordate base, tapering tip, serration and paired lateral veins.
        ribs = s*7-abs(side)*1.95
        saw = (ribs-np.floor(ribs))-.5
        wid = 1.98*clip(s)**.51*clip(1-s)**1.14
        wid *= 1.43+.15*saw+.055*g.grain[idx]
        edge = (wid-abs(side))*w
        alpha = clip(.54+np.minimum(edge, l*(1-abs(u/l))))
        stem = clip(.88-abs(v))*clip((s+.29)*l*2)*clip((.13-s)*l*2)
        vein = clip(1-abs(v)*1.27) + .54*clip(1-abs(saw)*7)
        shade = (1-.3*abs(side)+.15*vein+.09*np.sign(side)
                 + .061*g.grain[idx]+.085*g.fine[idx]-.4*g.pit[idx])
        color = rgb(pick(LEAVES))*rand(.69, 1.13)*shade[..., None]
        color = paint(color, (116, 75, 28), stem)
        g.stamp(idx, np.maximum(alpha, stem), color,
                .4+1.23*clip(wid-abs(side))+.38*vein, rand(102, 144)+9*g.fine[idx])


def asphalt(g):
    grain, m, f = g.grain, g.mid, g.fine
    verge = smooth(424, 511, abs(X-512)+8*g.small+4*m)
    lanes = np.exp(-((abs(abs(X-512)-201)-84+5*lattice(3)) / 39)**2)
    tone = g.large*4+m*2.6+g.small*2.3+g.texture*.93-8*lanes
    g.base((57, 61, 66), tone, .24*m+.17*g.small+g.bump*(1-.34*lanes),
           188+13*m+12*grain-49*lanes)
    g.c = paint(g.c, rgb((94, 85, 70))+(g.texture+11*g.small)[..., None], verge)
    # Coarse repaired fractures, fine open branching fatigue cracks.
    for count, width, sealed in ((7, 4.4, True), (9, 2., False), (19, 1.15, False)):
        warp = 65/count
        xx = X+warp*fb(count, 5, .59)+1.3*g.small+.4*f
        yy = Y+warp*fb(count+1, 5, .59)+1.45*m+.4*grain
        _, dist, _ = cells(xx, yy, count)
        age = fb(5, 4)+.21*g.small
        size = width*smooth(-1.1, .64, age-(.73 if sealed or count == 19 else 0))
        d = dist*.63-size
        line = smooth(.54, -.49, d)*clip(size*2)
        if sealed:
            g.layer(line, rgb((30, 32, 34))+(g.texture*.3)[..., None],
                    .22*m+.58+.24*smooth(2, 0, abs(d+1))+.05*f, 66+7*m+5*grain)
        else:
            g.c *= (1-.20*smooth(3.3, 0, d)*clip(size))[..., None]
            g.c = paint(g.c, rgb((23, 21, 20))+(4*f)[..., None], line)
            g.h -= line*(1.65+.35*f)
            g.r = mix(g.r, 118+10*f, line)
    # Two worn paint dashes with a broken, embedded glass-bead finish.
    for x, w, color in ((113, 10, (184, 181, 163)), (512, 13, (211, 149, 46)),
                        (911, 10, (184, 181, 163))):
        d = w-abs(wrap(X-x)) + .97*g.small+.68*f
        if x == 512:
            d = np.minimum(d, 143-abs(wrap((Y-220)*2))*.5 + 2*g.small)
        wear = .67*m+.88*g.small+.86*f+.6*grain
        paintmask = clip(.64+d)*smooth(-1.69, -.51, wear)
        paintcolor = rgb(color)+(g.texture*1.4+8*m)[..., None]
        g.c = paint(g.c, paintcolor, paintmask*(.79+.08*g.large))
        g.h += .44*paintmask
        g.r = mix(g.r, 161+9*grain, paintmask)
    basin = fb(4, 5, .48, 6)
    depth = .86*basin-.21*m-.10*g.small-.035*f-1.21+.36*lanes-1.22*verge
    g.h -= depth*.68
    g.flood(depth, (38, 47, 55), .95, .49)
    # Gravel accumulates just beyond each painted edge, while the packed
    # strip down the middle of the shared shoulder receives less loose debris.
    shoulder = (smooth(422, 465, abs(X-512)+6*g.small) *
                (.09+.91*smooth(517, 463, abs(X-512)+6*g.mid)) *
                (1-g.water)*clip(.71+.33*g.large))
    gravel(g, shoulder, 2100, 4.1)
    litter(g, shoulder, 610, .69)
    leaves(g, shoulder+.002, 34, .59)
    # Silt in the shallow shoulder swale softens relief between the gravel banks.
    silt = smooth(46, 6, abs(wrap(X+8*g.mid+4*g.small)))
    g.h = mix(g.h, -.47+.19*m+.13*g.small+.36*g.bump, .75*silt)
    g.c = paint(g.c, rgb((86, 79, 67))+(5*m+4*g.small+.51*g.texture)[..., None], .42*silt)
    g.r = mix(g.r, 161+7*m+5*grain, .51*silt)
    return g.maps(1.08)


def mudroad(g):
    drift = 13*np.sin(T*Y/N)+7*np.sin(3*T*Y/N+.64)+2*np.sin(6*T*Y/N)
    dx = abs(wrap(X-512-drift))-235
    u = dx+4.2*g.mid+1.86*g.small
    a = abs(u)
    rut = smooth(132, 65, a)
    ridge = np.exp(-((a-117)/25)**2)
    churn = .44*g.large+.92*g.mid+.65*g.small+.22*g.fine
    h = 3.6+churn*1.43-6.4*rut+4.6*ridge+g.bump*1.47
    # Each shoe presses two broken V ribs and a cross bar into the soft bed.
    p = Y+np.where(X < 512, 0, 17)+1.54*g.mid+.87*g.small
    def repeat_row(offset):
        return abs(wrap((p+offset)*23))/23
    chevron = repeat_row(-.207*abs(u)+5)
    bar = repeat_row(15)
    tread = smooth(102, 87, a)*(smooth(6.7, 3., chevron)*smooth(5, 12, a)
                                 +.66*smooth(4.7, 1.9, bar))
    guide = smooth(13, 9, abs(a-76))*smooth(14, 10, repeat_row(1))
    shoe = (tread+.63*guide)*smooth(-2.4, -.71, churn)
    h += 1.25*smooth(3.7, 1, abs(chevron-8))*smooth(97, 82, a)-3.35*shoe
    wet = clip(.18+.61*rut-.15*g.large+.12*g.mid)
    g.base((82, 61, 43), g.texture*.78+churn*7+8*ridge-17*wet-13*shoe,
           h, 195-94*wet+12*g.mid+12*g.fine)
    clay = [(77, 54, 36), (61, 45, 33), (98, 73, 51), (71, 51, 39)]
    gravel(g, .2+ridge+.32*(1-rut), 4100, 8, clay, True)
    gravel(g, .09+ridge, 670, 4.7)
    # Flood only the lowest stretches. This preserves the shoe marks higher up.
    pool = 2.6*fb(5, 4, .5, 4)
    g.h += pool
    g.flood(-4.95-g.h, (76, 69, 57), 2.2, .89, -4.95)
    grass = smooth(124, 199, a+12*g.mid+6*g.small)*clip(.66+.34*g.large+.2*g.small)
    grass *= .08+.92*smooth(279, 205, a+5*g.mid)
    g.c = paint(g.c, rgb((98, 88, 47))+(g.texture+g.mid*10)[..., None], .65*grass)
    litter(g, grass, 4400)
    leaves(g, grass+.007, 129, .81)
    packed = smooth(47, 4, abs(wrap(X-drift)))
    g.h = mix(g.h, 3.6+pool+.84*churn+.4*g.bump, .5*packed)
    return g.maps(.83)


def cobblestone(g):
    g.base((69, 61, 48), g.texture*1.09+g.small*6+g.mid*4,
           .36*g.small+g.bump*1.38, 198+14*g.grain)
    # Shared jittered endpoints maintain consistent joint width for adjacent setts.
    nx, ny = 18, 22
    sx, sy = N/nx, N/ny
    warp_y = (np.sin(2*T*X/N)*3.4+np.sin(T*(X+Y)/N)*4.3+
              g.mid*1.39+.8*g.small+.37*g.fine)
    warp_x = 3.3*np.sin(T*Y/N*3)+1.15*fb(14)+.71*g.small+.41*g.grain
    stones = [(94, 96, 96), (110, 108, 101), (85, 88, 93), (127, 117, 100),
              (106, 105, 103), (87, 84, 81), (123, 123, 119), (79, 81, 82)]
    top = np.zeros_like(g.grain)
    for j in range(ny):
        ends = RNG.uniform(-5, 5, nx)
        shift = j%2*.5+rand(-.09, .09)
        for i in range(nx):
            left = (i+shift)*sx+ends[i]
            right = (i+shift+1)*sx+ends[(i+1)%nx]
            w, h = (right-left)/2-rand(1.2, 2.6), sy/2-rand(1.35, 2.3)
            idx, u, v = patch((left+right)/2, (j+.5)*sy, w+17, h+19, rand(-.041, .041))
            x, y = u+warp_x[idx], v+warp_y[idx]
            r = rand(5, 12)
            ax, ay = abs(x)-w+r, abs(y)-h+r
            d = r-np.hypot(np.maximum(ax, 0), np.maximum(ay, 0))-np.minimum(np.maximum(ax, ay), 0)
            d -= 2.5*clip(g.small[idx]-.7)+.7*g.pit[idx]
            edge = smooth(-.8, 1, d)
            bevel = smooth(-1., rand(3.8, 7.2), d)
            dome = clip(1-.5*((x/w)**2+(y/h)**2))
            crown = (4.1+1.7*dome+rand(-.79, .71)+.39*g.mid[idx])*bevel
            tint = rgb(pick(stones))*rand(.92, 1.08)
            detail = (g.texture[idx]*.99+g.small[idx]*5+g.mid[idx]*5+g.large[idx]*4
                      +.07*x-.04*y+6*smooth(1.2, 2.3, g.fine[idx]))
            c = tint*(.78+.22*bevel[..., None])+detail[..., None]
            g.c[idx] = paint(g.c[idx], c, edge)
            g.h[idx] = mix(g.h[idx], crown+.21*g.small[idx]+.85*g.bump[idx], edge)
            g.r[idx] = mix(g.r[idx], rand(95, 136)+11*g.small[idx]+9*g.grain[idx], edge)
            top[idx] = np.maximum(top[idx], bevel)
    depress = np.full((N, N), -20., F)
    for x, y, w, h in ((182, 217, 139, 100), (775, 587, 152, 117),
                        (354, 831, 104, 126), (964, 81, 104, 76)):
        dist = np.hypot(wrap(X-x)/w, wrap(Y-y)/h)
        depress = np.maximum(depress, 8.8*(1-dist))
    basin = depress+1.24*g.mid+.62*g.small+.85*g.large
    g.h -= np.maximum(basin+2, 0)
    g.flood(-2.-g.h, (56, 62, 62), 1.5, .61, -2.)
    leaves(g, (1-top)**3*(.6+clip(basin+1))*(1-.67*g.water), 105, .82)
    return g.maps(.94)


def branch(g, x, y, angle, length, width, root=False):
    color = pick([(78, 55, 34), (67, 47, 30), (91, 67, 43)]) if root else pick(
        [(187, 177, 150), (208, 202, 179), (169, 163, 143)])
    count = 9 if root else 4
    step = length/count
    for i in range(count):
        angle += rand(-.52, .52) if root else rand(-.23, .23)
        dx, dy = step*math.cos(angle), step*math.sin(angle)
        w = width*(1-.74*i/count)
        blade(g, x+dx/2, y+dy/2, step+1.5, w, angle, color,
              rand(-.22, .22)*w, min(4., w*.77), 172, bark=not root, root=root)
        x, y = x+dx, y+dy
        if rand() < .37:
            a = angle+pick([-1, 1])*rand(.53, 1.1)
            l = step*rand(1.3, 2.8)
            blade(g, x+l*.5*math.cos(a), y+l*.5*math.sin(a), l, w*.46, a,
                  color, rand(-3, 3), 1.65, 157, bark=not root, root=root)


def frond(g, x, y, a, length):
    ca, sa = math.cos(a), math.sin(a)
    bend = rand(-.17, .17)*length
    blade(g, x+ca*length/2, y+sa*length/2, length, 1.38, a, (95, 100, 48), bend, 1.1)
    tint = rgb(pick([(50, 80, 43), (62, 90, 39), (48, 75, 41), (67, 93, 43)]))*rand(.81, 1.22)
    for s in np.linspace(.08, 1, int(length/3.6)):
        b = 4*s*(1-s)*bend
        px, py = x+ca*s*length-sa*b, y+sa*s*length+ca*b
        for sign in (-1, 1):
            ang = a+sign*rand(.61, 1.29)*(1-.51*s)
            l = length*.26*(1-s**2.3)*rand(.73, 1.22)+4
            blade(g, px+.5*l*math.cos(ang), py+.5*l*math.sin(ang), l, rand(1.1, 2.3),
                  ang, tint*rand(.79, 1.22), sign*rand(.28, 2.3), 1.22, 129)


def forest(g):
    cushion = .83*g.large+.59*g.mid+.3*g.small
    moss = smooth(-.67, .43, cushion+.14*g.fine+.09*g.grain)
    g.base((47, 36, 26), g.texture*.87+g.mid*5+g.small*4,
           1.64*g.large+.67*g.mid+.37*g.small+g.bump, 189+12*g.grain)
    tufts = clip(.46+.24*g.small+.17*g.fine+.14*g.grain)
    green = paint(np.zeros_like(g.c)+rgb((46, 63, 25)), (99, 120, 53), tufts)
    g.layer(moss, green+(g.mid*5+g.grain*6)[..., None],
            g.h+1.1+2.1*tufts+1.43*cushion, 175+12*g.grain)
    litter(g, .22+1-moss, 5500, 1.04, True)
    for _ in range(18):
        branch(g, rand(0, N), rand(0, N), rand(0, T), rand(120, 338), rand(6, 16), True)
    wind = clip(.48+.38*fb(6)+.21*g.mid)
    leaves(g, wind+.09, 544, 1.11)
    for _ in range(39):
        branch(g, rand(0, N), rand(0, N), rand(0, T), rand(56, 201), rand(2.2, 5.3))
    for x, y in points(.32+moss, 32):
        angle = rand(0, T)
        for _ in range(RNG.integers(3, 7)):
            angle += rand(.48, 1.61)
            frond(g, x, y, angle, rand(46, 112))
    leaves(g, wind+.13, 168, .94)
    g.c *= (1+.085*fb(6, 4)+.042*g.mid)[..., None]
    return g.maps(.8)


def fragment(g, x, y, l, w, angle, brick=False, wood=False):
    idx, u, v = patch(x, y, l+3, w+3, angle)
    # Tilted fracture planes cut different corners off each fragment.
    d = np.minimum(l-abs(u), w-abs(v))
    for su, sv in ((1, 1), (-1, 1), (1, -1), (-1, -1)):
        cut = rand(.04, .46 if brick else .84)*min(l, w)
        k = rand(.24, 1.36)
        d = np.minimum(d, ((l-u*su)*k+(w-v*sv)-cut)/math.sqrt(1+k*k))
    damage = g.small[idx]*.88+.44*g.grain[idx]+.66*g.fine[idx]
    d += damage*(.48 if brick else .91)
    edge = clip(.58+d)
    tilt = u/l*rand(-.74, .74)+v/w*rand(-.65, .65)
    face = smooth(-.4, rand(1.8, 5.2)+1.4*tilt, d)
    tone = g.texture[idx]*1.12+g.mid[idx]*6+g.small[idx]*5+tilt*9
    if wood:
        base = (70, 48, 32)
        tone += 11*np.sin(3*v+.07*u+g.small[idx])
    elif brick:
        base = pick([(125, 62, 45), (158, 82, 60), (136, 64, 43), (148, 73, 48)])
        tone += 21*smooth(.8, 1.7, damage)
    else:
        base = pick([(118, 115, 108), (154, 150, 142), (133, 131, 125), (111, 110, 106)])
        tone -= 17*g.pit[idx]
    color = rgb(base)*rand(.77, 1.08)*(.63+.37*face[..., None])+tone[..., None]
    height = (2.1+min(4, w*.25)+tilt)*(.32+.68*face)
    # The rigid upper face partially bridges the loose material underneath.
    under = g.h[idx]
    top = .39*under+.61*np.median(under)+height+g.bump[idx]+.21*g.small[idx]
    g.stamp(idx, edge, color, top-under, 202+g.fine[idx]*11)


def steel(g, x, y, a, length, r=2.2, bend=0):
    blade(g, x, y, length, r, a, (90, 51, 34), bend, 2.44, 97, rod=True)


def rubble(g):
    g.base((83, 71, 59), g.texture+g.mid*9+g.small*6+g.large*6,
           g.large*2+g.mid*1.45+g.small*.8+g.bump*1.45, 203+13*g.grain)
    ejecta = np.ones_like(g.h)
    pools = np.full_like(g.h, -100)
    for x, y, radius in ((453, 546, 221), (911, 95, 139), (813, 809, 78)):
        dx, dy = wrap(X-x), wrap(Y-y)
        phi = np.arctan2(dy, dx)
        dist = np.hypot(dx, dy)/radius
        # Angular harmonics share an origin but break up at the ejecta apron.
        # Distort their spacing to avoid regular spokes around the crater.
        theta = phi+.072*np.sin(phi*9)+.012*g.mid+.005*g.small
        streak = (np.sin(31*theta+1.3*g.mid+dist*2)+np.sin(64*theta+.43*g.mid)
                  +.62*np.sin(117*theta+g.small))
        r = (dist+.086*g.mid+.041*g.small+.062*np.sin(phi*7)+.027*streak
             +.061*np.cos(3*phi)+.025*g.fine)
        rim = np.exp(-((r-1)/.19)**2)
        bowl = smooth(1.04, .17, r)
        soot = smooth(1.47, .42, r+.043*streak)
        ash = (smooth(1.74, .86, r)*smooth(.37, 1., dist)
               *clip(.31*streak+.21*g.small+.24*g.mid))
        g.c += (rim*(17+7*g.small))[..., None]
        g.c = paint(g.c, rgb((31, 27, 24))+(g.texture*.57+g.mid*4)[..., None], soot)
        g.c = paint(g.c, rgb((116, 111, 103))+(g.texture+g.mid*7)[..., None], ash*.69)
        g.c *= (1-.24*np.exp(-((r-.71)/.17)**2))[..., None]
        g.h += rim*(6+1.43*g.small)-bowl*10+streak*ash
        ejecta *= smooth(.53, 1.12, r)
        pools = np.maximum(pools, (rand(.19, .36)-dist)*9+.41*g.mid+.11*g.small)
    g.flood(pools, (57, 53, 47), 1.1, .91, -10.)
    g.r = mix(g.r, 35+2*g.mid, g.water)
    weight = ejecta*(.1+clip(.49+.39*g.large+.23*g.mid))
    gravel(g, weight+.042*(1-g.water), 6400, 7.3)
    gravel(g, weight, 1540, 9, [(116, 61, 45), (72, 57, 39), (132, 77, 57)])
    for x, y in points(weight, 38):
        fragment(g, x, y, rand(24, 85), rand(2.3, 6), rand(0, T), wood=True)
    for x, y in points(weight, 118):
        l = rand(15, 53)
        fragment(g, x, y, l, l*rand(.43, 1), rand(0, T))
    for x, y in points(weight, 151):
        fragment(g, x, y, rand(12, 33), rand(7, 14), rand(0, T), True)
    for x, y, a in [(169, 248, .35), (798, 452, -.62), (351, 936, .66), (995, 673, .94)]:
        for b in (a, a+math.pi/2):
            for i in range(-3, 4):
                steel(g, x-23*i*math.sin(b), y+23*i*math.cos(b),
                      b, rand(144, 203), 2.15, rand(-2, 2))
    for x, y in points(weight, 25):
        a, l = rand(0, T), rand(49, 137)
        steel(g, x, y, a, l, 2.5, rand(-9, 9))
        px, py = x+l*.5*math.cos(a), y+l*.5*math.sin(a)
        a += rand(-1.52, 1.52)
        l = rand(24, 65)
        steel(g, px+l*.5*math.cos(a), py+l*.5*math.sin(a), a, l)
    for x, y in points(weight, 44):
        fragment(g, x, y, rand(8, 30), rand(7, 16), rand(0, T), rand() < .35)
    gravel(g, weight, 1080, 5.)
    return g.maps(.81)


def sample(field, x, y):
    ix, iy = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    tx, ty = (x-ix).astype(F), (y-iy).astype(F)
    a, b, c, d = ix % N, (ix+1) % N, iy % N, (iy+1) % N
    return mix(mix(field[c, a], field[c, b], tx), mix(field[d, a], field[d, b], tx), ty)


def river(g):
    # Horizontal Gerstner displacement steepens the crests of the shorter waves.
    xx, yy = X+3*g.large, Y+2.4*g.mid
    water_h = np.zeros_like(g.large)
    for kx, ky, amplitude in ((3, 6, 1.33), (-6, 9, 1.1), (4, 15, .96),
                              (11, 27, .66), (-7, 31, .52), (17, 44, .33)):
        phase = T/N*(kx*xx+ky*yy)+rand(0, T)
        offset = amplitude*np.cos(phase)/math.hypot(kx, ky)
        xx = xx+kx*offset
        yy = yy+ky*offset
        water_h += amplitude*np.sin(phase)
    chop = sample(lattice(47, 159), xx, yy+5*g.large)
    # Use integral torus shears for the crossed capillary fields.
    cap = sample(lattice(98, 334), xx, yy+3.7*g.large+.89*g.small)
    cross = sample(lattice(145, 51), xx+yy+2*g.mid, yy)
    wind = np.clip(.81+.21*g.large+.16*g.mid, .19, 1.4)
    water_h += wind*(.52*chop+.17*cap+.19*cross)+.022*g.grain
    tint = (2.6*g.large+1.15*g.mid+1.24*water_h+2.71*chop+1.46*cap
            +.89*cross+wind*3.6*smooth(.75, 2., chop+.49*cap))
    g.base((23, 42, 53), tint, water_h, 26+2.6*chop+2*g.mid)
    g.water[:] = 1
    center = 259+15*np.sin(T*Y/N)+5*np.sin(3*T*Y/N)
    u = wrap(X-center)
    dist = abs(u)-125
    shore = dist+1.4*g.small+.51*g.fine+.43*g.grain
    border = smooth(.8, -1.2, shore)
    # Breakers strand a torn outer lace and a densely aerated inner fringe.
    activity = clip(.5+.33*fb(5, 5)+.21*g.mid)
    reach = np.maximum(7, 15+44*activity+6*g.small)
    _, gap, _ = cells(X+5.5*g.mid+1.8*g.small, Y+6*fb(25)+1.7*g.fine, 83)
    lace = smooth(1.48, .11, gap+.44*g.grain)
    froth = smooth(-.3, .62, g.small+.55*g.fine+.42*g.grain)
    band = smooth(reach+7, 2, dist+5*g.small+3*g.fine)
    fringe = smooth(42, 1, abs(dist-reach+8*g.small+5*g.mid))
    foam = clip(band*(.66*lace+.73*froth+.22)+.45*smooth(13, 1, shore+.74*g.fine)
                +.6*fringe*lace*froth*activity)
    g.c = paint(g.c, rgb((48, 76, 77))+(4*g.mid)[..., None], smooth(101, 0, dist)*.73)
    g.c = paint(g.c, rgb((183, 199, 192))+(16*g.grain)[..., None], foam)
    g.r = mix(g.r, 109+17*g.grain, foam)
    g.h += foam*(.96+.45*g.fine)
    # Central slab walk and two lowered coping courses with staggered joints.
    curb = abs(u)>85
    yy = Y+np.where(curb, 33., 0.).astype(F)
    joint = np.minimum(abs(wrap(yy*8))/8, abs(abs(u)-85))
    joint = np.minimum(joint, -shore)+.44*g.fine+.34*g.grain+.5*g.small
    slab = smooth(.54, 3.7, joint)
    bolt = np.hypot(abs(u)-63, abs(wrap(Y*8))/8-21)
    recess = smooth(5.3, 3.4, bolt+.34*g.fine)
    wet = smooth(-45, 0, shore+4.2*g.mid+3*g.small)
    algae = wet*smooth(-1., .84, g.mid+.82*g.small+.52*g.fine)
    panel = RNG.uniform(-10, 10, (3, 8)).astype(F)[(1+np.sign(u)*curb).astype(int),
                                                    (yy//128).astype(int) % 8]
    tone = g.texture*.92+g.mid*6+g.large*6+g.small*4+panel-41*(1-slab)-33*recess
    stone = rgb((129, 127, 116))+tone[..., None]
    stone *= (1-.42*wet[..., None])
    stone = paint(stone, rgb((57, 68, 35))+(g.texture*.79)[..., None], algae)
    h = 7+3.22*slab-3.82*curb-2.56*recess+.25*g.mid+g.bump
    g.layer(border, stone, h, 189-86*wet+g.fine*12-20*recess)
    g.water *= 1-border
    weight = border*(.04+wet+.46*(1-slab))
    gravel(g, weight, 1280, 4.8)
    leaves(g, weight, 56, .72)
    return g.maps(.93)


MATERIALS = (asphalt, mudroad, cobblestone, forest, rubble, river)


def save_jpeg_under_limit(img, path, max_bytes=440_000, start_q=90):
    """Only commit a complete in-budget RGB 4:4:4 JPEG."""
    # Optimized libjpeg encodes a full scan in memory, even for rejected trials.
    ImageFile.MAXBLOCK = max(ImageFile.MAXBLOCK, 3*N*N)
    for quality in range(start_q, 0, -2):
        buf = io.BytesIO()
        img.save(buf, format='JPEG', quality=quality, subsampling=0, optimize=True)
        if buf.tell() < max_bytes:
            path.write_bytes(buf.getvalue())
            return
    raise ValueError(f'No JPEG quality fits {path.name}')


def differences(arr, axis):
    # The first sample is compared to its predecessor on the torus.
    return np.abs(arr-np.roll(arr, 1, axis)).mean(axis=(1-axis, 2))


def align(maps, name):
    """Choose a quiet DCT block boundary by a common circular translation.

    Evaluate the actual compressed images, so the selected cut will survive
    quantization. No crossfade, duplicate edge pixels or per-channel offsets.
    """
    decoded = []
    for kind, arr in zip(KINDS, maps):
        path = OUT / f'{name}_{kind}.jpg'
        save_jpeg_under_limit(Image.fromarray(arr), path)
        with Image.open(path) as im:
            decoded.append(np.asarray(im, dtype=F))
    shifts = []
    for axis in (0, 1):
        ds = [differences(a, axis) for a in decoded]
        worst = np.maximum.reduce([d/d.mean() for d in ds])
        candidates = np.arange(0, N, 8)
        distance = abs(wrap(candidates))
        fit = candidates[worst[candidates] < 1.20]
        if not len(fit):
            raise ValueError(f'No quiet cut for {name}')
        shifts.append(-int(fit[distance[fit//8].argmin()]))
        if axis == 1 and name in ('asphalt', 'mudroad'):
            assert abs(wrap(shifts[-1])) <= 16, 'Road markings must stay centered'
    if any(shifts):
        for kind, arr in zip(KINDS, maps):
            img = Image.fromarray(np.roll(arr, shifts, (0, 1)))
            save_jpeg_under_limit(img, OUT / f'{name}_{kind}.jpg')


def bake(i):
    global RNG
    RNG = np.random.default_rng(4451+i)
    start = time.monotonic()
    fn = MATERIALS[i]
    align(fn(Ground()), fn.__name__)
    print(f'{fn.__name__} baked in {time.monotonic()-start:.2f}s', flush=True)


def verify():
    side = 384
    sheet = Image.new('RGB', (9*side, 6*side))
    print(f'{"file":29} {"KiB":>6}  {"range (RGB or gray)":24} seam X  seam Y')
    for i, fn in enumerate(MATERIALS):
        for kind in KINDS:
            path = OUT / f'{fn.__name__}_{kind}.jpg'
            size = path.stat().st_size
            with Image.open(path) as im:
                assert (im.format, im.mode, im.size) == ('JPEG', 'RGB', (N, N))
                assert size < 440_000
                if kind == 'albedo':
                    preview = im.resize((side, side), Image.Resampling.LANCZOS)
                    for j in range(3):
                        for k in range(3):
                            sheet.paste(preview, ((i%3*3+j)*side, (i//3*3+k)*side))
                arr = np.asarray(im, dtype=F)
                ext = im.getextrema()
                if kind == 'roughness':
                    assert np.array_equal(arr[..., 0], arr[..., 1])
                    assert np.array_equal(arr[..., 0], arr[..., 2])
                    ext = ext[:1]
                ranges = ' '.join(f'{lo}-{hi}' for lo, hi in ext)
                dx, dy = (differences(arr, axis) for axis in (1, 0))
                rx, ry = dx[0]/dx[1:].mean(), dy[0]/dy[1:].mean()
                print(f'{path.name:29} {size/1024:6.1f}  {ranges:24} {rx:6.3f}  {ry:6.3f}')
                assert max(rx, ry) < 1.25, path
    sheet.save(CHECK, quality=94, subsampling=0)


def main():
    start = time.monotonic()
    OUT.mkdir(exist_ok=True, parents=True)
    jobs = [subprocess.Popen([sys.executable, '-B', str(HERE), '--bake', str(i)])
            for i in range(len(MATERIALS))]
    codes = [job.wait() for job in jobs]
    if any(codes):
        raise RuntimeError(f'Bake workers failed: {codes}')
    verify()
    print(f'All 18 maps verified in {time.monotonic()-start:.2f}s. Preview at {CHECK}')


if __name__ == '__main__':
    if '--bake' in sys.argv:
        bake(int(sys.argv[-1]))
    else:
        main()
