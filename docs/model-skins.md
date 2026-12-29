# Reusing a model across environments

[modelSkins.js](../src/game/modelSkins.js) changes the finish of an individual Three.js model. The same cottage can keep its authored colors in Orchard, use warm timber in a dry valley and carry a colder roof in a winter preview. Geometry, UVs, normal maps, weathering and gameplay stay the same. Battles and Explore use a restrained regional finish on fitted buildings and bridge models.

## Compare a map finish

Open `/play/?map=orchard&explore=1&x=28&z=20&height=51&yaw=0.16` to inspect the post office and bakery. Append `&skin=original` to see the authored materials or `&skin=winter` to test the full winter preset. All five library IDs work. A missing or unrecognized ID uses the map default. The override belongs to this URL only. Add it again to a copied camera link if needed.

| Map | Default finish |
| --- | --- |
| Orchard Vale | Spring patina on roofs and timber with pale plaster |
| Broken Axle | Dry masonry and clay tile with faded woodwork |
| Siversk | Cool sheet roofs, steelwork and precast concrete |
| Laurel Gate | Cool cedar shingles above warmer timber and damp granite |

The defaults mix selected material roles toward library swatches in linear color space. They retain individually painted roof and trim colors. No scene-wide filter is applied. The renderer fits house, mill, landmark, apartment, silo, trestle and bridge materials as their models arrive. Units, roads in the terrain, instanced forests, seasonal weather and simulation rules are unchanged.

For a new map, add a keyed entry to `regions` in `modelSkins.js`. Each pair selects a library ID and a blend weight from zero to one for that role. Unlisted roles keep the authored finish. For shared scenery, call the renderer’s `_finishScenery` on a placement after fitting its materials and before fracture or batching. Keep the source library and actor rigs out of that path. The renderer holds one finish per source material and role, shares it among static clones and releases the fitted materials through normal scene teardown. Use a separate interactive binding below for an editable preview.

## Place a cached model

Load the GLB once through the usual asset loader. Pass its complete scene to `instantiateModel` once per placement. The helper creates an independent hierarchy, including any bones, and shares the source geometry and texture maps.

```js
import { instantiateModel } from './modelSkins.js';

const barn = instantiateModel(gltf.scene, 'harvest');
barn.root.position.set(20, 0, 12);
worldGroup.add(barn.root);

barn.skin.set('winter');
barn.skin.set('original');  // restore the source materials
barn.dispose();             // remove this placement when it leaves the scene
```

For a model already built for its own scene, bind directly after the builder finishes assigning materials. This also works with the untextured village kit. If a late load calls `dressHouse` again, dispose the current binding before replacing the materials and bind the new set afterward.

```js
import { createModelSkin, MODEL_SKINS } from './modelSkins.js';
import { villageHouse, dressHouse } from './village.js';

const bakery = villageHouse(building);
dressHouse(bakery, cottageLibrary.scene);
const skin = createModelSkin(bakery);
const choices = skin.roles.length ? MODEL_SKINS : [];
skin.set('spring', { roof: [0.75, 0.94, 1.25] });

// When finished, restore the bakery before its regular teardown.
skin.dispose();
```

Use the `id` and `name` of each choice in a selector. The five built-in IDs are `original`, `spring`, `harvest`, `winter` and `arid`. These are material tints. Winter cools stone and brightens roofs. It does not generate snow geometry. Pass overrides with `original` to change only the named roles.

## Author a reusable surface

Give each independently paintable surface a material slot. Set `material.userData.skinRole = 'paint'` in a builder, or export a glTF material extra named `skinRole`. A mesh-level `mesh.userData.skinRole` overrides every slot on that mesh, including when the same material appears elsewhere. Set it to `'none'` for a protected finish.

| Role | Typical surface |
| --- | --- |
| `roof` | Shingles, roof tile, sheet tin |
| `wall` | Lime plaster, brick, exterior panels |
| `wood` | Timber, planks, bark |
| `stone` | Fieldstone, cast concrete, bridge masonry |
| `metal` | Girder, ironwork, zinc |
| `earth` | Gravel, mud, road surface |
| `foliage` | Leaves and boughs |
| `fiber` | Hay, jute, hessian |
| `paint` | Enamel, equipment body or a single weathered atlas |

Existing GLBs use an exact material-name lookup. An unnamed material falls back to the mesh name, which supports procedural house batches such as `roof` and `plaster`. Unknown materials, glass, lettering, faction uniforms and optical coatings keep their original finish. Standard and Physical materials are supported. A single vertex-colored batch gets one multiplier across the batch. Keep distinct materials if a tractor hood must change while tires and lamps stay fixed.

For an unusual kit, supply a local resolver to `createModelSkin(root, {roleFor})` or the third argument of `instantiateModel`. This avoids a global alias for an ambiguous material.

```js
import { modelMaterialRole } from './modelSkins.js';

function roleFor(material, mesh, index) {
  if (mesh.name === 'Bonnet' && index === 0) return 'paint';
  return modelMaterialRole(material, mesh);
}
```

## Color, ownership and testing

- Overrides are nonnegative finite RGB multipliers in linear space. A value of 1 retains that channel. Every switch starts from the original material color, so repeated switches cannot accumulate tint. Unknown preset IDs or invalid overrides throw before changing the model.
- Bind one handle per independent hierarchy. A handle lazily clones one material per source and role, reusing it across meshes and palette changes. All instances sharing a single `InstancedMesh` receive its material together. Group placements by finish when batching.
- Keep shared textures and geometry read-only. Tinting leaves texture transforms, sampler settings and pixels untouched. For unique UV offsets outside this API, clone and own the specific texture separately. Never recursively dispose shared resources on removal.
- `skin.dispose()` restores original materials and releases private material clones. `instantiateModel().dispose()` also detaches the instance and releases its private skeleton and instancing resources. Dispose placements before unloading the source library. A preview that changes models should release the old handle before attaching the next one.
- Run `node --test src/game/modelSkins.test.cjs`. The tests exercise the real rural cottage maps, fitted bakery, Mynatt barn and a protected IFV. For visual review compare the same camera, lighting and placement across skins. Check glass, shadow edges and authored texture detail. Changing only the skin should leave draw calls, triangle counts and texture memory counts unchanged.
