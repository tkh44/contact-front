# Contact Front model library

Run `npm start` from the project root and open the [local model library](http://127.0.0.1:4173/tools/model-library/). Search by name, faction, material or factory. Drag to orbit, scroll to zoom and use **Reset view** to reframe the object. Copy the URL to point another worker to a specific model, such as the [West Prong gristmill](http://127.0.0.1:4173/tools/model-library/#gristmill).

The library indexes **48 GLBs and 55 procedural kits**. The gallery can render all 48 files and 30 isolated kit samples. The 25 guide entries name the exact module and factory for features that need a battle, terrain, placement data or a parent model. A sample shows the underlying geometry at its authored scale. A live scene can add material maps, animation, dressing, terrain cuts and damage.

## Find an asset before building one

| Need | Start with | Keep in mind |
| --- | --- | --- |
| Live soldier | `field_orelia`, `field_severia`, `soldier_rig` | Use the field file as a template library. Extract the rig, then build one instance per soldier. |
| Static pose or formation | `infantry_*`, `breach_*`, `officer_drone_*`, `single_*` | Formation files include display props and rings. The four single riflemen are archived references. |
| Armor or transport | `tank_*`, `ifv_*`, `btr_*`, `cavalry_*`, `fuel_truck` | Normalize the chassis uniformly, bind its moving parts, then add stores. |
| Emplaced weapon | `crew_weapon`, `field_gun`, `mortar_light`, `mortar_medium`, `missile_tripod` | Keep the operator locations, bore direction and muzzle transform consistent. |
| Village or roadside building | `rural_house`, `cottage`, `village_house`, `motel`, `house_parts` | The rural GLB supplies the six material slots. Plot dimensions and style determine geometry. |
| Landmark | `gristmill`, `windmill`, `church`, `visitor_lodge`, `park_gateway_arch`, `mynatt_*` | Match the building footprint, entrance and cutaway. The mills have separate rotating parts. |
| Shelter or ruin | `pillbox_bunker`, `casemate`, `bastion`, `room`, `rubble` | Keep firing stations clear. B3 uses an open casemate under the damaged shell. |
| Bridge | `bridge`, `stone_arch_bridge`, `footbridge`, `road_spans`, `ruined_trestle` | Use the crossing record for bearing, length, width and deck height. |
| Battlefield cover | `cover_*`, `crates_ammo`, `wreck_truck`, `camp`, `earthworks` | Place the visual on the same footprint as its simulated cover. |
| Trees, farms and water | `grove`, `woodland`, `apple_rows`, `farm_props`, `farmyards`, `fields`, `boats`, `river` | Runtime trees fade independently. Scene builders need the corresponding map and height sampler. |

## Query the registry

[modelLibrary.js](../src/game/modelLibrary.js) exports frozen records and arrays. It loads no meshes or rendering dependencies. GLB IDs are filename stems. Template IDs are stable lookup keys. Use the metadata for selection and import the named factory from its source when placing kit geometry in a game.

```js
import { getModel, findModels, GLB_MODELS, MODEL_KITS, MODEL_LIBRARY } from './modelLibrary.js';

const bridge = getModel('footbridge');
const armor = findModels({ category: 'Vehicles', faction: 'severia', usage: 'runtime' });
const bridges = findModels({ kind: 'kit', query: 'west prong' });
const samples = MODEL_KITS.filter(entry => entry.preview);
```

- `getModel(id)` returns a record or `null`. `findModels()` returns a new array. Exact filters combine with case-insensitive search across all words.
- `kind` is `glb` or `kit`. `usage` gives the primary consumer. The 27 runtime GLBs include models shared with Studio, 17 files serve Studio displays, and four are archive references. All kits use `template`.
- `url` is a project-root-relative file path for GLBs. Resolve it against the project root from a nested page. `source` identifies the consumer or builder module when one exists. `factory` names a kit export.
- `notes`, `rig` and `materials` describe placement and modification requirements. `skin: 'environment'` marks a candidate for material variation. Check the bound skin’s `roles` before enabling a finish selector. Units and faction markings keep their authored colors.

## Place a model

These imports assume a caller under `src/game/`. Cache the loading promise per URL. Use the project's loader so versioned HTTP assets and offline builds follow the same path. Retain the source while any of its instances share geometry or texture maps.

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadModel } from '../assetSource.js';
import { getModel } from './modelLibrary.js';
import { instantiateModel } from './modelSkins.js';

const entry = getModel('mynatt_cantilever_barn');
const source = await loadModel(new GLTFLoader(), entry.url);
const barn = instantiateModel(source.scene, 'harvest');
barn.root.position.set(x, ground(x, z), z);
worldGroup.add(barn.root);
// When removing this placement, call barn.dispose().
```

For an isolated preview, call `modelSample(id)` from [modelSamples.js](../src/game/modelSamples.js). It returns a fresh Three.js object or `null` for unknown IDs, scene-only kits and GLBs. Dispose the preview's own geometry and materials when done. Respect shared maps and the equipment finish cache. The gallery keeps the adapters separate from the runtime entry point.

For a live bridge, import `buildFootbridge` from `laurelBridges.js`. Place its parent at `(c.x, 0, c.z)` with `rotation.y = -c.yaw`, then call `buildFootbridge(parent, c)`. The builder sets `deckY` internally. The gristmill instead takes the scalar plot elevation in `buildGristmill(b, groundY)`. Parent its house, footing and drive together. The wheel is already attached to the drive. Both mills spin around local Z.

## Preserve behavior when editing

- Keep the 19-joint field skeleton, `weapon_mount`, `rig_soldier` and nine named clips. Use `extractSoldierRigTemplate`, `createSoldierRig`, `updateSoldierRig` and `disposeSoldierRig` from `soldierRig.js`.
- Keep vehicle `Turret`, gun and running-gear nodes. Check each entry’s rig notes for the exact names. Preserve the three independent passenger meshes on cavalry vehicles.
- Keep `rural_house_` mesh names for cast, plaster, brick, glass, wood and roof. Bind skins after `dressHouse` has assigned the PBR materials. See [model skins](model-skins.md) for per-instance overrides and cleanup.
- Preserve `bridge-deck`, clear doorways, firing rows and canopy groups. Test intact, occupied, damaged, collapsed and rewind states in the battle renderer. An isolated gallery sample cannot verify routing or cover.
- Use [the production pipeline](MODEL_PIPELINE.md) when new source art is needed. Add the GLB or kit record to the registry and an adapter for each safe standalone sample. Run `node --test src/game/modelLibrary.test.cjs` to compare the inventory against disk, check named rig and material contracts, resolve kit exports and verify preview geometry. Run `npm test` for the full game suite.
