"""Iron Crossing | Sculpted Hunyuan3D -> Production Infantry & Field-Kit Pipeline (Blender 4.5 LTS).

Turns high-res sculpted A-pose GLBs (orelia_raw.glb, severia_raw.glb) into all 20
production infantry & field-kit GLBs:
  - single_{soldier,prone}_{orelia,severia}.glb
  - infantry_{standing,crouched,prone,sprint,atgm}_{orelia,severia}.glb
  - officer_drone_{orelia,severia}.glb
  - breach_{orelia,severia}.glb
  - field_{orelia,severia}.glb  (1 material, 16 roles + animated rig, < 5.0 MiB)

Usage:
  tools/blender/blender -b -t 8 --python-exit-code 1 -P tools/build_sculpted_troops.py -- \\
      --orelia /home/tkh/Tools/hunyuan3d/outputs/orelia_raw.glb \\
      --severia /home/tkh/Tools/hunyuan3d/outputs/severia_raw.glb

Self-test with synthetic A-pose character (writes to --out-dir without touching repo assets):
  tools/blender/blender -b -t 8 --python-exit-code 1 -P tools/build_sculpted_troops.py -- \\
      --dry-run-synthetic --out-dir /tmp/test_sculpted_out
"""
from __future__ import annotations

import argparse
import io
import json
import math
import os
import struct
import sys
import tempfile
import time
from math import cos, pi, sin, sqrt
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector
from PIL import Image

HERE = Path(__file__).resolve().parent
DEFAULT_MODELS = HERE.parent / "assets" / "models"
DEFAULT_RAW_DIR = Path("/home/tkh/Tools/hunyuan3d/outputs")

sys.dont_write_bytecode = True
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import gen_infantry as inf
import gen_units_extra as ue
from gen_infantry import Frame, M, Surface, V, X, F, Z

TARGET_HEIGHT = 1.770  # Matches single_soldier maxY = 1.769m & prepareMarch joint heights

# Atlas layout for 1024x1024 field_{faction}.glb (image coordinates: y=0 at top, glTF v=y/1024)
ATLAS_SIZE = 1024
BODY_STRIP_H = 856  # Top 1024x856 allocated to baked sculpted soldier body
# Bottom strip y in [864..1020] (156px tall) holds hardware PBR tiles & finish swatches:
HW_ISLANDS = {
    "steel": (4, 868, 156, 1020),
    "vest": (164, 868, 316, 1020),
    "burlap": (324, 868, 476, 1020),
    "matte": (496, 868, 660, 1020),
    "metal": (676, 868, 840, 1020),
    "glass": (856, 868, 1018, 1020),
}


# ==============================================================================
# SCENE & IMAGE UTILITIES
# ==============================================================================


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"


def clear_objects_only():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    for arm in list(bpy.data.armatures):
        if arm.users == 0:
            bpy.data.armatures.remove(arm)


def image_to_numpy_rgb(img: bpy.types.Image) -> np.ndarray:
    """Return HxWx3 uint8 numpy array in top-down image row order (PIL convention)."""
    w, h = img.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    arr = buf.reshape((h, w, 4))[:, :, :3]
    arr = np.flipud(arr)  # Blender bottom-up -> PIL top-down
    return np.rint(np.clip(arr, 0.0, 1.0) * 255.0).astype(np.uint8)


def linear_to_srgb_u8(arr_lin: np.ndarray) -> np.ndarray:
    c = np.clip(arr_lin, 0.0, 1.0)
    srgb = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-8), 1.0 / 2.4) - 0.055)
    return np.rint(np.clip(srgb, 0.0, 1.0) * 255.0).astype(np.uint8)


def srgb_u8_to_linear(arr_u8: np.ndarray) -> np.ndarray:
    c = arr_u8.astype(np.float32) / 255.0
    return np.where(c <= 0.04045, c / 12.92, np.power((c + 0.055) / 1.055, 2.4))


def pil_to_packed_blender_image(pil_img: Image.Image, name: str, colorspace: str = "sRGB", fmt: str = "JPEG", quality: int = 89) -> bpy.types.Image:
    buf = io.BytesIO()
    if fmt == "JPEG":
        pil_img.convert("RGB").save(buf, format="JPEG", quality=quality, subsampling=0, optimize=True)
        ext = ".jpg"
    else:
        pil_img.convert("RGB").save(buf, format="PNG", compress_level=6)
        ext = ".png"
    fd = os.memfd_create(name)
    try:
        os.write(fd, buf.getvalue())
        img = bpy.data.images.load(f"/proc/self/fd/{fd}", check_existing=False)
        img.colorspace_settings.name = colorspace
        img.pack()
        img.name = name + ext
        img.filepath = name + ext
        return img
    finally:
        os.close(fd)


def create_baked_material(name: str, base_pil: Image.Image, norm_pil: Image.Image, orm_pil: Image.Image, normal_strength: float = 0.85) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    tree = mat.node_tree
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Specular IOR Level"].default_value = 0.35

    img_base = pil_to_packed_blender_image(base_pil, f"{name}_BaseColor", "sRGB", "JPEG", 90)
    img_norm = pil_to_packed_blender_image(norm_pil, f"{name}_Normal", "Non-Color", "JPEG", 90)
    img_orm = pil_to_packed_blender_image(orm_pil, f"{name}_ORM", "Non-Color", "JPEG", 82)

    n_base = tree.nodes.new("ShaderNodeTexImage")
    n_base.image = img_base
    n_base.location = (-700, 320)

    n_orm = tree.nodes.new("ShaderNodeTexImage")
    n_orm.image = img_orm
    n_orm.location = (-700, 0)

    n_sep = tree.nodes.new("ShaderNodeSeparateColor")
    n_sep.location = (-360, 0)

    n_norm = tree.nodes.new("ShaderNodeTexImage")
    n_norm.image = img_norm
    n_norm.location = (-700, -320)

    n_nmap = tree.nodes.new("ShaderNodeNormalMap")
    n_nmap.inputs["Strength"].default_value = normal_strength
    n_nmap.location = (-360, -320)

    # Multiply vertex color (Dye) with BaseColor if present (kept white on standalone body)
    tree.links.new(n_base.outputs["Color"], bs.inputs["Base Color"])
    tree.links.new(n_orm.outputs["Color"], n_sep.inputs["Color"])
    tree.links.new(n_sep.outputs["Green"], bs.inputs["Roughness"])
    tree.links.new(n_sep.outputs["Blue"], bs.inputs["Metallic"])
    tree.links.new(n_norm.outputs["Color"], n_nmap.inputs["Color"])
    tree.links.new(n_nmap.outputs["Normal"], bs.inputs["Normal"])
    return mat


# ==============================================================================
# STEP 1: IMPORT & NORMALIZE RAW HUNYUAN3D MESH
# ==============================================================================


def import_and_normalize_raw(glb_path: Path, rot_z_override: str = "auto") -> bpy.types.Object:
    """Import raw sculpted A-pose GLB, align facing -Y (glTF +Z), ground at Z=0, scale to 1.770m."""
    reset_scene()
    res = bpy.ops.import_scene.gltf(filepath=str(glb_path))
    if res != {"FINISHED"}:
        raise RuntimeError(f"Failed to import {glb_path}")
    bpy.context.view_layer.update()

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.vertices) > 0]
    if not meshes:
        raise RuntimeError(f"No mesh objects in {glb_path}")

    # Apply all parent/world transforms into mesh data and join
    for o in meshes:
        mat = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        o.data.transform(mat)

    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()

    raw = bpy.context.view_layer.objects.active
    raw.name = "RawHigh"

    # Remove non-mesh helper empties/armatures
    for o in list(bpy.context.scene.objects):
        if o != raw:
            bpy.data.objects.remove(o, do_unlink=True)

    verts = np.array([v.co[:] for v in raw.data.vertices], dtype=np.float64)
    lo, hi = verts.min(axis=0), verts.max(axis=0)
    span = hi - lo

    # Ensure upright (Z is tallest dimension)
    if span[2] < max(span[0], span[1]) * 0.9:
        # Rare case: mesh lying on side
        if span[1] > span[0] and span[1] > span[2]:
            raw.data.transform(Matrix.Rotation(pi / 2, 4, "X"))
        elif span[0] > span[1] and span[0] > span[2]:
            raw.data.transform(Matrix.Rotation(pi / 2, 4, "Y"))
        verts = np.array([v.co[:] for v in raw.data.vertices], dtype=np.float64)
        lo, hi = verts.min(axis=0), verts.max(axis=0)
        span = hi - lo

    z_rel = (verts[:, 2] - lo[2]) / max(span[2], 1e-6)

    if rot_z_override != "auto":
        rot_deg = float(rot_z_override)
        raw.data.transform(Matrix.Rotation(math.radians(rot_deg), 4, "Z"))
        print(f"[normalize] {glb_path.name}: manual rot_z={rot_deg:.1f} deg", flush=True)
    else:
        # 1. Align arm span along X axis (A-pose is wider along shoulders/arms than chest depth)
        arm_band = verts[(z_rel > 0.55) & (z_rel < 0.84)]
        if len(arm_band) > 20:
            ax = arm_band[:, 0].max() - arm_band[:, 0].min()
            ay = arm_band[:, 1].max() - arm_band[:, 1].min()
            if ay > ax * 1.12:
                raw.data.transform(Matrix.Rotation(pi / 2, 4, "Z"))
                verts = np.array([v.co[:] for v in raw.data.vertices], dtype=np.float64)
                lo, hi = verts.min(axis=0), verts.max(axis=0)
                span = hi - lo
                z_rel = (verts[:, 2] - lo[2]) / max(span[2], 1e-6)
                print(f"[normalize] {glb_path.name}: rotated +90 deg Z so arms span X (was ax={ax:.3f}, ay={ay:.3f})", flush=True)

        # 2. Detect front vs back using foot toes vs ankle center (toes protrude forward)
        foot_v = verts[z_rel < 0.065]
        ankle_v = verts[(z_rel > 0.11) & (z_rel < 0.21)]
        if len(foot_v) > 10 and len(ankle_v) > 10:
            foot_y = float(np.median(foot_v[:, 1]))
            ankle_y = float(np.median(ankle_v[:, 1]))
            # We want facing -Y (glTF +Z), so toes MUST have foot_y < ankle_y!
            if foot_y > ankle_y:
                raw.data.transform(Matrix.Rotation(pi, 4, "Z"))
                print(f"[normalize] {glb_path.name}: flipped 180 deg Z to face -Y (foot_y={foot_y:.3f} > ankle_y={ankle_y:.3f})", flush=True)
            else:
                print(f"[normalize] {glb_path.name}: already facing -Y (foot_y={foot_y:.3f} <= ankle_y={ankle_y:.3f})", flush=True)

    # Center X/Y on pelvis/torso core, ground min_z = 0, scale to TARGET_HEIGHT
    verts = np.array([v.co[:] for v in raw.data.vertices], dtype=np.float64)
    lo, hi = verts.min(axis=0), verts.max(axis=0)
    h = hi[2] - lo[2]
    z_rel = (verts[:, 2] - lo[2]) / max(h, 1e-6)
    pelvis_v = verts[(z_rel > 0.44) & (z_rel < 0.62)]
    cx = float(np.median(pelvis_v[:, 0])) if len(pelvis_v) > 10 else float((lo[0] + hi[0]) * 0.5)
    cy = float(np.median(pelvis_v[:, 1])) if len(pelvis_v) > 10 else float((lo[1] + hi[1]) * 0.5)

    scale = TARGET_HEIGHT / max(h, 1e-6)
    mat_norm = Matrix.Scale(scale, 4) @ Matrix.Translation((-cx, -cy, -lo[2]))
    raw.data.transform(mat_norm)
    raw.data.update()

    verts = np.array([v.co[:] for v in raw.data.vertices], dtype=np.float64)
    print(
        f"[normalize] {glb_path.name}: {len(raw.data.polygons):,} polys | "
        f"bounds ({verts[:,0].min():.3f}..{verts[:,0].max():.3f}, "
        f"{verts[:,1].min():.3f}..{verts[:,1].max():.3f}, "
        f"{verts[:,2].min():.4f}..{verts[:,2].max():.4f})",
        flush=True,
    )
    return raw


# ==============================================================================
# STEP 2: RETOPO (DECIMATE), CLEAN UV & HIGH-TO-LOW CYCLES PBR BAKE
# ==============================================================================


def _make_channel_emit_material(src_mat: bpy.types.Material, channel: str) -> bpy.types.Material:
    """Clone a material and wire Base Color / Roughness / Metallic directly into Emission for exact baking."""
    m = src_mat.copy()
    m.name = f"_bake_{channel}_{src_mat.name}"
    if not m.use_nodes:
        m.use_nodes = True
    tree = m.node_tree
    bs = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    out = next((n for n in tree.nodes if n.type == "OUTPUT_MATERIAL"), None)
    if out is None:
        out = tree.nodes.new("ShaderNodeOutputMaterial")
    emit = tree.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0

    if bs is not None:
        if channel == "BaseColor":
            sock = bs.inputs["Base Color"]
            if sock.is_linked:
                tree.links.new(sock.links[0].from_socket, emit.inputs["Color"])
            else:
                emit.inputs["Color"].default_value = sock.default_value
        elif channel == "Roughness":
            sock = bs.inputs["Roughness"]
            if sock.is_linked:
                tree.links.new(sock.links[0].from_socket, emit.inputs["Color"])
            else:
                v = float(sock.default_value)
                emit.inputs["Color"].default_value = (v, v, v, 1.0)
        elif channel == "Metallic":
            sock = bs.inputs["Metallic"]
            if sock.is_linked:
                tree.links.new(sock.links[0].from_socket, emit.inputs["Color"])
            else:
                v = float(sock.default_value)
                emit.inputs["Color"].default_value = (v, v, v, 1.0)
    else:
        default_val = (0.5, 0.5, 0.5, 1.0) if channel == "BaseColor" else (0.82, 0.82, 0.82, 1.0) if channel == "Roughness" else (0.0, 0.0, 0.0, 1.0)
        emit.inputs["Color"].default_value = default_val

    for link in list(out.inputs["Surface"].links):
        tree.links.remove(link)
    tree.links.new(emit.outputs["Emission"], out.inputs["Surface"])
    return m


def _has_socket_link(obj: bpy.types.Object, input_name: str) -> bool:
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        bs = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bs and bs.inputs[input_name].is_linked:
            return True
    return False


def _ensure_valid_uvs_and_tris(mesh: bpy.types.Mesh):
    """Ensure mesh is triangulated, has zero degenerate 3D triangles, and zero degenerate UV triangles."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))

    # Delete zero-area 3D faces
    bad = [f for f in bm.faces if f.calc_area() < 1e-10]
    if bad:
        bmesh.ops.delete(bm, geom=bad, context="FACES")

    # Delete loose verts/edges
    loose_e = [e for e in bm.edges if not e.link_faces]
    if loose_e:
        bmesh.ops.delete(bm, geom=loose_e, context="EDGES")
    loose_v = [v for v in bm.verts if not v.link_faces]
    if loose_v:
        bmesh.ops.delete(bm, geom=loose_v, context="VERTS")

    uv_layer = bm.loops.layers.uv.active
    if uv_layer is not None:
        # Clamp strictly inside [0.002, 0.998] and fix any collinear UV triangles
        for f in bm.faces:
            loops = list(f.loops)
            for l in loops:
                uv = l[uv_layer].uv
                uv.x = min(0.998, max(0.002, uv.x))
                uv.y = min(0.998, max(0.002, uv.y))
            if len(loops) == 3:
                u0, u1, u2 = loops[0][uv_layer].uv, loops[1][uv_layer].uv, loops[2][uv_layer].uv
                area = abs((u1.x - u0.x) * (u2.y - u0.y) - (u2.x - u0.x) * (u1.y - u0.y))
                if area < 1e-8:
                    loops[1][uv_layer].uv.x = min(0.998, u0.x + 0.0008)
                    loops[2][uv_layer].uv.y = min(0.998, u0.y + 0.0008)

    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def retopo_and_bake(
    raw: bpy.types.Object,
    target_tris: int = 4400,
    bake_res: int = 1024,
    bake_samples: int = 16,
    faction: str = "orelia",
) -> tuple[bpy.types.Object, Image.Image, Image.Image, Image.Image]:
    """Decimate RawHigh -> BodyLow, clean Smart UV unwrap, and Cycles-bake BaseColor, Normal, ORM."""
    t0 = time.monotonic()

    # Create clean decimated low-poly clone
    low = raw.copy()
    low.data = raw.data.copy()
    low.name = f"BodyLow_{faction}"
    bpy.context.collection.objects.link(low)

    # Initial mesh cleanup before decimate
    bm = bmesh.new()
    bm.from_mesh(low.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(low.data)
    bm.free()
    low.data.update()

    poly_count = len(low.data.polygons)
    if poly_count > target_tris:
        mod = low.modifiers.new("Decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.01, min(1.0, target_tris / float(poly_count)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.select_all(action="DESELECT")
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.modifier_apply(modifier=mod.name)

    # Clear any imported sharp edges / custom split normals on low-poly so smooth shading + normal map
    # welds cleanly without redundant split vertices!
    for e in low.data.edges:
        e.use_edge_sharp = False
    for p in low.data.polygons:
        p.use_smooth = True
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    try:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    except Exception:
        pass
    _ensure_valid_uvs_and_tris(low.data)

    # Clean non-overlapping Smart UV Project on low-poly
    for uv in list(low.data.uv_layers):
        low.data.uv_layers.remove(uv)
    low.data.uv_layers.new(name="UVMap")

    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(78.0),
        island_margin=0.008,
        area_weight=0.25,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    _ensure_valid_uvs_and_tris(low.data)

    print(
        f"[retopo] {faction}: {poly_count:,} -> {len(low.data.polygons):,} tris, "
        f"{len(low.data.vertices):,} verts",
        flush=True,
    )

    # Setup Cycles CPU bake
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = bake_samples
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 2
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 0.032
    scene.render.bake.max_ray_distance = 0.08
    scene.render.bake.margin = 16
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.use_clear = True

    # Ensure target bake material on low
    low.data.materials.clear()
    bake_mat = bpy.data.materials.new("_BakeTarget")
    bake_mat.use_nodes = True
    tree = bake_mat.node_tree
    tex_node = tree.nodes.new("ShaderNodeTexImage")
    tree.nodes.active = tex_node
    low.data.materials.append(bake_mat)

    def run_bake(bake_type: str, img_name: str, is_linear: bool = True, samples: int = 4) -> np.ndarray:
        scene.cycles.samples = samples
        img = bpy.data.images.new(img_name, width=bake_res, height=bake_res, alpha=False, float_buffer=True)
        img.colorspace_settings.name = "Non-Color" if is_linear else "sRGB"
        tex_node.image = img
        bpy.ops.object.select_all(action="DESELECT")
        raw.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=bake_type)
        # Extract float buffer top-down
        w, h = img.size
        buf = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(buf)
        arr = np.flipud(buf.reshape((h, w, 4))[:, :, :3]).copy()
        bpy.data.images.remove(img)
        return arr

    # Preserve original materials on raw
    orig_mats = list(raw.data.materials)
    has_rough_map = _has_socket_link(raw, "Roughness")
    has_metal_map = _has_socket_link(raw, "Metallic")

    # 1. Bake BaseColor via exact EMIT pass (immune to Metallic darkening & lighting!)
    emit_mats = [_make_channel_emit_material(m, "BaseColor") if m else None for m in orig_mats]
    for i, em in enumerate(emit_mats):
        if em is not None:
            raw.data.materials[i] = em
    base_lin = run_bake("EMIT", "BakeBaseColor", is_linear=False, samples=2)

    # 2. Bake Roughness (if source has a map) & Metallic (if source has a map)
    rough_arr = None
    metal_arr = None
    if has_rough_map:
        r_mats = [_make_channel_emit_material(m, "Roughness") if m else None for m in orig_mats]
        for i, rm in enumerate(r_mats):
            if rm is not None:
                raw.data.materials[i] = rm
        rough_arr = run_bake("EMIT", "BakeRoughness", is_linear=True, samples=2)[:, :, 0]
        for rm in r_mats:
            if rm is not None:
                bpy.data.materials.remove(rm)
    if has_metal_map:
        m_mats = [_make_channel_emit_material(m, "Metallic") if m else None for m in orig_mats]
        for i, mm in enumerate(m_mats):
            if mm is not None:
                raw.data.materials[i] = mm
        metal_arr = run_bake("EMIT", "BakeMetallic", is_linear=True, samples=2)[:, :, 0]
        for mm in m_mats:
            if mm is not None:
                bpy.data.materials.remove(mm)

    # Restore original materials on raw & clean temp emit mats
    for i, om in enumerate(orig_mats):
        raw.data.materials[i] = om
    for em in emit_mats:
        if em is not None:
            bpy.data.materials.remove(em)

    # 3. Bake Tangent-Space Normal map
    scene.render.bake.normal_space = "TANGENT"
    scene.render.bake.normal_r = "POS_X"
    scene.render.bake.normal_g = "POS_Y"
    scene.render.bake.normal_b = "POS_Z"
    norm_flt = run_bake("NORMAL", "BakeNormal", is_linear=True, samples=2)
    # Replace any zero-normal unbaked pixels with neutral (0.5, 0.5, 1.0)
    norm_len = np.linalg.norm(norm_flt, axis=-1)
    norm_flt[norm_len < 0.05] = (0.5, 0.5, 1.0)
    norm_u8 = np.rint(np.clip(norm_flt, 0.0, 1.0) * 255.0).astype(np.uint8)

    # 4. Bake Ambient Occlusion (adds real cloth-crease depth & ORM red channel!)
    scene.world = bpy.data.worlds.new("_AOWorld")
    scene.world.use_nodes = True
    scene.world.light_settings.distance = 0.28
    ao_flt = run_bake("AO", "BakeAO", is_linear=True, samples=bake_samples)[:, :, 0]
    ao_flt = np.clip(ao_flt, 0.25, 1.0)

    # Blend subtle AO into BaseColor crevices (0.88 + 0.12 * ao) without over-darkening sculpted paint
    base_lin_ao = base_lin * (0.88 + 0.12 * ao_flt[:, :, None])
    # Clean any stray near-white unpainted armpit specks on Severia (Severia has no white features)
    if faction == "severia":
        mx = base_lin_ao.max(axis=-1)
        mn = base_lin_ao.min(axis=-1)
        white_speck = (mx > 0.72) & ((mx - mn) < 0.12)
        if white_speck.any():
            # Replace stray white specks with dark olive uniform tone matching cummerbund/armpit
            base_lin_ao[white_speck] = np.array([0.055, 0.068, 0.048], dtype=np.float32)
    base_u8 = linear_to_srgb_u8(base_lin_ao)

    # Preserve tactical matte PBR calibration (0.76-0.95 roughness, <= 0.08 metallic)
    if rough_arr is None:
        luma = 0.2126 * base_lin[:, :, 0] + 0.7152 * base_lin[:, :, 1] + 0.0722 * base_lin[:, :, 2]
        rough_arr = np.clip(0.88 - 0.10 * np.clip((0.12 - luma) / 0.12, 0.0, 1.0), 0.76, 0.95)
    else:
        rough_arr = np.clip(rough_arr, 0.76, 0.95)

    if metal_arr is None:
        metal_arr = np.full((bake_res, bake_res), 0.02, dtype=np.float32)
    else:
        metal_arr = np.clip(metal_arr, 0.0, 0.08)

    orm_u8 = np.stack(
        [
            np.rint(np.clip(ao_flt, 0.0, 1.0) * 255.0).astype(np.uint8),
            np.rint(np.clip(rough_arr, 0.0, 1.0) * 255.0).astype(np.uint8),
            np.rint(np.clip(metal_arr, 0.0, 1.0) * 255.0).astype(np.uint8),
        ],
        axis=-1,
    )

    base_pil = Image.fromarray(base_u8, "RGB")
    norm_pil = Image.fromarray(norm_u8, "RGB")
    orm_pil = Image.fromarray(orm_u8, "RGB")

    # Assign final baked material to low
    low.data.materials.clear()
    final_mat = create_baked_material(f"{faction.title()} sculpted body", base_pil, norm_pil, orm_pil)
    low.data.materials.append(final_mat)
    bpy.data.materials.remove(bake_mat)

    print(f"[bake] {faction}: baked {bake_res}x{bake_res} BaseColor+Normal+ORM in {time.monotonic() - t0:.1f}s", flush=True)
    return low, base_pil, norm_pil, orm_pil


# ==============================================================================
# STEP 3: GEOMETRY-ADAPTIVE ARMATURE FITTING & DUAL-QUATERNION SKINNING
# ==============================================================================


def _slice_center(verts: np.ndarray, mask: np.ndarray, fallback: np.ndarray) -> Vector:
    """Robust midpoint of a shell cross-section (avoids median jumping to front or back pouches)."""
    pts = verts[mask]
    if len(pts) < 4:
        return Vector(fallback)
    cx = 0.5 * (float(np.percentile(pts[:, 0], 10)) + float(np.percentile(pts[:, 0], 90)))
    cy = 0.5 * (float(np.percentile(pts[:, 1], 10)) + float(np.percentile(pts[:, 1], 90)))
    cz = float(np.median(pts[:, 2]))
    return Vector((cx, cy, cz))


def measure_apose_landmarks(obj: bpy.types.Object) -> dict:
    """Measure exact anatomical joint positions directly from the normalized A-pose mesh."""
    verts = np.array([v.co[:] for v in obj.data.vertices], dtype=np.float64)
    H = float(verts[:, 2].max())

    # Detect true crotch height by scanning upward from z=0.65 until the leg gap closes (|x|<0.025 has >=10 verts in a 2cm slice)
    crotch_z = 0.82
    for z_test in np.linspace(0.68, 0.94, 27):
        band = verts[(verts[:, 2] > z_test - 0.012) & (verts[:, 2] < z_test + 0.012) & (np.abs(verts[:, 0]) < 0.022)]
        if len(band) >= 10:
            crotch_z = float(z_test)
            break
    crotch_z = float(np.clip(crotch_z, 0.78, 0.89))
    hip_z = float(np.clip(crotch_z + 0.085, 0.89, 0.94))

    # Measure torso core half-width at upper waist/lower ribs (above belt pouches/holster, between arms!)
    # Scan z in [1.04, 1.24] where arms are already well separated outward in A-pose!
    waist_band = verts[(verts[:, 2] > 1.04) & (verts[:, 2] < 1.24) & (np.abs(verts[:, 0]) < 0.23)]
    torso_half_w = float(np.percentile(np.abs(waist_band[:, 0]), 90)) if len(waist_band) > 20 else 0.175
    torso_half_w = float(np.clip(torso_half_w, 0.155, 0.205))

    # Detect neck height: minimum X-width band between 0.80*H and 0.88*H
    best_neck_z, best_neck_w = 0.845 * H, 1e9
    for z_test in np.linspace(0.80 * H, 0.88 * H, 18):
        band = verts[(verts[:, 2] > z_test - 0.015) & (verts[:, 2] < z_test + 0.015) & (np.abs(verts[:, 0]) < 0.17)]
        if len(band) > 8:
            w = float(np.percentile(band[:, 0], 95) - np.percentile(band[:, 0], 5))
            if w < best_neck_w:
                best_neck_w = w
                best_neck_z = float(z_test)
    neck_z = float(np.clip(best_neck_z, 1.45, 1.54))

    pelvis_c = _slice_center(verts, (verts[:, 2] > hip_z - 0.04) & (verts[:, 2] < hip_z + 0.06) & (np.abs(verts[:, 0]) < torso_half_w), [0.0, 0.0, hip_z])
    waist_c = _slice_center(verts, (verts[:, 2] > 1.05) & (verts[:, 2] < 1.18) & (np.abs(verts[:, 0]) < torso_half_w), [0.0, pelvis_c.y, 1.11])
    chest_c = _slice_center(verts, (verts[:, 2] > 1.26) & (verts[:, 2] < 1.38) & (np.abs(verts[:, 0]) < torso_half_w), [0.0, waist_c.y, 1.32])
    neck_c = _slice_center(verts, (verts[:, 2] > neck_z - 0.025) & (verts[:, 2] < neck_z + 0.025) & (np.abs(verts[:, 0]) < 0.11), [0.0, chest_c.y, neck_z])
    head_c = _slice_center(verts, (verts[:, 2] > neck_z + 0.05) & (verts[:, 2] < H - 0.04) & (np.abs(verts[:, 0]) < 0.15), [0.0, neck_c.y, neck_z + 0.13])

    lm = {
        "H": H,
        "crotch_z": crotch_z,
        "torso_half_w": torso_half_w,
        "neck_z": neck_z,
        "hips": Vector((0.0, pelvis_c.y, hip_z)),
        "spine": Vector((0.0, waist_c.y, (hip_z + 1.32) * 0.5)),
        "chest": Vector((0.0, chest_c.y, 1.34)),
        "neck": Vector((0.0, neck_c.y, neck_z)),
        "head": Vector((0.0, head_c.y, min(H - 0.03, neck_z + 0.23))),
        "head_center": Vector((0.0, head_c.y, neck_z + 0.12)),
    }

    # Legs (s = -1 is anatomical Right at -X; s = +1 is anatomical Left at +X)
    for tag, s in (("R", -1.0), ("L", 1.0)):
        side_m = (verts[:, 0] * s > 0.015) & (verts[:, 0] * s < 0.28) & (verts[:, 2] < hip_z + 0.02)
        upper_thigh = _slice_center(verts, side_m & (verts[:, 2] > crotch_z - 0.14) & (verts[:, 2] < crotch_z - 0.01), [s * 0.11, pelvis_c.y, crotch_z - 0.06])
        hip_x = s * float(np.clip(abs(upper_thigh.x) * 0.90, 0.088, 0.122))
        hip_p = Vector((hip_x, pelvis_c.y, hip_z))
        knee_p = _slice_center(verts, side_m & (verts[:, 2] > 0.45) & (verts[:, 2] < 0.54), [hip_x * 1.10, pelvis_c.y, 0.494])
        knee_p.z = 0.494
        ankle_p = _slice_center(verts, side_m & (verts[:, 2] > 0.08) & (verts[:, 2] < 0.15), [hip_x * 1.20, pelvis_c.y + 0.02, 0.100])
        ankle_p.z = 0.100
        foot_pts = verts[side_m & (verts[:, 2] < 0.075)]
        toe_y = float(np.percentile(foot_pts[:, 1], 5)) if len(foot_pts) > 8 else ankle_p.y - 0.16
        toe_p = Vector((ankle_p.x, min(ankle_p.y - 0.12, toe_y + 0.02), 0.032))

        lm[f"hip.{tag}"] = hip_p
        lm[f"knee.{tag}"] = knee_p
        lm[f"ankle.{tag}"] = ankle_p
        lm[f"toe.{tag}"] = toe_p

        # Arms: hand tip is ALWAYS the outermost |X| extremum above z=0.72 (never the thigh holster at |x|~0.25!)
        outer_cand = verts[(verts[:, 0] * s > torso_half_w + 0.12) & (verts[:, 2] > 0.72) & (verts[:, 2] < neck_z)]
        if len(outer_cand) > 15:
            x_vals = outer_cand[:, 0] * s
            tip_pts = outer_cand[x_vals >= np.percentile(x_vals, 96)]
            hand_tip = Vector(np.median(tip_pts, axis=0))

            # Shoulder root sits at |x| in [torso_half_w, torso_half_w + 0.08] and z in [1.28, neck_z - 0.03]
            sh_mask = (verts[:, 0] * s > torso_half_w - 0.01) & (verts[:, 0] * s < torso_half_w + 0.09) & (verts[:, 2] > 1.28) & (verts[:, 2] < neck_z - 0.02)
            sh_pts = verts[sh_mask]
            sh_z = float(np.median(sh_pts[:, 2])) if len(sh_pts) > 8 else 1.40
            sh_z = float(np.clip(sh_z, 1.36, neck_z - 0.05))
            sh_y = 0.5 * (float(np.percentile(sh_pts[:, 1], 15)) + float(np.percentile(sh_pts[:, 1], 85))) if len(sh_pts) > 8 else chest_c.y
            sh_x = s * float(np.clip(torso_half_w + 0.005, 0.170, 0.210))
            shoulder_p = Vector((sh_x, sh_y, sh_z))

            # Collect arm vertices strictly along the shoulder->hand_tip corridor (radius < 0.12m, excluding thigh/holster!)
            arm_vec = hand_tip - shoulder_p
            arm_len = max(arm_vec.length, 0.45)
            arm_dir = arm_vec.normalized()
            d_seg, t_seg = _point_to_segment_dist(verts, np.array(shoulder_p[:]), np.array(hand_tip[:]))
            arm_pts = verts[(d_seg < 0.115) & (verts[:, 0] * s > torso_half_w + 0.015)]

            def arm_station(t_frac: float) -> Vector:
                if len(arm_pts) >= 12:
                    rel = arm_pts - np.array(shoulder_p[:])
                    proj = rel @ np.array(arm_dir[:])
                    t_val = t_frac * arm_len
                    slab = arm_pts[np.abs(proj - t_val) < 0.032]
                    if len(slab) >= 4:
                        return Vector((
                            float(np.median(slab[:, 0])),
                            0.5 * (float(np.percentile(slab[:, 1], 15)) + float(np.percentile(slab[:, 1], 85))),
                            float(np.median(slab[:, 2])),
                        ))
                return shoulder_p + arm_dir * (t_frac * arm_len)

            elbow_p = arm_station(0.44)
            wrist_p = arm_station(0.81)
        else:
            shoulder_p = Vector((s * 0.195, chest_c.y, 1.41))
            elbow_p = shoulder_p + Vector((s * 0.20, 0.01, -0.18))
            wrist_p = elbow_p + Vector((s * 0.18, -0.01, -0.16))
            hand_tip = wrist_p + Vector((s * 0.09, -0.01, -0.08))

        lm[f"clav.{tag}"] = Vector((s * 0.045, chest_c.y, shoulder_p.z - 0.020))
        lm[f"shoulder.{tag}"] = shoulder_p
        lm[f"elbow.{tag}"] = elbow_p
        lm[f"wrist.{tag}"] = wrist_p
        lm[f"hand_tip.{tag}"] = hand_tip

    print(
        f"[rig] landmarks: crotch={crotch_z:.3f} hip_z={hip_z:.3f} neck_z={neck_z:.3f} "
        f"shR=({lm['shoulder.R'].x:.3f},{lm['shoulder.R'].z:.3f}) tipR=({lm['hand_tip.R'].x:.3f},{lm['hand_tip.R'].z:.3f}) "
        f"shL=({lm['shoulder.L'].x:.3f},{lm['shoulder.L'].z:.3f}) tipL=({lm['hand_tip.L'].x:.3f},{lm['hand_tip.L'].z:.3f})",
        flush=True,
    )
    return lm


def build_armature(lm: dict, name: str = "TroopRig") -> bpy.types.Object:
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm_obj)

    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(bname: str, head: Vector, tail: Vector, parent_name: str | None = None, connect: bool = False):
        b = eb.new(bname)
        b.head = head
        if (tail - head).length < 0.01:
            tail = head + Vector((0, 0, 0.05))
        b.tail = tail
        b.use_deform = True
        if parent_name:
            b.parent = eb[parent_name]
            b.use_connect = connect
        return b

    add_bone("hips", lm["hips"] - Vector((0, 0, 0.04)), lm["spine"])
    add_bone("spine", lm["spine"], lm["chest"], "hips", True)
    add_bone("chest", lm["chest"], lm["neck"], "spine", True)
    add_bone("neck", lm["neck"], lm["head_center"], "chest", True)
    add_bone("head", lm["head_center"], lm["head"], "neck", True)

    for tag in ("L", "R"):
        add_bone(f"clavicle.{tag}", lm[f"clav.{tag}"], lm[f"shoulder.{tag}"], "chest", False)
        add_bone(f"upper_arm.{tag}", lm[f"shoulder.{tag}"], lm[f"elbow.{tag}"], f"clavicle.{tag}", True)
        add_bone(f"forearm.{tag}", lm[f"elbow.{tag}"], lm[f"wrist.{tag}"], f"upper_arm.{tag}", True)
        add_bone(f"hand.{tag}", lm[f"wrist.{tag}"], lm[f"hand_tip.{tag}"], f"forearm.{tag}", True)

        add_bone(f"thigh.{tag}", lm[f"hip.{tag}"], lm[f"knee.{tag}"], "hips", False)
        add_bone(f"shin.{tag}", lm[f"knee.{tag}"], lm[f"ankle.{tag}"], f"thigh.{tag}", True)
        add_bone(f"foot.{tag}", lm[f"ankle.{tag}"], lm[f"toe.{tag}"], f"shin.{tag}", True)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def _point_to_segment_dist(pts: np.ndarray, a: np.ndarray, b: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    ab = b - a
    ab2 = float(np.dot(ab, ab)) + 1e-12
    t = np.clip(((pts - a) @ ab) / ab2, 0.0, 1.0)
    closest = a + t[:, None] * ab[None, :]
    return np.linalg.norm(pts - closest, axis=1), t


def _build_region_bone_mask(verts: np.ndarray, lm: dict, bone_names: list[str]) -> np.ndarray:
    """Strict geometric-tube anatomical compatibility mask (V x B) eliminating ALL cross-limb bleed."""
    V_n = len(verts)
    B_n = len(bone_names)
    mask = np.zeros((V_n, B_n), dtype=np.float32)

    crotch_z = lm["crotch_z"]
    torso_w = lm["torso_half_w"]
    neck_z = lm["neck_z"]
    hip_z = lm["hips"].z

    # Exact distance to left/right arm chains (shoulder -> elbow -> wrist -> hand_tip)
    def chain_dist(pts_list):
        d_min = np.full(V_n, 1e9, dtype=np.float64)
        for a, b in zip(pts_list, pts_list[1:]):
            d, _ = _point_to_segment_dist(verts, np.array(a[:]), np.array(b[:]))
            d_min = np.minimum(d_min, d)
        return d_min

    d_arm_L = chain_dist([lm["shoulder.L"], lm["elbow.L"], lm["wrist.L"], lm["hand_tip.L"]])
    d_arm_R = chain_dist([lm["shoulder.R"], lm["elbow.R"], lm["wrist.R"], lm["hand_tip.R"]])
    d_leg_L = chain_dist([lm["hip.L"], lm["knee.L"], lm["ankle.L"], lm["toe.L"]])
    d_leg_R = chain_dist([lm["hip.R"], lm["knee.R"], lm["ankle.R"], lm["toe.R"]])

    # Strict geometric classification of arms vs legs vs head vs torso
    in_arm_L = (verts[:, 0] > torso_w - 0.03) & (d_arm_L < 0.145) & (d_arm_L < d_leg_L)
    in_arm_R = (verts[:, 0] < -(torso_w - 0.03)) & (d_arm_R < 0.145) & (d_arm_R < d_leg_R)
    in_arm_L |= (verts[:, 0] > 0.31) & (verts[:, 2] > 0.74)
    in_arm_R |= (verts[:, 0] < -0.31) & (verts[:, 2] > 0.74)
    # Shoulder blend zone allows both chest/clavicle and upper_arm
    in_sh_L = (verts[:, 0] > torso_w - 0.05) & (verts[:, 2] > lm["chest"].z - 0.06) & (verts[:, 2] < neck_z + 0.04) & (d_arm_L < 0.16)
    in_sh_R = (verts[:, 0] < -(torso_w - 0.05)) & (verts[:, 2] > lm["chest"].z - 0.06) & (verts[:, 2] < neck_z + 0.04) & (d_arm_R < 0.16)

    in_head = (verts[:, 2] >= neck_z - 0.04) & (np.abs(verts[:, 0]) < 0.165) & (verts[:, 1] < lm["head_center"].y + 0.16)
    # Allow only the ipsilateral leg outside the central 24 mm strip.
    in_leg_L = (verts[:, 2] < hip_z + 0.03) & (verts[:, 0] > 0.012) & (~in_arm_L) & (~in_arm_R)
    in_leg_R = (verts[:, 2] < hip_z + 0.03) & (verts[:, 0] < -0.012) & (~in_arm_L) & (~in_arm_R)

    in_torso = (~in_arm_L) & (~in_arm_R) & (verts[:, 2] >= crotch_z - 0.02) & (verts[:, 2] < neck_z + 0.03)
    # Also allow shoulder blend zone to see chest/clavicle, and upper torso pouches/backpacks
    in_torso |= (in_sh_L | in_sh_R)
    # Anything on upper back above neck_z (like a pack antenna) belongs to chest, not head!
    in_back_gear = (verts[:, 2] >= neck_z - 0.04) & (verts[:, 1] >= lm["head_center"].y + 0.14)
    in_torso |= in_back_gear
    in_head &= ~in_back_gear

    for bi, bn in enumerate(bone_names):
        if bn in ("hips", "spine", "chest"):
            mask[in_torso, bi] = 1.0
        elif bn in ("neck", "head"):
            mask[in_head, bi] = 1.0
            if bn == "neck":
                mask[(verts[:, 2] >= neck_z - 0.09) & (verts[:, 2] <= neck_z + 0.06) & (np.abs(verts[:, 0]) < 0.14) & (~in_back_gear), bi] = 1.0
        elif bn == "clavicle.L":
            mask[in_sh_L | (in_arm_L & (verts[:, 0] < lm["shoulder.L"].x + 0.08)), bi] = 1.0
        elif bn == "clavicle.R":
            mask[in_sh_R | (in_arm_R & (verts[:, 0] > lm["shoulder.R"].x - 0.08)), bi] = 1.0
        elif bn in ("upper_arm.L", "forearm.L", "hand.L"):
            mask[in_arm_L, bi] = 1.0
            if bn == "upper_arm.L":
                mask[in_sh_L, bi] = 1.0
        elif bn in ("upper_arm.R", "forearm.R", "hand.R"):
            mask[in_arm_R, bi] = 1.0
            if bn == "upper_arm.R":
                mask[in_sh_R, bi] = 1.0
        elif bn in ("thigh.L", "shin.L", "foot.L"):
            mask[in_leg_L, bi] = 1.0
        elif bn in ("thigh.R", "shin.R", "foot.R"):
            mask[in_leg_R, bi] = 1.0

    # Include the armpit and the inside of the sleeve in the overlap.
    for side, sign, dist in (("L", 1, d_arm_L), ("R", -1, d_arm_R)):
        x = sign * verts[:, 0]
        shoulder = (dist < 0.20) & (x > torso_w - 0.09) & (x < torso_w + 0.16)
        shoulder &= (verts[:, 2] > 1.15) & (verts[:, 2] < neck_z + 0.035)
        for name in ("chest", "clavicle." + side, "upper_arm." + side):
            mask[shoulder, bone_names.index(name)] = 1

    # Some sculpts have a continuous trouser gusset below the nominal crotch.
    mask[(verts[:, 2] <= hip_z + 0.08) & (np.abs(verts[:, 0]) < 0.21),
         bone_names.index("hips")] = 1
    missing = mask.sum(axis=1) == 0
    for name, region in (("hips", verts[:, 2] < hip_z), ("head", verts[:, 2] >= neck_z),
                         ("chest", (verts[:, 2] >= hip_z) & (verts[:, 2] < neck_z))):
        mask[missing & region, bone_names.index(name)] = 1
    return mask


def _smooth_weights_mesh_laplacian(mesh: bpy.types.Mesh, W: np.ndarray, mask: np.ndarray, iters: int = 5, alpha: float = 0.45) -> np.ndarray:
    """Smooth vertex weights along mesh edges while respecting anatomical mask."""
    n = len(mesh.vertices)
    adj_u = []
    adj_v = []
    for e in mesh.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj_u.append(a)
        adj_v.append(b)
        adj_u.append(b)
        adj_v.append(a)
    u = np.array(adj_u, dtype=np.int32)
    v = np.array(adj_v, dtype=np.int32)
    deg = np.bincount(u, minlength=n).astype(np.float32)
    deg = np.maximum(deg, 1.0)[:, None]

    cur = W.copy()
    for _ in range(iters):
        acc = np.zeros_like(cur)
        np.add.at(acc, u, cur[v])
        avg = acc / deg
        cur = (1.0 - alpha) * cur + alpha * avg
        cur *= mask
        s = cur.sum(axis=1, keepdims=True)
        good = (s[:, 0] > 1e-6)
        cur[good] /= s[good]
    return cur


def _top_four(weights):
    indices = np.argsort(-weights, axis=1, kind="stable")[:, :4]
    result = np.zeros_like(weights)
    np.put_along_axis(result, indices, np.take_along_axis(weights, indices, axis=1), axis=1)
    return result / result.sum(axis=1, keepdims=True)


def _pack_weights(weights):
    """Largest-remainder rounding keeps every UNORM8 row at exactly 255."""
    joints = np.argsort(-weights, axis=1, kind="stable")[:, :4]
    scaled = np.take_along_axis(weights, joints, axis=1).astype(float)
    scaled *= 255 / scaled.sum(axis=1, keepdims=True)
    packed = np.floor(scaled).astype(np.uint8)
    order = np.argsort(packed - scaled, axis=1)
    remainder = 255 - packed.sum(axis=1)
    rows, ranks = np.nonzero(np.arange(4) < remainder[:, None])
    packed[rows, order[rows, ranks]] += 1
    assert np.all(packed.sum(axis=1) == 255)
    return joints.astype(np.uint8), packed


def bind_mesh_to_armature(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object, lm: dict):
    """Bind BodyLow to TroopRig with ARMATURE_AUTO + anatomical bleed cleanup + capsule fallback + DQ skinning."""
    bone_names = [b.name for b in arm_obj.data.bones]
    B_n = len(bone_names)
    verts = np.array([v.co[:] for v in mesh_obj.data.vertices], dtype=np.float64)
    V_n = len(verts)
    region_mask = _build_region_bone_mask(verts, lm, bone_names)

    # Try Blender Bone Heat (ARMATURE_AUTO) first
    mesh_obj.vertex_groups.clear()
    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    heat_ok = False
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
        # Extract weight matrix
        W = np.zeros((V_n, B_n), dtype=np.float32)
        vg_map = {vg.index: bone_names.index(vg.name) for vg in mesh_obj.vertex_groups if vg.name in bone_names}
        for vi, vert in enumerate(mesh_obj.data.vertices):
            for g in vert.groups:
                bi = vg_map.get(g.group)
                if bi is not None:
                    W[vi, bi] = g.weight
        coverage = float((W.sum(axis=1) > 0.05).mean())
        print(f"[skin] ARMATURE_AUTO coverage: {coverage * 100:.1f}%", flush=True)
        if coverage > 0.94:
            heat_ok = True
    except Exception as exc:
        print(f"[skin] ARMATURE_AUTO raised {exc}; using capsule+Laplacian solver", flush=True)
        W = np.zeros((V_n, B_n), dtype=np.float32)

    # Compute clean capsule-distance fallback weights (for fallback or unweighted verts)
    W_cap = np.zeros((V_n, B_n), dtype=np.float32)
    for bi, b in enumerate(arm_obj.data.bones):
        a = np.array(b.head_local[:], dtype=np.float64)
        c = np.array(b.tail_local[:], dtype=np.float64)
        d, _ = _point_to_segment_dist(verts, a, c)
        # Tighter radius on limbs, broader on torso/head
        rad = 0.065 if any(k in b.name for k in ("forearm", "hand", "shin", "foot")) else 0.085 if any(k in b.name for k in ("upper_arm", "thigh", "neck")) else 0.125
        W_cap[:, bi] = np.exp(-((d / rad) ** 2.4)) * region_mask[:, bi]

    W *= region_mask
    W_cap /= np.maximum(W_cap.sum(axis=1, keepdims=True), 1e-30)
    coverage = W.sum(axis=1, keepdims=True)
    W = np.where((coverage > 0.05) & heat_ok,
                 0.75 * W / np.maximum(coverage, 1e-6) + 0.25 * W_cap, W_cap)
    missing = W.sum(axis=1) < 1e-6
    W[missing] = region_mask[missing]
    W /= W.sum(axis=1, keepdims=True)

    def smooth(t):
        t = np.clip(t, 0, 1)
        return t * t * (3 - 2 * t)

    # Blend onto the pelvis before diffusion. Also anchor the ends of actual
    # cross-midline edges so even a coarse asymmetric triangle has a bridge.
    x, _, z = verts.T
    crotch = lm["crotch_z"]
    anchor = smooth((z - crotch + 0.16) / 0.19) * smooth((0.15 - abs(x)) / 0.138)
    anchor *= smooth((lm["hips"].z + 0.08 - z) / 0.07)
    edges = np.array([e.vertices[:] for e in mesh_obj.data.edges])
    bridge = edges[(x[edges].prod(axis=1) <= 0) & (z[edges].max(axis=1) < lm["hips"].z + 0.08)]
    anchor[bridge.ravel()] = 1
    hips = bone_names.index("hips")
    anchor *= region_mask[:, hips]
    W *= 1 - anchor[:, None]
    W[:, hips] += anchor
    W = _smooth_weights_mesh_laplacian(mesh_obj.data, W, region_mask, iters=9, alpha=0.42)
    # Keep the tread rigid during heel strike and toe-off.
    for side, sign in (("L", 1), ("R", -1)):
        sole = (x * sign > 0.012) & (z < 0.10)
        W[sole] = 0
        W[sole, bone_names.index("foot." + side)] = 1
    W = _top_four(W)

    # Write clean weights back into mesh vertex groups
    mesh_obj.vertex_groups.clear()
    vgs = [mesh_obj.vertex_groups.new(name=bn) for bn in bone_names]
    for bi, vg in enumerate(vgs):
        nz = np.flatnonzero(W[:, bi] > 0)
        for vi in nz:
            vg.add([int(vi)], float(W[vi, bi]), "REPLACE")

    # Ensure single Armature modifier with Dual Quaternion skinning (preserve volume!)
    mesh_obj.modifiers.clear()
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mod.use_deform_preserve_volume = True
    return W


# ==============================================================================
# STEP 4: ANALYTICAL 2-BONE IK POSE SOLVER
# ==============================================================================


def _solve_2bone_ik(root: Vector, target: Vector, L1: float, L2: float, pole_dir: Vector) -> tuple[Vector, Vector]:
    """Return (mid_joint, clamped_end) for a 2-bone chain from root -> mid -> end."""
    delta = target - root
    dist = delta.length
    min_d = abs(L1 - L2) + 0.015
    max_d = (L1 + L2) * 0.992
    if dist < 1e-6:
        dir_v = Vector((0, -1, 0))
        dist = min_d
    else:
        dir_v = delta / dist
    d = max(min_d, min(max_d, dist))
    end = root + dir_v * d

    cos_a = (L1 * L1 + d * d - L2 * L2) / (2.0 * L1 * d)
    cos_a = max(-1.0, min(1.0, cos_a))
    sin_a = sqrt(max(0.0, 1.0 - cos_a * cos_a))

    bend = pole_dir - dir_v * pole_dir.dot(dir_v)
    if bend.length < 1e-5:
        bend = dir_v.orthogonal()
    bend.normalize()

    mid = root + dir_v * (L1 * cos_a) + bend * (L1 * sin_a)
    return mid, end


def _set_bone_world_segment(arm_obj: bpy.types.Object, bone_name: str, head_pos: Vector, target_dir: Vector, roll_ref: Vector | None = None):
    """Orient a pose bone so its head is at head_pos and its Y axis points along target_dir with minimal twist."""
    pb = arm_obj.pose.bones[bone_name]
    db = arm_obj.data.bones[bone_name]

    rest_mat = db.matrix_local.to_3x3()
    rest_y = rest_mat.col[1].normalized()
    t_y = target_dir.normalized()

    q_swing = rest_y.rotation_difference(t_y)
    rot_mat = q_swing.to_matrix() @ rest_mat

    if roll_ref is not None:
        # Align local Z toward roll_ref without flipping
        cur_z = rot_mat.col[2]
        proj = roll_ref - t_y * roll_ref.dot(t_y)
        if proj.length > 1e-4:
            proj.normalize()
            cur_z_proj = (cur_z - t_y * cur_z.dot(t_y))
            if cur_z_proj.length > 1e-4:
                cur_z_proj.normalize()
                dot_val = max(-1.0, min(1.0, cur_z_proj.dot(proj)))
                ang = math.acos(dot_val)
                if cur_z_proj.cross(proj).dot(t_y) < 0:
                    ang = -ang
                # Clamp extreme twist so sleeves/thighs never candy-wrapper
                ang = max(-0.85, min(0.85, ang))
                rot_mat = Matrix.Rotation(ang, 3, t_y) @ rot_mat

    mat = rot_mat.to_4x4()
    mat.translation = head_pos
    pb.matrix = mat


def reset_pose(arm_obj: bpy.types.Object):
    for pb in arm_obj.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def soldier_to_blender(v: Vector) -> Vector:
    """Convert gen_infantry soldier-local (+X=right, +Y=forward, +Z=up) -> Blender (-X=right, -Y=forward, +Z=up)."""
    return Vector((-v.x, -v.y, v.z))


def pose_rig(arm_obj: bpy.types.Object, lm: dict, spec: dict):
    """Apply full-body FK spine/head + 2-bone IK legs & arms from a pose specification dict."""
    reset_pose(arm_obj)
    bones = arm_obj.data.bones

    def blen(name: str) -> float:
        return (bones[name].tail_local - bones[name].head_local).length

    # 1. Spine chain (hips -> spine -> chest -> neck -> head)
    pelvis_pos = Vector(spec["pelvis"])
    torso_pitch = float(spec.get("torso_pitch", 0.12))  # positive leans forward toward -Y!
    torso_yaw = float(spec.get("torso_yaw", 0.0))
    torso_roll = float(spec.get("torso_roll", 0.0))

    # Forward lean toward -Y is POSITIVE rotation around +X: Rx(+a) @ (0,0,1) = (0,-sin(a),cos(a))!
    R_torso = Euler((torso_pitch, torso_roll, torso_yaw), "XYZ").to_matrix()
    up_torso = R_torso @ Vector((0, 0, 1))
    fwd_torso = R_torso @ Vector((0, -1, 0))

    # Place hips, spine, chest smoothly along curved spine
    hips_head = pelvis_pos - up_torso * 0.04
    _set_bone_world_segment(arm_obj, "hips", hips_head, up_torso, -fwd_torso)
    bpy.context.view_layer.update()

    spine_head = arm_obj.pose.bones["hips"].tail.copy()
    R_spine = Euler((torso_pitch * 1.05, torso_roll, torso_yaw), "XYZ").to_matrix()
    up_spine = R_spine @ Vector((0, 0, 1))
    fwd_spine = R_spine @ Vector((0, -1, 0))
    _set_bone_world_segment(arm_obj, "spine", spine_head, up_spine, -fwd_spine)
    bpy.context.view_layer.update()

    chest_head = arm_obj.pose.bones["spine"].tail.copy()
    _set_bone_world_segment(arm_obj, "chest", chest_head, up_spine, -fwd_spine)
    bpy.context.view_layer.update()

    # Neck & head look straight forward/slightly pitched regardless of torso lean
    head_pitch = float(spec.get("head_pitch", 0.0))  # + pitches chin down toward -Y, - pitches chin up
    head_yaw = float(spec.get("head_yaw", 0.0))
    R_head = Euler((head_pitch, 0.0, head_yaw), "XYZ").to_matrix()
    up_head = R_head @ Vector((0, 0, 1))
    fwd_head = R_head @ Vector((0, -1, 0))
    neck_dir = (up_spine * 0.35 + up_head * 0.65).normalized()

    neck_head = arm_obj.pose.bones["chest"].tail.copy()
    _set_bone_world_segment(arm_obj, "neck", neck_head, neck_dir, -fwd_head)
    bpy.context.view_layer.update()

    head_base = arm_obj.pose.bones["neck"].tail.copy()
    _set_bone_world_segment(arm_obj, "head", head_base, up_head, -fwd_head)
    bpy.context.view_layer.update()

    # 2. Legs (2-bone IK from posed hip socket -> ankle target, with knee pole)
    for tag, s in (("L", 1.0), ("R", -1.0)):
        hip_local_off = bones[f"thigh.{tag}"].head_local - bones["hips"].head_local
        hip_w = arm_obj.pose.bones["hips"].matrix @ hip_local_off
        # Wait: bone.matrix transforms bone-local to armature space; easier: use R_torso directly
        hip_rest_off = lm[f"hip.{tag}"] - lm["hips"]
        hip_w = pelvis_pos + (R_torso @ hip_rest_off)

        ankle_tgt = Vector(spec[f"ankle.{tag}"])
        knee_pole = Vector(spec.get(f"knee_pole.{tag}", (s * 0.12, -1.0, 0.15)))
        L_thigh = blen(f"thigh.{tag}")
        L_shin = blen(f"shin.{tag}")
        knee_w, ankle_w = _solve_2bone_ik(hip_w, ankle_tgt, L_thigh, L_shin, knee_pole)

        _set_bone_world_segment(arm_obj, f"thigh.{tag}", hip_w, knee_w - hip_w, -knee_pole)
        bpy.context.view_layer.update()
        _set_bone_world_segment(arm_obj, f"shin.{tag}", knee_w, ankle_w - knee_w, -knee_pole)
        bpy.context.view_layer.update()

        # Foot orientation relative to rest flat boot (ZERO unwanted roll/twist from shin IK!)
        foot_mode = spec.get(f"foot_mode.{tag}", "flat")
        foot_yaw = float(spec.get(f"foot_yaw.{tag}", s * 0.12))
        db_foot = bones[f"foot.{tag}"]
        rest_foot_rot = db_foot.matrix_local.to_3x3()
        if foot_mode == "flat":
            # Keep sole 100% horizontal on Z=0, pure yaw around world +Z!
            R_foot = Matrix.Rotation(foot_yaw, 3, "Z") @ rest_foot_rot
        elif foot_mode == "kneel_toe":
            # Rear kneeling foot: pitch heel straight up (+X rotation lifts -Y toe? Wait: Rx(-a) lifts +Y heel and plants -Y toe!)
            # Let's check: rest foot goes from ankle (+Y) to toe (-Y). Rotating by Rx(+a) moves -Y toe DOWN (-Z) and +Y heel UP (+Z)!
            R_foot = Matrix.Rotation(foot_yaw, 3, "Z") @ Matrix.Rotation(1.12, 3, "X") @ rest_foot_rot
        elif foot_mode == "pushoff":
            R_foot = Matrix.Rotation(foot_yaw, 3, "Z") @ Matrix.Rotation(0.68, 3, "X") @ rest_foot_rot
        elif foot_mode == "prone":
            # Prone splayed boot: pitch flat along +Y and splay toes slightly outward
            R_foot = Matrix.Rotation(foot_yaw, 3, "Z") @ Matrix.Rotation(1.22, 3, "X") @ Matrix.Rotation(s * 0.42, 3, "Y") @ rest_foot_rot
        else:
            R_foot = Matrix.Rotation(foot_yaw, 3, "Z") @ rest_foot_rot
        m_foot = R_foot.to_4x4()
        m_foot.translation = ankle_w
        arm_obj.pose.bones[f"foot.{tag}"].matrix = m_foot
        bpy.context.view_layer.update()

    # 3. Arms (clavicle subtle lift -> 2-bone IK shoulder -> wrist target -> hand)
    for tag, s in (("L", 1.0), ("R", -1.0)):
        # Compute clavicle root & shoulder world position from posed chest
        clav_rest_off = lm[f"clav.{tag}"] - lm["chest"]
        sh_rest_off = lm[f"shoulder.{tag}"] - lm["chest"]
        clav_w = chest_head + (R_spine @ clav_rest_off)
        sh_w = chest_head + (R_spine @ sh_rest_off)

        # Pull shoulder very slightly toward hand target for natural reach
        hand_tgt = Vector(spec[f"hand.{tag}"])
        to_hand = hand_tgt - sh_w
        sh_shift = to_hand.normalized() * min(0.025, max(0.0, to_hand.length - 0.35) * 0.12)
        sh_w_adj = sh_w + sh_shift
        _set_bone_world_segment(arm_obj, f"clavicle.{tag}", clav_w, sh_w_adj - clav_w, up_spine)
        bpy.context.view_layer.update()

        sh_actual = arm_obj.pose.bones[f"clavicle.{tag}"].tail.copy()
        L_upper = blen(f"upper_arm.{tag}")
        L_fore = blen(f"forearm.{tag}")
        L_hand = blen(f"hand.{tag}")

        # Hand target is palm center; wrist is ~0.48 * L_hand back toward elbow
        elbow_pole = Vector(spec.get(f"elbow_pole.{tag}", (s * 0.65, 0.25, -1.0)))
        # First estimate elbow using palm, then back off wrist slightly
        elbow_est, _ = _solve_2bone_ik(sh_actual, hand_tgt, L_upper, L_fore + L_hand * 0.42, elbow_pole)
        wrist_dir = (hand_tgt - elbow_est).normalized()
        wrist_tgt = hand_tgt - wrist_dir * (L_hand * 0.45)

        if f"elbow_fixed.{tag}" in spec:
            # Prone grounded elbow override
            elbow_w = Vector(spec[f"elbow_fixed.{tag}"])
            # Clamp upper arm length gently
            u_vec = elbow_w - sh_actual
            if u_vec.length > L_upper * 1.08:
                elbow_w = sh_actual + u_vec.normalized() * (L_upper * 1.08)
            f_vec = wrist_tgt - elbow_w
            wrist_w = elbow_w + f_vec.normalized() * min(L_fore * 1.04, max(0.10, f_vec.length))
        else:
            elbow_w, wrist_w = _solve_2bone_ik(sh_actual, wrist_tgt, L_upper, L_fore, elbow_pole)

        _set_bone_world_segment(arm_obj, f"upper_arm.{tag}", sh_actual, elbow_w - sh_actual, -elbow_pole)
        bpy.context.view_layer.update()
        _set_bone_world_segment(arm_obj, f"forearm.{tag}", elbow_w, wrist_w - elbow_w, -elbow_pole)
        bpy.context.view_layer.update()

        hand_dir = (hand_tgt - wrist_w)
        if hand_dir.length < 1e-4:
            hand_dir = (wrist_w - elbow_w)
        # Keep natural forearm->hand alignment without arbitrary Z-roll twist (prevents flat/flipper hands!)
        _set_bone_world_segment(arm_obj, f"hand.{tag}", wrist_w, hand_dir.normalized(), None)
        bpy.context.view_layer.update()


def bake_posed_body_mesh(body_obj: bpy.types.Object, arm_obj: bpy.types.Object, name: str) -> bpy.types.Object:
    """Evaluate deformed posed sculpted mesh into a standalone static mesh object."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = body_obj.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(eval_obj, preserve_all_data_layers=True, depsgraph=depsgraph)
    mesh.name = name
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    # Add white Dye vertex color attribute so standalone & field combine cleanly
    if "Dye" not in mesh.color_attributes:
        col = mesh.color_attributes.new(name="Dye", type="BYTE_COLOR", domain="CORNER")
        rgba = np.ones((len(mesh.loops), 4), dtype=np.float32)
        col.data.foreach_set("color", rgba.ravel())
        mesh.color_attributes.active_color = col
    return obj


# ==============================================================================
# STEP 5: POSE SPECIFICATIONS & HARD-SURFACE HARDWARE BUILDERS
# ==============================================================================


def _build_hardware_surface(builder_fn, soldier_space: bool = True, origin=(0.0, 0.0, 0.0), yaw: float = 0.0, name: str = "Hardware") -> bpy.types.Object | None:
    """Run a gen_infantry / gen_units_extra hardware builder and return its Blender object."""
    inf.B = Surface()
    builder_fn()
    if len(inf.B.bm.verts) == 0:
        inf.B.bm.free()
        return None
    # 'Point' activates soldier=True transform (-x, -y, z) in gen_infantry.Surface.finish
    finish_name = "Point" if soldier_space else name
    obj = inf.B.finish(finish_name, origin, yaw)
    obj.name = name
    obj.data.name = name
    return obj


def _pose_spec_and_hardware(pose: str, variant_i: int, east: bool) -> tuple[dict, list[tuple]]:
    """Return (pose_spec_dict_in_Blender_coords, list_of_(builder_fn, is_weapon_flag)).

    Every coordinate in spec is in Blender soldier space (-X=right, -Y=forward, +Z=up),
    matching gen_infantry.py & worldModels.js runtime anchors!
    """
    hw_builders = []

    if pose == "standing":
        pelvis_z = (0.885, 0.875, 0.882)[variant_i]
        lean = (0.10, 0.13, 0.14)[variant_i]
        step = -1.0 if variant_i != 1 else 1.0
        # Match prepareMarch ankle/knee layout & seat rifle buttstock naturally into right shoulder pocket
        body_s = Frame(V((0, 0, pelvis_z))).pitch(-lean)
        sh_s = body_s(0, 0, 0.49)
        low_ready = (variant_i == 1)
        if low_ready:
            gun = Frame(sh_s + V((0.155, 0.015, -0.045))).yaw(-0.26).pitch(-0.24)
        else:
            gun = Frame(sh_s + V((0.155, 0.015, -0.038))).yaw(-0.22).pitch(0.015 if variant_i != 2 else 0.03)
        hand_L_s = gun.at(0.0, 0.485, -0.042).p
        hand_R_s = gun.at(0.005, 0.274, -0.078).p
        hw_builders.append((lambda g=gun: inf.rifle(g), True))

        spec = {
            "pelvis": (0.0, 0.0, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.01,
            "head_yaw": -0.08,
            "ankle.L": (0.175, -0.155 * (-step), 0.100),
            "ankle.R": (-0.175, -0.155 * step, 0.100),
            "knee_pole.L": (0.12, -1.0, 0.05),
            "knee_pole.R": (-0.12, -1.0, 0.05),
            "foot_mode.L": "flat",
            "foot_mode.R": "flat",
            "foot_yaw.L": 0.14,
            "foot_yaw.R": -0.16,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.22, 0.45, -1.0),
            "elbow_pole.R": (-0.52, 0.52, -1.0),
        }
        return spec, hw_builders

    if pose in ("crouched", "crew"):
        pelvis_z = (0.445, 0.435, 0.440)[variant_i]
        lean = (0.20, 0.24, 0.19)[variant_i]
        body_s = Frame(V((0, 0, pelvis_z))).pitch(-lean)
        sh_s = body_s(0, 0, 0.49)
        gun = Frame(sh_s + V((0.155, 0.015, -0.036))).yaw(-0.22).pitch(0.015)
        hand_L_s = gun.at(0.0, 0.485, -0.042).p
        hand_R_s = gun.at(0.005, 0.274, -0.078).p
        if pose == "crouched":
            hw_builders.append((lambda g=gun: inf.rifle(g), True))
        else:
            hand_L_s = V((-0.11, 0.44, pelvis_z + 0.38))
            hand_R_s = V((0.13, 0.38, pelvis_z + 0.36))

        spec = {
            "pelvis": (0.0, 0.03, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.02,
            "head_yaw": -0.07,
            "ankle.L": (0.195 + 0.015 * variant_i, -0.34 - 0.02 * variant_i, 0.100),
            "ankle.R": (-0.215, 0.33, 0.160),
            "knee_pole.L": (0.16, -1.0, 0.45),
            "knee_pole.R": (-0.20, -0.65, -1.0),
            "foot_mode.L": "flat",
            "foot_mode.R": "kneel_toe",
            "foot_yaw.L": 0.12,
            "foot_yaw.R": -0.08,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.22, 0.42, -1.0),
            "elbow_pole.R": (-0.52, 0.50, -1.0),
        }
        return spec, hw_builders

    if pose == "prone":
        mid_shift = 0.2192 if east else 0.2097
        gun = Frame(V((0.135, 0.475 - mid_shift, 0.270))).yaw(-0.11).pitch(0.012)
        hand_L_s = gun.at(0.0, 0.515, -0.038).p
        hand_R_s = gun.at(0.005, 0.274, -0.078).p
        hw_builders.append((lambda g=gun: inf.rifle(g), True))

        spec = {
            "pelvis": (0.0, mid_shift, 0.145),
            "torso_pitch": 1.32,
            "head_pitch": -0.06,
            "head_yaw": -0.04,
            "ankle.L": (0.28 + 0.025 * variant_i, mid_shift + 0.78, 0.085),
            "ankle.R": (-(0.28 + 0.025 * variant_i), mid_shift + 0.78, 0.085),
            "knee_pole.L": (0.70, 0.0, -0.30),
            "knee_pole.R": (-0.70, 0.0, -0.30),
            "foot_mode.L": "prone",
            "foot_mode.R": "prone",
            "foot_yaw.L": 0.22,
            "foot_yaw.R": -0.22,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_fixed.L": (0.25, -(0.62 - mid_shift), 0.075),
            "elbow_fixed.R": (-0.25, -(0.48 - mid_shift), 0.075),
            "elbow_pole.L": (0.85, 0.0, -0.60),
            "elbow_pole.R": (-0.85, 0.0, -0.60),
        }
        return spec, hw_builders

    if pose == "sprint":
        pelvis_z = (0.835, 0.845, 0.820)[variant_i]
        lean = (0.34, 0.30, 0.38)[variant_i]
        body_s = Frame(V((0, 0, pelvis_z))).pitch(-lean)
        sh_s = body_s(0, 0, 0.48)
        gun = Frame(sh_s + V((0.20, 0.16, -0.17))).yaw(-0.88).pitch(0.36 + 0.04 * variant_i)
        hand_L_s = gun.at(0.0, 0.48, -0.040).p
        hand_R_s = gun.at(0.005, 0.274, -0.078).p
        hw_builders.append((lambda g=gun: inf.rifle(g), True))

        lead_L = (variant_i == 1)
        if lead_L:
            ank_L = (0.155, -0.24, 0.100)
            ank_R = (-0.155, 0.40, 0.22)
            fm_L, fm_R = "flat", "pushoff"
        else:
            ank_L = (0.155, 0.38, 0.21)
            ank_R = (-0.155, -0.23, 0.100)
            fm_L, fm_R = "pushoff", "flat"

        spec = {
            "pelvis": (0.0, 0.0, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.06,
            "head_yaw": 0.0,
            "ankle.L": ank_L,
            "ankle.R": ank_R,
            "knee_pole.L": (0.08, -1.0, 0.25),
            "knee_pole.R": (-0.08, -1.0, 0.25),
            "foot_mode.L": fm_L,
            "foot_mode.R": fm_R,
            "foot_yaw.L": 0.06,
            "foot_yaw.R": -0.06,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.45, 0.45, -1.0),
            "elbow_pole.R": (-0.45, 0.45, -1.0),
        }
        return spec, hw_builders

    if pose == "atgm_gunner":
        pelvis_z = 0.445
        lean = 0.21
        hand_L_s = inf.control(-1).at(-0.040, 0, 0).p
        hand_R_s = inf.control(1).at(0.040, 0, 0).p
        hw_builders.append((inf.launcher, False))
        spec = {
            "pelvis": (0.0, 0.03, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.02,
            "head_yaw": 0.0,
            "ankle.L": (0.20, -0.34, 0.100),
            "ankle.R": (-0.215, 0.33, 0.160),
            "knee_pole.L": (0.16, -1.0, 0.45),
            "knee_pole.R": (-0.20, -0.65, -1.0),
            "foot_mode.L": "flat",
            "foot_mode.R": "kneel_toe",
            "foot_yaw.L": 0.12,
            "foot_yaw.R": -0.08,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.50, 0.35, -0.90),
            "elbow_pole.R": (-0.50, 0.35, -0.90),
        }
        return spec, hw_builders

    if pose == "atgm_loader":
        pelvis_z = 0.440
        lean = 0.22
        spare = Frame(V((-0.025, 0.415, 0.775))).yaw(1.45).pitch(0.18)
        sling = Frame(V((0.248, -0.159, 0.995))).yaw(0.32).pitch(-1.275)
        # Cradling palms squarely under the canister barrel (radius=0.082)
        hand_L_s = spare.at(0.018, -0.23, -0.095).p
        hand_R_s = spare.at(0.018, 0.23, -0.095).p

        def _loader_hw():
            inf.canister(spare, True)
            inf.rifle(sling)

        hw_builders.append((_loader_hw, False))
        spec = {
            "pelvis": (0.0, 0.03, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.04,
            "head_yaw": 0.0,
            "ankle.L": (0.21, -0.33, 0.100),
            "ankle.R": (-0.215, 0.33, 0.160),
            "knee_pole.L": (0.16, -1.0, 0.45),
            "knee_pole.R": (-0.20, -0.65, -1.0),
            "foot_mode.L": "flat",
            "foot_mode.R": "kneel_toe",
            "foot_yaw.L": 0.12,
            "foot_yaw.R": -0.08,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.45, 0.40, -1.0),
            "elbow_pole.R": (-0.45, 0.40, -1.0),
        }
        return spec, hw_builders

    if pose == "officer":
        # Exact same standing height as rifleman (~1.77m); right hand raises binoculars to eye level,
        # left hand grips left edge of chest ATAK tablet cleanly!
        pelvis_z = 0.885
        lean = 0.09
        body_s = Frame(V((0, 0, pelvis_z))).pitch(-lean)
        tablet = body_s.at(0.0, 0.245, 0.355).pitch(-0.54)
        bino = Frame(V((0.045, 0.245, 1.535))).yaw(-0.08).pitch(0.06)
        hand_L_s = tablet(-0.122, -0.015, -0.005)
        hand_R_s = bino.at(0.068, -0.010, -0.015).p

        def _officer_hw():
            inf.panel(body_s.at(0, 0.175, 0.370), (0.22, 0.045, 0.10), "black")
            inf.tube(tablet(-0.12, -0.074, 0), tablet(0.12, -0.074, 0), 0.015, "edge", 8)
            ue.rugged(tablet, 0.22, 0.152)
            ue.binoculars(bino)

        hw_builders.append((_officer_hw, False))
        spec = {
            "pelvis": (0.0, 0.0, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.02,
            "head_yaw": 0.08,
            "ankle.L": (0.175, -0.135, 0.100),
            "ankle.R": (-0.175, 0.135, 0.100),
            "knee_pole.L": (0.12, -1.0, 0.05),
            "knee_pole.R": (-0.12, -1.0, 0.05),
            "foot_mode.L": "flat",
            "foot_mode.R": "flat",
            "foot_yaw.L": 0.14,
            "foot_yaw.R": -0.16,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.55, 0.35, -1.0),
            "elbow_pole.R": (-0.55, 0.20, -1.0),
        }
        return spec, hw_builders

    if pose == "operator":
        pelvis_z = 0.445
        lean = 0.22
        body_s = Frame(V((0, 0, pelvis_z))).pitch(-lean)
        gcs = Frame(V((-0.010, 0.41, 0.82))).pitch(0.68)
        hand_L_s = gcs.at(-0.165, -0.015, 0.0).p
        hand_R_s = gcs.at(0.165, -0.015, 0.0).p

        def _operator_hw():
            ue.rugged(gcs, 0.31, 0.188)
            inf.loft(gcs, [(-0.042, 0.098, 0.052), (-0.029, 0.127, 0.069), (-0.007, 0.144, 0.082)], "case", bevel=0.41)
            for s in (-1, 1):
                inf.loft(gcs.at(s * 0.167, 0).pitch(-pi / 2), [(-0.10, 0.019, 0.024), (-0.06, 0.028, 0.031), (0.025, 0.034, 0.032), (0.065, 0.026, 0.025)], "rubber", 8)
                inf.tube(gcs(s * 0.115, 0.082, 0), gcs(s * 0.115, 0.082, 0) + V((s * 0.04, 0.045, 0.19)), 0.008, "black", 6, end=0.005)
                inf.tube(gcs(s * 0.142, 0.02, 0.015), gcs(s * 0.142, 0.02, 0.052), 0.012, "black", 6)
            base = body_s(0.07, -0.22, 0.54)
            inf.tube(base, base + Z * 0.55 + V((0.05, -0.04, 0)), 0.006, "black", 6, end=0.003)
            gun = body_s.at(-0.24, -0.30, 0.54).yaw(pi / 2).pitch(-0.76)
            ue.carbine(gun)

        hw_builders.append((_operator_hw, False))
        spec = {
            "pelvis": (0.0, 0.03, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": 0.30,
            "head_yaw": 0.0,
            "ankle.L": (0.20, -0.34, 0.100),
            "ankle.R": (-0.215, 0.33, 0.160),
            "knee_pole.L": (0.16, -1.0, 0.45),
            "knee_pole.R": (-0.20, -0.65, -1.0),
            "foot_mode.L": "flat",
            "foot_mode.R": "kneel_toe",
            "foot_yaw.L": 0.12,
            "foot_yaw.R": -0.08,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.45, 0.40, -0.95),
            "elbow_pole.R": (-0.45, 0.40, -0.95),
        }
        return spec, hw_builders

    if pose == "breach":
        pelvis_z = 0.445
        lean = 0.20
        # Seat thermobaric tube directly onto right shoulder pocket (~9cm lower than procedural body_s(0.609))
        body_launch = Frame(V((0, 0, pelvis_z - 0.105))).pitch(-lean)
        w = Frame(body_launch(0.235, 0.029, 0.609)).pitch(0.018)
        # Exact foregrip (left hand) & trigger pistol-grip (right hand) on the launcher underside!
        hand_L_s = w.at(-0.055, 0.374, -0.095).p
        hand_R_s = w.at(0.006, 0.196, -0.145).p
        hw_builders.append((lambda b=body_launch: ue.thermobaric(b), False))
        spec = {
            "pelvis": (0.0, 0.03, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.03,
            "head_yaw": -0.05,
            "ankle.L": (0.20, -0.34, 0.100),
            "ankle.R": (-0.215, 0.33, 0.160),
            "knee_pole.L": (0.16, -1.0, 0.45),
            "knee_pole.R": (-0.20, -0.65, -1.0),
            "foot_mode.L": "flat",
            "foot_mode.R": "kneel_toe",
            "foot_yaw.L": 0.12,
            "foot_yaw.R": -0.08,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.30, 0.35, -1.0),
            "elbow_pole.R": (-0.45, 0.35, -1.0),
        }
        return spec, hw_builders

    if pose in ("assault_l", "assault_r"):
        idx = 1 if pose == "assault_l" else 2
        pelvis_z = 0.875 if idx == 1 else 0.885
        lean = 0.18
        body_s = Frame(V((0, 0, pelvis_z))).pitch(-lean)
        gun = Frame(body_s(0.155, 0.035, 0.465)).yaw(-0.22).pitch(-0.10 if idx == 1 else 0.015)
        hand_L_s = gun.at(0.0, 0.450, -0.042).p
        hand_R_s = gun.at(0.005, 0.240, -0.078).p
        hw_builders.append((lambda g=gun: ue.carbine(g), True))
        step = 1.0 if idx == 1 else -1.0
        spec = {
            "pelvis": (0.0, 0.0, pelvis_z),
            "torso_pitch": lean,
            "head_pitch": -0.03,
            "head_yaw": -0.07,
            "ankle.L": (0.175, -0.155 * (-step), 0.100),
            "ankle.R": (-0.175, -0.155 * step, 0.100),
            "knee_pole.L": (0.12, -1.0, 0.05),
            "knee_pole.R": (-0.12, -1.0, 0.05),
            "foot_mode.L": "flat",
            "foot_mode.R": "flat",
            "foot_yaw.L": 0.14,
            "foot_yaw.R": -0.16,
            "hand.L": soldier_to_blender(hand_L_s),
            "hand.R": soldier_to_blender(hand_R_s),
            "elbow_pole.L": (0.22, 0.45, -1.0),
            "elbow_pole.R": (-0.52, 0.52, -1.0),
        }
        return spec, hw_builders

    raise ValueError(f"Unknown pose {pose}")


def create_posed_soldier_parts(
    body_template: bpy.types.Object,
    arm_obj: bpy.types.Object,
    lm: dict,
    pose: str,
    variant_i: int,
    east: bool,
) -> tuple[bpy.types.Object, bpy.types.Object | None, dict]:
    """Pose sculpted body + generate crisp hard-surface weapons/equipment, grounded at Z=0.

    Returns (body_mesh_obj, hw_mesh_obj_or_None, metadata_dict).
    """
    spec, hw_builders = _pose_spec_and_hardware(pose, variant_i, east)
    pose_rig(arm_obj, lm, spec)

    body_obj = bake_posed_body_mesh(body_template, arm_obj, f"Body_{pose}_{variant_i}")

    # Prone subtle vertical settle (keep boots/chest cleanly grounded)
    if pose == "prone":
        for v in body_obj.data.vertices:
            if v.co.z < 0.015:
                v.co.z = 0.015 * math.exp((v.co.z - 0.015) / 0.015)
        body_obj.data.update()

    # Build hard-surface weapons/gear
    hw_objs = []
    for idx, (fn, _is_weap) in enumerate(hw_builders):
        ho = _build_hardware_surface(fn, soldier_space=True, name=f"HW_{pose}_{idx}")
        if ho is not None:
            hw_objs.append(ho)

    hw_obj = None
    if len(hw_objs) == 1:
        hw_obj = hw_objs[0]
    elif len(hw_objs) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in hw_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = hw_objs[0]
        bpy.ops.object.join()
        hw_obj = bpy.context.view_layer.objects.active

    # Ground combined soldier + hardware to exact Z = 0.0000
    min_z = min(v.co.z for v in body_obj.data.vertices)
    if hw_obj is not None and pose == "atgm_gunner":
        min_z = min(min_z, min(v.co.z for v in hw_obj.data.vertices))

    if abs(min_z) > 1e-7:
        dz = -min_z
        for v in body_obj.data.vertices:
            v.co.z += dz
        body_obj.data.update()
        if hw_obj is not None:
            for v in hw_obj.data.vertices:
                v.co.z += dz
            hw_obj.data.update()

    # Prone vertical scale 0.92 if slightly over 0.53m so maxY matches single_prone ~0.49m
    if pose == "prone":
        max_z = max(v.co.z for v in body_obj.data.vertices)
        if hw_obj is not None:
            max_z = max(max_z, max(v.co.z for v in hw_obj.data.vertices))
        if max_z > 0.525:
            sz = 0.495 / max_z
            for v in body_obj.data.vertices:
                v.co.z *= sz
            body_obj.data.update()
            if hw_obj is not None:
                for v in hw_obj.data.vertices:
                    v.co.z *= sz
                hw_obj.data.update()

    # Record posed head & chest transforms for recon/heavy bolt-on kit
    head_pb = arm_obj.pose.bones["head"]
    chest_pb = arm_obj.pose.bones["chest"]
    hips_pb = arm_obj.pose.bones["hips"]
    meta = {
        "head_pos": head_pb.head.copy() + Vector((0, 0, -min_z)),
        "head_mat": head_pb.matrix.to_3x3().copy(),
        "chest_pos": chest_pb.head.copy() + Vector((0, 0, -min_z)),
        "hips_pos": hips_pb.head.copy() + Vector((0, 0, -min_z)),
        "hips_mat": hips_pb.matrix.to_3x3().copy(),
    }
    return body_obj, hw_obj, meta


def join_objects_as(objs: list[bpy.types.Object], name: str, origin=(0.0, 0.0, 0.0), yaw: float = 0.0) -> bpy.types.Object:
    """Join body + hardware into one named object, optionally transforming into formation placement."""
    objs = [o for o in objs if o is not None]
    assert objs, f"No objects to join for {name}"
    if len(objs) == 1:
        ob = objs[0]
    else:
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active

    if origin != (0.0, 0.0, 0.0) or abs(yaw) > 1e-7:
        # Match gen_infantry.Surface.finish formation transform:
        # In gen_infantry: x_b = origin_x + cos(yaw)*(-x_s) + sin(yaw)*(y_s)
        #                  y_b = -(origin_y + cos(yaw)*(y_s) - sin(yaw)*(-x_s))
        # Since our ob already has x = -x_s, y = -y_s:
        #   x_new = origin[0] + cos(yaw)*x - sin(yaw)*y
        #   y_new = -origin[1] + cos(yaw)*y + sin(yaw)*x
        ox, oy, oz = origin
        cy, sy = cos(yaw), sin(yaw)
        for v in ob.data.vertices:
            x, y, z = v.co.x, v.co.y, v.co.z
            v.co = (ox + cy * x - sy * y, -oy + cy * y + sy * x, max(0.0, z + oz) if abs(z) < 1e-6 else z + oz)
        ob.data.update()

    ob.data.validate(verbose=False)
    ob.name = name
    ob.data.name = name
    return ob


def export_standalone_glb(objs: list[bpy.types.Object], out_path: Path):
    """Export selected objects cleanly to GLB with embedded JPEG textures and exact tangents/normals."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    res = bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_animations=False,
        export_image_format="JPEG",
        export_image_quality=86,
        export_vertex_color="ACTIVE",
    )
    if res != {"FINISHED"}:
        raise RuntimeError(f"glTF export failed for {out_path}")
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[export] {out_path.name} ({size_mb:.2f} MiB)", flush=True)
    assert out_path.stat().st_size < 9.5 * 1024 * 1024, f"{out_path.name} exceeds 9.5 MiB!"


# ==============================================================================
# STEP 6: SINGLE-DRAW-CALL 16-ROLE field_{orelia,severia}.glb PACKER
# ==============================================================================


def _build_field_atlas(
    base_pil: Image.Image,
    norm_pil: Image.Image,
    orm_pil: Image.Image,
    east: bool,
) -> tuple[bytes, bytes, bytes]:
    """Composite 1024x1024 JPEG BaseColor, Normal, ORM atlas for field_{faction}.glb."""
    faction_title = "Severia" if east else "Orelia"

    def get_hw_tile(mat_key: str, chan: str) -> np.ndarray:
        mat = M[mat_key]
        # Find image matching suffix
        for node in mat.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image is not None:
                if node.image.name.startswith(mat_key + "_" + chan) or f"_{chan}." in node.image.name:
                    return image_to_numpy_rgb(node.image)
        raise KeyError(f"Missing texture {mat_key}_{chan}")

    out_bytes = []
    for chan, body_img, default_fill, quality in (
        ("BaseColor", base_pil, (255, 255, 255), 89),
        ("Normal", norm_pil, (128, 128, 255), 88),
        ("ORM", orm_pil, (255, 200, 6), 80),
    ):
        canvas = np.full((ATLAS_SIZE, ATLAS_SIZE, 3), default_fill, dtype=np.uint8)
        # Top region: sculpted soldier body (1024 x BODY_STRIP_H)
        body_resized = np.asarray(body_img.resize((ATLAS_SIZE, BODY_STRIP_H), Image.Resampling.LANCZOS))
        canvas[:BODY_STRIP_H, :ATLAS_SIZE] = body_resized
        # Extend bottom edge 8px downward for clean mip padding
        canvas[BODY_STRIP_H : BODY_STRIP_H + 8, :] = body_resized[-1:, :]

        # Bottom strip tiles: steel, PALS vest, Sackcloth burlap
        for key, mat_name in (
            ("steel", "Parkerized steel"),
            ("vest", f"{faction_title} PALS"),
            ("burlap", "Sackcloth"),
        ):
            x0, y0, x1, y1 = HW_ISLANDS[key]
            tw, th = x1 - x0, y1 - y0
            tile_np = get_hw_tile(mat_name, chan)
            tile_sm = np.asarray(Image.fromarray(tile_np).resize((tw, th), Image.Resampling.LANCZOS))
            # Pad 4px around tile
            canvas[y0:y1, x0:x1] = tile_sm
            canvas[max(0, y0 - 3) : y0, x0:x1] = tile_sm[:1, :]
            canvas[y1 : min(ATLAS_SIZE, y1 + 3), x0:x1] = tile_sm[-1:, :]

        # Constant finish patches for vertex-colored hardware
        if chan == "ORM":
            for fkey, orm_rgb in (
                ("matte", (255, 188, 0)),
                ("metal", (255, 108, 150)),
                ("glass", (255, 44, 88)),
            ):
                x0, y0, x1, y1 = HW_ISLANDS[fkey]
                canvas[y0 - 4 : y1 + 4, x0 - 4 : x1 + 4] = orm_rgb

        buf = io.BytesIO()
        Image.fromarray(canvas, "RGB").save(buf, "JPEG", quality=quality, subsampling=0, optimize=True)
        raw_jpg = buf.getvalue()
        assert raw_jpg[:3] == b"\xff\xd8\xff" and raw_jpg[-2:] == b"\xff\xd9"
        out_bytes.append(raw_jpg)

    return out_bytes[0], out_bytes[1], out_bytes[2]


def _extract_mesh_arrays_gltf(
    obj: bpy.types.Object,
    is_body: bool,
    kit: str = "line",
    east: bool = False,
    waist_z: float = 0.90,
    pose: str = "standing",
    source_vertices: list | None = None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Extract glTF Y-up (pos, norm, color_rgb_lin, uv_gltf, indices) mapped into the shared field atlas."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.normal_update()
    tmp_mesh = bpy.data.meshes.new("_tmp_extract")
    bm.to_mesh(tmp_mesh)
    bm.free()
    for p in tmp_mesh.polygons:
        p.use_smooth = True
    tmp_mesh.update()

    n_loops = len(tmp_mesh.loops)
    n_verts = len(tmp_mesh.vertices)
    if n_loops == 0:
        bpy.data.meshes.remove(tmp_mesh)
        return (
            np.zeros((0, 3), np.float32),
            np.zeros((0, 3), np.float32),
            np.ones((0, 3), np.float32),
            np.zeros((0, 2), np.float32),
            np.zeros((0,), np.uint32),
        )

    v_co = np.empty(n_verts * 3, np.float32)
    tmp_mesh.vertices.foreach_get("co", v_co)
    v_co = v_co.reshape((n_verts, 3))

    loop_vi = np.empty(n_loops, np.int32)
    tmp_mesh.loops.foreach_get("vertex_index", loop_vi)

    # Corner normals (respects hard edges on weapons & smooth on sculpted body)
    c_norm = np.empty(n_loops * 3, np.float32)
    tmp_mesh.corner_normals.foreach_get("vector", c_norm)
    c_norm = c_norm.reshape((n_loops, 3))

    uv_layer = tmp_mesh.uv_layers.active
    c_uv = np.empty(n_loops * 2, np.float32)
    if uv_layer is not None:
        uv_layer.data.foreach_get("uv", c_uv)
    else:
        c_uv[:] = 0.5
    c_uv = c_uv.reshape((n_loops, 2))

    # Vertex colors (Dye)
    if "Dye" in tmp_mesh.color_attributes:
        c_col = np.empty(n_loops * 4, np.float32)
        tmp_mesh.color_attributes["Dye"].data.foreach_get("color", c_col)
        c_col = c_col.reshape((n_loops, 4))[:, :3]
    else:
        c_col = np.ones((n_loops, 3), np.float32)

    # Build triangle index array from polygons
    n_polys = len(tmp_mesh.polygons)
    poly_loop_starts = np.empty(n_polys, np.int32)
    tmp_mesh.polygons.foreach_get("loop_start", poly_loop_starts)
    poly_mat_idx = np.empty(n_polys, np.int32)
    tmp_mesh.polygons.foreach_get("material_index", poly_mat_idx)

    # Keep only valid triangles (skip Rotor sweep translucent discs in field atlas)
    mats = list(obj.data.materials)
    keep_poly = np.ones(n_polys, dtype=bool)
    for pi_idx, mi in enumerate(poly_mat_idx):
        if mi < len(mats) and mats[mi] is not None and mats[mi].name.startswith("Rotor sweep"):
            keep_poly[pi_idx] = False

    kept = np.flatnonzero(keep_poly)
    ls = poly_loop_starts[kept]
    tri_loops = np.stack([ls, ls + 1, ls + 2], axis=1).ravel()

    pos_b = v_co[loop_vi[tri_loops]]
    norm_b = c_norm[tri_loops]
    uv_b = c_uv[tri_loops].copy()
    col = c_col[tri_loops].copy()
    loop_mat = np.repeat(poly_mat_idx[kept], 3)

    bpy.data.meshes.remove(tmp_mesh)

    # Convert Blender Z-up -> glTF Y-up: (x, y, z) -> (x, z, -y)
    pos_g = np.stack([pos_b[:, 0], pos_b[:, 2], -pos_b[:, 1]], axis=1)
    norm_g = np.stack([norm_b[:, 0], norm_b[:, 2], -norm_b[:, 1]], axis=1)
    nlen = np.linalg.norm(norm_g, axis=1, keepdims=True)
    norm_g = np.where(nlen > 1e-6, norm_g / np.maximum(nlen, 1e-6), np.array([0.0, 1.0, 0.0], np.float32))

    # Remap UVs into 1024x1024 field atlas (glTF v=0 is image top, Blender v=0 is image bottom!)
    if is_body:
        u = np.clip(uv_b[:, 0], 0.002, 0.998)
        v_top = 1.0 - np.clip(uv_b[:, 1], 0.002, 0.998)
        # Map into top [0..BODY_STRIP_H] strip cleanly
        u_atlas = u * ((ATLAS_SIZE - 4) / ATLAS_SIZE) + (2.0 / ATLAS_SIZE)
        v_atlas = v_top * ((BODY_STRIP_H - 4) / ATLAS_SIZE) + (2.0 / ATLAS_SIZE)
        uv_g = np.stack([u_atlas, v_atlas], axis=1)

        # Apply subtle kit uniform variation via COLOR_0 (vertex color tint)
        if kit == "recon":
            col *= np.array([0.88, 0.94, 1.00] if east else [1.00, 0.94, 0.87], dtype=np.float32)
        elif kit == "heavy":
            col *= np.array([0.76, 0.79, 0.82] if east else [0.80, 0.79, 0.75], dtype=np.float32)
            # Noticeably darker charcoal/slate waxed overtrousers below waist (visible immediately from front!)
            if pose == "prone":
                below = pos_g[:, 2] < -0.18
            else:
                below = pos_g[:, 1] < waist_z
            col[below] *= np.array([0.32, 0.35, 0.39] if east else [0.28, 0.29, 0.32], dtype=np.float32)
    else:
        uv_g = np.empty_like(uv_b)
        for mi, mat in enumerate(mats):
            sel = loop_mat == mi
            if not sel.any():
                continue
            mname = mat.name if mat else ""
            # Determine which bottom-strip island this hardware material maps to
            if mname == "Parkerized steel":
                island_key = "steel"
                use_tile = True
            elif mname.endswith("PALS"):
                island_key = "vest"
                use_tile = True
            elif mname == "Sackcloth":
                island_key = "burlap"
                use_tile = True
            else:
                use_tile = False
                # Multiply material diffuse color into vertex color
                if mat is not None:
                    bs = mat.node_tree.nodes.get("Principled BSDF") if mat.use_nodes else None
                    if bs is not None:
                        bc = np.array(bs.inputs["Base Color"].default_value[:3], dtype=np.float32)
                        metal_v = float(bs.inputs["Metallic"].default_value)
                        rough_v = float(bs.inputs["Roughness"].default_value)
                    else:
                        bc = np.array(mat.diffuse_color[:3], dtype=np.float32)
                        metal_v, rough_v = 0.0, 0.75
                    col[sel] *= bc
                else:
                    metal_v, rough_v = 0.0, 0.75
                if mname in ("Coated optics", "Smoked ballistic glass", "Dichroic coating", "Optics and fittings", "Lens reflection"):
                    island_key = "glass"
                elif metal_v > 0.28 or rough_v < 0.42:
                    island_key = "metal"
                else:
                    island_key = "matte"

            x0, y0, x1, y1 = HW_ISLANDS[island_key]
            u_lo, u_hi = (x0 + 4) / ATLAS_SIZE, (x1 - 4) / ATLAS_SIZE
            v_lo, v_hi = (y0 + 4) / ATLAS_SIZE, (y1 - 4) / ATLAS_SIZE
            if use_tile:
                uu = np.mod(uv_b[sel, 0], 1.0)
                vv = np.mod(1.0 - uv_b[sel, 1], 1.0)
            else:
                # Normalize chart cleanly inside finish swatch so every triangle keeps finite UV area
                ch = uv_b[sel]
                c_lo, c_hi = ch.min(axis=0), ch.max(axis=0)
                span = np.where((c_hi - c_lo) > 1e-5, c_hi - c_lo, 1.0)
                uu = (ch[:, 0] - c_lo[0]) / span[0]
                vv = (ch[:, 1] - c_lo[1]) / span[1]
            uv_g[sel, 0] = u_lo + uu * (u_hi - u_lo)
            uv_g[sel, 1] = v_lo + vv * (v_hi - v_lo)

    # Filter out any degenerate triangles (zero 3D area or zero UV area)
    tri_n = len(pos_g) // 3
    p3 = pos_g.reshape((tri_n, 3, 3))
    area3d = np.linalg.norm(np.cross(p3[:, 1] - p3[:, 0], p3[:, 2] - p3[:, 0]), axis=1)
    valid = area3d > 1e-10
    if source_vertices is not None:
        source_vertices.extend(loop_vi[tri_loops].reshape(-1, 3)[valid].ravel())
    if not valid.all():
        keep_l = np.repeat(valid, 3)
        pos_g = pos_g[keep_l]
        norm_g = norm_g[keep_l]
        col = col[keep_l]
        uv_g = uv_g[keep_l]
        tri_n = len(pos_g) // 3

    # Fix any zero-area UV triangles cleanly (required by quantized u16 UV check)
    uv3 = uv_g.reshape((tri_n, 3, 2))
    du = uv3[:, 1] - uv3[:, 0]
    dv = uv3[:, 2] - uv3[:, 0]
    uv_area = np.abs(du[:, 0] * dv[:, 1] - du[:, 1] * dv[:, 0])
    bad_uv = np.flatnonzero(uv_area < 2e-6)
    for ti in bad_uv:
        base_uv = uv3[ti, 0]
        uv3[ti, 1] = np.clip(base_uv + np.array([0.002, 0.0], np.float32), 0.002, 0.998)
        uv3[ti, 2] = np.clip(base_uv + np.array([0.0, 0.002], np.float32), 0.002, 0.998)
    uv_g = uv3.reshape((-1, 2))

    indices = np.arange(len(pos_g), dtype=np.uint32)
    return pos_g.astype(np.float32), norm_g.astype(np.float32), col.astype(np.float32), uv_g.astype(np.float32), indices


def _build_kit_addon_obj(kit: str, pose: str, meta: dict, east: bool) -> bpy.types.Object | None:
    """Build lightweight, crisp non-clipping helmet/back bolt-on detail for recon (NVGs) & heavy (bedroll)."""
    if kit == "line" or pose == "drone":
        return None
    inf.B = Surface()
    hp = meta["head_pos"]  # Blender coords
    # Convert back to soldier frame for Surface() helpers
    h_s = V((-hp.x, -hp.y, hp.z))
    chest_p = meta["chest_pos"]
    c_s = V((-chest_p.x, -chest_p.y, chest_p.z))

    if kit == "recon" and pose not in ("officer", "operator"):
        # Folded NVG binocular/quad pods on helmet brow + slim rear antenna
        brow = Frame(h_s + V((0.0, 0.132, 0.075))).pitch(0.16)
        inf.panel(brow, (0.042, 0.032, 0.055), "steel")
        inf.tube(brow(-0.075, 0.025, 0.025), brow(0.075, 0.025, 0.025), 0.014, "clamp", 6)
        for s in (-1, 1):
            for out_s in ([False] if east else [False, True]):
                ox = (0.072 if out_s else 0.025) * s
                p0 = brow(ox, 0.02, 0.045)
                d = V((s * (0.28 if out_s else 0.08), 0.90, 0.45)).normalized()
                inf.tube(p0 - d * 0.035, p0 + d * 0.045, 0.021, "black", 8)
                inf.tube(p0 + d * 0.045, p0 + d * 0.050, 0.016, "lens", 8)
        if pose != "prone":
            ant_base = c_s + V((-0.11, -0.17, 0.14))
            inf.tube(ant_base, ant_base + V((-0.02, -0.02, 0.42)), 0.004, "black", 5, end=0.0025)

    elif kit == "heavy" and pose != "prone":
        # Heavy gunner visual silhouette from FRONT & REAR:
        # 1) Tactical ballistic dust goggles strapped over helmet brow (twin dark lenses + strap)
        brow = Frame(h_s + V((0.0, 0.128, 0.048))).pitch(0.14)
        inf.panel(brow, (0.145, 0.028, 0.048), "black", 0.32)
        for s in (-1, 1):
            inf.panel(brow.at(s * 0.036, 0.015, 0.0), (0.056, 0.008, 0.036), "glass", 0.28)
        # 2) Low-profile armored shoulder pads seated flush on shoulder straps (zero boxy overhang)
        for s in (-1, 1):
            sh_p = Frame(c_s + V((s * 0.155, 0.005, 0.122))).yaw(-s * 0.12)
            inf.panel(sh_p, (0.048, 0.115, 0.034), "pad", 0.42, True)
            inf.panel(sh_p.at(0.0, 0.056, -0.002), (0.042, 0.008, 0.022), "web", 0.25)
        # 3) Compact rolled bedroll strapped across lower rear waist
        roll_c = c_s + V((0.0, -0.21, -0.08))
        inf.tube(roll_c + V((-0.145, 0, 0)), roll_c + V((0.145, 0, 0)), 0.052, "pad", 10)
        for sx in (-0.090, 0.090):
            inf.tube(roll_c + V((sx - 0.011, 0, 0)), roll_c + V((sx + 0.011, 0, 0)), 0.055, "web", 10)

    if len(inf.B.bm.verts) == 0:
        inf.B.bm.free()
        return None
    obj = inf.B.finish("Point")
    obj.name = f"KitAddon_{kit}_{pose}"
    return obj


# Channels are sampled in place. The game supplies travel and heading.
CLIP_SPECS = (
    ("idle", 2.40, 9), ("walk", 0.96, 13), ("sprint", 0.64, 13),
    ("crouch_idle", 2.00, 7), ("crouch_aim", 1.60, 7), ("crawl", 1.20, 13),
    ("pinned_duck", 1.40, 7), ("fire_recoil", 0.30, 6), ("death", 0.90, 25),
)


def _motion_spec(name, k, phase, lm, east):
    """Foot contacts in Blender space, rifle stock and grip offsets in soldier space."""
    wave, sway = sin(phase), cos(phase)
    height = min((lm["hip." + side] - lm["knee." + side]).length +
                 (lm["knee." + side] - lm["ankle." + side]).length for side in ("L", "R"))
    x, y, h = 0.009 * wave, 0, height + 0.052 + 0.003 * sway
    pitch, yaw, roll = 0.105 + 0.012 * wave, 0.022 * sway, 0
    look, glance = 0.015 * wave, -0.06 + 0.06 * sway
    stock, azimuth, elevation = (0.14, 0.035, -0.05), -0.35 + yaw, -0.25 + 0.025 * wave
    feet = {"L": (0.155, -0.105, 0.10, 0), "R": (-0.161, 0.105, 0.10, 0)}
    poles = {"L": (0.14, -1, 0), "R": (-0.14, -1, 0)}
    elbows = {"L": (0.32, 0.32, -1), "R": (-0.55, 0.4, -1)}
    hip_yaw = 0
    hip_pitch = None
    gun = None
    if name in ("walk", "sprint"):
        run = name == "sprint"
        # Heel strike, load, mid-stance, toe off, recovery and knee drive.
        # The planted ankle travels backwards at a constant rate.
        if run:
            stride = (0.21, 0.117, 0.024, -0.069, -0.162, -0.255, -0.33, -0.35, -0.25, -0.075, 0.105, 0.215)
            lift = (0, 0, 0, 0, 0.012, 0.049, 0.118, 0.206, 0.246, 0.218, 0.145, 0.055)
            angle = (-0.06, 0, 0, 0, 0.09, 0.41, 0.86, 1.11, 1.03, 0.7, 0.29, 0.015)
        else:
            stride = (0.194, 0.13, 0.066, 0.002, -0.062, -0.126, -0.19, -0.212, -0.16, -0.052, 0.074, 0.172)
            lift = (0.013, 0, 0, 0, 0, 0, 0.026, 0.074, 0.103, 0.087, 0.058, 0.036)
            angle = (-0.11, 0, 0, 0, 0, 0, 0.19, 0.46, 0.47, 0.24, 0.01, -0.13)
        for side, sign in (("L", 1), ("R", -1)):
            i = (k + (0 if sign == 1 else 6)) % 12
            feet[side] = (sign * (0.125 if run else 0.14), -stride[i], 0.10 + lift[i], angle[i])
        x = (0.022 if run else 0.032) * wave
        h = height + (0.001 + 0.033 * cos(2 * phase + 0.55) if run else 0.055 - 0.013 * cos(2 * phase))
        hip_yaw = -0.095 * sway
        pitch = (0.30 if run else 0.14) + 0.023 * sin(2 * phase)
        yaw, roll = (0.14 if run else 0.075) * sway, -0.035 * wave
        look, glance = 0.035 + 0.018 * sin(2 * phase), -0.04 + 0.02 * sway
        stock = (0.17, 0.094, -0.112) if run else (0.14, 0.036, -0.045)
        azimuth = (-0.78 if run else -0.32) - 0.55 * yaw
        elevation = (-0.19 if run else -0.12) + 0.024 * sin(2 * phase + 0.4)
    elif name in ("crouch_idle", "crouch_aim", "pinned_duck"):
        aim = name == "crouch_aim"
        # Fast tuck, hold through a second flinch, then cautiously rise.
        duck = (0, 1, 0.82, 0.91, 0.51, 0.18, 0)[k] if name == "pinned_duck" else 0
        x, y, h = 0.025, 0.025, 0.432 - 0.012 * duck + 0.001 * wave
        hip_pitch = -0.36 + duck * 0.06
        pitch = (0.24 if aim else 0.18) + 0.36 * duck + 0.009 * wave
        yaw, roll = -0.055, -0.046 - 0.075 * duck
        look, glance = 0.04 + 0.88 * duck, -0.12 + 0.03 * sway
        feet = {"L": (0.188, -0.345, 0.1, 0), "R": (-0.182, 0.385, 0.166, 1.29)}
        poles["R"] = (-0.17, -0.62, -1)
        stock = (0.102, 0.018, 0.025) if aim else (0.131, 0.02, -0.012 - duck * 0.075)
        azimuth = (-0.157 if aim else -0.23) - 0.45 * duck
        elevation = (0.009 if aim else -0.067) + 0.008 * wave - 0.29 * duck
    elif name == "crawl":
        x, y, h = 0.045 * wave, 0.212 + 0.025 * sin(2 * phase), 0.161 + 0.012 * sway ** 2
        pitch, yaw, roll = 1.39 + 0.034 * sin(2 * phase), 0.13 * wave, 0.115 * sway
        look, glance = 0.58 + 0.045 * wave, -0.07 - 0.09 * wave
        for side, sign in (("L", 1), ("R", -1)):
            tuck = (1 + sign * wave) / 2
            feet[side] = (sign * (0.20 + 0.16 * tuck), y + height - 0.035 - 0.24 * tuck,
                          0.16 + 0.052 * tuck, 1.43)
            poles[side] = (sign, 0, -0.32)
            elbows[side] = (sign * 0.64, sign * 0.46 * sway, -0.93)
        gun = Frame((0.125 - x, 0.46 - y + 0.032 * wave, 0.281 + 0.012 * sway)).yaw(-0.21 - yaw).pitch(0.037)
    elif name == "fire_recoil":
        kick = (0, 1, 0.52, 0.14, -0.035, 0)[k]
        x, h, pitch, yaw = -0.012, height + 0.038, 0.19 - 0.047 * kick, -0.055 + 0.025 * kick
        look, glance = 0.026 - 0.036 * kick, -0.12
        stock, azimuth, elevation = (0.11, 0.024 - 0.025 * kick, 0.021), -0.16, 0.008 + 0.081 * kick
    elif name == "death":
        # Recoil, buckle, pitch forward, impact and a small settling bounce.
        # Sampled at 17 keyframes (k = 0..16, u = k/2 in [0..8]) so midpoint slerp
        # stays grounded within 5mm across the entire collapse.
        keys = (
            (0, 0, height + 0.04, 0.14, 0, 0.01),
            (-0.058, 0.056, height + 0.018, -0.07, -0.12, -0.24),
            (-0.096, 0.034, 0.728, 0.15, -0.19, 0.31),
            (-0.115, -0.062, 0.571, 0.44, -0.25, 0.68),
            (-0.13, -0.216, 0.402, 0.84, -0.28, 1.09),
            (-0.128, -0.403, 0.255, 1.19, -0.26, 1.38),
            (-0.115, -0.586, 0.13, 1.63, -0.18, 1.71),
            (-0.109, -0.61, 0.169, 1.48, -0.13, 1.52),
            (-0.107, -0.625, 0.139, 1.55, -0.095, 1.61),
        )
        u = k / 3.0
        i0 = min(len(keys) - 2, int(u))
        frac = u - i0
        x, y, h, pitch, roll, look = (a * (1.0 - frac) + b * frac for a, b in zip(keys[i0], keys[i0 + 1]))
        fall = min(1.0, max(0.0, (u - 2.0) / 4.0))
        yaw, glance = -0.19 * sin(pi * u / 8.0), -0.54 * fall
        for side, sign in (("L", 1), ("R", -1)):
            feet[side] = (sign * (0.16 + 0.12 * fall), -0.11 * sign + (0.24 + 0.09 * sign) * fall,
                          0.1 + 0.045 * fall, 1.5 * fall)
            poles[side] = (sign * (0.14 + fall), -1 + fall, -0.48 * fall)
        # Let the elbows splay out on impact instead of propping up the chest.
        for side, sign in (("L", 1), ("R", -1)):
            elbows[side] = (sign * (0.5 + fall), 0.35 - 0.8 * fall, -1 + 1.12 * fall)
        stock = (0.14 + 0.11 * fall, 0.04 + 0.035 * fall, -0.04 + 0.115 * fall)
        azimuth, elevation = -0.3 - 0.4 * fall, -0.13 * (1 - fall) + 0.09 * fall

    pelvis = Vector((x, y, h))
    torso = Euler((pitch, roll, yaw)).to_matrix()
    if gun is None:
        shoulder = pelvis + torso @ Vector((0, 0, 0.49))
        if hip_pitch is not None:
            shoulder += (Matrix.Rotation(hip_pitch, 3, "X") - torso) @ Vector((0, 0, 0.207))
        shoulder = soldier_to_blender(shoulder)
        gun = Frame(shoulder + V(stock)).yaw(azimuth).pitch(elevation)
    return dict(pelvis=pelvis, torso=torso, hips=Euler((hip_pitch if hip_pitch is not None else pitch * 0.82, roll * 0.55, hip_yaw)).to_matrix(),
                head=Euler((look, 0, glance)).to_matrix(), feet=feet, poles=poles, elbows=elbows,
                gun_frame=gun, support=0.465 if east else 0.475)


def _pose_motion(arm_obj, lm, spec):
    """Solve in world space, then apply parent-relative deltas in one depsgraph update."""
    bones = arm_obj.data.bones
    world = {}

    def place(name, pos, rotation):
        mat = (rotation @ bones[name].matrix_local.to_3x3()).to_4x4()
        mat.translation = pos
        world[name] = mat
        return pos + rotation @ (bones[name].tail_local - bones[name].head_local)

    def point(name, pos, target, base):
        direction = base @ (bones[name].tail_local - bones[name].head_local)
        swing = direction.rotation_difference(target - pos)
        rotation = swing.to_matrix() @ base
        return place(name, pos, rotation), rotation

    pelvis, hips, torso = spec["pelvis"], spec["hips"], spec["torso"]
    spine = place("hips", pelvis - hips @ Vector((0, 0, 0.04)), hips)
    chest = place("spine", spine, torso)
    neck = place("chest", chest, torso)
    neck_rot = torso.to_quaternion().slerp(spec["head"].to_quaternion(), 0.62).to_matrix()
    head = place("neck", neck, neck_rot)
    place("head", head, spec["head"])

    for side, sign in (("L", 1), ("R", -1)):
        thigh, shin, foot = (part + "." + side for part in ("thigh", "shin", "foot"))
        hip = pelvis + hips @ (lm["hip." + side] - lm["hips"])
        ax, ay, az, roll = spec["feet"][side]
        knee, ankle = _solve_2bone_ik(hip, Vector((ax, ay, az)), bones[thigh].length,
                                     bones[shin].length, Vector(spec["poles"][side]))
        point(thigh, hip, knee, hips)
        point(shin, knee, ankle, hips)
        place(foot, ankle, Euler((roll, 0, sign * 0.085)).to_matrix())

        clav, upper, fore, hand = (part + "." + side for part in ("clavicle", "upper_arm", "forearm", "hand"))
        gun = spec["gun_frame"]
        palm = soldier_to_blender(gun(0, spec["support"], -0.042) if sign == 1 else gun(0.005, 0.274, -0.078))
        root = chest + torso @ (lm["clav." + side] - lm["chest"])
        shoulder = chest + torso @ (lm["shoulder." + side] - lm["chest"])
        reach = palm - shoulder
        shoulder, _ = point(clav, root, shoulder + reach * 0.08, torso)
        # Solve to the palm with wrist and hand aligned along the forearm.
        elbow, end = _solve_2bone_ik(shoulder, palm, bones[upper].length,
                                     bones[fore].length + 0.45 * bones[hand].length,
                                     Vector(spec["elbows"][side]))
        _, upper_rot = point(upper, shoulder, elbow, torso)
        wrist, fore_rot = point(fore, elbow, end, upper_rot)
        point(hand, wrist, end, fore_rot)

    for name, matrix in world.items():
        bone = bones[name]
        parent = bone.parent
        if parent:
            matrix = parent.matrix_local @ world[parent.name].inverted() @ matrix
        arm_obj.pose.bones[name].matrix_basis = bone.matrix_local.inverted() @ matrix
    bpy.context.view_layer.update()


def _weapon_world(gun):
    def to_gltf(v):
        return Vector((-v.x, v.z, v.y))

    forward = to_gltf(gun.y).normalized()
    left = to_gltf(gun.z).cross(forward).normalized()
    up = forward.cross(left)
    world = Matrix((left, up, forward)).transposed().to_4x4()
    world.translation = to_gltf(gun.at(0, 0.274, -0.04).p)
    return world


def _local_tr(world, parents, name):
    parent = parents[name]
    local = world[parent].inverted() @ world[name] if parent else world[name]
    q = local.to_quaternion().normalized()
    return tuple(local.to_translation()), (q.x, q.y, q.z, q.w)


def _mesh_weights(body, names):
    weights = np.zeros((len(body.data.vertices), len(names)), np.float32)
    columns = {group.index: names.index(group.name) for group in body.vertex_groups if group.name in names}
    for v in body.data.vertices:
        for group in v.groups:
            if group.group in columns:
                weights[v.index, columns[group.group]] = group.weight
    return weights


def generate_skeletal_clips(body_low, arm_obj, lm, east):
    names = ["hips", "spine", "chest", "neck", "head"]
    for chain in (("clavicle", "upper_arm", "forearm", "hand"), ("thigh", "shin", "foot")):
        names.extend(part + "." + side for side in ("L", "R") for part in chain)
    bones = arm_obj.data.bones
    parents = {n: bones[n].parent.name if bones[n].parent else None for n in names}
    parents["weapon_mount"] = "chest"
    C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    inv_c = C.inverted()
    rest = {n: C @ bones[n].matrix_local @ inv_c for n in names}
    ibm = np.array([rest[n].inverted() for n in names], np.float32)
    rest["weapon_mount"] = _weapon_world(_motion_spec("idle", 0, 0, lm, east)["gun_frame"])
    rest_local = {n: _local_tr(rest, parents, n) for n in parents}
    verts = np.array([(v.co.x, v.co.z, -v.co.y, 1) for v in body_low.data.vertices])
    joints, packed = _pack_weights(_mesh_weights(body_low, names))
    clips = []
    for name, duration, count in CLIP_SPECS:
        times = np.linspace(0, duration, count, dtype=np.float32)
        if name == "fire_recoil":
            times = np.array([0, 0.042, 0.095, 0.16, 0.235, duration], np.float32)
        loop = name not in ("fire_recoil", "death")
        channels = {n: dict(translation=np.empty((count, 3), np.float32),
                            rotation=np.empty((count, 4), np.float32)) for n in parents}
        for k in range(count - int(loop)):
            spec = _motion_spec(name, k, 2 * pi * k / (count - 1), lm, east)
            # Solve contacts on the actual boot tread and knee pad. Their
            # thickness and toe overhang differ considerably between sculpts.
            kneeling = name in ("crouch_idle", "crouch_aim", "pinned_duck")
            planted = kneeling or name in ("idle", "fire_recoil")
            for solve in range(4 if planted else 1):
                _pose_motion(arm_obj, lm, spec)
                world = {n: C @ arm_obj.pose.bones[n].matrix @ inv_c for n in names}
                skin = np.array([world[n] for n in names]) @ ibm
                heights = np.einsum("vji,vi,vj->v", skin[joints, 1, :], verts, packed / 255.)
                if not planted or solve == 3:
                    break
                left = heights[(verts[:, 0] > 0) & (verts[:, 1] < 0.18)].min()
                right = heights[(verts[:, 0] < 0) & (verts[:, 1] < 0.18)].min()
                floor = right
                if kneeling:
                    floor = heights[(verts[:, 0] < 0) & (verts[:, 1] > 0.28) & (verts[:, 1] < 0.6)].min()
                if max(abs(left - floor), max(0, floor - right)) < 0.0001:
                    break
                for side, dz in (("L", floor - left), ("R", max(0, floor - right))):
                    x, y, z, angle = spec["feet"][side]
                    spec["feet"][side] = x, y, z + dz, angle
            ground = -heights.min()
            world["weapon_mount"] = _weapon_world(spec["gun_frame"])
            # Common world translation cancels out of all child locals.
            for matrix in world.values():
                matrix.translation.y += ground
            for node, tracks in channels.items():
                t, q = _local_tr(world, parents, node)
                if k and np.dot(q, tracks["rotation"][k - 1]) < 0:
                    q = tuple(-v for v in q)
                tracks["translation"][k], tracks["rotation"][k] = t, q
        if loop:
            for tracks in channels.values():
                for values in tracks.values():
                    values[-1] = values[0]
        clips.append(dict(name=name, times=times, channels=channels))
    reset_pose(arm_obj)
    return names, parents, rest_local, ibm, clips


def _skin_matrices(names, parents, ibm, clips, subdivisions=1):
    """Reconstruct glTF joint matrices from the actual float32 LINEAR keys."""
    matrices = []
    for clip in clips:
        world = {}
        for name in names:
            tracks = clip["channels"][name]
            t = tracks["translation"]
            q = [Quaternion((w, x, y, z)).normalized() for x, y, z, w in tracks["rotation"]]
            if subdivisions > 1:
                # glTF LINEAR uses lerp for translations and slerp for rotations.
                steps = np.arange(subdivisions) / subdivisions
                t = np.vstack([t[:-1].repeat(subdivisions, axis=0) +
                               (np.diff(t, axis=0)[:, None] * steps[None, :, None]).reshape(-1, 3), t[-1]])
                q = [a.slerp(b, f) for a, b in zip(q, q[1:]) for f in steps] + [q[-1]]
            local = np.repeat(np.eye(4)[None], len(t), axis=0)
            local[:, :3, 3] = t
            local[:, :3, :3] = [rotation.to_matrix() for rotation in q]
            parent = parents[name]
            world[name] = world[parent] @ local if parent else local
        matrices.append(np.stack([world[n] for n in names], axis=1) @ ibm)
    return np.concatenate(matrices)[:, :, :3]


def _lbs_positions(vertices, skin, weights):
    result = np.zeros((len(skin), len(vertices), 3))
    for j, column in enumerate(weights.T):
        rows = np.flatnonzero(column)
        result[:, rows] += (vertices[rows] * column[rows, None]) @ skin[:, j].transpose(0, 2, 1)
    return result


def _relax_edges(vertices, skin, weights, edges, lengths, names, limit):
    """Diffuse only along overstretched edges. With identical endpoint weights
    an LBS edge is a convex sum of rotations and can never elongate.
    """
    hips = names.index("hips")
    chest = names.index("chest")
    allowed = np.ones_like(weights, bool)
    arm_cols = np.zeros(len(names), bool)
    for j, name in enumerate(names):
        if name.startswith(("thigh.", "shin.", "foot.")):
            allowed[:, j] = vertices[:, 0] * (1 if name.endswith(".L") else -1) > 0.012
        elif name.startswith(("upper_arm.", "forearm.", "hand.")):
            # Strictly keep arm weights off the front/back central chest & vest
            allowed[:, j] = vertices[:, 0] * (1 if name.endswith(".L") else -1) > 0.135
            arm_cols[j] = True
        elif name.startswith("clavicle."):
            allowed[:, j] = (vertices[:, 0] * (1 if name.endswith(".L") else -1) > 0.075) & (vertices[:, 1] > 1.24)
            arm_cols[j] = True
    # Enforce anatomical mask immediately before relaxing edges
    bad_init = ~allowed
    if (weights * bad_init).any():
        arm_drop = (weights * (bad_init & arm_cols[None, :])).sum(axis=1)
        leg_drop = (weights * (bad_init & ~arm_cols[None, :])).sum(axis=1)
        weights[bad_init] = 0.0
        weights[:, chest] += arm_drop
        weights[:, hips] += leg_drop
        weights[:] = _top_four(weights)
    a, b = edges.T
    # Track the active one-ring. Only edges incident on changed vertices
    # can violate a previously satisfied constraint in the next solver step.
    active = np.ones(len(edges), bool)
    # Bound the inner Jacobi solve even for incompatible constraints.
    for _ in range(512):
        rows, pair = np.unique(edges[active], return_inverse=True)
        p = _lbs_positions(vertices[rows], skin, weights[rows])
        left, right = pair.reshape(-1, 2).T
        delta = p[:, left] - p[:, right]
        max_len = np.sqrt(np.einsum("kvi,kvi->kv", delta, delta).max(axis=0))
        ratio = np.zeros(len(edges))
        ratio[active] = max_len / lengths[active]
        bad = np.zeros(len(edges), bool)
        bad_act = (lengths[active] >= 0.005) & (ratio[active] > limit)
        bad_micro = (lengths[active] < 0.005) & ((max_len - lengths[active]) > 0.012) & (ratio[active] > 1.75)
        bad[active] = bad_act | bad_micro
        if not bad.any():
            break
        u, v = a[bad], b[bad]
        blend = np.clip((ratio[bad] - limit) / np.maximum(ratio[bad] - 1.0, 1e-4), 0.5, 1.0)
        # Propagate the fixed central gusset outward instead of repeatedly
        # pulling its neighbours back towards the forbidden leg influences.
        thigh = (vertices[u, 1] < 0.83) & (vertices[u, 1] > 0.42)
        bias = np.where(thigh, np.sign(weights[u, hips] - weights[v, hips]) * 0.4, 0)
        # Favor the distal end of the sleeve so a sharp elbow bend does not
        # carry upper-arm weights all the way down to the rifle grip.
        sleeve = (np.minimum(abs(vertices[u, 0]), abs(vertices[v, 0])) > 0.365) & (vertices[u, 1] < 1.04)
        bias[sleeve] = 0.1 * np.sign(vertices[v[sleeve], 1] - vertices[u[sleeve], 1])
        middle = weights[u] * (0.5 + bias[:, None]) + weights[v] * (0.5 - bias[:, None])
        blocked = ~(allowed[u] & allowed[v])
        middle[:, chest] += (middle * (blocked & arm_cols[None, :])).sum(axis=1)
        middle[:, hips] += (middle * (blocked & ~arm_cols[None, :])).sum(axis=1)
        middle[blocked] = 0
        change = np.zeros_like(weights)
        for end in (u, v):
            np.add.at(change, end, blend[:, None] * (middle - weights[end]))
        degree = np.bincount(np.r_[u, v], minlength=len(weights))
        local = degree > 0
        active = local[a] | local[b]
        weights[local] = _top_four(weights[local] + change[local] / degree[local, None])


def _round_local_weights(vertices, skin, weights, edges, lengths, limit):
    """Choose byte rounding locally when one unit can move a short edge by several percent."""
    joints, packed = _pack_weights(weights)
    weights.fill(0)
    np.put_along_axis(weights, joints, packed / 255., axis=1)
    posed = _lbs_positions(vertices, skin, weights)
    a, b = edges.T
    delta = posed[:, a] - posed[:, b]
    peak = np.sqrt(np.einsum("kvi,kvi->kv", delta, delta).max(axis=0)) / lengths
    # Try transferring one unit between active influences. Accept a transfer
    # only if it improves the worst incident edge over the entire animation.
    for vi in np.unique(edges[peak >= limit]):
        incident = (a == vi) | (b == vi)
        adjacent = np.where(a[incident] == vi, b[incident], a[incident])
        active = np.flatnonzero(weights[vi])
        if len(active) < 2:
            continue
        unit = np.eye(len(active)) / 255
        moves = (unit[:, None] - unit[None, :]).reshape(-1, len(active))
        candidates = weights[vi, active] + moves
        xyz = (skin[:, active] @ vertices[vi]).transpose(0, 2, 1) @ candidates.T
        diff = xyz[:, None, :, :] - posed[:, adjacent, :, None]
        scores = (np.linalg.norm(diff, axis=2) / lengths[incident, None]).max(axis=(0, 1))
        best = scores.argmin()
        if scores[best] < scores[0]:
            weights[vi, active] = candidates[best]
            posed[:, vi] = xyz[:, :, best]


def verify_skeletal_lbs_stretch(pos_g, idx_g, joints_u8, weights_f32, joint_names, parent_map,
                                ibm_g, clips, max_allowed=1.45):
    """Verify the byte-rounded skin, polishing weights and root heights in place."""
    # Weld UV splits for diffusion so corrections cannot split a seam.
    positions, first, weld = np.unique(pos_g, axis=0, return_index=True, return_inverse=True)
    vertices = np.column_stack((positions, np.ones(len(first))))
    triangles = weld.ravel()[idx_g].reshape(-1, 3)
    edges = np.stack((triangles, np.roll(triangles, -1, axis=1)), axis=-1).reshape(-1, 2)
    edges = np.unique(np.sort(edges, axis=1), axis=0)
    lengths = np.linalg.norm(vertices[edges[:, 0]] - vertices[edges[:, 1]], axis=1)
    all_mask = lengths >= 0.0001
    edges_all, lengths_all = edges[all_mask], lengths[all_mask]
    macro_mask = lengths_all >= 0.005
    edges_macro, lengths_macro = edges_all[macro_mask], lengths_all[macro_mask]
    subdivisions = 4
    samples = _skin_matrices(joint_names, parent_map, ibm_g, clips, subdivisions)
    spans = np.cumsum([0] + [subdivisions * (len(c["times"]) - 1) + 1 for c in clips])
    keys = np.concatenate([np.arange(start, end, subdivisions) for start, end in zip(spans, spans[1:])])
    skin = samples[keys]
    weights = np.zeros((len(vertices), len(joint_names)))
    np.add.at(weights, (np.arange(len(vertices))[:, None], joints_u8[first]), weights_f32[first])
    for attempt in range(5):
        joints, packed = _pack_weights(weights)
        weights.fill(0)
        np.put_along_axis(weights, joints, packed / 255., axis=1)
        posed = _lbs_positions(vertices, samples, weights)
        delta_all = posed[:, edges_all[:, 0]] - posed[:, edges_all[:, 1]]
        len_all = np.sqrt(np.einsum("kvi,kvi->kv", delta_all, delta_all))
        ratio_all = len_all / lengths_all
        ratio = ratio_all[:, macro_mask]
        worst = ratio.max(initial=0)
        micro_bad = int((((len_all - lengths_all) > 0.018) & (ratio_all > 1.95)).any(axis=0).sum())
        if (worst < max_allowed and micro_bad == 0) or attempt == 4:
            break
        print(f"[lbs] polish {attempt + 1}: {worst:.3f}x, {np.sum(ratio.max(0) >= max_allowed)} macro, {micro_bad} micro", flush=True)
        # Leave headroom for the UNORM8 step at short edges.
        solve_skin = skin if ratio[keys].max(initial=0) >= max_allowed else samples
        _relax_edges(vertices, solve_skin, weights, edges_all, lengths_all, joint_names, max_allowed - 0.045 - 0.001 * attempt)
        _round_local_weights(vertices, samples, weights, edges_macro, lengths_macro, max_allowed - 0.02)

    joints_u8[:] = joints[weld.ravel()]
    weights_f32[:] = packed[weld.ravel()] / 255.
    # Quantization or local smoothing may change which point touches the floor.
    for clip, start, end in zip(clips, spans, spans[1:]):
        root = clip["channels"]["hips"]["translation"]
        root[:, 1] -= posed[start:end:subdivisions, :, 1].min(axis=1)
    # Re-evaluate subdivided frames to verify BOTH keyframe and midpoint grounding!
    sub_grounded = _lbs_positions(vertices, _skin_matrices(joint_names, parent_map, ibm_g, clips, subdivisions), weights)
    for clip, start, end in zip(clips, spans, spans[1:]):
        min_sub = float(sub_grounded[start:end, :, 1].min())
        min_key = float(sub_grounded[start:end:subdivisions, :, 1].min())
        peak = ratio[start:end].max(initial=0)
        print(f"[lbs] {clip['name']}: max_stretch={peak:.4f}x minY_key={min_key:+z.4f} minY_sub={min_sub:+z.4f}", flush=True)
        assert abs(min_key) < 1e-4, f"{clip['name']}: keyframe ungrounded ({min_key})"
        assert min_sub >= -0.005, f"{clip['name']}: midpoint dip {min_sub:.4f}m < -0.005m"
    assert micro_bad == 0, f"LBS micro-edge spikes remaining: {micro_bad}"
    assert worst < max_allowed, f"LBS stretch {worst:.5f}x >= {max_allowed}x"


def write_field_glb(
    out_path: Path,
    faction: str,
    atlas_jpgs: tuple[bytes, bytes, bytes],
    role_meshes: list[tuple[str, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]],
    body_low: bpy.types.Object,
    rig: tuple,
):
    """Pack the static roles and an independent skeletal hierarchy on the same atlas."""
    doc = dict(
        asset={"version": "2.0"},
        scene=0,
        nodes=[],
        meshes=[],
        bufferViews=[],
        accessors=[],
        images=[],
        textures=[],
        materials=[
            {
                "name": faction.title() + " field kit",
                "normalTexture": {"index": 1, "scale": 0.85},
                "pbrMetallicRoughness": {
                    "baseColorTexture": {"index": 0},
                    "metallicRoughnessTexture": {"index": 2},
                },
            }
        ],
        extensionsRequired=["KHR_mesh_quantization"],
        extensionsUsed=["KHR_mesh_quantization"],
    )
    blob = bytearray()
    for i, (chan, img_bytes) in enumerate(zip(("BaseColor", "Normal", "ORM"), atlas_jpgs)):
        while len(blob) % 4:
            blob.append(0)
        doc["images"].append(dict(name=f"{faction} kit {chan}", mimeType="image/jpeg", bufferView=len(doc["bufferViews"])))
        doc["textures"].append(dict(source=i))
        doc["bufferViews"].append(dict(buffer=0, byteOffset=len(blob), byteLength=len(img_bytes)))
        blob.extend(img_bytes)

    # Several kit variants share complete streams (e.g. indices and UVs).
    views = {}

    def add_accessor(arr: np.ndarray, field: str, comp_type: int, **kwargs) -> int:
        data = arr.tobytes()
        key = (field, comp_type, data)
        if key not in views:
            blob.extend(bytes(-len(blob) % 4))
            bv = dict(buffer=0, byteOffset=len(blob), byteLength=len(data))
            if comp_type == 5120:
                bv.update(byteStride=4, target=34962)
            views[key] = len(doc["bufferViews"])
            doc["bufferViews"].append(bv)
            blob.extend(data)
        doc["accessors"].append(dict(bufferView=views[key], componentType=comp_type,
                                     type=field, count=len(arr), **kwargs))
        return len(doc["accessors"]) - 1

    assert len(role_meshes) == 16
    names, parents, rest, ibm, clips = rig
    source = []
    body = _extract_mesh_arrays_gltf(body_low, is_body=True, source_vertices=source)
    for key, p, n, c, uv, indices in [*role_meshes, ("Rig_Body", *body)]:
        # Quantize attributes identically to bake_field_units.py
        c_u8 = np.rint(np.clip(c, 0.0, 1.0) * 255.0).astype("u1")
        rgba = np.pad(c_u8, ((0, 0), (0, 1)), constant_values=255)
        n_i8 = np.pad(np.rint(np.clip(n, -1.0, 1.0) * 127.0).astype("i1"), ((0, 0), (0, 1)))
        uv_u16 = np.rint(np.clip(uv, 0.0, 1.0) * 65535.0).astype("<u2")

        # Weld exact matching vertices to minimize GLB size
        packed = np.column_stack((p, n_i8, rgba, uv_u16))
        _, unique_idx, inv = np.unique(packed, axis=0, return_index=True, return_inverse=True)
        p_w = p[unique_idx].astype("<f4")
        n_w = n_i8[unique_idx]
        rgba_w = rgba[unique_idx]
        uv_w = uv_u16[unique_idx]
        idx_w = inv.reshape(-1)[indices].astype("<u2")

        # Verify strict contracts
        tri_count = len(idx_w) // 3
        assert len(p_w) < 65536, f"{key}: too many verts ({len(p_w)})"
        assert tri_count < 12000, f"{key}: too many tris ({tri_count} >= 12000)"
        assert np.isfinite(p_w).all(), f"{key}: non-finite positions"
        print(f"  [field:{faction}] {key:16s} | {tri_count:5d} tris | {len(p_w):5d} verts | Y=[{p_w[:,1].min():+.3f},{p_w[:,1].max():+.3f}] Z=[{p_w[:,2].min():+.3f},{p_w[:,2].max():+.3f}]", flush=True)

        attrs = dict(
            POSITION=add_accessor(p_w, "VEC3", 5126, min=p_w.min(0).tolist(), max=p_w.max(0).tolist()),
            NORMAL=add_accessor(n_w, "VEC3", 5120, normalized=True),
            TEXCOORD_0=add_accessor(uv_w, "VEC2", 5123, normalized=True),
            COLOR_0=add_accessor(rgba_w, "VEC4", 5121, normalized=True),
        )
        node = dict(name=key, mesh=len(doc["meshes"]))
        if key == "Rig_Body":
            joints, packed = _pack_weights(_mesh_weights(body_low, names)[np.asarray(source)[unique_idx]])
            weights = packed.astype(np.float32) / 255
            verify_skeletal_lbs_stretch(p_w, idx_w, joints, weights, names, parents, ibm, clips)
            packed = np.rint(weights * 255).astype("u1")
            assert (packed.sum(axis=1) == 255).all()
            attrs["JOINTS_0"] = add_accessor(joints, "VEC4", 5121)
            attrs["WEIGHTS_0"] = add_accessor(packed, "VEC4", 5121, normalized=True)
            node["skin"] = 0
        prim = dict(attributes=attrs, material=0, indices=add_accessor(idx_w, "SCALAR", 5123))
        doc["nodes"].append(node)
        doc["meshes"].append(dict(name=key, primitives=[prim]))

    nodes = doc["nodes"]
    body_id = len(nodes) - 1
    node_ids = {}
    for name, (translation, rotation) in rest.items():
        node_ids[name] = len(nodes)
        nodes.append(dict(name=name, translation=translation, rotation=rotation))
        if parents[name]:
            nodes[node_ids[parents[name]]].setdefault("children", []).append(node_ids[name])
    hips_id = node_ids["hips"]
    doc["scenes"] = [dict(nodes=[*range(body_id), len(nodes)])]
    nodes.append(dict(name="rig_soldier", children=[hips_id, body_id]))
    doc["skins"] = [dict(name=f"{faction}_skin", skeleton=hips_id, joints=[node_ids[n] for n in names],
                         inverseBindMatrices=add_accessor(ibm.transpose(0, 2, 1).astype("<f4"), "MAT4", 5126))]
    doc["animations"] = []
    for clip in clips:
        times = clip["times"]
        time_id = add_accessor(times, "SCALAR", 5126, min=[float(times[0])], max=[float(times[-1])])
        animation = dict(name=clip["name"], samplers=[], channels=[])
        for name, tracks in clip["channels"].items():
            for path, keys in tracks.items():
                target = dict(node=node_ids[name], path=path)
                output = add_accessor(keys.astype("<f4"), "VEC" + str(keys.shape[1]), 5126)
                animation["channels"].append(dict(sampler=len(animation["samplers"]), target=target))
                animation["samplers"].append(dict(input=time_id, output=output, interpolation="LINEAR"))
        doc["animations"].append(animation)
    doc["buffers"] = [dict(byteLength=len(blob))]
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob.extend(bytes(-len(blob) % 4))
    total_size = 28 + len(text) + len(blob)

    assert total_size < 5 * 1024 * 1024, f"{out_path.name} is {total_size / (1024*1024):.2f} MiB (>= 5.0 MiB)!"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("wb") as f:
        f.write(struct.pack("<4sIII4s", b"glTF", 2, total_size, len(text), b"JSON"))
        f.write(text)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0"))
        f.write(blob)
    print(f"[field] Saved {out_path.name}: {total_size / (1024*1024):.2f} MiB ({total_size:,} bytes)", flush=True)


# ==============================================================================
# STEP 7: FULL FACTION BUILD PIPELINE (10 GLBs PER FACTION = 20 TOTAL)
# ==============================================================================


def build_faction(
    faction: str,
    raw_glb: Path,
    out_dir: Path,
    target_tris: int,
    bake_res: int,
    bake_samples: int,
    rot_z: str,
    cache_dir: Path | None,
    skip_cache: bool,
    field_only: bool = False,
):
    east = (faction == "severia")
    t_fac = time.monotonic()
    print(f"\n================ BUILDING FACTION: {faction.upper()} ================", flush=True)

    # Cache baked low-poly + textures if cache_dir provided (makes RSI pose tweaks ~10x faster!)
    cached_ok = False
    if cache_dir is not None and not skip_cache:
        c_blend = cache_dir / f"{faction}_baked.blend"
        c_base = cache_dir / f"{faction}_BaseColor.png"
        c_norm = cache_dir / f"{faction}_Normal.png"
        c_orm = cache_dir / f"{faction}_ORM.png"
        if all(p.exists() for p in (c_blend, c_base, c_norm, c_orm)) and c_blend.stat().st_mtime >= raw_glb.stat().st_mtime:
            print(f"[cache] Loading cached bake for {faction} from {c_blend}", flush=True)
            bpy.ops.wm.open_mainfile(filepath=str(c_blend))
            body_low = bpy.data.objects[f"BodyLow_{faction}"]
            base_pil = Image.open(c_base).convert("RGB")
            norm_pil = Image.open(c_norm).convert("RGB")
            orm_pil = Image.open(c_orm).convert("RGB")
            cached_ok = True

    if not cached_ok:
        raw = import_and_normalize_raw(raw_glb, rot_z_override=rot_z)
        body_low, base_pil, norm_pil, orm_pil = retopo_and_bake(
            raw, target_tris=target_tris, bake_res=bake_res, bake_samples=bake_samples, faction=faction
        )
        # Remove high-poly raw object to free RAM before rigging/exporting
        bpy.data.objects.remove(raw, do_unlink=True)
        for m in list(bpy.data.meshes):
            if m.users == 0:
                bpy.data.meshes.remove(m)
        if cache_dir is not None:
            cache_dir.mkdir(parents=True, exist_ok=True)
            base_pil.save(cache_dir / f"{faction}_BaseColor.png")
            norm_pil.save(cache_dir / f"{faction}_Normal.png")
            orm_pil.save(cache_dir / f"{faction}_ORM.png")
            bpy.ops.wm.save_as_mainfile(filepath=str(cache_dir / f"{faction}_baked.blend"))

    # Initialize hard-surface weapon/gear materials from gen_units_extra / gen_infantry
    M.clear()
    ue.palette()
    ue.bind(faction)

    # Fit geometry-adaptive armature & bind with Dual-Quaternion skinning
    lm = measure_apose_landmarks(body_low)
    arm_obj = build_armature(lm, name=f"TroopRig_{faction}")
    bind_mesh_to_armature(body_low, arm_obj, lm)
    waist_z = float(lm["hips"].z + 0.04)

    # Hide template rig & body from accidental selection; we evaluate copies into temp objects
    def build_and_cleanup(build_fn):
        created = build_fn()
        for o in created:
            if o is not None and o.name in bpy.data.objects:
                bpy.data.objects.remove(o, do_unlink=True)
        for m in list(bpy.data.meshes):
            if m.users == 0:
                bpy.data.meshes.remove(m)

    # Keep posed (body_obj, hw_obj, meta) snapshots for the 10 core field roles so we pack field_*.glb once!
    field_sources: dict[str, tuple[bpy.types.Object, bpy.types.Object | None, dict]] = {}

    def stash_field_source(role_key: str, body_o: bpy.types.Object, hw_o: bpy.types.Object | None, meta: dict):
        b_copy = body_o.copy()
        b_copy.data = body_o.data.copy()
        b_copy.name = f"_FieldSrc_Body_{role_key}"
        bpy.context.collection.objects.link(b_copy)
        h_copy = None
        if hw_o is not None:
            h_copy = hw_o.copy()
            h_copy.data = hw_o.data.copy()
            h_copy.name = f"_FieldSrc_HW_{role_key}"
            bpy.context.collection.objects.link(h_copy)
        field_sources[role_key] = (b_copy, h_copy, meta)

    # 1. single_soldier_{faction}.glb & single_prone_{faction}.glb
    for single_kind, pose_name in (("single_soldier", "standing"), ("single_prone", "prone")):
        def _do_single(sk=single_kind, pn=pose_name):
            b, hw, meta = create_posed_soldier_parts(body_low, arm_obj, lm, pn, 0, east)
            stash_field_source(pn, b, hw, meta)
            if field_only:
                return [b, hw]
            ob = join_objects_as([b, hw], "Rifleman")
            export_standalone_glb([ob], out_dir / f"{sk}_{faction}.glb")
            return [ob]
        build_and_cleanup(_do_single)

    # 2. infantry_{standing,crouched,prone,sprint,atgm}_{faction}.glb
    for squad_pose in ("standing", "crouched", "prone", "sprint", "atgm"):
        def _do_squad(sp=squad_pose):
            if field_only:
                if sp in ("crouched", "atgm"):
                    pose = "atgm_gunner" if sp == "atgm" else sp
                    field_sources[sp] = create_posed_soldier_parts(body_low, arm_obj, lm, pose, 0, east)
                return []
            pos_list = inf.formation(sp)
            objs = []
            for i, (ox, oy, oyaw) in enumerate(pos_list):
                if sp == "atgm":
                    p_key = "atgm_gunner" if i == 0 else "atgm_loader" if i == 1 else "crouched"
                else:
                    p_key = sp
                b, hw, meta = create_posed_soldier_parts(body_low, arm_obj, lm, p_key, i, east)
                if sp == "crouched" and i == 0:
                    stash_field_source("crouched", b, hw, meta)
                elif sp == "atgm" and i == 0:
                    stash_field_source("atgm", b, hw, meta)
                node_name = ("Point", "Left", "Right")[i]
                ob = join_objects_as([b, hw], node_name, (ox, oy, 0.0), oyaw)
                objs.append(ob)
            if sp == "prone":
                par = _build_hardware_surface(inf.parapet, soldier_space=False, name="Parapet")
                objs.append(par)
            ring = _build_hardware_surface(lambda p=sp: inf.rings(p), soldier_space=False, name="tactical-ring")
            objs.append(ring)
            export_standalone_glb(objs, out_dir / f"infantry_{sp}_{faction}.glb")
            return objs
        build_and_cleanup(_do_squad)

    # 3. crew (kneeling without rifle, for field_*.glb mortar/gun crews)
    b_crew, hw_crew, meta_crew = create_posed_soldier_parts(body_low, arm_obj, lm, "crew", 0, east)
    stash_field_source("crew", b_crew, hw_crew, meta_crew)
    bpy.data.objects.remove(b_crew, do_unlink=True)

    # 4. officer_drone_{faction}.glb
    def _do_officer_drone():
        positions = [(0.621, 0.215, 0.07), (-0.621, -0.273, -0.18)]
        objs = []
        for i, (role_name, node_name) in enumerate((("officer", "Officer"), ("operator", "Operator"))):
            b, hw, meta = create_posed_soldier_parts(body_low, arm_obj, lm, role_name, i, east)
            stash_field_source(role_name, b, hw, meta)
            if field_only:
                objs.extend([b, hw])
                continue
            ox, oy, oyaw = positions[i]
            ob = join_objects_as([b, hw], node_name, (ox, oy, 0.0), oyaw)
            objs.append(ob)
        if not field_only:
            ue.rings(positions)
            objs.append(bpy.data.objects["tactical-ring"])
        # ISR Quad-Drone with exact Drone_Body parent at PIVOT=(0, 2.4, 0.15)
        before = set(bpy.data.objects)
        ue.aircraft()
        drone_objs = [o for o in bpy.data.objects if o not in before]
        # Stash ISR airframe copy for field_*.glb 'drone' role
        airframe = bpy.data.objects["ISR airframe"]
        af_copy = airframe.copy()
        af_copy.data = airframe.data.copy()
        af_copy.parent = None
        af_copy.matrix_world = Matrix.Identity(4)
        af_copy.name = "_FieldSrc_HW_drone"
        bpy.context.collection.objects.link(af_copy)
        field_sources["drone"] = (None, af_copy, {})

        objs.extend(drone_objs)
        if not field_only:
            export_standalone_glb(objs, out_dir / f"officer_drone_{faction}.glb")
        return objs
    build_and_cleanup(_do_officer_drone)

    # 5. breach_{faction}.glb
    def _do_breach():
        if field_only:
            for i, (role, pose) in enumerate((("breach", "breach"), ("assault", "assault_l"))):
                field_sources[role] = create_posed_soldier_parts(body_low, arm_obj, lm, pose, i, east)
            return []
        positions = [(-0.115, 0.24, 0.0), (-0.948, -0.276, -0.176), (0.948, -0.248, 0.296)]
        objs = []
        for i, (p_key, node_name) in enumerate((("breach", "Breacher"), ("assault_l", "Assault L"), ("assault_r", "Assault R"))):
            b, hw, meta = create_posed_soldier_parts(body_low, arm_obj, lm, p_key, i, east)
            if i == 0:
                stash_field_source("breach", b, hw, meta)
            elif i == 1:
                stash_field_source("assault", b, hw, meta)
            ox, oy, oyaw = positions[i]
            ob = join_objects_as([b, hw], node_name, (ox, oy, 0.0), oyaw)
            objs.append(ob)
        ue.rings(positions)
        ring = bpy.data.objects["tactical-ring"]
        objs.append(ring)
        export_standalone_glb(objs, out_dir / f"breach_{faction}.glb")
        return objs
    build_and_cleanup(_do_breach)

    # 6. Pack field_{faction}.glb (16 roles, 1 material, 1 draw call, < 5.0 MiB!)
    atlas_jpgs = _build_field_atlas(base_pil, norm_pil, orm_pil, east)

    base_roles = [
        ("standing", "line"),
        ("prone", "line"),
        ("crouched", "line"),
        ("atgm", "heavy"),
        ("breach", "heavy"),
        ("assault", "heavy"),
        ("officer", "recon"),
        ("operator", "recon"),
        ("drone", "line"),
        ("crew", "heavy"),
    ]
    all_variants = [(r, r, k) for r, k in base_roles]
    for r in ("standing", "prone", "crouched"):
        for k in ("recon", "heavy"):
            all_variants.append((f"{r}_{k}", r, k))

    packed_roles = []
    for out_key, src_pose, kit in all_variants:
        body_o, hw_o, meta = field_sources[src_pose]
        parts_p, parts_n, parts_c, parts_uv, parts_idx = [], [], [], [], []
        v_offset = 0

        if body_o is not None:
            bp, bn, bc, buv, bi = _extract_mesh_arrays_gltf(body_o, is_body=True, kit=kit, east=east, waist_z=waist_z, pose=src_pose)
            parts_p.append(bp)
            parts_n.append(bn)
            parts_c.append(bc)
            parts_uv.append(buv)
            parts_idx.append(bi + v_offset)
            v_offset += len(bp)

        if hw_o is not None:
            hp, hn, hc, huv, hi = _extract_mesh_arrays_gltf(hw_o, is_body=False, kit=kit, east=east, waist_z=waist_z, pose=src_pose)
            parts_p.append(hp)
            parts_n.append(hn)
            parts_c.append(hc)
            parts_uv.append(huv)
            parts_idx.append(hi + v_offset)
            v_offset += len(hp)

        addon_o = _build_kit_addon_obj(kit, src_pose, meta, east)
        if addon_o is not None:
            ap, an, ac, auv, ai = _extract_mesh_arrays_gltf(addon_o, is_body=False, kit=kit, east=east, waist_z=waist_z, pose=src_pose)
            parts_p.append(ap)
            parts_n.append(an)
            parts_c.append(ac)
            parts_uv.append(auv)
            parts_idx.append(ai + v_offset)
            v_offset += len(ap)
            bpy.data.objects.remove(addon_o, do_unlink=True)

        P = np.concatenate(parts_p, axis=0)
        N = np.concatenate(parts_n, axis=0)
        C = np.concatenate(parts_c, axis=0)
        UV = np.concatenate(parts_uv, axis=0)
        IDX = np.concatenate(parts_idx, axis=0)

        # Match field centering/grounding conventions from bake_field_units.py:
        # standing, prone, drone keep exact world anchor; others center X & Z so fitSpecialistKit aligns!
        if src_pose not in ("standing", "prone", "drone"):
            center_xz = (P[:, [0, 2]].min(axis=0) + P[:, [0, 2]].max(axis=0)) * 0.5
            P[:, 0] -= center_xz[0]
            P[:, 2] -= center_xz[1]
        if src_pose != "drone":
            P[:, 1] -= P[:, 1].min()  # exact minY = 0.0000

        packed_roles.append((out_key, P, N, C, UV, IDX))

    rig = generate_skeletal_clips(body_low, arm_obj, lm, east)
    write_field_glb(out_dir / f"field_{faction}.glb", faction, atlas_jpgs, packed_roles, body_low, rig)

    # Cleanup stashed objects
    for b_o, h_o, _ in field_sources.values():
        if b_o is not None and b_o.name in bpy.data.objects:
            bpy.data.objects.remove(b_o, do_unlink=True)
        if h_o is not None and h_o.name in bpy.data.objects:
            bpy.data.objects.remove(h_o, do_unlink=True)

    print(f"[done] {faction.upper()} finished in {time.monotonic() - t_fac:.1f}s", flush=True)


# ==============================================================================
# SYNTHETIC A-POSE GENERATOR (FOR PHASE 1 PIPELINE SELF-TEST ONLY)
# ==============================================================================


def generate_synthetic_apose_glb(out_glb: Path, east: bool = False):
    """Create a realistic high-ish poly synthetic A-pose GLB to unit-test the full pipeline end-to-end."""
    reset_scene()
    M.clear()
    ue.palette()
    ue.bind("severia" if east else "orelia")

    inf.B = Surface()
    # Pelvis & torso
    body = Frame(V((0, 0, 0.92)))
    inf.torso(body, False, False)
    # Head & neck
    skull = Frame(V((0, 0.01, 1.61)))
    neck, nl = inf.segment(V((0, 0, 1.43)), skull(0, -0.01, -0.02))
    inf.loft(neck, [(0, 0.075, 0.075), (nl, 0.068, 0.068)], "knit" if east else "flesh")
    inf.head(skull)
    # Straight A-pose legs
    for s in (-1, 1):
        hip = V((s * 0.11, 0.0, 0.90))
        knee = V((s * 0.14, 0.01, 0.494))
        ankle = inf.boot(s * 0.16, 0.0, 0, s * 0.12, 0)
        th, tl = inf.segment(hip, knee)
        sh, sl = inf.segment(knee, ankle)
        inf.loft(th, [(0, 0.095, 0.105), (tl * 0.5, 0.088, 0.095), (tl, 0.068, 0.072)], "cloth", 12)
        inf.loft(sh, [(0, 0.068, 0.072), (sl * 0.4, 0.074, 0.078), (sl, 0.055, 0.058)], "cloth", 10)
        # Straight A-pose arms at 38 deg below horizontal
        sho = V((s * 0.20, 0.0, 1.42))
        elb = sho + V((s * 0.22, -0.01, -0.18))
        wri = elb + V((s * 0.20, 0.01, -0.16))
        tip = wri + V((s * 0.09, 0.01, -0.07))
        ua, ul = inf.segment(sho, elb)
        fa, fl = inf.segment(elb, wri)
        ha, hl = inf.segment(wri, tip)
        inf.loft(ua, [(0, 0.075, 0.075), (ul, 0.062, 0.062)], "cloth", 10)
        inf.loft(ua, [(ul * 0.25, 0.078, 0.078), (ul * 0.50, 0.074, 0.074)], "tape", 10, caps=False)
        inf.loft(fa, [(0, 0.060, 0.060), (fl, 0.044, 0.044)], "cloth", 10)
        inf.loft(ha, [(0, 0.042, 0.036), (hl, 0.032, 0.022)], "glove", 8)

    ob = inf.B.finish("Point")
    # Subdivide once to simulate higher-poly sculpt
    mod = ob.modifiers.new("Sub", "SUBSURF")
    mod.levels = 1
    mod.render_levels = 1
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    export_standalone_glb([ob], out_glb)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser(description="Build Iron Crossing sculpted infantry GLBs")
    p.add_argument("--orelia", type=Path, default=DEFAULT_RAW_DIR / "orelia_raw.glb")
    p.add_argument("--severia", type=Path, default=DEFAULT_RAW_DIR / "severia_raw.glb")
    p.add_argument("--factions", default="orelia,severia")
    p.add_argument("--out-dir", type=Path, default=DEFAULT_MODELS)
    p.add_argument("--target-tris", type=int, default=4400)
    p.add_argument("--bake-res", type=int, default=1024)
    p.add_argument("--bake-samples", type=int, default=16)
    p.add_argument("--rot-z-orelia", default="auto")
    p.add_argument("--rot-z-severia", default="auto")
    p.add_argument("--cache-dir", type=Path, default=None)
    p.add_argument("--skip-cache", action="store_true")
    p.add_argument("--field-only", action="store_true", help="Build only field GLBs with static roles and animated rig")
    p.add_argument("--dry-run-synthetic", action="store_true")
    return p.parse_args(argv)


def main():
    args = parse_args()
    factions = [f.strip().lower() for f in args.factions.split(",") if f.strip()]

    if args.dry_run_synthetic:
        with tempfile.TemporaryDirectory(prefix="ic_synth_") as td:
            tdp = Path(td)
            for fac in factions:
                raw_p = tdp / f"{fac}_synth_raw.glb"
                generate_synthetic_apose_glb(raw_p, east=(fac == "severia"))
                build_faction(
                    faction=fac,
                    raw_glb=raw_p,
                    out_dir=args.out_dir,
                    target_tris=args.target_tris,
                    bake_res=args.bake_res,
                    bake_samples=args.bake_samples,
                    rot_z="auto",
                    cache_dir=args.cache_dir,
                    skip_cache=True,
                    field_only=args.field_only,
                )
        return

    raw_map = {"orelia": args.orelia, "severia": args.severia}
    rot_map = {"orelia": args.rot_z_orelia, "severia": args.rot_z_severia}
    for fac in factions:
        rp = raw_map[fac]
        if not rp.exists():
            raise FileNotFoundError(f"Missing raw GLB for {fac}: {rp}")
        build_faction(
            faction=fac,
            raw_glb=rp,
            out_dir=args.out_dir,
            target_tris=args.target_tris,
            bake_res=args.bake_res,
            bake_samples=args.bake_samples,
            rot_z=rot_map[fac],
            cache_dir=args.cache_dir,
            skip_cache=args.skip_cache,
            field_only=args.field_only,
        )


if __name__ == "__main__":
    main()
