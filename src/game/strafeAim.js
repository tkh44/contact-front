import { airPlan, gunPoint, GUN_PASS } from './airSupport.js';

// Pass headings are stored relative to the faction's default run. Dragging
// in world space keeps the arrow correct on a rotated battlefield and map.
export function dragAxis(side, start, end) {
  const dx=end.x-start.x, dz=end.z-start.z;
  const base=airPlan(side,start.x,start.z,true);
  const angle=Math.atan2(base.dx*dz-base.dz*dx, base.dx*dx+base.dz*dz);
  // The recorded unit remains one 45° keyboard step. Preserve integer
  // axes for old replays while allowing drag input to pick any degree.
  return ((Math.round(angle*180/Math.PI)+360)%360)/45;
}

// Mark the fixed centre and exit even when the map shrinks the lane to a
// handful of pixels. The danger outline continues to use the true footprint.
export function markRun(ctx,plan,project,danger,scale=1) {
  const c=project(plan.x,plan.z);
  const end=gunPoint(plan,GUN_PASS.count-1), tip=project(end.x,end.z);
  const angle=Math.atan2(tip.y-c.y,tip.x-c.x);
  ctx.save();
  ctx.fillStyle=danger?'#ff7460':'#ffca6a';
  ctx.strokeStyle='#131918';
  ctx.lineWidth=1.5*scale;
  ctx.beginPath();
  ctx.arc(c.x,c.y,3.2*scale,0,2*Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.translate(tip.x,tip.y);
  ctx.rotate(angle);
  ctx.scale(scale,scale);
  ctx.lineWidth=1.5;
  ctx.beginPath();
  ctx.moveTo(3,0);
  ctx.lineTo(-8,-6);
  ctx.lineTo(-5,0);
  ctx.lineTo(-8,6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
