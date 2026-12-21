"""Bake one-draw battlefield miniatures from our source GLBs.

Run with Python + numpy + Pillow. The studio retains its original high-res PBR
models. At game scale a sleeve is only a few pixels wide, so sample the
ripstop, webbing and steel into each model's linear vertex colours. Keep boots,
weapons and equipment intact. No Blender installation required.
"""
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

MODELS = Path(__file__).resolve().parents[1] / 'assets' / 'models'


def read_mesh(path, name, serving=False):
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

    mesh = next(m for m in doc['meshes'] if m['name'] == name)
    vertices, normals, colors, faces = [], [], [], []
    start = 0
    for primitive in mesh['primitives']:
        attrs = primitive['attributes']
        pos = data(attrs['POSITION'])
        pbr = doc['materials'][primitive['material']]['pbrMetallicRoughness']
        rgb = np.tile(pbr.get('baseColorFactor', [1., 1., 1., 1.])[:3], (len(pos), 1)).astype(float)
        if 'COLOR_0' in attrs:
            rgb *= data(attrs['COLOR_0'])[:, :3]
        if 'baseColorTexture' in pbr:
            source = doc['textures'][pbr['baseColorTexture']['index']]['source']
            image = Image.open(io.BytesIO(view(doc['images'][source]['bufferView'])))
            image = np.asarray(image.convert('RGB').resize((128, 128)))
            u, v = (data(attrs['TEXCOORD_0']) * 128).astype(int).T % 128
            rgb *= (image[v, u] / 255.) ** 2.2
        vertices.append(pos)
        normals.append(data(attrs['NORMAL']))
        colors.append(np.rint(np.clip(rgb, 0., 1.) * 255).astype('u1'))
        indices = data(primitive['indices'])
        if serving:
            # Retain the crouched rifleman's two grips for the breech controls
            # or a fresh round. Strip the rifle, including the polymer stock,
            # without stripping the helmet, gloves or ballistic glasses.
            material = doc['materials'][primitive['material']]['name']
            if material in ('Parkerized steel', 'Coated optics'):
                indices = indices[:0]
            elif material in ('Polymer', 'Burnished edges') or material.endswith('webbing'):
                triangles = indices.reshape(-1, 3)
                x, y, z = pos[triangles].mean(1).T
                weapon = (x > -.16) & (x < -.005) & (z > .35) & (y > .70) & (y < 1.095)
                if material.endswith('webbing'):
                    weapon &= (z > .74) & (y < .86)
                indices = triangles[~weapon].reshape(-1, 1)
        faces.append(indices + start)
        start += len(pos)
    assert start < 65536
    return tuple(map(np.concatenate, (vertices, normals, colors, faces)))


def bake(side):
    doc = dict(asset={'version': '2.0'}, scene=0, nodes=[], meshes=[], bufferViews=[], accessors=[],
               materials=[{'name': 'Field kit', 'pbrMetallicRoughness': {'roughnessFactor': .82, 'metallicFactor': .04}}])
    blob = bytearray()

    def accessor(arr, field, kind, **kwargs):
        while len(blob) % 4:
            blob.append(0)
        i = len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=arr.nbytes))
        doc['accessors'].append(dict(bufferView=i, componentType=kind, type=field, count=len(arr), **kwargs))
        blob.extend(arr.tobytes())
        return i

    for key, source, node in [
        ('standing', 'single_soldier', 'Rifleman'), ('prone', 'single_prone', 'Rifleman'),
        ('crouched', 'infantry_crouched', 'Point'), ('atgm', 'infantry_atgm', 'Point'),
        ('breach', 'breach', 'Breacher'), ('assault', 'breach', 'Assault L'),
        ('officer', 'officer_drone', 'Officer'), ('operator', 'officer_drone', 'Operator'),
        ('drone', 'officer_drone', 'ISR airframe'), ('crew', 'infantry_crouched', 'Point')
    ]:
        p, n, c, indices = read_mesh(MODELS / f'{source}_{side}.glb', node, key == 'crew')
        if key == 'crew':
            used, remap = np.unique(indices.flatten(), return_inverse=True)
            p, n, c, indices = p[used], n[used], c[used], remap
        if key not in ('standing', 'prone', 'drone'):
            p[:, [0, 2]] -= (p.min(0) + p.max(0))[[0, 2]] * .5
        # RGBA keeps every colour attribute aligned to four bytes for WebGL.
        rgba = np.pad(c, ((0, 0), (0, 1)), constant_values=255)
        attrs = dict(POSITION=accessor(p, 'VEC3', 5126, min=p.min(0).tolist(), max=p.max(0).tolist()),
                     NORMAL=accessor(n, 'VEC3', 5126), COLOR_0=accessor(rgba, 'VEC4', 5121, normalized=True))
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
