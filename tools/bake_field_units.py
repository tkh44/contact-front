"""Bake one-draw battlefield miniatures from our source GLBs.

Run with Python + numpy + Pillow. Retain one material and draw per soldier:
pack ripstop, webbing, steel and three hardware finishes into a shared PBR
atlas. Geometry, UVs and tint differ by kit. No Blender installation required.
"""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

from field_equipment import equipment, frames, lower_goggles, FINISH

MODELS = Path(__file__).resolve().parents[1] / 'assets' / 'models'


# Atlas islands include overscan for repeat UVs, seams and mip filtering.
# (source-name ending, tile size, U and V origin, outer pixel rectangle)
ISLANDS = [
    ('ripstop', 512, 32, 37, (0, 0, 576, 584)),
    ('PALS', 424, 44, 663, (0, 584, 1024, 1024)),
    ('steel', 172, 613, 169, (576, 0, 1024, 374))
]


def atlas(path, channel):
    """Three maps sampled by a single MeshStandardMaterial per faction."""
    raw = path.read_bytes()
    size, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20+size])
    base = {'BaseColor': (255,255,255), 'Normal': (128,128,255), 'ORM': (255,208,5)}[channel]
    result = np.full((1024,1024,3), base, dtype=np.uint8)
    for dye, tile, u, v, (x,y,r,b) in ISLANDS:
        img = next(i for i in doc['images'] if i['name'].endswith(dye+'_'+channel))
        buf = doc['bufferViews'][img['bufferView']]
        start = size+28+buf.get('byteOffset',0)
        im = Image.open(io.BytesIO(raw[start:start+buf['byteLength']])).convert('RGB')
        swatch = np.asarray(im.resize((tile,tile), Image.Resampling.LANCZOS))
        result[y:b,x:r] = swatch[(np.arange(y,b)-v)[:,None]%tile, (np.arange(x,r)-u)%tile]
    if channel == 'ORM':
        result[374:584,735:873] = [255,108,146]
        result[374:584,873:] = [255,46,86]
    out = io.BytesIO()
    Image.fromarray(result).save(out, 'JPEG', quality=92 if channel=='Normal' else 89,
                                 subsampling=0, optimize=True)
    return out.getvalue()


def read_mesh(path, name, pose, kit, east):
    serving = pose == 'crew'
    raw = path.read_bytes()
    size, = struct.unpack_from('<I', raw, 12)
    doc = json.loads(raw[20:20 + size])
    binary = memoryview(raw)[28 + size:]

    def view(index):
        v = doc['bufferViews'][index]
        pos = v.get('byteOffset', 0)
        assert 'byteStride' not in v
        return binary[pos:pos + v['byteLength']]

    def data(index):
        a = doc['accessors'][index]
        kind = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        arr = np.frombuffer(view(a['bufferView']), dtype=kind, offset=a.get('byteOffset', 0))
        if a.get('normalized'):
            arr = arr.astype(float) / np.iinfo(kind).max
        return arr.reshape(a['count'], -1)

    if kit=='heavy':
        root,basis = frames(pose,east)[0]
    mesh = next(m for m in doc['meshes'] if m['name'] == name)
    vertices, normals, colors, coords, faces = [], [], [], [], []
    start = 0
    for primitive in mesh['primitives']:
        attrs = primitive['attributes']
        pos = data(attrs['POSITION'])
        pbr = doc['materials'][primitive['material']]['pbrMetallicRoughness']
        rgb = np.tile(pbr.get('baseColorFactor', [1., 1., 1., 1.])[:3], (len(pos), 1)).astype(float)
        if 'COLOR_0' in attrs:
            rgb *= data(attrs['COLOR_0'])[:, :3]
        material = doc['materials'][primitive['material']]['name']
        if kit=='heavy':
            # Below the belt, waxed overtrousers and black articulated knee
            # shells contrast with the camouflage jacket. Test the body's
            # own vertical axis so prone teams retain the same gear.
            below = (pos-root) @ basis[:,1] < .08
        island = next((item for item in ISLANDS if material.endswith(item[0])), None)
        if island:
            dye, tile, u, v, (left,top,right,bottom) = island
            uv = data(attrs['TEXCOORD_0']).copy()
            if dye == 'ripstop':
                # The two additional cuts use distinct pattern placements
                # and matching shades for their helmet covers and sleeves.
                if kit == 'recon':
                    uv[:,0] = .945 - uv[:,0]
                    rgb *= [.83,.93,1.] if east else [1.,.93,.88]
                if kit == 'heavy':
                    uv[:,1] = .988 - uv[:,1]
                    rgb *= [.72,.79,.84] if east else [.83,.82,.77]
                    rgb[below] *= [.27,.31,.37] if east else [.22,.22,.25]
            if dye == 'PALS':
                rgb *= [.42,.44,.52] if kit == 'recon' else [.63,.62,.61] if kit == 'heavy' else 1.
            uv = uv * tile + [u,v]
            assert np.all(uv.min(0) >= [left+1,top+1]) and np.all(uv.max(0) <= [right-1,bottom-1]), (pose,dye,uv.min(0),uv.max(0))
            coords.append(uv / 1024)
        else:
            finish = 'glass' if material in ('Coated optics', 'Smoked ballistic glass', 'Display glass', 'Dichroic coating', 'Optics and fittings') else 'metal' if pbr.get('metallicFactor',0) > .28 else 'matte'
            coords.append(np.tile(FINISH[finish], (len(pos),1)))
        if kit=='heavy' and (material=='Dyed gear' or material.endswith(('armour','webbing'))):
            rgb[below] *= [.38,.4,.44]
        indices = data(primitive['indices'])
        if east and pose!='drone' and material in ('Dyed gear', 'Optics and fittings', 'Polymer',
                'East webbing', 'Smoked ballistic glass', 'Lens reflection'):
            pos = lower_goggles(pos, indices, pose)
        vertices.append(pos)
        normals.append(data(attrs['NORMAL']))
        colors.append(rgb)
        if serving:
            # Retain the crouched rifleman's two grips for the breech controls
            # or a fresh round. Strip the rifle, including the polymer stock,
            # without stripping the helmet, gloves or ballistic glasses.
            if material in ('Parkerized steel', 'Coated optics'):
                indices = indices[:0]
            elif material in ('Polymer', 'Burnished edges') or material.endswith('webbing'):
                triangles = indices.reshape(-1, 3)
                x, y, z = pos[triangles].mean(1).T
                weapon = (x > -.16) & (x < -.005) & (z > .35) & (y > .70) & (y < 1.095)
                if material.endswith('webbing'):
                    weapon &= (z > .74) & (y < .86)
                indices = triangles[~weapon].reshape(-1, 1)
        faces.append(indices.astype(np.int32).ravel() + start)
        start += len(pos)
    p, n, c, uv, indices = map(np.concatenate, (vertices, normals, colors, coords, faces))
    if serving:
        used, indices = np.unique(indices, return_inverse=True)
        p,n,c,uv = p[used],n[used],c[used],uv[used]
    # Preserve all original anchors, even if the optics protrude above the helmet.
    center = (p.min(0) + p.max(0)) * .5
    if pose != 'drone':
        hp,hn,hc,hu,hi = equipment(pose, kit, east)
        indices = np.concatenate((indices,hi+len(p)))
        p,n,c,uv = [np.concatenate(pair) for pair in ((p,hp),(n,hn),(c,hc),(uv,hu))]
    if pose not in ('standing','prone','drone'):
        p[:,[0,2]] -= center[[0,2]]
    assert len(p) < 65536
    return (p.astype('<f4'), n.astype('<f4'), np.rint(np.clip(c,0.,1.)*255).astype('u1'),
            np.rint(uv*65535).astype('<u2'), indices.astype('<u2'))


def bake(side):
    doc = dict(asset={'version': '2.0'}, scene=0, nodes=[], meshes=[], bufferViews=[], accessors=[],
               images=[], textures=[], materials=[{
                   'name': side.title()+' field kit',
                   'normalTexture': {'index':1, 'scale':.72},
                   'pbrMetallicRoughness': {'baseColorTexture': {'index':0}, 'metallicRoughnessTexture': {'index':2}}
               }])
    blob = bytearray()
    for i, channel in enumerate(('BaseColor','Normal','ORM')):
        img = atlas(MODELS / f'infantry_crouched_{side}.glb', channel)
        while len(blob) % 4:
            blob.append(0)
        doc['images'].append(dict(name=side+' kit '+channel, mimeType='image/jpeg', bufferView=len(doc['bufferViews'])))
        doc['textures'].append(dict(source=i))
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(img)))
        blob.extend(img)

    def accessor(arr, field, kind, **kwargs):
        while len(blob) % 4:
            blob.append(0)
        i = len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=arr.nbytes))
        doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1, componentType=kind, type=field, count=len(arr), **kwargs))
        blob.extend(arr.tobytes())
        return i

    poses = [
        ('standing', 'single_soldier', 'Rifleman'), ('prone', 'single_prone', 'Rifleman'),
        ('crouched', 'infantry_crouched', 'Point'), ('atgm', 'infantry_atgm', 'Point'),
        ('breach', 'breach', 'Breacher'), ('assault', 'breach', 'Assault L'),
        ('officer', 'officer_drone', 'Officer'), ('operator', 'officer_drone', 'Operator'),
        ('drone', 'officer_drone', 'ISR airframe'), ('crew', 'infantry_crouched', 'Point')
    ]
    styles = {'crew':'heavy', 'breach':'heavy', 'assault':'heavy', 'officer':'recon', 'operator':'recon', 'atgm':'heavy'}
    variants = [(pose,source,node,styles.get(pose,'line'),pose) for pose,source,node in poses]
    for pose, source, node in poses[:3]:
        for kit in ('recon','heavy'):
            variants.append((pose,source,node,kit,pose+'_'+kit))
    for pose, source, node, kit, key in variants:
        p,n,c,uv,indices = read_mesh(MODELS / f'{source}_{side}.glb', node, pose, kit, side=='severia')
        # RGBA keeps every colour attribute aligned to four bytes for WebGL.
        rgba = np.pad(c, ((0, 0), (0, 1)), constant_values=255)
        attrs = dict(POSITION=accessor(p, 'VEC3', 5126, min=p.min(0).tolist(), max=p.max(0).tolist()),
                     NORMAL=accessor(n, 'VEC3', 5126), TEXCOORD_0=accessor(uv, 'VEC2', 5123, normalized=True),
                     COLOR_0=accessor(rgba, 'VEC4', 5121, normalized=True))
        prim = dict(attributes=attrs, material=0, indices=accessor(indices.astype('<u2'), 'SCALAR', 5123))
        doc['nodes'].append(dict(name=key, mesh=len(doc['meshes'])))
        doc['meshes'].append(dict(name=key, primitives=[prim]))

    doc['scenes'] = [dict(nodes=list(range(len(doc['nodes']))))]
    doc['buffers'] = [dict(byteLength=len(blob))]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    blob.extend(bytes(-len(blob) % 4))
    out = MODELS / f'field_{side}.glb'
    with out.open('wb') as f:
        f.write(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(text) + len(blob), len(text), b'JSON'))
        f.write(text)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0'))
        f.write(blob)
    print(out.name, out.stat().st_size)


if __name__ == '__main__':
    for faction in ('orelia', 'severia'):
        bake(faction)
