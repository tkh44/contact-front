const test=require('node:test');
const assert=require('node:assert/strict');
process.env.CONTACT_FRONT_MAP='laurelgate';
require('./runSimCli.js');
const {stepCampaign,canDispatch,campaignProgress}=require('./campaignBattle.js');
const {setupZoneFor,isInSetupZone}=require('./mapData.js');
const {createGameState,stepGameState,SIM_TICK_RATE:hz,projectRoutes}=require('./simCore.js');
const {controlsObjective}=require('./objectiveDefense.js');
const {soloRules}=require('./soloRules.js');
const {crossingSites}=require('./campaignHud.js');

const send={cmd:'DISPATCH_EVACUATION',faction:'orelia'};
function setup(version=soloRules('laurelgate').battlefieldVersion) {
  const s=createGameState({budget:5000,battlefieldVersion:version,campaign:{chapter:4,fuel:2},
    oreliaLoadout:['otf_scout','otf_rifle','otf_support','otf_tank','otf_mortar_medium'],autoStartBattle:false});
  stepGameState(s,[{cmd:'APPLY_DEPLOY_PRESET',faction:'orelia',presetId:'plan_main'}]);
  return s;
}

test('defenders can deploy across the bridge and B2 covers the exit, archived return is unchanged',()=>{
  const s=setup(), original=setup(7);
  assert.equal(setupZoneFor('orelia',original.campaign).minX,62);
  assert.equal(original.vls[2].x,12);
  assert.deepEqual(crossingSites(s.campaign),['vl3','vl2']);
  const exit=s.vls[2];
  const ours=s.units.filter(u=>u.faction==='orelia');
  assert.ok(ours.every(u=>isInSetupZone('orelia',u.x,u.z,s.campaign)));
  assert.ok(ours.some(u=>u.x<27));
  assert.ok(ours.some(u=>u.x>61 && controlsObjective(s,exit,u)));
  assert.ok(isInSetupZone('orelia',-28,-15,s.campaign));
  assert.ok(controlsObjective(s,exit,{x:82,z:44,garrisonBuildingId:'bunker_south_bridge'}));
  assert.ok(!controlsObjective(s,exit,{x:12,z:6}));
  assert.ok(!controlsObjective(s,exit,{x:12,z:-34,garrisonBuildingId:'bunker_north_gate'}));
});

test('loading waits for an explicit send, ignores projections and pauses in a contested exit',()=>{
  const s=setup();
  stepGameState(s,[{cmd:'START_BATTLE',faction:'orelia'},send]);
  const exit=s.vls[2];
  assert.ok(!s.campaign.dispatched);
  assert.ok(exit.guarded);
  s.campaign.contact=true;
  for(let i=0;i<140*hz;i++) stepCampaign(s);
  assert.equal(s.done,false);
  assert.ok(canDispatch(s));
  assert.match(campaignProgress(s),/send last truck/);
  projectRoutes(s,[send]);
  assert.ok(!s.campaign.dispatched);
  stepGameState(s,[{...send,faction:'severia'}]);
  assert.ok(!s.campaign.dispatched);
  stepGameState(s,[send]);
  assert.ok(s.campaign.dispatched);
  assert.match(campaignProgress(s),/15s to safety/);
  exit.contested=true;
  for(let i=0;i<30*hz;i++) stepCampaign(s);
  assert.equal(s.campaign.holdTicks,90*hz+1);
  exit.contested=false;
  for(let i=1;i<15*hz;i++) stepCampaign(s);
  assert.equal(s.winner,'orelia');
});

test('a held west bank cannot win for the enemy, breaking the exit countdown buys another chance',()=>{
  const s=setup();
  stepGameState(s,[{cmd:'START_BATTLE',faction:'orelia'}]);
  const exit=s.vls[2];
  Object.assign(exit,{guarded:false,owner:'severia',enemyPresent:true,contested:false});
  for(let i=0;i<29*hz;i++) stepCampaign(s);
  assert.match(campaignProgress(s),/defeat in 1s/);
  exit.contested=true;
  stepCampaign(s);
  assert.equal(s.campaign.lostTicks,0);
  exit.contested=false;
  for(let i=0;i<30*hz;i++) stepCampaign(s);
  assert.equal(s.winner,'severia');
  assert.match(s.winReason,/east exit uncontested for 30 seconds/);
});

test('a stranded final tank can guard the exit from inside but cannot wait forever outside',()=>{
  for(const guarded of [true,false]) {
    const s=setup();
    s.units=s.units.filter(u=>u.typeId==='otf_tank');
    Object.assign(s.units[0],{immobilized:true,x:guarded?94:155,z:6});
    s.vls[2].guarded=guarded;
    s.phase='battle';
    stepCampaign(s);
    if(guarded) assert.ok(canDispatch(s));
    else assert.equal(s.winner,'severia');
  }
});
