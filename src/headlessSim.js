// Pure Zero-DOM Deterministic Headless State-Machine Prototype for IRON CROSSING
// Can run in Node.js CLI (`node src/headlessSim.js`) or in-browser Web Workers / Dashboard.
// Demonstrates: nextState = step(state, commands, seed) -> bit-identical replays & Monte-Carlo balance runs.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createInitialBattleState(seed = 1337, config = {}) {
  const oreliaSmoke = config.oreliaUsesSmoke ?? true;
  const severiaArmorPush = config.severiaHeavyArmor ?? true;

  return {
    tick: 0,
    seed,
    done: false,
    winner: null,
    bridgeControl: 0, // -100 (Severia) .. +100 (Orelia)
    eventsCount: 0,
    explosions: 0,
    orelia: {
      infantry: 21,
      armor: 2,
      morale: 84,
      suppression: 0,
      ammo: 100,
      smokeActive: oreliaSmoke ? 12 : 0,
      officerAlive: true,
      routed: false
    },
    severia: {
      infantry: 24,
      armor: severiaArmorPush ? 3 : 2,
      morale: 78,
      suppression: 0,
      ammo: 100,
      smokeActive: 8,
      officerAlive: true,
      routed: false
    }
  };
}

export function stepBattle(state, rng) {
  if (state.done) return state;

  const s = structuredClone(state);
  s.tick += 1;

  const o = s.orelia;
  const v = s.severia;

  // Smoke reduces incoming accuracy & suppression during bridge crossing
  const oSmokeMod = o.smokeActive > 0 ? 0.48 : 1.0;
  const vSmokeMod = v.smokeActive > 0 ? 0.52 : 1.0;
  if (o.smokeActive > 0) o.smokeActive -= 1;
  if (v.smokeActive > 0) v.smokeActive -= 1;

  // Morale modifier (pinned/panicked units fire less effectively)
  const oEff = o.morale > 45 ? 1.0 : o.morale > 25 ? 0.55 : 0.2;
  const vEff = v.morale > 45 ? 1.0 : v.morale > 25 ? 0.55 : 0.2;

  // Firepower exchange (combined arms + ammo check)
  const oFire = (o.infantry * 0.34 + o.armor * 4.4) * oEff * (o.ammo > 5 ? 1 : 0.22);
  const vFire = (v.infantry * 0.32 + v.armor * 4.2) * vEff * (v.ammo > 5 ? 1 : 0.22);

  // Artillery / Heavy HE detonations
  if (rng() < 0.26) {
    s.explosions += 1;
    s.eventsCount += 1;
    if (rng() < 0.5) {
      v.suppression += 14 * vSmokeMod;
      if (rng() < 0.35 && v.infantry > 0) v.infantry -= 1;
    } else {
      o.suppression += 14 * oSmokeMod;
      if (rng() < 0.35 && o.infantry > 0) o.infantry -= 1;
    }
  }

  // Infantry casualties & ATGM/armor duels
  const vLoss = rng() < Math.min(0.65, (oFire * 0.032) * vSmokeMod) ? 1 : 0;
  const oLoss = rng() < Math.min(0.65, (vFire * 0.032) * oSmokeMod) ? 1 : 0;
  v.infantry = Math.max(0, v.infantry - vLoss);
  o.infantry = Math.max(0, o.infantry - oLoss);

  // Armor knockouts (ATGMs & flanking)
  if (v.armor > 0 && o.infantry > 4 && rng() < 0.048 * oEff) {
    v.armor -= 1;
    v.morale -= 12;
    s.explosions += 1;
    s.eventsCount += 1;
  }
  if (o.armor > 0 && v.infantry > 4 && rng() < 0.044 * vEff) {
    o.armor -= 1;
    o.morale -= 12;
    s.explosions += 1;
    s.eventsCount += 1;
  }

  // Ammo consumption
  o.ammo = Math.max(0, o.ammo - (1.2 + rng() * 0.9));
  v.ammo = Math.max(0, v.ammo - (1.3 + rng() * 0.9));

  // Suppression & Officer Morale Recovery
  o.suppression = Math.max(0, o.suppression + vFire * 0.45 * oSmokeMod - (o.officerAlive ? 6.8 : 3.2));
  v.suppression = Math.max(0, v.suppression + oFire * 0.45 * vSmokeMod - (v.officerAlive ? 6.4 : 3.0));

  o.morale = Math.max(0, Math.min(100, o.morale - oLoss * 4.2 - o.suppression * 0.08 + (o.officerAlive ? 1.8 : 0.4)));
  v.morale = Math.max(0, Math.min(100, v.morale - vLoss * 4.2 - v.suppression * 0.08 + (v.officerAlive ? 1.6 : 0.4)));

  // Bridge Victory Location tug-of-war
  const push = (oFire - vFire) * 0.9 + (rng() - 0.5) * 4.5;
  s.bridgeControl = Math.max(-100, Math.min(100, s.bridgeControl + push));

  // End conditions
  if (o.morale <= 12 || (o.infantry === 0 && o.armor === 0)) {
    o.routed = true;
    s.done = true;
    s.winner = 'severia';
  } else if (v.morale <= 12 || (v.infantry === 0 && v.armor === 0)) {
    v.routed = true;
    s.done = true;
    s.winner = 'orelia';
  } else if (s.bridgeControl >= 95) {
    s.done = true;
    s.winner = 'orelia';
  } else if (s.bridgeControl <= -95) {
    s.done = true;
    s.winner = 'severia';
  } else if (s.tick >= 120) {
    s.done = true;
    s.winner = s.bridgeControl >= 0 ? 'orelia' : 'severia';
  }

  return s;
}

export function hashState(state) {
  const str = JSON.stringify([
    state.tick,
    Math.round(state.bridgeControl),
    state.orelia.infantry,
    state.orelia.armor,
    Math.round(state.orelia.morale),
    state.severia.infantry,
    state.severia.armor,
    Math.round(state.severia.morale),
    state.explosions
  ]);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return '0x' + h.toString(16).padStart(8, '0').toUpperCase();
}

export function runHeadlessBatch(count = 1000, baseSeed = 2026, config = {}) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let oreliaWins = 0;
  let severiaWins = 0;
  let routFinishes = 0;
  let totalTicks = 0;
  let totalExplosions = 0;
  let lastHash = '';

  for (let i = 0; i < count; i++) {
    const seed = (baseSeed + i * 7919) >>> 0;
    const rng = mulberry32(seed);
    let st = createInitialBattleState(seed, config);
    while (!st.done) {
      st = stepBattle(st, rng);
    }
    if (st.winner === 'orelia') oreliaWins += 1;
    else severiaWins += 1;
    if (st.orelia.routed || st.severia.routed) routFinishes += 1;
    totalTicks += st.tick;
    totalExplosions += st.explosions;
    if (i === count - 1) lastHash = hashState(st);
  }

  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
  return {
    count,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    simsPerSec: Math.round(count / Math.max(0.001, elapsedMs / 1000)),
    oreliaWins,
    severiaWins,
    oreliaWinPct: ((oreliaWins / count) * 100).toFixed(1),
    severiaWinPct: ((severiaWins / count) * 100).toFixed(1),
    routRatePct: ((routFinishes / count) * 100).toFixed(1),
    avgTicks: (totalTicks / count).toFixed(1),
    avgExplosions: (totalExplosions / count).toFixed(1),
    lastHash
  };
}

// Allow direct headless CLI execution: `node src/headlessSim.js`
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.endsWith('headlessSim.js')) {
  const res = runHeadlessBatch(5000, 2026);
  console.log('IRON CROSSING — Headless State-Machine Benchmark (5,000 Battles):', res);
}
