import {BattleRenderer} from '../game/battleRenderer.js';
import {addLandmarks} from './landmarks3D.js';
import {mapId} from './scenario.js';

class CampaignRenderer extends BattleRenderer {
  // The campaign owns gestures and issue/undo. Avoid a second input stack.
  _bindInputEvents(){}
  _renderHudOverlay(){}
  _fitSiverskCamera(){}
  _cameraPitch(height){
    return Math.min(83,47+height*.08)*Math.PI/180;
  }
  _updateCameraTransform(){
    super._updateCameraTransform();
    if(this.span){
      const c=this.orthoCamera;
      c.top=this.span/2;c.bottom=-c.top;
      c.right=c.top*this._viewW/this._viewH;c.left=-c.right;
      c.updateProjectionMatrix();
    }
  }
  frame(x,z,scale,sign,width,height){
    if(this._viewW!==width||this._viewH!==height)this.resize();
    this.span=height/scale;
    this.framePosition(x,z,Math.min(720,Math.max(34,this.span*1.49)),sign===1?0:Math.PI);
  }
  point(x,z){
    const v=this.worldToScreen(x,this._surfaceY(x,z),z);
    return [v.x,v.y];
  }
  world(x,y){
    const v=this._ndcToWorld(x/this._viewW*2-1,1-y/this._viewH*2);
    return v?[v.x,v.z]:[this.camTarget.x,this.camTarget.z];
  }
}
export function mount(canvas,game){
  const light=({dusk:'night',right:'dawn',gate:'dusk',light:'dawn',last:'dawn'})[mapId]||'original';
  const r=new CampaignRenderer(canvas,{},{hud:document.createElement('canvas'),conditions:{light}});
  if(!r.isWebGL){
    r.dispose();
    throw Error('WebGL2 is required for Two Bells.');
  }
  r.hudCanvas.hidden=true;
  r.vlsGroup.visible=false;
  r.activeCamera=r.orthoCamera;
  r.orthoCamera.far=3200;
  r.orthoCamera.near=.5;
  r.timeScale=0;
  r.updateLandmarks=addLandmarks(r,game,mapId);
  return r;
}
