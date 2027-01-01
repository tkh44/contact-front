import { buildingProtection, buildingDamageStage } from './buildingDamage.js';
// A capture ring includes its overlooking buildings and nearby prepared cover.
// This is a map rule: smoke or the presence of hidden enemies must never
// change which sites count, and rubble loses any reach beyond the ring.
import { isInsideBuilding, segmentIntersectsBox2D } from './buildingFootprint.js';
import { EARTHWORKS, workAvailable, earthworkAt } from './earthworks.js';
import { garrisonSites, garrisonSite, buildingIntel, canEnter, GARRISON_CAPACITY } from './garrison.js';
import {
  FORD_BOUNDS, getCrossingAt, getElevationAt, getSpeedMultiplierAt,
  getTerrainTypeAt, isOnBridge, isOnFord, TERRAIN_COVER
} from './mapData.js';
import { isLaurelGate, mapId } from './scenario.js';
import { terrainObstruction } from './terrainSight.js';

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

function overlooks(state,vl,site) {
  const range=distance(site,vl);
  if (range<=vl.radius) return true;
  // Look over the near half of the objective. The flag may itself be
  // inside a grain silo; a view of the apron is what matters there.
  const fraction=.48*vl.radius/range;
  const x=vl.x+(site.x-vl.x)*fraction, z=vl.z+(site.z-vl.z)*fraction;
  for (const b of state.buildings) {
    if (b!==site && !b.passable && b.state!=='rubbled' &&
        segmentIntersectsBox2D(site.x,site.z,x,z,b)) return false;
  }
  const y=getElevationAt(site.x,site.z,state)+Math.min(7.5,(site.stories||0)*2.1);
  return !terrainObstruction(state,{x:site.x,z:site.z,y},{x,z});
}

export function buildingControlsObjective(state,vl,b) {
  if (!b?.garrisonable || b.state==='rubbled') return false;
  // Measure to the nearest point on the facade, including rotated houses.
  const dx=vl.x-b.x, dz=vl.z-b.z, c=Math.cos(b.rotY||0), s=Math.sin(b.rotY||0);
  const x=Math.max(0,Math.abs(dx*c+dz*s)-b.width/2);
  const z=Math.max(0,Math.abs(dz*c-dx*s)-b.depth/2);
  return x*x+z*z<=(vl.radius+6)**2 && overlooks(state,vl,b);
}

// Face across the point toward the enemy approach. The watch sector
// includes the flag even for houses on the opposite side of the road.
function watchApproach(state,vl,x,z,faction) {
  if (isLaurelGate) {
    const dirX = (faction === 'orelia' ? 1 : -1) * (state.campaign?.chapter === 4 ? -1 : 1);
    return Math.atan2(vl.x - x + dirX * vl.radius * .42, vl.z - z);
  }
  const direction=faction==='orelia' ? -1 : 1;
  return Math.atan2(vl.x-x,vl.z-z+direction*vl.radius*.42);
}

export function defaultWindowYaw(state,b,u) {
  if (b?.kind === 'bunker' && Number.isFinite(b.watchYaw)) return b.watchYaw;
  const vl=state.vls.find(v=>buildingControlsObjective(state,v,b));
  return vl ? watchApproach(state,vl,b.x,b.z,u.faction) : Math.atan2(b.x-u.x,b.z-u.z);
}

// The ford's circle ends in the water. Its two authored trench lines and
// flanking shell holes have a sight line down to the crossing. Only the
// earthworks count at this range, never open shoreline or vehicles.
function railFord(state,vl) {
  return mapId==='siversk' && state.fordVersion!==1 && isOnFord(vl.x,vl.z);
}

function workControls(state,vl,work) {
  // Long fortifications can screen an approach from just outside the flag.
  const margin=railFord(state,vl) ? 38 : work?.kind==='trench' ? 23 : 12;
  return work && workAvailable(work,state) && distance(work,vl)<=vl.radius+margin && overlooks(state,vl,work);
}

// This bound also drives the broad phase. Include the full extent of a
// staggered trench beyond its centre, especially at the rail crossing.
export function objectiveControlRange(state,vl) {
  return vl.radius+(railFord(state,vl) ? 49 : 38);
}

export function controlsObjective(state,vl,unit) {
  // The west-bank trenches can cover the bridge, but cannot cut the road.
  if (state.campaign?.bridgeDefense && vl.id==='vl3' && unit.x<vl.x-vl.radius) return false;
  const d2=(unit.x-vl.x)**2+(unit.z-vl.z)**2;
  if (d2<=vl.radius**2) return true;
  if (unit.isVehicle || d2>objectiveControlRange(state,vl)**2) return false;
  if (unit.garrisonBuildingId) {
    return buildingControlsObjective(state,vl,garrisonSite(state,unit.garrisonBuildingId));
  }
  // Passing through a bank on the way to the opposite side is not a
  // defense. Require the team to finish its approach before claiming it.
  if (railFord(state,vl) && (unit.waypoints?.length || unit.speed>.35)) return false;
  return !!workControls(state,vl,earthworkAt(unit.x,unit.z,state));
}

function clearGround(state,x,z,pad) {
  if (isLaurelGate) {
    const c = getCrossingAt(x, z);
    if (c) {
      const across = -(x - c.x) * c.sin + (z - c.z) * c.cos;
      if (Math.abs(across) > Math.max(1, c.halfWidth - 1.5)) return false;
    }
    if (getSpeedMultiplierAt(x, z, 'infantry') <= 0) return false;
  } else {
    const deck = getCrossingAt(x,z,'bridge');
    if (deck && (x < deck.minX+3 || x > deck.maxX-3)) return false;
    if (isOnFord(x,z) && Math.abs(x-FORD_BOUNDS.centerX)>6) return false;
  }
  return getTerrainTypeAt(x,z)!=='water' &&
    !state.buildings.some(b=>!b.passable && b.state!=='rubbled' && isInsideBuilding(b,x,z,pad));
}

// Site yaw uses the map's rotY convention, positive from +X toward +Z.
// Renderers and planners see the same potential sites, regardless of side.
export function objectiveSites(state,vl) {
  const sites=[];
  for (const b of garrisonSites(state)) {
    if (buildingControlsObjective(state,vl,b)) {
      sites.push({kind:'building',buildingId:b.id,x:b.x,z:b.z,rx:b.width/2,rz:b.depth/2,
        yaw:b.rotY,cover:buildingProtection(b),unsafe:buildingDamageStage(b)>=3});
    } else if (!railFord(state,vl) && (b.state==='rubbled' || b.passable) && distance(b,vl)<vl.radius-1) {
      sites.push({kind:'rubble',x:b.x,z:b.z,rx:b.width/2,rz:b.depth/2,yaw:b.rotY,
        cover:b.state==='rubbled' ? .58 : b.cover});
    }
  }
  for (const work of EARTHWORKS) if (workControls(state,vl,work)) sites.push(work);
  for (const p of [...state.props,...state.craters]) {
    if (!p.cover || distance(p,vl)>vl.radius-1) continue;
    // Keep the team beside a solid wreck or wall, rather than in its mesh.
    const angle=isOnBridge(p.x,p.z) ? (p.z<vl.z ? Math.PI : 0) : Math.atan2(p.x-vl.x,p.z-vl.z);
    const offset=p.kind ? p.radius+.8 : 0;
    const x=p.x+Math.sin(angle)*offset, z=p.z+Math.cos(angle)*offset;
    if (Math.hypot(x-vl.x,z-vl.z)>vl.radius-1 || !clearGround(state,x,z,3.5)) continue;
    sites.push({kind:p.kind || 'crater',x,z,rx:3.5,rz:3.5,yaw:0,cover:p.cover});
  }
  return sites;
}

function supportPositions(state,vl) {
  const positions=[];
  // Two files along the parapets or trestle piers. A radial arrangement
  // would put most of the defense in deep water or block the traffic lane.
  const ford=isOnFord(vl.x,vl.z);
  if (ford || isOnBridge(vl.x,vl.z)) {
    for (const side of [-1,1]) {
      const x=vl.x+side*5.5;
      const wreck=state.props.find(p=>p.kind==='wreck_truck' && Math.abs(p.x-x)<4 && distance(p,vl)<vl.radius);
      // Put a wreck between adjacent rows so neither ranks on the model.
      const shift=wreck ? ((wreck.z-vl.z)%8+8)%8-4 : 0;
      for (let row=-3;row<=3;row++) {
        const z=vl.z+row*8+shift;
        if (Math.hypot(x-vl.x,z-vl.z)>=vl.radius-.25) continue;
        positions.push({x,z,kind:ford?'ford':'bridge',cover:ford ? .56 : TERRAIN_COVER.bridge});
      }
    }
    return positions;
  }
  for (const r of [.74,.42]) for (let n=0;n<12;n++) {
    const angle=n*Math.PI/6;
    const x=vl.x+vl.radius*r*Math.sin(angle), z=vl.z+vl.radius*r*Math.cos(angle);
    if (!clearGround(state,x,z,4.8)) continue;
    const kind=getTerrainTypeAt(x,z);
    positions.push({x,z,kind,cover:TERRAIN_COVER[kind] || 0});
  }
  return positions;
}

// Reserve actual destinations, including the paused player's earlier clicks.
// A second squad can share a house but spreading between positions is better.
export function planObjectiveDefense(state,vl,units,planned=[],crossFord=false) {
  if (!units.length) return [];
  const faction=units[0].faction;
  const ids=new Set(units.map(u=>u.id));
  const own=state.units.filter(u=>u.alive && !u.carrierId && u.faction===faction);
  const reserved=[];
  for (const u of own) {
    if (ids.has(u.id)) continue;
    const projected=planned.findLast(c=>c.faction===faction && c.cmd==='ORDER_UNITS' && c.unitIds.includes(u.id));
    const goal=projected && Number.isFinite(projected.x) ? projected : u.waypoints.at(-1);
    reserved.push(goal || u);
    if (goal && earthworkAt(u.x,u.z,state)) reserved.push(u);
  }
  const options=objectiveSites(state,vl);
  const houses=new Map();
  for (const site of options) {
    if (!site.buildingId) continue;
    const b=garrisonSite(state,site.buildingId);
    const intel=buildingIntel(state,b,faction,planned);
    houses.set(b.id,{enemy:intel.enemy,count:intel.inside+intel.reserved});
  }
  const support=supportPositions(state,vl);
  const infantry=options.concat(support);
  const ford=isOnFord(vl.x,vl.z);
  // Larger formations need staging space behind the three prepared sites
  // on each bank. A fourth team should not march through the water to fill
  // an unoccupied trench opposite it.
  const banks=new Map();
  if (!crossFord && railFord(state,vl)) for (const side of [-1,1]) {
    const line=options.filter(p=>p.z*side>0 && earthworkAt(p.x,p.z,state));
    const entry=side>0 ? FORD_BOUNDS.southEntryZ : FORD_BOUNDS.northEntryZ;
    for (const dx of [-60,-48,-36,-24,-12,0,12,24,36,48,60]) {
      const x=vl.x+dx,z=entry+side*26;
      if (!clearGround(state,x,z,4.8) || earthworkAt(x,z,state)) continue;
      const kind=getTerrainTypeAt(x,z);
      line.push({x,z,kind,cover:TERRAIN_COVER[kind]||0,staging:true});
    }
    banks.set(side,line);
  }
  const commands=[];
  const direction=(faction==='orelia' ? -1 : 1) * (state.campaign?.chapter === 4 ? -1 : 1);
  for (const u of own) {
    if (!ids.has(u.id)) continue;
    let best=null, bestScore=-Infinity;
    const foot=canEnter(u);
    // Tanks and wheeled vehicles cover a ford from their own bank. Keep
    // the track itself open for swimming carriers and teams crossing on foot.
    const bank=ford && u.isVehicle && u.mobility!=='amphibious';
    const candidates=bank ? [-14,14,-27,27,-40,40,0].map(dx=>({
      x:vl.x+dx,z:u.z>vl.z ? FORD_BOUNDS.southEntryZ+3 : FORD_BOUNDS.northEntryZ-3,
      cover:Math.abs(dx)===14?.35:dx?.16:0
    })) : !foot || (crossFord && railFord(state,vl)) ? support :
      banks.get(Math.sign(u.z-vl.z)||-direction) ?? infantry;
    for (const site of candidates) {
      const house=houses.get(site.buildingId);
      const home=house && site.buildingId===u.garrisonBuildingId;
      if (house && (house.enemy || (!home && house.count>=GARRISON_CAPACITY))) continue;
      if (u.isVehicle && ((u.mobility==='wheeled' && site.kind==='forest') ||
          site.kind==='cliff' || site.kind==='footbridge' ||
          (u.mobility!=='amphibious' && isOnFord(site.x,site.z)) || earthworkAt(site.x,site.z,state))) continue;
      const range=distance(site,u);
      // Prefer protection on the approach side. A distant house on the
      // enemy side should lose to a trench on this side of the crossroads.
      let score=100*site.cover+(site.unsafe ? -62 : house ? 24 : 0)-.46*range;
      // Use staging only once all eligible fighting positions are taken.
      if (site.staging) score-=120;
      if (home || range<2) score+=35;
      if (house && !home) score-=house.count*44;
      if (u.isVehicle) score+=isLaurelGate ? .6*(site.x-vl.x)*direction : .6*(vl.z-site.z)*direction;
      for (const p of reserved) {
        const separation=distance(site,p);
        if (!house && separation<6.5) score-=400;
        else if (!house && separation<9) score-=85;
        else if (separation<16) score-=8;
      }
      if (score>bestScore) { bestScore=score; best=site; }
    }
    const {x,z,buildingId}=best || vl;
    const facingYaw=watchApproach(state,vl,x,z,faction);
    const cmd={cmd:'ORDER_UNITS',faction,unitIds:[u.id],x,z,facingYaw,
      orderType:buildingId?'GARRISON':'ATTACK_MOVE'};
    if (buildingId) {
      cmd.buildingId=buildingId;
      if (buildingId!==u.garrisonBuildingId) houses.get(buildingId).count++;
    }
    commands.push(cmd);
    reserved.push(cmd);
  }
  return commands;
}
