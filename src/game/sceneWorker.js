import { ShaderChunk } from 'three';
import { guardPointLights } from './pointLightGuard.js';
import { BattleRenderer } from './battleRenderer.js';
import { battleRows, publish } from './liveSimulation.js';
import { installPlatform } from './workerPlatform.js';
import { handleInput, workerCallbacks } from './sceneInput.js';

// In a lab build the spectator can compare the original and guarded shaders.
if (typeof __LIGHTING_LAB__ === 'undefined' || !__LIGHTING_LAB__) guardPointLights(ShaderChunk);

let renderer, platform, state, rows, previousView;
const send = message => self.postMessage(message);

// Mirror just the projection used for synchronous minimap and drag queries.
// The scene, rigs, material cache and WebGL resources never leave this thread.
function view() {
  const camera = renderer.activeCamera;
  const focus = renderer.getCameraFocus();
  const values = [focus.x,focus.y,focus.z,focus.yaw,focus.height,focus.renderStyle,
    renderer._viewW,renderer._viewH,renderer.followId,renderer.supportAim];
  if (previousView && values.every((v,i)=>v===previousView[i])) return;
  previousView = values;
  send({type:'view',focus,followId:renderer.followId,aim:renderer.supportAim,
    ortho:!!camera.isOrthographicCamera,world:camera.matrixWorld.elements,
    inverse:camera.projectionMatrixInverse.elements});
}

function init(data) {
  platform = installPlatform(data);
  const callbacks = workerCallbacks(send, data.options);
  callbacks.onView = view;
  if (data.options.spectator) callbacks.onFrame = (now,{calls,triangles}) =>
    send({type:'frame',now:performance.timeOrigin+now,draw:{calls,triangles,tick:state?.tick}});
  renderer = new BattleRenderer(data.canvas,callbacks,{...data.options,hud:data.hud});
  if (!renderer.isWebGL) throw new Error(renderer.fallbackReason || 'WebGL2 unavailable in worker');
  if (!data.options.spectator) {
    const assets = renderer.getAssetLoader();
    const update = progress => send({type:'progress',progress});
    assets.subscribe(update);
    update(assets.getProgress());
  }
  send({type:'started'});
}

self.onmessage = ({data}) => {
  switch (data.type) {
    case 'init': return init(data);
    case 'input': return handleInput(renderer,data);
    case 'resize':
      platform.resize(data);
      renderer.resize();
      previousView = null;
      return;
    case 'props': Object.assign(renderer,data.props); return;
    case 'call': renderer[data.method](...data.args); return;
    case 'state':
      if (data.opts.takeoverFrom) data.opts.takeoverFrom = state;
      if (data.delta) publish(state,rows,data.delta);
      else {
        state = data.replace ? data.state : Object.assign(state,data.state);
        rows = state.phase==='battle' ? battleRows(state) : null;
      }
      renderer.syncState(state,data.opts);
      return;
    case 'query':
      Promise.resolve(renderer[data.method]()).then(value=>send({type:'reply',id:data.id,value}));
      return;
  }
};
