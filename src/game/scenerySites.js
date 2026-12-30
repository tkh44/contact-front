import { isAxle, isOrchard, isLaurelGate } from './scenario.js';

// Survey in metres, shared by the simulation and the instanced scenery.
// The lodges, barricades, supply crates and simulated cover stay intact.
export const depots = isLaurelGate ? [] : [-1,1].flatMap(sign=>{
  const yards = isAxle ? (sign===1 ? [[-26,259],[36,226]] : [[-323,251],[331,219]]) :
    isOrchard ? [[145*sign,118],[-147*sign,179]] : [[-22,252],[29,218]];
  return yards.map(([x,z])=>[x,z*sign]);
});
export const parkRails = [
  [-76,-8,-44,-7],[-76,20,-44,19],[-20,-221,15,-210],[60,-200,95,-192]
];
export const parkWalls = [
  [334,-31,334,-10,.94,.77],[334,-4,336,5,.86,.78],[336,5,341,8,.86,.78],
  [341,8,354,8,.86,.78],[365,8,379,8,.91,.81],[392,8,399,6,.81,.76],
  [-95,19,-46,18,1.2,.82],[70,20,128,22,1.2,.82],[12,-177,58,-175,.95,.75]
];

const zones=isLaurelGate ? [...parkRails,...parkWalls].map(([x,z,a,b])=>
  [Math.min(x,a)-3,Math.min(z,b)-3,Math.max(x,a)+3,Math.max(z,b)+3]) :
  depots.map(([x,z])=>[x-6,z-5,x+6,z+5]);

// Only append visible contact marks inside a surveyed zone. Coalesce repeat
// track positions so a vehicle idling against a wall cannot grow the log.
export function crushScenery(state,u) {
  const {x,z}=u;
  for (const zone of zones) {
    if (x<zone[0] || z<zone[1] || x>zone[2] || z>zone[3]) continue;
    const mask=(u.spottedByOrelia?1:0)|(u.spottedBySeveria?2:0);
    if (!mask) return;
    const hits=state.sceneryHits??=[];
    for (let i=hits.length-1;i>=0;i--) {
      const p=hits[i];
      if ((p.mask&mask)===mask && (x-p.x)**2+(z-p.z)**2<.65) return;
    }
    hits.push({x,z,mask,tick:state.tick,radius:2.1});
    return;
  }
}
