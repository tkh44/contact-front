import { textureSource } from './assetSource.js';
// AAA Seamless Top-Down PBR Terrain Material Lab for CONTACT FRONT: THE LAST SPAN
// Loads baked 1024x1024 seamless PBR sets (Albedo + OpenGL Normal + Roughness) from ./assets/textures/terrain/,
// performs cached per-pixel normal-mapped directional sun + wet-puddle specular relighting at 512x512,
// and provides an instant seamless multi-octave procedural ImageData fallback while textures stream in.

const CANVAS_SIZE = 512;
const TEXTURE_BASE_URL = './assets/textures/terrain';

// Track active canvases so async Image.onload automatically refreshes every mounted 1x1 or 3x3 swatch
const trackedCanvases = new Map();

// Per-material PBR image & composited 512x512 tile cache
const materialCache = new Map();

// Fast deterministic periodic integer hash on [0, period)
function hash2Periodic(ix, iy, px, py, seed) {
  const x = ((ix % px) + px) % px;
  const y = ((iy % py) + py) % py;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Seamless periodic value noise on [0, 1)^2 with integer period
function periodicNoise(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const n00 = hash2Periodic(ix, iy, freq, freq, seed);
  const n10 = hash2Periodic(ix + 1, iy, freq, freq, seed);
  const n01 = hash2Periodic(ix, iy + 1, freq, freq, seed);
  const n11 = hash2Periodic(ix + 1, iy + 1, freq, freq, seed);
  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fy);
}

function periodicFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(u, v, freq, seed + o * 97);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

// Periodic Worley cellular distance (F1, F2, cellId) on [0, 1)^2
function periodicWorley(u, v, cellsX, cellsY, seed, jitter = 0.85) {
  const gx = u * cellsX;
  const gy = v * cellsY;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let f1 = 1e9;
  let f2 = 1e9;
  let id1 = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const jx = (hash2Periodic(cx, cy, cellsX, cellsY, seed) - 0.5) * jitter + 0.5;
      const jy = (hash2Periodic(cx, cy, cellsX, cellsY, seed + 419) - 0.5) * jitter + 0.5;
      const px = cx + jx;
      const py = cy + jy;
      const d2 = (gx - px) * (gx - px) + (gy - py) * (gy - py);
      if (d2 < f1) {
        f2 = f1;
        f1 = d2;
        id1 = hash2Periodic(cx, cy, cellsX, cellsY, seed + 911);
      } else if (d2 < f2) {
        f2 = d2;
      }
    }
  }
  return { f1: Math.sqrt(f1), f2: Math.sqrt(f2), edge: Math.sqrt(f2) - Math.sqrt(f1), id: id1 };
}

// Build a seamless 512x512 multi-octave procedural PBR fallback canvas (used before baked JPEGs finish loading)
function buildProceduralFallbackTile(matId) {
  const N = 256; // Synthesize at 256x256 periodic grid then upscale cleanly or draw to 512x512
  const H = new Float32Array(N * N);
  const R = new Float32Array(N * N);
  const col = new Uint8ClampedArray(N * N * 3);

  for (let y = 0; y < N; y++) {
    const v = y / N;
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const idx = y * N + x;
      const cIdx = idx * 3;

      if (matId === 'asphalt') {
        const grain = periodicFbm(u, v, 24, 3, 11);
        const macro = periodicFbm(u, v, 4, 3, 29);
        const w = periodicWorley(u, v, 6, 6, 53);
        const crack = w.edge < 0.045 ? 1 - w.edge / 0.045 : 0;
        const puddle = macro < 0.34 ? clamp01((0.34 - macro) / 0.09) : 0;
        const tire = Math.exp(-Math.pow((u - 0.27) * 9, 2)) + Math.exp(-Math.pow((u - 0.73) * 9, 2));

        let r = 52 + grain * 24 - tire * 8 - crack * 32;
        let g = 55 + grain * 24 - tire * 8 - crack * 32;
        let b = 61 + grain * 25 - tire * 7 - crack * 30;

        // Faded chipped yellow dashed centerline
        const dashMask = Math.abs(u - 0.5) < 0.017 && (v * 2) % 1 > 0.22 && (v * 2) % 1 < 0.82;
        if (dashMask && grain > 0.32) {
          const wear = clamp01((grain - 0.32) * 2.1);
          r = lerp(r, 198, wear * 0.82);
          g = lerp(g, 166, wear * 0.82);
          b = lerp(b, 78, wear * 0.82);
        }
        // Periodic dusty shoulder drift near u=0 / u=1
        const edgeDist = Math.min(u, 1 - u);
        if (edgeDist < 0.11) {
          const dust = clamp01((0.11 - edgeDist) / 0.11) * periodicFbm(u, v, 12, 2, 77);
          r = lerp(r, 98, dust * 0.75);
          g = lerp(g, 88, dust * 0.75);
          b = lerp(b, 68, dust * 0.75);
        }
        if (puddle > 0) {
          r = lerp(r, 38, puddle * 0.55);
          g = lerp(g, 46, puddle * 0.55);
          b = lerp(b, 54, puddle * 0.55);
        }
        const hTerrain = grain * 0.22 - crack * 0.75;
        H[idx] = lerp(hTerrain, 0.12, puddle);
        R[idx] = lerp(0.84 - tire * 0.12, 0.11, puddle);
        col[cIdx] = r;
        col[cIdx + 1] = g;
        col[cIdx + 2] = b;
      } else if (matId === 'mudroad') {
        const sway = Math.sin(v * Math.PI * 2) * 0.025 + (periodicFbm(u, v, 3, 2, 101) - 0.5) * 0.03;
        const dRut1 = Math.abs(u - (0.27 + sway));
        const dRut2 = Math.abs(u - (0.73 + sway));
        const dRut = Math.min(dRut1, dRut2);
        const rutProfile = dRut < 0.11 ? Math.cos((dRut / 0.11) * Math.PI * 0.5) : 0;
        const berm = dRut >= 0.09 && dRut < 0.18 ? Math.sin(((dRut - 0.09) / 0.09) * Math.PI) : 0;
        const cleat = rutProfile > 0.25 ? Math.max(0, Math.sin(v * Math.PI * 2 * 28)) * rutProfile : 0;
        const soil = periodicFbm(u, v, 8, 4, 131);
        const waterMask = clamp01((rutProfile - 0.58) * 3.2 - (soil - 0.45) * 0.8);
        const grassMask = clamp01((dRut - 0.17) * 5.0) * clamp01((soil - 0.42) * 2.4);

        let r = 74 + soil * 36 - rutProfile * 24 + berm * 12;
        let g = 58 + soil * 29 - rutProfile * 20 + berm * 10;
        let b = 43 + soil * 21 - rutProfile * 15 + berm * 7;
        r = lerp(r, 96, grassMask * 0.65);
        g = lerp(g, 92, grassMask * 0.65);
        b = lerp(b, 50, grassMask * 0.65);
        r = lerp(r, 66, waterMask * 0.7);
        g = lerp(g, 60, waterMask * 0.7);
        b = lerp(b, 52, waterMask * 0.7);

        const hMud = soil * 0.35 - rutProfile * 0.85 + berm * 0.32 - cleat * 0.26;
        H[idx] = lerp(hMud, -0.45, waterMask);
        R[idx] = lerp(lerp(0.86, 0.38, rutProfile), 0.1, waterMask);
        col[cIdx] = r;
        col[cIdx + 1] = g;
        col[cIdx + 2] = b;
      } else if (matId === 'cobblestone') {
        const cols = 14;
        const rows = 18;
        const rowF = v * rows;
        const rIdx = Math.floor(rowF);
        const fy = rowF - rIdx;
        const stag = (rIdx & 1) * 0.5;
        const colF = u * cols + stag;
        const cIdxGrid = Math.floor(colF);
        const fx = colF - cIdxGrid;
        const stoneSeed = hash2Periodic(cIdxGrid, rIdx, cols, rows, 211);
        const grain = periodicFbm(u, v, 20, 3, 223);
        const puddleField = periodicFbm(u, v, 3, 2, 239);

        const bx = Math.min(fx, 1 - fx);
        const by = Math.min(fy, 1 - fy);
        const border = Math.min(bx * 1.15, by);
        const stoneMask = clamp01((border - 0.08) / 0.11);
        const crown = stoneMask * Math.sqrt(clamp01(border * 3.2));
        const puddle = puddleField < 0.33 ? clamp01((0.33 - puddleField) / 0.08) * (1 - crown * 0.55) : 0;

        const baseLum = 84 + stoneSeed * 38 + (grain - 0.5) * 26;
        let r = lerp(38, baseLum + stoneSeed * 10, stoneMask);
        let g = lerp(37, baseLum + stoneSeed * 5, stoneMask);
        let b = lerp(36, baseLum + 3, stoneMask);

        // Fallen golden birch leaves in mortar joints
        const leafNoise = periodicWorley(u, v, 11, 11, 271);
        if (leafNoise.f1 < 0.16 && stoneMask < 0.65) {
          r = 188 + leafNoise.id * 36;
          g = 128 + leafNoise.id * 34;
          b = 42;
        }
        r = lerp(r, 46, puddle * 0.55);
        g = lerp(g, 52, puddle * 0.55);
        b = lerp(b, 58, puddle * 0.55);

        H[idx] = lerp(crown * 0.75 + grain * 0.12, 0.25, puddle);
        R[idx] = lerp(lerp(0.9, 0.42, stoneMask), 0.1, puddle);
        col[cIdx] = r;
        col[cIdx + 1] = g;
        col[cIdx + 2] = b;
      } else if (matId === 'forest') {
        const humus = periodicFbm(u, v, 6, 4, 307);
        const mossPatch = clamp01((periodicFbm(u, v, 5, 3, 331) - 0.47) * 3.4);
        const leaves = periodicWorley(u, v, 18, 18, 353);
        const canopy = periodicWorley(u, v, 4, 4, 379);

        let r = 56 + humus * 38;
        let g = 46 + humus * 32;
        let b = 30 + humus * 20;

        // Lush green moss cushions
        r = lerp(r, 62 + humus * 24, mossPatch);
        g = lerp(g, 92 + humus * 30, mossPatch);
        b = lerp(b, 40 + humus * 14, mossPatch);

        // Dense fallen golden/ochre birch leaf carpet
        if (leaves.f1 < 0.34) {
          const lf = 1 - leaves.f1 / 0.34;
          const gold = leaves.id;
          r = lerp(r, 168 + gold * 56, lf * 0.88);
          g = lerp(g, 112 + gold * 58, lf * 0.88);
          b = lerp(b, 34 + gold * 18, lf * 0.88);
        }
        // Dappled spruce & birch foliage clusters
        if (canopy.f1 < 0.34) {
          const cf = smoothstep(1 - canopy.f1 / 0.34);
          const isBirch = canopy.id > 0.46;
          r = lerp(r, isBirch ? 196 : 44, cf * 0.72);
          g = lerp(g, isBirch ? 144 : 78, cf * 0.72);
          b = lerp(b, isBirch ? 44 : 42, cf * 0.72);
        }

        H[idx] = humus * 0.42 + mossPatch * 0.22 + (leaves.f1 < 0.34 ? 0.16 : 0);
        R[idx] = 0.74 - mossPatch * 0.1;
        col[cIdx] = r;
        col[cIdx + 1] = g;
        col[cIdx + 2] = b;
      } else if (matId === 'rubble') {
        const dx = ((u - 0.5 + 0.5) % 1) - 0.5;
        const dy = ((v - 0.5 + 0.5) % 1) - 0.5;
        const soil = periodicFbm(u, v, 8, 4, 409);
        const rad = Math.sqrt(dx * dx + dy * dy) + (soil - 0.5) * 0.08;
        const bowl = rad < 0.26 ? Math.cos((rad / 0.26) * Math.PI * 0.5) : 0;
        const rim = rad >= 0.2 && rad < 0.38 ? Math.sin(((rad - 0.2) / 0.18) * Math.PI) : 0;
        const chunks = periodicWorley(u, v, 14, 14, 433);

        let r = 82 + soil * 36 - bowl * 52 + rim * 18;
        let g = 76 + soil * 34 - bowl * 48 + rim * 16;
        let b = 69 + soil * 30 - bowl * 43 + rim * 14;

        let hVal = soil * 0.35 - bowl * 0.95 + rim * 0.38;
        let rough = 0.88;

        if (chunks.f1 < 0.28 && rad > 0.14) {
          const isBrick = chunks.id < 0.34;
          const slab = clamp01((0.28 - chunks.f1) / 0.08);
          r = lerp(r, isBrick ? 146 : 138, slab);
          g = lerp(g, isBrick ? 76 : 134, slab);
          b = lerp(b, isBrick ? 58 : 126, slab);
          hVal += slab * 0.48;
          rough = 0.82;
        }
        const pool = clamp01((bowl - 0.72) * 3.5);
        if (pool > 0) {
          hVal = lerp(hVal, -0.7, pool);
          rough = lerp(rough, 0.14, pool);
        }

        H[idx] = hVal;
        R[idx] = rough;
        col[cIdx] = r;
        col[cIdx + 1] = g;
        col[cIdx + 2] = b;
      } else {
        // river: periodic dark wind-rippled water + concrete quay channel band
        const wave1 = periodicFbm(u * 1.0, v * 1.0, 10, 3, 503);
        const wave2 = Math.sin((v * 14 + wave1 * 1.8) * Math.PI * 2) * 0.5 + 0.5;
        const bankDist = Math.abs(v - 0.82);
        const onQuay = bankDist < 0.14;
        const foam = bankDist >= 0.13 && bankDist < 0.185 ? Math.sin(((bankDist - 0.13) / 0.055) * Math.PI) : 0;

        if (onQuay) {
          const seam = Math.abs(((u * 4) % 1) - 0.5) > 0.47 ? 1 : 0;
          const conc = periodicFbm(u, v, 16, 3, 521);
          const damp = clamp01((bankDist - 0.08) / 0.06);
          const base = 118 + conc * 32 - seam * 45 - damp * 28;
          col[cIdx] = base;
          col[cIdx + 1] = base + 1;
          col[cIdx + 2] = base - 2;
          H[idx] = 0.65 - seam * 0.35 + conc * 0.1;
          R[idx] = lerp(0.84, 0.38, damp);
        } else {
          let r = 22 + wave1 * 14 + wave2 * 6;
          let g = 41 + wave1 * 18 + wave2 * 8;
          let b = 52 + wave1 * 20 + wave2 * 10;
          const fm = foam * periodicFbm(u, v, 18, 2, 547);
          r = lerp(r, 196, fm * 0.75);
          g = lerp(g, 208, fm * 0.75);
          b = lerp(b, 214, fm * 0.75);
          col[cIdx] = r;
          col[cIdx + 1] = g;
          col[cIdx + 2] = b;
          H[idx] = wave1 * 0.16 + wave2 * 0.08;
          R[idx] = lerp(0.09, 0.55, fm);
        }
      }
    }
  }

  // Relight fallback heightfield with periodic central-difference normals + specular
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = N;
  smallCanvas.height = N;
  const sctx = smallCanvas.getContext('2d');
  const imgData = sctx.createImageData(N, N);
  const out = imgData.data;

  const Lx = -0.42;
  const Ly = 0.48;
  const Lz = 0.77;
  const Hx = -0.24;
  const Hy = 0.27;
  const Hz = 0.93;

  for (let y = 0; y < N; y++) {
    const ym = (y - 1 + N) % N;
    const yp = (y + 1) % N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N;
      const xp = (x + 1) % N;
      const idx = y * N + x;
      const dhx = (H[y * N + xp] - H[y * N + xm]) * 2.2;
      const dhy = (H[yp * N + x] - H[ym * N + x]) * 2.2;
      let nx = -dhx;
      let ny = dhy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const ndotl = Math.max(0, nx * Lx + ny * Ly + nz * Lz);
      const ndoth = Math.max(0, nx * Hx + ny * Hy + nz * Hz);
      const rough = R[idx];
      const gloss = 1 - rough;
      const shade = 0.74 + 0.38 * ndotl;
      const spec = Math.pow(ndoth, 10 + gloss * gloss * 96) * (0.04 + 0.48 * gloss * gloss) * 255;

      const cIdx = idx * 3;
      const pIdx = idx * 4;
      out[pIdx] = Math.min(255, Math.max(0, col[cIdx] * shade + spec));
      out[pIdx + 1] = Math.min(255, Math.max(0, col[cIdx + 1] * shade + spec * 1.02));
      out[pIdx + 2] = Math.min(255, Math.max(0, col[cIdx + 2] * shade + spec * 1.06));
      out[pIdx + 3] = 255;
    }
  }
  sctx.putImageData(imgData, 0, 0);

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = CANVAS_SIZE;
  fullCanvas.height = CANVAS_SIZE;
  const fctx = fullCanvas.getContext('2d');
  fctx.imageSmoothingEnabled = true;
  fctx.imageSmoothingQuality = 'high';
  fctx.drawImage(smallCanvas, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
  return fullCanvas;
}

// Perform a true 512x512 per-pixel PBR normal + roughness specular relighting pass on the baked 1024x1024 maps
function buildBakedPbrTile(entry) {
  const { albedoImg, normalImg, roughnessImg } = entry;
  if (!albedoImg || !albedoImg.complete || albedoImg.naturalWidth === 0) return null;

  const S = CANVAS_SIZE;
  const work = document.createElement('canvas');
  work.width = S;
  work.height = S;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  wctx.imageSmoothingEnabled = true;
  wctx.imageSmoothingQuality = 'high';

  wctx.drawImage(albedoImg, 0, 0, S, S);
  if (
    !normalImg ||
    !normalImg.complete ||
    normalImg.naturalWidth === 0 ||
    !roughnessImg ||
    !roughnessImg.complete ||
    roughnessImg.naturalWidth === 0
  ) {
    return work;
  }

  const albedoData = wctx.getImageData(0, 0, S, S);
  const aPx = albedoData.data;

  const aux = document.createElement('canvas');
  aux.width = S;
  aux.height = S;
  const actx = aux.getContext('2d', { willReadFrequently: true });
  actx.imageSmoothingEnabled = true;
  actx.imageSmoothingQuality = 'high';

  actx.drawImage(normalImg, 0, 0, S, S);
  const nPx = actx.getImageData(0, 0, S, S).data;

  actx.clearRect(0, 0, S, S);
  actx.drawImage(roughnessImg, 0, 0, S, S);
  const rPx = actx.getImageData(0, 0, S, S).data;

  // Sun light vector (upper-left warm sun) & Blinn-Phong half-vector
  const Lx = -0.408;
  const Ly = 0.466;
  const Lz = 0.785;
  const Hx = -0.228;
  const Hy = 0.261;
  const Hz = 0.938;

  const total = S * S * 4;
  for (let i = 0; i < total; i += 4) {
    let nx = nPx[i] / 127.5 - 1.0;
    let ny = nPx[i + 1] / 127.5 - 1.0;
    let nz = nPx[i + 2] / 127.5 - 1.0;
    const inv = 1.0 / (Math.hypot(nx, ny, nz) || 1.0);
    nx *= inv;
    ny *= inv;
    nz *= inv;

    const rough = Math.max(0.05, Math.min(1.0, rPx[i] / 255.0));
    const gloss = 1.0 - rough;

    const ndotl = Math.max(0.0, nx * Lx + ny * Ly + nz * Lz);
    const ndoth = Math.max(0.0, nx * Hx + ny * Hy + nz * Hz);

    // Balanced relief shading centered near 1.0 on flat normals (Lz = 0.785 -> 0.735 + 0.345*0.785 = 1.006)
    const diffuse = 0.735 + 0.345 * ndotl;

    // Wet-puddle / polished-crown specular + subtle cool sky reflection on standing water (roughness < 0.24)
    const shininess = 12.0 + gloss * gloss * 116.0;
    const spec = Math.pow(ndoth, shininess) * (0.03 + 0.46 * gloss * gloss) * 255.0;
    const skyWet = rough < 0.24 ? ((0.24 - rough) / 0.24) * 0.13 : 0.0;

    let rr = aPx[i] * diffuse * (1.0 - skyWet) + 168.0 * skyWet + spec * 1.02;
    let gg = aPx[i + 1] * diffuse * (1.0 - skyWet) + 198.0 * skyWet + spec * 1.0;
    let bb = aPx[i + 2] * diffuse * (1.0 - skyWet) + 220.0 * skyWet + spec * 0.96;

    aPx[i] = rr < 0 ? 0 : rr > 255 ? 255 : rr;
    aPx[i + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg;
    aPx[i + 2] = bb < 0 ? 0 : bb > 255 ? 255 : bb;
  }

  wctx.putImageData(albedoData, 0, 0);
  return work;
}

function notifyMaterialUpdated(matId) {
  for (const [canvas, state] of trackedCanvases.entries()) {
    if (typeof document !== 'undefined' && document.contains && !document.contains(canvas) && canvas.isConnected === false) {
      // Keep painting even for detached test canvases unless explicitly GC'd, so headless verification works!
    }
    if (state.material.id === matId) {
      paintCanvasFromTile(canvas, state.material, state.tiled);
    }
  }
}

function ensureMaterialTile(material) {
  const matId = material.id;
  let entry = materialCache.get(matId);
  if (!entry) {
    entry = {
      fallbackTile: null,
      bakedTile: null,
      loadingStarted: false,
      albedoImg: null,
      normalImg: null,
      roughnessImg: null
    };
    materialCache.set(matId, entry);
  }

  if (!entry.fallbackTile && typeof document !== 'undefined') {
    entry.fallbackTile = buildProceduralFallbackTile(matId);
  }

  if (!entry.loadingStarted && typeof Image !== 'undefined') {
    entry.loadingStarted = true;
    const paths = material.texturePaths || {
      albedo: `${TEXTURE_BASE_URL}/${matId}_albedo.jpg`,
      normal: `${TEXTURE_BASE_URL}/${matId}_normal.jpg`,
      roughness: `${TEXTURE_BASE_URL}/${matId}_roughness.jpg`
    };

    const onPartLoaded = () => {
      if (entry.albedoImg && entry.albedoImg.complete && entry.albedoImg.naturalWidth > 0) {
        const composited = buildBakedPbrTile(entry);
        if (composited) {
          entry.bakedTile = composited;
          notifyMaterialUpdated(matId);
        }
      }
    };

    const loadImg = (src) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = onPartLoaded;
      img.src = textureSource(src);
      return img;
    };

    entry.albedoImg = loadImg(paths.albedo);
    entry.normalImg = loadImg(paths.normal);
    entry.roughnessImg = loadImg(paths.roughness);
  }

  return entry.bakedTile || entry.fallbackTile;
}

function paintCanvasFromTile(canvas, material, tiled) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (canvas.width !== CANVAS_SIZE) canvas.width = CANVAS_SIZE;
  if (canvas.height !== CANVAS_SIZE) canvas.height = CANVAS_SIZE;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const tile = ensureMaterialTile(material);
  if (!tile) return;

  if (!tiled) {
    ctx.drawImage(tile, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    return;
  }

  // Seamless 3x3 Tile Check using CanvasPattern so adjacent tiles meet with zero subpixel gap
  const scaledTile = document.createElement('canvas');
  // 512 / 3 is non-integer, so create a pattern scaled cleanly or draw overlapping/exact integer bounds
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern && typeof DOMMatrix !== 'undefined') {
    ctx.save();
    const scale = 1 / 3;
    pattern.setTransform(new DOMMatrix().scale(scale, scale));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.restore();
    return;
  }

  for (let r = 0; r < 3; r++) {
    const y0 = Math.round((r * CANVAS_SIZE) / 3);
    const y1 = Math.round(((r + 1) * CANVAS_SIZE) / 3);
    for (let c = 0; c < 3; c++) {
      const x0 = Math.round((c * CANVAS_SIZE) / 3);
      const x1 = Math.round(((c + 1) * CANVAS_SIZE) / 3);
      ctx.drawImage(tile, 0, 0, tile.width, tile.height, x0, y0, x1 - x0, y1 - y0);
    }
  }
}

// Tactical stats aligned 1:1 with TERRAIN_SPEED_MULTIPLIERS & TERRAIN_COVER in src/game/mapData.js & simCore.js
export const TERRAIN_MATERIALS = [
  {
    id: 'asphalt',
    mapTerrainKey: 'asphalt',
    name: 'Cracked Autumn Asphalt Highway',
    category: 'Roadway',
    cover: 'Minimal (4%)',
    concealment: 'None (Open Sightline)',
    infantrySpeed: '105%',
    wheeledSpeed: '135%',
    trackedSpeed: '115%',
    tacticalRole:
      'High-speed armor & BTR-V4 highway spearhead leading onto the Central Steel Span; completely exposed to long-range ATGM sightlines.',
    texturePaths: {
      albedo: './assets/textures/terrain/asphalt_albedo.jpg',
      normal: './assets/textures/terrain/asphalt_normal.jpg',
      roughness: './assets/textures/terrain/asphalt_roughness.jpg'
    },
    render(ctx, w, h) {
      const tile = ensureMaterialTile(this);
      if (tile) ctx.drawImage(tile, 0, 0, w, h);
    }
  },
  {
    id: 'mudroad',
    mapTerrainKey: 'mud_road',
    name: 'Tank-Rutted Eastern Mud Road',
    category: 'Unpaved Road',
    cover: 'Low (8% in Ruts)',
    concealment: 'None',
    infantrySpeed: '86%',
    wheeledSpeed: '55% (Rasputitsa Bog)',
    trackedSpeed: '90% (Amphibious 92%)',
    tacticalRole:
      'Classic autumn rasputitsa track churned by armored columns. Tracked MBTs & BMP-9s power through at 90–92% while wheeled 8×8 BTRs bog to 55%.',
    texturePaths: {
      albedo: './assets/textures/terrain/mudroad_albedo.jpg',
      normal: './assets/textures/terrain/mudroad_normal.jpg',
      roughness: './assets/textures/terrain/mudroad_roughness.jpg'
    },
    render(ctx, w, h) {
      const tile = ensureMaterialTile(this);
      if (tile) ctx.drawImage(tile, 0, 0, w, h);
    }
  },
  {
    id: 'cobblestone',
    mapTerrainKey: 'cobblestone',
    name: 'Wet Cobblestone Bridge Approach',
    category: 'Urban Street',
    cover: 'Light (10% Curbs)',
    concealment: 'None',
    infantrySpeed: '102%',
    wheeledSpeed: '135%',
    trackedSpeed: '110%',
    tacticalRole:
      'Signature Close Combat urban street surface linking the North Bridgehead & Town Square Flats at full 135% wheeled BTR mobility.',
    texturePaths: {
      albedo: './assets/textures/terrain/cobblestone_albedo.jpg',
      normal: './assets/textures/terrain/cobblestone_normal.jpg',
      roughness: './assets/textures/terrain/cobblestone_roughness.jpg'
    },
    render(ctx, w, h) {
      const tile = ensureMaterialTile(this);
      if (tile) ctx.drawImage(tile, 0, 0, w, h);
    }
  },
  {
    id: 'forest',
    mapTerrainKey: 'forest',
    name: 'Autumn Birch & Pine Forest Floor',
    category: 'Woodland Cover',
    cover: 'High (54% Woodland)',
    concealment: 'High (Canopy LOS Break)',
    infantrySpeed: '76%',
    wheeledSpeed: 'Impassable (0%)',
    trackedSpeed: '54% (Amphibious 58%)',
    tacticalRole:
      'Prime infantry flanking & ATGM ambush terrain blocking wheeled BTRs completely; upper Canopy_* foliage fades automatically when squads enter.',
    texturePaths: {
      albedo: './assets/textures/terrain/forest_albedo.jpg',
      normal: './assets/textures/terrain/forest_normal.jpg',
      roughness: './assets/textures/terrain/forest_roughness.jpg'
    },
    render(ctx, w, h) {
      const tile = ensureMaterialTile(this);
      if (tile) ctx.drawImage(tile, 0, 0, w, h);
    }
  },
  {
    id: 'rubble',
    mapTerrainKey: 'urban',
    name: 'Artillery Craters & Concrete Rubble',
    category: 'Destructible Debris',
    cover: 'High (34% Crater – 58% Ruin)',
    concealment: 'Medium (Dust & Masonry)',
    infantrySpeed: '96% (Urban Apron)',
    wheeledSpeed: '95% Street / Impassable Ruin',
    trackedSpeed: '90% (Amphibious 92%)',
    tacticalRole:
      'Dynamically stamped when 120mm HE mortars or 125mm tank shells scar the battlefield or collapse Khrushchyovka apartments into 58%-cover rubble.',
    texturePaths: {
      albedo: './assets/textures/terrain/rubble_albedo.jpg',
      normal: './assets/textures/terrain/rubble_normal.jpg',
      roughness: './assets/textures/terrain/rubble_roughness.jpg'
    },
    render(ctx, w, h) {
      const tile = ensureMaterialTile(this);
      if (tile) ctx.drawImage(tile, 0, 0, w, h);
    }
  },
  {
    id: 'river',
    mapTerrainKey: 'water',
    name: 'Siversk River & Concrete Embankment',
    category: 'Water Barrier & Ford',
    cover: '0% Channel / 22% Trestle Ford',
    concealment: 'None',
    infantrySpeed: '0% Channel / 72% Western Ford',
    wheeledSpeed: 'Impassable (0%)',
    trackedSpeed: '0% MBT / 78% Amphibious IFV Ford',
    tacticalRole:
      'Deep Siversk channel funnels MBTs & BTRs onto the Central Steel Bridge while allowing infantry (72%) & amphibious BMP-9s (78%) across the Western Trestle Ford.',
    texturePaths: {
      albedo: './assets/textures/terrain/river_albedo.jpg',
      normal: './assets/textures/terrain/river_normal.jpg',
      roughness: './assets/textures/terrain/river_roughness.jpg'
    },
    render(ctx, w, h) {
      const tile = ensureMaterialTile(this);
      if (tile) ctx.drawImage(tile, 0, 0, w, h);
    }
  }
];

export function renderMaterialCanvas(canvas, material, tiled = false) {
  if (!canvas || !material) return;
  trackedCanvases.set(canvas, { material, tiled: Boolean(tiled) });
  paintCanvasFromTile(canvas, material, Boolean(tiled));
}
