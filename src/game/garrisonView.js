import { fieldObjective } from './objectiveOrders.js';
import { hudPath } from './hudClip.js';
import { buildingControlsObjective, defaultWindowYaw } from './objectiveDefense.js';
import { objectiveLabel } from './commandPlan.js';
import { garrisonSites, GARRISON_CAPACITY, WATCH_HALF_ANGLE, flankSight, buildingIntel, buildingLabel, canEnter } from './garrison.js';
import { getElevationAt, isInSetupZone } from './mapData.js';
import { shotBlockPoint } from './simCore.js';

const mint = '#95ecc7', amber = '#ffcf77';
const active = (u,b) => u.garrisonBuildingId===b.id || u.breach?.buildingId===b.id;

// The sector is a terrain test at standing eye height, never a query for
// enemies. Only the player's squads, their pending orders and public terrain
// contribute. Smoke and the rubble state can truncate the fan mid-battle.
function drawWatch(ctx,state,b,yaw,project) {
  const origin = { x:b.x,z:b.z,y:getElevationAt(b.x,b.z)+Math.min(7.5,b.stories*2.1),garrisonBuildingId:b.id };
  const start = project(b.x,b.z,1);
  ctx.save();
  ctx.lineJoin = 'round';
  // Bright sector = priority watch. Trace the other openings against
  // terrain too, so a rear approach never looks like an absolute blind spot.
  const survey = (from,to,steps,primary) => {
    const arc = primary ? [start] : [];
    const reach = primary ? 82 : Math.min(82,flankSight(b));
    for (let i=0;i<=steps;i++) {
      const a = yaw + from + (to-from)*i/steps;
      const x=b.x+Math.sin(a)*reach, z=b.z+Math.cos(a)*reach;
      const p=shotBlockPoint(state,origin,{x,z,y:getElevationAt(x,z)}) || {x,z};
      const screen=project(p.x,p.z,.45);
      arc.push(screen);
    }
    hudPath(ctx,arc,primary);
    if (primary) {
      ctx.fillStyle=mint+'13';
      ctx.fill();
    }
    ctx.setLineDash(primary ? [4,4] : [2,5]);
    ctx.lineWidth=1.3;
    ctx.strokeStyle=mint+(primary ? 'cd' : '8f');
    ctx.stroke();
  };
  survey(-WATCH_HALF_ANGLE,WATCH_HALF_ANGLE,28,true);
  if (state.garrisonVersion>=2) survey(WATCH_HALF_ANGLE,2*Math.PI-WATCH_HALF_ANGLE,42,false);
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const [a,len] of [[yaw-.25,12],[yaw,16],[yaw+.25,12]]) {
    const p=project(b.x+Math.sin(a)*len,b.z+Math.cos(a)*len,.65);
    ctx.lineTo(p.x,p.y);
  }
  ctx.lineWidth=4; ctx.strokeStyle='#132321'; ctx.stroke();
  ctx.lineWidth=2; ctx.strokeStyle=mint; ctx.stroke();
  ctx.restore();
}

export function drawGarrison(ctx,state,controls,project,tag) {
  const {side,selected,hoverId,drag,targeting,pending=[],showFloors} = controls;
  if (state.phase!=='battle' && state.phase!=='deploy') return;
  const own=state.units.filter(u=>u.alive && u.faction===side && selected.has(u.id));
  const inspecting=!targeting || targeting==='ASSAULT';
  for (const b of garrisonSites(state)) {
    if (!b.garrisonable || b.state==='rubbled') continue;
    const hover = inspecting && hoverId===b.id;
    const inside=own.find(u=>active(u,b));
    const turning = drag?.buildingId===b.id;
    const p=project(b.x,b.z,1.5);
    if (p.visible===false) continue;
    if (b.kind==='fob' && state.phase==='deploy' && !isInSetupZone(side,b.x,b.z,state.campaign)) {
      if (hover) tag(p,b.name+' · Outside deployment zone',amber,false,28);
      continue;
    }
    if (turning && own.some(canEnter)) drawWatch(ctx,state,b,drag.facingYaw,project);
    else if (hover && !inside && !drag && own.some(canEnter)) {
      const u=own.find(canEnter);
      drawWatch(ctx,state,b,defaultWindowYaw(state,b,u),project);
    } else if (inside?.garrisonBuildingId && !targeting && !drag && (!hoverId || hover)) {
      const plan = pending.findLast(c=>c.buildingId===b.id && c.unitIds?.includes(inside.id) && Number.isFinite(c.facingYaw));
      drawWatch(ctx,state,b,plan?.facingYaw ?? inside.windowYaw ?? inside.hullYaw,project);
    }
    if (drag || !inspecting) continue;
    if (hover || inside) {
      const intel=buildingIntel(state,b,side,pending);
      const risk=intel.enemy || intel.progress!==null;
      const index=state.vls.findIndex(v=>fieldObjective(state,v) && buildingControlsObjective(state,v,b));
      const label = buildingLabel(b,intel,hover && targeting==='ASSAULT') +
        (index>=0 && !risk && !targeting && !b.name.includes(objectiveLabel(index,state.campaign)) ? ' · Holds '+objectiveLabel(index,state.campaign) : '');
      // Keep the activity line clear of the interior and the men at windows.
      const edge=Math.max(...[-1,1].flatMap(i=>[-1,1].map(j=>
        Math.abs(p.y-project(b.x+i*b.width/2,b.z+j*b.depth/2,1.5).y))));
      tag(p,label,risk?amber:mint,false,Math.min(160,Math.max(24,edge+10)));
    } else if (b.kind==='fob' && own.some(canEnter) && !targeting) {
      const intel=buildingIntel(state,b,side,pending);
      const count=intel.inside+'/'+GARRISON_CAPACITY+(intel.reserved ? ' +'+intel.reserved : '');
      tag(p,intel.enemy?'FOB · HOSTILE':'FOB  '+count,intel.enemy?amber:mint,false,23);
    } else if (showFloors && b.kind!=='fob') {
      // During a cutaway or assault scan, put a single unobtrusive digit on
      // unoccupied roofs. Detailed occupancy is confined to the hover label.
      ctx.save();
      ctx.font='700 13px monospace';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillStyle='#12221fe0';
      ctx.fillRect(p.x-9,p.y-10,18,20);
      ctx.fillStyle='#ffe3a3'; ctx.fillText(String(b.stories),p.x,p.y);
      ctx.restore();
    }
  }
}
