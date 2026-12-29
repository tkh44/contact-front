'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');

if(!process.argv[2]) {
  for(const map of ['siversk','orchard','axle','laurelgate']) test(map+' authored plans are clear, deterministic and independent of hidden units',()=>{
    execFileSync(process.execPath,[__filename,map],{env:{...process.env,CONTACT_FRONT_MAP:map},stdio:'pipe'});
  });
  return;
}
require('./runSimCli.js');
const map=process.argv[2];
const {createGameState,computeDeployPresetLayout,DEPLOY_PRESET_IDS,stepGameState,passengerTeams,createReplayRecorder,computeStateHash,stepReplayPlayback}=require('./simCore.js');
const {deploymentAssignment,deploymentPlans,isDeploymentPlan}=require('./deploymentPlans.js');
const {isInSetupZone,getSpeedMultiplierAt,getTerrainTypeAt}=require('./mapData.js');
const {isInsideBuilding}=require('./buildingFootprint.js');
const {campaignOptions,newCampaign,finishCampaign}=require('./campaign.js');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function check(s,side) {
  const chapter=s.campaign?.chapter;
  const roster=s.units.filter(u=>u.faction===side && u.alive && !u.isConvoy && !u.carrierId &&
    !u.immobilized && !u.pickupTeamId && !u.boardTargetId);
  const plans=deploymentPlans(side,chapter);
  assert.equal(plans.length,3);
  const unique=new Set();
  for(const {id,label,description,openingId} of plans) {
    assert.ok(isDeploymentPlan(id) && !DEPLOY_PRESET_IDS.includes(id) && label && description && openingId);
    const copy=structuredClone(s);
    const layout=computeDeployPresetLayout(s,side,id);
    assert.deepEqual(s,copy);
    for(const u of copy.units) if(u.faction!==side) {u.x=layout.placements[0].x;u.z=layout.placements[0].z;}
    assert.deepEqual(layout,computeDeployPresetLayout(copy,side,id));
    const placed=layout.placements;
    assert.deepEqual(placed.map(p=>p.unitId),roster.map(u=>u.id));
    unique.add(JSON.stringify(placed));
    const applied=structuredClone(s);
    stepGameState(applied,[{cmd:'APPLY_DEPLOY_PRESET',faction:side,presetId:id}]);
    assert.ok(!applied.events.some(e=>e.type==='ORDER_REJECTED'));
    for(const p of placed){
      const u=applied.units.find(v=>v.id===p.unitId);
      assert.deepEqual([u.x,u.z],[p.x,p.z]);
      assert.ok(!u.garrisonBuildingId && !u.garrisonedBuildingId);
      assert.ok(!applied.buildings.some(b=>b.garrisonIds.includes(u.id)));
      if(u.isVehicle) for(const t of passengerTeams(s,u)) {
        const aboard=applied.units.find(v=>v.id===t.id);
        assert.equal(aboard.carrierId,u.id);
        assert.deepEqual([aboard.x,aboard.z],[p.x,p.z]);
      }
    }
    const sheltered=applied.units.filter(u=>u.faction===side && !u.isVehicle && u.coverQuality!=='open');
    if(map==='orchard' && chapter==null) {
      assert.ok(sheltered.length>0);
      if(id==='plan_main')assert.ok(sheltered.some(u=>u.typeId.endsWith('_rifle')));
    }

    const taken=s.units.filter(u=>u.faction===side && u.alive && !u.carrierId && !roster.includes(u));
    for(const [i,p] of placed.entries()){
      const u=roster[i];
      const {lane,role,reason,objectiveId}=deploymentAssignment(u,id,chapter,s);
      assert.ok(lane && role && reason && s.vls.some(v=>v.id===objectiveId));
      assert.ok(isInSetupZone(side,p.x,p.z,chapter));
      assert.ok(getSpeedMultiplierAt(p.x,p.z,u)>0);
      assert.ok(!s.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,p.x,p.z,u.isVehicle?4.6:3.6)));
      assert.ok(!s.props.some(a=>distance(p,a)<a.radius+(u.isVehicle?3:2)));
      assert.ok(taken.every(a=>distance(a,p)>=(a.isConvoy?16:12)));
      assert.ok(Number.isFinite(p.facingYaw));
      if(u.isVehicle) assert.ok(['asphalt','mud_road','cobblestone'].includes(getTerrainTypeAt(p.x,p.z)),
        [map,id,side,chapter,u.typeId,p.x,p.z].join(' '));
      if(map==='orchard' && u.crewWeapon==='mortar')
        assert.ok(distance(p,{x:0,z:side==='orelia'?-65:65})<=310);
      if(chapter===4) assert.ok(p.x>=62 && p.x<=186 && Math.sin(p.facingYaw)<0);
      taken.push(p);
    }
  }
  assert.equal(unique.size,3,[map,side,chapter].join(' '));
}
for(const side of ['orelia','severia']) {
  const s=createGameState({playerFaction:side});
  check(s,side);
  const u=s.units.find(v=>v.faction===side && v.isVehicle && !v.isConvoy);
  u.immobilized=true;
  check(s,side);
}
const chapter={orchard:0,axle:1,siversk:2,laurelgate:3}[map];
const {buildings}=require('./laurelGateData.js');
// Carry a real surviving roster through both fuel outcomes and test the
// defensive return with either intact bunkers or a ruined approach.
for(const delivered of [1,2]){
  let campaign=newCampaign();
  for(let index=0;index<=(map==='laurelgate'?4:chapter);index++) {
    if(index>=chapter) {
      const options={...campaignOptions(campaign),autoStartBattle:false};
      const state=createGameState(options);
      check(state,'orelia');
      if(index===4) {
        const log=createReplayRecorder(options);
        for(const {id} of deploymentPlans('orelia',index)){
          const commands=[{cmd:'APPLY_DEPLOY_PRESET',faction:'orelia',presetId:id}];
          log.record(1,commands);
          stepGameState(state,commands);
        }
        const start=[{cmd:'START_BATTLE',faction:'orelia'}];
        log.record(1,start);
        stepGameState(state,start);
        for(let i=0;i<30;i++)stepGameState(state);
        const replay=JSON.parse(JSON.stringify(log.finalize(state)));
        assert.equal(computeStateHash(stepReplayPlayback(replay,state.tick)),replay.finalHash);
        console.log('return',delivered,campaign.roster.length,replay.finalHash);
      }
    }
    if(index<4) campaign=finishCampaign(campaign,{
      done:true,winner:'orelia',campaign:{chapter:index},convoy:{delivered},
      buildings:buildings.map(b=>({id:b.id,hp:delivered===1?0:b.maxHp})),
      units:campaign.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))
    });
  }
}
for(const side of ['orelia','severia']) {
  const options={seed:2026,playerFaction:side};
  const s=createGameState(options);
  const log=createReplayRecorder(options);
  function issue(command){
    const commands=[{...command,faction:side}];
    log.record(s.tick+1,commands);
    stepGameState(s,commands);
  }
  if(map==='siversk' && side==='orelia') {
    const carrier=s.units.find(u=>u.typeId==='otf_btr');
    for(const type of ['otf_command','otf_atgm']) {
      const team=s.units.find(u=>u.typeId===type);
      issue({cmd:'BOARD',teamId:team.id,vehicleId:carrier.id});
      assert.equal(team.carrierId,carrier.id);
      const assignment=u=>deploymentAssignment(u,'plan_west',null,s);
      assert.equal(assignment(team).lane,assignment(carrier).lane);
    }
    check(s,side);
    assert.equal(passengerTeams(s,carrier).length,2);
    assert.ok(computeDeployPresetLayout(s,side,'plan_west').placements.find(p=>p.unitId===carrier.id).x>-50);
  }
  for(const {id} of deploymentPlans(side))issue({cmd:'APPLY_DEPLOY_PRESET',presetId:id});
  issue({cmd:'START_BATTLE'});
  for(let i=0;i<30;i++)stepGameState(s);
  const replay=JSON.parse(JSON.stringify(log.finalize(s)));
  assert.ok(s.tick>=30);
  assert.equal(computeStateHash(stepReplayPlayback(replay,s.tick)),replay.finalHash);
  console.log(map,side,replay.finalHash);
}
