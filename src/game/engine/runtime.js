import { EntityQueries } from './queries.js';

// The rules module declares replay order once. A world pass runs once,
// an entity pass visits the fixed roster in source order. Test eligibility
// at the moment a slot is reached: earlier slots can kill or eject later ones.
function compile(passes) {
  const names = new Set();
  const steps = passes.map(({name, run, each, spatial}) => {
    if (!name || names.has(name) || (run != null && each != null) || typeof (run ?? each) !== 'function')
      throw new TypeError('Invalid or duplicate system ' + name);
    names.add(name);
    if (each) {
      if (spatial) throw new TypeError('Spatial queries require a stationary world pass');
      return (state, entities) => {
        const rows = entities.rows;
        for (let i=0; i<rows.length; i++) each(state, rows[i], entities.byId);
      };
    }
    if (spatial) return (state, entities) => {
      entities.beginPass();
      run(state, entities);
    };
    return state => run(state);
  });
  return (state,entities) => {
    for (const step of steps) step(state,entities);
  };
}

// A runtime is configured once per ruleset. All mutable indexes are private
// to one world. A decoded save or replay can resume without a warm-up tick.
export function createRuntime({hz, maxTicks, defaultSeed, initialize, commands, terminal, setup, systems}) {
  if (!Number.isSafeInteger(hz) || hz <= 0) throw new RangeError('Invalid tick rate');
  if (!Number.isSafeInteger(maxTicks) || maxTicks <= 0) throw new RangeError('Invalid battle length');
  const dt = 1 / hz;
  const deploy = compile(setup);
  const advance = compile(systems);
  const worlds = new WeakMap();

  function create(options = {}) {
    const seed = (options.seed === undefined ? defaultSeed : options.seed) >>> 0;
    return initialize(options, {
      seed, rngState:seed || defaultSeed, tick:0, timeSec:0,
      timeRemainingSec:maxTicks/hz, maxTicks, phase:'deploy', done:false,
      winner:null, winReason:null
    });
  }

  function clock(state) {
    state.tick++;
    state.timeSec = state.tick * dt;
    state.timeRemainingSec = Math.max(0,(state.maxTicks-state.tick)*dt);
  }

  function step(state, orders = []) {
    let world = worlds.get(state);
    if (!world) {
      world = {busy:false, bound:false, entities:new EntityQueries()};
      worlds.set(state,world);
    }
    if (world.busy) throw new Error('Recursive simulation step');
    state.events = [];
    if (state.done) return state;
    world.busy = true;
    try {
      // A confirmed terminal order consumes a recorded tick, with no
      // regular command handling, projectile resolution or scoring.
      if (terminal?.(state,orders)) {
        clock(state);
        return state;
      }
      commands(state,orders);
      // Loadout commands may replace the entire roster at tick zero.
      world.entities.bind(state.units);
      world.bound = true;
      if (state.phase === 'deploy') deploy(state,world.entities);
      else {
        clock(state);
        advance(state,world.entities);
      }
      return state;
    } finally {
      world.busy = world.bound = false;
    }
  }

  function lookup(state,id) {
    const world = worlds.get(state);
    return world?.bound ? world.entities.byId.get(id) : state.units.find(u=>u.id===id);
  }

  return Object.freeze({create, step, lookup});
}

// Only the numeric seed travels over the wire. Preserve Mulberry32's exact
// sequence across browsers, workers, rewinds and headless validation.
export function nextRand(state) {
  const a = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = a >>> 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
