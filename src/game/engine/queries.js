import { SpatialIndex } from './spatial.js';

// Derived data only. Identity remains valid for the tick after the command
// barrier. Positions have a shorter lifetime, one read-only system pass.
export class EntityQueries {
  constructor() {
    this.byId = new Map();
    this.positions = new SpatialIndex();
    this.slots = [];
    this.results = [];
  }

  bind(rows) {
    this.rows = rows;
    this.byId.clear();
    // First occurrence wins, as with Array.find on old replay rosters.
    for (const row of rows) if (!this.byId.has(row.id)) this.byId.set(row.id,row);
  }

  beginPass() {
    this.fresh = false;
  }

  // No officer or support request means no work for that pass.
  get index() {
    if (!this.fresh) {
      this.positions.rebuild(this.rows);
      this.fresh = true;
    }
    return this.positions;
  }

  // Scratch result is borrowed only until the next query. Exact distance,
  // faction, status and visibility predicates belong to the caller.
  nearby(point, radius) {
    this.index.query(point.x,point.z,radius,this.slots);
    const out = this.results;
    out.length = this.slots.length;
    for (let i=0; i<out.length; i++) out[i] = this.rows[this.slots[i]];
    return out;
  }
}
