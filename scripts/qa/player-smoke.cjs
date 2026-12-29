// Run against a site /play/ URL. All five browsers wait at deployment together.
'use strict';
const assert=require('node:assert/strict');
const {session,settings}=require('./player.cjs');
const base=process.argv[2];
const maps=['orchard','axle','siversk','laurelgate','orchard'];
const sessions=[];

async function phase(task) {
  const results=await Promise.allSettled(maps.map((map,i)=>task(map,i)));
  const errors=results.filter(r=>r.status==='rejected');
  if(errors.length) throw new AggregateError(errors.map(e=>e.reason),'Playtest failed');
}
async function smoke(){
  try {
    await phase(async (map,i)=>{
      const args=[map,'--size',i%2?'1920x1080':'1280x720'];
      if(base) args.push('--base',base);
      const s=sessions[i]=await session(settings(args));
      await s.run('click #place-battle');
      await s.run('expect start battle');
    });
    await phase(async(map,i)=>{
      const {run,errors}=sessions[i];
      const dest=i%2?'1110 510':'740 340';
      for(const line of ['click #btn-start-battle-now','wait 800','click #btn-hud-pause',
        'expect paused','squad 1','wait 500','right '+dest,'expect 1 planned','shot',
        'key Space','wait 400']) await run(line);
      const {text}=await run('look');
      const image=await run('shot');
      console.log(map,i,image,text.slice(0,280));
      assert.doesNotMatch(text,/PAUSED|1 planned/i);
      assert.match(text,/01 \| [^|]+ \| MOVE\b/i);
      assert.deepEqual(errors,[]);
    });
  } finally {await Promise.all(sessions.map(s=>s.close()));}
}
smoke().catch(e=>{console.error(e);process.exitCode=1;});
