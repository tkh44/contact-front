import { BattleRenderer } from './battleRenderer.js';
import { mapId, mapName } from './scenario.js';
import { INITIAL_BUILDINGS, INITIAL_FORESTS, INITIAL_PROPS } from './mapData.js';

// The explorer owns a camera and a static world. No commander, battle clock,
// checkpoint, preview patrol or tactical input controller is created.
export function openExplorer(root, params) {
  root.innerHTML = '<div class="game-shell"><div class="game-canvas-host"><canvas id="game-battle-canvas" tabindex="0"></canvas></div></div>';
  const canvas = root.querySelector('canvas');
  canvas.setAttribute('aria-label', mapName+' · Drag to pan, right-drag to rotate, scroll to zoom. Escape returns to briefing.');
  canvas.style.cssText = 'touch-action:none;outline:none;cursor:grab';
  const renderer = new BattleRenderer(canvas, {}, {explore:true});
  const scenery = {phase:'explore',tick:0,units:[],vls:[],forests:INITIAL_FORESTS,props:INITIAL_PROPS,
    buildings:INITIAL_BUILDINGS.map(b=>({...b,state:b.state || 'intact',hp:b.hp ?? b.maxHp}))};
  renderer.syncState(scenery);
  const query = (key,fallback) => {
    const raw=params.get(key);
    return raw?.trim() && Number.isFinite(Number(raw)) ? Number(raw) : fallback;
  };
  const initial = {x:query('x',0),z:query('z',0),height:query('height',285),yaw:query('yaw',0)};
  const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
  let destroyed = false;
  async function explore({x=0,z=0,height=285,yaw=0}={}) {
    if (![x,z,height,yaw].every(Number.isFinite)) throw new TypeError('Expected numeric camera coordinates');
    renderer.framePosition(x,z,height,yaw % (2*Math.PI));
    // Models may enqueue additional dependencies while the scene is streaming.
    let pending;
    do {
      pending = renderer._gltfPromises.size;
      await Promise.allSettled(renderer._gltfPromises.values());
      await frame();
    } while (!destroyed && !renderer.suspended && (renderer._modelSettles?.length || pending!==renderer._gltfPromises.size));
    await frame();
    return renderer.getCameraFocus();
  }
  function key(e) {
    if (renderer.suspended || e.repeat) return;
    if (e.key==='Escape') location.replace(new URL('?map='+mapId, location.href));
    if (e.key==='Home') { e.preventDefault(); explore(initial); }
  }
  window.addEventListener('keydown',key);
  explore(initial).then(()=>{ if (!destroyed) canvas.dataset.explorer='ready'; });
  return {
    explore, getRenderer:()=>renderer, getState:()=>scenery,
    resize:()=>renderer.resize(),
    setActive(active) {
      renderer.suspended=!active;
      if (active) renderer.resize();
      else renderer._onBlur();
    },
    destroy() {
      destroyed=true;
      window.removeEventListener('keydown',key);
      renderer.dispose();
      root.replaceChildren();
    }
  };
}
