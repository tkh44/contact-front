import { worldVisibility } from './worldVisibility.js';
import { bindTreeVisibility } from './treeVisibility.js';
import { VillageBatches } from './villageBatches.js';
import { BaseBatches } from './baseBatches.js';
import { UnitLod } from './unitLod.js';
import { EquipmentBatches } from './liveQuality.js';

// One lifetime per scene, including in the offscreen render worker. There
// are no map IDs here. The owner supplies layers and live records. Attach
// only after Three has created the scene and before any models stream in.
export class SceneVisibility {
  constructor(view) {
    const {scene, renderer, unitsGroup, buildingsGroup} = view;
    this.scene = scene;
    if (!view.exploring) {
      this.equipment = new EquipmentBatches(unitsGroup);
      if (renderer.extensions.has('WEBGL_multi_draw')) this.village = new VillageBatches(buildingsGroup);
      this.bases = new BaseBatches(unitsGroup);
      this.soldiers = new UnitLod(unitsGroup);
    }
    this.before = scene.onBeforeRender;
    this.after = scene.onAfterRender;
    // Three has updated world matrices and the final (possibly shaken)
    // camera by this point. Never compute visibility from a prior sim tick.
    scene.onBeforeRender = (renderer, scene, camera, target) => {
      this.before.call(scene, renderer, scene, camera, target);
      this.active = true;
      this.soldiers?.update(view,camera);
      this.equipment?.update(camera);
      this.bases?.update(view);
      this.village?.update(view);
      this.dressing?.(camera);
      this.props?.(camera);
    };
    scene.onAfterRender = (renderer, scene, camera) => {
      this.restore();
      this.after.call(scene, renderer, scene, camera);
    };
  }

  compileWorld(root) {
    bindTreeVisibility(root);
    this.dressing = worldVisibility(root);
  }

  // A GLB arriving asynchronously can replace the entire prop layer.
  replaceProps(root) {
    this.props = root ? worldVisibility(root) : null;
  }

  restore() {
    if (!this.active) return;
    this.active = false;
    this.village?.restore();
    this.bases?.restore();
    this.equipment?.restore();
  }

  dispose() {
    this.restore();
    this.scene.onBeforeRender = this.before;
    this.scene.onAfterRender = this.after;
    this.dressing = this.props = null;
    this.village?.dispose();
    this.bases?.dispose();
    this.equipment?.dispose();
    this.soldiers?.dispose();
  }
}
