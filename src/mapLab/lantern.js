// A stand-alone practice starts with a real day shift. These two orders
// are exactly the ones a player gives at the brake house. Keep this page's
// chapter log entirely out of it.
function workDay(load,wedged=true,seed=2026){
  const a=load('shift').battle(seed);
  const send=(i,k)=>{
    const v=a.sites[k];
    if(!a.command(a.wings[i].ids,v.x,v.z))throw Error('Bell Yard day order rejected');
  };
  send(1,'L');if(wedged)send(2,'P');
  while(!a.result&&a.s.tick<5400){
    if(a.manual&&(!wedged||a.latch)){a.action();break}
    a.step();
  }
  if(!a.receipt||a.latch!==wedged)throw Error('Bell Yard day release failed');
  return {receipt:a.receipt,tick:a.sent};
}

// These calls go through the same command queue as a move followed by
// Add waypoint. No direct placement, damage, detection or roll changes.
function pairRoad(g,i,path){
  if(g.result||!g.night||!g.inPlay(i).length)return false;
  const n=g.orders.length;
  for(const [j,k] of [...path].entries()){
    const v=g.sites[k];
    if(!g.command(g.wings[i].ids,v.x,v.z,'MOVE',j>0)){
      while(g.orders.length>n&&g.undo()){}
      return false;
    }
  }
  return true;
}
function firstPair(g,seconds){
  if(!g.latch||g.s.tick||g.orders.length||!Number.isInteger(seconds)||seconds<1||seconds>36)return false;
  if(!pairRoad(g,2,'S'))return false;
  g.whistle=seconds*30;
  return true;
}
function stopAtMark(g){
  if(!g.night||g.result||!g.whistle||g.whistle!==g.s.tick)return false;
  delete g.whistle;
  g.atWhistle=true;
  return true;
}
function others(g){
  if(!g.atWhistle||!g.latch)return false;
  let n=0;
  for(const i of [0,1])if(pairRoad(g,i,'PS'))n++;
  delete g.atWhistle;
  return n>0;
}
function drain(g){
  if(g.s.tick||g.orders.length)return false;
  let queued=false;
  for(const i of [0,1,2])if(pairRoad(g,i,'WTS'))queued=true;
  return queued;
}
