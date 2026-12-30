import { viewConditions } from './atmosphereControls.js';
import { bindTouchCamera } from './touchCamera.js';
import { BattleRenderer } from './battleRenderer.js';
import { mapId, mapName } from './scenario.js';
import { INITIAL_BUILDINGS, INITIAL_FORESTS, INITIAL_PROPS } from './mapData.js';

// The explorer owns a camera and a static world. No commander, battle clock,
// checkpoint, preview patrol or tactical input controller is created.
export function openExplorer(root, params) {
  root.dataset.gameScreen='field';
  const hosted=!!document.querySelector('base[href="/"]');
  root.innerHTML = `<div class="game-shell">
    <div class="game-canvas-host"><canvas id="game-battle-canvas" tabindex="0"></canvas></div>
    <a class="explore-return" href="${hosted ? '/guide/#'+mapId : '?map='+mapId}">${hosted ? 'Missions' : 'Briefing'}</a>
    <nav class="explore-actions" aria-label="Map controls" hidden>
      <div class="explore-maps" hidden>
        ${Object.entries({orchard:'Orchard Vale',axle:'Broken Axle',siversk:'Siversk Crossing',laurelgate:'Laurel Gate'})
          .map(([id,name])=>`<a href="${new URL('?map='+id+'&explore=1',location.href).href}" ${id===mapId?'aria-current="page"':''}>${name}</a>`).join('')}
      </div>
      <div class="explore-buttons">
        <button type="button" data-maps aria-expanded="false">Maps</button>
        <button type="button" data-reset>Reset</button>
        <button type="button" data-copy aria-live="polite">Copy view</button>
        <button type="button" data-exit>Briefing</button>
      </div>
    </nav>
  </div>`;
  const canvas = root.querySelector('canvas');
  canvas.setAttribute('aria-label', mapName+' · Drag to pan, right-drag to rotate, scroll to zoom. Pinch to zoom, twist to rotate. Tap for controls. Escape returns to briefing.');
  canvas.style.cssText = 'touch-action:none;outline:none;cursor:grab';
  const controls=root.querySelector('.explore-actions');
  const maps=controls.querySelector('.explore-maps');
  const toggle=controls.querySelector('[data-maps]');
  const copy=controls.querySelector('[data-copy]');
  let hideTimer;
  function hide() {
    clearTimeout(hideTimer);
    panel.open=false;
    controls.hidden=true;
    maps.hidden=true;
    toggle.setAttribute('aria-expanded','false');
    copy.textContent='Copy view';
  }
  function leave() {
    location.replace(sky.share(new URL('?map='+mapId, location.href)));
  }
  const sky=viewConditions(params);
  const renderer = new BattleRenderer(canvas, {}, {explore:true,conditions:sky.settings});
  const panel=sky.mount(root.querySelector('.game-shell'),()=>renderer,maps.querySelectorAll('a'));
  panel.addEventListener('toggle',()=>{
    if (controls.hidden) return;
    clearTimeout(hideTimer);
    if (panel.open) {
      maps.hidden=true;
      toggle.setAttribute('aria-expanded','false');
    } else if (maps.hidden) hideTimer=setTimeout(hide,5000);
  });
  canvas.addEventListener('pointerdown',()=>{panel.open=false;});
  const touch=bindTouchCamera(canvas, renderer, ()=>{
    if (!controls.hidden) return hide();
    controls.hidden=false;
    hideTimer=setTimeout(hide,5000);
  },hide);
  toggle.onclick=()=>{
    clearTimeout(hideTimer);
    maps.hidden=!maps.hidden;
    toggle.setAttribute('aria-expanded',String(!maps.hidden));
    if (maps.hidden) hideTimer=setTimeout(hide,5000);
  };
  copy.onclick=async()=>{
    clearTimeout(hideTimer);
    const camera=renderer.getCameraFocus();
    const url=sky.share(new URL('?map='+mapId+'&explore=1',location.href));
    for (const k of ['x','z','height','yaw']) url.searchParams.set(k,camera[k].toFixed(4));
    try {
      await navigator.clipboard.writeText(url.href);
      copy.textContent='Copied';
    } catch {
      window.prompt('Copy this map view',url.href);
    }
    hideTimer=setTimeout(hide,2000);
  };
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
  controls.querySelector('[data-exit]').onclick=leave;
  controls.querySelector('[data-reset]').onclick=()=>{ hide(); explore(initial); };
  function key(e) {
    if (renderer.suspended || e.repeat) return;
    if (e.key==='Escape') {
      if (panel.open) { panel.open=false; return; }
      leave();
    }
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
      else { touch.reset(); hide(); renderer._onBlur(); }
    },
    destroy() {
      destroyed=true;
      hide();
      window.removeEventListener('keydown',key);
      touch.dispose();
      renderer.dispose();
      root.replaceChildren();
    }
  };
}
