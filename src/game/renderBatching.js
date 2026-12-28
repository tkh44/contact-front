import * as THREE from 'three';

const DEFAULT_SMALL_PROP_KINDS = new Set(['sandbags', 'crates']);
const ANIMATED_NAME_RE = /(rotor|wheel|blade|water|animated|turret|propeller)/i;
const CANOPY_FADE_SHADER_KEY = 'cf-canopy-bayer-fade-v1';
const CANOPY_FADED_OPACITY = 0.052;
const CANOPY_FADED_ALPHA_TEST = 0.019;
const CANOPY_FADED_DITHER = 0.92; // Leaves 1/16 Bayer cell (~6.25% sparse silhouette)

const _geoIds = new WeakMap();
const _matIds = new WeakMap();
let _nextGeoId = 1;
let _nextMatId = 1;

function getGeoId(geo) {
  let id = _geoIds.get(geo);
  if (id === undefined) {
    id = _nextGeoId++;
    _geoIds.set(geo, id);
  }
  return id;
}

function getMatId(mat) {
  let id = _matIds.get(mat);
  if (id === undefined) {
    id = _nextMatId++;
    _matIds.set(mat, id);
  }
  return id;
}

function isAnimatedOrExcluded(obj, excludeSet, shouldExclude, respectAnimatedNames) {
  if (!obj) return true;
  if (excludeSet && excludeSet.has(obj)) return true;
  if (obj.isSkinnedMesh || obj.isBone) return true;
  if (obj.userData?.dynamicTransform || obj.userData?.noMatrixFreeze) return true;
  if (respectAnimatedNames && obj.name && ANIMATED_NAME_RE.test(obj.name)) return true;
  if (typeof shouldExclude === 'function' && shouldExclude(obj)) return true;
  return false;
}

/**
 * Freeze matrixAutoUpdate = false on immutable static subtrees after updating
 * their local and world matrices. Automatically skips excluded objects,
 * dynamic/skinned/bone subtrees, and animated nodes (rotors, wheels, water).
 */
export function freezeStaticMatrices(root, options = {}) {
  const result = { frozenCount: 0, skippedCount: 0 };
  if (!root) return result;

  const {
    exclude = null,
    shouldExclude = null,
    respectAnimatedNames = true,
    freezeRoot = false
  } = options;

  const excludeSet = exclude ? new Set(exclude) : null;

  root.updateMatrixWorld(true);

  const visit = (obj, isRootNode) => {
    if (isAnimatedOrExcluded(obj, excludeSet, shouldExclude, respectAnimatedNames)) {
      result.skippedCount++;
      return;
    }

    if (!isRootNode || freezeRoot) {
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
      result.frozenCount++;
    }

    const children = obj.children;
    for (let i = 0; i < children.length; i++) {
      visit(children[i], false);
    }
  };

  visit(root, true);
  return result;
}

/**
 * Re-enable matrixAutoUpdate on a subtree (utility for dynamic teardown or tests).
 */
export function unfreezeStaticMatrices(root) {
  if (!root) return 0;
  let count = 0;
  root.traverse((obj) => {
    if (obj.matrixAutoUpdate === false) {
      obj.matrixAutoUpdate = true;
      obj.matrixWorldNeedsUpdate = true;
      count++;
    }
  });
  return count;
}

/**
 * Group identical static prop sub-mesh (geometry, material) pairs inside propsGroup
 * (or supplied sourceRoots) into THREE.InstancedMesh batches, preserving exact
 * world transforms, shadow flags, visibility, and supply-stack LOD tiers.
 */
export function batchStaticProps(propsGroup, options = {}) {
  const {
    sourceRoots = null,
    smallPropKinds = DEFAULT_SMALL_PROP_KINDS,
    smallPropShadowMaxHeight = 125,
    minInstances = 1,
    initialOverview = false,
    camHeight = null
  } = options;

  const smallKindSet = smallPropKinds instanceof Set ? smallPropKinds : new Set(smallPropKinds);
  const buckets = new Map();
  const sourceGroups = [];
  const hiddenSources = [];

  propsGroup.updateMatrixWorld(true);
  const invGroupMatrix = new THREE.Matrix4().copy(propsGroup.matrixWorld).invert();
  const tmpMatrix = new THREE.Matrix4();

  const roots = sourceRoots
    ? Array.from(sourceRoots).filter(Boolean)
    : propsGroup.children.filter((child) => !child.userData?.isStaticPropBatchContainer);

  for (const root of roots) {
    if (!root) continue;
    root.updateMatrixWorld(true);
    const convertToLocal = root.parent !== null;
    const rootKind = root.userData?.propKind || '';
    const hasOverviewLod = rootKind === 'crates' && Boolean(root.getObjectByName('Ammo_Overview'));

    const entries = [];
    let rootSkippedCount = 0;

    const walk = (node, inheritedKind, lodBucket, ancestorVisible) => {
      const kind = node.userData?.propKind || inheritedKind;

      let nextLod = lodBucket;
      let effectiveVisible = ancestorVisible;

      if (hasOverviewLod && node.parent === root) {
        if (node.name === 'Ammo_Overview') {
          nextLod = 'far';
          effectiveVisible = true;
        } else {
          nextLod = 'near';
          effectiveVisible = true;
        }
      } else {
        effectiveVisible = ancestorVisible && node.visible !== false;
      }

      if (!effectiveVisible) {
        return;
      }

      if (node.isMesh) {
        const eligible =
          !node.isSkinnedMesh &&
          !node.isInstancedMesh &&
          !node.isBatchedMesh &&
          !node.userData?.noBatch &&
          Boolean(node.geometry) &&
          Boolean(node.material) &&
          !Array.isArray(node.material);

        if (!eligible) {
          rootSkippedCount++;
          return;
        }

        const isSmallProp =
          Boolean(node.userData?.isSmallProp || root.userData?.isSmallProp) ||
          smallKindSet.has(kind);

        const castShadow = Boolean(node.castShadow);
        const receiveShadow = Boolean(node.receiveShadow);
        const renderOrder = node.renderOrder || 0;

        const key = `${getGeoId(node.geometry)}|${getMatId(node.material)}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}|${nextLod}|${isSmallProp ? 1 : 0}|${renderOrder}`;

        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            key,
            geometry: node.geometry,
            material: node.material,
            castShadow,
            receiveShadow,
            renderOrder,
            lodBucket: nextLod,
            isSmallProp,
            propKind: kind || 'prop',
            matrices: []
          };
          buckets.set(key, bucket);
        }

        if (convertToLocal) {
          tmpMatrix.multiplyMatrices(invGroupMatrix, node.matrixWorld);
        } else {
          tmpMatrix.copy(node.matrixWorld);
        }

        bucket.matrices.push(tmpMatrix.clone());
        entries.push({ node, bucket });
        return;
      }

      const children = node.children;
      for (let i = 0; i < children.length; i++) {
        walk(children[i], kind, nextLod, effectiveVisible);
      }
    };

    if (root.visible !== false) {
      walk(root, rootKind, 'always', true);
    }

    sourceGroups.push({ root, entries, partial: rootSkippedCount > 0 });
  }

  const batchContainer = new THREE.Group();
  batchContainer.name = 'StaticPropBatches';
  batchContainer.userData.isStaticPropBatchContainer = true;
  batchContainer.matrixAutoUpdate = false;
  batchContainer.updateMatrix();

  const batches = [];
  const smallPropBatches = [];
  const lodNearBatches = [];
  const lodFarBatches = [];
  let sourceMeshCount = 0;

  let batchIdx = 0;
  for (const bucket of buckets.values()) {
    if (bucket.matrices.length < minInstances) continue;

    const instanced = new THREE.InstancedMesh(
      bucket.geometry,
      bucket.material,
      bucket.matrices.length
    );
    instanced.name = `PropBatch_${bucket.propKind}_${bucket.lodBucket}_${batchIdx++}`;
    instanced.castShadow = bucket.castShadow;
    instanced.receiveShadow = bucket.receiveShadow;
    instanced.renderOrder = bucket.renderOrder;
    instanced.frustumCulled = true;

    for (let i = 0; i < bucket.matrices.length; i++) {
      instanced.setMatrixAt(i, bucket.matrices[i]);
    }
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingBox();
    instanced.computeBoundingSphere();
    instanced.updateMatrix();
    instanced.matrixAutoUpdate = false;

    instanced.userData.isStaticPropBatch = true;
    instanced.userData.baseCastShadow = bucket.castShadow;
    instanced.userData.isSmallProp = bucket.isSmallProp;
    instanced.userData.propLod = bucket.lodBucket;
    instanced.userData.propKind = bucket.propKind;

    batchContainer.add(instanced);
    batches.push(instanced);
    if (bucket.isSmallProp) smallPropBatches.push(instanced);
    if (bucket.lodBucket === 'near') lodNearBatches.push(instanced);
    if (bucket.lodBucket === 'far') lodFarBatches.push(instanced);

    sourceMeshCount += bucket.matrices.length;
    bucket.emitted = true;
  }

  // Fully represented roots can leave the scene. A mixed root must keep
  // its unbatched siblings, including buckets below minInstances. Hide only
  // emitted leaves and restore them before the next asynchronous rebuild.
  for (const { root, entries, partial } of sourceGroups) {
    if ((!root.parent || root.parent === propsGroup) && !partial &&
        entries.length && entries.every(e => e.bucket.emitted)) {
      if (root.parent === propsGroup) propsGroup.remove(root);
      continue;
    }
    if (!root.parent) propsGroup.add(root);
    for (const { node, bucket } of entries) {
      if (!bucket.emitted || !node.visible) continue;
      hiddenSources.push(node);
      node.visible = false;
    }
  }
  if (batches.length > 0) {
    propsGroup.add(batchContainer);
    batchContainer.updateMatrixWorld(true);
  }

  let smallPropShadowsEnabled = true;
  let supplyStackOverview = false;
  let disposed = false;

  const setSmallPropShadows = (enabled) => {
    const next = Boolean(enabled);
    if (smallPropShadowsEnabled === next) return false;
    smallPropShadowsEnabled = next;
    let changed = false;
    for (let i = 0; i < smallPropBatches.length; i++) {
      const batch = smallPropBatches[i];
      const want = next && Boolean(batch.userData.baseCastShadow);
      if (batch.castShadow !== want) {
        batch.castShadow = want;
        changed = true;
      }
    }
    return changed;
  };

  const setSupplyStackOverview = (overview) => {
    const next = Boolean(overview);
    supplyStackOverview = next;
    let changed = false;
    for (let i = 0; i < lodNearBatches.length; i++) {
      if (lodNearBatches[i].visible !== !next) {
        lodNearBatches[i].visible = !next;
        changed = true;
      }
    }
    for (let i = 0; i < lodFarBatches.length; i++) {
      if (lodFarBatches[i].visible !== next) {
        lodFarBatches[i].visible = next;
        changed = true;
      }
    }
    return changed;
  };

  // A late GLB may arrive while the camera is inside the hysteresis band.
  setSupplyStackOverview(initialOverview);

  const updateForCameraHeight = (height, maxSmallShadowHeight = smallPropShadowMaxHeight) => {
    if (disposed || !Number.isFinite(height)) return false;
    const shadowChanged = setSmallPropShadows(height <= maxSmallShadowHeight);
    const nextOverview = height > (supplyStackOverview ? 140 : 155);
    const lodChanged = nextOverview !== supplyStackOverview ? setSupplyStackOverview(nextOverview) : false;
    return shadowChanged || lodChanged;
  };

  if (Number.isFinite(camHeight)) {
    updateForCameraHeight(camHeight);
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const mesh of hiddenSources) mesh.visible = true;
    hiddenSources.length = 0;
    for (let i = 0; i < batches.length; i++) {
      batches[i].dispose();
    }
    if (batchContainer.parent) {
      batchContainer.parent.remove(batchContainer);
    }
    batches.length = 0;
    smallPropBatches.length = 0;
    lodNearBatches.length = 0;
    lodFarBatches.length = 0;
  };

  return {
    container: batchContainer,
    batches,
    smallPropBatches,
    lodNearBatches,
    lodFarBatches,
    sourceMeshCount,
    batchCount: batches.length,
    get smallPropShadowsEnabled() {
      return smallPropShadowsEnabled;
    },
    get supplyStackOverview() {
      return supplyStackOverview;
    },
    setSmallPropShadows,
    setSupplyStackOverview,
    updateForCameraHeight,
    dispose
  };
}

/**
 * Patch a canopy material ONCE via onBeforeCompile with a branchless 4x4 Bayer
 * screen-space ordered dither driven by uniform uCanopyFade.
 *
 * Keep materials opaque and retain each alpha-test mode (solid or cutout) so
 * toggling canopy fade NEVER triggers a synchronous WebGL2 shader recompile or
 * transparent render-list sorting.
 */
export function prepareCanopyFadeMaterial(material) {
  if (!material || material.userData?.canopyFadePrepared) return material;

  const fadeUniform = { value: 0.0 };
  material.userData = material.userData || {};
  material.userData.canopyFadePrepared = true;
  material.userData.canopyFadeUniform = fadeUniform;
  material.userData.canopyBaseAlphaTest = material.alphaTest > 0 ? material.alphaTest : 0;
  material.transparent = false;

  const prevOnBeforeCompile = typeof material.onBeforeCompile === 'function' ? material.onBeforeCompile : null;
  const prevCacheKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey : null;

  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey.call(material) : '';
    return base ? `${base}|${CANOPY_FADE_SHADER_KEY}` : CANOPY_FADE_SHADER_KEY;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile.call(material, shader, renderer);
    }
    shader.uniforms.uCanopyFade = fadeUniform;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <alphatest_pars_fragment>',
        `#include <alphatest_pars_fragment>
uniform float uCanopyFade;
float cfBayer4x4(vec2 fragCoord) {
  vec2 p = mod(floor(fragCoord), 4.0);
  vec2 p2 = floor(p * 0.5);
  vec2 p1 = p - p2 * 2.0;
  float b0 = 2.0 * mod(p1.x + p1.y, 2.0) + p1.y;
  float b1 = 2.0 * mod(p2.x + p2.y, 2.0) + p2.y;
  return (b0 * 4.0 + b1 + 0.5) / 16.0;
}`
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
if (uCanopyFade > 0.001 && cfBayer4x4(gl_FragCoord.xy) < uCanopyFade) discard;`
      );
  };

  return material;
}

/**
 * Prepare all canopy meshes in a list so their first render / compileAsync
 * compiles the Bayer dither program upfront.
 */
export function prepareCanopyMeshes(canopyMeshes) {
  if (!canopyMeshes) return;
  for (let i = 0; i < canopyMeshes.length; i++) {
    const mesh = canopyMeshes[i];
    if (!mesh || !mesh.material) continue;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let j = 0; j < mats.length; j++) {
      if (mats[j]) prepareCanopyFadeMaterial(mats[j]);
    }
  }
}

/**
 * Toggle forest canopy fade using only uniform & GL state updates (ZERO
 * material.needsUpdate = true, ZERO material.transparent flip, ZERO shader recompiles).
 */
export function setCanopyFade(canopyMeshes, fade) {
  if (!canopyMeshes) return;
  const faded = Boolean(fade);
  for (let i = 0; i < canopyMeshes.length; i++) {
    const mesh = canopyMeshes[i];
    if (!mesh) continue;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let j = 0; j < mats.length; j++) {
      const m = mats[j];
      if (!m) continue;
      if (!m.userData?.canopyFadePrepared) {
        prepareCanopyFadeMaterial(m);
      }
      const baseAlphaTest = m.userData.canopyBaseAlphaTest ?? (m.alphaTest > 0 ? m.alphaTest : 0);
      m.transparent = false;
      m.opacity = faded ? CANOPY_FADED_OPACITY : 1;
      if (baseAlphaTest > 0) {
        m.alphaTest = faded ? CANOPY_FADED_ALPHA_TEST : baseAlphaTest;
      }
      m.depthWrite = !faded;
      m.userData.canopyFadeUniform.value = faded ? CANOPY_FADED_DITHER : 0.0;
    }
    // Keep castShadow stable across tactical canopy fades: trees are physically
    // still present, so ground shadows remain grounded and StaticShadowCache stays warm.
    // Non-shadowing canopies (e.g. orchard fruit) keep their base false flag.
    mesh.userData.canopyBaseCastShadow ??= mesh.castShadow;
    mesh.castShadow = mesh.userData.canopyBaseCastShadow;
  }
}

/**
 * Non-blocking shader precompile using Three.js r187's renderer.compileAsync
 * (backed by KHR_parallel_shader_compile) with safe try/catch fallback.
 */
export function precompileSceneAsync(renderer, scene, camera) {
  if (!renderer || !scene || !camera) {
    return Promise.resolve(false);
  }
  try {
    const gl = typeof renderer.getContext === 'function' ? renderer.getContext() : null;
    if (gl && typeof gl.isContextLost === 'function' && gl.isContextLost()) {
      return Promise.resolve(false);
    }
    const supportedExts = typeof gl?.getSupportedExtensions === 'function' ? gl.getSupportedExtensions() : null;
    // Without parallel compilation, let the renderer initialize visible
    // materials lazily instead of blocking startup on every scene variant.
    if (!supportedExts?.includes('KHR_parallel_shader_compile') ||
        typeof renderer.compileAsync !== 'function') return Promise.resolve(false);
    return Promise.resolve(renderer.compileAsync(scene, camera))
      .then(() => true)
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}
