import { controlsObjective } from './objectiveDefense.js';
import { isAxle, isOrchard, isLaurelGate } from './scenario.js';
// One click can produce multiple sim commands (infantry garrison, armor cover).
// Keep the click boundaries out of the replay and multiplayer wire format.
export class CommandPlan {
  constructor() {
    this.commands = [];
    this.starts = [];
  }

  add(command, continuation = false) {
    if (!continuation || !this.starts.length) this.starts.push(this.commands.length);
    this.commands.push(command);
  }

  group(index) {
    if (!Number.isInteger(index) || index<0 || index>=this.starts.length) return [];
    return this.commands.slice(this.starts[index],this.starts[index+1]);
  }

  remove(index) {
    const count=this.group(index).length;
    if (!count) return;
    this.commands.splice(this.starts[index],count);
    this.starts.splice(index,1);
    for (let i=index;i<this.starts.length;i++) this.starts[i]-=count;
  }

  undo() {
    if (!this.starts.length) return;
    this.commands.length = this.starts.pop();
  }

  // The live worker acknowledges only the prefix it received. Later clicks
  // stay queued with their original undo boundaries for the following tick.
  drain(count = this.commands.length) {
    if (count === this.commands.length) this.starts.length = 0;
    else if (count) {
      let first = 0;
      while (first < this.starts.length && this.starts[first] < count) first++;
      this.starts.splice(0, first);
      for (let i = 0; i < this.starts.length; i++) this.starts[i] -= count;
    }
    return this.commands.splice(0, count);
  }

  project(unit) {
    let hold = unit.holdFire;
    let smoke = unit.smokeCharges > 0 && unit.smokeCooldown <= 0;
    let order;
    let moving = Boolean(unit.waypoints?.length);
    for (const cmd of this.commands) {
      if (!cmd.unitIds?.includes(unit.id)) continue;
      if (cmd.cmd === 'BOARD' || cmd.cmd === 'DISEMBARK') order=cmd.cmd;
      if (cmd.cmd === 'SET_HOLD_FIRE') hold = cmd.holdFire;
      if (cmd.cmd === 'ESCORT') order=cmd.vehicleId ? 'ESCORT' : 'RELEASE';
      if (cmd.cmd === 'POP_UNIT_SMOKE') smoke = false;
      if (cmd.cmd === 'ORDER_UNITS') {
        order = cmd.orderType;
        if (!(cmd.queue && moving) && (order === 'FIRE' || order === 'SMOKE_FIRE' || order === 'ASSAULT' || order === 'RIDE' || order === 'ATTACK_MOVE')) hold = false;
        moving = !['STOP','FIRE','SMOKE_FIRE'].includes(order);
      }
    }
    return {hold, smoke, order};
  }
}

export const objectiveNames = isLaurelGate ? ['Bridgehead','Overlook','Laurel Gate','East Knob','Citadel'] : isAxle ? ['Fork','West Depot','East Silos','Mill Bend','Cottage'] : isOrchard ? ['Junction','Orchard','Depot'] : ['Span','North','Flats','Silo','Ridge','Ford','Farm'];
export function objectiveLabel(index, campaign) {
  if (campaign?.bridgeDefense && index===2) return 'East exit';
  return campaign?.chapter === 2 && index === 5 ? 'Trestle' : objectiveNames[index];
}
export const orderProblems = {
  HALT_FIRST: 'Halt both units before boarding.',
  NO_SEATS: 'Choose infantry that fit the remaining seats.',
  BOARD_UNDER_FIRE: 'Wait for the squad to recover before boarding.',
  BOARD_RANGE: 'Stop on clear ground within 18 m of each other.',
  NO_EXIT: 'Halt on dry ground with room to dismount.',
  NO_ROCKETS: 'No AT rounds. Resupply at a crate or use X up close.',
  NO_CHARGE: 'Select a foot squad with a charge remaining.',
  IMMOBILIZED: 'Immobilized. Move engineers within 14 m.',
  MOVED_OFF: 'Contact moved away. Charge saved.',
  ASSAULT_PINNED: 'Squad suppressed. Charge saved.',
  ESCORTED: 'Assault stopped. Pin nearby defenders first.',
  NO_OFFICER: 'Select a command squad to rally.',
  NO_RALLY_TARGETS: 'No nearby infantry need rallying.',
  RALLY_COOLDOWN: 'Command is preparing the next rally.',
  OUT_OF_RANGE: 'Out of range. Move closer or choose a longer-range weapon.',
  BLOCKED: 'Building or smoke in the way. Press F to check the firing lane.',
  RIDGE: 'Ground blocks the shot. Move onto higher ground.',
  WOODS: 'Trees block the shot. Move to the treeline.',
  NO_CONTACT: 'Target lost. Holding position.',
  NO_WEAPON: 'No suitable weapon or ammo for that target.',
  MIN_RANGE: 'Inside minimum range. Choose a more distant target.',
  NO_SMOKE: 'No smoke rounds left.',
  CREW_ABANDONED: 'Weapon abandoned. Move the surviving crew to safety.',
  NO_ROUTE: 'No clear route. Choose closer ground.',
  TRENCH_FULL: 'Trench full. Choose another section.',
  GARRISON_FULL: 'Building full. Choose another position.',
  GARRISON_UNAVAILABLE: 'Building unavailable. Choose nearby cover.',
  BROKEN: 'Squad retreating. Wait for morale to recover.'
};

export function situation(state, side) {
  const other = side === 'orelia' ? 'severia' : 'orelia';
  const own = state.factions[side], enemy = state.factions[other];
  const margin = own.score - enemy.score;
  return {
    margin,
    territory: own.score + '–' + enemy.score + ' pts',
    flow: margin === 0 ? 'No ticket drain' : margin > 0 ? 'Enemy losing tickets' : 'Losing tickets',
    side: side === 'orelia' ? 'OTF' : 'SGA'
  };
}

// Leave assigned guards alone, even when they are standing still. A unit
// with a pending order belongs to the current plan and is not idle.
export function idleUnits(state, side, pending) {
  const busy = new Set(pending.flatMap(c=>c.unitIds || []));
  return state.units.filter(u=>u.alive && !u.isConvoy && !u.carrierId && u.faction === side && !busy.has(u.id) &&
    u.order === 'IDLE' && !u.waypoints.length && !u.fireOrder && !u.autoTargetId &&
    !u.holdFire && !u.garrisonBuildingId && !u.repairingId && u.speed < .25 &&
    u.moraleState === 'Stable' && !state.vls.some(v=>controlsObjective(state,v,u)));
}
