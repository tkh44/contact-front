import { isOrdnance, GUARD_AMMO } from './crewWeapons.js';
import { ROOF_LOAD } from './weaponStations.js';
import { redistribute } from './individualAmmo.js';
import { isWaterAt, getCrossingAt } from './mapData.js';

export const STOCK=180;
export const REACH=16;
export function supplyTruck(faction) {
  return Object.freeze({
    id:(faction==='orelia'?'otf_':'sga_')+'supply', faction, variant:'supply', modelKey:'supply',
    category:'vehicle', mobility:'wheeled', isVehicle:true, cost:85,
    name:'6×6 ammunition truck', shortName:'Supply', weapons:'Unarmed',
    role:'Halt both units within '+REACH+' m to transfer ammo · One team each second',
    squadSize:1, maxHp:96, baseMorale:76, armor:Object.freeze({front:6,side:4,rear:3}),
    moveSpeed:9, sprintSpeed:11, reverseSpeed:4, sightRange:70, stealth:.03,
    maxAmmo:0, atgmAmmo:0, mainRange:0, smokeCharges:0, turretTraverse:0
  });
}

function stopped(u) {
  return u.alive && !u.abandoned && !u.carrierId && !u.isConvoy && u.speed<.1 &&
    !u.waypoints.length && !u.stunnedTicks && u.suppression<65 &&
    !['Panicked','Routed','Pinned','Cowering'].includes(u.moraleState);
}

function reachable(state,truck,u,clear) {
  const dx=u.x-truck.x,dz=u.z-truck.z;
  if (Math.hypot(dx,dz)>REACH || !clear(state,truck,u)) return false;
  for(let i=1;i<8;i++) {
    const x=truck.x+dx*i/8,z=truck.z+dz*i/8;
    if (isWaterAt(x,z) && !getCrossingAt(x,z)) return false;
  }
  return true;
}

// Same prices as static ammunition caches, with just one package per
// second and one recipient. Fill whichever magazine is running lowest.
function deliver(state,truck,u,def,coaxLoad) {
  const piece=isOrdnance(u),tank=u.modelKey==='tank',heavy=piece||tank;
  let best=null;
  function offer(field,max,step,price) {
    if (!max || u[field]>=max || price>truck.stock) return;
    const fill=u[field]/max;
    if (!best || fill<best.fill) best={field,fill,price,amount:Math.min(max-u[field],step,Math.floor(truck.stock/price))};
  }
  offer('ammo',u.maxAmmo,heavy?2:24,heavy?6:1);
  offer('rockets',u.maxRockets,1,18);
  offer('atgmAmmo',u.maxAtgmAmmo,1,25);
  if (tank) {
    offer('coaxAmmo',coaxLoad,12,1);
    offer('roofAmmo',ROOF_LOAD,8,1);
  }
  if (piece) {
    offer('crewSmoke',def.maxCrewSmoke,1,6);
    offer('guardAmmo',GUARD_AMMO,8,1);
  }
  if (!best) return false;
  const {field,amount,price}=best;
  truck.stock-=amount*price;
  u[field]+=amount;
  if (u.burstStore===field) redistribute(u);
  truck.supplyingId=u.id;
  state.events.push({type:'SUPPLY_DROP',unitId:u.id,truckId:truck.id,faction:u.faction,
    field,amount,remaining:truck.stock,x:u.x,y:u.y,z:u.z});
  return true;
}

export function stepLogistics(state,hz,clear,definition,coaxLoad) {
  const units=state.units;
  for(const truck of units) {
    if (truck.variant!=='supply') continue;
    if (!truck.stock || !stopped(truck)) {
      truck.supplyingId=null;
      truck.unloadTicks=0;
      continue;
    }
    if (++truck.unloadTicks<hz) continue;
    truck.unloadTicks=0;
    truck.supplyingId=null;
    for(let i=0;i<units.length;i++) {
      const index=(truck.supplyCursor+i)%units.length;
      const u=units[index];
      if (u.faction!==truck.faction || u.variant==='supply' || !stopped(u) || !reachable(state,truck,u,clear)) continue;
      if (deliver(state,truck,u,definition(u.typeId),coaxLoad)) {
        truck.supplyCursor=(index+1)%units.length;
        break;
      }
    }
  }
}
