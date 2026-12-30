// The runs are surveyed in metres. One damage record per bay keeps rewinds
// deterministic without recording a physics body for each slat.
import { crushScenery } from './scenerySites.js';
import { mapId } from './scenario.js';

const paddocks={
  siversk:[[-34,179,15],[33,249,14],[-57,251,9],[53,174,13],[-122,190,15]],
  axle:[[-32,114,14],[38,178,10],[133,74,8],[-159,111,15],[215,66,11]],
  orchard:[[-49,11,14],[58,12,15],[-99,119,19],[131,32,10],[-197,58,23],[162,175,8]]
};
export const BAY=2.65;
export const fenceRuns=[-1,1].flatMap(sign=>(paddocks[mapId]||[]).map(([x,start,count],i)=>({
  x,start,count,sign,base:(sign>0?256:0)+32*i
})));

function breakRails(state,x,z,radius,visible) {
  for (const row of fenceRuns) {
    const dx=x-row.x;
    if (Math.abs(dx)>radius) continue;
    const along=z*row.sign-row.start;
    if (along < -radius || along>(row.count-1)*BAY+radius) continue;
    const reach=Math.sqrt(radius*radius-dx*dx);
    const stop=Math.min(row.count-1,Math.floor((along+reach)/BAY));
    for (let i=Math.max(0,Math.floor((along-reach)/BAY));i<=stop;i++) {
      // A hidden vehicle cannot disclose its path through the fog of war.
      const breaks=state.brokenRails??={orelia:{},severia:{}};
      if (!visible || visible.spottedByOrelia) breaks.orelia[row.base+i]??=state.tick;
      if (!visible || visible.spottedBySeveria) breaks.severia[row.base+i]??=state.tick;
    }
  }
}

export function updateFences(state) {

  for (const ev of state.events) {
    if (ev.type!=='EXPLOSION' || !(ev.radius>0)) continue;
    const radius=Math.min(10,ev.radius*.68);
    breakRails(state,ev.x,ev.z,radius);
    if (radius>=1.4) (state.sceneryHits??=[]).push({x:ev.x,z:ev.z,radius,mask:3,tick:state.tick});
  }
  // At maximum speed the vehicle still travels less than its width in 3 ticks.
  if (state.tick%3) return;
  for (const u of state.units) if (u.alive && u.isVehicle && u.speed>.2) {
    breakRails(state,u.x,u.z,1.85,u);
    crushScenery(state,u);
  }
}
