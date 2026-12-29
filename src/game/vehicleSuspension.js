// Local +Z is forward. Coordinates in authored metres, before GLB
// normalization and tactical zoom. Tracks stay rigid across their rollers.
export const footprints = {
  btr: { half:1.26, axles:[2.42,1.12,-.58,-1.88] },
  cavalry: { half:1.015, axles:[1.56,-1.56] },
  fuel_truck: { half:1.058, axles:[-2.83,-1.41,2.76] },
  tank: { half:1.49, axles:[2.15,0,-2.05] },
  ifv: { half:1.34, axles:[2.08,0,-2.06] }
};

const limit = (n,max) => Math.max(-max,Math.min(max,n));

// Least-squares plane through the contact patches in hull coordinates.
// Clamp at cliff edges so a tire over a drop cannot flip the entire hull.
// Travel is positional, with no clock or integrator to drift during a pause.
export function seatVehicle(view, rec, cache, scale) {
  const {x,y,z}=rec.root.position;
  const yaw=rec.visualHullYaw;
  const rig=rec.rig;
  const {half,axles}=footprints[rig?.type ?? rec.modelKey] ?? footprints.tank;
  const s=scale*(rig?.model.scale.x ?? 1);
  const sin=Math.sin(yaw), cos=Math.cos(yaw);
  const h=cache.contacts ??= new Float64Array(8);
  const count=2*axles.length;
  let sum=0, side=0, moment=0, length=0, square=0;
  for(let i=0;i<count;i++){
    const sign=i<axles.length ? -1 : 1;
    const right=half*sign*s, forward=axles[i%axles.length]*s;
    const sample=view._surfaceY(x+right*cos+forward*sin,z-right*sin+forward*cos);
    h[i]=limit((sample-y)/s,.84);
    sum+=h[i];
    side+=sign*h[i];
    moment+=h[i]*forward;
    length+=forward;
    square+=forward*forward;
  }
  const rise=limit(s*(moment-sum*length/count)/(square-length*length/count),.26);
  const cross=limit(side/(count*half),.26);
  const lift=limit((sum-rise*length/s)/count,.33);
  cache.pitch=-Math.atan(rise);
  cache.roll=Math.atan(cross*Math.cos(cache.pitch));
  cache.lift=rec.bodyGroup.position.y=lift*s;
  if (!rig?.compression && !rig?.wheels) return;
  for(let i=0;i<count;i++){
    const residual=h[i]-lift-rise*axles[i%axles.length]-cross*(i<axles.length?-half:half);
    const offset=limit(residual,.125);
    if (rig.wheels) rig.wheels[i].position.y=.593+offset;
    else rig.compression.value[i]=offset;
  }
}
