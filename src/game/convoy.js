// Broken Axle is a fixed force mission. The haulers use ordinary vehicle
// movement, visibility and damage, but follow only the marked freight roads.
import { westRoute, eastRoute } from './axleData.js';

export const escortLoadouts = Object.freeze({
  orelia: Object.freeze(['otf_command','otf_rifle','otf_scout','otf_cavalry','otf_ifv','otf_engineer','otf_mortar_he','otf_mortar_smoke']),
  severia: Object.freeze(['sga_rifle','sga_scout','sga_support','sga_recon','sga_breach','sga_engineer','sga_ifv','sga_cavalry','sga_command'])
});

// Kept outside the purchase catalog. No passenger slots or weapon system.
export const fuelTruck = Object.freeze({
  id:'orelia_fuel_truck', faction:'orelia', variant:'fuel_truck', modelKey:'ifv',
  category:'vehicle', mobility:'wheeled', isVehicle:true, cost:0,
  name:'Fuel truck', shortName:'Truck', role:'Fuel delivery', weapons:'Unarmed',
  squadSize:1, maxHp:122, baseMorale:85, armor:Object.freeze({front:6,side:4,rear:3}),
  moveSpeed:5.4, sprintSpeed:5.4, reverseSpeed:3, sightRange:65, stealth:.03,
  maxAmmo:0, maxRockets:0, mainRange:0, smokeCharges:0
});

const slots = {
  otf_command:[-20,212], otf_rifle:[-7,185], otf_scout:[-22,90],
  otf_cavalry:[18,191], otf_ifv:[4,184], otf_engineer:[27,225],
  sga_rifle:[160,-104], sga_scout:[-151,-49], sga_support:[-231,-180], sga_recon:[-192,-143],
  sga_breach:[-302,-233], sga_engineer:[322,-209], sga_ifv:[4,-306],
  sga_cavalry:[195,-145], sga_command:[14,36]
};
// A rematch can put the stronger ambush on the other road. The replay's
// existing seed selects the positions before either side receives orders.
const easternAmbush = {
  sga_rifle:[-129,-86], sga_scout:[155,-46], sga_support:[276,-150], sga_recon:[193,-116], sga_cavalry:[-202,-123]
};
export function escortSlot(typeId, number, seed) {
  const truck = typeId===fuelTruck.id;
  const [x,z] = truck ? [(number-2)*5,240+(number-1)*15] : ((seed & 1) && easternAmbush[typeId]) || slots[typeId];
  return {x,z,facingYaw:typeId.startsWith('sga_') ? 0 : Math.PI};
}

export function initTruck(truck, number) {
  truck.isConvoy = true;
  truck.truckNumber = number;
  truck.name = truck.shortName = 'Truck '+number;
  truck.convoyStatus = 'waiting';
  truck.route = null;
  truck.committed = false;
  truck.holdFire = true;
  truck.nextStop = 1;
}

export function convoyOrder(state, cmd) {
  if (cmd.faction!=='orelia' || state.phase!=='battle') return;
  const truck = state.units.find(t=>t.isConvoy && t.id===cmd.unitId && t.alive);
  if (!truck || truck.arrivalTick) return;
  if (cmd.action==='hold') {
    if (truck.convoyStatus==='moving' || truck.convoyStatus==='staged') {
      truck.waitFor=null;
      truck.convoyStatus='held';
      truck.waypoints.length=0;
      truck.order='IDLE';
    }
    return;
  }
  if (cmd.action==='resume') {
    if (truck.convoyStatus!=='held') return;
  } else if (cmd.action==='west' || cmd.action==='east') {
    if (truck.committed && truck.route!==cmd.action) return;
    truck.route = cmd.action;
  } else return;
  truck.waitFor=null;
  truck.convoyStatus='moving';
  truck.order='MOVE';
  // The three drivers use separate lanes so a held truck can be passed.
  // A redirect replaces only untravelled bends, never the entire route.
  const path = truck.route==='west' ? westRoute : eastRoute;
  const lateral = (truck.truckNumber-2)*5;
  truck.waypoints = path.slice(truck.nextStop).map((pt,i) => ({
    x:pt.x+lateral, z:pt.z, facingYaw:null, orderType:'MOVE', roadIndex:truck.nextStop+i
  }));
}

// Drivers stage one leg back from an unsecured position. Keep the rest
// of the route intact so a change of road at the Fork is still possible.
export function driverCanRoll(state,truck) {
  if (truck.convoyStatus!=='moving' && truck.convoyStatus!=='staged') return false;
  const stop=truck.nextStop;
  const fork=state.vls[0];
  const bend=state.vls[truck.route==='west'?3:4];
  const gate=(stop===2 || (stop===3 && !truck.committed)) && (fork.owner!=='orelia' || fork.attacked) ? fork :
    stop===3 && !truck.committed && (bend.owner!=='orelia' || bend.attacked) ? bend : null;
  if (gate) {
    if (truck.waitFor!==gate.name) {
      truck.waitFor=gate.name;
      truck.convoyStatus='staged';
      if (!state.units.some(t=>t!==truck && t.alive && t.waitFor===gate.name))
        state.events.push({type:'CONVOY_STAGED',unitId:truck.id,gate:gate.name,x:gate.x,z:gate.z});
    }
    return false;
  }
  truck.convoyStatus='moving';
  truck.waitFor=null;
  if (stop===3 && !truck.committed) {
    truck.committed=true;
    state.events.push({type:'CONVOY_FORK',unitId:truck.id,faction:truck.faction,
      route:truck.route,x:truck.x,z:truck.z});
  }
  return true;
}

export function afterTruckMove(state,truck) {
  if (truck.convoyStatus!=='moving') return;
  const next = truck.waypoints[0];
  if (next) {
    if (next.roadIndex) truck.nextStop=next.roadIndex;
    if (truck.nextStop===3 && !truck.committed) driverCanRoll(state,truck);
    return;
  }
  const exit = (truck.route==='west' ? westRoute : eastRoute).at(-1);
  if (Math.hypot(exit.x-truck.x,exit.z-truck.z)>9) {
    // A disabled vehicle can resume its last route after a repair.
    truck.convoyStatus='held';
    return;
  }
  truck.arrivalTick=state.tick;
  truck.convoyStatus='queued';
  truck.order='IDLE';
  truck.unloadTicks=0;
}

export const unloadSeconds = 18;

// One working pump per depot. A disrupted transfer keeps its progress and
// place in line. A destroyed truck frees the pump on the very same tick.
function serviceYard(state,route,flag,tickRate) {
  const line=state.units.filter(t=>t.isConvoy && t.alive && t.route===route && t.arrivalTick);
  if (!line.length) return;
  const truck=line.reduce((a,b)=>a.arrivalTick<=b.arrivalTick ? a : b);
  const ready=flag.owner==='orelia' && !flag.attacked;
  const status=ready ? 'unloading' : 'blocked';
  if (truck.convoyStatus!==status) {
    state.events.push({type:ready?'CONVOY_UNLOAD':'CONVOY_BLOCKED',unitId:truck.id,
      route,faction:truck.faction,x:truck.x,z:truck.z});
    truck.convoyStatus=status;
  }
  if (!ready) return;
  truck.unloadTicks++;
  truck.unloadLeft=Math.ceil(unloadSeconds-truck.unloadTicks/tickRate);
  if (truck.unloadTicks<unloadSeconds*tickRate) return;
  truck.alive=false;
  truck.convoyStatus='delivered';
  truck.spottedByOrelia=truck.spottedBySeveria=false;
  state.convoy.delivered++;
  state.events.push({type:'CONVOY_DELIVERED',unitId:truck.id,faction:truck.faction,
    route,x:truck.x,z:truck.z});
}

// A screen commits across the lateral road only on confirmed pressure.
// Compare both sectors before pulling a vehicle out of a fight. The home
// defenders remain in place, so feints open a window, not an empty road.
function reinforceBend(state,west,east) {
  if (west.reinforced || east.reinforced) return;
  const pressure=flag=>{
    let strength=flag.owner==='orelia' ? 5 : flag.contested ? 2 : 0;
    for (const u of state.units) {
      if (!u.alive || u.carrierId || u.faction!=='orelia' || !u.spottedBySeveria ||
          Math.hypot(u.x-flag.x,u.z-flag.z)>112) continue;
      strength+=u.isConvoy ? 5 : u.isVehicle ? 2 : 1;
    }
    return strength;
  };
  const w=pressure(west),e=pressure(east);
  if (Math.max(w,e)<3 || Math.abs(w-e)<3 || Math.min(w,e)>=2) return;
  const target=w>e ? west : east;
  const relief=state.units.find(u=>u.alive && (u.typeId==='sga_recon' || u.typeId==='sga_cavalry') &&
    u.x*target.x<0 && !u.immobilized && !u.autoTargetId && !u.waypoints.length && u.moraleState==='Stable');
  if (!relief) return;
  relief.responseRoute=target.road;
  target.reinforced=true;
}

function watchRoads(state,tickRate) {
  const [fork,west,east,mill,cottage]=state.vls;
  const lookout=fork.guarded && fork.owner==='orelia' && !fork.attacked;
  if (state.tick%(tickRate/2)===0) reinforceBend(state,mill,cottage);
  for (const car of state.units) {
    if (!car.responseRoute) continue;
    const right=car.responseRoute==='east';
    const yard=right?east:west, bend=right?cottage:mill;
    if (car.typeId==='sga_ifv') {
      if (!car.alive || Math.hypot(car.x-yard.x,car.z-yard.z)<yard.radius) yard.reserveWarning=false;
    } else if (!car.alive || Math.hypot(car.x-bend.x,car.z-bend.z)<bend.radius) {
      bend.flankWarning=false;
    } else if (lookout && !bend.flankReported) {
      bend.flankWarning=bend.flankReported=true;
      state.events.push({type:'CROSS_ROAD',route:bend.road,x:bend.x,z:bend.z});
    }
  }
  if (lookout && !fork.report) {
    fork.report=(state.seed & 1) ? 'east' : 'west';
    state.events.push({type:'FORK_REPORT',route:fork.report,x:fork.x,z:fork.z});
  }
  const reserve=state.units.find(u=>u.typeId==='sga_ifv' && u.alive);
  if (!reserve || reserve.responseRoute || reserve.immobilized) return;
  if (reserve.recentAttackerId) reserve.holdFire=false;
  const seen=state.units.find(t=>t.isConvoy && t.alive && t.committed && t.spottedBySeveria && Math.abs(t.x)>60);
  // Dispatch before the pump changes hands if a visible escort reaches
  // the access road. Hidden feints and uncommitted truck orders carry no
  // information. A confirmed truck takes priority over the threat report.
  const threatened = yard => yard.owner==='orelia' || yard.attacked ||
    state.units.some(u=>u.alive && !u.carrierId && u.faction==='orelia' && u.spottedBySeveria &&
      !u.isConvoy && Math.hypot(yard.x-u.x,yard.z-u.z)<yard.radius+96);
  const route=seen?.route || (threatened(west) ? 'west' : threatened(east) ? 'east' : null);
  if (!route) return;
  reserve.responseRoute=route;
  if (lookout) {
    const yard=route==='west' ? west : east;
    yard.reserveWarning=true;
    state.events.push({type:'RESERVE_REPORTED',route,x:yard.x,z:yard.z});
  }
}

export function checkConvoy(state,tickRate) {
  watchRoads(state,tickRate);
  serviceYard(state,'west',state.vls[1],tickRate);
  serviceYard(state,'east',state.vls[2],tickRate);
  if (state.campaign) return; // One surviving delivery can still unlock the ford.
  const {delivered,lost} = state.convoy;
  // Losing the escort need not cost the match if the remaining trucks
  // already have a clear route. End only when no two loads can get through.
  let stranded=false;
  if (delivered<2 && lost<2 && state.tick<state.maxTicks) {
    if (state.units.some(u=>u.alive && !u.crewOut && !u.isConvoy && u.faction==='orelia')) return;
    const open=v=>v.owner==='orelia' && !v.attacked;
    const [fork,west,east,mill,cottage]=state.vls;
    const roadOpen=open(fork) && ((open(mill) && open(west)) || (open(cottage) && open(east)));
    const viable=state.units.filter(t=>t.isConvoy && t.alive &&
      (t.committed ? open(t.route==='west'?west:east) : roadOpen));
    if (viable.length+delivered>=2) return;
    stranded=true;
  }
  state.done = true;
  state.phase = 'ended';
  state.winner = delivered>=2 ? 'orelia' : 'severia';
  state.winReason = delivered>=2 ? 'convoy_delivered' : lost>=2 ? 'convoy_lost' : stranded ? 'convoy_stranded' : 'convoy_timeout';
}

export function ambushOrders(state,faction) {
  if (faction!=='severia') return [];
  const orders=[];
  // West is a close fight for the freight office. East has a firing line
  // behind the sandbags. Both can be bypassed by switching before the fork.
  if (state.tick===1) {
    const guard=state.units.find(u=>u.typeId==='sga_breach' && u.alive);
    const office=state.buildings.find(b=>b.id==='bldg_station');
    if (guard && office) orders.push({cmd:'ORDER_UNITS',faction,unitIds:[guard.id],
      orderType:'GARRISON',buildingId:office.id,x:office.x,z:office.z});
  }
  const reserve=state.units.find(u=>u.typeId==='sga_ifv' && u.alive);
  const relief=state.units.find(u=>u.alive && u.responseRoute && (u.typeId==='sga_recon' || u.typeId==='sga_cavalry'));
  if (relief && !relief.waypoints.length && !relief.immobilized && relief.moraleState==='Stable' && !relief.autoTargetId) {
    const bend=state.vls[relief.responseRoute==='west'?3:4];
    if (Math.hypot(relief.x-bend.x,relief.z-bend.z)>bend.radius) {
      const crossing=relief.x*bend.x<0 && Math.abs(relief.x)>50;
      const order={cmd:'ORDER_UNITS',faction,unitIds:[relief.id],orderType:'ATTACK_MOVE'};
      if (crossing) orders.push({...order,x:20,z:-130});
      orders.push({...order,x:bend.x,z:bend.z,objectiveId:bend.id,queue:crossing});
    }
  }
  if (reserve?.responseRoute && !reserve.waypoints.length && !reserve.immobilized &&
      reserve.moraleState==='Stable' && !reserve.autoTargetId) {
    const yard=state.vls[reserve.responseRoute==='west'?1:2];
    if (Math.hypot(yard.x-reserve.x,yard.z-reserve.z)>yard.radius) {
      // Follow the lateral military road behind the depots. A diagonal
      // attack-move here lets a single feint pin the reserve in the
      // middle, where it covers both roads even after committing west.
      const west=reserve.responseRoute==='west';
      const approach=west ? {x:-240,z:-263} : {x:239,z:-275};
      const transferring=Math.abs(reserve.x)<200 && reserve.z < -200;
      if (transferring) orders.push({cmd:'ORDER_UNITS',faction,unitIds:[reserve.id],
        orderType:'MOVE',...approach});
      orders.push({cmd:'ORDER_UNITS',faction,unitIds:[reserve.id],orderType:'ATTACK_MOVE',
        x:yard.x,z:yard.z,objectiveId:yard.id,queue:transferring});
    }
  }
  return orders;
}
