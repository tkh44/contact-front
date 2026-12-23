// Broken Axle is a fixed force mission. The haulers use ordinary vehicle
// movement, visibility and damage, but follow only the marked freight roads.
import { westRoute, eastRoute } from './axleData.js';

export const escortLoadouts = Object.freeze({
  orelia: Object.freeze(['otf_command','otf_rifle','otf_scout','otf_cavalry','otf_ifv','otf_engineer','otf_mortar_he','otf_mortar_smoke']),
  severia: Object.freeze(['sga_rifle','sga_scout','sga_support','sga_recon'])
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
  sga_rifle:[160,-104], sga_scout:[-151,-49], sga_support:[-231,-180], sga_recon:[-192,-143]
};
// A rematch can put the stronger ambush on the other road. The replay's
// existing seed selects the positions before either side receives orders.
const easternAmbush = {
  sga_rifle:[-129,-86], sga_scout:[155,-46], sga_support:[276,-150], sga_recon:[193,-116]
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
  if (!truck) return;
  if (cmd.action==='hold') {
    if (truck.convoyStatus==='moving') {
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

export function afterTruckMove(state,truck) {
  if (truck.convoyStatus!=='moving') return;
  const next = truck.waypoints[0];
  if (next) {
    if (next.roadIndex) truck.nextStop=next.roadIndex;
    if (truck.nextStop>2 && !truck.committed) {
      truck.committed=true;
      state.events.push({type:'CONVOY_FORK',unitId:truck.id,faction:truck.faction,
        route:truck.route,x:truck.x,z:truck.z});
    }
    return;
  }
  const exit = (truck.route==='west' ? westRoute : eastRoute).at(-1);
  if (Math.hypot(exit.x-truck.x,exit.z-truck.z)>9) {
    // A disabled vehicle can resume its last route after a repair.
    truck.convoyStatus='held';
    return;
  }
  truck.alive=false;
  truck.convoyStatus='delivered';
  truck.spottedByOrelia=truck.spottedBySeveria=false;
  state.convoy.delivered++;
  state.events.push({type:'CONVOY_DELIVERED',unitId:truck.id,faction:truck.faction,
    route:truck.route,x:truck.x,z:truck.z});
}

export function checkConvoy(state) {
  const {delivered,lost} = state.convoy;
  if (delivered<2 && lost<2 && state.tick<state.maxTicks) return;
  state.done = true;
  state.phase = 'ended';
  state.winner = delivered>=2 ? 'orelia' : 'severia';
  state.winReason = delivered>=2 ? 'convoy_delivered' : lost>=2 ? 'convoy_lost' : 'convoy_timeout';
}

// Leave infantry covering the two roads. Only the scout car can switch
// sectors. It must see the convoy (or receive a spotter report) to commit.
export function ambushOrders(state,faction) {
  if (faction!=='severia') return [];
  const car = state.units.find(u=>u.alive && u.typeId==='sga_recon');
  if (!car || car.waypoints.length || car.autoTargetId || car.immobilized || car.moraleState!=='Stable') return [];
  const contact = state.units.find(t=>t.isConvoy && t.alive && t.spottedBySeveria && t.committed);
  if (!contact || Math.abs(contact.x)<60 || Math.sign(car.x)===Math.sign(contact.x)) return [];
  const side = Math.sign(contact.x);
  return [{cmd:'ORDER_UNITS', faction, unitIds:[car.id], orderType:'ATTACK_MOVE',
    x:side*243, z:-176}];
}
