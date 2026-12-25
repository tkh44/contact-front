"""Mynatt homestead, Laurel Gate. Generate only these two ground-aligned Y-up GLBs.

  tools/blender/blender -b --python-exit-code 1 -P tools/build_mynatt_homestead.py

The design takes cues from the Tipton farm and John Oliver cabin at Cades Cove.
All construction and surfaces are generated here using the same export pipeline as
the gate. Coordinates are in metres in Blender, with the front elevation facing -Y.
"""
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_laurel_gate_landmarks as lg
from build_laurel_gate_landmarks import box, beam, rod, face, rand, tint, V, X, Y, Z

BARN = 'mynatt_cantilever_barn'
CABIN = 'mynatt_log_cabin'
WOOD, STONE, IRON = 'dark_timber', 'fieldstone', 'iron_steel'
ASH = (.86, .87, .87)
OAK = (.90, .69, .50)
SHADE = (.36, .32, .27)
RUST = (.86, .61, .42)
base_texture = lg.texture


def farm_texture(kind, n):
    """Silvered chestnut, moss on the cedar shakes, rain streaks on galvanized tin."""
    source = {STONE: 'concrete_cast', 'roof_tin': IRON, 'hay': 'burlap_jute'}.get(kind, kind)
    maps, emissive = base_texture(source, n)
    if kind not in (WOOD, 'cedar_shingle', 'roof_tin', STONE, 'hay'):
        return maps, emissive
    r = np.random.default_rng(1419)

    def field(w, h):
        a = r.standard_normal((h, w), dtype='f')
        return np.asarray(Image.fromarray(np.pad(a, 2, mode='wrap')).resize(
            (n, n), Image.Resampling.BICUBIC, box=(2, 2, w + 2, h + 2)))

    rgb = maps[0].astype(float)
    grit = field(n, n)
    grain = field(176, 7)
    patch = .48 * field(5, 6) + .29 * field(34, 43) + .16 * field(109, 156)
    if kind == STONE:
        rgb = rgb * .77 + [23, 22, 19] + (19 * patch + 6 * grit)[..., None]
    elif kind == 'hay':
        straw = .44 * field(6, 96) + .35 * field(14, 154) + .21 * field(64, 96)
        rgb = .25 * rgb + [124, 98, 55] + (straw * 49 + patch * 15 + grit * 12)[..., None]
    elif kind == WOOD:
        grey = np.clip(.48 + grain * .17 + patch * .32, 0, 1)[..., None]
        rgb = rgb * (.99 - .22 * grey) + grey * [44, 62, 73] + 13
    elif kind == 'cedar_shingle':
        moss = np.clip(patch * 1.2 + .15 * grit - .24, 0, 1)[..., None]
        rgb = rgb * 1.15 + [10, 18, 17] + moss * [12, 32, -16]
    else:
        oxide = np.clip(.29 + patch * .44 + grain * .18 + grit * .06, 0, 1)[..., None]
        rgb = .66 * rgb + [90, 96, 96] + oxide * [10, -52, -86] + (grain * 9)[..., None]
        maps[2][..., 2] = (110 * (1 - oxide[..., 0])).astype('uint8')
        maps[2][..., 1] = (148 + 80 * oxide[..., 0]).astype('uint8')
    maps[0] = np.clip(rgb, 0, 255).astype('uint8')
    return maps, emissive


def plank(a, b, w=.16, h=.14, col=ASH, bevel=0, axis=None):
    beam(a, b, w, h, WOOD, tint(col, rand(.77, 1.12)), bevel, axis)


def pier(x, y, w, h):
    """Small, slightly misaligned stacks of fieldstone supporting the sills."""
    for i in range(3):
        s = w * (1 - i * .08)
        box((x + rand(-.02, .02), y, (i + .5) * h / 3), (s, s * .9, h / 3),
            STONE, tint(ASH, .68 + .13 * i), .07, rand(-.13, .13))


def crib(cx, cy, width, depth, floor, count, pitch, chink):
    # Dovetailed projecting ends. The clay bedding is recessed behind the logs.
    box((cx, cy, floor + count * pitch / 2), (width + .14, depth + .14, count * pitch),
        'concrete_cast', chink)
    for i in range(count):
        z = floor + (i + .5) * pitch
        height = pitch * rand(.76, .87)
        color = tint(ASH, .65 + min(i, 4) * .085)
        for side in (-1, 1):
            y = cy + side * depth / 2
            x = cx + side * width / 2
            end = width / 2 + rand(.21, .29)
            plank((cx - end, y, z), (cx + end, y, z), .27, height, color, .032)
            end = depth / 2 + rand(.20, .28)
            plank((x, cy - end, z - .024), (x, cy + end, z - .024), .265,
                  height * .96, color, .032)


def roof_side(cx, y0, z0, y1, z1, half, tin=False):
    """Solid roof with correct outward normals, separate rakes and hand-cut tails."""
    mat = 'roof_tin' if tin else 'cedar_shingle'
    a, b = V((cx, y0, z0)), V((cx, y1, z1))
    length = (b - a).length
    side = 1 if y0 < y1 else -1
    normal = X.cross(b - a).normalized() * side
    scale = lg.SCALE[mat]
    thick = .10
    count = round(half * 2 / (.65 if tin else 1.45))
    for i in range(count):
        x0, x1 = -half + i * 2 * half / count, -half + (i + 1) * 2 * half / count
        pts = [a + X*x0, a + X*x1, b + X*x1, b + X*x0]
        uv = [(x0/scale, 0), (x1/scale, 0), (x1/scale, length/scale), (x0/scale, length/scale)]
        color = tint(ASH, rand(.74, 1.12) if tin else rand(.91, 1.08))
        face([p + normal * thick for p in pts][::side], mat, color, uv[::side])
        face(pts[::-side], WOOD, SHADE)
        if tin and i:
            beam(pts[0] + normal*.107, pts[3] + normal*.107, .043, .064, mat,
                 tint(RUST, rand(.71, 1.08)), .008, X)
    for x in (-half, half):
        plank(a + X*x + normal*.006, b + X*x + normal*.006, .10, .19, ASH, .012, X)
    plank(a - X*half, a + X*half, .14, .18, OAK, .016)
    for i in range(1, 16):
        dx = X * (i / 8 - 1) * half
        plank(a + dx - normal*.075, b + dx - normal*.075, .105, .16, OAK, 0, X)


def gable(cx, cy, half, run, base, peak, tin=False):
    for side in (-1, 1):
        roof_side(cx, cy + side * run, base, cy, peak, half, tin)
    beam((cx - half, cy, peak + .08), (cx + half, cy, peak + .08),
         .31, .15, IRON if tin else WOOD, ASH, .034)


def door(x, y, z, w, h, color):
    n = round(w / .18)
    box((x, y, z + h/2), (w + .16, .12, h + .06), WOOD, (.07, .06, .05))
    for i in range(n):
        box((x + w * ((i + .5)/n - .5), y - .095, z + h/2),
            (w/n - .01, .078, h), WOOD, tint(color, rand(.70, 1.09)))
    for side in (-1, 1):
        box((x + side*(w/2 + .06), y - .10, z + h/2), (.12, .17, h + .09), WOOD, ASH, .015)
        level = z + h/2 + side*(h/2 - .26)
        plank((x - w/2, y - .16, level), (x + w/2, y - .16, level), .062, .134, color)
        box((x - w*.37, y - .202, level), (w*.39, .032, .069), IRON)
    plank((x - w/2, y - .16, z + .27), (x + w/2, y - .16, z + h - .27), .063, .118, color)
    plank((x - w/2 - .18, y - .10, z + h + .085),
          (x + w/2 + .18, y - .10, z + h + .085), .23, .16, OAK, .012)
    box((x + w*.39, y - .19, z + h*.47), (.15, .085, .05), IRON)


def wagon_wheel(x, y, z, r):
    p = V((x, y, z))
    def spoke(i):
        return X*cos(i*tau/24) + Z*sin(i*tau/24)
    for i in range(24):
        v, w = spoke(i), spoke(i+1)
        plank(p + v*(r-.046), p + w*(r-.046), .095, .082, OAK, 0, Y)
        beam(p + v*r, p + w*r, .102, .018, IRON, ASH, 0, Y)
        if i % 2 == 0:
            rod(p, p + v*(r - .065), .027, WOOD, OAK, 6)
    rod(p - Y*.14, p + Y*.14, .116, WOOD, OAK, 10)
    rod(p - Y*.16, p - Y*.13, .081, IRON)


def barn():
    lg.start(BARN, 1824, {WOOD: 1024, STONE: 512, 'roof_tin': 768, IRON: 256,
                          'concrete_cast': 256, 'hay': 256})
    # Two independent log pens, a central threshing passage, and the projecting hayloft.
    for x in (-3.06, 3.06):
        for dx in (-1.41, 1.41):
            for y in (-1.9, 1.9):
                pier(x + dx, y, .65, .30)
        crib(x, 0, 2.95, 3.9, .29, 9, .244, (.30, .25, .18))
        door(x, -2.12, .24, 1.19, 1.92, OAK)
    for y in (-1.88, 1.88):
        plank((-5.94, y, 2.54), (5.94, y, 2.54), .26, .24, OAK, .028)
    for i in range(-7, 8):
        x = i * .797
        plank((x, -4.05, 2.73), (x, 4.05, 2.73), .22, .27, ASH, .018)
    for y in (-3.78, 3.78):
        plank((-5.97, y, 2.93), (5.97, y, 2.93), .21, .25, OAK, .016)
    box((0, 0, 2.91), (11.68, 7.69, .16), WOOD, SHADE)
    # Gaps between sawn battens, an open hay door and slatted ventilation at the ends.
    for side in (-1, 1):
        y = side * 3.82
        for i in range(-26, 27):
            x = i * .22
            if side == -1 and abs(i) < 5:
                continue
            h = 2.22 + rand(-.07, .054)
            box((x, y + rand(-.013, .013), 5.105 - h/2), (.207, .086, h), WOOD,
                tint(ASH if i % 4 else OAK, rand(.66, 1.06)))
        for z in (3.26, 4.77):
            for s in (-1, 1):
                plank((s*.99, y*.975, z), (s*5.85, y*.975, z), .16, .15, OAK)
        # Open vents with weathered shed louvers underneath the overhang.
        for x in (-4.25, 4.25):
            box((x, y+side*.075, 4.10), (.99, .061, .94), WOOD, (.045, .04, .035))
            for j in range(6):
                box((x, y+side*.131, 3.69 + j*.158), (1.08, .094, .081), WOOD, ASH)
            for s in (-1, 1):
                box((x+s*.51, y+side*.132, 4.10), (.073, .114, 1.02), WOOD, OAK)
        x = side*5.82
        for i in range(-17, 18):
            y = i * .216
            top = 7.19 - abs(y) * 2.32/4.34
            box((x, y, (2.94 + top)/2), (.105, .196 if abs(i) > 3 else .149, top-2.94),
                WOOD, tint(ASH, rand(.67, 1.05)))
        for y in (-3.78, 3.78):
            plank((x, y, 2.91), (x, y, 5.05), .17, .17, OAK, .012)
            plank((x + side*.07, y, 5.02), (x + side*.07, 0, 7.14), .12, .18, ASH, 0, X)
        plank((x + side*.08, -3.83, 5.01), (x + side*.08, 3.83, 5.01), .13, .16, OAK)
    box((0, -3.08, 3.94), (2.38, .10, 2.04), WOOD, (.05, .04, .03))
    for x in (-1.56, 1.56):
        door(x, -3.92, 3.03, .95, 1.72, (.81, .39, .19))
    for x, z in ((-.59, 3.22), (.21, 3.22), (-.26, 3.66)):
        box((x, -3.48, z), (.79, .68, .45), 'hay', (1, .90, .68), .06)
        for dx in (-.22, .22):
            box((x+dx, -3.48, z), (.028, .70, .46), WOOD, SHADE)
    gable(0, 0, 6.38, 4.34, 4.87, 7.19, True)
    # A handcart sheltered beneath the cantilever, two axles and cross-braced sideboards.
    for x in (-.97, .97):
        rod((x, 2.27, .55), (x, 3.92, .55), .065, IRON)
        for y in (2.33, 3.85):
            wagon_wheel(x, y, .55, .54)
    for i in range(7):
        y = 2.56 + i*.177
        plank((-1.55, y, .68), (1.55, y, .68), .17, .11, OAK)
    for y in (2.53, 3.65):
        for h in (.82, 1.04):
            plank((-1.55, y, h), (1.55, y, h), .097, .17, OAK)
        for x in (-1.38, 0, 1.38):
            box((x, y, 1), (.09, .12, .7), WOOD, ASH)
    wagon_wheel(4.18, -2.32, .64, .63)
    for x in (-5.30, 5.30):
        for j, y in enumerate((-1.37, .02, 1.41)):
            for h in ((.32,) if (x > 0 and j == 0) or (x < 0 and j == 2) else (.32, .91)):
                box((x, y, h), (.85, 1.33, .62), 'hay', (.95, .87, .65), .083)
                for dy in (-.39, .39):
                    box((x, y+dy, h), (.865, .026, .629), WOOD, SHADE)


def window(x, y, z, side=-1, shutters=True):
    # Six divided lights, a deep sill and pegged open shutters.
    box((x, y, z), (1.05, .09, 1.25), WOOD, SHADE)
    box((x, y + side*.055, z), (.83, .046, 1.02), 'amber_glass')
    for sx in (-1, 1):
        box((x + sx*.46, y + side*.094, z), (.10, .105, 1.24), WOOD, OAK)
        box((x, y + side*.096, z+sx*.566), (1.14, .173, .11), WOOD, OAK)
        box((x, y + side*.09, z + sx*.166), (.85, .039, .034), WOOD, ASH)
        if shutters:
            for i in range(3):
                box((x + sx*(.606 + i*.14), y + side*.044, z),
                    (.132, .054, 1.17), WOOD, (.49, .68, .59))
            for dz in (-.39, .39):
                box((x + sx*.75, y + side*.084, z + dz), (.435, .046, .075), WOOD, SHADE)
    box((x, y + side*.09, z), (.037, .038, 1.02), WOOD, ASH)


def cabin():
    lg.start(CABIN, 1818, {WOOD: 1024, STONE: 768, 'concrete_cast': 512, IRON: 256,
                           'cedar_shingle': 1024, 'amber_glass': 128})
    # Hand-hewn wall courses and clay chinking on a raised, ventilated foundation.
    for x in (-4.34, -2, .6, 3.1, 5.17):
        for y in (-3.16, -1.35, 1, 3.21):
            pier(x, y, .56, .48)
    crib(.41, .94, 9.60, 4.63, .47, 11, .312, (.96, .76, .51))
    for side in (-1, 1):
        x = .41 + side*4.83
        for i in range(14):
            z = 3.94 + i*.191
            half = (6.64-z) * 2.97/3.01
            plank((x + side*(i%2)*.017, .94-half, z),
                  (x + side*(i%2)*.017, .94+half, z), .16, .204, ASH)
        for y in (-1.42, 3.3):
            plank((x, y, 3.86), (x, .94, 6.47), .16, .18, ASH, 0, X)
    # A recessed gable vent with wooden louvres.
    box((5.37, .94, 4.83), (.085, 1.06, .89), WOOD, (.06, .052, .048))
    for i in range(6):
        box((5.43, .94, 4.49 + i*.131), (.12, 1.12, .078), WOOD, OAK)
    door(.37, -1.56, .57, 1.16, 2.16, (.66, .49, .36))
    for x in (-2.38, 3.10):
        window(x, -1.56, 1.97)
        window(x, 3.43, 1.97, 1, False)
    lg.lantern((1.45, -1.96, 2.35), (0, -1, 0))
    # Broad split-shake porch; supports align with the five stacks of fieldstone.
    for y in (-3.18, -1.53):
        plank((-4.56, y, .443), (5.38, y, .443), .15, .21, OAK)
    for i in range(11):
        y = -3.22 + .172*i
        plank((-4.56, y, .552), (5.38, y, .552), .163, .094, ASH)
    for x in (-4.34, -2.02, 2.82, 5.17):
        plank((x, -3.14, .592), (x, -3.14, 3.05), .17, .17, ASH, .018)
        for s in (-1, 1):
            if -4.4 < x + s*.51 < 5.2:
                plank((x, -3.14, 2.43), (x+s*.51, -3.14, 2.96), .105, .115, OAK)
    plank((-4.57, -3.14, 2.99), (5.38, -3.14, 2.99), .21, .21, OAK)
    for i in range(3):
        h = .177 * (3-i)
        box((.37, -3.40-i*.203, h/2), (1.81 + .10*i, .236, h), STONE, ASH, .032)
    # Porch bench, a stack of split wood and a chopping round.
    for x in (-3.26, -1.54):
        for y in (-2.03, -2.51):
            box((x, y, .814), (.105, .105, .44), WOOD, OAK)
        plank((x, -2.03, .61), (x, -1.91, 1.62), .09, .09, OAK)
    for i in range(3):
        plank((-3.40, -2.03-i*.21, 1.055), (-1.39, -2.03-i*.21, 1.055), .204, .066, ASH)
    for i in range(2):
        plank((-3.40, -1.93, 1.34+i*.173), (-1.39, -1.93, 1.34+i*.173), .075, .152, ASH)
    for j in range(5):
        for i in range(9-j):
            x, z = 2.77 + i*.207 + j*.103, .702 + j*.171
            rod((x, -1.67, z), (x, rand(-2.41, -2.24), z), .105, WOOD, OAK, 7, False)
    rod((4.64, -2.64, .59), (4.64, -2.64, 1.07), .252, WOOD, ASH, 11, False)
    gable(.41, .94, 5.36, 2.91, 3.65, 6.56)
    roof_side(.41, -3.76, 2.87, -1.43, 3.61, 5.14)
    # Broad, shouldered exterior chimney, lichen-darkened at the foot and sooty at the crown.
    x, y = -5.04, .89
    # The random joints continue around corners. Alternating headers cover the return ends.
    for i in range(32):
        z = (i+.5)*.219
        taper = max(0, min(1, (z - 2.77)/1.71))
        width = 1.56 - .51*taper
        depth = 2.29 - 1.17*taper
        cx = x + .19*taper
        soot = .58 if i > 28 else .80 if i < 4 else 1
        box((cx, y, z), (width-.123, depth-.13, .22), STONE, (.41,.39,.34))
        for axis in range(2):
            extent = (depth if axis else width) - (.37 if i%2 == axis else 0)
            count = max(2, round(extent/rand(.39, .55)))
            cuts = [-extent/2] + [extent*(k/count-.5)+rand(-.094,.094) for k in range(1, count)] + [extent/2]
            for sign in (-1,1):
                for a,b in zip(cuts, cuts[1:]):
                    mid, length = (a+b)/2, b-a-.009
                    offset = sign*((width if axis else depth)/2 - .086 + rand(-.018, .018))
                    dx,dy = (offset,mid) if axis else (mid,offset)
                    w,d = (.189,length) if axis else (length,.189)
                    # Slight taper on every face keeps the mortar line at the joints.
                    col = tint(ASH if rand(0,1)<.72 else (.97,.81,.69), soot*rand(.62,1.14))
                    lg.taper_prism((cx+dx,y+dy,z-.107), (cx+dx,y+dy,z+.108),
                                   w,d,w-.032,d-.032, STONE, col, .026)
    x += .19
    for i in range(3):
        width = 1.31 - i*.083
        box((x, y, 7.04 + .143*i), (width, width+.08, .151), STONE, tint(ASH, .83-i*.18), .035)
    box((x, y, 7.407), (.77, .75, .021), WOOD, (.04,.04,.04))


if __name__ == '__main__':
    assert bpy.app.version == (4, 5, 18), 'Use tools/blender/blender 4.5.18 LTS'
    lg.texture = farm_texture
    lg.SCALE.update(roof_tin=3.8, cedar_shingle=3.3, fieldstone=1.22, hay=.85)
    for build, name, w, d in [(barn, BARN, 13, 9), (cabin, CABIN, 12, 8)]:
        build()
        vertices = np.array([tuple(v) for group in lg.batches.values() for tri, *_ in group for v in tri])
        assert np.all(np.ptp(vertices, axis=0) <= [w, d, 7.5]), name
        lg.LIMITS[name] = (3000, 23000, 5.0)
        lg.save()
        assert lg.verify_glb(name)
