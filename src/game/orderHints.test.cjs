const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='siversk';
require('./runSimCli.js');
const {createGameState,computeStateHash}=require('./simCore.js');
const {movementPreview,routeEstimate}=require('./movementPreview.js');

function fixture() {
  return createGameState({seed:2026,autoStartBattle:true,oreliaLoadout:['otf_rifle','otf_tank']});
}

test('destination terrain and ETA sample each routed leg using its actual pace',()=>{
  const [foot,tank]=fixture().units;
  Object.assign(foot,{x:0,z:200});
  const leg=[{x:0,z:150,orderType:'FAST_MOVE'},{x:0,z:100,orderType:'SNEAK'}];
  const mixed=routeEstimate(foot,leg,'SNEAK');
  const direct=[{x:0,z:100}];
  assert.equal(mixed.terrain,'Road');
  assert.equal(mixed.distance,100);
  assert.ok(mixed.seconds>routeEstimate(foot,direct,'FAST_MOVE').seconds);
  assert.ok(mixed.seconds<routeEstimate(foot,direct,'SNEAK').seconds);
  foot.staminaState='Fatigued';
  assert.ok(routeEstimate(foot,leg).seconds>mixed.seconds);
  Object.assign(tank,{x:0,z:200});
  const road=routeEstimate(tank,direct,'MOVE');
  tank.damagedComponent='tracks';
  assert.ok(routeEstimate(tank,direct,'MOVE').seconds>road.seconds);
  tank.x=380;
  const field=routeEstimate(tank,[{x:380,z:100}],'MOVE');
  assert.equal(field.terrain,'Field');
  assert.ok(field.seconds>road.seconds);
});

test('blocked teams never predict an arrival time or attribute an old retreat to a new order',()=>{
  for(const [changes,reason] of [[{moraleState:'Pinned'},/Pinned/],[{moraleState:'Routed'},/Retreating/],
      [{carrierId:'orelia_2'},/Dismount/],[{immobilized:true},/engineers/]]) {
    const s=fixture(), u=Object.assign(s.units[0],changes);
    u.waypoints=[{x:0,z:260,orderType:'MOVE'}];
    const preview=movementPreview(s,[u],'MOVE',{x:0,z:130});
    assert.match(preview.label,reason);
    assert.equal(preview.seconds,null);
    if (changes.moraleState!=='Pinned') assert.equal(preview.path.length,0);
  }
});

test('group ETA identifies the projected unit, is cached and leaves the simulation untouched',()=>{
  const s=fixture(), group=s.units.slice(0,2), before=computeStateHash(s);
  for(const mode of ['FAST_MOVE','ATTACK_MOVE','ASSAULT','MOVE']) {
    const p=movementPreview(s,group,mode,{x:0,z:90});
    assert.equal(p.unit,group[1]);
    assert.match(p.label,/^02 .* m · Road · ~/);
    assert.ok(p.seconds>0);
    assert.equal(movementPreview(s,group,mode,{x:0,z:90}),p);
  }
  assert.equal(before,computeStateHash(s));
});

test('110 m unobstructed road estimates stay within two seconds of the simulation',()=>{
  const {stepGameState,SIM_TICK_RATE}=require('./simCore.js');
  for (const type of ['otf_rifle','otf_tank','otf_btr']) {
    for (const mode of type==='otf_rifle' ? ['MOVE','FAST_MOVE','SNEAK'] : ['MOVE','FAST_MOVE']) {
      const s=createGameState({seed:2026,autoStartBattle:true,oreliaLoadout:[type],severiaLoadout:['sga_scout']});
      const u=Object.assign(s.units[0],{x:0,z:200,hullYaw:Math.PI});
      const p=movementPreview(s,[u],mode,{x:0,z:90});
      stepGameState(s,[p.cmd]);
      while (!s.done && u.waypoints.length && s.tick<4000) stepGameState(s);
      assert.ok(Math.abs(u.z-90)<1);
      assert.ok(Math.abs(s.tick/SIM_TICK_RATE-p.seconds)<=2,type+' '+mode+' actual '+s.tick/SIM_TICK_RATE+' expected ~'+p.seconds);
    }
  }
});
