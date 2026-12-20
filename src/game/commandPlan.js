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

  undo() {
    if (!this.starts.length) return;
    this.commands.length = this.starts.pop();
  }

  drain() {
    this.starts.length = 0;
    return this.commands.splice(0);
  }

  project(unit) {
    let hold = unit.holdFire;
    let smoke = unit.smokeCharges > 0 && unit.smokeCooldown <= 0;
    let order;
    let moving = Boolean(unit.waypoints?.length);
    for (const cmd of this.commands) {
      if (!cmd.unitIds?.includes(unit.id)) continue;
      if (cmd.cmd === 'SET_HOLD_FIRE') hold = cmd.holdFire;
      if (cmd.cmd === 'POP_UNIT_SMOKE') smoke = false;
      if (cmd.cmd === 'ORDER_UNITS') {
        order = cmd.orderType;
        if (!(cmd.queue && moving) && (order === 'ASSAULT' || order === 'ATTACK_MOVE')) hold = false;
        moving = order !== 'STOP';
      }
    }
    return {hold, smoke, order};
  }
}

export const objectiveNames = ['Span','North','Flats','Silo','Ridge','Ford'];
export const orderProblems = {
  NO_WEAPON: 'No suitable weapon or ammo for that target.',
  MIN_RANGE: 'Too close for missiles. Pull back first.',
  NO_ROUTE: 'No clear route. Choose closer ground.',
  GARRISON_FULL: 'Building full. Choose another position.',
  GARRISON_UNAVAILABLE: 'Building unavailable. Choose nearby cover.',
  BROKEN: 'Squad is retreating until morale recovers.'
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
