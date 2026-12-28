// Build-time non-destructive glTF 2.0 (.glb) asset compression pipeline.
// Never modifies source assets in assets/models/; outputs compressed GLBs + shared
// KTX2/Basis Universal (or WebP fallback) textures into dist/assets/models/ or
// dist-solo/assets/models/ with SHA-256 content-hash caching so repeat builds stay < 0.5s.
//
// Pipeline layers (all verified against Three.js r187 GLTFLoader + WebGL2):
//   1. KHR_texture_basisu (.ktx2) when Khronos `toktx` is available (and CONTACT_FRONT_KTX2 !== '0'):
//      - Albedo / Emissive (sRGB): ETC1S + BasisLZ + full mipmaps
//      - Normal / ORM (linear): UASTC + Zstd + full mipmaps (--normalize on normals, 3-ch RGB)
//      Deduplicates identical encoded textures (>= 32 KiB shared by >= 2 GLBs) into shared/<sha256>.ktx2.
//      Transparently falls back to EXT_texture_webp (albedo q=88, emissive q=90, ORM q=92, normal q=94)
//      when `toktx` is absent or CONTACT_FRONT_KTX2=0, or for any non-multiple-of-4 image.
//   2. KHR_mesh_quantization + core glTF 2.0 quantization: compacts NORMAL (BYTE snorm
//      VEC3, stride 4), TANGENT (BYTE snorm VEC4), COLOR_0 (UBYTE unorm VEC4), and
//      [0,1] TEXCOORD_0 (USHORT unorm VEC2) while keeping POSITION FLOAT32, JOINTS_0,
//      WEIGHTS_0, skins, and animations 100% bit-exact.
//   3. EXT_meshopt_compression: lossless meshopt v0 ATTRIBUTES + INDICES compression
//      decoded natively at 1+ GB/s by Three.js MeshoptDecoder (inline WASM SIMD).

import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const COMPRESS_PIPELINE_VERSION = 'w4-ktx2-webp-quant-meshopt-v1';

const GLB_MAGIC = 0x46546c67; // 'glTF'
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'
const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);

const DEFAULT_MAX_ASSET_BYTES = 24 * 1024 * 1024;
const DEFAULT_SHARE_MIN_BYTES = 32 * 1024; // 32 KiB threshold for cross-GLB sharing
const DEFAULT_WEBP_QUALITIES = Object.freeze({
  albedo: 88,
  emissive: 90,
  orm: 92,
  normal: 94
});
const DEFAULT_KTX2_CONFIG = Object.freeze({
  albedoClevel: 2,
  albedoQlevel: 192,
  emissiveClevel: 2,
  emissiveQlevel: 210,
  uastcQuality: 2,
  normalRdoL: 0.5,
  ormRdoL: 0.75,
  zstdLevel: 16
});

let _cachedToktxPath = undefined;

function isExecutableFile(filePath) {
  if (!filePath) return false;
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Auto-discover Khronos `toktx` binary in explicit options, env override, $PATH,
 * and standard user-space install locations (`/home/tkh/Tools/ktx/bin/toktx`, `~/Tools/ktx/bin/toktx`).
 */
export function findToktxBinary(options = {}) {
  const explicit = options.toktxBin || process.env.CONTACT_FRONT_TOKTX_BIN;
  if (explicit) {
    return isExecutableFile(explicit) ? explicit : null;
  }
  if (_cachedToktxPath !== undefined && options.skipCache !== true) {
    return _cachedToktxPath;
  }

  const candidates = [];
  const pathEnv = process.env.PATH || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    if (dir) candidates.push(path.join(dir, 'toktx'));
  }
  candidates.push('/home/tkh/Tools/ktx/bin/toktx');
  const home = os.homedir();
  if (home) candidates.push(path.join(home, 'Tools', 'ktx', 'bin', 'toktx'));

  let found = null;
  for (const cand of candidates) {
    if (isExecutableFile(cand)) {
      found = cand;
      break;
    }
  }
  if (options.skipCache !== true) _cachedToktxPath = found;
  return found;
}

export function isKtx2EnabledByEnv() {
  const raw = String(process.env.CONTACT_FRONT_KTX2 ?? '').trim().toLowerCase();
  return raw !== '0' && raw !== 'false' && raw !== 'off' && raw !== 'no';
}

export function getImageDimensions(buf, mimeType) {
  if (!buf || buf.length < 24) return null;
  if (mimeType === 'image/png' || (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (mimeType === 'image/jpeg' || (buf[0] === 0xff && buf[1] === 0xd8)) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buf[i + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      }
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        i += 2;
        continue;
      }
      const segLen = buf.readUInt16BE(i + 2);
      if (segLen < 2) break;
      i += 2 + segLen;
    }
  }
  return null;
}

let _ktxTmpSeq = 0;

export async function encodeImageToKtx2(rawBuf, mimeType, role, toktxBin, opts = {}) {
  if (!toktxBin) return null;
  const dims = getImageDimensions(rawBuf, mimeType);
  if (!dims || dims.width < 4 || dims.height < 4 || (dims.width & 3) !== 0 || (dims.height & 3) !== 0) {
    return null;
  }

  const cfg = { ...DEFAULT_KTX2_CONFIG, ...(opts.ktx2Config || {}) };
  const threads = Math.max(1, Number(opts.toktxThreads) || 2);
  const inExt = mimeType === 'image/png' ? 'png' : 'jpg';
  const stem = `ic-toktx-${process.pid}-${++_ktxTmpSeq}`;
  const inFile = path.join(os.tmpdir(), `${stem}.${inExt}`);
  const outFile = path.join(os.tmpdir(), `${stem}.ktx2`);

  let args;
  if (role === 'normal') {
    // 3-channel tangent-space RGB linear UASTC + Zstd + unit-normalized mipmaps.
    // Never use ETC1S or 2-channel --normal_mode swizzle (Three.js MeshStandardMaterial samples RGB).
    args = [
      '--t2',
      '--encode', 'uastc',
      '--uastc_quality', String(cfg.uastcQuality),
      '--uastc_rdo_l', String(cfg.normalRdoL),
      '--zcmp', String(cfg.zstdLevel),
      '--genmipmap',
      '--normalize',
      '--assign_oetf', 'linear',
      '--assign_primaries', 'bt709',
      '--threads', String(threads),
      outFile,
      inFile
    ];
  } else if (role === 'orm') {
    // Linear metallic-roughness / occlusion packed channels: UASTC + Zstd + mipmaps.
    args = [
      '--t2',
      '--encode', 'uastc',
      '--uastc_quality', String(cfg.uastcQuality),
      '--uastc_rdo_l', String(cfg.ormRdoL),
      '--zcmp', String(cfg.zstdLevel),
      '--genmipmap',
      '--assign_oetf', 'linear',
      '--assign_primaries', 'bt709',
      '--threads', String(threads),
      outFile,
      inFile
    ];
  } else {
    // Albedo / Emissive (sRGB): ETC1S + BasisLZ + mipmaps.
    const isEmissive = role === 'emissive';
    const clevel = isEmissive ? cfg.emissiveClevel : cfg.albedoClevel;
    const qlevel = isEmissive ? cfg.emissiveQlevel : cfg.albedoQlevel;
    args = [
      '--t2',
      '--encode', 'etc1s',
      '--clevel', String(clevel),
      '--qlevel', String(qlevel),
      '--genmipmap',
      '--assign_oetf', 'srgb',
      '--assign_primaries', 'bt709',
      '--threads', String(threads),
      outFile,
      inFile
    ];
  }

  try {
    fs.writeFileSync(inFile, rawBuf);
    await execFileAsync(toktxBin, args, { maxBuffer: 8 * 1024 * 1024 });
    const ktx2Buf = fs.readFileSync(outFile);
    if (ktx2Buf.length > 64 && ktx2Buf.subarray(0, 12).equals(KTX2_MAGIC)) {
      return ktx2Buf;
    }
    return null;
  } finally {
    try { fs.rmSync(inFile, { force: true }); } catch {}
    try { fs.rmSync(outFile, { force: true }); } catch {}
  }
}

let _sharpLoader = null;
async function getSharp() {
  if (_sharpLoader === null) {
    _sharpLoader = import('sharp')
      .then((m) => m.default || m)
      .catch(() => null);
  }
  return _sharpLoader;
}

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex');
}

function align4(n) {
  return (n + 3) & ~3;
}

function formatMiB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

function addExtension(gltf, extName, required = true) {
  if (!Array.isArray(gltf.extensionsUsed)) gltf.extensionsUsed = [];
  if (!gltf.extensionsUsed.includes(extName)) gltf.extensionsUsed.push(extName);
  if (required) {
    if (!Array.isArray(gltf.extensionsRequired)) gltf.extensionsRequired = [];
    if (!gltf.extensionsRequired.includes(extName)) gltf.extensionsRequired.push(extName);
  }
}

export function parseGlb(bytes) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buf.length < 20) {
    throw new Error(`Invalid GLB: file too short (${buf.length} bytes)`);
  }
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  if (magic !== GLB_MAGIC || version !== GLB_VERSION) {
    throw new Error(`Invalid GLB header: magic=0x${magic.toString(16)} version=${version}`);
  }
  if (totalLen !== buf.length) {
    throw new Error(`Invalid GLB length: header=${totalLen} actual=${buf.length}`);
  }
  const c0Len = buf.readUInt32LE(12);
  const c0Type = buf.readUInt32LE(16);
  if (c0Type !== CHUNK_JSON) {
    throw new Error(`Invalid GLB chunk 0 type: 0x${c0Type.toString(16)}`);
  }
  const jsonEnd = 20 + c0Len;
  const gltf = JSON.parse(buf.subarray(20, jsonEnd).toString('utf8'));
  let bin = Buffer.alloc(0);
  if (jsonEnd < buf.length) {
    const c1Len = buf.readUInt32LE(jsonEnd);
    const c1Type = buf.readUInt32LE(jsonEnd + 4);
    if (c1Type !== CHUNK_BIN) {
      throw new Error(`Invalid GLB chunk 1 type: 0x${c1Type.toString(16)}`);
    }
    bin = buf.subarray(jsonEnd + 8, jsonEnd + 8 + c1Len);
  }
  return { gltf, bin };
}

export function verifyGlbBytes(bytes, label, maxBytes = DEFAULT_MAX_ASSET_BYTES) {
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buf.length < 28) throw new Error(`${label}: GLB too short (${buf.length}B)`);
  if (buf.length >= maxBytes) {
    throw new Error(`${label}: size ${formatMiB(buf.length)} >= limit ${formatMiB(maxBytes)}`);
  }
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  const totalLen = buf.readUInt32LE(8);
  if (magic !== GLB_MAGIC || version !== GLB_VERSION || totalLen !== buf.length) {
    throw new Error(`${label}: malformed GLB header`);
  }
  const c0Len = buf.readUInt32LE(12);
  const c0Type = buf.readUInt32LE(16);
  if (c0Type !== CHUNK_JSON || (c0Len & 3) !== 0) {
    throw new Error(`${label}: malformed JSON chunk`);
  }
  const gltf = JSON.parse(buf.subarray(20, 20 + c0Len).toString('utf8'));
  const c1Pos = 20 + c0Len;
  const c1Len = buf.readUInt32LE(c1Pos);
  const c1Type = buf.readUInt32LE(c1Pos + 4);
  if (c1Type !== CHUNK_BIN || (c1Len & 3) !== 0 || c1Pos + 8 + c1Len !== totalLen) {
    throw new Error(`${label}: malformed BIN chunk`);
  }
  const binLen = gltf.buffers?.[0]?.byteLength ?? 0;
  if (binLen > c1Len) {
    throw new Error(`${label}: buffer[0].byteLength ${binLen} > BIN chunk ${c1Len}`);
  }
  const fallbackLen = gltf.buffers?.[1]?.byteLength ?? 0;
  for (let i = 0; i < (gltf.bufferViews || []).length; i++) {
    const bv = gltf.bufferViews[i];
    const mo = bv.extensions?.EXT_meshopt_compression;
    if (mo) {
      const mEnd = (mo.byteOffset || 0) + (mo.byteLength || 0);
      if (mo.buffer !== 0 || mEnd > binLen) {
        throw new Error(`${label}: meshopt bufferView ${i} out of BIN bounds (${mEnd} > ${binLen})`);
      }
      const fEnd = (bv.byteOffset || 0) + bv.byteLength;
      if (bv.buffer === 1 && fEnd > fallbackLen) {
        throw new Error(`${label}: fallback bufferView ${i} out of bounds (${fEnd} > ${fallbackLen})`);
      }
    } else if (bv.buffer === 0) {
      const end = (bv.byteOffset || 0) + bv.byteLength;
      if (end > binLen) {
        throw new Error(`${label}: bufferView ${i} out of BIN bounds (${end} > ${binLen})`);
      }
    }
  }
  return gltf;
}

// --- Pure-JS meshopt v0 encoders (verified 100% bit-exact against Three.js MeshoptDecoder) ---

function getVertexBlockSize(vertexSize) {
  let result = Math.floor(8192 / vertexSize);
  result &= ~15;
  return result < 256 ? Math.max(result, 16) : 256;
}

/**
 * Encode a vertex attribute stream with meshopt vertex codec v0 (0xa0).
 * Uses optimal per-16-byte group selection (0-bit, 2-bit+escape, 4-bit+escape, 8-bit).
 */
export function encodeMeshoptVertexBuffer(src, count, stride) {
  if (stride < 4 || stride > 256 || (stride & 3) !== 0) {
    throw new Error(`Invalid meshopt vertex stride: ${stride}`);
  }
  const bytes = src instanceof Uint8Array ? src : new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  if (bytes.length !== count * stride) {
    throw new Error(`Vertex buffer length ${bytes.length} != count(${count}) * stride(${stride})`);
  }

  const out = [0xa0];
  const lastVertex = new Uint8Array(stride);
  const blockSize = getVertexBlockSize(stride);
  const deltas = new Uint8Array(256);

  for (let offset = 0; offset < count; offset += blockSize) {
    const n = Math.min(blockSize, count - offset);
    const nAligned = (n + 15) & ~15;
    const groupCount = nAligned >> 4;
    const headerSize = (groupCount + 3) >> 2;

    for (let k = 0; k < stride; k++) {
      let prev = lastVertex[k];
      for (let i = 0; i < n; i++) {
        const cur = bytes[(offset + i) * stride + k];
        const d = (cur - prev) & 0xff;
        deltas[i] = ((d << 1) ^ ((d & 0x80) ? 0xff : 0)) & 0xff;
        prev = cur;
      }
      for (let i = n; i < nAligned; i++) deltas[i] = 0;

      const headerStart = out.length;
      for (let h = 0; h < headerSize; h++) out.push(0);

      for (let g = 0; g < groupCount; g++) {
        const base = g << 4;
        let cnt0 = 0;
        let esc2 = 0;
        let esc4 = 0;
        for (let j = 0; j < 16; j++) {
          const v = deltas[base + j];
          if (v === 0) cnt0++;
          if (v >= 3) esc2++;
          if (v >= 15) esc4++;
        }

        const s0 = cnt0 === 16 ? 0 : 999;
        const s1 = 4 + esc2;
        const s2 = 8 + esc4;
        const s3 = 16;

        let code = 3;
        if (s0 <= s1 && s0 <= s2 && s0 <= s3) code = 0;
        else if (s1 <= s2 && s1 <= s3) code = 1;
        else if (s2 <= s3) code = 2;

        out[headerStart + (g >> 2)] |= code << ((g & 3) << 1);

        if (code === 1) {
          const esc = [];
          for (let j = 0; j < 16; j += 4) {
            let packed = 0;
            for (let t = 0; t < 4; t++) {
              const v = deltas[base + j + t];
              if (v >= 3) {
                packed = (packed << 2) | 3;
                esc.push(v);
              } else {
                packed = (packed << 2) | v;
              }
            }
            out.push(packed);
          }
          for (let e = 0; e < esc.length; e++) out.push(esc[e]);
        } else if (code === 2) {
          const esc = [];
          for (let j = 0; j < 16; j += 2) {
            let packed = 0;
            for (let t = 0; t < 2; t++) {
              const v = deltas[base + j + t];
              if (v >= 15) {
                packed = (packed << 4) | 15;
                esc.push(v);
              } else {
                packed = (packed << 4) | v;
              }
            }
            out.push(packed);
          }
          for (let e = 0; e < esc.length; e++) out.push(esc[e]);
        } else if (code === 3) {
          for (let j = 0; j < 16; j++) out.push(deltas[base + j]);
        }
      }
    }

    const lastBase = (offset + n - 1) * stride;
    for (let k = 0; k < stride; k++) lastVertex[k] = bytes[lastBase + k];
  }

  const tailSize = Math.max(stride, 32);
  for (let k = 0; k < tailSize; k++) out.push(0);
  return Buffer.from(out);
}

/**
 * Encode a uint16 or uint32 index stream with meshopt index sequence codec v0 (0xd0).
 */
export function encodeMeshoptIndexSequence(src, count, indexSize) {
  if (indexSize !== 2 && indexSize !== 4) {
    throw new Error(`Invalid meshopt indexSize: ${indexSize}`);
  }
  const bytes = src instanceof Uint8Array ? src : new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
  if (bytes.length !== count * indexSize) {
    throw new Error(`Index buffer length ${bytes.length} != count(${count}) * indexSize(${indexSize})`);
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [0xd0];
  let last0 = 0;
  let last1 = 0;

  for (let i = 0; i < count; i++) {
    const idx = indexSize === 2 ? dv.getUint16(i * 2, true) : dv.getUint32(i * 4, true);
    const d0 = idx - last0;
    const d1 = idx - last1;
    const use1 = Math.abs(d1) < Math.abs(d0);
    const d = use1 ? d1 : d0;
    const zz = d < 0 ? (-d) * 2 - 1 : d * 2;
    let v = zz * 2 + (use1 ? 1 : 0);
    while (v >= 128) {
      out.push((v & 0x7f) | 0x80);
      v = Math.floor(v / 128);
    }
    out.push(v);
    if (use1) last1 = idx;
    else last0 = idx;
  }

  out.push(0, 0, 0, 0);
  return Buffer.from(out);
}

// --- Embedded Texture Role Classification & WebP Encoding ---

const ROLE_PRIORITY = { albedo: 1, emissive: 2, orm: 3, normal: 4 };

function classifyImageRoles(gltf) {
  const roles = new Map();
  const textures = gltf.textures || [];
  const mark = (texInfo, role) => {
    if (!texInfo || typeof texInfo.index !== 'number') return;
    const tex = textures[texInfo.index];
    if (!tex) return;
    const src =
      tex.extensions?.KHR_texture_basisu?.source ??
      tex.extensions?.EXT_texture_webp?.source ??
      tex.source;
    if (typeof src !== 'number') return;
    const prev = roles.get(src);
    if (!prev || ROLE_PRIORITY[role] > ROLE_PRIORITY[prev]) {
      roles.set(src, role);
    }
  };

  for (const mat of gltf.materials || []) {
    mark(mat.pbrMetallicRoughness?.baseColorTexture, 'albedo');
    mark(mat.pbrMetallicRoughness?.metallicRoughnessTexture, 'orm');
    mark(mat.occlusionTexture, 'orm');
    mark(mat.emissiveTexture, 'emissive');
    mark(mat.normalTexture, 'normal');
  }

  for (let i = 0; i < (gltf.images || []).length; i++) {
    const name = String(gltf.images[i].name || '').toLowerCase();
    if (name.includes('normal') || name.endsWith('_n') || name.includes('_norm')) {
      roles.set(i, 'normal');
    } else if (!roles.has(i)) {
      roles.set(i, 'albedo');
    }
  }
  return roles;
}

function mimeToExt(mimeType) {
  if (mimeType === 'image/ktx2') return 'ktx2';
  if (mimeType === 'image/webp') return 'webp';
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'image/png') return 'png';
  return null;
}

async function encodeImageToWebP(rawBuf, quality) {
  const sharp = await getSharp();
  if (sharp) {
    return sharp(rawBuf).webp({ quality, effort: 4 }).toBuffer();
  }
  // Fallback to ffmpeg libwebp if sharp is unavailable
  try {
    const { stdout } = await execFileAsync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-i', 'pipe:0', '-c:v', 'libwebp', '-quality', String(quality), '-f', 'webp', 'pipe:1'],
      { encoding: 'buffer', maxBuffer: 32 * 1024 * 1024, input: rawBuf }
    );
    if (stdout && stdout.length > 12) return stdout;
  } catch {
    // Fall back to original image bytes
  }
  return null;
}

async function mapPool(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await fn(items[i], i);
    }
  }
  const count = Math.min(concurrency, Math.max(1, items.length));
  await Promise.all(Array.from({ length: count }, worker));
  return results;
}

// --- Attribute Quantization + Meshopt GLB Rewriter ---

function collectProtectedBufferViews(gltf) {
  const accs = gltf.accessors || [];
  const accCountByBv = new Map();
  const protectedBvs = new Set();

  const bump = (bvIdx) => {
    if (typeof bvIdx !== 'number') return;
    accCountByBv.set(bvIdx, (accCountByBv.get(bvIdx) || 0) + 1);
  };

  for (const acc of accs) {
    bump(acc.bufferView);
    if (acc.sparse) {
      if (typeof acc.bufferView === 'number') protectedBvs.add(acc.bufferView);
      if (typeof acc.sparse.indices?.bufferView === 'number') protectedBvs.add(acc.sparse.indices.bufferView);
      if (typeof acc.sparse.values?.bufferView === 'number') protectedBvs.add(acc.sparse.values.bufferView);
    }
  }

  for (const skin of gltf.skins || []) {
    const acc = typeof skin.inverseBindMatrices === 'number' ? accs[skin.inverseBindMatrices] : null;
    if (acc && typeof acc.bufferView === 'number') protectedBvs.add(acc.bufferView);
  }

  for (const anim of gltf.animations || []) {
    for (const sampler of anim.samplers || []) {
      const aIn = typeof sampler.input === 'number' ? accs[sampler.input] : null;
      const aOut = typeof sampler.output === 'number' ? accs[sampler.output] : null;
      if (aIn && typeof aIn.bufferView === 'number') protectedBvs.add(aIn.bufferView);
      if (aOut && typeof aOut.bufferView === 'number') protectedBvs.add(aOut.bufferView);
    }
  }

  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      for (const target of prim.targets || []) {
        for (const accIdx of Object.values(target)) {
          const acc = accs[accIdx];
          if (acc && typeof acc.bufferView === 'number') protectedBvs.add(acc.bufferView);
        }
      }
    }
  }

  for (const [bvIdx, count] of accCountByBv) {
    if (count > 1) protectedBvs.add(bvIdx);
  }

  return protectedBvs;
}

function componentByteSize(componentType) {
  switch (componentType) {
    case 5120: // BYTE
    case 5121: // UNSIGNED_BYTE
      return 1;
    case 5122: // SHORT
    case 5123: // UNSIGNED_SHORT
      return 2;
    case 5125: // UNSIGNED_INT
    case 5126: // FLOAT
      return 4;
    default:
      return 0;
  }
}

function typeComponentCount(type) {
  switch (type) {
    case 'SCALAR': return 1;
    case 'VEC2': return 2;
    case 'VEC3': return 3;
    case 'VEC4': return 4;
    case 'MAT2': return 4;
    case 'MAT3': return 9;
    case 'MAT4': return 16;
    default: return 0;
  }
}

function quantizeAttribute(attrName, acc, rawBuf) {
  const count = acc.count;
  const dv = new DataView(rawBuf.buffer, rawBuf.byteOffset, rawBuf.byteLength);

  if (attrName === 'NORMAL' && acc.componentType === 5126 && acc.type === 'VEC3' && rawBuf.length === count * 12) {
    const out = new Int8Array(count * 4);
    for (let i = 0; i < count; i++) {
      let x = dv.getFloat32(i * 12, true);
      let y = dv.getFloat32(i * 12 + 4, true);
      let z = dv.getFloat32(i * 12 + 8, true);
      const len = Math.hypot(x, y, z);
      if (len > 1e-6) {
        x /= len;
        y /= len;
        z /= len;
      }
      out[i * 4] = Math.max(-127, Math.min(127, Math.round(x * 127)));
      out[i * 4 + 1] = Math.max(-127, Math.min(127, Math.round(y * 127)));
      out[i * 4 + 2] = Math.max(-127, Math.min(127, Math.round(z * 127)));
      out[i * 4 + 3] = 0;
    }
    return {
      data: Buffer.from(out.buffer),
      componentType: 5120,
      normalized: true,
      byteStride: 4,
      requiresQuantExt: true
    };
  }

  if (attrName === 'TANGENT' && acc.componentType === 5126 && acc.type === 'VEC4' && rawBuf.length === count * 16) {
    const out = new Int8Array(count * 4);
    for (let i = 0; i < count; i++) {
      let x = dv.getFloat32(i * 16, true);
      let y = dv.getFloat32(i * 16 + 4, true);
      let z = dv.getFloat32(i * 16 + 8, true);
      const w = dv.getFloat32(i * 16 + 12, true);
      const len = Math.hypot(x, y, z);
      if (len > 1e-6) {
        x /= len;
        y /= len;
        z /= len;
      }
      out[i * 4] = Math.max(-127, Math.min(127, Math.round(x * 127)));
      out[i * 4 + 1] = Math.max(-127, Math.min(127, Math.round(y * 127)));
      out[i * 4 + 2] = Math.max(-127, Math.min(127, Math.round(z * 127)));
      out[i * 4 + 3] = w < 0 ? -127 : 127;
    }
    return {
      data: Buffer.from(out.buffer),
      componentType: 5120,
      normalized: true,
      byteStride: 4,
      requiresQuantExt: true
    };
  }

  if (attrName === 'COLOR_0' && acc.componentType === 5123 && acc.type === 'VEC4' && acc.normalized && rawBuf.length === count * 8) {
    const out = new Uint8Array(count * 4);
    for (let i = 0; i < count * 4; i++) {
      out[i] = Math.round(dv.getUint16(i * 2, true) / 257);
    }
    return {
      data: Buffer.from(out.buffer),
      componentType: 5121,
      normalized: true,
      byteStride: 4,
      requiresQuantExt: false
    };
  }

  if (attrName === 'TEXCOORD_0' && acc.componentType === 5126 && acc.type === 'VEC2' && rawBuf.length === count * 8) {
    for (let i = 0; i < count * 2; i++) {
      const v = dv.getFloat32(i * 4, true);
      if (!Number.isFinite(v) || v < -1e-4 || v > 1.0001) return null;
    }
    const out = new Uint16Array(count * 2);
    for (let i = 0; i < count * 2; i++) {
      const v = dv.getFloat32(i * 4, true);
      out[i] = Math.max(0, Math.min(65535, Math.round(v * 65535)));
    }
    return {
      data: Buffer.from(out.buffer),
      componentType: 5123,
      normalized: true,
      byteStride: 4,
      requiresQuantExt: false
    };
  }

  return null;
}

function buildCompressedGlb(
  gltfIn,
  oldBin,
  imageReplacements,
  sharedImageUris,
  options = {}
) {
  const enableQuantize = options.quantize !== false;
  const enableMeshopt = options.meshopt !== false;

  const gltf = JSON.parse(JSON.stringify(gltfIn));
  const bvs = gltf.bufferViews || [];
  const accs = gltf.accessors || [];
  const imgs = gltf.images || [];
  const textures = gltf.textures || [];

  // 1. Track image bufferViews -> image indices
  const imageBvToIndices = new Map();
  for (let imgIdx = 0; imgIdx < imgs.length; imgIdx++) {
    const bvIdx = imgs[imgIdx].bufferView;
    if (typeof bvIdx === 'number') {
      if (!imageBvToIndices.has(bvIdx)) imageBvToIndices.set(bvIdx, []);
      imageBvToIndices.get(bvIdx).push(imgIdx);
    }
  }

  // 2. Map geometry bufferViews to their single mesh attribute/index accessor
  const protectedBvs = collectProtectedBufferViews(gltf);
  const bvToGeoMeta = new Map();
  for (const mesh of gltf.meshes || []) {
    for (const prim of mesh.primitives || []) {
      if (typeof prim.indices === 'number') {
        const acc = accs[prim.indices];
        if (acc && typeof acc.bufferView === 'number' && !protectedBvs.has(acc.bufferView) && !acc.byteOffset) {
          bvToGeoMeta.set(acc.bufferView, { kind: 'INDICES', acc });
        }
      }
      for (const [attrName, accIdx] of Object.entries(prim.attributes || {})) {
        const acc = accs[accIdx];
        if (acc && typeof acc.bufferView === 'number' && !protectedBvs.has(acc.bufferView) && !acc.byteOffset) {
          bvToGeoMeta.set(acc.bufferView, { kind: attrName, acc });
        }
      }
    }
  }

  // 3. Apply shared external image URIs & update KHR_texture_basisu / EXT_texture_webp references
  const removedBvs = new Set();
  let usedKtx2 = false;
  let usedWebp = false;

  for (let imgIdx = 0; imgIdx < imgs.length; imgIdx++) {
    const img = imgs[imgIdx];
    const rep = imageReplacements.get(imgIdx);
    if (!rep) continue;
    if (rep.mimeType === 'image/ktx2') usedKtx2 = true;
    else if (rep.mimeType === 'image/webp') usedWebp = true;

    const sharedUri = sharedImageUris.get(rep.encodedHash);
    if (sharedUri) {
      if (typeof img.bufferView === 'number') {
        removedBvs.add(img.bufferView);
        delete img.bufferView;
      }
      img.uri = sharedUri;
      img.mimeType = rep.mimeType;
    } else {
      img.mimeType = rep.mimeType;
    }
  }

  if (usedKtx2 || usedWebp) {
    for (const tex of textures) {
      const srcIdx =
        tex.extensions?.KHR_texture_basisu?.source ??
        tex.extensions?.EXT_texture_webp?.source ??
        tex.source;
      if (typeof srcIdx !== 'number') continue;
      const mime = imgs[srcIdx]?.mimeType;
      if (mime === 'image/ktx2') {
        const nextExt = { ...(tex.extensions || {}) };
        delete nextExt.EXT_texture_webp;
        nextExt.KHR_texture_basisu = { source: srcIdx };
        tex.extensions = nextExt;
        delete tex.source;
      } else if (mime === 'image/webp') {
        const nextExt = { ...(tex.extensions || {}) };
        delete nextExt.KHR_texture_basisu;
        nextExt.EXT_texture_webp = { source: srcIdx };
        tex.extensions = nextExt;
        delete tex.source;
      }
    }
    if (usedKtx2) addExtension(gltf, 'KHR_texture_basisu', true);
    if (usedWebp) addExtension(gltf, 'EXT_texture_webp', true);
  }

  // Keep any image bufferView that is still referenced by at least one non-shared image
  for (const img of imgs) {
    if (typeof img.bufferView === 'number') removedBvs.delete(img.bufferView);
  }

  // 4. Rebuild bufferViews + BIN chunk with quantization & EXT_meshopt_compression
  const oldToNewBv = new Map();
  const newBvs = [];
  const binChunks = [];
  let binLength = 0;
  let fallbackLength = 0;
  let usedQuantExt = false;
  let usedMeshopt = false;

  const appendBin = (buf) => {
    const pad = align4(binLength) - binLength;
    if (pad > 0) {
      binChunks.push(Buffer.alloc(pad));
      binLength += pad;
    }
    const offset = binLength;
    binChunks.push(buf);
    binLength += buf.length;
    return offset;
  };

  for (let oldIdx = 0; oldIdx < bvs.length; oldIdx++) {
    if (removedBvs.has(oldIdx)) continue;
    const oldBv = bvs[oldIdx];
    if ((oldBv.buffer ?? 0) !== 0) {
      throw new Error(`Expected single embedded buffer (buffer 0), found buffer ${oldBv.buffer}`);
    }

    const newIdx = newBvs.length;
    oldToNewBv.set(oldIdx, newIdx);

    // Case A: Embedded image bufferView
    if (imageBvToIndices.has(oldIdx)) {
      const firstImgIdx = imageBvToIndices.get(oldIdx).find((i) => imgs[i].bufferView === oldIdx);
      const rep = firstImgIdx !== undefined ? imageReplacements.get(firstImgIdx) : null;
      const payload = rep
        ? rep.bytes
        : oldBin.subarray(oldBv.byteOffset || 0, (oldBv.byteOffset || 0) + oldBv.byteLength);
      const byteOffset = appendBin(payload);
      newBvs.push({
        buffer: 0,
        byteOffset,
        byteLength: payload.length
      });
      continue;
    }

    // Case B: Geometry / Index / Other bufferView
    const rawSlice = oldBin.subarray(oldBv.byteOffset || 0, (oldBv.byteOffset || 0) + oldBv.byteLength);
    let data = rawSlice;
    let byteStride = oldBv.byteStride;
    let target = oldBv.target;
    const geoMeta = bvToGeoMeta.get(oldIdx);

    if (geoMeta && enableQuantize && geoMeta.kind !== 'INDICES') {
      const q = quantizeAttribute(geoMeta.kind, geoMeta.acc, rawSlice);
      if (q) {
        data = q.data;
        geoMeta.acc.componentType = q.componentType;
        geoMeta.acc.normalized = q.normalized;
        delete geoMeta.acc.min;
        delete geoMeta.acc.max;
        if (q.requiresQuantExt) usedQuantExt = true;
        // BYTE VEC3 requires explicit byteStride=4 in WebGL2 / glTF 2.0
        if (geoMeta.kind === 'NORMAL') {
          byteStride = 4;
        } else {
          byteStride = undefined;
        }
        target = target ?? 34962;
      }
    }

    let compressed = null;
    let meshoptMode = null;
    let meshoptStride = 0;

    if (geoMeta && enableMeshopt) {
      const acc = geoMeta.acc;
      if (geoMeta.kind === 'INDICES') {
        const idxSize = componentByteSize(acc.componentType);
        if ((idxSize === 2 || idxSize === 4) && acc.count >= 64 && data.length === acc.count * idxSize) {
          const candidate = encodeMeshoptIndexSequence(data, acc.count, idxSize);
          if (candidate.length + 64 < data.length) {
            compressed = candidate;
            meshoptMode = 'INDICES';
            meshoptStride = idxSize;
          }
        }
      } else {
        const elemSize = byteStride || (componentByteSize(acc.componentType) * typeComponentCount(acc.type));
        if (
          elemSize >= 4 &&
          elemSize <= 256 &&
          (elemSize & 3) === 0 &&
          acc.count >= 32 &&
          data.length === acc.count * elemSize
        ) {
          const candidate = encodeMeshoptVertexBuffer(data, acc.count, elemSize);
          if (candidate.length + 64 < data.length) {
            compressed = candidate;
            meshoptMode = 'ATTRIBUTES';
            meshoptStride = elemSize;
          }
        }
      }
    }

    if (compressed) {
      usedMeshopt = true;
      const compOffset = appendBin(compressed);
      const fbOffset = align4(fallbackLength);
      fallbackLength = fbOffset + data.length;

      const bvOut = {
        buffer: 1,
        byteOffset: fbOffset,
        byteLength: data.length,
        extensions: {
          EXT_meshopt_compression: {
            buffer: 0,
            byteOffset: compOffset,
            byteLength: compressed.length,
            byteStride: meshoptStride,
            count: geoMeta.acc.count,
            mode: meshoptMode
          }
        }
      };
      if (byteStride) bvOut.byteStride = byteStride;
      if (target) bvOut.target = target;
      newBvs.push(bvOut);
    } else {
      const byteOffset = appendBin(data);
      const bvOut = {
        buffer: 0,
        byteOffset,
        byteLength: data.length
      };
      if (byteStride) bvOut.byteStride = byteStride;
      if (target) bvOut.target = target;
      newBvs.push(bvOut);
    }
  }

  // Pad BIN chunk to 4-byte boundary
  const tailPad = align4(binLength) - binLength;
  if (tailPad > 0) {
    binChunks.push(Buffer.alloc(tailPad));
    binLength += tailPad;
  }
  const binBuffer = Buffer.concat(binChunks, binLength);

  if (usedQuantExt) addExtension(gltf, 'KHR_mesh_quantization', true);
  if (usedMeshopt) addExtension(gltf, 'EXT_meshopt_compression', true);

  gltf.bufferViews = newBvs;
  gltf.buffers = [{ byteLength: binLength }];
  if (usedMeshopt) {
    gltf.buffers.push({
      byteLength: align4(fallbackLength),
      extensions: { EXT_meshopt_compression: { fallback: true } }
    });
  }

  // Reindex all bufferView references (accessors, sparse accessors, images)
  const jsonText = JSON.stringify(gltf, (key, value) => {
    if (key !== 'bufferView' || typeof value !== 'number') return value;
    if (!oldToNewBv.has(value)) {
      throw new Error(`Dangling bufferView reference ${value}`);
    }
    return oldToNewBv.get(value);
  });

  const jsonRaw = Buffer.from(jsonText, 'utf8');
  const jsonPaddedLen = align4(jsonRaw.length);
  const headerAndJson = Buffer.alloc(28 + jsonPaddedLen, 0x20);
  headerAndJson.writeUInt32LE(GLB_MAGIC, 0);
  headerAndJson.writeUInt32LE(GLB_VERSION, 4);
  headerAndJson.writeUInt32LE(headerAndJson.length + binBuffer.length, 8);
  headerAndJson.writeUInt32LE(jsonPaddedLen, 12);
  headerAndJson.writeUInt32LE(CHUNK_JSON, 16);
  jsonRaw.copy(headerAndJson, 20);
  headerAndJson.writeUInt32LE(binBuffer.length, 20 + jsonPaddedLen);
  headerAndJson.writeUInt32LE(CHUNK_BIN, 24 + jsonPaddedLen);

  return Buffer.concat([headerAndJson, binBuffer]);
}

// --- Cached Directory Compression Entrypoint ---

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function resolveCompressCacheDir(options = {}) {
  return (
    options.cacheDir ||
    process.env.IRON_CROSSING_COMPRESS_CACHE_DIR ||
    path.join(os.tmpdir(), 'iron-crossing-asset-compress-cache')
  );
}

/**
 * Non-destructively compress all `.glb` files from `modelsSrcDir` into `modelsDestDir`.
 * Uses SHA-256 content-hash caching so warm builds finish in < 1s.
 */
export async function compressModelDirectory(modelsSrcDir, modelsDestDir, options = {}) {
  const t0 = Date.now();
  const maxBytes = options.maxAssetBytes ?? DEFAULT_MAX_ASSET_BYTES;
  const shareMinBytes = options.shareMinBytes ?? DEFAULT_SHARE_MIN_BYTES;
  const qualities = { ...DEFAULT_WEBP_QUALITIES, ...(options.qualities || {}) };
  const ktx2Config = { ...DEFAULT_KTX2_CONFIG, ...(options.ktx2Config || {}) };
  const ktx2Requested = options.ktx2 !== false && isKtx2EnabledByEnv();
  const toktxBin = ktx2Requested ? findToktxBinary(options) : null;
  const enableKtx2 = Boolean(ktx2Requested && toktxBin);
  const enableWebp = options.webp !== false;
  const textureMode = enableKtx2 ? 'ktx2' : enableWebp ? 'webp' : 'raw';
  const enableQuantize = options.quantize !== false;
  const enableMeshopt = options.meshopt !== false;
  const useCache = options.useCache !== false;
  const quiet = Boolean(options.quiet);
  const cacheDir = resolveCompressCacheDir(options);

  ensureDir(modelsDestDir);
  if (!fs.existsSync(modelsSrcDir)) {
    return {
      glbCount: 0,
      sharedCount: 0,
      rawBytes: 0,
      outBytes: 0,
      cacheHit: false,
      textureMode,
      toktxBin,
      elapsedMs: 0
    };
  }

  const glbFiles = fs
    .readdirSync(modelsSrcDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.glb'))
    .map((e) => e.name)
    .sort();

  if (glbFiles.length === 0) {
    return {
      glbCount: 0,
      sharedCount: 0,
      rawBytes: 0,
      outBytes: 0,
      cacheHit: false,
      textureMode,
      toktxBin,
      elapsedMs: 0
    };
  }

  // Hash all source GLBs up front for deterministic manifest caching
  const sourceEntries = glbFiles.map((file) => {
    const srcPath = path.join(modelsSrcDir, file);
    const bytes = fs.readFileSync(srcPath);
    return { file, srcPath, bytes, sha256: sha256Hex(bytes) };
  });

  const rawTotalBytes = sourceEntries.reduce((sum, e) => sum + e.bytes.length, 0);
  const configSig = JSON.stringify({
    v: COMPRESS_PIPELINE_VERSION,
    textureMode,
    ktx2Config: enableKtx2 ? ktx2Config : null,
    qualities,
    shareMinBytes,
    enableKtx2,
    enableWebp,
    enableQuantize,
    enableMeshopt
  });
  const manifestHash = sha256Hex(
    configSig + '\n' + sourceEntries.map((e) => `${e.file}:${e.sha256}`).join('\n')
  );

  const manifestsDir = path.join(cacheDir, 'manifests');
  const blobsDir = path.join(cacheDir, 'blobs');
  const imgCacheDir = path.join(cacheDir, 'images');
  const manifestPath = path.join(manifestsDir, `${manifestHash}.json`);

  // Fast warm-cache path: verify all referenced blobs exist, then copy straight to dest
  if (useCache && fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const allPresent =
        Array.isArray(manifest.glbs) &&
        Array.isArray(manifest.shared) &&
        manifest.glbs.every((g) => fs.existsSync(path.join(blobsDir, g.blob))) &&
        manifest.shared.every((s) => fs.existsSync(path.join(blobsDir, s.blob)));

      if (allPresent) {
        if (manifest.shared.length > 0) ensureDir(path.join(modelsDestDir, 'shared'));
        let outBytes = 0;
        for (const g of manifest.glbs) {
          const srcBlob = path.join(blobsDir, g.blob);
          const destFile = path.join(modelsDestDir, g.file);
          fs.copyFileSync(srcBlob, destFile);
          outBytes += fs.statSync(destFile).size;
        }
        for (const s of manifest.shared) {
          const srcBlob = path.join(blobsDir, s.blob);
          const destFile = path.join(modelsDestDir, s.uri);
          fs.copyFileSync(srcBlob, destFile);
          outBytes += fs.statSync(destFile).size;
        }
        const elapsedMs = Date.now() - t0;
        if (!quiet) {
          const pct = rawTotalBytes > 0 ? ((1 - outBytes / rawTotalBytes) * 100).toFixed(1) : '0.0';
          console.log(
            `[compressAssets] Cache HIT [${textureMode}] (${manifest.glbs.length} GLBs, ${manifest.shared.length} shared textures): ` +
              `${formatMiB(rawTotalBytes)} -> ${formatMiB(outBytes)} (-${pct}%) in ${(elapsedMs / 1000).toFixed(2)}s`
          );
        }
        return {
          glbCount: manifest.glbs.length,
          sharedCount: manifest.shared.length,
          rawBytes: rawTotalBytes,
          outBytes,
          cacheHit: true,
          textureMode,
          toktxBin,
          elapsedMs
        };
      }
    } catch {
      // Cache corrupted or incomplete; rebuild cleanly
    }
  }

  // Cold or partial rebuild: parse all GLBs and collect unique (rawHash, role) images
  if (useCache) {
    ensureDir(manifestsDir);
    ensureDir(blobsDir);
    ensureDir(imgCacheDir);
  }

  const parsedModels = [];
  const uniqueImageJobs = new Map();

  for (const entry of sourceEntries) {
    const { gltf, bin } = parseGlb(entry.bytes);
    const roles = classifyImageRoles(gltf);
    const images = gltf.images || [];
    const bvs = gltf.bufferViews || [];
    const imgRefs = new Map();

    for (let imgIdx = 0; imgIdx < images.length; imgIdx++) {
      const img = images[imgIdx];
      if (typeof img.bufferView !== 'number') continue;
      const bv = bvs[img.bufferView];
      if (!bv || (bv.buffer ?? 0) !== 0) continue;
      const off = bv.byteOffset || 0;
      const rawImg = bin.subarray(off, off + bv.byteLength);
      if (rawImg.length !== bv.byteLength) {
        throw new Error(`Truncated image ${imgIdx} in ${entry.file}`);
      }
      const role = roles.get(imgIdx) || 'albedo';
      const rawHash = sha256Hex(rawImg);
      const mimeType = img.mimeType || 'image/jpeg';
      const jobKey = `${rawHash}:${role}:${textureMode}:${enableKtx2 ? 'u' + ktx2Config.uastcQuality : (enableWebp ? qualities[role] : 'raw')}`;
      imgRefs.set(imgIdx, jobKey);

      if (!uniqueImageJobs.has(jobKey)) {
        uniqueImageJobs.set(jobKey, { jobKey, rawHash, role, mimeType, rawImg });
      }
    }

    parsedModels.push({ entry, gltf, bin, imgRefs });
  }

  // Encode all unique embedded images in parallel (with per-image disk cache)
  const encodedByJobKey = new Map();
  const jobs = [...uniqueImageJobs.values()];
  const ktxCfgTag = enableKtx2
    ? `ktx2-c${ktx2Config.albedoClevel}q${ktx2Config.albedoQlevel}-u${ktx2Config.uastcQuality}-nr${ktx2Config.normalRdoL}-or${ktx2Config.ormRdoL}-z${ktx2Config.zstdLevel}`
    : '';
  const cpuCount = os.cpus()?.length || 4;
  const poolConcurrency = enableKtx2 ? Math.max(2, Math.min(8, Math.floor(cpuCount / 2))) : 6;
  const toktxThreads = Math.max(1, Math.min(4, Math.floor(cpuCount / poolConcurrency)));

  await mapPool(jobs, poolConcurrency, async (job) => {
    const q = qualities[job.role] ?? qualities.albedo;
    const cacheStem = enableKtx2
      ? `${job.rawHash}-${job.role}-${ktxCfgTag}`
      : `${job.rawHash}-${job.role}-q${q}-${enableWebp ? 'webp' : 'raw'}`;
    const cacheMetaFile = path.join(imgCacheDir, `${cacheStem}.json`);
    const cacheBinFile = path.join(imgCacheDir, `${cacheStem}.bin`);

    if (useCache && fs.existsSync(cacheMetaFile) && fs.existsSync(cacheBinFile)) {
      try {
        const meta = JSON.parse(fs.readFileSync(cacheMetaFile, 'utf8'));
        const bytes = fs.readFileSync(cacheBinFile);
        encodedByJobKey.set(job.jobKey, {
          bytes,
          mimeType: meta.mimeType,
          encodedHash: meta.encodedHash
        });
        return;
      } catch {
        // Re-encode if cache file unreadable
      }
    }

    let finalBytes = Buffer.from(job.rawImg);
    let finalMime = job.mimeType;

    if (enableKtx2 && (job.mimeType === 'image/jpeg' || job.mimeType === 'image/png')) {
      const ktx2 = await encodeImageToKtx2(job.rawImg, job.mimeType, job.role, toktxBin, {
        ktx2Config,
        toktxThreads
      });
      if (ktx2) {
        finalBytes = ktx2;
        finalMime = 'image/ktx2';
      }
    }

    if (finalMime !== 'image/ktx2' && enableWebp && (job.mimeType === 'image/jpeg' || job.mimeType === 'image/png')) {
      const webp = await encodeImageToWebP(job.rawImg, q);
      if (webp && webp.length < job.rawImg.length) {
        finalBytes = webp;
        finalMime = 'image/webp';
      }
    }

    const encodedHash = sha256Hex(finalBytes);
    encodedByJobKey.set(job.jobKey, { bytes: finalBytes, mimeType: finalMime, encodedHash });

    if (useCache) {
      try {
        fs.writeFileSync(cacheBinFile, finalBytes);
        fs.writeFileSync(cacheMetaFile, JSON.stringify({ mimeType: finalMime, encodedHash }));
      } catch {
        // Best-effort cache write
      }
    }
  });

  // Deduplicate encoded images shared across >= 2 GLBs and >= shareMinBytes
  const hashUsage = new Map();
  for (const model of parsedModels) {
    const seenInModel = new Set();
    for (const jobKey of model.imgRefs.values()) {
      const enc = encodedByJobKey.get(jobKey);
      if (!enc || seenInModel.has(enc.encodedHash)) continue;
      seenInModel.add(enc.encodedHash);
      const rec = hashUsage.get(enc.encodedHash) || { count: 0, enc };
      rec.count += 1;
      hashUsage.set(enc.encodedHash, rec);
    }
  }

  const sharedImageUris = new Map();
  const sharedManifest = [];
  let outBytes = 0;

  for (const [encodedHash, { count, enc }] of hashUsage) {
    if (count < 2 || enc.bytes.length < shareMinBytes) continue;
    const ext = mimeToExt(enc.mimeType);
    if (!ext) continue;
    const uri = `shared/${encodedHash}.${ext}`;
    sharedImageUris.set(encodedHash, uri);
    ensureDir(path.join(modelsDestDir, 'shared'));
    fs.writeFileSync(path.join(modelsDestDir, uri), enc.bytes);
    outBytes += enc.bytes.length;

    const blobName = `tex-${encodedHash}.${ext}`;
    if (useCache) {
      const blobPath = path.join(blobsDir, blobName);
      if (!fs.existsSync(blobPath)) fs.writeFileSync(blobPath, enc.bytes);
    }
    sharedManifest.push({ uri, blob: blobName });
  }

  // Pack, verify, and emit each compressed GLB
  const glbManifest = [];
  for (const model of parsedModels) {
    const imageReplacements = new Map();
    for (const [imgIdx, jobKey] of model.imgRefs) {
      imageReplacements.set(imgIdx, encodedByJobKey.get(jobKey));
    }

    const compressedBuf = buildCompressedGlb(
      model.gltf,
      model.bin,
      imageReplacements,
      sharedImageUris,
      { quantize: enableQuantize, meshopt: enableMeshopt }
    );

    verifyGlbBytes(compressedBuf, model.entry.file, maxBytes);

    const destPath = path.join(modelsDestDir, model.entry.file);
    fs.writeFileSync(destPath, compressedBuf);
    outBytes += compressedBuf.length;

    const outHash = sha256Hex(compressedBuf);
    const blobName = `glb-${outHash}.glb`;
    if (useCache) {
      const blobPath = path.join(blobsDir, blobName);
      if (!fs.existsSync(blobPath)) fs.writeFileSync(blobPath, compressedBuf);
    }
    glbManifest.push({ file: model.entry.file, blob: blobName });
  }

  if (useCache) {
    try {
      const tmp = `${manifestPath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ glbs: glbManifest, shared: sharedManifest }));
      fs.renameSync(tmp, manifestPath);
    } catch {
      // Best-effort cache write
    }
  }

  const elapsedMs = Date.now() - t0;
  if (!quiet) {
    const pct = rawTotalBytes > 0 ? ((1 - outBytes / rawTotalBytes) * 100).toFixed(1) : '0.0';
    const modeNote =
      textureMode === 'ktx2'
        ? `ktx2 via ${toktxBin}`
        : ktx2Requested
          ? `${textureMode} fallback (toktx not found)`
          : `${textureMode} fallback (CONTACT_FRONT_KTX2=0)`;
    console.log(
      `[compressAssets] Compressed ${glbManifest.length} GLBs [${modeNote}] (${jobs.length} unique images, ` +
        `${sharedManifest.length} shared): ${formatMiB(rawTotalBytes)} -> ${formatMiB(outBytes)} ` +
        `(-${pct}%) in ${(elapsedMs / 1000).toFixed(2)}s`
    );
  }

  return {
    glbCount: glbManifest.length,
    sharedCount: sharedManifest.length,
    rawBytes: rawTotalBytes,
    outBytes,
    cacheHit: false,
    textureMode,
    toktxBin,
    elapsedMs
  };
}
