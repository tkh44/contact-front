// A fixed, deliberately over-budget exhibition. Only the initial formation is
// synthetic. Combat, spotting, movement and support use the solo rules.
import { createGameState, SIM_TICK_RATE } from './simCore.js';
import { getElevationAt } from './mapData.js';
import { soloRules } from './soloRules.js';

export const STRESS_SEED = 2026;
export const STRESS_TICKS = 30 * SIM_TICK_RATE;
export const STRESS_VIEWS = [
  {name:'Battle line',height:300},
  {name:'Junction',height:102},
  {name:'Overview',height:415}
];

const ranks = ['rifle','tank','rifle','support','rifle','ifv','breach','rifle',
  'tank','rifle','breach','ifv','rifle','support','rifle','tank','rifle'];
function roster(prefix) {
  const troops=ranks.map(type=>prefix+'_'+type);
  return [...troops,prefix+'_mortar_he',prefix+'_mortar_smoke'];
}

export function orchardStress() {
  const state=createGameState({...soloRules('orchard'),seed:STRESS_SEED,budget:5000,
    oreliaLoadout:roster('otf'),severiaLoadout:roster('sga'),autoStartBattle:true});
  if (state.mapId!=='orchard' || state.units.length!==2*ranks.length) throw Error('Orchard stress roster mismatch');
  for (const [index,u] of state.units.entries()) {
    const side=u.faction==='orelia'?1:-1;
    const x=(index%ranks.length-8)*16, z=side*44, yaw=side===1?Math.PI:0;
    Object.assign(u,{x,z,y:getElevationAt(x,z,state),hullYaw:yaw,turretYaw:yaw,targetFacingYaw:yaw});
    if (u.roofAmmo) u.roofYaw=yaw;
    for (const s of u.soldiers) {
      s.worldX=x+s.offsetX;
      s.worldZ=z+s.offsetZ;
    }
  }
  return state;
}

// The same orders arrive on the same ticks, regardless of the display rate.
// Both commanders are scripted. Individual fire and reactions remain automatic.
export function stressOrders(state) {
  const second=state.tick/SIM_TICK_RATE;
  if (second===0 || second===18) {
    return state.units.filter(u=>u.alive && !u.immobilized && u.variant!=='support').map(u=>({
      cmd:'ORDER_UNITS',faction:u.faction,unitIds:[u.id],orderType:'ATTACK_MOVE',
      x:u.x,z:(u.faction==='orelia'?-1:1)*(u.isVehicle?-18:second===0?24:60)
    }));
  }
  if (second===3) return [{cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'he',x:-48,z:-31,axis:2}];
  if (second===9) return [{cmd:'CALL_OFFMAP',faction:'severia',strikeKind:'he',flight:'strafe',x:0,z:25,axis:2}];
  if (second===17) return [{cmd:'CALL_OFFMAP',faction:'orelia',strikeKind:'smoke',x:48,z:-4}];
  return [];
}
