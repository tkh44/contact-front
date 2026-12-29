// Linear multipliers retain authored texture detail, vertex colour and AO.
// Original is a true pass-through, including material and array identity.
import { clone as cloneHierarchy } from 'three/addons/utils/SkeletonUtils.js';

function palette(id, name, tints) {
  for (const tint of Object.values(tints)) Object.freeze(tint);
  return Object.freeze({id, name, tints: Object.freeze(tints)});
}

export const MODEL_SKINS = Object.freeze([
  palette('original', 'Original', {}),
  palette('spring', 'Spring', {
    roof:[.56,1.12,.91], wall:[1.08,1.13,.89], wood:[.87,.97,.72],
    stone:[.86,.95,.89], metal:[.77,.95,.93], earth:[.68,.86,.57],
    foliage:[.67,1.42,.61], fiber:[1.03,1.08,.74], paint:[.68,1.08,.91]
  }),
  palette('harvest', 'Harvest', {
    roof:[1.83,.56,.31], wall:[1.17,.91,.61], wood:[1.13,.69,.47],
    stone:[1.04,.87,.71], metal:[1.12,.76,.56], earth:[1.21,.87,.52],
    foliage:[1.93,.92,.33], fiber:[1.32,.95,.52], paint:[1.16,.75,.5]
  }),
  palette('winter', 'Winter', {
    roof:[1.54,1.91,2.41], wall:[.83,.99,1.28], wood:[.58,.69,.87],
    stone:[.92,1.08,1.27], metal:[.72,.88,1.16], earth:[1.25,1.42,1.7],
    foliage:[.66,.86,1.13], fiber:[.93,1,1.23], paint:[.67,.89,1.11]
  }),
  palette('arid', 'Arid', {
    roof:[1.6,1.14,.68], wall:[1.25,.87,.56], wood:[1.26,.98,.65],
    stone:[1.23,.99,.76], metal:[1.17,.89,.64], earth:[1.39,1.11,.74],
    foliage:[1.26,.98,.59], fiber:[1.37,1.12,.72], paint:[1.32,1.04,.75]
  })
]);

// Exact aliases for shipped materials. Avoid guessing from substrings such
// as "glass", "steel" or "green" in unrelated unit and equipment names.
const aliases = {
  roof: ['roof_tin','cedar_shingle','Brick_Roof_1K'],
  wall: ['plaster','brick','Concrete_Panel_1K','Stained_Precast_1K','Stack_Brick_1K'],
  wood: ['dark_timber','Weathered_Wood_1K','Silver_Birch_1K','Pine_Bark_1K'],
  stone: ['cast','fieldstone','concrete_cast','dressed_granite','river_cobble','apron','spall','fracture',
    'Waterline_Masonry_1K','Formwork_Concrete_1K','Scuffed_Concrete_1K','Mossy_Granite_1K','Fractured_Aggregate_1K'],
  metal: ['steel','oxide','zinc','iron_steel','Rusted_Metal_1K','Riveted_Bridge_Steel_1K','Weathered_Gussets_1K'],
  earth: ['gravel','mud','earth_moss','road','road_back','asphalt_deck','Cracked_Wet_Asphalt_1K',
    'Forest_Duff_1K','Rubble_Brick_Dust_1K'],
  foliage: ['Autumn_Birch_1K','Spruce_Bough_1K'],
  fiber: ['hay','jute','burlap_jute','Hessian_1K'],
  paint: ['Crates Ammo | Field PBR','Wreck Truck | Field PBR']
};
export const MODEL_SKIN_ROLES = Object.freeze(Object.keys(aliases));
const roleByName = new Map();
for (const [role, names] of Object.entries(aliases)) {
  for (const name of [role,...names]) roleByName.set(name,role);
}

export function modelMaterialRole(material, mesh) {
  const explicit = mesh.userData.skinRole ?? material.userData.skinRole;
  if (explicit !== undefined) return explicit;
  return roleByName.get(material.name || mesh.name);
}

// Each material family weathers independently. Weights blend toward the
// same linear-space finishes used by the model viewer, retaining plot colors.
function regional(parts) {
  return Object.freeze(Object.fromEntries(Object.entries(parts).map(([role,[id,weight]]) => {
    const rgb = MODEL_SKINS.find(s => s.id === id).tints[role];
    return [role,Object.freeze(rgb.map(c => 1 + weight * (c - 1)))];
  })));
}
const regions = new Map([
  ['orchard', regional({roof:['spring',.54], wall:['spring',.4], wood:['spring',.52]})],
  ['axle', regional({roof:['arid',.32], wall:['arid',.36], wood:['winter',.48], stone:['arid',.32]})],
  ['siversk', regional({roof:['winter',.29], wall:['winter',.44], metal:['winter',.61], wood:['winter',.52]})],
  ['laurelgate', regional({roof:['winter',.44], wood:['harvest',.34], stone:['spring',.64], metal:['winter',.5]})]
]);

function copyFinish(material) {
  const copy = material.clone();
  // Three's Material.copy does not preserve custom shader callbacks.
  copy.onBeforeCompile = material.onBeforeCompile;
  copy.onBeforeRender = material.onBeforeRender;
  copy.customProgramCacheKey = material.customProgramCacheKey;
  return copy;
}

function setColor(copy, material, rgb) {
  const {r,g,b} = material.color;
  copy.color.setRGB(r*rgb[0],g*rgb[1],b*rgb[2]);
}

// One immutable finish per renderer. Apply after fitting the model, before
// fractures or batching. The scene owns and disposes the fitted materials.
// Shared sources (e.g. all three truss sections) need just one copy per role.
export function scenerySkin(mapId, preview) {
  const tints = MODEL_SKINS.find(s => s.id === preview)?.tints ?? regions.get(mapId);
  if (!tints || !Object.keys(tints).length) return () => {};
  const copies = new WeakMap();
  function finish(material, mesh) {
    if (!material?.isMeshStandardMaterial) return material;
    const role = modelMaterialRole(material, mesh);
    if (!Object.hasOwn(tints,role)) return material;
    let variants = copies.get(material);
    if (!variants) copies.set(material, variants = new Map());
    if (!variants.has(role)) {
      const copy = copyFinish(material);
      setColor(copy, material, tints[role]);
      variants.set(role,copy);
      copies.set(copy,variants);
    }
    return variants.get(role);
  }
  return root => root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(m => finish(m,mesh))
      : finish(mesh.material,mesh);
  });
}

// Bind once to an instance after the builder has assigned its final materials.
// Texture objects and geometry remain read-only resources of the source model.
export function createModelSkin(root, {roleFor = modelMaterialRole} = {}) {
  const bindings = [];
  const roles = new Set();
  const copies = new Map();
  let disposed = false;
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material) return;
    const source = mesh.material;
    const slots = (Array.isArray(source) ? source : [source]).map((material,index) => {
      if (!material?.isMeshStandardMaterial) return null;
      const role = roleFor(material,mesh,index);
      if (!MODEL_SKIN_ROLES.includes(role)) return null;
      roles.add(role);
      return role;
    });
    if (slots.some(Boolean)) bindings.push({mesh,source,slots});
  });

  function tint(material, role, tints) {
    const rgb = tints[role];
    if (!role || !rgb) return material;
    let variants = copies.get(material);
    if (!variants) copies.set(material, variants = new Map());
    let copy = variants.get(role);
    if (!copy) {
      copy = copyFinish(material);
      variants.set(role,copy);
    }
    setColor(copy, material, rgb);
    return copy;
  }

  function set(id, overrides = {}) {
    if (disposed) throw new Error('Model skin has been disposed');
    const skin = MODEL_SKINS.find(item => item.id === id);
    if (!skin) throw new RangeError('Unknown model skin: ' + id);
    for (const [role,rgb] of Object.entries(overrides)) {
      if (!MODEL_SKIN_ROLES.includes(role) || !Array.isArray(rgb) || rgb.length !== 3 ||
          ![rgb[0],rgb[1],rgb[2]].every(n => Number.isFinite(n) && n >= 0)) {
        throw new TypeError('Invalid model tint: ' + role);
      }
    }
    const tints = {...skin.tints,...overrides};
    for (const {mesh,source,slots} of bindings) {
      if (!slots.some(role => role && tints[role])) mesh.material = source;
      else mesh.material = Array.isArray(source)
        ? source.map((m,i) => tint(m,slots[i],tints))
        : tint(source,slots[0],tints);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const {mesh,source} of bindings) mesh.material = source;
    for (const variants of copies.values()) for (const copy of variants.values()) copy.dispose();
    copies.clear();
    bindings.length = 0;
  }
  return {roles: Object.freeze([...roles]), set, dispose};
}

// Clone bones as well as nodes so animated library models can be previewed
// side by side. The caller retains ownership of the cached source hierarchy.
export function instantiateModel(source, id = 'original', options) {
  const root = cloneHierarchy(source);
  const privateResources = new Set();
  root.traverse(node => {
    if (node.isSkinnedMesh) privateResources.add(node.skeleton);
    if (node.isInstancedMesh) privateResources.add(node);
  });
  const skin = createModelSkin(root, options);
  skin.set(id);
  return {root, skin, dispose() {
    root.removeFromParent();
    skin.dispose();
    for (const resource of privateResources) resource.dispose();
    privateResources.clear();
  }};
}
