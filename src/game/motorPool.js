// Unloaded vehicles beside existing supply dumps, never simulation props.
// Leave paths from the road to the ammunition stacks open on either side.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fuelTruck } from './axleModels.js';

const parking = {
  orchard: [-129.3,153,-.13],  // West Granary
  axle: [-18.7,249.5,.17],     // South Farm
  siversk: [36,222,-.19],      // south checkpoint
  laurelgate: [351.5,-3,3.06]  // Park HQ
};

export function parkLorry(mapId, elevation) {
  const [x,z,yaw]=parking[mapId];
  // Fixed wheels share the body's vertex paint and cost no extra draws.
  const {truck,wheels}=fuelTruck(0,'parked');
  const body=truck.children[0];
  const parts=[body.geometry,...wheels.map(w=>w.geometry.clone().translate(...w.position))];
  body.geometry=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  wheels[0].geometry.dispose();
  wheels[0].material.dispose();
  truck.remove(...wheels);
  const dx=Math.sin(yaw), dz=Math.cos(yaw);
  const height=(side,forward)=>elevation(x+dx*forward+dz*side,z+dz*forward-dx*side);
  const front=height(0,2.76), rear=height(0,-2.83);
  truck.rotation.set(-Math.atan2(front-rear,5.59),yaw,Math.atan2(height(1,0)-height(-1,0),2),'YXZ');
  truck.position.set(x,(front+rear)*.5-.025,z);
  return truck;
}
