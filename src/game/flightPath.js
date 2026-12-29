export const GUN_PASS = {count:13, stepTicks:3, radius:6, scatter:1.6, length:48, spacingSeconds:2.6};

// Local +Z follows the attack axis. Both the camera and the audio listener
// see the same turn. Keep the gun platform steady until the last tracer.
export function flightPath(hog,t) {
  const speed=hog ? 72 : 130;
  const z=(t+(hog ? -1.35 : .1))*speed;
  const turn=Math.max(0,t-(hog?1.2:-.14));
  const rate=hog ? .19 : .16;
  const yaw=-rate*turn;
  return {x:-.5*speed*rate*turn*turn,z,yaw:Math.atan(yaw),vx:speed*yaw,speed};
}
