// Opening orders are ordinary player commands. Once accepted there is no AI
// controlling the platoon, and the usual pause, undo and replay rules apply.
export const openings = [
  { id: 'span', name: 'Take the span', detail: 'Push armor up the highway. Cover both approaches with infantry.' },
  { id: 'ford', name: 'Western flank', detail: 'Reinforce the scouts at the ford. Keep heavy armor on the highway.' },
  { id: 'bank', name: 'Hold the bank', detail: 'Secure nearby objectives and cover the crossing from your own bank.' }
];

export function openingOrders(state, faction, kind, pending, committed) {
  const south = faction === 'orelia';
  const sign = south ? 1 : -1;
  const [span, north, flats, silo, ridge, ford] = state.vls;
  const home = south ? silo : flats;
  const approach = south ? {x: 0, z: 68} : north;
  const flank = south ? {x: -295, z: 80} : {x: -310, z: -88};
  const hold = kind === 'bank';
  const west = kind === 'ford';
  const groups = new Map();
  const assigned = new Set(committed);
  for (const cmd of pending) for (const id of cmd.unitIds || []) assigned.add(id);
  for (const u of state.units) {
    if (u.faction !== faction || !u.alive || assigned.has(u.id) || u.waypoints.length ||
        u.garrisonBuildingId || u.repairingId || u.holdFire || u.firingRevealTicks > 0 ||
        u.suppression > 25 || u.moraleState !== 'Stable' || u.order !== 'IDLE') continue;
    let goal;
    if (u.variant === 'scout' || u.mobility === 'amphibious') goal = hold ? flank : ford;
    else if (u.modelKey === 'atgm') goal = home;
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
  return [...groups].map(([goal, unitIds]) => ({
    cmd: 'ORDER_UNITS', faction, orderType: 'ATTACK_MOVE', unitIds,
    x: goal.x, z: goal.z, facingYaw: sign > 0 ? Math.PI : 0
  }));
}
