'use strict';
// Paired release trials for the four maps. Each worker loads exactly one map.
// Report outcomes rather than tuning to a hand-picked winning seed.
const {Worker,isMainThread,workerData,parentPort} = require('node:worker_threads');
const {availableParallelism} = require('node:os');
const assert = require('node:assert/strict');

// Stage a route through Broken Axle using only ordinary player commands.
// Dispatch after the fight for the depot. Dispatching at the opening alone
// mostly measures how long it takes an unescorted fuel truck to be lost.
function convoyOrders(state, plan, hz, openingOrders) {
  const west=plan==='west';
  if (!state.tick) return openingOrders(state,'orelia',plan,[],new Set());
  const now=state.tick/hz;
  if (now===206) return state.units.filter(u=>u.isConvoy).map(u=>
    ({cmd:'CONVOY',unitId:u.id,action:plan,faction:'orelia'}));
  if (now!==60 && now!==105 && (now!==129 || west)) return [];
  const goal=now===60 ? state.vls[west?3:4] : now===105 ? state.vls[west?1:2] : {x:264,z:-249};
  const escorts=state.units.filter(u=>u.faction==='orelia' && !u.isConvoy && !u.isOfficer &&
    (now===105 || (now===60 ? !u.isVehicle : u.isVehicle)));
  return [{cmd:'ORDER_UNITS',orderType:'ATTACK_MOVE',unitIds:escorts.map(u=>u.id),
    x:goal.x,z:goal.z,objectiveId:goal.id,faction:'orelia'}];
}

function simulate({map,plan,seed,checkReplay}) {
  process.env.CONTACT_FRONT_MAP=map;
  require('../src/game/runSimCli.js');
  const sim=require('../src/game/simCore.js');
  const terrain=require('../src/game/mapData.js');
  const {computeAiCommands}=require('../src/game/aiCommander.js');
  const {openingOrders}=require('../src/game/openingOrders.js');
  const {soloRules}=require('../src/game/soloRules.js');
  const rules=soloRules(map);
  const opts={seed,autoStartBattle:true,...rules};
  if (map==='siversk' && plan!=='standard') {
    // The tank and carrier prices differ by faction. Spend exactly 1,200
    // points on each side, varying the supporting sections to cover the gap.
    const rosters = {
      infantry:['command','rifle','rifle','support','atgm','breach','engineer','scout','support','recon','mortar_light'],
      armor:['command','rifle','support','tank','tank','scout','cavalry'],
      mechanized:['command','rifle','support','tank','carrier','scout','engineer','atgm']
    };
    for (const side of ['orelia','severia']) {
      const south=side==='orelia';
      const roles=[...rosters[plan]];
      if (plan==='armor' && !south) roles[2]='scout';
      if (plan==='mechanized') roles[6]=south?'recon':'support';
      const loadout=roles.map(r=>(south?'otf_':'sga_')+(r==='carrier'?(south?'btr':'ifv'):r));
      const cost=loadout.reduce((s,id)=>s+sim.getUnitDefinition(id).cost,0);
      assert.equal(cost,1200,side+' '+plan);
      opts[side+'Loadout']=loadout;
    }
  }
  const state=sim.createGameState(opts);
  if (map==='siversk' && plan!=='standard') {
    for (const side of ['orelia','severia']) {
      const deployed=state.units.filter(u=>u.faction===side).map(u=>u.typeId);
      assert.deepEqual(deployed,opts[side+'Loadout'],'All paid units must deploy');
    }
  }
  const recorder=checkReplay ? sim.createReplayRecorder(opts) : null;
  const firstControl={}, tickets={};
  const lanes={west:new Set(),center:new Set(),east:new Set()};
  let boarded=0,demolished=0,flags=0,maxGateCit=0,maxFour=0;
  while (!state.done && state.tick<state.maxTicks) {
    const orders=map==='axle' ? convoyOrders(state,plan,sim.SIM_TICK_RATE,openingOrders)
      : computeAiCommands(state,'orelia',map==='laurelgate'?{doctrine:plan}:null);
    const commands=[...orders,...computeAiCommands(state,'severia')];
    if(recorder && commands.length) recorder.record(state.tick+1,commands);
    sim.stepGameState(state,commands);
    if(state.breakthrough) {
      maxGateCit=Math.max(maxGateCit,state.breakthrough.gateAndCitadelHoldTicks);
      maxFour=Math.max(maxFour,state.breakthrough.fourVlHoldTicks);
    }
    if(state.tick===90*sim.SIM_TICK_RATE || state.tick===180*sim.SIM_TICK_RATE)
      tickets[state.tick/sim.SIM_TICK_RATE]=Math.round(state.factions.orelia.tickets-state.factions.severia.tickets);
    for(const e of state.events) {
      if(e.type==='BOARDED') boarded++;
      if(e.type==='BUILDING_RUBBLED') demolished++;
      if(e.type==='VL_CAPTURED') {
        flags++;
        for(const flag of state.vls) if(flag.owner && !firstControl[flag.id])
          firstControl[flag.id]=[flag.owner,Math.round(state.timeSec)];
      }
    }
    for(const u of state.units) {
      if(!u.alive || u.carrierId)continue;
      if(!Number.isFinite(u.x+u.z+u.hp+u.suppression) || terrain.isWaterAt(u.x,u.z))
        throw new Error([map,plan,seed,state.tick,u.id,u.x,u.z,'illegal position or state'].join(' '));
      if(map==='siversk' && Math.abs(u.z)<1) lanes[u.x < -150?'west':u.x>150?'east':'center'].add(u.id);
    }
  }
  const hash=sim.computeStateHash(state);
  if(recorder) {
    const record=JSON.parse(JSON.stringify(recorder.finalize(state)));
    const replay=sim.stepReplayPlayback(record,state.tick);
    assert.equal(sim.computeStateHash(replay),hash,[map,plan,seed,'replay mismatch'].join(' '));
  }
  return {map,plan,seed,rules,hash,winner:state.winner,reason:state.winReason,firstControl,tickets,seconds:Math.round(state.timeSec),boarded,demolished,flags,
    maxGateCitHoldSec:Number((maxGateCit/sim.SIM_TICK_RATE).toFixed(1)),
    maxFourHoldSec:Number((maxFour/sim.SIM_TICK_RATE).toFixed(1)),
    west:lanes.west.size,center:lanes.center.size,east:lanes.east.size,
    losses:state.stats.oreliaCasualties+state.stats.severiaCasualties};
}

async function main() {
  const count=Number(process.argv[2]||8);
  assert(Number.isInteger(count)&&count>0,'Supply a positive seed count');
  const matrix={siversk:['standard','infantry','armor','mechanized'],orchard:['standard'],
    axle:['west','east'],laurelgate:['frontal_charge','smoke_breach','bypass_hook','double_envelopment']};
  const jobs=[];
  for (const [map,plans] of Object.entries(matrix)) {
    if(process.argv[3]&&map!==process.argv[3])continue;
    for(const plan of plans) jobs.push(Array.from({length:count},(_,i)=>({map,plan,seed:2026+i*7919,checkReplay:i===0})));
  }
  assert(jobs.length,'Unknown map');
  const results=[];
  async function run() {
    while(jobs.length) {
      const batch=jobs.shift();
      const rows=await new Promise((resolve,reject)=>{
        const worker=new Worker(__filename,{workerData:batch});
        worker.once('error',reject);
        worker.once('message',resolve);
        worker.once('exit',code=>{if(code)reject(new Error('Worker exited '+code))});
      });
      results.push(...rows);
    }
  }
  await Promise.all(Array.from({length:Math.min(availableParallelism(),8)},run));
  results.sort((a,b)=>a.map.localeCompare(b.map)||a.plan.localeCompare(b.plan)||a.seed-b.seed);
  console.log(JSON.stringify(results,null,2));
}
if(isMainThread)main().catch(e=>{console.error(e);process.exitCode=1});
else parentPort.postMessage(workerData.map(simulate));
