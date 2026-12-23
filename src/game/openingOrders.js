import { isAxle, isOrchard } from './scenario.js';
// Opening orders are ordinary player commands. Once accepted there is no AI
// controlling the platoon, and the usual pause, undo and replay rules apply.
export const openings = isAxle ? [
  {id:'west',name:'Escort west',detail:'Send the advance guard along the west road. Infantry secure the Fork. Dispatch trucks separately.'},
  {id:'east',name:'Escort east',detail:'Screen the east road with light vehicles. Infantry secure the Fork. Dispatch trucks separately.'},
  {id:'fork',name:'Secure fork',detail:'Bring your escort to the fork before choosing a road. All trucks wait for your orders.'}
] : isOrchard ? [
  { id: 'secure', name: 'Secure two', detail: 'Scouts take the near flag. Infantry take cover overlooking the Junction. Armor supports them. Mortars stay back.' },
  { id: 'flank', name: 'Wide flank', detail: 'Take both farms with scouts, rifles and armor. Cover the Junction with the gun team.' },
  { id: 'guard', name: 'Hold close', detail: 'Gather at the near flag. Leave scouts there, then send the rest to the Junction.' }
] : [
  { id: 'span', name: 'Take the span', detail: 'Push armor up the highway. Cover both approaches with infantry.' },
  { id: 'ford', name: 'Western flank', detail: 'Reinforce the scouts at the ford. Keep heavy armor on the highway.' },
  { id: 'bank', name: 'Hold the bank', detail: 'Secure nearby objectives and cover the crossing from your own bank.' }
];

export function openingOrders(state, faction, kind, pending, committed) {
  const south = faction === 'orelia';
  const sign = south ? 1 : -1;
  const [span, north, flats, silo, ridge, ford] = state.vls;
  const near = south ? north : flats;
  const far = south ? flats : north;
  const home = south ? silo : flats;
  const approach = south ? {x: 0, z: 68} : north;
  const flank = south ? {x: -295, z: 80} : {x: -310, z: -88};
  const hold = kind === 'bank';
  const west = kind === 'ford';
  const groups = new Map();
  const assigned = new Set(committed);
  for (const cmd of pending) for (const id of cmd.unitIds || []) assigned.add(id);
  for (const u of state.units) {
    // A gun position is deliberate. A general advance must not pack up
    // the tube or drag a stationary gun out of its firing lane.
    if (u.isConvoy || u.crewWeapon === 'mortar' || u.crewWeapon === 'gun') continue;
    if (u.faction !== faction || !u.alive || u.carrierId || assigned.has(u.id) || u.waypoints.length ||
        u.garrisonBuildingId || u.repairingId || u.holdFire || u.firingRevealTicks > 0 ||
        u.suppression > 25 || u.moraleState !== 'Stable' || u.order !== 'IDLE') continue;
    let goal;
    if (isAxle) {
      const screen = u.isVehicle || u.variant === 'scout';
      goal = !screen || kind === 'fork' ? span : kind === 'west' ? north : flats;
    } else if (isOrchard) {
      if (kind === 'guard' || u.variant === 'scout') goal = near;
      else if (kind === 'flank' && (u.isVehicle || (u.modelKey === 'infantry' && !u.variant))) goal = far;
      else goal = span;
    } else if (u.variant === 'scout' || u.mobility === 'amphibious') goal = hold ? flank : ford;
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
  return [...groups].flatMap(([goal, unitIds]) => {
    const move = {
      cmd: 'ORDER_UNITS', faction, orderType: 'ATTACK_MOVE', unitIds,
      x: goal.x, z: goal.z, ...(goal.id ? {objectiveId:goal.id} : {}), facingYaw: sign > 0 ? Math.PI : 0
    };
    if (isAxle && goal !== span) {
      const westbound = goal === north;
      const via = westbound ? {x:-122,z:-48} : {x:140,z:-66};
      return [{...move,...via,objectiveId:undefined}, {...move,queue:true}];
    }
    if (!isOrchard || goal !== far) return [move];
    // The direct diagonal exposes armor to the center road. Pass behind
    // the trees before turning toward the far flag.
    return [{ ...move, objectiveId:undefined, x: 175 * sign, z: 155 * sign }, { ...move, queue: true }];
  });
}
