// Single-stroke field symbols at a common scale for compact command keys.
const symbols = {
  FIRE: 'M2 9V3H8 M16 3H22V9 M2 15V21H8 M16 21H22V15 M8 12H16 M12 8V16',
  FAST_MOVE: 'M2 5 9 12 2 19 M9 5 16 12 9 19 M16 5 23 12 16 19',
  ATTACK_MOVE: 'M3 18 12 10 21 18 M3 11 12 3 21 11',
  ASSAULT: 'M5 19 20 4 M13 4H20V11 M4 5 19 20 M4 12V5H11 M4 16 8 20 M16 20 20 16',
  HOLD_FIRE: 'M2 12Q12 -1 22 12Q12 25 2 12Z M15 12A3 3 0 1 1 9 12 3 3 0 1 1 15 12 M3 21 21 3',
  POP_SMOKE: 'M4 20V12H10V20Z M6 12V9H10 M12 8C8 5 12 2 15 5C18 1 24 7 19 9C21 14 13 14 14 10',
  MORTAR_HE: 'M2 21H13M4 21 14 5 18 8 9 21M11 16 17 21M13 4 19 8M17 3 20 1 21 4',
  MORTAR_SMOKE: 'M2 21H13M4 21 14 5 18 8 9 21M11 16 17 21M13 4 19 8M17 3Q18 -1 21 2Q24 3 21 6',
  OFFMAP_SMOKE: 'M2 20H22 M5 16C0 16 2 10 5 10C4 6 9 4 12 8C13 1 22 4 19 10C24 10 23 16 19 16Z',
  OFFMAP_HE: 'M12 1 14 8 22 14V16L14 14V18L17 21H7L10 18V14L2 16V14L10 8Z',
  OFFMAP_STRAFE: 'M2 9 8 3M7 12 15 4M10 17 18 9M15 21 22 14 M2 14V16M4 19V21M9 21V23',
  FALLBACK: 'M4 10H14Q20 10 20 16V20 M10 4 4 10 10 16',
  CUTAWAY: 'M2 10 12 3 22 10 M5 13V21H19V13 M12 13V21 M5 16H12',
  STOP: 'M8 3H16L21 8V16L16 21H8L3 16V8Z M8 12H16',
  ALERT: 'M12 22C9 18 4 13 4 9A8 8 0 0 1 20 9C20 13 15 18 12 22Z M12 5V10 M12 13V13.2',
  FOLLOW: 'M3 9V4H8 M16 4H21V9 M3 15V20H8 M16 20H21V15 M15 12A3 3 0 1 1 9 12 3 3 0 1 1 15 12'
};

export function equipCommands(bar) {
  for (const button of bar.querySelectorAll('[data-cmd]')) {
    button.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="${symbols[button.dataset.cmd]}"/></svg>`);
  }
}

// Framed tactical symbols let the roster and selection read at the same scale.
// Draw once when a roster button is created, independent of the simulation tick.
const unitMarks = {
  supply: 'M2 15V3H16V15ZM16 7H22L26 11V15H16M5 18H9M19 18H23M5 9H13M9 5V13',
  mortar_light: 'M2 17V3H26V17ZM14 15V5M10 9L14 5L18 9M10 14H18',
  mortar_medium: 'M2 17V3H26V17ZM14 15V5M10 9L14 5L18 9M9 12H19M9 15H19',
  at_gun: 'M2 17V3H26V17ZM5 16L14 5L23 16M7 12H21M14 5V16',
  field_gun: 'M2 17V3H26V17ZM18 10A4 4 0 1 1 10 10 4 4 0 1 1 18 10M14 4V16M8 10H20',
  officer_drone: 'M2 17V3H26V17ZM2 8H26M14 8V17',
  infantry: 'M2 17V3H26V17ZM2 3L26 17M2 17L26 3',
  breach: 'M2 17V3H26V17ZM2 17L14 4L26 17M9 17L14 11L19 17',
  atgm: 'M2 17V3H26V17ZM2 17L14 4L26 17M14 5V14M10 10H18',
  tank: 'M2 17V3H26V17ZM10 6H18A4 4 0 0 1 18 14H10A4 4 0 0 1 10 6Z',
  btr: 'M2 15V2H26V15ZM2 2L26 15M2 15L26 2M5 18H9M12 18H16M19 18H23',
  ifv: 'M2 17V3H26V17ZM2 3L26 17M2 17L26 3M10 6H18A4 4 0 0 1 18 14H10A4 4 0 0 1 10 6Z',
  scout: 'M2 17V3H26V17ZM2 17L26 3',
  support: 'M2 17V3H26V17ZM14 16V5M10 9L14 5L18 9M8 12H20',
  recon: 'M2 15V2H26V15ZM2 15L26 2M5 18H9M12 18H16M19 18H23',
  engineer: 'M2 17V3H26V17ZM7 14V7H21V14M14 7V14'
};

export function unitInsignia(unit) {
  const mark = unitMarks[unit.variant || unit.modelKey] ?? unitMarks.infantry;
  return `<svg aria-hidden="true" class="unit-mark${unit.faction === 'severia' ? ' severian' : ''}" viewBox="0 0 28 20" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="${mark}"/></svg>`;
}
