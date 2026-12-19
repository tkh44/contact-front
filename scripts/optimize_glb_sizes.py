#!/home/tkh/Work/iron-crossing/tools/blender/4.5/python/bin/python3.11
"""
GLB Binary Texture Optimizer for Contact Front: The Last Span (Cloudflare Workers Static Assets).

Parses glTF 2.0 binary (.glb) JSON + BIN chunks and re-encodes bloated uncompressed
embedded PNG textures inside copied dist/assets/models/*.glb files while preserving:
  - 100% valid glTF 2.0 headers, chunk types, and 4-byte alignment (0x20 for JSON, 0x00 for BIN)
  - All mesh geometry, vertex attributes, skeletons, skin weights, animations, and node names
  - Tangent-space Normal map fidelity (crisp PNG when total GLB fits < max_mib, else 4:4:4 q=92 JPEG)
  - BaseColor & ORM (Occlusion/Roughness/Metallic) fidelity (4:4:4 q=88 JPEG, or quantized PNG if alpha)
"""

from __future__ import annotations

import argparse
import io
import json
import pathlib
import struct
import sys
from typing import Any

from PIL import Image, ImageFile

ImageFile.MAXBLOCK = 16 * 1024 * 1024

GLB_MAGIC = b"glTF"
GLB_VERSION = 2
CHUNK_JSON = b"JSON"
CHUNK_BIN = b"BIN\x00"
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def align4(n: int) -> int:
    rem = n % 4
    return 0 if rem == 0 else (4 - rem)


def collect_normal_image_indices(gltf: dict[str, Any]) -> set[int]:
    normal_indices: set[int] = set()
    textures = gltf.get("textures") or []
    for mat in gltf.get("materials") or []:
        norm_info = mat.get("normalTexture")
        if isinstance(norm_info, dict) and isinstance(norm_info.get("index"), int):
            tex_idx = norm_info["index"]
            if 0 <= tex_idx < len(textures):
                src = textures[tex_idx].get("source")
                if isinstance(src, int):
                    normal_indices.add(src)
    for idx, img in enumerate(gltf.get("images") or []):
        name = str(img.get("name") or "").lower()
        if "normal" in name or name.endswith("_n") or "_norm" in name:
            normal_indices.add(idx)
    return normal_indices


def image_has_transparency(im: Image.Image) -> bool:
    if im.mode in ("RGBA", "LA") or ("transparency" in im.info):
        rgba = im.convert("RGBA")
        amin, _ = rgba.getchannel("A").getextrema()
        return amin < 252
    return False


def encode_jpeg_444(im: Image.Image, quality: int, max_dim: int | None = None) -> bytes:
    rgb = im.convert("RGB")
    if max_dim and (rgb.width > max_dim or rgb.height > max_dim):
        rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    rgb.save(buf, format="JPEG", quality=quality, subsampling=0, optimize=True)
    return buf.getvalue()


def encode_quantized_png(im: Image.Image, max_dim: int | None = None) -> bytes:
    rgba = im.convert("RGBA")
    if max_dim and (rgba.width > max_dim or rgba.height > max_dim):
        rgba.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    quant = rgba.quantize(colors=256, method=Image.Quantize.FASTOCTREE)
    buf = io.BytesIO()
    quant.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def parse_glb(path: pathlib.Path) -> tuple[dict[str, Any], bytes]:
    raw = path.read_bytes()
    if len(raw) < 20:
        raise ValueError(f"{path}: file too short ({len(raw)} bytes)")
    magic, version, total_len = struct.unpack_from("<4sII", raw, 0)
    if magic != GLB_MAGIC or version != GLB_VERSION:
        raise ValueError(f"{path}: invalid GLB header magic={magic!r} version={version}")
    if total_len != len(raw):
        raise ValueError(f"{path}: header length {total_len} != actual size {len(raw)}")

    c0_len, c0_type = struct.unpack_from("<I4s", raw, 12)
    if c0_type != CHUNK_JSON:
        raise ValueError(f"{path}: chunk 0 is {c0_type!r}, expected JSON")
    json_end = 20 + c0_len
    gltf = json.loads(raw[20:json_end].decode("utf-8"))

    bin_data = b""
    if json_end < len(raw):
        c1_len, c1_type = struct.unpack_from("<I4s", raw, json_end)
        if c1_type != CHUNK_BIN:
            raise ValueError(f"{path}: chunk 1 is {c1_type!r}, expected BIN")
        bin_start = json_end + 8
        bin_data = raw[bin_start : bin_start + c1_len]
    return gltf, bin_data


def pack_glb(
    gltf: dict[str, Any],
    old_bin: bytes,
    replaced_image_bvs: dict[int, tuple[bytes, str]],
    image_bv_to_img_indices: dict[int, list[int]],
) -> bytes:
    gltf_copy: dict[str, Any] = json.loads(json.dumps(gltf))
    bvs = gltf_copy.get("bufferViews") or []
    imgs = gltf_copy.get("images") or []

    new_bin = bytearray()
    seen_non_image_slices: dict[tuple[int, int], int] = {}

    for bv_idx, bv in enumerate(bvs):
        if bv.get("buffer", 0) != 0:
            continue
        old_offset = int(bv.get("byteOffset", 0))
        old_length = int(bv["byteLength"])

        if bv_idx in replaced_image_bvs:
            payload, new_mime = replaced_image_bvs[bv_idx]
            pad = align4(len(new_bin))
            if pad:
                new_bin.extend(b"\x00" * pad)
            new_offset = len(new_bin)
            new_bin.extend(payload)
            bv["byteOffset"] = new_offset
            bv["byteLength"] = len(payload)
            for img_idx in image_bv_to_img_indices.get(bv_idx, []):
                imgs[img_idx]["mimeType"] = new_mime
        else:
            key = (old_offset, old_length)
            if key in seen_non_image_slices:
                bv["byteOffset"] = seen_non_image_slices[key]
                bv["byteLength"] = old_length
            else:
                payload = old_bin[old_offset : old_offset + old_length]
                if len(payload) != old_length:
                    raise ValueError(
                        f"bufferView {bv_idx} out of bounds ({old_offset}+{old_length} > {len(old_bin)})"
                    )
                pad = align4(len(new_bin))
                if pad:
                    new_bin.extend(b"\x00" * pad)
                new_offset = len(new_bin)
                new_bin.extend(payload)
                bv["byteOffset"] = new_offset
                bv["byteLength"] = old_length
                seen_non_image_slices[key] = new_offset

    bin_tail_pad = align4(len(new_bin))
    if bin_tail_pad:
        new_bin.extend(b"\x00" * bin_tail_pad)

    if gltf_copy.get("buffers"):
        gltf_copy["buffers"][0]["byteLength"] = len(new_bin)

    json_bytes = json.dumps(gltf_copy, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_pad = align4(len(json_bytes))
    if json_pad:
        json_bytes += b" " * json_pad

    total_length = 12 + 8 + len(json_bytes) + 8 + len(new_bin)
    out = bytearray(total_length)
    struct.pack_into("<4sII", out, 0, GLB_MAGIC, GLB_VERSION, total_length)
    struct.pack_into("<I4s", out, 12, len(json_bytes), CHUNK_JSON)
    out[20 : 20 + len(json_bytes)] = json_bytes
    c1_pos = 20 + len(json_bytes)
    struct.pack_into("<I4s", out, c1_pos, len(new_bin), CHUNK_BIN)
    out[c1_pos + 8 : c1_pos + 8 + len(new_bin)] = new_bin
    return bytes(out)


def verify_glb_bytes(data: bytes, label: str, max_bytes: int) -> dict[str, Any]:
    if len(data) < 28:
        raise AssertionError(f"{label}: output too short ({len(data)}B)")
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    assert magic == GLB_MAGIC, f"{label}: bad magic {magic!r}"
    assert version == GLB_VERSION, f"{label}: bad version {version}"
    assert total_len == len(data), f"{label}: total_len {total_len} != {len(data)}"
    c0_len, c0_type = struct.unpack_from("<I4s", data, 12)
    assert c0_type == CHUNK_JSON and c0_len % 4 == 0, f"{label}: bad JSON chunk"
    gltf = json.loads(data[20 : 20 + c0_len].decode("utf-8"))
    c1_pos = 20 + c0_len
    c1_len, c1_type = struct.unpack_from("<I4s", data, c1_pos)
    assert c1_type == CHUNK_BIN and c1_len % 4 == 0, f"{label}: bad BIN chunk"
    assert c1_pos + 8 + c1_len == total_len, f"{label}: chunk lengths mismatch total"
    assert gltf["buffers"][0]["byteLength"] <= c1_len, f"{label}: buffer[0] exceeds BIN chunk"
    for idx, bv in enumerate(gltf.get("bufferViews") or []):
        end = int(bv.get("byteOffset", 0)) + int(bv["byteLength"])
        assert end <= c1_len, f"{label}: bufferView {idx} exceeds BIN chunk ({end} > {c1_len})"
    if len(data) >= max_bytes:
        raise AssertionError(
            f"{label}: optimized size {len(data) / 1048576:.2f} MiB still >= {max_bytes / 1048576:.2f} MiB"
        )
    return gltf


def optimize_glb_file(path: pathlib.Path, threshold_bytes: int, max_bytes: int) -> tuple[int, int, bool]:
    orig_size = path.stat().st_size
    if orig_size <= threshold_bytes:
        # Still verify valid glTF 2.0 binary header
        parse_glb(path)
        return orig_size, orig_size, False

    gltf, old_bin = parse_glb(path)
    images = gltf.get("images") or []
    bvs = gltf.get("bufferViews") or []
    if not images:
        return orig_size, orig_size, False

    normal_img_indices = collect_normal_image_indices(gltf)
    image_bv_to_img_indices: dict[int, list[int]] = {}
    for img_idx, img in enumerate(images):
        bv_idx = img.get("bufferView")
        if isinstance(bv_idx, int):
            image_bv_to_img_indices.setdefault(bv_idx, []).append(img_idx)

    # Decode source images once
    decoded: dict[int, tuple[Image.Image, bytes, str, bool, bool]] = {}
    non_image_bytes = sum(
        int(bv["byteLength"])
        for bv_idx, bv in enumerate(bvs)
        if bv_idx not in image_bv_to_img_indices
    )
    normal_png_bytes = 0

    for bv_idx, img_indices in image_bv_to_img_indices.items():
        bv = bvs[bv_idx]
        off = int(bv.get("byteOffset", 0))
        ln = int(bv["byteLength"])
        raw_img = old_bin[off : off + ln]
        mime = str(images[img_indices[0]].get("mimeType") or "")
        is_normal = any(i in normal_img_indices for i in img_indices)
        im = Image.open(io.BytesIO(raw_img))
        im.load()
        has_alpha = image_has_transparency(im)
        decoded[bv_idx] = (im, raw_img, mime, is_normal, has_alpha)
        if is_normal:
            normal_png_bytes += ln

    # Keep Normal maps as crisp PNG only when raw normal PNGs + geometry stay well under 7.5 MiB;
    # otherwise encode Normal maps as 4:4:4 q=92 JPEG so every .glb stays comfortably < 10 MiB.
    attempts: list[tuple[bool, int, int, int | None]] = [
        (True, 88, 92, None),   # Keep Normal PNGs, BaseColor/ORM q=88 JPEG
        (False, 88, 92, None),  # Normal 4:4:4 q=92 JPEG, BaseColor/ORM 4:4:4 q=88 JPEG
        (False, 82, 88, None),  # Slightly tighter 1K 4:4:4 JPEG
        (False, 78, 85, 768),   # 768x768 4:4:4 JPEG for 27-30 texture mega-dioramas
        (False, 74, 82, 512),   # Emergency 512x512 cap if geometry alone is huge
    ]

    if non_image_bytes + normal_png_bytes > int(7.5 * 1024 * 1024):
        attempts = attempts[1:]

    best_bytes: bytes | None = None
    for keep_normal_png, base_q, norm_q, max_dim in attempts:
        replaced: dict[int, tuple[bytes, str]] = {}
        for bv_idx, (im, raw_img, mime, is_normal, has_alpha) in decoded.items():
            is_png = mime == "image/png" or raw_img[:8] == PNG_SIGNATURE
            if not is_png and max_dim is None:
                continue
            if has_alpha:
                enc = encode_quantized_png(im, max_dim=max_dim)
                if len(enc) < len(raw_img):
                    replaced[bv_idx] = (enc, "image/png")
            elif is_normal and keep_normal_png and max_dim is None:
                continue
            else:
                q = norm_q if is_normal else base_q
                enc = encode_jpeg_444(im, quality=q, max_dim=max_dim)
                if len(enc) < len(raw_img):
                    replaced[bv_idx] = (enc, "image/jpeg")

        candidate = pack_glb(gltf, old_bin, replaced, image_bv_to_img_indices)
        best_bytes = candidate
        if len(candidate) < max_bytes:
            break

    assert best_bytes is not None
    verify_glb_bytes(best_bytes, path.name, max_bytes=max_bytes)
    tmp_path = path.with_suffix(".glb.tmp")
    tmp_path.write_bytes(best_bytes)
    tmp_path.replace(path)
    return orig_size, len(best_bytes), True


def resolve_targets(paths: list[str]) -> list[pathlib.Path]:
    if not paths:
        default_dir = pathlib.Path(__file__).resolve().parent.parent / "dist" / "assets" / "models"
        paths = [str(default_dir)]
    out: list[pathlib.Path] = []
    for p_str in paths:
        p = pathlib.Path(p_str).resolve()
        if p.is_dir():
            out.extend(sorted(p.glob("*.glb")))
        elif p.is_file() and p.suffix.lower() == ".glb":
            out.append(p)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Optimize embedded GLB textures for Cloudflare Static Assets.")
    parser.add_argument("targets", nargs="*", help="GLB files or directories (default: dist/assets/models)")
    parser.add_argument(
        "--threshold-mib",
        type=float,
        default=9.5,
        help="Optimize any GLB larger than this threshold in MiB (default: 9.5 MiB)",
    )
    parser.add_argument(
        "--max-mib",
        type=float,
        default=10.0,
        help="Maximum allowed post-optimization GLB size in MiB (default: 10.0 MiB)",
    )
    args = parser.parse_args()

    threshold_bytes = int(args.threshold_mib * 1024 * 1024)
    max_bytes = int(args.max_mib * 1024 * 1024)
    files = resolve_targets(args.targets)
    if not files:
        print("No .glb files found to inspect.", file=sys.stderr)
        return 0

    total_before = 0
    total_after = 0
    optimized_count = 0

    for glb_path in files:
        before, after, changed = optimize_glb_file(glb_path, threshold_bytes=threshold_bytes, max_bytes=max_bytes)
        total_before += before
        total_after += after
        if changed:
            optimized_count += 1
            print(
                f"  [optimized] {glb_path.name}: {before / 1048576:.2f} MiB -> {after / 1048576:.2f} MiB "
                f"(-{(1.0 - after / before) * 100:.1f}%)"
            )
        else:
            print(f"  [kept]      {glb_path.name}: {after / 1048576:.2f} MiB")

    print(
        f"GLB optimization summary: {len(files)} files checked, {optimized_count} optimized, "
        f"{total_before / 1048576:.2f} MiB -> {total_after / 1048576:.2f} MiB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
