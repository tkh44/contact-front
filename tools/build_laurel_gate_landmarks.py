"""CONTACT FRONT | Map 04: Laurel Gate — Hero Landmarks Generator.
Run with bundled Blender 4.5.18 LTS:
  /home/tkh/Work/iron-crossing/tools/blender/blender --background --python \
    /home/tkh/Work/iron-crossing/tools/build_laurel_gate_landmarks.py

Outputs four museum-grade Y-up glTF 2.0 (.glb) hero landmarks in assets/models/:
  1. park_gateway_arch.glb   (<= 4.5 MiB, 14k-20k tris, 16x6.5 m clear drive-through opening)
  2. stone_arch_bridge.glb   (<= 5.0 MiB, 14k-22k tris, 34x15 m, bridge-deck at Y = +5.200 m)
  3. pillbox_bunker.glb      (<= 3.5 MiB,  8k-14k tris, 10x8 m, embrasure facing +Z)
  4. visitor_lodge.glb       (<= 5.0 MiB, 14k-22k tris, 24x14 m, portico facing +Z, amber windows)

All distances in metres. Meshes, procedural 1K/512 PBR textures, and 32-ray baked vertex AO
are generated entirely in memory. Optional --render-sheet <png> renders a 1920x1080 Cycles
4-panel 3-quarter beauty sheet directly from the exported GLBs.
"""

import io
import json
import math
import os
import random
import struct
import sys
from math import atan2, cos, hypot, pi, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector as V, geometry
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get('LANDMARKS_OUT', ROOT / 'assets' / 'models'))
X, Y, Z = V((1.0, 0.0, 0.0)), V((0.0, 1.0, 0.0)), V((0.0, 0.0, 1.0))

rng = random.Random()
rand = rng.uniform
clip = np.clip

WHITE = (1.0, 1.0, 1.0)
WARM_STONE = (0.96, 0.93, 0.87)
COOL_STONE = (0.84, 0.86, 0.88)
TIMBER_DARK = (0.76, 0.70, 0.64)
TIMBER_WARM = (0.92, 0.86, 0.78)
BURLAP_LIGHT = (0.95, 0.92, 0.85)
BURLAP_DARK = (0.80, 0.76, 0.68)
IRON_DARK = (0.78, 0.79, 0.81)

# (min_tris, max_tris, max_mib)
LIMITS = {
    'park_gateway_arch': (14000, 20000, 4.5),
    'stone_arch_bridge': (14000, 22000, 5.0),
    'pillbox_bunker': (8000, 14000, 3.5),
    'visitor_lodge': (14000, 22000, 5.0),
}

# Material UV scale in metres per tile
SCALE = {
    'river_cobble': 2.35,
    'dressed_granite': 2.60,
    'dark_timber': 1.85,
    'cedar_shingle': 2.10,
    'asphalt_deck': 15.0,
    'concrete_cast': 3.20,
    'burlap_jute': 0.72,
    'earth_moss': 2.80,
    'iron_steel': 1.25,
    'amber_glass': 1.50,
    'park_sign': 1.0,
}

# Global build state per asset
asset = ''
batches = {}   # (obj_name, mat_kind) -> list of (tri_pts, tri_uvs, tri_normals, tri_colors)
mats = {}      # mat_kind -> bpy.types.Material
mat_res = {}   # mat_kind -> resolution override per asset


def tint(c, f):
    return tuple(min(1.0, max(0.0, a * f)) for a in c)


def smoothstep(low, high, value):
    t = max(0.0, min(1.0, (value - low) / max(1e-9, high - low)))
    return t * t * (3.0 - 2.0 * t)


def load_serif_font(size, bold=True):
    candidates = (
        '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
        '/usr/share/fonts/TTF/DejaVuSerif-Bold.ttf' if bold else '/usr/share/fonts/TTF/DejaVuSerif.ttf',
        '/usr/share/fonts/liberation/LiberationSerif-Bold.ttf',
        '/usr/share/fonts/noto/NotoSerif-Bold.ttf',
        '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
    )
    for p in candidates:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def make_sign_atlas(n):
    """Bespoke 1K carved NPS-inspired park signboard atlas (top: Gateway, bottom: Sugarlands HQ)."""
    r = np.random.default_rng(44101)
    y, x = np.mgrid[0:n, 0:n].astype('f') / n

    def field(w, h=None):
        h = h or w
        a = r.standard_normal((h, w), dtype='f')
        return np.asarray(
            Image.fromarray(np.pad(a, 2, mode='wrap')).resize(
                (n, n), Image.Resampling.BICUBIC, box=(2, 2, w + 2, h + 2)
            )
        )

    grain = field(n // 2, 10) * 0.55 + field(64, 6) * 0.45
    fine = field(128)
    wood_rgb = np.zeros((n, n, 3), dtype='f')
    wood_rgb[..., 0] = 56 + 9 * grain + 4 * fine
    wood_rgb[..., 1] = 43 + 7 * grain + 3 * fine
    wood_rgb[..., 2] = 33 + 5 * grain + 3 * fine

    # Base PIL canvas from wood texture
    img = Image.fromarray(clip(wood_rgb, 0, 255).astype('uint8'), 'RGB')
    draw = ImageDraw.Draw(img)

    # Height & metallic masks for carved recessed border + metallic bronze lettering
    h_img = Image.new('L', (n, n), 140)
    h_draw = ImageDraw.Draw(h_img)
    m_img = Image.new('L', (n, n), 0)
    m_draw = ImageDraw.Draw(m_img)

    gold = (224, 192, 118)
    gold_dim = (196, 166, 102)
    border_col = (182, 152, 92)
    shield_bg = (96, 62, 42)
    shield_green = (44, 72, 48)
    snow = (232, 224, 206)

    def draw_arrowhead(cx, cy, sx, sy):
        pts = [
            (cx - 0.82 * sx, cy - 0.92 * sy),
            (cx + 0.82 * sx, cy - 0.92 * sy),
            (cx + 0.95 * sx, cy - 0.20 * sy),
            (cx + 0.62 * sx, cy + 0.48 * sy),
            (cx, cy + 1.00 * sy),
            (cx - 0.62 * sx, cy + 0.48 * sy),
            (cx - 0.95 * sx, cy - 0.20 * sy),
        ]
        draw.polygon(pts, fill=shield_bg, outline=gold)
        h_draw.polygon(pts, fill=215, outline=245)
        m_draw.polygon(pts, fill=60, outline=210)
        # Mountain peak silhouette inside arrowhead
        mtn = [
            (cx - 0.56 * sx, cy + 0.34 * sy),
            (cx - 0.14 * sx, cy - 0.22 * sy),
            (cx + 0.08 * sx, cy + 0.02 * sy),
            (cx + 0.32 * sx, cy - 0.32 * sy),
            (cx + 0.58 * sx, cy + 0.34 * sy),
        ]
        draw.polygon(mtn, fill=shield_green)
        peak = [
            (cx + 0.20 * sx, cy - 0.16 * sy),
            (cx + 0.32 * sx, cy - 0.32 * sy),
            (cx + 0.43 * sx, cy - 0.14 * sy),
        ]
        draw.polygon(peak, fill=snow)
        # Small stylized pine tree
        for k in range(3):
            ty = cy + (0.04 + k * 0.16) * sy
            tw = (0.14 + k * 0.06) * sx
            draw.polygon(
                [(cx - 0.22 * sx, ty - 0.18 * sy), (cx - 0.22 * sx - tw, ty + 0.04 * sy), (cx - 0.22 * sx + tw, ty + 0.04 * sy)],
                fill=(30, 56, 34),
            )
        f_tiny = load_serif_font(max(12, int(sy * 0.26)), bold=True)
        draw.text((cx, cy - 0.60 * sy), 'NPS', fill=gold, font=f_tiny, anchor='mm')

    # --- TOP HALF (PIL y in [0, n/2] -> glTF UV v in [0.5, 1.0]): LAUREL GATE NATIONAL PARK ---
    pad = int(n * 0.035)
    top_box = [pad, pad, n - pad, n // 2 - pad]
    draw.rectangle(top_box, outline=border_col, width=max(3, n // 160))
    h_draw.rectangle(top_box, outline=235, width=max(3, n // 160))
    m_draw.rectangle(top_box, outline=190, width=max(3, n // 160))

    draw_arrowhead(int(n * 0.16), int(n * 0.25), n * 0.085, n * 0.145)
    # Vertical brass divider line
    div_x = int(n * 0.285)
    draw.line([(div_x, int(n * 0.08)), (div_x, int(n * 0.42))], fill=gold_dim, width=max(3, n // 220))
    m_draw.line([(div_x, int(n * 0.08)), (div_x, int(n * 0.42))], fill=210, width=max(3, n // 220))

    f_main = load_serif_font(int(n * 0.082), bold=True)
    f_sub = load_serif_font(int(n * 0.056), bold=True)
    f_small = load_serif_font(int(n * 0.030), bold=False)

    for dr, fill_main, fill_sub, fill_small in (
        (draw, gold, gold, gold_dim),
        (h_draw, 240, 232, 215),
        (m_draw, 220, 210, 175),
    ):
        dr.text((int(n * 0.635), int(n * 0.165)), 'LAUREL GATE', fill=fill_main, font=f_main, anchor='mm')
        dr.text((int(n * 0.635), int(n * 0.290)), 'NATIONAL PARK', fill=fill_sub, font=f_sub, anchor='mm')
        dr.text((int(n * 0.635), int(n * 0.395)), 'SMOKY MOUNTAIN GATEWAY  ·  ELEV. 1,352 FT', fill=fill_small, font=f_small, anchor='mm')

    # --- BOTTOM HALF (PIL y in [n/2, n] -> glTF UV v in [0.0, 0.5]): SUGARLANDS VISITOR CENTER ---
    bot_box = [pad, n // 2 + pad, n - pad, n - pad]
    draw.rectangle(bot_box, outline=border_col, width=max(3, n // 160))
    h_draw.rectangle(bot_box, outline=235, width=max(3, n // 160))
    m_draw.rectangle(bot_box, outline=190, width=max(3, n // 160))

    draw_arrowhead(int(n * 0.16), int(n * 0.75), n * 0.080, n * 0.135)
    draw.line([(div_x, int(n * 0.58)), (div_x, int(n * 0.92))], fill=gold_dim, width=max(3, n // 220))
    m_draw.line([(div_x, int(n * 0.58)), (div_x, int(n * 0.92))], fill=210, width=max(3, n // 220))

    f_lodge1 = load_serif_font(int(n * 0.066), bold=True)
    f_lodge2 = load_serif_font(int(n * 0.052), bold=True)
    for dr, fill_main, fill_sub, fill_small in (
        (draw, gold, gold, gold_dim),
        (h_draw, 240, 232, 215),
        (m_draw, 220, 210, 175),
    ):
        dr.text((int(n * 0.635), int(n * 0.665)), 'SUGARLANDS', fill=fill_main, font=f_lodge1, anchor='mm')
        dr.text((int(n * 0.635), int(n * 0.775)), 'VISITOR CENTER', fill=fill_sub, font=f_lodge2, anchor='mm')
        dr.text((int(n * 0.635), int(n * 0.880)), 'NATIONAL PARK HEADQUARTERS', fill=fill_small, font=f_small, anchor='mm')

    rgb = np.asarray(img, dtype='f')
    # Add subtle weathering and wood grain into the painted surface
    weath = clip(0.92 + 0.08 * grain - 0.06 * np.maximum(0.0, fine - 0.4), 0.72, 1.06)
    rgb = rgb * weath[..., None]

    h = (np.asarray(h_img, dtype='f') / 255.0) * 1.1 + 0.12 * grain + 0.05 * fine
    metal = (np.asarray(m_img, dtype='f') / 255.0) * 0.78
    rough = clip(0.76 - 0.36 * metal + 0.06 * fine, 0.25, 0.94)
    ao = clip(1.0 - 0.12 * (1.0 - np.asarray(h_img, dtype='f') / 255.0), 0.72, 1.0)

    du = np.roll(h, 1, 1) - np.roll(h, -1, 1)
    dv = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    norm = np.stack([du, dv, 1.45 + 0 * x], 2)
    norm = norm / np.linalg.norm(norm, axis=2, keepdims=True)
    orm = np.stack([ao, rough, metal], 2)
    return [clip(a, 0, 255).astype('uint8') for a in (rgb, 127.5 * (1 + norm), orm * 255)], None


def texture(kind, n):
    """Procedural periodic PBR maps: (Color, Normal, ORM) + optional Emissive."""
    if kind == 'park_sign':
        return make_sign_atlas(n)

    r = np.random.default_rng(9400 + sum(map(ord, kind)) * 17)
    y, x = np.mgrid[0:n, 0:n].astype('f') / n

    def field(w, h=None):
        h = h or w
        a = r.standard_normal((h, w), dtype='f')
        return np.asarray(
            Image.fromarray(np.pad(a, 2, mode='wrap')).resize(
                (n, n), Image.Resampling.BICUBIC, box=(2, 2, w + 2, h + 2)
            )
        )

    cloud = field(5)
    med = field(19)
    fine = field(85)
    grit = field(min(n, 512))
    fb = 0.45 * cloud + 0.32 * med + 0.18 * fine + 0.11 * grit

    def mix(a, b, w):
        return np.array(a, 'f') + (np.array(b, 'f') - np.array(a, 'f')) * clip(w, 0, 1)[..., None]

    def add(rgb, v):
        return np.array(rgb, 'f') + v[..., None]

    def ridge(u):
        return np.abs((u + 0.5) % 1.0 - 0.5)

    def marks(count, length, width=1):
        mask = Image.new('L', (n, n))
        pen = ImageDraw.Draw(mask)
        for _ in range(count):
            a, b = r.random(2) * n
            dx, dy = r.normal(size=2) * length
            pen.line((a, b, a + dx, b + dy), int(r.uniform(55, 250)), width)
        return np.asarray(mask, dtype='f') / 255.0

    metal = 0.0 * x
    ao = 1.0 + 0.0 * x
    rough = 0.82 + 0.06 * fb
    h = 0.14 * med + 0.10 * fine + 0.06 * grit
    emissive = None
    pits = clip((-fine - 0.55 * grit - 1.55) * 1.65, 0, 1)
    streak = field(120, 6) * 0.48 + field(40, 3) * 0.55
    stain = clip(streak * 0.45 + cloud * 0.28 - 0.22, 0, 1)

    if kind == 'river_cobble':
        # Rounded stacked Appalachian river cobbles with deep dark recessed mortar
        fu, fv = 7, 13
        u, v = x * fu, y * fv
        near = np.full_like(x, 9.0)
        second = np.full_like(x, 9.0)
        val = np.zeros_like(x)
        warm = np.zeros_like(x)
        lut = r.uniform(0.12, 0.88, (fu, fv, 4)).astype('f')
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                a = np.floor(u) + i
                b = np.floor(v) + j
                q = lut[a.astype(int) % fu, b.astype(int) % fv]
                # Elliptical distance (cobbles wider horizontally than vertically)
                du_c = (u - a - q[:, :, 0]) * 0.82
                dv_c = (v - b - q[:, :, 1]) * 1.18
                dist = np.hypot(du_c, dv_c)
                closer = dist < near
                val = np.where(closer, q[:, :, 2] * 2.0 - 1.0, val)
                warm = np.where(closer, q[:, :, 3] * 2.0 - 1.0, warm)
                second = np.minimum(second, np.maximum(near, dist))
                near = np.minimum(near, dist)
        gap = (second - near) + 0.025 * fine
        cobble = clip((gap - 0.055) * 8.5, 0, 1)
        dome = clip(1.0 - (near / 0.56) ** 2, 0, 1)
        stone_base = np.zeros((n, n, 3), dtype='f')
        stone_base[..., 0] = 128 + 26 * val + 14 * warm + 13 * fb + 6 * grit
        stone_base[..., 1] = 122 + 23 * val + 8 * warm + 12 * fb + 6 * grit
        stone_base[..., 2] = 111 + 20 * val - 6 * warm + 11 * fb + 5 * grit
        mortar_col = add((64, 60, 54), 10 * fb + 5 * grit)
        rgb = mix(mortar_col, stone_base, cobble)
        moss = clip(0.50 * cloud + 0.35 * med + 0.25 * (1.0 - cobble) - 0.34, 0, 1)
        rgb = mix(rgb, add((58, 70, 44), 9 * grit), 0.52 * moss)
        rgb = add(rgb, -14 * stain)
        h = -0.55 * (1.0 - cobble) + 1.35 * cobble * (0.35 + 0.65 * dome) + 0.12 * fine + 0.06 * grit
        ao = clip(0.45 + 0.55 * cobble - 0.14 * moss, 0.35, 1.0)
        rough = clip(0.84 - 0.10 * dome + 0.07 * med, 0.62, 0.96)

    elif kind == 'dressed_granite':
        # Historic 1930s CCC dressed Appalachian sandstone/granite ashlar masonry
        fu, fv = 5, 11
        v = y * fv + 0.020 * fine + 0.012 * grit
        u = x * fu + 0.5 * (np.floor(v) % 2) + 0.018 * med + 0.010 * grit
        d = np.minimum(ridge(u) * 1.9, ridge(v))
        iv = np.floor(v).astype(int) % fv
        iu = np.floor(u).astype(int) % fu
        val = r.uniform(-0.34, 0.34, (fv, fu))[iv, iu]
        hue = r.uniform(-0.28, 0.28, (fv, fu))[iv, iu]
        edge = clip((d - 0.015) * 15.0, 0, 1)
        recess = 1.0 - clip((d - 0.010) * 24.0, 0, 1)
        rgb = np.zeros((n, n, 3), dtype='f')
        rgb[..., 0] = 139 + 25 * val + 12 * hue + 14 * fb + 7 * grit
        rgb[..., 1] = 132 + 23 * val + 7 * hue + 13 * fb + 7 * grit
        rgb[..., 2] = 120 + 20 * val - 8 * hue + 11 * fb + 6 * grit
        rgb = add(rgb, -24 * (1.0 - edge) - 32 * recess - 14 * stain - 9 * streak)
        moss = clip(0.48 * cloud + 0.35 * med + 0.22 * fine + 0.24 * recess - 0.44, 0, 1)
        rgb = mix(rgb, add((60, 72, 46), 8 * grit), 0.58 * moss)
        h = 1.38 * edge - 0.55 * recess + 0.24 * val + 0.14 * med + 0.10 * fine + 0.06 * grit
        ao = clip((1.0 - 0.42 * (1.0 - edge)) * (1.0 - 0.36 * recess - 0.14 * moss), 0.35, 1.0)
        rough = clip(0.82 + 0.07 * med + 0.04 * fine - 0.06 * moss, 0.65, 0.96)

    elif kind == 'dark_timber':
        # Rough-hewn dark-stained Appalachian cedar / oak timber
        flow = x + 0.012 * field(7, 4) + 0.006 * field(24, 3)
        fibre = field(n // 2, 7) * 0.58 + field(96, 5) * 0.65
        grain = np.sin(flow * tau * 68.0 + fibre * 1.4)
        cracks = clip((fibre - 1.45) * 2.6, 0, 1)
        plank = clip(1.1 - ridge(x * 4.0) * 44.0, 0, 1)
        rgb = add((96, 72, 54), 14 * fb + 13 * fibre + 7 * grain + 5 * grit - 42 * cracks - 24 * plank - 12 * stain)
        h = 0.24 * fibre + 0.16 * grain - 0.75 * cracks - 0.40 * plank + 0.07 * grit
        ao = clip(1.0 - 0.28 * cracks - 0.22 * plank, 0.45, 1.0)
        rough = clip(0.79 + 0.08 * fibre + 0.05 * fb, 0.62, 0.95)

    elif kind == 'cedar_shingle':
        # Staggered weathered Appalachian cedar roof shakes
        courses = 16
        cols = 11
        v = y * courses
        row_id = np.floor(v).astype(int) % courses
        u = x * cols + (0.37 * row_id) % 1.0
        col_id = np.floor(u).astype(int) % cols
        shingle_val = r.uniform(-0.35, 0.35, (courses, cols))[row_id, col_id]
        lap = v % 1.0
        lap_edge = clip(lap * 14.0, 0, 1)
        tab_gap = clip((ridge(u) - 0.018) * 32.0, 0, 1)
        wood_grain = field(n // 2, 16) * 0.55 + field(80, 12) * 0.45
        rgb = add((82, 67, 56), 22 * shingle_val + 12 * fb + 9 * wood_grain - 34 * (1.0 - lap_edge) - 26 * (1.0 - tab_gap))
        moss = clip(0.55 * cloud + 0.32 * med + 0.28 * (1.0 - lap_edge) - 0.45, 0, 1)
        rgb = mix(rgb, add((58, 70, 44), 8 * grit), 0.46 * moss)
        h = 0.95 * lap * tab_gap - 0.45 * (1.0 - tab_gap) + 0.14 * wood_grain + 0.06 * grit
        ao = clip(0.52 + 0.48 * lap_edge - 0.26 * (1.0 - tab_gap), 0.35, 1.0)
        rough = clip(0.86 + 0.06 * wood_grain, 0.70, 0.97)

    elif kind == 'asphalt_deck':
        # US-441 weathered bridge deck with double-yellow centerline + white fog lines + tire wear
        # U runs along bridge X (length), V runs across bridge Z (width, 0..1 across 13m clear road)
        agg = field(min(n, 512)) * 0.65 + field(180) * 0.35
        wear_l = np.exp(-((y - 0.28) / 0.085) ** 2)
        wear_r = np.exp(-((y - 0.72) / 0.085) ** 2)
        tracks = clip(wear_l + wear_r, 0, 1)
        cracks = marks(160, n * 0.045, width=1)
        scuffs = marks(90, n * 0.025, width=2)
        rgb = add((74, 78, 84), 10 * fb + 11 * agg - 14 * tracks - 20 * cracks - 12 * scuffs)
        # Edge dust / curb grime near y=0 and y=1
        curb_dirt = clip(1.0 - np.minimum(y, 1.0 - y) * 14.0 + 0.18 * fb, 0, 1)
        rgb = mix(rgb, add((94, 88, 76), 10 * agg), 0.58 * curb_dirt)
        # Faded US-441 double-yellow centerline (around y = 0.5)
        yline1 = clip(1.0 - np.abs(y - 0.484) * 145.0, 0, 1)
        yline2 = clip(1.0 - np.abs(y - 0.516) * 145.0, 0, 1)
        paint_wear = clip(0.82 + 0.35 * fb - 0.55 * cracks - 0.30 * scuffs, 0.22, 0.96)
        rgb = mix(rgb, add((196, 152, 62), 10 * agg), clip(yline1 + yline2, 0, 1) * paint_wear * 0.82)
        # White edge fog lines (y = 0.065 and y = 0.935)
        wline = clip(1.0 - np.abs(y - 0.065) * 130.0, 0, 1) + clip(1.0 - np.abs(y - 0.935) * 130.0, 0, 1)
        rgb = mix(rgb, add((186, 184, 174), 10 * agg), clip(wline, 0, 1) * paint_wear * 0.76)
        h = 0.16 * agg - 0.42 * cracks - 0.08 * tracks + 0.06 * curb_dirt
        ao = clip(1.0 - 0.20 * cracks - 0.14 * curb_dirt, 0.65, 1.0)
        rough = clip(0.86 - 0.12 * tracks + 0.05 * agg, 0.64, 0.96)

    elif kind == 'concrete_cast':
        # Board-formed poured reinforced military concrete
        course = y * 4.0
        joint = clip(1.22 - ridge(course) * 76.0 + 0.08 * fine, 0, 1)
        bleed = np.exp(-16.0 * (course % 1.0)) * clip(0.75 + 0.25 * streak + 0.10 * fine, 0, 1)
        ties = clip(1.20 - 18.0 * np.hypot(ridge(x * 5.0), ridge(y * 6.0 - 0.30)), 0, 1)
        trails = 0.60 * field(76, 2) + 0.40 * field(210, 3)
        scores = marks(220, n * 0.025)
        rgb = add((146, 142, 132), 15 * fb + 8 * grit - 28 * pits - 22 * stain - 13 * trails - 28 * joint - 24 * bleed - 36 * ties - 16 * scores)
        ao = clip(1.0 - 0.30 * joint - 0.16 * bleed - 0.34 * ties - 0.14 * pits, 0.42, 1.0)
        h = 1.15 * h - 0.68 * joint - 0.78 * ties - 0.42 * pits - 0.22 * scores
        rough = clip(0.85 + 0.06 * fb, 0.68, 0.96)

    elif kind == 'burlap_jute':
        u = x * 78.0 + 0.11 * med
        v = y * 70.0 + 0.11 * field(21)
        warp = np.cos(tau * u)
        weft = np.cos(tau * v)
        t = 0.5 + 0.5 * np.sin(pi * u) * np.sin(pi * v)
        weave = (warp * t + weft * (1.0 - t)) * 0.60 + 0.24 * (warp + weft)
        side = ridge(y * 2.0 + 0.005 * med) * 0.5
        end = np.abs(x - 0.05 + 0.002 * fine)
        dist = np.minimum(side, end)
        seam = clip(1.0 - (dist / 0.020) ** 2, 0, 1)
        stitch = np.where(side < end, x * 42.0 + y * 3.0, y * 38.0 + x * 3.0)
        thread = seam * clip(1.25 - ridge(stitch) * 4.6, 0, 1)
        fold = np.exp(-np.abs(dist - 0.022) * 160.0)
        rgb = add((146, 132, 98), 15 * fb + 25 * weave + 6 * grit - 38 * seam + 55 * thread - 34 * fold)
        h = 0.92 * weave + 0.09 * grit + 0.88 * seam + 1.25 * thread - 0.72 * fold
        ao = clip(1.0 - 0.36 * fold - 0.12 * (1.0 - weave) - 0.14 * (seam - thread), 0.45, 1.0)
        rough = clip(0.95 - 0.03 * weave, 0.82, 0.99)

    elif kind == 'earth_moss':
        # Appalachian forest soil, mossy turf, and autumn russet pine needles
        dirt = add((88, 72, 54), 16 * fb + 10 * grit - 16 * pits)
        moss_m = clip(0.55 * cloud + 0.38 * med + 0.22 * fine + 0.10, 0, 1)
        rgb = mix(dirt, add((64, 78, 46), 12 * fine + 8 * grit), 0.72 * moss_m)
        needles = clip(field(140) * 0.65 + field(60) * 0.45 - 0.52, 0, 1)
        rgb = mix(rgb, add((138, 86, 46), 12 * grit), 0.55 * needles)
        h = 0.35 * cloud + 0.28 * med + 0.22 * fine + 0.14 * grit - 0.30 * pits
        ao = clip(1.0 - 0.25 * pits - 0.14 * (1.0 - moss_m), 0.55, 1.0)
        rough = clip(0.94 + 0.04 * fb, 0.82, 0.99)

    elif kind == 'iron_steel':
        scratch = marks(n, n * 0.015)
        run = 0.62 * field(120, 3) + 0.38 * field(48, 2)
        rust = clip(0.18 + 0.14 * fb + 0.12 * run + 0.36 * clip(run - 0.6, 0, 1), 0, 0.88)
        rgb = mix(add((64, 67, 70), 9 * fb + 5 * grit), add((108, 72, 48), 9 * fine + 6 * grit), rust)
        rgb = mix(rgb, (148, 146, 140), scratch * 0.42)
        metal = clip(0.76 * (1.0 - 0.92 * rust) + 0.22 * scratch, 0.05, 0.94)
        rough = clip(0.46 + 0.38 * rust - 0.16 * scratch + 0.05 * fb, 0.22, 0.92)
        h = 0.18 * rust + 0.08 * fine - 0.20 * scratch
        ao = clip(1.0 - 0.16 * rust, 0.65, 1.0)

    else:
        assert kind == 'amber_glass', f'Unknown material kind: {kind}'
        # Restrained warm amber glowing interior windows (#E89A3C)
        # Subtle warm core gradient + cozy interior drapery shadow variation
        cx_g = 1.0 - 1.55 * (x - 0.5) ** 2
        cy_g = 1.0 - 1.15 * (y - 0.52) ** 2
        glow = clip(cx_g * cy_g + 0.14 * cloud + 0.08 * med, 0.35, 1.0)
        rgb = np.zeros((n, n, 3), dtype='f')
        rgb[..., 0] = 236 * glow + 16 * fine
        rgb[..., 1] = 158 * (glow ** 1.15) + 10 * fine
        rgb[..., 2] = 66 * (glow ** 1.35) + 6 * fine
        # Emissive map in warm #E89A3C amber
        em = np.zeros((n, n, 3), dtype='f')
        em[..., 0] = 244 * glow
        em[..., 1] = 162 * (glow ** 1.12)
        em[..., 2] = 64 * (glow ** 1.30)
        emissive = clip(em, 0, 255).astype('uint8')
        metal = 0.06 + 0.0 * x
        rough = 0.16 + 0.05 * fb
        h = 0.02 * med
        ao = 1.0 + 0.0 * x

    du = np.roll(h, 1, 1) - np.roll(h, -1, 1)
    dv = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    norm = np.stack([du, dv, 1.55 + 0 * x], 2)
    norm = norm / np.linalg.norm(norm, axis=2, keepdims=True)
    orm = np.stack([ao, rough, metal], 2)
    maps = [clip(a, 0, 255).astype('uint8') for a in (rgb, 127.5 * (1 + norm), orm * 255)]
    return maps, emissive


def pack_jpeg(data, name, colorspace='sRGB', quality=86, subsampling=2):
    buf = io.BytesIO()
    Image.fromarray(data).save(buf, 'JPEG', optimize=True, quality=quality, subsampling=subsampling)
    raw = buf.getvalue()
    h_px, w_px = data.shape[:2]
    img = bpy.data.images.new(name, w_px, h_px, alpha=False)
    img.filepath_raw = name + '.jpg'
    img.pack(data=raw, data_len=len(raw))
    img.source = 'FILE'
    img.colorspace_settings.name = colorspace
    return img


def material(kind):
    if kind in mats:
        return mats[kind]
    res = mat_res.get(kind, 1024)
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    link = m.node_tree.links.new
    bs = nodes.get('Principled BSDF')

    (col_data, norm_data, orm_data), em_data = texture(kind, res)

    q_col = 90 if kind == 'park_sign' else 85
    q_norm = 90 if res == 512 else 86
    q_orm = 84

    col_img = pack_jpeg(col_data, f'{kind}_Color', 'sRGB', quality=q_col, subsampling=0 if kind == 'park_sign' else 2)
    norm_img = pack_jpeg(norm_data, f'{kind}_Normal', 'Non-Color', quality=q_norm, subsampling=0 if res == 512 else 2)
    orm_img = pack_jpeg(orm_data, f'{kind}_ORM', 'Non-Color', quality=q_orm, subsampling=2)

    n_col = nodes.new('ShaderNodeTexImage')
    n_col.image = col_img
    link(n_col.outputs[0], bs.inputs['Base Color'])

    n_norm = nodes.new('ShaderNodeTexImage')
    n_norm.image = norm_img
    nmap = nodes.new('ShaderNodeNormalMap')
    link(n_norm.outputs[0], nmap.inputs['Color'])
    link(nmap.outputs[0], bs.inputs['Normal'])

    n_orm = nodes.new('ShaderNodeTexImage')
    n_orm.image = orm_img
    sep = nodes.new('ShaderNodeSeparateColor')
    link(n_orm.outputs[0], sep.inputs[0])
    link(sep.outputs[1], bs.inputs['Roughness'])
    link(sep.outputs[2], bs.inputs['Metallic'])

    if em_data is not None:
        em_img = pack_jpeg(em_data, f'{kind}_Emissive', 'sRGB', quality=88, subsampling=2)
        n_em = nodes.new('ShaderNodeTexImage')
        n_em.image = em_img
        link(n_em.outputs[0], bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value = 1.0

    mats[kind] = m
    return m


# ---------------------------------------------------------------------------
# Procedural geometry primitives (Blender Z-up; export_yup=True maps +Z->+Y, -Y->+Z)
# ---------------------------------------------------------------------------

current_obj = None


def start(name, seed, res_overrides=None):
    global asset, batches, mats, mat_res, current_obj
    asset = name
    rng.seed(seed)
    batches = {}
    mats = {}
    mat_res = dict(res_overrides or {})
    current_obj = None
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_group(name=None):
    global current_obj
    current_obj = name


def face(points, mat, c=WHITE, uv=None, normals=None, colors=None, obj_name=None):
    p = list(map(V, points))
    grp = obj_name if obj_name is not None else (current_obj or f'{asset}_{mat}')
    data = batches.setdefault((grp, mat), [])
    for i in range(1, len(p) - 1):
        ids = (0, i, i + 1)
        a, b, d = (p[k] for k in ids)
        no = (b - a).cross(d - a)
        if no.length < 1e-8:
            continue
        no.normalize()
        coords = [uv[k] for k in ids] if uv else None
        if coords:
            (l, m_), (u, v), (s, t) = coords
            if abs((u - l) * (t - m_) - (s - l) * (v - m_)) < 1e-9:
                coords = None
        if not coords:
            axis = max(range(3), key=lambda j: abs(no[j]))
            u_ax, v_ax = ((1, 2), (0, 2), (0, 1))[axis]
            if mat == 'dark_timber' and axis == 2:
                u_ax, v_ax = 1, 0
            sc = SCALE[mat]
            coords = [(q[u_ax] / sc, q[v_ax] / sc) for q in (a, b, d)]
        data.append((
            (a, b, d),
            coords,
            tuple(normals[k] for k in ids) if normals else (no, no, no),
            tuple(colors[k] for k in ids) if colors else (c, c, c),
        ))


def basis(w):
    w = V(w).normalized()
    u = (Z if abs(w.z) < 0.94 else Y).cross(w).normalized()
    return u, w.cross(u), w


def rect(w, h, b=0.0):
    x, y = w * 0.5, h * 0.5
    b = min(b, 0.85 * x, 0.85 * y)
    if b <= 0.0:
        return [(-x, -y), (x, -y), (x, y), (-x, y)]
    return [
        (-x + b, -y), (x - b, -y), (x, -y + b), (x, y - b),
        (x - b, y), (-x + b, y), (-x, y - b), (-x, -y + b),
    ]


def section(a, b, poly, mat, c=WHITE, u=None, cap=True):
    a, b = V(a), V(b)
    if (b - a).length < 1e-6:
        return
    e, f, w = basis(b - a)
    if u is not None:
        f = w.cross(V(u)).normalized()
        e = f.cross(w)
    ring = [e * s + f * t for s, t in poly]
    offset = 0.0
    sc = SCALE[mat]
    for i, j in zip(range(-1, len(poly) - 1), range(len(poly))):
        uv = None
        if mat in ('dark_timber', 'cedar_shingle'):
            end = offset + (ring[i] - ring[j]).length / sc
            length = (b - a).length / sc
            uv = [(offset, 0.0), (end, 0.0), (end, length), (offset, length)]
            offset = end
        face([a + ring[i], a + ring[j], b + ring[j], b + ring[i]], mat, c, uv)
    if cap:
        for tri in geometry.tessellate_polygon([[V((s, t, 0.0)) for s, t in poly]]):
            l, m_, h = [V(poly[i]) for i in tri]
            if abs((m_ - l).cross(h - l)) < 1e-9:
                continue
            face([a + ring[i] for i in reversed(tri)], mat, c)
            face([b + ring[i] for i in tri], mat, c)


def beam(a, b, width, depth, mat, c=WHITE, bev=0.0, u=None, cap=True):
    section(a, b, rect(width, depth, bev), mat, c, u, cap=cap)


def box(p, size, mat, c=WHITE, bev=0.0, az=0.0):
    w, d, h = size
    p = V(p)
    beam(p - Z * (h * 0.5), p + Z * (h * 0.5), w, d, mat, c, bev, (cos(az), sin(az), 0.0))


def taper_prism(p0, p1, w0, d0, w1, d1, mat, c=WHITE, bev=0.0):
    """Vertical tapered rectangular prism from z=p0.z to z=p1.z."""
    p0, p1 = V(p0), V(p1)
    poly0 = rect(w0, d0, bev)
    poly1 = rect(w1, d1, bev)
    r0 = [p0 + V((s, t, 0.0)) for s, t in poly0]
    r1 = [p1 + V((s, t, 0.0)) for s, t in poly1]
    n = len(r0)
    for i in range(n):
        j = (i + 1) % n
        face([r0[i], r0[j], r1[j], r1[i]], mat, c)
    face(r0[::-1], mat, c)
    face(r1, mat, c)


def lathe(a, axis, rings, mat, c=WHITE, n=10, smooth=True, caps=True):
    e, f, w = basis(axis)
    a = V(a)
    dirs = [e * cos(i * tau / n) + f * sin(i * tau / n) for i in range(n)]
    sc = SCALE[mat]
    rep = max(0.15, tau * max(r for _, r in rings) / sc)
    for (z0, r0), (z1, r1) in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            q, s = dirs[i], dirs[j]
            nr = [(d * (z1 - z0) + w * (r0 - r1)).normalized() for d in (q, s, s, q)] if smooth else None
            l, hi = i * rep / n, (i + 1) * rep / n
            face(
                [a + w * z0 + q * r0, a + w * z0 + s * r0, a + w * z1 + s * r1, a + w * z1 + q * r1],
                mat, c, [(l, z0 / sc), (hi, z0 / sc), (hi, z1 / sc), (l, z1 / sc)], nr,
            )
    if caps:
        ends = [(rings[0], reversed(dirs)), (rings[-1], dirs)]
        for (z_, r_), order in (ends[1:] if caps == 'top' else ends):
            if r_ > 1e-4:
                face([a + w * z_ + d * r_ for d in order], mat, c)


def rod(a, b, r, mat, c=WHITE, n=8, smooth=True):
    vec = V(b) - V(a)
    if vec.length < 1e-6:
        return
    lathe(a, vec, [(0.0, r), (vec.length, r)], mat, c, n, smooth)


def cobble_stone(p, rad, mat='river_cobble', c=WHITE, n=7, smooth=True):
    """Organic river-worn cobble / boulder with smooth rounded normals."""
    x, y, z = p
    rx, ry, rz = rad
    rows = []
    profile = [(-0.82, 0.56), (-0.30, 0.96), (0.30, 0.94), (0.78, 0.58)]
    for kz, sr in profile:
        pts = []
        for j in range(n):
            a = tau * (j + 0.14 * kz + rand(-0.08, 0.08)) / n
            scale_r = sr * rand(0.86, 1.12)
            pts.append(V((
                x + rx * scale_r * cos(a),
                y + ry * scale_r * sin(a),
                max(0.0, z + rz * (kz + rand(-0.06, 0.06))),
            )))
        rows.append(pts)
    ctr = V((x, y, z))
    def nrm(pt):
        d = pt - ctr
        return V((d.x / max(1e-4, rx * rx), d.y / max(1e-4, ry * ry), d.z / max(1e-4, rz * rz))).normalized()
    for lo, hi in zip(rows, rows[1:]):
        for j in range(n):
            k = (j + 1) % n
            q = [lo[j], lo[k], hi[k], hi[j]]
            face(q, mat, c, normals=[nrm(pt) for pt in q] if smooth else None)
    bot = V((x, y, max(0.0, z - rz)))
    top = V((x, y, z + rz))
    for j in range(n):
        k = (j + 1) % n
        qb = [rows[0][k], rows[0][j], bot]
        qt = [rows[-1][j], rows[-1][k], top]
        face(qb, mat, c, normals=[nrm(pt) for pt in qb] if smooth else None)
        face(qt, mat, c, normals=[nrm(pt) for pt in qt] if smooth else None)


def sandbag(p, length, width, height, az, c=BURLAP_LIGHT, n=7):
    """Sculpted compressed burlap sandbag with sewn end and gathered neck."""
    u = V((cos(az), sin(az), 0.0))
    v = V((-sin(az), cos(az), 0.0))
    rings = [
        (-1.00, 0.80, 0.14),
        (-0.84, 0.94, 0.76),
        (-0.42, 1.02, 0.98),
        (0.05, 0.98, 0.95),
        (0.55, 0.93, 0.86),
        (0.82, 0.22, 0.22),
        (1.00, 0.40, 0.34),
    ]
    rows, cols = [], []
    bow = rand(-0.025, 0.025)
    twist = rand(-0.14, 0.14)

    def pwr(a, b):
        return math.copysign(abs(a) ** b, a)

    for i, (s, breadth, loft) in enumerate(rings):
        row, sh = [], []
        for j in range(n):
            a = tau * j / n
            side, up = cos(a), sin(a)
            fold = sin(3 * a + 5 * s) * (0.14 if s > 0.70 or s < -0.82 else 0.04)
            yy = width * 0.5 * breadth * pwr(side, 0.52) * (1.0 + fold) + bow * (1.0 - s * s)
            zz = loft * pwr(up, 0.50) * (1.0 + fold + rand(-0.04, 0.04))
            zz += 0.16 * s * s + twist * s * side - 0.08 * (1.0 - s * s)
            along = s + 0.02 * sin(3 * a + s)
            pt = V(p) + u * (0.5 * length * along) + v * yy + Z * (height * 0.5 * zz)
            pt.z = max(0.002, pt.z)
            row.append(pt)
            shade = (0.54 + 0.46 * smoothstep(-0.90, 0.25, up))
            if i == 5:
                shade *= 0.46
            elif i == 0:
                shade *= 0.72
            sh.append(tint(c, shade))
        rows.append(row)
        cols.append(sh)

    normals = []
    for i, row in enumerate(rows):
        ns = []
        for j in range(n):
            around = row[(j + 1) % n] - row[j - 1]
            along = rows[min(i + 1, len(rows) - 1)][j] - rows[max(i - 1, 0)][j]
            nr = around.cross(along)
            ns.append(nr.normalized() if nr.length > 1e-8 else Z)
        normals.append(ns)

    for i in range(len(rows) - 1):
        for j in range(n):
            k = (j + 1) % n
            idx = [(i, j), (i, k), (i + 1, k), (i + 1, j)]
            face(
                [rows[q][l] for q, l in idx],
                'burlap_jute', c,
                [((rings[q][0] + 1.0) * 0.5, t / n) for (q, _), t in zip(idx, (j, j + 1, j + 1, j))],
                [normals[q][l] for q, l in idx],
                [cols[q][l] for q, l in idx],
            )
    face(rows[0][::-1], 'burlap_jute', colors=cols[0][::-1])
    face(rows[-1], 'burlap_jute', colors=cols[-1])


def sandbag_wall(p0, p1, layers=3, bag_len=0.72, bag_w=0.40, bag_h=0.22, n=7):
    """Stack staggered courses of sculpted burlap sandbags from p0 to p1."""
    a, b = V(p0), V(p1)
    vec = b - a
    dist = vec.length
    if dist < 0.3:
        return
    u = vec.normalized()
    az = atan2(u.y, u.x)
    step = bag_len * 0.90
    for layer in range(layers):
        z_c = bag_h * 0.46 + layer * bag_h * 0.80
        stagger = (layer % 2) * (step * 0.48)
        t = stagger + bag_len * 0.45
        while t <= dist - bag_len * 0.35:
            pos = a + u * t + V((rand(-0.02, 0.02), rand(-0.02, 0.02), 0.0))
            pos.z = a.z + z_c
            col = tint(BURLAP_LIGHT if (layer + int(t * 3)) % 2 == 0 else BURLAP_DARK, rand(0.90, 1.04))
            sandbag(pos, bag_len * rand(0.95, 1.06), bag_w * rand(0.94, 1.05), bag_h * rand(0.94, 1.04), az + rand(-0.07, 0.07), col, n=n)
            t += step


def ground_skirt(cx, cy, rx, ry, height, mat='earth_moss', c=WHITE, n=32):
    """Organic grounded earth/cobble apron skirt reaching Z=0."""
    rows = []
    for rad in (0.35, 0.72, 1.0):
        row = []
        for i in range(n):
            a = i * tau / n
            f = lambda t: math.copysign(abs(t) ** 0.68, t)
            x = cx + rx * rad * f(cos(a)) * rand(0.96, 1.02)
            y = cy + ry * rad * f(sin(a)) * rand(0.96, 1.02)
            z = 0.0 if rad == 1.0 else height * (1.0 - 0.55 * rad) * rand(0.84, 1.04)
            row.append(V((x, y, max(0.0, z))))
        rows.append(row)
    for j in range(n):
        face([V((cx, cy, height)), rows[0][j - 1], rows[0][j]], mat, c)
        for a, b in zip(rows, rows[1:]):
            face([a[j - 1], b[j - 1], b[j], a[j]], mat, c)
        face([V((cx, cy, 0.0)), rows[-1][j], rows[-1][j - 1]], mat, tint(c, 0.55))


def lantern(pos, bracket_dir):
    """Wrought-iron & warm amber-glass timber-brace lantern."""
    p = V(pos)
    d = V(bracket_dir).normalized()
    # Wall backplate & horizontal/diagonal wrought-iron scroll bracket
    wall_p = p - d * 0.42
    box(wall_p, (0.14, 0.14, 0.52), 'iron_steel', IRON_DARK, 0.015)
    beam(wall_p + Z * 0.18, p + Z * 0.18, 0.055, 0.055, 'iron_steel', IRON_DARK)
    beam(wall_p - Z * 0.16, p + Z * 0.14 - d * 0.10, 0.045, 0.045, 'iron_steel', IRON_DARK)
    # Lantern hood & base
    taper_prism(p + Z * 0.12, p + Z * 0.28, 0.42, 0.42, 0.10, 0.10, 'iron_steel', IRON_DARK, 0.01)
    box(p + Z * 0.30, (0.08, 0.08, 0.09), 'iron_steel', IRON_DARK)
    box(p - Z * 0.24, (0.34, 0.34, 0.06), 'iron_steel', IRON_DARK, 0.01)
    # Glowing warm amber glass core
    box(p - Z * 0.06, (0.26, 0.26, 0.34), 'amber_glass', WHITE)
    # 4 corner iron cage bars
    for sx in (-0.145, 0.145):
        for sy in (-0.145, 0.145):
            beam(p + V((sx, sy, -0.22)), p + V((sx, sy, 0.13)), 0.032, 0.032, 'iron_steel', IRON_DARK)


def pitched_roof_slab(cx, cy, z_eave, length_x, half_run_y, rise_z, thick=0.22, mat='cedar_shingle', c=WHITE, eaves_x=0.55, eaves_y=0.45):
    """Solid double-slope pitched gable roof with ridge cap & fascia trim."""
    hx = length_x * 0.5 + eaves_x
    hy = half_run_y + eaves_y
    slope_len = hypot(hy, rise_z)
    # Normal to +Y and -Y roof slopes
    nz_s = hy / slope_len
    ny_s = rise_z / slope_len
    for side in (-1.0, 1.0):
        # Outer eave & ridge corners
        e_lo = V((cx - hx, cy + side * hy, z_eave))
        e_hi = V((cx + hx, cy + side * hy, z_eave))
        r_lo = V((cx - hx, cy, z_eave + rise_z))
        r_hi = V((cx + hx, cy, z_eave + rise_z))
        off = V((0.0, side * ny_s, nz_s)) * thick
        # Subdivide along X for nice vertex AO shading
        segs = max(4, int(round(length_x / 3.0)))
        sc = SCALE[mat]
        for k in range(segs):
            t0, t1 = k / segs, (k + 1) / segs
            a0 = e_lo.lerp(e_hi, t0)
            a1 = e_lo.lerp(e_hi, t1)
            b0 = r_lo.lerp(r_hi, t0)
            b1 = r_lo.lerp(r_hi, t1)
            u0, u1 = t0 * (2 * hx) / sc, t1 * (2 * hx) / sc
            v0, v1 = 0.0, slope_len / sc
            if side > 0:
                face([a0 + off, a1 + off, b1 + off, b0 + off], mat, c, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
                face([b0, b1, a1, a0], 'dark_timber', tint(TIMBER_DARK, 0.72))
                face([a0, a1, a1 + off, a0 + off], 'dark_timber', TIMBER_DARK)
            else:
                face([b0 + off, b1 + off, a1 + off, a0 + off], mat, c, [(u0, v1), (u1, v1), (u1, v0), (u0, v0)])
                face([a0, a1, b1, b0], 'dark_timber', tint(TIMBER_DARK, 0.72))
                face([a1, a0, a0 + off, a1 + off], 'dark_timber', TIMBER_DARK)
        # Gable end bargeboard edges
        if side > 0:
            face([e_lo, e_lo + off, r_lo + off, r_lo], 'dark_timber', TIMBER_DARK)
            face([e_hi + off, e_hi, r_hi, r_hi + off], 'dark_timber', TIMBER_DARK)
        else:
            face([r_lo, r_lo + off, e_lo + off, e_lo], 'dark_timber', TIMBER_DARK)
            face([r_hi + off, r_hi, e_hi, e_hi + off], 'dark_timber', TIMBER_DARK)
    # Dark standing-seam metal ridge cap
    beam((cx - hx - 0.06, cy, z_eave + rise_z + thick * 1.06),
         (cx + hx + 0.06, cy, z_eave + rise_z + thick * 1.06), 0.34, 0.18, 'iron_steel', IRON_DARK, 0.04)


# ===========================================================================
# LANDMARK 1: park_gateway_arch.glb
# ===========================================================================
def build_park_gateway_arch():
    """Iconic Smoky Mountain stacked river-cobble entrance portal over US-441.
    glTF orientation:
      - Spans along X (clear drive-through opening X in [-8.2, +8.2] = 16.4 m wide,
        clear height Y in [0, 6.72 m] > 6.5 m!).
      - Traffic drives through along Z; primary front plaque faces +Z (Blender -Y),
        with matching reverse plaque facing -Z (Blender +Y).
    """
    start('park_gateway_arch', 4411, res_overrides={
        'dressed_granite': 512, 'cedar_shingle': 512, 'burlap_jute': 512,
        'earth_moss': 512, 'iron_steel': 512, 'amber_glass': 512,
    })

    CLEAR_HALF_X = 8.20   # 16.40 m clear road width (> 16.0 m!)
    PIER_X = 9.55         # Pier centerline (inner face at 9.55 - 1.32 = 8.23 m > 8.20 m!)
    BEAM_BOT_Z = 6.76     # Lowest overhead timber soffit (> 6.50 m!)

    # 1. Twin massive tapered stacked river-cobble piers + outer stone wing walls
    for sx in (-1.0, 1.0):
        px = sx * PIER_X
        # Subtle earth/gravel footing skirt strictly outside roadway (inner edge at |x| = 8.50 m > 8.20 m!)
        ground_skirt(px + sx * 0.88, 0.0, 1.88, 2.25, 0.14, 'earth_moss', (0.86, 0.84, 0.78), n=20)

        # Lower battered stone plinth (z: 0..2.20, inner face at |x| = 8.22)
        taper_prism((px, 0.0, 0.0), (px, 0.0, 2.20), 2.64, 2.74, 2.42, 2.50, 'river_cobble', WARM_STONE, 0.10)
        # Upper stone pier shaft (z: 2.20..6.55)
        taper_prism((px, 0.0, 2.20), (px, 0.0, 6.55), 2.42, 2.50, 2.08, 2.16, 'river_cobble', WARM_STONE, 0.09)
        # Dressed sandstone belt molding at mid-height & heavy pier cap slab
        box((px, 0.0, 2.24), (2.56, 2.66, 0.22), 'dressed_granite', COOL_STONE, 0.04)
        box((px, 0.0, 6.66), (2.52, 2.60, 0.28), 'dressed_granite', COOL_STONE, 0.05)

        # Real 3D inlaid river cobbles protruding subtly around pier faces (kept outside |x| >= 8.15!)
        for row in range(10):
            cz = 0.30 + row * 0.61
            t_h = cz / 6.55
            hw = 1.30 * (1.0 - 0.18 * t_h)
            hd = 1.34 * (1.0 - 0.18 * t_h)
            # Front (-Y) and rear (+Y) faces
            for sy in (-1.0, 1.0):
                for k in range(3):
                    ox = -hw * 0.66 + k * hw * 0.66 + rand(-0.07, 0.07)
                    rx = rand(0.24, 0.35)
                    ry = rand(0.14, 0.21)
                    rz = rand(0.16, 0.24)
                    cx = px + ox
                    if abs(cx) - rx < 8.16:
                        cx = sx * (8.16 + rx)
                    cobble_stone((cx, sy * (hd - 0.04), cz), (rx, ry, rz), 'river_cobble', tint(WARM_STONE, rand(0.76, 1.06)), n=5)
            # Outer side face (away from road)
            for k in range(3):
                oy = -hd * 0.66 + k * hd * 0.66 + rand(-0.07, 0.07)
                cobble_stone((px + sx * (hw - 0.04), oy, cz), (rand(0.15, 0.22), rand(0.24, 0.35), rand(0.16, 0.24)),
                             'river_cobble', tint(WARM_STONE, rand(0.76, 1.06)), n=5)
            # Inner road-facing side: low-profile flush cobbles strictly at |x| >= 8.16
            if row >= 1:
                for k in range(2):
                    oy = -hd * 0.42 + k * hd * 0.84 + rand(-0.06, 0.06)
                    rx = 0.10
                    cx = px - sx * (hw - 0.05)
                    if abs(cx) - rx < 8.16:
                        cx = sx * (8.16 + rx)
                    cobble_stone((cx, oy, cz), (rx, rand(0.24, 0.34), rand(0.15, 0.22)),
                                 'river_cobble', tint(WARM_STONE, rand(0.78, 1.04)), n=5)

        # Stepped outer low stone wing wall extending outward (|x| = 10.6..12.2)
        wx = px + sx * 1.65
        taper_prism((wx, 0.0, 0.0), (wx, 0.0, 1.65), 1.45, 1.25, 1.25, 1.05, 'river_cobble', WARM_STONE, 0.07)
        box((wx, 0.0, 1.72), (1.42, 1.22, 0.16), 'dressed_granite', COOL_STONE, 0.03)
        # Wing wall cobbles
        for k in range(4):
            for sy in (-1.0, 1.0):
                cobble_stone(
                    (wx + rand(-0.42, 0.42), sy * 0.56, 0.34 + k * 0.34),
                    (rand(0.22, 0.34), 0.16, rand(0.14, 0.20)),
                    'river_cobble', tint(WARM_STONE, rand(0.76, 1.05)), n=6,
                )

        # Heavy twin vertical timber anchor posts rising from pier caps into the truss
        for sy in (-0.62, 0.62):
            beam((px, sy, 6.72), (px, sy, 8.70), 0.36, 0.36, 'dark_timber', TIMBER_WARM, 0.03)
            # Forged iron post shoe collar at base
            box((px, sy, 6.90), (0.44, 0.44, 0.26), 'iron_steel', IRON_DARK, 0.02)

        # Timber-brace wrought-iron lanterns on front (-Y) and rear (+Y) pier faces
        lantern((px - sx * 0.55, -1.62, 5.15), (0.0, -1.0, 0.0))
        lantern((px - sx * 0.55, 1.62, 5.15), (0.0, 1.0, 0.0))

    # 2. Heavy Rough-Hewn Overhead Timber Crossbeam & Gabled Truss (strictly Z >= 6.76 m!)
    for sy in (-0.62, 0.62):
        # Main heavy bottom tie beam spanning pier-to-pier
        beam((-PIER_X - 0.85, sy, BEAM_BOT_Z + 0.26), (PIER_X + 0.85, sy, BEAM_BOT_Z + 0.26),
             0.46, 0.52, 'dark_timber', TIMBER_WARM, 0.04)
        # Upper collar beam (raised slightly to Z = 8.90 so signboard sits completely clear of roof eave!)
        beam((-PIER_X - 0.45, sy, 8.90), (PIER_X + 0.45, sy, 8.90),
             0.34, 0.38, 'dark_timber', TIMBER_WARM, 0.03)
        # Forged iron strap plates & bolt heads at pier joints
        for sx in (-1.0, 1.0):
            box((sx * PIER_X, sy, BEAM_BOT_Z + 0.26), (0.62, 0.54, 0.56), 'iron_steel', IRON_DARK, 0.02)
            # Diagonal timber struts rising ABOVE the 6.76 m clear opening (zero clearance violation!)
            beam((sx * (PIER_X - 0.15), sy, BEAM_BOT_Z + 0.42), (sx * 6.40, sy, 8.84),
                 0.26, 0.26, 'dark_timber', TIMBER_DARK, 0.025)
            beam((sx * 6.40, sy, BEAM_BOT_Z + 0.42), (sx * 4.05, sy, 8.84),
                 0.22, 0.22, 'dark_timber', TIMBER_DARK, 0.02)
            beam((sx * 6.40, sy, BEAM_BOT_Z + 0.40), (sx * 6.40, sy, 8.90),
                 0.24, 0.24, 'dark_timber', TIMBER_DARK, 0.02)
            beam((sx * 4.05, sy, BEAM_BOT_Z + 0.40), (sx * 4.05, sy, 8.90),
                 0.24, 0.24, 'dark_timber', TIMBER_DARK, 0.02)
            # Iron gusset tie-plates at truss nodes
            for gx in (6.40, 4.05):
                box((sx * gx, sy, BEAM_BOT_Z + 0.26), (0.36, 0.52, 0.42), 'iron_steel', IRON_DARK, 0.015)

    # Cross-bracing tie beams connecting front and rear trusses
    for tx in (-PIER_X, -6.40, -4.05, 0.0, 4.05, 6.40, PIER_X):
        beam((tx, -0.82, BEAM_BOT_Z + 0.26), (tx, 0.82, BEAM_BOT_Z + 0.26), 0.26, 0.28, 'dark_timber', TIMBER_DARK, 0.02)
        beam((tx, -0.82, 8.90), (tx, 0.82, 8.90), 0.24, 0.26, 'dark_timber', TIMBER_DARK, 0.02)
        # King-post rising to gable roof peak
        beam((tx, 0.0, 8.90), (tx, 0.0, 10.42), 0.24, 0.24, 'dark_timber', TIMBER_DARK, 0.02)
        for sy in (-1.0, 1.0):
            beam((tx, 0.0, 10.30), (tx, sy * 1.48, 8.85), 0.18, 0.20, 'dark_timber', TIMBER_DARK, 0.015)

    # 3. Carved "LAUREL GATE NATIONAL PARK" Signboard Plaque (mounted proud & completely unshadowed!)
    sign_w, sign_h = 7.75, 1.72
    sign_z0, sign_z1 = 6.96, 6.96 + sign_h
    # Solid dark timber backing box
    box((0.0, 0.0, 0.5 * (sign_z0 + sign_z1)), (sign_w + 0.30, 1.76, sign_h + 0.22), 'dark_timber', TIMBER_DARK, 0.04)
    # Molded top & bottom timber cornice frames
    box((0.0, 0.0, sign_z1 + 0.12), (sign_w + 0.54, 1.98, 0.18), 'dark_timber', TIMBER_WARM, 0.03)
    box((0.0, 0.0, sign_z0 - 0.12), (sign_w + 0.46, 1.92, 0.16), 'dark_timber', TIMBER_WARM, 0.03)
    # Front (-Y, glTF +Z) UV-mapped sign face (top half of park_sign atlas: v in [0.51, 0.99])
    x0, x1 = -sign_w * 0.5, sign_w * 0.5
    face(
        [(x0, -0.90, sign_z0), (x1, -0.90, sign_z0), (x1, -0.90, sign_z1), (x0, -0.90, sign_z1)],
        'park_sign', WHITE,
        uv=[(0.02, 0.52), (0.98, 0.52), (0.98, 0.98), (0.02, 0.98)],
    )
    # Rear (+Y, glTF -Z) matching sign face so East-side cameras also read cleanly
    face(
        [(x1, 0.90, sign_z0), (x0, 0.90, sign_z0), (x0, 0.90, sign_z1), (x1, 0.90, sign_z1)],
        'park_sign', WHITE,
        uv=[(0.02, 0.52), (0.98, 0.52), (0.98, 0.98), (0.02, 0.98)],
    )

    # 4. Steep Cedar-Shingle Protective Gable Roof Hood over the Overhead Truss (raised clear of plaque!)
    pitched_roof_slab(0.0, 0.0, 8.88, length_x=21.2, half_run_y=1.42, rise_z=1.74, thick=0.22,
                      mat='cedar_shingle', c=WHITE, eaves_x=0.75, eaves_y=0.28)
    # Exposed rafter tails along front & rear eaves
    for k in range(19):
        rx = -10.4 + k * (20.8 / 18.0)
        for sy in (-1.0, 1.0):
            beam((rx, sy * 1.05, 9.20), (rx, sy * 1.72, 8.76), 0.11, 0.15, 'dark_timber', TIMBER_DARK)

    # 5. Weathered Split-Rail Cedar Approach Fences (flanking outer stone wing walls, |x| >= 9.9 m)
    for sx in (-1.0, 1.0):
        # Zig-zag split-rail approach running forward (-Y) and back (+Y) along the road shoulders
        pts = [
            (sx * 10.65, -3.70),
            (sx * 11.45, -2.15),
            (sx * 10.95, -0.60),
            (sx * 11.40, 0.65),
            (sx * 10.85, 2.25),
            (sx * 11.45, 3.65),
        ]
        for p_a, p_b in zip(pts, pts[1:]):
            # Skip span right through the stone wing wall core
            if abs(0.5 * (p_a[1] + p_b[1])) < 0.72:
                continue
            for rail_z in (0.34, 0.72, 1.10):
                beam(
                    (p_a[0], p_a[1], rail_z + rand(-0.02, 0.02)),
                    (p_b[0], p_b[1], rail_z + rand(-0.02, 0.02)),
                    0.11, 0.13, 'dark_timber', tint(TIMBER_WARM, rand(0.84, 1.04)), 0.02,
                )
        for px_f, py_f in pts:
            if abs(py_f) < 0.72:
                continue
            # Crossed cedar fence posts at each zig-zag knuckle (start at z=0.02 so tilted corner >= 0)
            beam((px_f - 0.12, py_f, 0.02), (px_f + 0.14, py_f, 1.38), 0.12, 0.12, 'dark_timber', TIMBER_DARK, 0.02)
            beam((px_f + 0.12, py_f, 0.02), (px_f - 0.14, py_f, 1.38), 0.12, 0.12, 'dark_timber', TIMBER_DARK, 0.02)

    # 6. Tactical Sandbag Cheek Reinforcements (front-facing cheeks outside roadway, |x| >= 8.20 m!)
    for sx in (-1.0, 1.0):
        # Front cheek arc guarding the pier base (strictly |x| >= 8.32)
        sandbag_wall((sx * 8.46, -1.66, 0.0), (sx * 10.72, -1.96, 0.0), layers=4, bag_len=0.76, bag_w=0.42, bag_h=0.23, n=6)
        sandbag_wall((sx * 10.62, -1.90, 0.0), (sx * 10.95, -0.78, 0.0), layers=3, bag_len=0.70, bag_w=0.40, bag_h=0.22, n=6)
        # Rear cover stack on inner side of wing wall
        sandbag_wall((sx * 8.68, 1.62, 0.0), (sx * 10.55, 1.82, 0.0), layers=3, bag_len=0.74, bag_w=0.40, bag_h=0.22, n=6)


# ===========================================================================
# LANDMARK 2: stone_arch_bridge.glb
# ===========================================================================
def build_stone_arch_bridge():
    """Historic 1930s CCC dressed-granite double-arch highway bridge.
    glTF orientation:
      - Length = 34.000 m along X (X in [-17.0, +17.0])
      - Total width = 15.000 m along Z (Z in [-7.5, +7.5]), clear roadway = 13.0 m (Z in [-6.5, +6.5])
      - Flat road deck surface named 'bridge-deck' at EXACT Y = +5.200 m!
      - Central pointed stone cutwater pier & end abutments descend to Y = 0.000 m.
    """
    start('stone_arch_bridge', 4412, res_overrides={'concrete_cast': 512})

    HALF_L = 17.00       # Total X length = 34.0 m
    ROAD_HALF_W = 6.50   # 13.0 m clear asphalt roadway
    WALL_OUTER = 7.06    # Main spandrel & parapet outer face (leaves 0.44m proud cutwater prow inside 15.0 m!)
    DECK_Z = 5.200       # Exact Blender Z (= glTF Y) flat road deck height
    PARA_TOP = 6.24      # Parapet capstone height

    # Double arch parameters (centers at X = -8.0 and X = +8.0)
    ARCH_C = (-8.0, 8.0)
    ARCH_RX = 6.15       # Half-span = 6.15 m (clear span 12.3 m each)
    SPRING_Z = 1.65      # Arch springing height
    CROWN_Z = 4.52       # Arch crown soffit height (0.68 m masonry ring+deck above)
    ARCH_RZ = CROWN_Z - SPRING_Z

    def arch_z(x):
        for cx in ARCH_C:
            dx = x - cx
            if abs(dx) < ARCH_RX:
                t = dx / ARCH_RX
                return SPRING_Z + ARCH_RZ * sqrt(max(0.0, 1.0 - t * t))
        return 0.0

    # ------------------------------------------------------------------
    # 1. Explicit 'bridge-deck' node: flat weathered US-441 asphalt roadway at EXACT Z = 5.200
    # ------------------------------------------------------------------
    set_group('bridge-deck')
    nx, ny = 28, 12
    xs = [-HALF_L + (2.0 * HALF_L) * i / nx for i in range(nx + 1)]
    ys = [-ROAD_HALF_W + (2.0 * ROAD_HALF_W) * j / ny for j in range(ny + 1)]
    for i in range(nx):
        for j in range(ny):
            x0, x1 = xs[i], xs[i + 1]
            y0, y1 = ys[j], ys[j + 1]
            u0 = (x0 + HALF_L) / 17.0
            u1 = (x1 + HALF_L) / 17.0
            v0 = (y0 + ROAD_HALF_W) / (2.0 * ROAD_HALF_W)
            v1 = (y1 + ROAD_HALF_W) / (2.0 * ROAD_HALF_W)
            face(
                [(x0, y0, DECK_Z), (x1, y0, DECK_Z), (x1, y1, DECK_Z), (x0, y1, DECK_Z)],
                'asphalt_deck', WHITE,
                uv=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)],
                normals=(Z, Z, Z, Z),
            )
    # Thin structural deck slab underside & end edges (strictly <= DECK_Z so maxY == 5.200!)
    for sx in (-1.0, 1.0):
        xe = sx * HALF_L
        if sx > 0:
            face([(xe, -ROAD_HALF_W, DECK_Z - 0.35), (xe, ROAD_HALF_W, DECK_Z - 0.35),
                  (xe, ROAD_HALF_W, DECK_Z), (xe, -ROAD_HALF_W, DECK_Z)], 'asphalt_deck', tint(WHITE, 0.72))
        else:
            face([(xe, ROAD_HALF_W, DECK_Z - 0.35), (xe, -ROAD_HALF_W, DECK_Z - 0.35),
                  (xe, -ROAD_HALF_W, DECK_Z), (xe, ROAD_HALF_W, DECK_Z)], 'asphalt_deck', tint(WHITE, 0.72))
    set_group(None)

    # ------------------------------------------------------------------
    # 2. Arch Barrel Vaults, Individual 3D Radial Voussoirs & Spandrel Masonry Walls
    # ------------------------------------------------------------------
    VOUSSOIR_N = 27
    for cx in ARCH_C:
        # Vault barrel soffit & voussoir radial blocks
        angles = [pi - pi * k / VOUSSOIR_N for k in range(VOUSSOIR_N + 1)]
        for k in range(VOUSSOIR_N):
            a0, a1 = angles[k], angles[k + 1]
            x0, z0 = cx + ARCH_RX * cos(a0), SPRING_Z + ARCH_RZ * sin(a0)
            x1, z1 = cx + ARCH_RX * cos(a1), SPRING_Z + ARCH_RZ * sin(a1)
            # Smooth concrete-lined stone barrel vault underside across full bridge width
            n0 = V((-cos(a0) / ARCH_RX, 0.0, -sin(a0) / ARCH_RZ)).normalized()
            n1 = V((-cos(a1) / ARCH_RX, 0.0, -sin(a1) / ARCH_RZ)).normalized()
            for j in range(10):
                y0 = -WALL_OUTER + (2.0 * WALL_OUTER) * j / 10.0
                y1 = -WALL_OUTER + (2.0 * WALL_OUTER) * (j + 1) / 10.0
                face(
                    [(x0, y0, z0), (x0, y1, z0), (x1, y1, z1), (x1, y0, z1)],
                    'concrete_cast', tint(COOL_STONE, 0.76),
                    normals=[n0, n0, n1, n1],
                )

            # Individual proud 3D radial voussoir stone blocks on BOTH outer spandrel faces!
            is_key = (k == VOUSSOIR_N // 2)
            rad_thick = 0.80 if is_key else 0.56 + 0.06 * (k % 2)
            proud = 0.16 if is_key else 0.09
            # Outward radial unit directions
            r0 = V((cos(a0) * ARCH_RZ, 0.0, sin(a0) * ARCH_RX)).normalized()
            r1 = V((cos(a1) * ARCH_RZ, 0.0, sin(a1) * ARCH_RX)).normalized()
            ox0, oz0 = x0 + r0.x * rad_thick, min(DECK_Z - 0.14, z0 + r0.z * rad_thick)
            ox1, oz1 = x1 + r1.x * rad_thick, min(DECK_Z - 0.14, z1 + r1.z * rad_thick)
            vcol = tint(WARM_STONE if is_key else COOL_STONE, rand(0.82, 1.04))
            for sy in (-1.0, 1.0):
                y_in = sy * (WALL_OUTER - 0.20)
                y_out = sy * (WALL_OUTER + proud)
                p_in = [V((x0, y_in, z0)), V((x1, y_in, z1)), V((ox1, y_in, oz1)), V((ox0, y_in, oz0))]
                p_out = [V((x0, y_out, z0)), V((x1, y_out, z1)), V((ox1, y_out, oz1)), V((ox0, y_out, oz0))]
                if sy > 0:
                    face(p_out[::-1], 'dressed_granite', vcol)
                    for m in range(4):
                        mn = (m + 1) % 4
                        face([p_in[m], p_in[mn], p_out[mn], p_out[m]], 'dressed_granite', tint(vcol, 0.86))
                else:
                    face(p_out, 'dressed_granite', vcol)
                    for m in range(4):
                        mn = (m + 1) % 4
                        face([p_out[m], p_out[mn], p_in[mn], p_in[m]], 'dressed_granite', tint(vcol, 0.86))

        # Spandrel wall fill between arch extrados and roadway deck (DECK_Z)
        for k in range(VOUSSOIR_N):
            a0, a1 = angles[k], angles[k + 1]
            x0, z0 = cx + ARCH_RX * cos(a0), SPRING_Z + ARCH_RZ * sin(a0)
            x1, z1 = cx + ARCH_RX * cos(a1), SPRING_Z + ARCH_RZ * sin(a1)
            for sy in (-1.0, 1.0):
                yw = sy * WALL_OUTER
                if sy < 0:
                    face([(x0, yw, z0), (x1, yw, z1), (x1, yw, DECK_Z), (x0, yw, DECK_Z)], 'dressed_granite', WARM_STONE)
                else:
                    face([(x1, yw, z1), (x0, yw, z0), (x0, yw, DECK_Z), (x1, yw, DECK_Z)], 'dressed_granite', WARM_STONE)

    # 2b. Real 3D Sculpted Coursed Ashlar Relief Blocks across Spandrels, Central Pier & Abutments!
    # Gives authentic CCC hand-quarried stone relief catching low-angle dawn sunlight!
    for sy in (-1.0, 1.0):
        for row_i in range(9):
            rz = 0.55 + row_i * 0.49
            stagger = 0.45 * (row_i % 2)
            bx = -16.4 + stagger
            while bx <= 16.4:
                bw = rand(0.76, 1.18)
                bh = 0.41
                # Skip blocks overlapping the open arch voids + voussoir ring
                az_l = arch_z(bx - bw * 0.45)
                az_c = arch_z(bx)
                az_r = arch_z(bx + bw * 0.45)
                arch_top = max(az_l, az_c, az_r)
                if arch_top > 0.1 and rz - bh * 0.5 < arch_top + 0.52:
                    bx += bw + 0.08
                    continue
                if rz + bh * 0.5 > 4.92:
                    bx += bw + 0.08
                    continue
                depth_p = rand(0.06, 0.13)
                col_b = tint(WARM_STONE if (row_i + int(bx * 2)) % 3 else COOL_STONE, rand(0.84, 1.04))
                box((bx, sy * (WALL_OUTER + depth_p * 0.45), rz), (bw, depth_p + 0.06, bh), 'dressed_granite', col_b, 0.025)
                bx += bw + 0.08

    # ------------------------------------------------------------------
    # 3. Central Pointed Stone Cutwater Pier (X in [-1.85, +1.85], Y = 0..4.98 — strictly below deck!)
    # ------------------------------------------------------------------
    pier_hw = 1.85
    # Core pier rectangular body descending cleanly to Z=0 (top at 4.98, 22 cm below bridge-deck -> ZERO z-fighting!)
    box((0.0, 0.0, 2.49), (pier_hw * 2.0, WALL_OUTER * 2.0 - 0.04, 4.98), 'dressed_granite', WARM_STONE, 0.04)
    # Stepped granite river-bed footing collar at Z = 0..0.72
    box((0.0, 0.0, 0.36), (pier_hw * 2.0 + 0.56, WALL_OUTER * 2.0 + 0.32, 0.72), 'river_cobble', COOL_STONE, 0.08)

    # Bold pointed triangular upstream & downstream cutwater prows with pyramidal granite caps (like refs/02!)
    for sy in (-1.0, 1.0):
        y_base = sy * (WALL_OUTER - 0.25)
        y_tip = sy * 7.50   # Projects boldly proud of WALL_OUTER=7.06 while keeping exact 15.00 m width!
        # Lower stepped cutwater plinth (z: 0..0.82)
        plinth_pts = [
            V((-pier_hw - 0.22, y_base, 0.0)),
            V((0.0, y_tip, 0.0)),
            V((pier_hw + 0.22, y_base, 0.0)),
        ]
        plinth_top = [p + Z * 0.82 for p in plinth_pts]
        # Main cutwater shaft (z: 0.82..2.22)
        shaft_bot = [
            V((-pier_hw - 0.04, y_base, 0.82)),
            V((0.0, sy * 7.45, 0.82)),
            V((pier_hw + 0.04, y_base, 0.82)),
        ]
        shaft_top = [p + Z * 1.40 for p in shaft_bot]
        # Pyramidal stone cutwater hood cap (z: 2.22..3.26, apex tucked against pier face!)
        apex = V((0.0, y_base, 3.26))

        def emit_wedge(bot, top, mat_k, col):
            n_p = len(bot)
            for i in range(n_p):
                j = (i + 1) % n_p
                q = [bot[i], bot[j], top[j], top[i]] if sy < 0 else [bot[j], bot[i], top[i], top[j]]
                face(q, mat_k, col)
            face(top if sy < 0 else top[::-1], mat_k, col)
            face(bot[::-1] if sy < 0 else bot, mat_k, tint(col, 0.5))

        emit_wedge(plinth_pts, plinth_top, 'river_cobble', COOL_STONE)
        emit_wedge(shaft_bot, shaft_top, 'dressed_granite', WARM_STONE)
        # Faceted pyramidal cap slopes
        for i in range(2):
            q = [shaft_top[i], shaft_top[i + 1], apex] if sy < 0 else [shaft_top[i + 1], shaft_top[i], apex]
            face(q, 'dressed_granite', tint(COOL_STONE, 1.08))

    # ------------------------------------------------------------------
    # 4. End Masonry Abutments & Angled Bank Wing Buttresses (X = +-14.15..+-17.0, Z = 0..4.98 — below deck!)
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        ax_mid = sx * 15.58
        ax_len = 2.84
        # Solid masonry abutment wall grounded to Z=0 (top strictly 4.98 m, ZERO coplanar overlap with deck!)
        box((ax_mid, 0.0, 2.49), (ax_len - 0.04, WALL_OUTER * 2.0 - 0.04, 4.98), 'dressed_granite', WARM_STONE, 0.04)
        # Battered foundation collar at Z=0..0.95 (stepped cleanly outside abutment face)
        taper_prism((ax_mid, 0.0, 0.0), (ax_mid, 0.0, 0.95),
                    ax_len - 0.06, WALL_OUTER * 2.0 + 0.56, ax_len - 0.06, WALL_OUTER * 2.0 + 0.14, 'river_cobble', COOL_STONE, 0.06)
        # Subtle pilaster buttresses flanking the abutment faces
        for sy in (-1.0, 1.0):
            box((sx * 15.85, sy * (WALL_OUTER + 0.14), 2.55), (1.45, 0.36, 4.94), 'dressed_granite', COOL_STONE, 0.04)

    # ------------------------------------------------------------------
    # 5. Projecting Stringcourse Cornice, Raised Curbs & Stone Masonry Parapets
    # ------------------------------------------------------------------
    for sy in (-1.0, 1.0):
        # Continuous projecting granite stringcourse belt at deck line (Z = 4.94..5.18)
        box((0.0, sy * (WALL_OUTER + 0.08), 5.06), (HALF_L * 2.0, 0.32, 0.24), 'dressed_granite', COOL_STONE, 0.03)
        # Low beveled granite roadway curb along road edge (Z = 5.20..5.40, |y| = 6.50..6.74)
        box((0.0, sy * (ROAD_HALF_W + 0.12), DECK_Z + 0.10), (HALF_L * 2.0, 0.24, 0.20), 'dressed_granite', COOL_STONE, 0.025)

        # Stone masonry parapet wall (|y| = 6.58..7.06, Z = 5.20..6.06) divided into bays with battle-scuff notches
        bay_xs = [-17.0, -14.8, -11.4, -8.0, -4.6, -1.6, 1.6, 4.6, 8.0, 11.4, 14.8, 17.0]
        for k in range(len(bay_xs) - 1):
            bx0, bx1 = bay_xs[k], bay_xs[k + 1]
            blen = bx1 - bx0
            bmid = 0.5 * (bx0 + bx1)
            # Subtle battle-chipped notch on one east-side mid bay for realism
            scuffed = (sy < 0 and k == 7) or (sy > 0 and k == 3)
            ptop = 5.96 if scuffed else 6.08
            ph = ptop - DECK_Z
            box((bmid, sy * 6.82, DECK_Z + ph * 0.5), (blen - 0.03, 0.48, ph), 'dressed_granite',
                tint(WARM_STONE, 0.90 if scuffed else rand(0.95, 1.03)), 0.03)
            # Individual dressed granite coping capstones along top of parapet
            n_caps = max(2, int(round(blen / 1.15)))
            c_step = blen / n_caps
            for c_i in range(n_caps):
                cx_cap = bx0 + (c_i + 0.5) * c_step
                if scuffed and c_i == n_caps // 2:
                    continue  # Missing chipped capstone for authentic combat wear
                box((cx_cap, sy * 6.82, ptop + 0.08), (c_step - 0.04, 0.58, 0.17),
                    'dressed_granite', tint(COOL_STONE, rand(0.92, 1.05)), 0.025)

        # Raised masonry parapet pier pilasters at ends & center cutwater
        for px in (-16.35, 0.0, 16.35):
            box((px, sy * 6.84, 5.76), (1.30, 0.64, 1.12), 'dressed_granite', COOL_STONE, 0.04)
            box((px, sy * 6.84, 6.36), (1.42, 0.76, 0.14), 'dressed_granite', tint(COOL_STONE, 1.06), 0.03)

        # Stone drainage scuppers along parapet base
        for sx_sc in (-11.2, -4.8, 4.8, 11.2):
            box((sx_sc, sy * (WALL_OUTER + 0.14), 5.04), (0.28, 0.24, 0.16), 'concrete_cast', (0.45, 0.45, 0.42), 0.02)

    # ------------------------------------------------------------------
    # 6. River-Worn Cobble Boulders Anchoring Pier & Abutment Bases (Z = 0..0.75 m)
    # ------------------------------------------------------------------
    # Clustered naturally around central cutwater pier
    for i in range(44):
        ang = tau * i / 44.0 + rand(-0.06, 0.06)
        rx_b = rand(1.95, 2.45) * cos(ang)
        ry_b = rand(6.40, 7.12) * sin(ang)
        if abs(ry_b) > 7.12:
            ry_b = math.copysign(7.12, ry_b)
        rz_s = rand(0.18, 0.36)
        cobble_stone(
            (rx_b, ry_b, rz_s * 0.90),
            (rand(0.24, 0.48), rand(0.24, 0.46), rz_s),
            'river_cobble', tint(COOL_STONE, rand(0.66, 0.96)), n=6,
        )
    # Scattered river cobbles along abutment bank toes
    for sx in (-1.0, 1.0):
        for k in range(30):
            by = rand(-6.85, 6.85)
            bx = sx * rand(13.75, 14.35)
            rz_s = rand(0.18, 0.34)
            cobble_stone(
                (bx, by, rz_s * 0.90),
                (rand(0.24, 0.46), rand(0.28, 0.50), rz_s),
                'river_cobble', tint(WARM_STONE, rand(0.64, 0.96)), n=6,
            )
    # Parapet relief stones & cast-iron curb drain grates
    for sy in (-1.0, 1.0):
        for gx in (-12.5, -8.0, -3.5, 3.5, 8.0, 12.5):
            box((gx, sy * 6.52, DECK_Z + 0.02), (0.62, 0.24, 0.04), 'concrete_cast', (0.36, 0.38, 0.40), 0.01)
            for rib in range(-2, 3):
                box((gx + rib * 0.11, sy * 6.52, DECK_Z + 0.045), (0.04, 0.20, 0.02), 'concrete_cast', (0.28, 0.30, 0.32))


# ===========================================================================
# LANDMARK 3: pillbox_bunker.glb
# ===========================================================================
def build_pillbox_bunker():
    """Sandstone-clad reinforced concrete military casemate (10 m W x 8 m D x 3.45 m H).
    glTF orientation:
      - Width = 10.0 m along X (X in [-5.0, +5.0])
      - Depth =  8.0 m along Z (Z in [-4.0, +4.0])
      - Front firing embrasure + overhanging blast brow + sandbag glacis face +Z (Blender -Y)!
      - Steel rear blast door & L-baffle entry face -Z (Blender +Y)!
    """
    start('pillbox_bunker', 4413, res_overrides={'burlap_jute': 512, 'dark_timber': 512, 'iron_steel': 512})

    # Ground earth apron skirt (clamped cleanly within 10 x 8 m envelope)
    ground_skirt(0.0, 0.0, 4.92, 3.92, 0.16, 'earth_moss', (0.84, 0.82, 0.75), n=32)

    # ------------------------------------------------------------------
    # 1. Reinforced Concrete Casemate Body + Hollow Dark Gun-Room Interior
    #    (Blender -Y = glTF +Z front embrasure; Blender +Y = glTF -Z rear blast door)
    # ------------------------------------------------------------------
    # Concrete foundation slab (z: 0..0.32)
    box((0.0, 0.05, 0.16), (8.60, 6.30, 0.32), 'concrete_cast', (0.80, 0.79, 0.76), 0.04)

    # Interior gun-room dark floor, back wall, side walls, and roof ceiling (real 3D interior depth!)
    DARK_INT = (0.20, 0.20, 0.21)
    # Interior floor
    face([(-3.1, -2.0, 0.34), (3.1, -2.0, 0.34), (3.1, 2.2, 0.34), (-3.1, 2.2, 0.34)], 'concrete_cast', DARK_INT)
    # Interior ceiling
    face([(-3.1, 2.2, 2.38), (3.1, 2.2, 2.38), (3.1, -2.0, 2.38), (-3.1, -2.0, 2.38)], 'concrete_cast', (0.14, 0.14, 0.15))
    # Interior rear wall (behind gun room, y = +2.2)
    face([(-3.1, 2.2, 0.34), (3.1, 2.2, 0.34), (3.1, 2.2, 2.38), (-3.1, 2.2, 2.38)], 'concrete_cast', (0.16, 0.16, 0.17))
    # Interior left & right walls
    face([(-3.1, -2.0, 0.34), (-3.1, 2.2, 0.34), (-3.1, 2.2, 2.38), (-3.1, -2.0, 2.38)], 'concrete_cast', DARK_INT)
    face([(3.1, 2.2, 0.34), (3.1, -2.0, 0.34), (3.1, -2.0, 2.38), (3.1, 2.2, 2.38)], 'concrete_cast', DARK_INT)

    # Heavy interior timber/steel roof support beams & ammo table visible inside dark embrasure
    for ix in (-2.0, 0.0, 2.0):
        beam((ix, -1.9, 2.24), (ix, 2.1, 2.24), 0.24, 0.24, 'dark_timber', (0.28, 0.24, 0.20))
    # Firing shelf & heavy steel MG pintle traverse rail + gun barrel silhouette inside dark embrasure!
    box((0.0, -1.85, 1.18), (4.60, 0.95, 0.28), 'concrete_cast', (0.34, 0.34, 0.33))
    box((0.0, -2.05, 1.38), (3.80, 0.18, 0.10), 'iron_steel', (0.45, 0.45, 0.46))
    rod((0.0, -1.98, 1.38), (0.0, -1.98, 1.66), 0.06, 'iron_steel', (0.48, 0.48, 0.50), n=8)
    # Armored gun shield & heavy MG barrel projecting subtly to the embrasure lip
    box((0.0, -2.18, 1.68), (0.68, 0.08, 0.44), 'iron_steel', (0.44, 0.45, 0.47), 0.01)
    rod((0.0, -1.95, 1.69), (0.0, -3.12, 1.69), 0.042, 'iron_steel', (0.38, 0.40, 0.42), n=8)
    rod((0.0, -3.08, 1.69), (0.0, -3.26, 1.69), 0.056, 'iron_steel', (0.32, 0.33, 0.35), n=8)

    # Front concrete apron wall BELOW the embrasure (y: -2.95..-1.90, z: 0.28..1.38)
    box((0.0, -2.42, 0.83), (7.80, 1.06, 1.10), 'concrete_cast', WARM_STONE, 0.05)
    # Left & right thick concrete flanking casemate cheeks beside embrasure (|x|: 2.35..4.15, y: -2.95..+3.10, z: 0.28..2.68)
    for sx in (-1.0, 1.0):
        box((sx * 3.25, 0.08, 1.48), (1.80, 6.04, 2.40), 'concrete_cast', WARM_STONE, 0.06)
        # Angled ballistic front cheek splays framing the +-72 deg firing arc!
        p_splay = [
            V((sx * 2.15, -1.95, 1.36)),
            V((sx * 2.55, -2.98, 1.36)),
            V((sx * 2.55, -2.98, 2.10)),
            V((sx * 2.15, -1.95, 2.10)),
        ]
        face(p_splay if sx < 0 else p_splay[::-1], 'concrete_cast', (0.42, 0.42, 0.40))
        # Stepped anti-ricochet concrete teeth on the embrasure cheek splays
        for step_i in range(3):
            ty = -2.18 - step_i * 0.26
            tx = sx * (2.22 + step_i * 0.12)
            box((tx, ty, 1.72), (0.14, 0.16, 0.72), 'concrete_cast', (0.52, 0.51, 0.48), 0.015)

    # Rear solid concrete wall flanking the recessed rear blast door (y: +2.10..+3.10)
    for sx in (-1.0, 1.0):
        box((sx * 1.95, 2.60, 1.48), (2.40, 1.00, 2.40), 'concrete_cast', WARM_STONE, 0.05)
    # Rear lintel above blast door (z: 2.02..2.68)
    box((0.0, 2.60, 2.35), (1.60, 1.00, 0.66), 'concrete_cast', WARM_STONE, 0.04)

    # ------------------------------------------------------------------
    # 2. Unmistakable Overhanging Concrete Blast Brow / Visor (Front = Blender -Y -> glTF +Z)
    # ------------------------------------------------------------------
    # Heavy reinforced roof slab covering casemate & cantilevering forward to y = -3.72 m!
    # Exposed bare concrete visor contrasts sharply against the mossy earth rear roof from 115 m altitude!
    box((0.0, -0.30, 2.42), (8.45, 6.72, 0.56), 'concrete_cast', (0.96, 0.94, 0.90), 0.07)
    # Forward projecting beveled visor brow (y = -3.72..-2.55, z = 2.08..2.72)
    taper_prism((0.0, -3.14, 2.06), (0.0, -3.02, 2.72), 7.80, 1.18, 7.30, 0.96, 'concrete_cast', (1.0, 0.98, 0.94), 0.06)
    # Dark shadowed recess lip directly under the visor
    box((0.0, -3.45, 2.08), (5.80, 0.24, 0.14), 'concrete_cast', (0.48, 0.47, 0.45), 0.02)

    # Armored steel embrasure frame, heavy bolts & open side blast shutters
    box((0.0, -2.92, 2.06), (5.10, 0.22, 0.12), 'iron_steel', IRON_DARK, 0.015)
    box((0.0, -2.92, 1.38), (5.10, 0.22, 0.12), 'iron_steel', IRON_DARK, 0.015)
    for sx in (-1.0, 1.0):
        # Folded-back heavy steel blast shutter door on each side of embrasure
        box((sx * 2.86, -3.00, 1.72), (0.64, 0.12, 0.72), 'iron_steel', IRON_DARK, 0.015)
        for hz in (1.50, 1.94):
            rod((sx * 2.52, -3.02, hz), (sx * 2.66, -3.02, hz), 0.035, 'iron_steel', (0.6, 0.58, 0.55), n=6)

    # ------------------------------------------------------------------
    # 3. Ocoee Sandstone / Fieldstone Cladding on Sloped Flanks (|x| = 4.0..4.95)
    # ------------------------------------------------------------------
    for sx in (-1.0, 1.0):
        # Sloped dry-stone flank revetment wall hugging the concrete bunker sides
        taper_prism((sx * 4.46, 0.12, 0.0), (sx * 4.26, 0.12, 2.48), 0.96, 5.95, 0.48, 5.45, 'dressed_granite', COOL_STONE, 0.06)
        # Protruding natural stone blocks & boulders embedding bunker into mountain slope
        for k in range(18):
            sy_p = rand(-2.45, 2.65)
            sz_p = rand(0.28, 2.20)
            rx = rand(0.18, 0.30)
            ry = rand(0.30, 0.52)
            rz = rand(0.18, 0.32)
            tx = sx * (4.78 - 0.16 * sz_p)
            if abs(tx) + rx > 4.96:
                tx = sx * (4.96 - rx)
            cobble_stone((tx, sy_p, sz_p), (rx, ry, rz), 'dressed_granite', tint(COOL_STONE, rand(0.75, 1.04)), n=6)

    # ------------------------------------------------------------------
    # 4. Camouflaged Timber-and-Earth Roof Mound (set back from front concrete visor!)
    # ------------------------------------------------------------------
    # Retaining log frame bordering the earth roof (y: -2.20..+2.90, keeping front visor y = -3.72..-2.25 stark concrete!)
    beam((-3.85, -2.18, 2.80), (3.85, -2.18, 2.80), 0.26, 0.26, 'dark_timber', TIMBER_WARM, 0.03)
    beam((-3.85, 2.85, 2.80), (3.85, 2.85, 2.80), 0.26, 0.26, 'dark_timber', TIMBER_DARK, 0.03)
    for sx in (-3.85, 3.85):
        beam((sx, -2.18, 2.80), (sx, 2.85, 2.80), 0.26, 0.26, 'dark_timber', TIMBER_DARK, 0.03)
    # Second tiered log course
    beam((-3.55, -1.92, 3.04), (3.55, -1.92, 3.04), 0.22, 0.22, 'dark_timber', TIMBER_DARK, 0.025)
    beam((-3.55, 2.60, 3.04), (3.55, 2.60, 3.04), 0.22, 0.22, 'dark_timber', TIMBER_DARK, 0.025)
    # Cross camo timbers peeking out of the earth mound
    for lx in (-2.9, -1.3, 0.4, 2.1, 3.1):
        beam((lx, -2.10, 2.94), (lx + rand(-0.2, 0.2), 2.75, 2.94), 0.16, 0.16, 'dark_timber', tint(TIMBER_DARK, rand(0.82, 1.02)))

    # Sculpted mossy earth roof cap dome (z: 2.70..3.42)
    nx_r, ny_r = 10, 8
    r_verts = []
    for i in range(nx_r + 1):
        row = []
        fx = i / nx_r
        px = -3.75 + 7.50 * fx
        for j in range(ny_r + 1):
            fy = j / ny_r
            py = -2.12 + 4.90 * fy
            ex = 1.0 - (2.0 * fx - 1.0) ** 2
            ey = 1.0 - (2.0 * fy - 1.0) ** 2
            dome = sqrt(max(0.0, ex * ey))
            pz = 2.70 + 0.68 * dome + 0.06 * sin(px * 1.9 + py * 2.1)
            row.append(V((px, py, pz)))
        r_verts.append(row)
    for i in range(nx_r):
        for j in range(ny_r):
            face([r_verts[i][j], r_verts[i + 1][j], r_verts[i + 1][j + 1], r_verts[i][j + 1]], 'earth_moss', WHITE)

    # Low armored steel observation periscope / vent cupola on rear-left roof
    lathe((-1.85, 0.95, 3.05), Z, [(0.0, 0.48), (0.14, 0.46), (0.34, 0.40), (0.42, 0.26), (0.44, 0.06)],
          'iron_steel', IRON_DARK, n=12, smooth=True)
    # Exhaust stove pipe on rear-right
    lathe((2.15, 1.55, 2.98), Z, [(0.0, 0.14), (0.48, 0.12), (0.50, 0.22), (0.56, 0.04)],
          'iron_steel', tint(IRON_DARK, 0.85), n=8, smooth=True)

    # ------------------------------------------------------------------
    # 5. Flanking Front Sandbag Glacis Apron (Blender -Y = glTF +Z -> unmistakable facing cue!)
    # ------------------------------------------------------------------
    # Curved wrap-around sandbag parapet across the front & corners (strictly y >= -3.96)
    sandbag_wall((-4.65, -3.10, 0.0), (-2.35, -3.74, 0.0), layers=5, bag_len=0.74, bag_w=0.44, bag_h=0.23)
    sandbag_wall((-2.30, -3.74, 0.0), (2.30, -3.74, 0.0), layers=4, bag_len=0.74, bag_w=0.44, bag_h=0.23)
    sandbag_wall((2.35, -3.74, 0.0), (4.65, -3.10, 0.0), layers=5, bag_len=0.74, bag_w=0.44, bag_h=0.23)
    # Protective wing sandbag cheeks wrapping slightly along front-side corners
    sandbag_wall((-4.75, -2.95, 0.0), (-4.78, -1.45, 0.0), layers=3, bag_len=0.70, bag_w=0.40, bag_h=0.22)
    sandbag_wall((4.75, -2.95, 0.0), (4.78, -1.45, 0.0), layers=3, bag_len=0.70, bag_w=0.40, bag_h=0.22)

    # ------------------------------------------------------------------
    # 6. Recessed Steel Rear Blast Door & Concrete L-Baffle Wall (Blender +Y = glTF -Z)
    # ------------------------------------------------------------------
    # Heavy steel door slab & bolted frame recessed at y = +2.85
    box((0.0, 2.86, 1.16), (1.36, 0.16, 1.72), 'iron_steel', IRON_DARK, 0.02)
    box((0.0, 2.94, 1.16), (1.14, 0.08, 1.56), 'iron_steel', tint(IRON_DARK, 0.86), 0.015)
    # Steel door reinforcement cross-ribs & locking dog wheel
    for rz in (0.65, 1.16, 1.68):
        box((0.0, 3.00, rz), (1.06, 0.06, 0.09), 'iron_steel', (0.65, 0.66, 0.68))
    lathe((0.32, 3.02, 1.16), Y, [(0.0, 0.06), (0.08, 0.06), (0.10, 0.15), (0.13, 0.15)], 'iron_steel', (0.72, 0.72, 0.74), n=10)
    # Concrete entry steps
    box((0.0, 3.35, 0.14), (1.80, 0.68, 0.28), 'concrete_cast', COOL_STONE, 0.02)
    # Protective rear L-shaped concrete blast baffle wing (y = +3.72, guarding doorway from rear shell splinters)
    box((-0.65, 3.74, 1.08), (2.70, 0.44, 2.16), 'concrete_cast', WARM_STONE, 0.04)
    box((-1.80, 3.38, 1.08), (0.44, 0.90, 2.16), 'concrete_cast', WARM_STONE, 0.04)


# ===========================================================================
# LANDMARK 4: visitor_lodge.glb
# ===========================================================================
def add_lodge_window(center, normal_dir, width, height, cols=2, rows=2, glow=True):
    """Recessed timber-framed multi-pane window with warm amber #E89A3C emissive glass."""
    c = V(center)
    n = V(normal_dir).normalized()
    u = Z.cross(n).normalized() if abs(n.z) < 0.9 else X
    # Glowing amber glass sits strictly +0.035 m proud of wall surface so it NEVER z-fights or occludes,
    # while the deep 0.22 m timber casing & mullions protrude further (+0.14 m) creating crisp recess!
    hw, hh = width * 0.5 - 0.08, height * 0.5 - 0.08
    g_pts = [
        c - u * hw - Z * hh + n * 0.035,
        c + u * hw - Z * hh + n * 0.035,
        c + u * hw + Z * hh + n * 0.035,
        c - u * hw + Z * hh + n * 0.035,
    ]
    mat_g = 'amber_glass' if glow else 'iron_steel'
    face(g_pts, mat_g, WHITE if glow else (0.28, 0.30, 0.32), uv=[(0.04, 0.04), (0.96, 0.04), (0.96, 0.96), (0.04, 0.96)])

    # Outer timber window frame + proud dressed stone sill + heavy timber lintel
    fw, fd = 0.12, 0.22
    fc = c + n * 0.07
    # Left & right jambs
    for s in (-1.0, 1.0):
        beam(fc + u * (s * (width * 0.5 - fw * 0.5)) - Z * (height * 0.5),
             fc + u * (s * (width * 0.5 - fw * 0.5)) + Z * (height * 0.5), fw, fd, 'dark_timber', TIMBER_DARK, 0.015, u=n)
    # Top lintel beam (proud)
    beam(fc - u * (width * 0.5 + 0.14) + Z * (height * 0.5 + 0.06),
         fc + u * (width * 0.5 + 0.14) + Z * (height * 0.5 + 0.06), 0.18, 0.30, 'dark_timber', TIMBER_WARM, 0.02, u=n)
    # Stone sill (proud)
    beam(fc - u * (width * 0.5 + 0.10) - Z * (height * 0.5 + 0.05),
         fc + u * (width * 0.5 + 0.10) - Z * (height * 0.5 + 0.05), 0.16, 0.32, 'dressed_granite', COOL_STONE, 0.02, u=n)
    # Interior vertical & horizontal timber mullions (proud of glass plane)
    mc = c + n * 0.075
    for ci in range(1, cols):
        off = -hw + (2.0 * hw) * ci / cols
        beam(mc + u * off - Z * hh, mc + u * off + Z * hh, 0.065, 0.11, 'dark_timber', TIMBER_DARK, 0.01, u=n)
    for ri in range(1, rows):
        off = -hh + (2.0 * hh) * ri / rows
        beam(mc - u * hw + Z * off, mc + u * hw + Z * off, 0.065, 0.11, 'dark_timber', TIMBER_DARK, 0.01, u=n)


def build_visitor_lodge():
    """Sugarlands-inspired 2-story stone-and-timber Park Visitor Lodge HQ (24 x 14 m).
    glTF orientation:
      - Width = 24.0 m along X (X in [-12.0, +12.0])
      - Depth = 14.0 m along Z (Z in [-7.0, +7.0])
      - Flagstone terrace, timber portico colonnade & main entrance face +Z (Blender -Y)!
      - Restrained warm amber emissive windows (#E89A3C), steep cedar-shingle gabled roof
        with dormers, massive tapering river-stone chimney, and sandbagged ground defense points.
    """
    start('visitor_lodge', 4414, res_overrides={'burlap_jute': 512, 'amber_glass': 512, 'park_sign': 512, 'iron_steel': 512})

    # ------------------------------------------------------------------
    # 1. Flagstone Entry Terrace & Stone Plinth (24.0 x 14.0 m, Z = 0.000..0.48 m)
    # ------------------------------------------------------------------
    box((0.0, 0.0, 0.24), (24.0, 14.0, 0.48), 'dressed_granite', COOL_STONE, 0.04)
    # Low stone perimeter curb piers along front (-Y) terrace edge
    for sx in (-1.0, 1.0):
        box((sx * 11.45, -6.55, 0.78), (1.05, 0.90, 0.62), 'river_cobble', WARM_STONE, 0.04)
        box((sx * 11.45, -6.55, 1.14), (1.16, 1.00, 0.12), 'dressed_granite', COOL_STONE, 0.02)
        box((sx * 7.80, -6.62, 0.68), (6.30, 0.56, 0.44), 'dressed_granite', WARM_STONE, 0.03)
    # Wide inviting stone entry steps centered on front (-Y) terrace
    for st in range(3):
        box((0.0, -6.82 + st * 0.34, 0.08 + st * 0.16), (6.40 - st * 0.20, 0.38, 0.16), 'dressed_granite', COOL_STONE, 0.02)

    # ------------------------------------------------------------------
    # 2. Main 2-Story Lodge Building Core (X in [-9.6, +9.6], Y in [-4.0, +5.2])
    #    Ground story (Z: 0.48..3.88): rough-coursed Appalachian sandstone
    #    Upper story  (Z: 3.88..6.78): dark-stained horizontal timber/log walls
    # ------------------------------------------------------------------
    CORE_W, CORE_D = 19.2, 9.2
    CORE_Y = 0.60  # Shifted slightly toward rear (+Y = glTF -Z) to leave broad front flagstone forecourt!
    y_front = CORE_Y - CORE_D * 0.5  # -4.00
    y_rear = CORE_Y + CORE_D * 0.5   # +5.20

    # Ground story stone masonry core
    box((0.0, CORE_Y, 2.18), (CORE_W, CORE_D, 3.40), 'dressed_granite', WARM_STONE, 0.05)
    # Dressed sandstone corner quoins on all 4 corners of ground story
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            for qk in range(6):
                qz = 0.76 + qk * 0.54
                qw = 0.62 if qk % 2 == 0 else 0.42
                qd = 0.42 if qk % 2 == 0 else 0.62
                box((sx * (CORE_W * 0.5 - 0.18), CORE_Y + sy * (CORE_D * 0.5 - 0.18), qz),
                    (qw, qd, 0.44), 'dressed_granite', tint(COOL_STONE, rand(0.90, 1.04)), 0.03)

    # Heavy projecting timber belt course separating ground stone & 2nd-story logs
    box((0.0, CORE_Y, 3.92), (CORE_W + 0.48, CORE_D + 0.48, 0.24), 'dark_timber', TIMBER_WARM, 0.03)

    # Second story dark-stained horizontal log/timber core
    box((0.0, CORE_Y, 5.34), (CORE_W - 0.10, CORE_D - 0.10, 2.84), 'dark_timber', TIMBER_WARM, 0.04)
    # Projecting notched horizontal corner log tails for unmistakable rustic Appalachian silhouette
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            for lk in range(7):
                lz = 4.22 + lk * 0.38
                beam((sx * (CORE_W * 0.5 - 0.45), CORE_Y + sy * (CORE_D * 0.5 - 0.15), lz),
                     (sx * (CORE_W * 0.5 + 0.34), CORE_Y + sy * (CORE_D * 0.5 - 0.15), lz),
                     0.24, 0.24, 'dark_timber', TIMBER_DARK, 0.03)
                beam((sx * (CORE_W * 0.5 - 0.15), CORE_Y + sy * (CORE_D * 0.5 - 0.45), lz),
                     (sx * (CORE_W * 0.5 - 0.15), CORE_Y + sy * (CORE_D * 0.5 + 0.34), lz),
                     0.24, 0.24, 'dark_timber', TIMBER_DARK, 0.03)

    # Triangular gable end walls (X = +-9.55, Z = 6.72..10.35)
    RIDGE_Z = 10.35
    EAVE_Z = 6.72
    for sx in (-1.0, 1.0):
        gx = sx * (CORE_W * 0.5 - 0.05)
        p0 = V((gx, y_front + 0.05, EAVE_Z))
        p1 = V((gx, y_rear - 0.05, EAVE_Z))
        p2 = V((gx, CORE_Y, RIDGE_Z))
        face([p0, p1, p2] if sx > 0 else [p1, p0, p2], 'dark_timber', TIMBER_WARM)
        # Decorative exposed gable timber truss braces on both gable ends
        gx_out = sx * (CORE_W * 0.5 + 0.10)
        beam((gx_out, y_front, EAVE_Z + 0.08), (gx_out, y_rear, EAVE_Z + 0.08), 0.24, 0.22, 'dark_timber', TIMBER_DARK, 0.02)
        beam((gx_out, CORE_Y, EAVE_Z + 0.10), (gx_out, CORE_Y, RIDGE_Z - 0.05), 0.24, 0.22, 'dark_timber', TIMBER_DARK, 0.02)
        for sy in (-1.0, 1.0):
            beam((gx_out, CORE_Y, EAVE_Z + 0.20), (gx_out, CORE_Y + sy * 2.40, EAVE_Z + 1.85), 0.18, 0.18, 'dark_timber', TIMBER_DARK)

    # ------------------------------------------------------------------
    # 3. Steep Cedar-Shingle Gabled Main Roof + 4 Pitched Dormers (2 front, 2 rear)
    # ------------------------------------------------------------------
    pitched_roof_slab(0.0, CORE_Y, EAVE_Z - 0.18, length_x=CORE_W, half_run_y=CORE_D * 0.5, rise_z=(RIDGE_Z - EAVE_Z + 0.18),
                      thick=0.26, mat='cedar_shingle', c=WHITE, eaves_x=0.95, eaves_y=0.85)
    # Exposed rafter tails along front & rear main eaves
    for k in range(17):
        rx = -9.6 + k * (19.2 / 16.0)
        for sy in (-1.0, 1.0):
            ey = CORE_Y + sy * (CORE_D * 0.5 + 0.78)
            beam((rx, CORE_Y + sy * (CORE_D * 0.5 - 0.15), EAVE_Z + 0.20),
                 (rx, ey, EAVE_Z - 0.42), 0.11, 0.16, 'dark_timber', TIMBER_DARK)

    # 4 Pitched Dormers (X = +-5.5, front -Y and rear +Y) with warm amber windows!
    for dx in (-5.5, 5.5):
        for sy in (-1.0, 1.0):
            dy_face = CORE_Y + sy * 3.85
            dy_back = CORE_Y + sy * 1.40
            d_mid = 0.5 * (dy_face + dy_back)
            d_len = abs(dy_face - dy_back)
            # Dormer cheek box
            box((dx, d_mid, 7.65), (2.75, d_len, 1.85), 'dark_timber', TIMBER_WARM, 0.03)
            # Dormer triangular gable face
            gp0 = V((dx - 1.38, dy_face, 8.55))
            gp1 = V((dx + 1.38, dy_face, 8.55))
            gp2 = V((dx, dy_face, 9.48))
            face([gp0, gp1, gp2] if sy < 0 else [gp1, gp0, gp2], 'dark_timber', TIMBER_WARM)
            # Dormer pitched roof slopes (ridge running along Y!)
            for sx_d in (-1.0, 1.0):
                e0 = V((dx + sx_d * 1.62, dy_face + sy * 0.35, 8.42))
                e1 = V((dx + sx_d * 1.62, dy_back - sy * 0.25, 8.42))
                r0 = V((dx, dy_face + sy * 0.35, 9.56))
                r1 = V((dx, dy_back - sy * 0.25, 9.56))
                off = V((sx_d * 0.11, 0.0, 0.14))
                if sx_d * sy < 0:
                    face([e0 + off, e1 + off, r1 + off, r0 + off], 'cedar_shingle', WHITE)
                    face([r0, r1, e1, e0], 'dark_timber', TIMBER_DARK)
                else:
                    face([r0 + off, r1 + off, e1 + off, e0 + off], 'cedar_shingle', WHITE)
                    face([e0, e1, r1, r0], 'dark_timber', TIMBER_DARK)
            # Dormer ridge flashing
            beam((dx, dy_face + sy * 0.38, 9.70), (dx, dy_back - sy * 0.20, 9.70), 0.18, 0.12, 'iron_steel', IRON_DARK)
            # Glowing amber dormer window (flush with dormer front face)!
            add_lodge_window((dx, dy_face, 7.72), (0.0, sy, 0.0), 1.68, 1.24, cols=2, rows=2, glow=True)

    # ------------------------------------------------------------------
    # 4. Projecting Timber Colonnade Entry Portico (Front = Blender -Y -> glTF +Z)
    # ------------------------------------------------------------------
    PORT_W = 9.40
    PORT_Y0 = -6.35
    PORT_Y1 = y_front + 0.15
    # 4 heavy stone-plinth timber colonnade pillars along front edge
    for px in (-4.40, -1.75, 1.75, 4.40):
        # Tapered river-stone column base plinth
        taper_prism((px, PORT_Y0, 0.48), (px, PORT_Y0, 1.85), 0.96, 0.96, 0.78, 0.78, 'river_cobble', WARM_STONE, 0.05)
        box((px, PORT_Y0, 1.88), (0.88, 0.88, 0.14), 'dressed_granite', COOL_STONE, 0.02)
        # Heavy square rough-hewn timber column
        beam((px, PORT_Y0, 1.94), (px, PORT_Y0, 4.45), 0.36, 0.36, 'dark_timber', TIMBER_WARM, 0.03)
        # Diagonal timber knee braces
        for bx_s in (-1.0, 1.0):
            if abs(px + bx_s * 0.9) <= 4.55:
                beam((px, PORT_Y0, 3.65), (px + bx_s * 0.78, PORT_Y0, 4.38), 0.15, 0.15, 'dark_timber', TIMBER_DARK, 0.015)
        beam((px, PORT_Y0, 3.65), (px, PORT_Y0 + 0.78, 4.38), 0.15, 0.15, 'dark_timber', TIMBER_DARK, 0.015)

    # Portico header beam & cross-gable timber truss
    beam((-4.75, PORT_Y0, 4.48), (4.75, PORT_Y0, 4.48), 0.40, 0.38, 'dark_timber', TIMBER_WARM, 0.03)
    for px in (-4.40, 4.40):
        beam((px, PORT_Y0, 4.48), (px, PORT_Y1, 4.48), 0.34, 0.34, 'dark_timber', TIMBER_DARK, 0.025)
    # Prow gable truss inside portico roof
    beam((0.0, PORT_Y0, 4.55), (0.0, PORT_Y0, 7.35), 0.28, 0.28, 'dark_timber', TIMBER_WARM, 0.025)
    for sx in (-1.0, 1.0):
        beam((0.0, PORT_Y0, 4.65), (sx * 2.25, PORT_Y0, 5.95), 0.20, 0.20, 'dark_timber', TIMBER_DARK, 0.02)

    # Portico cross-gable cedar shingle roof (ridge along Y, connecting seamlessly into main roof!)
    p_eave_z = 4.42
    p_ridge_z = 7.42
    for sx in (-1.0, 1.0):
        e0 = V((sx * 5.25, PORT_Y0 - 0.55, p_eave_z))
        e1 = V((sx * 5.25, PORT_Y1 + 1.45, p_eave_z))
        r0 = V((0.0, PORT_Y0 - 0.65, p_ridge_z))
        r1 = V((0.0, PORT_Y1 + 1.85, p_ridge_z))
        off = V((sx * 0.12, 0.0, 0.18))
        if sx > 0:
            face([e0 + off, e1 + off, r1 + off, r0 + off], 'cedar_shingle', WHITE)
            face([r0, r1, e1, e0], 'dark_timber', tint(TIMBER_DARK, 0.78))
            face([e0, e0 + off, r0 + off, r0], 'dark_timber', TIMBER_DARK)
        else:
            face([r0 + off, r1 + off, e1 + off, e0 + off], 'cedar_shingle', WHITE)
            face([e0, e1, r1, r0], 'dark_timber', tint(TIMBER_DARK, 0.78))
            face([r0, r0 + off, e0 + off, e0], 'dark_timber', TIMBER_DARK)
    beam((0.0, PORT_Y0 - 0.68, p_ridge_z + 0.22), (0.0, PORT_Y1 + 1.85, p_ridge_z + 0.22), 0.26, 0.16, 'iron_steel', IRON_DARK, 0.03)

    # Carved "SUGARLANDS VISITOR CENTER" plaque mounted over the portico header!
    box((0.0, PORT_Y0 - 0.18, 4.98), (4.40, 0.18, 0.96), 'dark_timber', TIMBER_DARK, 0.025)
    face(
        [(-2.08, PORT_Y0 - 0.28, 4.56), (2.08, PORT_Y0 - 0.28, 4.56),
         (2.08, PORT_Y0 - 0.28, 5.40), (-2.08, PORT_Y0 - 0.28, 5.40)],
        'park_sign', WHITE,
        uv=[(0.02, 0.02), (0.98, 0.02), (0.98, 0.48), (0.02, 0.48)],
    )

    # Double glazed amber-lit lodge entry doors centered under portico (flush with front stone wall)
    add_lodge_window((0.0, y_front, 1.92), (0.0, -1.0, 0.0), 2.85, 2.75, cols=2, rows=3, glow=True)

    # ------------------------------------------------------------------
    # 5. Massive Tapering River-Stone Chimney (West Gable X = -9.95, Z = 0.0..11.40 m!)
    # ------------------------------------------------------------------
    chim_x, chim_y = -10.05, 0.85
    # Broad lower hearth breast (z: 0.48..4.40)
    taper_prism((chim_x, chim_y, 0.48), (chim_x, chim_y, 4.40), 2.45, 3.25, 2.05, 2.75, 'river_cobble', WARM_STONE, 0.08)
    box((chim_x, chim_y, 4.46), (2.18, 2.88, 0.18), 'dressed_granite', COOL_STONE, 0.03)
    # Mid chimney shaft (z: 4.55..7.65)
    taper_prism((chim_x, chim_y, 4.55), (chim_x, chim_y, 7.65), 1.92, 2.55, 1.56, 2.05, 'river_cobble', WARM_STONE, 0.07)
    box((chim_x, chim_y, 7.70), (1.70, 2.18, 0.16), 'dressed_granite', COOL_STONE, 0.03)
    # Upper chimney stack rising proudly above ridge (z: 7.78..10.95)
    taper_prism((chim_x, chim_y, 7.78), (chim_x, chim_y, 10.95), 1.48, 1.92, 1.32, 1.72, 'river_cobble', WARM_STONE, 0.06)
    # Heavy cantilevered sandstone chimney cap & twin flue pots (top = 11.40 m)
    box((chim_x, chim_y, 11.04), (1.62, 2.04, 0.20), 'dressed_granite', COOL_STONE, 0.04)
    for fy in (-0.42, 0.42):
        lathe((chim_x, chim_y + fy, 11.14), Z, [(0.0, 0.24), (0.28, 0.21), (0.34, 0.25)], 'dressed_granite', (0.72, 0.62, 0.56), n=8)
    # Real 3D inlaid river cobbles protruding up the exposed west chimney face
    for row in range(15):
        cz = 0.85 + row * 0.68
        t_h = cz / 11.0
        half_d = 1.45 * (1.0 - 0.45 * t_h)
        outer_x = chim_x - 1.18 * (1.0 - 0.42 * t_h)
        for k in range(3):
            cy_c = chim_y - half_d * 0.65 + k * half_d * 0.65 + rand(-0.08, 0.08)
            cobble_stone((outer_x, cy_c, cz), (rand(0.14, 0.22), rand(0.24, 0.36), rand(0.16, 0.24)),
                         'river_cobble', tint(WARM_STONE, rand(0.74, 1.06)), n=6)

    # ------------------------------------------------------------------
    # 6. Warm Amber Emissive Windows (#E89A3C) on All 4 Facades
    # ------------------------------------------------------------------
    # Front (-Y) facade ground & 2nd floor
    for wx in (-7.2, -4.4, 4.4, 7.2):
        add_lodge_window((wx, y_front, 2.28), (0.0, -1.0, 0.0), 1.95, 1.72, cols=2, rows=2, glow=True)
    for wx in (-7.4, -3.2, 3.2, 7.4):
        add_lodge_window((wx, y_front + 0.05, 5.36), (0.0, -1.0, 0.0), 1.75, 1.45, cols=2, rows=2, glow=True)
    # Rear (+Y) facade ground & 2nd floor
    for wx in (-7.2, -3.6, 0.0, 3.6, 7.2):
        add_lodge_window((wx, y_rear, 2.28), (0.0, 1.0, 0.0), 1.85, 1.65, cols=2, rows=2, glow=(wx != 0.0))
    for wx in (-7.2, 0.0, 7.2):
        add_lodge_window((wx, y_rear - 0.05, 5.36), (0.0, 1.0, 0.0), 1.75, 1.45, cols=2, rows=2, glow=True)
    # East gable (+X) facade windows (ground, 2nd floor & attic gable)
    for wy in (-1.4, 2.6):
        add_lodge_window((CORE_W * 0.5, wy, 2.28), (1.0, 0.0, 0.0), 1.90, 1.68, cols=2, rows=2, glow=True)
        add_lodge_window((CORE_W * 0.5 - 0.05, wy, 5.36), (1.0, 0.0, 0.0), 1.70, 1.42, cols=2, rows=2, glow=True)
    add_lodge_window((CORE_W * 0.5 - 0.05, CORE_Y, 8.15), (1.0, 0.0, 0.0), 1.55, 1.35, cols=2, rows=2, glow=True)
    # West gable (-X) windows flanking the stone chimney
    add_lodge_window((-CORE_W * 0.5, -2.05, 2.28), (-1.0, 0.0, 0.0), 1.70, 1.62, cols=2, rows=2, glow=True)
    add_lodge_window((-CORE_W * 0.5 + 0.05, -2.05, 5.36), (-1.0, 0.0, 0.0), 1.60, 1.40, cols=2, rows=2, glow=True)

    # Rear timber service porch awning on +Y (glTF -Z) east half
    for px_r in (3.0, 6.2, 9.2):
        beam((px_r, 6.55, 0.48), (px_r, 6.55, 3.32), 0.24, 0.24, 'dark_timber', TIMBER_DARK, 0.02)
    beam((2.8, 6.55, 3.32), (9.4, 6.55, 3.32), 0.26, 0.24, 'dark_timber', TIMBER_WARM, 0.02)
    # Sloped rear awning cedar shingle roof
    face([(2.7, 6.80, 3.24), (9.5, 6.80, 3.24), (9.5, 5.15, 4.02), (2.7, 5.15, 4.02)], 'cedar_shingle', WHITE)
    face([(2.7, 5.15, 3.86), (9.5, 5.15, 3.86), (9.5, 6.80, 3.08), (2.7, 6.80, 3.08)], 'dark_timber', tint(TIMBER_DARK, 0.72))

    # ------------------------------------------------------------------
    # 7. Tactical Sandbagged Ground Defense Points & Supply Crates on Terrace
    # ------------------------------------------------------------------
    # Front-west & front-east terrace corner firing nests (z = 0.48 terrace top)
    sandbag_wall((-10.85, -5.85, 0.48), (-6.35, -6.10, 0.48), layers=4, bag_len=0.74, bag_w=0.42, bag_h=0.23)
    sandbag_wall((-10.85, -5.80, 0.48), (-11.10, -3.55, 0.48), layers=3, bag_len=0.72, bag_w=0.40, bag_h=0.22)

    sandbag_wall((6.35, -6.10, 0.48), (10.85, -5.85, 0.48), layers=4, bag_len=0.74, bag_w=0.42, bag_h=0.23)
    sandbag_wall((10.85, -5.80, 0.48), (11.10, -3.55, 0.48), layers=3, bag_len=0.72, bag_w=0.40, bag_h=0.22)

    # Rear-east terrace sandbag firing point guarding flanks
    sandbag_wall((6.80, 6.15, 0.48), (10.85, 6.00, 0.48), layers=3, bag_len=0.74, bag_w=0.42, bag_h=0.22)

    # Stacked wooden HQ supply crates tucked neatly under east portico wing
    box((8.15, -4.75, 0.86), (1.10, 0.76, 0.76), 'dark_timber', (0.72, 0.68, 0.56), 0.02, 0.14)
    box((9.35, -4.65, 0.82), (0.86, 0.72, 0.68), 'dark_timber', (0.64, 0.62, 0.50), 0.02, -0.22)
    box((8.55, -4.72, 1.54), (0.84, 0.66, 0.60), 'dark_timber', (0.76, 0.70, 0.58), 0.02, 0.35)


# ===========================================================================
# Weathering, 32-ray Vertex AO, Export & Verification
# ===========================================================================

def weather(kind, p, n, c):
    """Low-frequency elevation/moisture/soot weathering baked into vertex colors."""
    x, y, z = p
    strength = 1.0
    if kind == 'amber_glass' or kind == 'park_sign':
        return c

    if asset == 'park_gateway_arch':
        if kind in ('river_cobble', 'dressed_granite'):
            # Ground splash & mossy base darkening up to z = 1.3 m
            strength = 0.58 + 0.42 * smoothstep(0.0, 1.35, z + 0.08 * sin(3 * x + 2 * y))
        elif kind == 'dark_timber' and z > 6.5 and n.z < -0.3:
            strength = 0.74
        elif kind == 'cedar_shingle':
            strength = 0.82 + 0.18 * smoothstep(8.2, 10.1, z)
    elif asset == 'stone_arch_bridge':
        if kind in ('dressed_granite', 'river_cobble'):
            # River waterline moss & wet granite darkening from z = 0..1.65 m
            water = smoothstep(0.05, 1.75, z + 0.12 * sin(0.9 * x + 0.7 * y))
            return tuple(
                a * (b + (1.0 - b) * water)
                for a, b in zip(c, (0.44, 0.48, 0.38))
            )
        elif kind == 'concrete_cast':
            # Deep cool vault shadow under the stone arches
            strength = 0.64 + 0.24 * smoothstep(1.6, 4.5, z)
        elif kind == 'asphalt_deck':
            # Slight darkening along curbs & tire tracks
            edge_fade = 1.0 - 0.14 * smoothstep(5.4, 6.5, abs(y))
            strength = edge_fade
    elif asset == 'pillbox_bunker':
        if kind in ('concrete_cast', 'dressed_granite'):
            # Ground dirt splash + dark smoke/soot streaks above firing embrasure!
            strength = 0.64 + 0.36 * smoothstep(0.0, 0.85, z + 0.06 * sin(2.5 * x))
            if y < -2.4 and abs(x) < 2.6 and 1.95 < z < 2.65:
                soot = 1.0 - 0.32 * smoothstep(2.65, 2.05, z) * (1.0 - smoothstep(0.5, 2.6, abs(x)))
                strength *= soot
    elif asset == 'visitor_lodge':
        if kind in ('dressed_granite', 'river_cobble'):
            strength = 0.66 + 0.34 * smoothstep(0.0, 1.15, z + 0.07 * sin(2 * x + 2 * y))
            if z > 10.4 and x < -8.8:
                # Soot patina at chimney top
                strength *= 0.68
        elif kind == 'cedar_shingle':
            strength = 0.82 + 0.18 * smoothstep(6.5, 10.4, z)
    return tint(c, strength)


def contact_shading():
    """32-ray Fibonacci hemisphere vertex AO baked via Blender BVHTree."""
    verts = [p for tris in batches.values() for tri, *_ in tris for p in tri]
    tree = BVHTree.FromPolygons(verts, [(i, i + 1, i + 2) for i in range(0, len(verts), 3)], all_triangles=True)
    limit = 0.95 if asset in ('stone_arch_bridge', 'visitor_lodge') else 0.72
    n_rays = 32
    rays = []
    for i in range(n_rays):
        a = i * 2.39996323
        zz = sqrt((i + 0.5) / n_rays)
        rr = sqrt(1.0 - zz * zz)
        rays.append((rr * cos(a), rr * sin(a), zz))
    cache = {}

    def sample(p, n):
        key = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 2), round(n.y, 2), round(n.z, 2))
        val = cache.get(key)
        if val is None:
            e, f, g = basis(n)
            src = p + g * 0.008
            occ = 0.0
            for rx, ry, rz in rays:
                dist = tree.ray_cast(src, e * rx + f * ry + g * rz, limit)[3]
                if dist is not None:
                    occ += 1.0 - dist / limit
            val = 1.0 - 0.64 * (occ / n_rays)
            cache[key] = val
        return val

    return sample


def read_glb(path):
    buf = path.read_bytes()
    magic, version, size, jlen, jtype = struct.unpack_from('<4s4I', buf)
    assert magic == b'glTF' and size == len(buf) and version == 2 and jtype == 0x4E4F534A
    return json.loads(buf[20:20 + jlen]), buf[20 + jlen:]


def save(exact_center_xy=True):
    xyz = np.array([tuple(p) for tris in batches.values() for tri in tris for p in tri[0]], dtype='f8')
    lo, hi = xyz.min(0), xyz.max(0)
    if exact_center_xy:
        center = V(((lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, lo[2]))
    else:
        center = V((0.0, 0.0, lo[2]))

    total_tris = sum(len(v) for v in batches.values())
    print(f'Building {asset}: {total_tris:,} tris (raw Z min={lo[2]:.4f}, max={hi[2]:.4f})', flush=True)
    shade = contact_shading()

    # Group triangles by object name (keeping bridge-deck as its own named node!)
    obj_mats = {}
    for (grp, kind), tris in batches.items():
        obj_mats.setdefault(grp, []).append((kind, tris))

    for grp_name, items in obj_mats.items():
        # Usually 1 material per object; support multi-material cleanly if needed
        index = {}
        faces_idx = []
        mat_indices = []
        uv_list = []
        norm_list = []
        col_list = []
        mesh_mats = []
        for mat_slot, (kind, tris) in enumerate(items):
            mesh_mats.append(material(kind))
            for tri, tex, ns, cols in tris:
                faces_idx.append([index.setdefault(tuple(p - center), len(index)) for p in tri])
                mat_indices.append(mat_slot)
                uv_list.extend(tex)
                norm_list.extend(ns)
                if kind in ('amber_glass', 'park_sign'):
                    col_list.extend((*c, 1.0) for c in cols)
                else:
                    col_list.extend((*tint(weather(kind, p, n, c), shade(p, n)), 1.0) for p, n, c in zip(tri, ns, cols))

        mesh = bpy.data.meshes.new(grp_name)
        mesh.from_pydata(list(index.keys()), [], faces_idx)
        mesh.update()
        assert not mesh.validate(verbose=True), f'Invalid mesh geometry: {grp_name}'
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uv_list, 'f').ravel())
        attr = mesh.color_attributes.new(name='Weathering', type='BYTE_COLOR', domain='CORNER')
        attr.data.foreach_set('color', np.asarray(col_list, 'f').ravel())
        mesh.polygons.foreach_set('use_smooth', np.ones(len(faces_idx), dtype=bool))
        mesh.polygons.foreach_set('material_index', np.asarray(mat_indices, dtype=np.int32))
        mesh.normals_split_custom_set(norm_list)
        for m in mesh_mats:
            mesh.materials.append(m)
        obj = bpy.data.objects.new(grp_name, mesh)
        bpy.context.collection.objects.link(obj)

    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f'{asset}.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_jpeg_quality=86,
        export_vertex_color='ACTIVE',
        export_draco_mesh_compression_enable=False,
    )

    # Bind packed red AO channel of ORM texture to glTF occlusionTexture
    doc, binary = read_glb(path)
    for m in doc.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        slot = pbr.get('metallicRoughnessTexture')
        if slot is not None:
            m['occlusionTexture'] = {'index': slot['index']}
    s = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    s += b' ' * (-len(s) % 4)
    path.write_bytes(struct.pack('<4s4I', b'glTF', 2, len(s) + len(binary) + 20, len(s), 0x4E4F534A) + s + binary)
    return path


def verify_glb(name):
    path = OUT / f'{name}.glb'
    doc, binary = read_glb(path)

    def array(i):
        a = doc['accessors'][i]
        view = doc['bufferViews'][a['bufferView']]
        size = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        fmt = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        offset = 8 + view.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(binary, fmt, count=a['count'] * size, offset=offset).reshape(-1, size)

    for m in doc['materials']:
        pbr = m['pbrMetallicRoughness']
        for slot in (m['normalTexture'], pbr['baseColorTexture'], pbr['metallicRoughnessTexture']):
            img = doc['images'][doc['textures'][slot['index']]['source']]
            assert img['mimeType'] == 'image/jpeg' and 'bufferView' in img
            view = doc['bufferViews'][img['bufferView']]
            off = view.get('byteOffset', 0) + 8
            im = Image.open(io.BytesIO(binary[off:off + view['byteLength']]))
            im.verify()

    for node in doc['nodes']:
        assert not {'rotation', 'translation', 'scale', 'matrix'}.intersection(node), f'Non-identity node: {node}'

    positions = []
    total = bad_uv = 0
    bridge_deck_bounds = None

    for mesh in doc['meshes']:
        mesh_pts = []
        for p in mesh['primitives']:
            a = p['attributes']
            assert 'COLOR_0' in a and 'NORMAL' in a and 'TANGENT' in a
            assert 'KHR_draco_mesh_compression' not in p.get('extensions', {})
            idx = array(p['indices']).reshape(-1, 3)
            total += len(idx)
            verts = array(a['POSITION'])
            positions.append(verts)
            mesh_pts.append(verts)
            tang = array(a['TANGENT'])
            assert np.isfinite(tang).all() and np.linalg.norm(tang[:, :3], axis=1).min() > 0.9
            uv = array(a['TEXCOORD_0'])[idx].astype(float)
            assert np.isfinite(uv).all()
            ab, ac = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
            bad_uv += int((np.abs(ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0]) < 1e-10).sum())
            v = verts[idx].astype(float)
            assert np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1).min() > 1e-10
        if mesh['name'] == 'bridge-deck':
            mp = np.concatenate(mesh_pts)
            bridge_deck_bounds = (mp.min(0), mp.max(0))

    xyz = np.concatenate(positions)
    lo, hi = xyz.min(0), xyz.max(0)
    size_mib = path.stat().st_size / (1024.0 * 1024.0)
    lo_t, hi_t, max_mib = LIMITS[name]

    assert abs(lo[1]) < 1e-4, f'{name}: minY={lo[1]:.5f} != 0'
    assert bad_uv == 0, f'{name}: bad_uv={bad_uv}'

    extra = ''
    if name == 'park_gateway_arch':
        # Verify unobstructed 16.0 m x 6.5 m clear drive-through opening!
        intruding = xyz[(np.abs(xyz[:, 0]) < 8.0) & (xyz[:, 1] < 6.5)]
        assert len(intruding) == 0, f'park_gateway_arch: {len(intruding)} verts intrude into 16x6.5 m road opening!'
        extra = ' | CLEAR 16x6.5m OK'
    elif name == 'stone_arch_bridge':
        assert bridge_deck_bounds is not None, 'stone_arch_bridge: missing bridge-deck node!'
        dlo, dhi = bridge_deck_bounds
        assert abs(dhi[1] - 5.200) < 0.005, f'bridge-deck maxY={dhi[1]:.4f} != 5.200'
        extra = f' | bridge-deck Y={dhi[1]:.3f}m OK'

    fmt = lambda v: '(' + ', '.join(f'{q:6.2f}' for q in v) + ')'
    dims = hi - lo
    print(
        f'{path.name:24} {size_mib:5.2f} MiB  {total:6d} tris  {len(doc["images"]):2d} imgs  '
        f'badUV={bad_uv}  min={fmt(lo)}  max={fmt(hi)}  size={fmt(dims)}{extra}',
        flush=True,
    )
    ok = (0.1 < size_mib <= max_mib) and (lo_t <= total <= hi_t) and (bad_uv == 0)
    if not ok:
        print(f'  WARNING: {name} outside target bounds ({lo_t}..{hi_t} tris, <= {max_mib} MiB)!', flush=True)
    return ok


# ===========================================================================
# 4-Panel 1920x1080 Cycles Beauty Sheet Renderer (directly imports exported GLBs!)
# ===========================================================================

def render_beauty_sheet(out_paths):
    """Render a clean 1920x1080 4-panel 3-quarter Cycles verification beauty sheet."""
    panels = [
        {
            'name': 'park_gateway_arch',
            'title': '1. PARK GATEWAY ARCH (park_gateway_arch.glb)',
            'sub': '16.4m x 6.76m Clear Span · Stacked River-Cobble Piers · Carved Timber Portal',
            'cam_dir': (0.42, -1.05, 0.36),
            'dist_mul': 1.48,
            'target_z_bias': 0.46,
            'sun_rot': (math.radians(52), math.radians(12), math.radians(38)),
        },
        {
            'name': 'stone_arch_bridge',
            'title': '2. CCC STONE ARCH BRIDGE (stone_arch_bridge.glb)',
            'sub': '34m x 15m Double-Arch Granite Span · Cutwater Pier · bridge-deck Y = +5.20m',
            'cam_dir': (0.58, -1.02, 0.44),
            'dist_mul': 1.42,
            'target_z_bias': 0.48,
            'sun_rot': (math.radians(54), math.radians(10), math.radians(46)),
        },
        {
            'name': 'pillbox_bunker',
            'title': '3. PILLBOX BUNKER (pillbox_bunker.glb)',
            'sub': '10m x 8m Casemate · +Z Firing Embrasure & Blast Brow · Ocoee Stone Cladding',
            'cam_dir': (0.56, -1.05, 0.46),
            'dist_mul': 1.48,
            'target_z_bias': 0.42,
            'sun_rot': (math.radians(48), math.radians(14), math.radians(42)),
        },
        {
            'name': 'visitor_lodge',
            'title': '4. SUGARLANDS VISITOR LODGE HQ (visitor_lodge.glb)',
            'sub': '24m x 14m 2-Story Stone & Timber Lodge · Warm Amber Windows (#E89A3C)',
            'cam_dir': (-0.52, -1.04, 0.42),
            'dist_mul': 1.45,
            'target_z_bias': 0.44,
            'sun_rot': (math.radians(50), math.radians(10), math.radians(-36)),
        },
    ]

    pw, ph = 960, 540
    sheet = Image.new('RGB', (pw * 2, ph * 2), (24, 28, 34))
    tmp_dir = Path('/tmp/lg_beauty_panels')
    tmp_dir.mkdir(parents=True, exist_ok=True)

    f_title = load_serif_font(20, bold=True)
    f_sub = load_serif_font(13, bold=False)

    for idx, spec in enumerate(panels):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'
        scene.cycles.device = 'CPU'
        scene.cycles.samples = 40
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 4
        scene.cycles.diffuse_bounces = 2
        scene.cycles.glossy_bounces = 2
        scene.render.resolution_x = pw
        scene.render.resolution_y = ph
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = 'PNG'
        scene.view_settings.view_transform = 'AgX'
        try:
            scene.view_settings.look = 'AgX - Medium High Contrast'
        except Exception:
            pass
        scene.view_settings.exposure = 0.15

        # Import exported GLB directly to verify the EXACT shipping asset!
        glb_path = OUT / f"{spec['name']}.glb"
        bpy.ops.import_scene.gltf(filepath=str(glb_path))

        # Compute world bounding box of imported meshes
        pts = []
        for obj in bpy.context.scene.objects:
            if obj.type == 'MESH':
                # Ensure vertex colors multiply base color in Cycles just like Three.js/glTF!
                for mat in obj.data.materials:
                    if mat and mat.use_nodes:
                        nt = mat.node_tree
                        bs = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                        if bs and bs.inputs['Base Color'].is_linked:
                            src_sock = bs.inputs['Base Color'].links[0].from_socket
                            # Check if vertex color already mixed
                            if src_sock.node.type != 'MIX':
                                vc = nt.nodes.new('ShaderNodeVertexColor')
                                vc.layer_name = 'Weathering'
                                mix_n = nt.nodes.new('ShaderNodeMix')
                                mix_n.data_type = 'RGBA'
                                mix_n.blend_type = 'MULTIPLY'
                                mix_n.inputs['Factor'].default_value = 1.0
                                nt.links.new(src_sock, mix_n.inputs[6])
                                nt.links.new(vc.outputs['Color'], mix_n.inputs[7])
                                nt.links.new(mix_n.outputs[2], bs.inputs['Base Color'])
                for corner in obj.bound_box:
                    pts.append(obj.matrix_world @ V(corner))

        arr = np.array([(p.x, p.y, p.z) for p in pts])
        lo, hi = arr.min(0), arr.max(0)
        span = hi - lo
        center = V((0.5 * (lo[0] + hi[0]), 0.5 * (lo[1] + hi[1]), lo[2] + span[2] * spec['target_z_bias']))
        radius = 0.5 * float(np.linalg.norm(span))

        # Ground turntable matte plinth (autumn smoky mountain meadow/slate)
        bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=max(12.0, radius * 2.2), depth=0.4, location=(0.0, 0.0, -0.201))
        g_obj = bpy.context.active_object
        g_mat = bpy.data.materials.new('GroundMat')
        g_mat.use_nodes = True
        g_bs = g_mat.node_tree.nodes['Principled BSDF']
        if spec['name'] == 'stone_arch_bridge':
            g_bs.inputs['Base Color'].default_value = (0.10, 0.14, 0.16, 1.0)
            g_bs.inputs['Roughness'].default_value = 0.25
        else:
            g_bs.inputs['Base Color'].default_value = (0.16, 0.17, 0.14, 1.0)
            g_bs.inputs['Roughness'].default_value = 0.92
        g_obj.data.materials.append(g_mat)

        # Appalachian Autumn Dawn studio sky gradient (cool Blue Ridge zenith -> warm golden-apricot horizon)
        world = bpy.data.worlds.new('DawnWorld')
        scene.world = world
        world.use_nodes = True
        wn = world.node_tree.nodes
        wl = world.node_tree.links
        bg = wn['Background']
        tex_coord = wn.new('ShaderNodeTexCoord')
        sep_xyz = wn.new('ShaderNodeSeparateXYZ')
        ramp = wn.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.0
        ramp.color_ramp.elements[0].color = (0.28, 0.34, 0.42, 1.0)   # Cool valley slate mist
        e_mid = ramp.color_ramp.elements.new(0.14)
        e_mid.color = (0.76, 0.58, 0.42, 1.0)                         # Soft golden-apricot dawn band
        ramp.color_ramp.elements[1].position = 0.55
        ramp.color_ramp.elements[1].color = (0.24, 0.34, 0.48, 1.0)   # Crisp Blue Ridge dawn sky
        wl.new(tex_coord.outputs['Generated'], sep_xyz.inputs['Vector'])
        wl.new(sep_xyz.outputs['Z'], ramp.inputs['Fac'])
        wl.new(ramp.outputs['Color'], bg.inputs['Color'])
        bg.inputs['Strength'].default_value = 0.85

        # Key Dawn Sun
        sun_data = bpy.data.lights.new('DawnSun', type='SUN')
        sun_data.energy = 3.8
        sun_data.color = (1.0, 0.85, 0.68)
        sun_data.angle = math.radians(1.8)
        sun_obj = bpy.data.objects.new('DawnSun', sun_data)
        sun_obj.rotation_euler = spec['sun_rot']
        scene.collection.objects.link(sun_obj)

        # Cool Blue Ridge Rim / Fill light
        fill_data = bpy.data.lights.new('SkyFill', type='AREA')
        fill_data.energy = 280.0 * (radius / 8.0) ** 2
        fill_data.color = (0.64, 0.78, 0.96)
        fill_data.size = radius * 1.5
        fill_obj = bpy.data.objects.new('SkyFill', fill_data)
        fill_obj.location = center + V((-spec['cam_dir'][0] * radius * 2.2, radius * 1.6, radius * 1.6))
        fill_dir = center - fill_obj.location
        fill_obj.rotation_euler = fill_dir.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(fill_obj)

        # 3-Quarter Camera
        cam_data = bpy.data.cameras.new('Cam')
        cam_data.lens = 40.0
        cam_data.clip_end = 500.0
        cam_obj = bpy.data.objects.new('Cam', cam_data)
        cdir = V(spec['cam_dir']).normalized()
        cam_obj.location = center + cdir * (radius * 2.25 * spec['dist_mul'])
        look = center - cam_obj.location
        cam_obj.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(cam_obj)
        scene.camera = cam_obj

        panel_png = tmp_dir / f"panel_{idx}_{spec['name']}.png"
        scene.render.filepath = str(panel_png)
        bpy.ops.render.render(write_still=True)

        p_im = Image.open(panel_png).convert('RGB')
        p_draw = ImageDraw.Draw(p_im)
        # Clean dark translucent-style banner bar at top of each panel
        p_draw.rectangle([0, 0, pw, 54], fill=(18, 22, 27))
        p_draw.line([(0, 54), (pw, 54)], fill=(214, 166, 86), width=2)
        p_draw.text((16, 10), spec['title'], fill=(242, 226, 192), font=f_title)
        p_draw.text((16, 34), spec['sub'], fill=(176, 188, 198), font=f_sub)

        gx = (idx % 2) * pw
        gy = (idx // 2) * ph
        sheet.paste(p_im, (gx, gy))

    # Crisp divider crossbars
    s_draw = ImageDraw.Draw(sheet)
    s_draw.line([(pw, 0), (pw, ph * 2)], fill=(214, 166, 86), width=3)
    s_draw.line([(0, ph), (pw * 2, ph)], fill=(214, 166, 86), width=3)

    for out_p in out_paths:
        Path(out_p).parent.mkdir(parents=True, exist_ok=True)
        sheet.save(out_p, 'PNG', optimize=True)
        print(f'Saved beauty sheet -> {out_p}', flush=True)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    render_targets = []
    skip_build = '--render-only' in argv
    only_assets = None
    i = 0
    while i < len(argv):
        if argv[i] == '--render-sheet' and i + 1 < len(argv):
            render_targets.append(argv[i + 1])
            i += 2
        elif argv[i] == '--only' and i + 1 < len(argv):
            only_assets = set(argv[i + 1].split(','))
            i += 2
        else:
            i += 1

    builders = [
        ('park_gateway_arch', build_park_gateway_arch, False),
        ('stone_arch_bridge', build_stone_arch_bridge, False),
        ('pillbox_bunker', build_pillbox_bunker, False),
        ('visitor_lodge', build_visitor_lodge, False),
    ]

    if not skip_build:
        for name, fn, center_xy in builders:
            if only_assets and name not in only_assets:
                continue
            fn()
            save(exact_center_xy=center_xy)

        print('\n=== LAUREL GATE HERO LANDMARKS VERIFICATION ===', flush=True)
        all_ok = True
        for name, _, _ in builders:
            if only_assets and name not in only_assets:
                continue
            if not verify_glb(name):
                all_ok = False
        assert all_ok, 'One or more Laurel Gate landmarks failed budget/geometry verification!'
        print('ALL 4 LAUREL GATE HERO LANDMARKS VERIFIED!', flush=True)

    if render_targets:
        render_beauty_sheet(render_targets)


if __name__ == '__main__':
    main()
