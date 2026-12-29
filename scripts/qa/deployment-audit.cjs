'use strict';
// Every scenario owns a separate module graph, including its path cache.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {parseArgs}=require('node:util');
const game=path.resolve(__dirname,'../../src/game');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const sides=['orelia','severia'];

function registeredMaps(source=fs.readFileSync(path.join(game,'scenario.js'),'utf8')) {
  const maps=[...new Set([...source.matchAll(/requested\s*===\s*['"]([\w-]+)['"]/g)].map(m=>m[1]))];
  for (const id of ['orchard','axle','siversk','laurelgate']) assert.ok(maps.includes(id),'Missing scenario '+id);
  return maps;
}

function checkPlans(plans) {
  assert.ok(Array.isArray(plans) && plans.length>=3,'Provide at least three deployment plans');
  for (const key of ['id','label','description']) {
    const values=plans.map(p=>p[key]?.trim());
    assert.ok(values.every(Boolean) && new Set(values).size===plans.length,'Missing or duplicate plan '+key);
  }
}

function checkZone(zone,bounds) {
  assert.ok(zone,'Missing setup zone');
  for(const axis of ['X','Z']) {
    const lo='min'+axis,hi='max'+axis;
    assert.ok(Number.isFinite(zone[lo]) && Number.isFinite(zone[hi]) && zone[lo]<zone[hi] &&
      zone[lo]>=bounds[lo] && zone[hi]<=bounds[hi],'Invalid setup zone '+axis);
  }
}

// Synthetic victories advance actual campaign reinforcement and carryover
// rules. Never touch browser saves. Also exercise a damaged return and low fuel.
function campaigns(map,api) {
  const {newCampaign,missionDefs,finishCampaign,campaignOptions}=api;
  const {buildings}=require('../../src/game/laurelGateData.js');
  const samples=[];
  for(const depleted of [false,true]) {
    let run=newCampaign();
    for (const [chapter,m] of missionDefs.entries()) {
      if (m.mapId===map && (!depleted || chapter>=2)) {
        const opts=campaignOptions(run);
        assert.ok(api.validCampaignSetup(opts),'Invalid campaign fixture '+m.title);
        samples.push({force:'ch'+(chapter+1)+(depleted?'-lean':''),opts});
      }
      if (chapter===missionDefs.length-1) break;
      run=finishCampaign(run,{done:true,winner:'orelia',campaign:{chapter},
        convoy:{delivered:depleted?1:2},buildings:buildings.map(b=>({id:b.id,hp:depleted?0:b.maxHp})),
        units:run.roster.map(u=>({...u,campaignName:u.name,faction:'orelia',alive:true,aliveCount:u.soldiers}))});
    }
  }
  return samples;
}

function cases(map,sim,api) {
  const {PLANNER_BUDGET}=require('../../src/game/forcePlanner.js');
  const samples=campaigns(map,api);
  for(const playerFaction of sides) {
    function add(force,loadout,seed=2026) {
      const opts={seed,playerFaction,movementVersion:2,autoStartBattle:false};
      if(loadout) opts[playerFaction+'Loadout']=loadout;
      samples.push({force,opts});
    }
    add('balanced');
    add('odd',null,2027);
    if(map==='axle') continue; // fixed escort, including its three trucks
    for(const key of ['armor','mobile','infantry','guns']) add(key,sim.buildTaskForce(playerFaction,key));
    const catalog=sim.UNIT_CATALOG[playerFaction];
    const scouts=catalog.find(u=>u.variant==='scout');
    const tank=catalog.find(u=>u.modelKey==='tank');
    add('scouts',Array(Math.floor(PLANNER_BUDGET/scouts.cost)).fill(scouts.id));
    add('tanks',Array(Math.floor(PLANNER_BUDGET/tank.cost)).fill(tank.id));
    add('solo',[scouts.id]);
    const prefix=playerFaction==='orelia'?'otf_':'sga_';
    add('mixed',['mortar_medium','tank','scout','rifle','at_gun','support','command','mortar_he'].map(role=>prefix+role));
  }
  return samples;
}

function checkRoutes(s,lanes) {
  const {controlsObjective}=require('../../src/game/objectiveDefense.js');
  const {movementPreview}=require('../../src/game/movementPreview.js');
  const routes=[];
  assert.ok(lanes.size,'No mobile team available to test routes');
  const live={...s,phase:'battle'};
  for (const [key,{u,flag}] of lanes) {
    const r=movementPreview(live,[u],'MOVE',flag);
    const target=r?.destination;
    const reached=target && controlsObjective(live,flag,{...u,x:target.x,z:target.z,
      garrisonBuildingId:target.buildingId,waypoints:[],speed:0});
    assert.ok(reached || controlsObjective(live,flag,u),
      u.id+' '+key+' cannot reach '+flag.id+' via '+JSON.stringify(target));
    routes.push({key,unit:u.typeId,objective:flag.id,meters:Math.round(r?.distance||0),seconds:Math.round(r?.seconds||0)});
  }
  return routes;
}

// Exercise real pre-boarding and a change of mind before recording Start.
// This also checks whether planning and route previews changed live state.
function replayStart(sim,s,own,opts,cmd,catalog) {
  const side=opts.playerFaction;
  const tape=sim.createReplayRecorder(opts);
  tape.record(1,[cmd]);
  const carrier=own.find(u=>u.seats>=8);
  const team=carrier && own.find(u=>sim.inspectTransport(s,u,carrier).canBoard);
  if(team) {
    const board={cmd:'BOARD',teamId:team.id,vehicleId:carrier.id,faction:side};
    const change={...cmd,presetId:catalog.find(p=>p.id!==cmd.presetId).id};
    for(const action of [board,change,cmd]) {
      tape.record(1,[action]);
      sim.stepGameState(s,[action]);
      assert.equal(team.carrierId,carrier.id,'Changing plans lost a passenger');
      assert.equal(distance(team,carrier),0,'Passenger did not move with carrier');
      assert.equal(s.tick,0);
    }
  }
  const start={cmd:'START_BATTLE',faction:side};
  tape.record(1,[start]);
  sim.stepGameState(s,[start]);
  assert.equal(s.phase,'battle');
  const replay=JSON.parse(JSON.stringify(tape.finalize(s)));
  assert.equal(sim.computeStateHash(sim.stepReplayPlayback(replay,s.tick)),replay.finalHash,'Replay diverged');
  return !!team;
}

function auditMap(map,legacy=false) {
  process.env.CONTACT_FRONT_MAP=map;
  require('../../src/game/runSimCli.js');
  const {mapId}=require('../../src/game/scenario.js');
  assert.equal(mapId,map,'Map silently fell back to a different scenario');
  const sim=require('../../src/game/simCore.js');
  const terrain=require('../../src/game/mapData.js');
  const campaign=require('../../src/game/campaign.js');
  const {garrisonSite,canEnter,GARRISON_CAPACITY}=require('../../src/game/garrison.js');
  const plans=legacy?null:require('../../src/game/deploymentPlans.js');
  const rows=[];
  assert.ok(terrain.INITIAL_BUILDINGS.length<=32,'Building mask overflow');
  for(const {force,opts} of cases(map,sim,campaign)) {
    if(legacy && opts.campaign) continue; // historical skirmish formation only
    const side=opts.playerFaction,chapter=opts.campaign?.chapter;
    const zone=terrain.setupZoneFor(side,chapter);
    checkZone(zone,terrain.MAP_BOUNDS);
    const catalog=legacy?[{id:'default'}]:plans.deploymentPlans(side,chapter);
    if (!legacy) checkPlans(catalog);
    const distinct=new Set();
    for(const {id} of catalog) {
      const tag=[map,side,force,id].join('/');
      try {
        const s=sim.createGameState(opts);
        assert.equal(s.phase,'deploy','Fresh setup skipped deployment');
        const loadout=opts[side+'Loadout'];
        if(loadout) assert.deepEqual(s.factions[side].loadout,loadout,'Force was truncated');
        const own=s.units.filter(u=>u.faction===side && !u.isConvoy && u.alive);
        const fixed=s.units.filter(u=>!own.includes(u));
        const fixedSlots=()=>fixed.map(u=>[u.id,u.x,u.z,u.garrisonBuildingId]);
        const before=fixedSlots();
        assert.ok(own.length,'Empty roster');
        assert.ok(s.vls.length && new Set(s.vls.map(v=>v.id)).size===s.vls.length,'Missing or duplicate objectives');
        assert.ok(s.vls.every(v=>v.id && [v.x,v.z,v.radius].every(Number.isFinite) && v.radius>0),'Invalid objective');
        if(opts.campaign) assert.equal(own.length,opts.campaign.roster.length);
        const layout=()=>sim.computeDeployPresetLayout(s,side,id).placements;
        const initial=sim.computeStateHash(s);
        const placements=layout();
        assert.deepEqual(placements,layout(),'Non-deterministic layout');
        assert.deepEqual(placements.map(p=>p.unitId).sort(),own.map(u=>u.id).sort(),'Missing or duplicate placement');
        assert.equal(sim.computeStateHash(s),initial,'Layout mutated the simulation');
        const cmd={cmd:'APPLY_DEPLOY_PRESET',faction:side,presetId:id};
        sim.stepGameState(s,[cmd]);
        assert.equal(s.phase,'deploy');
        assert.equal(s.tick,0,'Battle advanced during deployment');
        assert.ok(s.events.some(e=>e.type==='DEPLOY_PRESET_APPLIED' && e.presetId===id),'Preset command ignored');
        assert.ok(!s.events.some(e=>e.type==='ORDER_REJECTED'),'Preset rejected');
        assert.deepEqual(fixedSlots(),before,'Moved convoy or opposition');
        distinct.add(JSON.stringify(own.map(u=>[u.x,u.z])));
        const row={map,side,force,id,teams:own.length,housed:0,linked:0,covered:0,lanes:[],routes:[],vehicles:0,onRoad:0};
        const taken=[...fixed], lanes=new Map();
        const officers=own.filter(u=>u.isOfficer);
        for (const u of own) {
          const p=placements.find(p=>p.unitId===u.id);
          assert.ok([p.x,p.z,p.facingYaw].every(Number.isFinite),u.id+' invalid pose');
          assert.deepEqual([u.x,u.z,u.garrisonBuildingId],[p.x,p.z,p.garrisonBuildingId??null],u.id+' preview mismatch');
          assert.ok(Math.cos(p.facingYaw-u.hullYaw)>.999,u.id+' preview facing differs');
          assert.ok(terrain.isInSetupZone(side,u.x,u.z,chapter),u.id+' outside setup');
          if(u.garrisonBuildingId) {
            const b=garrisonSite(s,u.garrisonBuildingId);
            assert.ok(b?.garrisonable && b.state!=='rubbled' && canEnter(u) && b.garrisonIds.includes(u.id) &&
              b.garrisonIds.length<=GARRISON_CAPACITY && distance(b,u)<.01,u.id+' illegal garrison');
            row.housed++;
          } else {
            assert.ok(!terrain.isWaterAt(u.x,u.z) && terrain.getSpeedMultiplierAt(u.x,u.z,u)>0,u.id+' blocked terrain');
            assert.ok(!s.buildings.some(b=>!b.passable && b.state!=='rubbled' &&
              sim.isInsideBuilding(b,u.x,u.z,u.isVehicle?3.2:1.8)),u.id+' overlaps wall');
            assert.ok(!s.props.some(b=>distance(u,b)<b.radius+(u.isVehicle?3:2)),u.id+' overlaps prop');
            const clash=taken.find(v=>distance(u,v)<(u.isVehicle&&v.isVehicle?9.5:8));
            assert.ok(!clash,u.id+' overlaps '+clash?.id);
            taken.push(u);
          }
          if(u.isVehicle) {
            row.vehicles++;
            if(['asphalt','cobblestone','mud_road'].includes(terrain.getTerrainTypeAt(u.x,u.z))) row.onRoad++;
          }
          if(!u.isOfficer && officers.some(o=>distance(o,u)<=o.commandRadius)) row.linked++;
          if(['medium','high'].includes(u.coverQuality)) row.covered++;
          if (legacy) continue;
          const a=plans.deploymentAssignment(u,id,chapter,s);
          assert.ok([a?.lane,a?.role,a?.reason].every(v=>typeof v==='string' && v.trim()),u.id+' missing assignment');
          const flag=s.vls.find(v=>v.id===a.objectiveId);
          assert.ok(flag,u.id+' unknown assignment objective '+a.objectiveId);
          row.lanes.push(a.lane);
          // One foot and vehicle route per occupied lane on playable mixed forces.
          const key=a.lane+(u.isVehicle?' vehicle':' foot');
          if((u.isVehicle || (canEnter(u) && !u.isOfficer)) && !lanes.has(key)) lanes.set(key,{u,flag});
        }
        row.lanes=[...new Set(row.lanes)];
        if(!legacy && (force==='balanced' || opts.campaign)) {
          row.routes=checkRoutes(s,lanes);
          row.boarded=replayStart(sim,s,own,opts,cmd,catalog);
        }
        rows.push(row);
      } catch(e) {throw new Error(tag+' '+e.message,{cause:e});}
    }
    if(force==='balanced' || opts.campaign) assert.equal(distinct.size,catalog.length,map+' '+side+' duplicate formations');
  }
  return rows;
}

function audit(maps,legacy=false) {
  return maps.flatMap(map=>JSON.parse(execFileSync(process.execPath,[__filename,'--worker',map,...(legacy?['--legacy']:[])],
    {encoding:'utf8',stdio:['ignore','pipe','inherit']})));
}

if (require.main===module) {
  const {values:v}=parseArgs({options:{map:{type:'string'},worker:{type:'string'},json:{type:'boolean'},legacy:{type:'boolean'}}});
  const maps=registeredMaps();
  if(v.map || v.worker) assert.ok(maps.includes(v.map||v.worker),'Unknown map');
  const rows=v.worker?auditMap(v.worker,v.legacy):audit(v.map?[v.map]:maps,v.legacy);
  if(v.worker || v.json) console.log(JSON.stringify(rows));
  else {
    console.table(rows.filter(r=>r.force==='balanced'||r.force.startsWith('ch')).map(r=>({
      map:r.map,side:r.side,force:r.force,plan:r.id,teams:r.teams,HQ:r.linked,cover:r.covered,
      roads:r.onRoad+'/'+r.vehicles,lanes:r.lanes.length,routes:r.routes.length,
      longestM:Math.max(0,...r.routes.map(route=>route.meters))
    })));
    console.log(rows.length,'layouts,',rows.reduce((n,r)=>n+r.teams,0),'placements,',
      rows.reduce((n,r)=>n+r.routes.length,0),'routes,',rows.filter(r=>r.boarded).length,'loaded carrier switches,',
      rows.filter(r=>r.routes.length).length,'replay checks');
  }
}
module.exports={registeredMaps,checkPlans,checkZone,audit};
