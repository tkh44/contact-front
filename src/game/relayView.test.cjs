const test = require('node:test');
const assert = require('node:assert/strict');
require('./runSimCli.js');
const { createGameState, stepGameState, SIM_TICK_RATE } = require('./simCore.js');
const { getElevationAt } = require('./mapData.js');
const { drawFireLanes } = require('./fieldMap.js');

function range(observer) {
  const s = createGameState({autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_'+observer],severiaLoadout:['sga_rifle']});
  const [gun, spotter, target] = s.units;
  for (const [unit,x,z] of [[gun,0,190],[spotter,30,154],[target,0,115]]) {
    Object.assign(unit,{x,z,y:getElevationAt(x,z),holdFire:true});
  }
  s.smokes.push({id:'screen',x:0,z:152,radius:10,maxRadius:10,density:1,ttl:750,maxTtl:750});
  stepGameState(s);
  const ctx = new Proxy({}, {get:()=>()=>{}});
  function draw(aim, pending=[], units=[gun]) {
    const tags = [];
    drawFireLanes(ctx,s,units,pending,aim,(x,z)=>({x,y:z,visible:true}),
      (p,label)=>tags.push({x:p.x,z:p.y,label}),gun.faction);
    return tags;
  }
  return {s,gun,spotter,target,draw};
}

test('both fire maps label assisted aim, planning and countdown on the original firing point', () => {
  for (const [observer,name] of [['command','DRONE'],['recon','RECON']]) {
    const {s,gun,target,draw} = range(observer);
    const cmd={cmd:'ORDER_UNITS',faction:gun.faction,orderType:'FIRE',unitIds:[gun.id],
      targetUnitId:target.id,x:target.x,z:target.z};
    const label=name+' · SUPPRESS ONLY · 4 s';
    assert.equal(draw(target)[0].label,label+' · 75 m');
    assert.equal(draw(null,[cmd])[0].label,'PLANNED · '+label);
    stepGameState(s,[cmd]);
    target.x+=20;
    target.spottedByOrelia=false;
    assert.deepEqual(draw(null),[{x:cmd.x,z:cmd.z,label}]);
    s.tick+=2*SIM_TICK_RATE;
    assert.equal(draw(null)[0].label,name+' · SUPPRESS ONLY · 2 s');
    s.tick=gun.fireOrder.untilTick+1;
    assert.deepEqual(draw(null),[]);
  }
});

test('smoke assistance does not promise damage or mask a blocked shot', () => {
  const {s,gun,spotter,target,draw} = range('recon');
  for (const group of [[gun,spotter],[spotter,gun]]) {
    assert.equal(draw(target,[],group)[0].label,'1 DIRECT · 1 SUPPRESS ONLY');
  }
  const ground = {x:target.x,z:target.z};
  assert.match(draw(ground).at(-1).label,/BLOCKED/);
  spotter.x=90;
  assert.match(draw(target).at(-1).label,/BLOCKED/);
  s.smokes.length=0;
  assert.match(draw(target)[0].label,/FOCUS FIRE/);
  assert.match(draw(ground)[0].label,/AREA FIRE.*12 s/);
});
