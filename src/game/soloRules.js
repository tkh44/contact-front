// New skirmishes and their headless field trials share these opt-ins.
// Replays and saved games must use the options recorded at battle start.
export function soloRules(mapId) {
  return { recoveryVersion: 1, coordinationVersion: 1, battlefieldVersion: mapId === 'laurelgate' ? 5 : 4, movementVersion: 2,
    ...(mapId === 'siversk' ? { siverskScoring: 2 } : {}) };
}
