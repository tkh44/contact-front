function deepFreeze(value) {
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object') deepFreeze(child);
  }
  return Object.freeze(value);
}

const common = {
  background: 0x181e24,
  fog: { color: 0xb7b4a6, density: 0.00041 },
  hemisphere: { sky: 0xc4d8ec, ground: 0x3b3529, intensity: 0.56 },
  rim: { position: [-140, 95, -120], color: 0x7a9ec4, intensity: 0.52 }
};

// Sun directions are the original inputs to the renderer's Vector3.normalize().
const profiles = deepFreeze({
  siversk: {
    ...common,
    fog: { color: 0xb7b4a6, density: 0.00033 },
    sun: { direction: [0.79, 0.73, -0.52], color: 0xffefd5, intensity: 2.6 }
  },
  orchard: {
    ...common,
    sun: { direction: [0.72, 0.68, 0.54], color: 0xffe5be, intensity: 2.6 }
  },
  axle: {
    ...common,
    sun: { direction: [0.71, 0.81, -0.4], color: 0xffe4c1, intensity: 2.6 }
  },
  laurelgate: {
    background: 0x222c36,
    fog: { color: 0x7b8fa1, density: 0.00084 },
    hemisphere: { sky: 0xabbfd1, ground: 0x7d6951, intensity: 0.66 },
    sun: { direction: [0.877, 0.326, 0.354], color: 0xf0cca0, intensity: 2.7 },
    rim: { position: [-160, 110, -140], color: 0xbacde2, intensity: 0.58 }
  }
});

export function battlefieldLighting(id) {
  if (typeof id !== 'string' || !Object.hasOwn(profiles, id)) {
    throw new RangeError(`Unknown battlefield: ${String(id)}`);
  }
  return profiles[id];
}
