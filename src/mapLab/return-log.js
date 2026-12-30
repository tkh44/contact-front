// A checkpoint is an in-memory input history up to the very first tick of
// an arrival. Replay into a new battle. The previous battle stays intact if
// replay is cancelled. Never read or write a production replay or save.
const actions=['command','undo','plan','route','setRally','action','comeHome','rescue'];
export function record(game,seed,entry,start){
  let nested=false;
  const log=[];
  const options=structuredClone(entry);
  for(const name of actions){
    const action=game[name];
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
  game.retry=async(key,pause)=>{
    const stop=key==='link'?game.linkup:key==='bus'?game.busAt:0;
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
    if((key==='link'?fresh.linkup:fresh.busAt)!==stop)throw Error('Column arrived at a different time');
    return fresh;
  };
}
