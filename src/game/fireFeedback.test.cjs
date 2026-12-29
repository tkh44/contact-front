const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,SIM_TICK_RATE,computeStateHash}=require('./simCore.js');
const {drawFireLanes}=require('./fieldMap.js');

function fixture(type) {
  const s=createGameState({seed:2026,autoStartBattle:true,oreliaLoadout:[type]});
  const u=Object.assign(s.units[0],{x:0,z:200});
  const labels=[];
  function aim(z) {
    labels.length=0;
    const before=computeStateHash(s);
    drawFireLanes(new Proxy({},{get:()=>()=>{}}),s,[u],[],{x:0,z},(x,z)=>({x,y:z,visible:true}),
      (p,text)=>labels.push(text),u.faction);
    assert.equal(before,computeStateHash(s));
    return labels.at(-1);
  }
  return {s,u,aim};
}

test('manual fire explains the first obstruction, the distance deficit and depleted ammo',()=>{
  const {s,u,aim}=fixture('otf_rifle');
  assert.match(aim(-140),/OUT OF RANGE · \d+ m SHORT/);
  s.smokes=[{x:0,z:145,density:1,radius:12}];
  assert.match(aim(100),/SMOKE · BLOCKED/);
  s.buildings.push({x:0,z:179,width:15,depth:10,height:12,yaw:0,id:'wall'});
  assert.match(aim(100),/BUILDING · BLOCKED/);
  u.ammo=0;
  assert.match(aim(100),/OUT OF AMMO/);
});

test('a mortar can accept a shot while setting up or reloading, but not inside minimum range',()=>{
  const {s,u,aim}=fixture('otf_mortar_light');
  s.smokes=[{x:0,z:145,density:1,radius:12}];
  u.setupTicks=SIM_TICK_RATE*2;
  assert.match(aim(100),/HE ×2.*SETUP 2s/);
  assert.match(aim(170),/TOO CLOSE · BACK UP 15 m/);
  u.setupTicks=0;
  u.reloadTicks=SIM_TICK_RATE+1;
  assert.match(aim(100),/RELOAD 2s/);
  u.moraleState='Pinned';
  assert.match(aim(100),/CREW PINNED/);
});
