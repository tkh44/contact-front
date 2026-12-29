import { friendlyBlastRisk } from './blastRisk.js';
import { clampToMap } from './mapData.js';
import { isLaurelGate } from './scenario.js';

export const GUN_PASS = {count:13, stepTicks:3, radius:6, scatter:1.6, length:48};

// The order records heading in eighth-turns, independent of camera orientation.
// Keep the entire line on the map rather than piling rounds onto an edge.
export function airPlan(side,x,z,strafe=false,turn=0) {
  // Preserve integer R steps, quantize drawn headings to a single degree.
  const axis=Number.isFinite(turn) ? (Math.round((turn%8)*45)+360)%360/45 : 0;
  const a=(isLaurelGate?0:-Math.PI/2)+(side==='orelia'?0:Math.PI)+axis*Math.PI/4+(strafe?0:.54);
  const dx=Math.cos(a),dz=Math.sin(a);
  const point=clampToMap(x,z,strafe ? GUN_PASS.length/2+8 : 8);
  return {...point,dx,dz,flight:strafe?'strafe':'jet',axis};
}

export function gunPoint(plan,index) {
  const d=GUN_PASS.length*(index/(GUN_PASS.count-1)-.5);
  return {x:plan.x+d*plan.dx,z:plan.z+d*plan.dz};
}

// Both the tactical map and the ground reticle use the same projected
// capsule and exact per-impact warning as the simulation.
export function drawRun(ctx,state,side,plan,project) {
  const {dx,dz}=plan;
  const reach=GUN_PASS.radius+GUN_PASS.scatter;
  const a=gunPoint(plan,0),b=gunPoint(plan,GUN_PASS.count-1);
  let danger=false;
  for(let i=0;i<GUN_PASS.count && !danger;i++){
    const p=gunPoint(plan,i);
    danger=friendlyBlastRisk(state,side,p.x,p.z,reach);
  }
  const color=danger?'#ff7460':'#ffca6a';
  const at=(p,s,t)=>project(p.x+s*dx-t*dz,p.z+s*dz+t*dx);
  ctx.save();
  ctx.beginPath();
  for(const end of [b,a]) for(let i=0;i<=16;i++){
    const angle=Math.PI*((end===b?-.5:.5)+i/16);
    const q=at(end,Math.cos(angle)*reach,Math.sin(angle)*reach);
    if(end===b && !i) ctx.moveTo(q.x,q.y);
    else ctx.lineTo(q.x,q.y);
  }
  ctx.closePath();
  ctx.fillStyle=color+'38';
  ctx.fill();
  ctx.lineWidth=2;
  ctx.strokeStyle=color;
  ctx.stroke();
  ctx.beginPath();
  const p=at(a,0,0),q=at(b,0,0);
  ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);
  for(const t of [-3,3]){
    const wing=at(b,-6,t);
    ctx.moveTo(q.x,q.y);ctx.lineTo(wing.x,wing.y);
  }
  ctx.stroke();
  ctx.restore();
  return danger;
}

// Both aircraft share one reticle. Hand it to the wingman as soon as the
// last impact of the first pass lands, even while that aircraft is visible.
export function showStrike(state,run) {
  return run.shellsLeft!==0 && (!run.leadId ||
    !state.pendingStrikes.some(s=>s.id===run.leadId && s.shellsLeft>0));
}

export function passLabel(state,run) {
  if (run.pass) return 'Strafe '+run.pass+'/2';
  return state.battlefieldVersion>=4 ? 'Strafe ×2' : 'Strafe';
}
