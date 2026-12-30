// A checkpoint is an in-memory input history up to the very first tick of
// an arrival. Replay into a new battle. The previous battle stays intact if
// replay is cancelled. Never read or write a production replay or save.
const actions=['align','districtOrder','command','countermarch','longTurn','deploy','restoreWing','answer','confirm','load','dispatch','undo','plan','route','setRally','action','comeHome','rescue'];
export function record(game,seed,entry,start){
  let nested=false;
  const log=[];
  const options=structuredClone(entry);
  for(const name of actions){
    const action=game[name];
    if(!action)continue;
    game[name]=(...args)=>{
      if(nested)return action(...args);
      nested=true;
      try{
        const ok=action(...args);
        if(ok)log.push([game.s.tick,name,structuredClone(args)]);
        return ok;
      }finally{nested=false}
    };
  }
  const checkpoint=(g,key)=>{
    if(g.estate)return key==='yard'?g.regrouped:key==='bell'?g.alarm:key==='recall'?g.recall:0;
    if(g.plain)return key==='dust'?g.commitAt:key==='card'?g.card:0;
    if(g.river)return key==='market'?g.call:0;
    if(g.right)return key==='ward'?g.ward:key==='clear'?g.clearAt:0;
    if(g.passAssault)return key==='arch'?g.breach:key==='train'?g.convoyAt:0;
    if(g.fuel)return key==='approach'?g.approach:0;
    if(g.light)return key==='bend'?g.bendAt:key==='window'?g.window:key==='sign'?g.sign:0;
    return key==='link'?g.linkup:key==='bus'?g.busAt:0;
  };
  game.retry=async(key,pause)=>{
    const stop=checkpoint(game,key);
    if(!stop)throw Error('Checkpoint unavailable');
    const fresh=start(seed,0,structuredClone(options));
    let index=0;
    for(let t=0;t<stop;t++){
      while(log[index]?.[0]===t){
        const [,name,args]=log[index++];
        if(!fresh[name](...args))throw Error('Order could not be replayed');
      }
      fresh.step();
      if(fresh.result)throw Error('Replay ended before the checkpoint');
      if(pause&&t%180===0)await pause(t/stop);
    }
    if(checkpoint(fresh,key)!==stop)throw Error('Column arrived at a different time');
    return fresh;
  };
}
