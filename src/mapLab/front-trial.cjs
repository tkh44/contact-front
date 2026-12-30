'use strict';
// Open Country orders the same two groups of wings to W and E each time.
// Veyra changes the shape of the final attack only.
const assert=require('node:assert/strict');
const [dir,key='plain',n='1',strength='24',start='2026',subset='point,line,rank']=process.argv.slice(2);
const m=require(require('node:path').resolve(dir,'sim.cjs'))(key);
function test(seed,size,shape){
  const g=m.battle(seed,size),{s}=g,plain=key==='plain';
  const ranks=shape==='line'?1:2;
  function line(groups,v){
    return g.align(g.frontAt({groups,type:'MOVE',ranks},v));
  }
  if(plain&&shape==='screen'){
    const groups=g.wings.flatMap((w,i)=>w.friendly?[i]:[]);
    assert(g.align({groups,a:[-300,65],b:[300,65],type:'MOVE',ranks:1}));
    for(const i of groups){
      const v=g.sites[[0,1,4].includes(i)?'W':'E'];
      assert(g.command(g.inPlay(i).map(u=>u.id),v.x,v.z,'MOVE',true));
    }
  }else if(plain&&shape!=='point'){
    assert(line(size===24?[0,1,4]:[0,1],'W'));
    assert(line([2,3],'E'));
  }else assert(g.plan(plain?'ends':'guard'));
  let signal=null,responded=null;
  const cutoff=plain?440:810;
  while(!g.result&&s.tick<cutoff*30){
    g.step();
    if(!plain&&g.recall&&!signal){
      signal=g.recall;
      responded=shape==='point'?g.countermarch(size===18):line(size===18?[0,4]:[0,5],'A');
    }
  }
  return {seed,size,shape,t:Math.round(s.timeSec),win:g.result==='Victory',first:plain?g.committed:null,
    answered:responded,loss:s.stats.oreliaCasualties,vehicles:s.stats.oreliaArmorLost,
    gap:g.district?.filter(u=>!u.alive).length,stopped:g.veyra?.disabled};
}
for(let i=0;i<Number(n);i++)for(const shape of subset.split(',')){
  console.log(JSON.stringify(test(Number(start)+i,Number(strength),shape)));
}
