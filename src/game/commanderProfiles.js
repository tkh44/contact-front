// The operation has a fixed cast. Retrying a chapter keeps the same opponent.
// These rules change decisions, never unit stats or what a side can see.
const cautious = {
  style: 'Cautious', counterDelay: 60, counterCooldown: 34, shiftCooldown: 16,
};
const opportunistic = {
  style: 'Opportunistic', counterDelay: 45, counterCooldown: 26, shiftCooldown: 10,
};
const aggressive = {
  style: 'Aggressive', counterDelay: 38, counterCooldown: 22, shiftCooldown: 9,
};

const commanders = [
  { ...cautious, name: 'Maj. Sava', brief: 'Keeps armor back to cover the junction from your flank.' },
  { ...opportunistic, name: 'Capt. Drin', brief: 'Diverts patrols toward exposed fuel trucks.' },
  { ...aggressive, name: 'Col. Varek', brief: 'Counterattacks the required crossing early.' },
  { ...cautious, name: 'Maj. Sava', brief: 'Screens the town, then falls back under smoke.' },
  { ...aggressive, name: 'Col. Varek', brief: 'Rushes the weaker side of the gate.' },
].map(Object.freeze);

export function enemyCommander(chapter) {
  return Number.isInteger(chapter) ? commanders[chapter] : undefined;
}
