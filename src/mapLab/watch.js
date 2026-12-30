// The film runs the live exercise. These fixed cue points are checked against
// the signal times in the two seeded battles in watch-check.cjs.
const cuts={
  18:{marks:[0,2095,5100,9737],alarm:7177,end:12575},
  24:{marks:[0,1772,3883,8511],alarm:3883,end:15546}
};
const sceneOf=(n,t)=>cuts[n].marks.findLastIndex(mark=>mark<=t);
function playWheel(g,n){
  if(g.result)return false;
  if(!g.s.tick&&!g.plan('guard'))throw Error('Could not order the withdrawal.');
  if(g.recall===g.s.tick&&!(n===18?g.countermarch(true,true):g.longTurn()))throw Error('Could not signal the return.');
  if(g.followAt===g.s.tick&&!g.countermarch(false))throw Error('Could not signal the second wave.');
  g.step();
  if(g.s.tick%30===0){
    const track=g.track??=new Map();
    for(const u of g.s.units){
      if(!u.alive||u.isConvoy||u.auxiliary)continue;
      const trace=track.get(u.id)||[];
      trace.push([u.x,u.z]);
      if(trace.length>16)trace.shift();
      track.set(u.id,trace);
    }
  }
  return true;
}
async function seekWheel(build,n,tick,yieldFrame){
  if(!Object.hasOwn(cuts,n)||!Number.isInteger(tick)||tick<0||tick>cuts[n].end)throw Error('Unknown frame');
  const fresh=build(2026,n);
  let pauseAt=performance.now()+22;
  while(fresh.s.tick<tick){
    if(!playWheel(fresh,n))throw Error('The column finished early.');
    if(!(fresh.s.tick%20)&&performance.now()>=pauseAt){
      if(!await yieldFrame(fresh.s.tick,tick))return null;
      pauseAt=performance.now()+22;
    }
  }
  return fresh;
}
