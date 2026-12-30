import * as THREE from 'three';
import { BattleRenderer } from './battleRenderer.js';
import { mapId } from './scenario.js';
import { sceneDelta } from './liveSimulation.js';
import { connectInput, deliverCallback } from './sceneInput.js';

function layer(host,name,zIndex) {
  const canvas = document.createElement('canvas');
  canvas.className = name;
  canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',
    display:'block',pointerEvents:'none',zIndex});
  host.appendChild(canvas);
  return canvas;
}

function viewport(canvas) {
  const {left,top,width,height,right,bottom} = canvas.getBoundingClientRect();
  return {width,height,dpr:window.devicePixelRatio,rect:{left,top,width,height,right,bottom}};
}

// An independent input surface survives worker crashes and WebGL acquisition
// failures. Only disposable siblings are transferred to the dedicated thread.
class SceneClient {
  constructor(canvas,callbacks,options) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.options = options;
    this.props = {};
    this.pending = new Map();
    this.queryId = 0;
    this.camHeight = 96;
    this.camYaw = 0;
    this.camTarget = new THREE.Vector3();
    this._ndc = new THREE.Vector2();
    this._groundPlane = new THREE.Plane(new THREE.Vector3(0,1,0));
    this._raycaster = new THREE.Raycaster();
    this.isWebGL = true;
    this.listeners = new Set();
    this.progress = {ready:false,heroTotal:0,tier0Total:0};
    const ready = new Promise(resolve=>this.resolveAssets=resolve);
    this.assets = {
      subscribe:fn=>{this.listeners.add(fn);return ()=>this.listeners.delete(fn);},
      getProgress:()=>this.progress, whenTier0Ready:()=>ready
    };
  }

  start() {
    const url = new URL(__SCENE_WORKER_URL__,location.href);
    url.searchParams.set('map',mapId);
    const quality = new URLSearchParams(location.search).get('quality');
    if (quality) url.searchParams.set('quality',quality);
    const worker = this.worker = new Worker(url,{type:'module',name:'scene-'+mapId});
    const fail = e=>{
      e.preventDefault();
      this.fallback(e.message || 'Worker message error');
    };
    worker.addEventListener('error',fail);
    worker.addEventListener('messageerror',fail);
    worker.onmessage = ({data})=>this.receive(data);
    this.surface = layer(this.canvas.parentElement,'battle-scene-canvas','1');
    this.hudCanvas = layer(this.canvas.parentElement,'battle-hud-overlay-canvas','2');
    if (this.options.spectator) this.hudCanvas.style.visibility = 'hidden';
    const canvas = this.surface.transferControlToOffscreen();
    const hud = this.hudCanvas.transferControlToOffscreen();
    this.timeout = setTimeout(()=>this.fallback('Scene initialization timed out'),20000);
    worker.postMessage({type:'init',options:this.options,canvas,hud,href:location.href,
      reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,
      baseURI:document.baseURI,...viewport(this.canvas)},[canvas,hud]);
    if (!this.options.spectator)
      this.disconnect = connectInput(this.canvas,this.callbacks,m=>this.send(m),this);
    this.observer = new ResizeObserver(()=>this.resize());
    this.observer.observe(this.canvas.parentElement);
    this.onResize = ()=>this.resize();
    window.addEventListener('resize',this.onResize);
    this.resize();
  }

  send(message) {
    try { this.worker?.postMessage(message); }
    catch (error) { this.fallback(error.message); }
  }

  receive(data) {
    if (!this.worker) return;
    switch (data.type) {
      case 'started': clearTimeout(this.timeout); break;
      case 'frame': this.callbacks.onFrame(data.now-performance.timeOrigin,data.draw); break;
      case 'callback': deliverCallback(this,data); break;
      case 'reply':
        this.pending.get(data.id)?.resolve(data.value);
        this.pending.delete(data.id);
        break;
      case 'progress':
        this.progress = data.progress;
        for (const fn of this.listeners) fn(this.progress);
        if (this.progress.ready) this.resolveAssets(this.progress);
        break;
      case 'view': {
        const {focus,ortho} = data;
        this.camTarget.set(focus.x,focus.y,focus.z);
        this.camHeight = focus.height;
        this.camYaw = focus.yaw;
        this.renderStyle = focus.renderStyle;
        this.props.followId = data.followId;
        this.props.supportAim = data.aim;
        if (!this.activeCamera || !!this.activeCamera.isOrthographicCamera!==ortho)
          this.activeCamera = ortho ? new THREE.OrthographicCamera() : new THREE.PerspectiveCamera();
        this.activeCamera.matrixWorld.fromArray(data.world);
        this.activeCamera.projectionMatrixInverse.fromArray(data.inverse);
        break;
      }
    }
  }

  release() {
    clearTimeout(this.timeout);
    this.observer?.disconnect();
    if (this.onResize) window.removeEventListener('resize',this.onResize);
    this.disconnect?.();
    this.worker?.terminate();
    this.worker = null;
    this.surface?.remove();
    this.hudCanvas?.remove();
  }

  fallback(reason) {
    if (this.local || this.disposed) return;
    console.warn('Battle scene returning to the main thread:',reason);
    this.release();
    const r = this.local = new BattleRenderer(this.canvas,this.callbacks,this.options);
    this.isWebGL = r.isWebGL;
    this.hudCanvas = r.hudCanvas;
    this.surface = this.canvas;
    this.progress = {...this.progress,ready:true,timedOut:true};
    for (const fn of this.listeners) fn(this.progress);
    this.resolveAssets(this.progress);
    if (this.renderStyle) r.setRenderStyle(this.renderStyle);
    if (this.state) r.syncState(this.state,this.opts);
    if (this.cutawayAll!==undefined) r.setCutawayAll(this.cutawayAll);
    if (this.selection) r.setSelectedUnits(this.selection);
    r.framePosition(this.camTarget.x,this.camTarget.z,this._camHeight,this._camYaw);
    if (this.inMenu) r.setMenu(true,this.liveCamera);
    if (this.targetingMode) r.setTargetingMode(this.targetingMode);
    Object.assign(r,this.props);
    for (const {resolve,method} of this.pending.values()) resolve(r[method]());
    this.pending.clear();
  }

  dispose() {
    this.disposed = true;
    this.release();
    this.local?.dispose();
    for (const {resolve} of this.pending.values()) resolve();
    this.pending.clear();
  }

  query(method) {
    if (this.local) return this.local[method]();
    return new Promise(resolve=>{
      const id = ++this.queryId;
      this.pending.set(id,{resolve,method});
      this.send({type:'query',method,id});
    });
  }

  whenReady() { return this.query('whenReady'); }
  getDiagnostics() { return this.query('getDiagnostics'); }
  getAssetLoader() { return this.local?.getAssetLoader() || this.assets; }

  resize() {
    if (this.local) return this.local.resize();
    const size = viewport(this.canvas);
    this._viewW = Math.max(320,size.width);
    this._viewH = Math.max(240,size.height);
    this.send({type:'resize',...size});
  }

  syncState(state,opts={}) {
    if (this.local) return this.local.syncState(state,opts);
    const replace = state!==this.state || !!opts.isSeek;
    // Structured clone cannot preserve an identity check against the last
    // replay state in a *previous* message. Reconnect it at the endpoint.
    if (opts.takeoverFrom) opts = {...opts,takeoverFrom:opts.takeoverFrom===this.state};
    const delta = !replace && this.wasBattle && sceneDelta(state,this.tick);
    this.tick = state.tick;
    this.wasBattle = state.phase==='battle';
    this.state = state;
    this.opts = opts;
    if (opts.selectedUnitIds) this.selection = opts.selectedUnitIds;
    this.send(delta ? {type:'state',delta,opts} : {type:'state',state,replace,opts});
  }

  call(method,...args) {
    if (this.local) return this.local[method](...args);
    this.send({type:'call',method,args});
  }

  framePosition(x,z,height,yaw) {
    this.camTarget.set(x,this._surfaceY(x,z),z);
    this.camHeight = height;
    this.camYaw = yaw;
    this.call('framePosition',x,z,height,yaw);
  }

  getCameraFocus() {
    return this.local ? this.local.getCameraFocus() : BattleRenderer.prototype.getCameraFocus.call(this);
  }
  viewFootprint() {
    if (this.local) return this.local.viewFootprint();
    return this.activeCamera ? BattleRenderer.prototype.viewFootprint.call(this) : [];
  }
  screenToWorld(x,y) {
    if (this.local) return this.local.screenToWorld(x,y);
    return this.activeCamera ? BattleRenderer.prototype.screenToWorld.call(this,x,y) : null;
  }
  setCutawayAll(flag) { this.cutawayAll=flag; this.call('setCutawayAll',flag); }
  setMenu(open,live=false) {
    this.inMenu = open;
    this.liveCamera = live;
    this.hudCanvas.style.visibility = open ? 'hidden' : 'visible';
    this.call('setMenu',open,live);
  }
  setConditions(settings) {
    this.options.conditions=settings;
    this.call('setConditions',settings);
  }
  setRenderStyle(style) {
    this.renderStyle = style;
    this.surface.style.imageRendering = style==='cc2' ? 'pixelated' : 'auto';
    this.call('setRenderStyle',style);
  }
  setSelectedUnits(ids) { this.selection=ids; this.call('setSelectedUnits',ids); }
  setTargetingMode(mode) {
    this.targetingMode = mode;
    this.canvas.style.cursor = mode ? 'crosshair' : 'default';
    this.call('setTargetingMode',mode);
  }
  cancelGesture() { return this.local ? this.local.cancelGesture() : !!this.disconnect?.cancelGesture(); }
}

for (const name of ['camHeight','camYaw','_viewW','_viewH']) {
  Object.defineProperty(SceneClient.prototype,name,{
    get() { return this.local ? this.local[name] : this['_'+name]; },
    set(value) { this['_'+name] = value; }
  });
}
for (const name of ['_surfaceY','_ndcToWorld']) SceneClient.prototype[name] = BattleRenderer.prototype[name];
for (const method of ['focusWorldPos','setTransportHover','setDeployPreview',
  'consumeEvents','notifyBattleStart','acknowledgeOrder','_onBlur']) {
  SceneClient.prototype[method] = function(...args) { return this.call(method,...args); };
}
for (const key of ['followId','screenSuggestion','rosterHoverId','plannedOrders','_orderMark',
  'supportAim','airAxis','timeScale','hudObstacles','supportOrders','compactLabels','quietLabels',
  'strafeAnchor','_redraw','suspended']) {
  Object.defineProperty(SceneClient.prototype,key,{
    get() { return (this.local || this.props)[key]; },
    set(value) {
      if (this.local) { this.local[key]=value; return; }
      if (key!=='_redraw' && typeof value!=='object' && this.props[key]===value) return;
      this.props[key]=value;
      // Controller fills obstacle rectangles immediately after assigning [].
      const flush = ()=>this.send({type:'props',props:{[key]:this.props[key]}});
      if (key==='hudObstacles') queueMicrotask(flush);
      else flush();
    }
  });
}

export function createScene(canvas,callbacks,options={}) {
  if (typeof __SCENE_WORKER_URL__!=='string' || typeof Worker==='undefined' ||
      !canvas.transferControlToOffscreen || typeof ResizeObserver==='undefined' ||
      location.protocol==='file:' || new URLSearchParams(location.search).get('renderWorker')==='0')
    return new BattleRenderer(canvas,callbacks,options);
  const client = new SceneClient(canvas,callbacks,options);
  try { client.start(); return client; }
  catch (error) {
    client.dispose();
    console.warn('Scene worker unavailable',error);
    return new BattleRenderer(canvas,callbacks,options);
  }
}
