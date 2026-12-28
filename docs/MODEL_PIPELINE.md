# 3D Model Production Pipeline & RSI Workflow

This guide documents the standard workflow for creating and upgrading 3D `.glb` assets in **Contact Front: The Last Span** — combining concept-matched AI turnaround sheets, local **Hunyuan3D-2.1 on AMD ROCm (RX 9070 XT / `gfx1201`)**, automated **Blender 4.5 LTS** retopology/baking/rigging, and multi-gate **Recursive Self-Improvement (RSI)** visual critique.

---

## Choosing the Right Track

| Asset Type | Recommended Pipeline | Reason |
| --- | --- | --- |
| **Organic characters, infantry, cloth, creatures, complex props** | **Hybrid Sculpted Track** (A-pose turnarounds → Local Hunyuan3D-2.1 ROCm → Blender Retopo/Bake/Rig + Hard-Surface Weapons) | Produces natural human anatomy, realistic cloth drape/folds, and unique high-to-low baked normal/AO/PBR maps that procedural math geometry cannot match. |
| **Hard-surface armor, vehicles, bridges, buildings, concrete cover** | **Procedural Blender 4.5 Track** (`tools/gen_*.py` using `bmesh` + procedural PBR maps + 32-ray hemisphere vertex AO) | Exact engineering dimensions, sharp beveled armor/ERA edges, exact wheel-axle/turret/cutaway node contracts, and zero AI warping on straight lines. |

> **Keep headless scripts pinned to bundled Blender 4.5.18 LTS (`tools/blender/blender`).** It includes `numpy` and `PIL` in its embedded Python (`tools/blender/4.5/python/bin/python3.11`) and avoids Blender 5.x/6.x `Material.use_nodes` deprecations. Use system Blender (`/usr/bin/blender`) only for interactive inspection or manual sculpting.

---

## Local AMD ROCm Environment (`/home/tkh/Tools/hunyuan3d`)

The local 3D sculpt/PBR toolchain lives outside the game repo in an isolated `uv` Python 3.12 virtual environment targeting AMD RDNA4 (`gfx1201`, Radeon RX 9070 XT 16 GB VRAM):

- **Environment root:** `/home/tkh/Tools/hunyuan3d/`
  - `.venv/` — Python 3.12 + `torch 2.14.1+rocm7.2` + `sageattention-rocm` + `trimesh`, `opencv-python`, `Pillow`
  - `Hunyuan3D-2.1-rocm/` — ROCm-compatible Hunyuan3D-2.1 (pure-PyTorch rasterizer & NumPy inpainting, FlashVDM, octree 384; zero NVIDIA/CUDA/`nvdiffrast` dependency)
  - `generate_troop.py` — Shape + multi-view PBR generation entrypoint
  - `paint_troop_r2.py` — RSI Round 2 8-view PBR diffusion + silhouette-warped Front/Back projection + tactical matte PBR calibration
  - `render_turnaround.py` — 4-angle Cycles turnaround studio renderer
  - `inputs/` — Approved 1024×1024 RGB + transparent RGBA turnaround PNGs
  - `outputs/` — Raw sculpted 60k-tri PBR `.glb` hero meshes (`orelia_raw.glb`, `severia_raw.glb`) and intermediate `work_*/shape_raw.glb` (~400k-tri octree-384 sculpts)

### Crucial RDNA4 (`gfx1201`) Fix to Preserve
In `Hunyuan3D-2.1-rocm/hy3dpaint/DifferentiableRenderer/MeshRender.py`, `back_sample` must chunk fp32 matrix multiplications to `<= 262,144` rows. Unchunked `> 524,288`-row fp32 matmuls silently truncate on RDNA4 ROCm and corrupt 4K supersampled UV bakes. Keep `MIOPEN_FIND_MODE=FAST` exported when running inference.

---

## End-to-End Sculpted Character Pipeline (3 Quality Gates)

Every new character or organic asset follows three gated stages with a strict visual review (`>= 8.8/10`) before moving downstream.

### Stage 1 — Clean, Rifle-Free A-Pose Turnarounds (Gate 1)

Never feed weapon-holding concept art directly into Image-to-3D — rifles fuse into plate carriers and bent elbows weld into ribs.

1. Generate (or render) **neutral-lit, weaponless A-pose** studio images on a flat uniform light-grey background (`#EAEAEA`, shadowless diffuse lighting, no floor grid, full head-to-toe margin):
   - **1:1 Solo Front A-Pose (`1024×1024`)**: symmetrical arms extended `35–40°` away from the torso with clear armpit/thigh separation, relaxed empty gloved hands, feet shoulder-width apart.
   - **16:9 3-View Turnaround Sheet**: matched Front / 90° Side / Back views aligned on the exact same head-to-toe height and ground baseline.
2. Slice the 3-view sheet into uniformly aligned `1024×1024` RGB (`*_front.png`, `*_side.png`, `*_back.png`) and cleanly alpha-matted RGBA cutouts (`*_rgba.png` — zero floor shadows, zero white halo edges, intact boots/fingers/antennas).
3. **Gate 1 Checklist:**
   - Clear gap between arms/torso and thighs; zero held weapons.
   - 100% gear, camouflage, and silhouette consistency across Front, Side, and Back vs. reference art (e.g., `assets/previews/infantry-turnaround.jpg`).

### Stage 2 — Local Hunyuan3D-2.1 Sculpt & PBR Paint on RX 9070 XT (Gate 2)

1. **Generate high-detail shape + initial PBR mesh (~1–2 min/character, ~11 GiB VRAM):**
   ```bash
   cd /home/tkh/Tools/hunyuan3d
   .venv/bin/python generate_troop.py \
     --image inputs/<name>_apose_front_rgba.png \
     --out-glb outputs/<name>_raw.glb \
     --work-dir outputs/work_<name> \
     --steps 50 --octree 384 --guidance 5.5 --target-faces 60000 \
     --views 6 --resolution 512 --texture-size 4096 --seed 42
   ```
2. **RSI Round 2 Paint & PBR Calibration (preserves the 60k-tri sculpt, fixes back hallucinations and plastic specular glare):**
   - Run `paint_troop_r2.py` with 8-view PBR diffusion + DIS optical-flow silhouette-warped Front (`azim=0`) and Back (`azim=180`) projection from Gate-1 RGBA references (`IoU >= 0.95`).
   - Calibrate the glTF `metallicRoughnessTexture` for realistic overcast tactical materials: clamp matte cloth/skin/helmets to **roughness `0.78–0.95`** and **metallic `0.00–0.08`** so helmets, faces, gloves, and knee pads never look glossy or waxy.
3. **Render a 4-angle studio turnaround** (Front, 3/4 Left, Back, 3/4 Right) in Blender Cycles (`render_turnaround.py`) and zoom into full-res tiles.
4. **Gate 2 Checklist:**
   - Crisp cloth folds, clean pouches/boots/helmets/faces, zero limb fusing or webbed armpits.
   - Clean back textures (no hallucinated front mag pouches on back panels, no striping/blotches on heels).
   - Dead-matte tactical roughness on helmets, uniforms, and skin.

### Stage 3 — Blender Retopo, Cycles High-to-Low Bake, Armature Rig & Game Export (Gate 3)

Once raw sculpts clear Gate 2, run the automated Blender 4.5 pipeline:

```bash
tools/blender/blender -b -t 8 --python-exit-code 1 -P tools/build_sculpted_troops.py -- \
  --orelia /home/tkh/Tools/hunyuan3d/outputs/orelia_raw.glb \
  --severia /home/tkh/Tools/hunyuan3d/outputs/severia_raw.glb
```

*(For safe pipeline testing without touching repo models, pass `--dry-run-synthetic --out-dir /tmp/test_sculpted_out`.)*

What `tools/build_sculpted_troops.py` automates for every character:
1. **Normalize & Ground:** Scale to exact `1.770 m` standing height, align forward to `-Y` in Blender (`+Z` in glTF `export_yup=True`), ground soles cleanly at `minY = 0.0000`, and align ankle/knee/hip/shoulder heights to match `prepareMarch()` and `prepareCrawl()` in `src/game/worldModels.js`.
2. **Retopo & Cycles High-to-Low PBR Bake:** Decimate 60k → ~6.2k tris, generate clean Smart UVs, and Cycles-bake `BaseColor`, tangent-space `Normal`, and packed `ORM` onto a `1024×1024` PBR atlas (top `1024×856` for the sculpted character; bottom `1024×156` strip for hard-surface weapon/kit finishes).
3. **19-Bone Armature & Spike-Free Skinning:**
   - Fit a geometry-adaptive 19-bone rig (`ARMATURE_AUTO`) with **Dual-Quaternion skinning** (`use_deform_preserve_volume=True`).
   - Enforce **strict midline X-side weight isolation** (`thigh.L` strictly `x > +0.006`, `thigh.R` strictly `x < -0.006`, midline groin anchored to `hips`, drop-leg holster locked to `thigh.R`) plus Laplacian weight smoothing — this eliminates kneeling inner-thigh geometry spikes.
   - Keep all planted foot bones strictly **world-horizontal** (`flat` mode) so standing, crouching, sprinting, and kneeling boots rest flat on `Y = 0` without twisted ankles or tip-toe pitch.
4. **Hard-Surface Weapon & Kit Attachment:** Pose via analytical 2-bone IK onto crisp procedural hard-surface hardware (M4/AR carbine, AK-74M, ATGM launcher/tripod, thermobaric breach tube, binoculars, ATAK tablet, `Drone_Body` quad-drone, sandbag parapet, tactical rings). Never rely on AI-melted guns.
5. **Export & Single-Draw Field Packing:**
   - Exports all 18 standalone infantry GLBs (`single_{soldier,prone}_*`, `infantry_{standing,crouched,prone,sprint,atgm}_*`, `officer_drone_*`, `breach_*`).
   - Packs all 16 tactical roles (`standing`/`crouched`/`prone` × `line`/`recon`/`heavy`, plus `atgm`, `breach`, `assault`, `officer`, `operator`, `drone`, `crew`) into **1-material, 1-draw-call** `field_orelia.glb` and `field_severia.glb` with embedded JPEG maps and `KHR_mesh_quantization`.

---

## Procedural Hard-Surface Pipeline (`tools/gen_*.py`)

For vehicles, buildings, bridges, and cover props, edit the corresponding Blender 4.5 generator and run it headless:

| Generator | Outputs | Key Contracts |
| --- | --- | --- |
| `tools/gen_armor.py` | `tank_{orelia,severia}.glb`, `ifv_{orelia,severia}.glb` | `Turret`, `Cannon_125mm`, `Autocannon_30mm`, `Running_Gear`; exact wheel/roadwheel axle coords in `src/game/vehicleMotion.js` |
| `tools/gen_vehicles_extra.py` | `btr_{orelia,severia}.glb`, `wreck_truck.glb`, `crates_ammo.glb` | `Turret`, `Autocannon_30mm`, `Wheels_8x8`; exact BTR axle coords |
| `tools/gen_cavalry.py` | `cavalry_{orelia,severia}.glb` | `Turret`, `Heavy_MG`, `Wheels_4x4`, `Passenger_0..2`; exact 4×4 axle coords |
| `tools/gen_world.py` | `apartment_{intact,cutaway1,cutaway2,rubbled}.glb`, `bridge.glb`, `forest.glb` | `bridge-deck`, all 9 `Canopy_*` nodes, `18k–45k` tris, `minY = 0`, XZ centered `< 1.05 m` |
| `tools/gen_landmarks.py` | `grain_silo.glb`, `rural_house.glb`, `ruined_trestle.glb`, `cover_{sandbags,jersey,hedgehog}.glb` | Built-in `LIMITS` & `verify()` assertions (`assert all(results)`), 0 bad UVs |

Always bake **deterministic hemisphere vertex-color AO (`COLOR_0`)** into hard-surface meshes and keep matte military weathering cohesive with the overcast Eastern European palette.

---

## Runtime Contracts, Budgets & RSI Verification

Before shipping any new or updated model:

1. **Visual RSI Pass:** Render Cycles studio contact sheets + zoomed close-up tiles of every pose/angle and compare side-by-side against concept art. Do not accept on Round 1 if you spot floating/twisted feet, skinning spikes, clipping weapons, glossy helmets/skin, harsh polka-dot rust, or back-texture hallucinations — run a surgical Round 2 polish pass until every asset clears `>= 8.8/10`.
2. **Size & Geometry Budgets:**
   - Standalone GLBs: **`< 9.5 MiB`** each (Cloudflare Workers static-asset ceiling is 25 MiB; `scripts/build_dist.mjs` deduplicates shared textures into `assets/models/shared/` and enforces `< 24 MiB`).
   - `field_{orelia,severia}.glb`: **`< 5.0 MiB`** each, **1 material / 1 draw call**, **`< 12,000` tris per role**, all 16 roles present, embedded JPEG textures.
   - Grounding: exact **`minY = 0.0000`** (`export_yup=True`), zero NaN/non-finite positions, zero bad UVs.
3. **Automated Test Suite (MUST PASS 100%):**
   ```bash
   npm test
   # Runs all unit/model tests (including worldModels.test.cjs & vehicleMotion.test.cjs)
   # plus the 5-battle headless deterministic simulation audit.
   ```
4. **Local Visual Check in WebGL2:**
   - Start `npm start`, open `http://127.0.0.1:4173/#studio3d` (and `http://127.0.0.1:4173/`), and hard-refresh (`Ctrl+Shift+R`) to verify materials, animations, recoil, and scaling in Three.js.
5. **Cloudflare Solo Build & Deploy:**
   ```bash
   npm run check:solo   # Dry-run: builds dist-solo/, shares textures, hashes model URLs for cache busting
   npm run deploy:solo  # Publishes contact-front-solo to Cloudflare Workers
   ```
   Verify the live URL returns `200`, `X-Robots-Tag: noindex, nofollow` is present, and `/ws` returns `404`.

## Distribution texture formats

The standard solo build uses WebP for model textures. To test a GPU-compressed build on a staging machine with Khronos `toktx`, run `CONTACT_FRONT_KTX2=1 npm run build:solo`. Use `CONTACT_FRONT_TOKTX_BIN` to specify the executable if it is outside PATH or `~/Tools/ktx/bin`. Check the build summary. A missing encoder falls back to WebP at build time. The KTX2 files still require a working Basis transcoder in the browser.

In a Siversk test on an RX 9070 XT, KTX2 reduced estimated scene texture memory from 633 to 169 MB. The distributed model directory grew from 69 to 123 MiB, and the two runs did not establish a frame rate improvement. Keep the smaller WebP transfer as the default while evaluating other devices. The opt-in build checks that the transcoder files are present. GLB source files stay unchanged.
