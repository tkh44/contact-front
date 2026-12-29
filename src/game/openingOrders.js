import { PONTOON_BOUNDS } from './mapData.js';
import { SIM_TICK_RATE } from './simCore.js';
import { riverCenterZ } from './laurelGateData.js';
import { strikeProfile } from './strikeProfile.js';
import { isAxle, isOrchard, isLaurelGate } from './scenario.js';
// Opening orders are ordinary player commands. Once accepted there is no AI
// controlling the platoon, and the usual pause, undo and replay rules apply.
export const openings = isLaurelGate ? [
  { id: 'highline_hook', name: 'Highline Hook', detail: 'Send the column up Highline. Scouts and the missile team hold the Riverfront.' },
  { id: 'gorge_breach', name: 'Gorge Breach', detail: 'Engineers secure the Riverfront. Breach teams flank through the north woods as the tank advances under smoke if available.' },
  { id: 'double_envelopment', name: 'Double Envelopment', detail: 'Recon takes the Riverfront. Armor circles over Highline while scouts and rifles follow Mynatt Ravine.' }
] : isAxle ? [
  {id:'fork',name:'Secure fork',detail:'Take the church and nearby houses. Watch for patrol reports before choosing a road.'},
  {id:'west',name:'Scout west',detail:'Armor and scouts stop at the mill bend. Infantry hold the Fork. Order the push to West Depot when ready.'},
  {id:'east',name:'Scout east',detail:'Armor and scouts stop near Canal Cottage. Infantry hold the Fork. Order the push to East Silos when ready.'}
] : isOrchard ? [
  { id: 'secure', name: 'Secure two', detail: 'Scouts take the near flag. Infantry take cover overlooking the Junction. Armor supports them. Mortars stay back.' },
  { id: 'flank', name: 'Wide flank', detail: 'Take both farms with scouts, rifles and armor. Cover the Junction with the gun team.' },
  { id: 'guard', name: 'Hold close', detail: 'Gather at the near flag. Leave scouts there, then send the rest to the Junction.' }
] : [
  { id: 'span', name: 'Take the span', detail: 'Push armor up the highway. Cover both approaches with infantry.' },
  { id: 'ford', name: 'Western flank', detail: 'Reinforce the scouts at the ford. Keep heavy armor on the highway.' },
  { id: 'pontoon', name: 'East pontoon', detail: 'Armor crosses below Pine Ridge. Rifles follow on foot. Hold the highway with the rest.' },
  { id: 'bank', name: 'Hold the bank', detail: 'Secure nearby objectives and cover the crossing from your own bank.' }
];

export const gateDefensePlans = [
  {id:'dig_in', name:'Dig in', detail:'Use intact bunkers, trenches and nearby cover at the Gate. Armor watches from the east. Mortars stay put.'},
  {id:'screen', name:'Foot screen', detail:'Move infantry into cover around the Gate. Keep vehicles back for your orders.'},
  {id:'reserve', name:'Keep reserve', detail:'Cover the Gate with rifle and support teams. Hold armor and specialists in reserve.'}
];

export function openingOrders(state, faction, kind, pending, committed) {
  const defending = state.campaign?.chapter === 4 ||
    (isLaurelGate && faction === 'severia' && gateDefensePlans.some(p=>p.id===kind));
  const south = faction === 'orelia';
  const sign = south ? 1 : -1;
  const [span, north, flats, silo, ridge, ford, farm] = state.vls;
  const near = south ? north : flats;
  const far = south ? flats : north;
  const home = south ? silo : flats;
  const approach = south ? {x: 0, z: 68} : north;
  const flank = south ? {x: -295, z: 80} : {x: -310, z: -88};
  const hold = kind === 'bank';
  const west = kind === 'ford';
  const groups = new Map();
  const eastLanding = { x: PONTOON_BOUNDS.centerX, z: south ? -85 : 93 };
  const assigned = new Set(committed);
  // Opening plans must not pull a carrier away from its boarding file.
  for (const u of state.units) if (u.boardTargetId) assigned.add(u.boardTargetId);
  for (const cmd of pending) for (const id of cmd.unitIds || []) assigned.add(id);
  for (const u of state.units) {
    // A gun position is deliberate. A general advance must not pack up
    // the tube or drag a stationary gun out of its firing lane.
    if (u.isConvoy || u.crewWeapon === 'mortar' || u.crewWeapon === 'gun') continue;
    if (u.faction !== faction || !u.alive || u.carrierId || u.boardTargetId || u.pickupTeamId || u.autoDeploy ||
        assigned.has(u.id) || u.waypoints.length ||
        u.garrisonBuildingId || u.repairingId || u.holdFire || u.firingRevealTicks > 0 ||
        u.suppression > 25 || u.moraleState !== 'Stable' || u.order !== 'IDLE') continue;
    let goal;
    if (defending) {
      if (kind === 'screen' && u.isVehicle) continue;
      if (kind === 'reserve' && !['rifle','support','breach'].some(role=>u.typeId.endsWith('_'+role))) continue;
      goal = state.vls.find(v=>v.id==='vl3');
    } else if (isLaurelGate) {
      const [vl1, vl2, vl3, vl4] = state.vls;
      if (kind === 'highline_hook') {
        goal = (u.modelKey === 'atgm' || u.variant === 'scout') ? vl1 : vl2;
      } else if (u.variant === 'scout' || u.typeId === 'otf_rifle') {
        goal = vl4;
      } else if (kind === 'gorge_breach') {
        if (['btr', 'ifv', 'atgm'].includes(u.modelKey)) goal = vl2;
        else if (!groups.has(vl1) && (south ? u.variant === 'engineer' : u.modelKey === 'breach')) goal = vl1;
        else goal = vl3;
      } else {
        goal = u.variant === 'recon' ? vl1 : vl2;
      }
    } else if (isAxle) {
      const screen = u.isVehicle || u.variant === 'scout';
      goal = !screen || kind === 'fork' ? span : state.vls.find(v=>v.road===kind) || span;
    } else if (isOrchard) {
      if (kind === 'guard' || u.variant === 'scout') goal = near;
      else if (kind === 'flank' && (u.isVehicle || (u.modelKey === 'infantry' && !u.variant))) goal = far;
      else goal = span;
    } else if (kind === 'pontoon' && (u.modelKey === 'tank' || u.variant === 'recon' ||
        (u.modelKey === 'infantry' && !u.variant))) goal = eastLanding;
    else if (u.variant === 'scout' || u.mobility === 'amphibious') goal = hold ? flank : ford;
    else if (south && u.variant === 'support') goal = farm;
    else if (u.modelKey === 'atgm') goal = home;
    else if (south && u.modelKey === 'btr' && !u.variant) goal = {x:0, z:110};
    else if (u.variant === 'recon') goal = south ? home : ridge;
    else if (u.isOfficer || u.variant === 'engineer') goal = approach;
    else if (west && !u.isVehicle && u.variant !== 'support') goal = ford;
    else if (u.variant === 'support') goal = west ? flank : approach;
    else if (hold) goal = u.isVehicle ? approach : home;
    else if (west) goal = approach;
    else goal = span;
    if (!groups.has(goal)) groups.set(goal, []);
    groups.get(goal).push(u.id);
  }
  const orders = [...groups].flatMap(([goal, unitIds]) => {
    const move = {
      cmd: 'ORDER_UNITS', faction, orderType: 'ATTACK_MOVE', unitIds,
      x: goal.x, z: goal.z, ...(goal.id ? {objectiveId:goal.id} : {}),
      facingYaw: isLaurelGate ? (south ? Math.PI * 0.5 : -Math.PI * 0.5) : (sign > 0 ? Math.PI : 0)
    };
    // Let the objective planner place teams among surviving cover. Never
    // march a returning column through the original assault waypoints.
    if (defending) return [{...move,orderType:'MOVE',facingYaw:-Math.PI/2}];
    if (isLaurelGate) {
      if (!south) return [move];
      // Formation offsets can put the outer file on the cliff. Follow the
      // road in single file, then let objective defense spread the group.
      const bends = goal.id === 'vl2' ? [[-385, -120], [-340, -225], [-200, -242], [-35, -214]]
        : goal.id === 'vl3' ? [[-204, 10], [-85, 6], [-28, 6]]
        : goal.id === 'vl4' ? [[-295, 212], [-110, 212], [135, 208]] : null;
      if (bends) {
        const legs = unitIds.flatMap(id => {
          const u = state.units.find(unit => unit.id === id);
          const crossTownBridge = goal.id === 'vl4' && u.z < riverCenterZ(u.x);
          // Enter the highway west of the lodge when coming off the northern
          // slope. The direct diagonal puts armor in the infantry column.
          const joinHighway = goal.id === 'vl3' && u.isVehicle && u.z < -75;
          // Keep the breach teams and their officer out of the tank's lane.
          // Move quickly through the woods, then attack from the last bend.
          const flankGate = goal.id === 'vl3' && !u.isVehicle;
          const path = flankGate ? [[-210, -42], [-110, -62], [-36, -37]]
            : crossTownBridge ? [[-368, 178], [-365, 196], [-361, 214], ...bends]
            : joinHighway ? [[-235, 10], ...bends] : bends;
          return path.map(([x, z], index) => ({
            ...move, objectiveId: undefined, unitIds: [id], x, z, queue: index > 0,
            orderType: (flankGate || goal.id === 'vl4' && x < 0 || goal.id === 'vl2' && x < -100 ||
              joinHighway && index === 0) ? 'FAST_MOVE' : 'ATTACK_MOVE'
          }));
        });
        return [...legs, { ...move, queue: true }];
      }
      return [move];
    }
    if (isAxle) return [move];
    if (!isOrchard || goal !== far) return [move];
    // The direct diagonal exposes armor to the center road. Pass behind
    // the trees before turning toward the far flag.
    return [{ ...move, objectiveId:undefined, x: 175 * sign, z: 155 * sign }, { ...move, queue: true }];
  });
  if (isLaurelGate && south && kind === 'gorge_breach' && groups.has(state.vls[2])) {
    const support = state.factions[faction].offmap;
    const reserved = pending.some(c => c.cmd === 'CALL_OFFMAP' && c.strikeKind === 'smoke' && c.faction === faction);
    if (support.smoke > 0 && support.smokeCooldown <= 0 && !reserved) {
      // Estimate road time at 8 m/s plus five seconds for turning and
      // acceleration. Keep the screen up as infantry reach the north woods.
      const column = groups.get(state.vls[2]);
      const lead = state.units.find(u => column.includes(u.id) && u.isVehicle);
      const approach = !lead ? 0 : lead.z < -75
        ? Math.hypot(lead.x + 235, lead.z - 10) + 191
        : Math.hypot(lead.x + 204, lead.z - 10) + 160;
      const impactSec = lead ? Math.min(60, Math.max(8, Math.round(approach / 8) + 5)) : 60;
      const delayTicks = (impactSec - strikeProfile(faction, 'smoke').delaySec) * SIM_TICK_RATE;
      orders.push({ cmd: 'CALL_OFFMAP', faction, unitIds: [], strikeKind: 'smoke', x: 0, z: 6, delayTicks });
    }
  }
  return orders;
}
