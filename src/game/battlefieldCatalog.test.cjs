'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { registerHooks } = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
require('./runSimCli.js');
const { BATTLEFIELDS, findBattlefield } = require('./battlefieldCatalog.mjs');

const SCENARIO_PATH = path.join(__dirname, 'scenario.js');
const SCENARIO_URL = pathToFileURL(SCENARIO_PATH).href;

registerHooks({
  load(url, context, nextLoad) {
    if (url.startsWith(`${SCENARIO_URL}?`)) {
      return { format: 'module', shortCircuit: true, source: fs.readFileSync(SCENARIO_PATH, 'utf8') };
    }
    return nextLoad(url, context);
  }
});
const EXPECTED = [
  { id: 'siversk', name: 'Siversk Steel Bridge' },
  { id: 'orchard', name: 'Orchard Vale' },
  { id: 'axle', name: 'Broken Axle' },
  { id: 'laurelgate', name: 'Laurel Gate' }
];
const UNKNOWN_AND_INHERITED = [
  'unknown',
  'Siversk',
  ' orchard ',
  '',
  'toString',
  'valueOf',
  'constructor',
  '__proto__',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
  'prototype',
  'get',
  'set',
  'has'
];

let loadSeq = 0;

function makeStorage(initial = {}, { failGet = false, failSet = false } = {}) {
  const data = new Map(Object.entries(initial));
  const writes = [];
  return {
    data,
    writes,
    getItem(key) {
      if (failGet) throw new Error('storage read denied');
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      if (failSet) throw new Error('storage write denied');
      const text = String(value);
      data.set(key, text);
      writes.push([key, text]);
    }
  };
}

function restoreProp(target, key, desc) {
  if (desc) Object.defineProperty(target, key, desc);
  else delete target[key];
}

async function loadScenario({ envMap, selfLocation, window: win } = {}) {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevSelf = Object.getOwnPropertyDescriptor(globalThis, 'self');
  const hadEnv = Object.prototype.hasOwnProperty.call(process.env, 'CONTACT_FRONT_MAP');
  const prevEnv = process.env.CONTACT_FRONT_MAP;

  try {
    if (win === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });

    if (selfLocation === undefined) delete globalThis.self;
    else Object.defineProperty(globalThis, 'self', { value: { location: selfLocation }, configurable: true, writable: true });

    if (envMap === undefined) delete process.env.CONTACT_FRONT_MAP;
    else process.env.CONTACT_FRONT_MAP = envMap;

    return await import(`${SCENARIO_URL}?case=${++loadSeq}`);
  } finally {
    restoreProp(globalThis, 'window', prevWindow);
    restoreProp(globalThis, 'self', prevSelf);
    if (hadEnv) process.env.CONTACT_FRONT_MAP = prevEnv;
    else delete process.env.CONTACT_FRONT_MAP;
  }
}

function assertScenarioMatches(mod, expectedId) {
  const entry = EXPECTED.find(item => item.id === expectedId);
  assert.equal(mod.RULESET_VERSION, 3);
  assert.equal(mod.mapId, entry.id);
  assert.equal(mod.mapName, entry.name);
  assert.equal(mod.isOrchard, expectedId === 'orchard');
  assert.equal(mod.isAxle, expectedId === 'axle');
  assert.equal(mod.isLaurelGate, expectedId === 'laurelgate');
}

test('BATTLEFIELDS exposes frozen entries and frozen list in canonical order', () => {
  assert.deepEqual(BATTLEFIELDS, EXPECTED);
  assert.ok(Object.isFrozen(BATTLEFIELDS));
  assert.throws(() => { BATTLEFIELDS.push({ id: 'extra', name: 'Extra' }); }, TypeError);
  assert.throws(() => { BATTLEFIELDS[0] = { id: 'mutated', name: 'Mutated' }; }, TypeError);
  for (const entry of BATTLEFIELDS) {
    assert.ok(Object.isFrozen(entry), entry.id);
    assert.throws(() => { entry.name = 'Changed'; }, TypeError);
    assert.throws(() => { entry.id = 'changed'; }, TypeError);
    assert.equal(findBattlefield(entry.id), entry);
  }
});

test('findBattlefield rejects unknown, inherited and non-string IDs', () => {
  for (const bad of [
    ...UNKNOWN_AND_INHERITED,
    null,
    undefined,
    0,
    42,
    false,
    {},
    ['siversk'],
    { toString: () => 'siversk' }
  ]) {
    assert.equal(findBattlefield(bad), undefined, String(bad));
  }
});

test('scenario CLI selection preserves Siversk default, valid IDs, flags and ruleset', async () => {
  assertScenarioMatches(await loadScenario(), 'siversk');
  for (const { id } of EXPECTED) {
    assertScenarioMatches(await loadScenario({ envMap: id }), id);
  }
  for (const bad of UNKNOWN_AND_INHERITED) {
    assertScenarioMatches(await loadScenario({ envMap: bad }), 'siversk');
  }
});

test('scenario worker selection reads self.location.search and falls back to Siversk', async () => {
  for (const { id } of EXPECTED) {
    const mod = await loadScenario({
      envMap: 'axle',
      selfLocation: { search: `?map=${id}` }
    });
    assertScenarioMatches(mod, id);
  }
  assertScenarioMatches(await loadScenario({
    envMap: 'axle',
    selfLocation: { search: '' }
  }), 'siversk');
  for (const bad of UNKNOWN_AND_INHERITED) {
    const mod = await loadScenario({
      envMap: 'orchard',
      selfLocation: { search: `?map=${encodeURIComponent(bad)}` }
    });
    assertScenarioMatches(mod, 'siversk');
  }
});

test('scenario browser URL, explore, stress, localStorage and saved-game selection behave identically', async () => {
  // Default browser selection with empty storage is Orchard Vale without writing storage.
  {
    const storage = makeStorage();
    const mod = await loadScenario({ window: { location: { search: '' }, localStorage: storage } });
    assertScenarioMatches(mod, 'orchard');
    assert.deepEqual(storage.writes, []);
  }

  // Stress mode forces Orchard Vale without modifying stored preference.
  {
    const storage = makeStorage({ 'contact-front.last-map': 'axle' });
    const mod = await loadScenario({
      window: { location: { search: '?stress=1&map=laurelgate' }, localStorage: storage }
    });
    assertScenarioMatches(mod, 'orchard');
    assert.deepEqual(storage.writes, []);
    assert.equal(storage.data.get('contact-front.last-map'), 'axle');
  }

  // Explicit valid URL maps persist to contact-front.last-map unless explore=1.
  for (const { id } of EXPECTED) {
    const storage = makeStorage();
    const mod = await loadScenario({
      window: { location: { search: `?map=${id}` }, localStorage: storage }
    });
    assertScenarioMatches(mod, id);
    assert.deepEqual(storage.writes, [['contact-front.last-map', id]]);
  }

  // Explore mode honors requested map without updating contact-front.last-map.
  {
    const storage = makeStorage({ 'contact-front.last-map': 'siversk' });
    const mod = await loadScenario({
      window: { location: { search: '?map=laurelgate&explore=1' }, localStorage: storage }
    });
    assertScenarioMatches(mod, 'laurelgate');
    assert.deepEqual(storage.writes, []);
    assert.equal(storage.data.get('contact-front.last-map'), 'siversk');
  }

  // Unknown and inherited URL map params do not write storage and fall back to last-map or default.
  for (const bad of UNKNOWN_AND_INHERITED) {
    const storage = makeStorage({ 'contact-front.last-map': 'axle' });
    const mod = await loadScenario({
      window: { location: { search: `?map=${encodeURIComponent(bad)}` }, localStorage: storage }
    });
    assertScenarioMatches(mod, 'axle');
    assert.deepEqual(storage.writes, []);
  }

  // Stored last-map restores every valid battlefield.
  for (const { id } of EXPECTED) {
    const storage = makeStorage({ 'contact-front.last-map': id });
    const mod = await loadScenario({ window: { location: { search: '' }, localStorage: storage } });
    assertScenarioMatches(mod, id);
  }

  // Unknown or inherited stored last-map is ignored; saved Siversk solo game still falls back to Siversk.
  for (const bad of UNKNOWN_AND_INHERITED) {
    const emptyFallback = makeStorage({ 'contact-front.last-map': bad });
    assertScenarioMatches(
      await loadScenario({ window: { location: { search: '' }, localStorage: emptyFallback } }),
      'orchard'
    );

    const v3Save = makeStorage({
      'contact-front.last-map': bad,
      'contact-front.siversk.solo.3': '{"tick":10}'
    });
    assertScenarioMatches(
      await loadScenario({ window: { location: { search: '' }, localStorage: v3Save } }),
      'siversk'
    );
  }

  // Legacy v1 and current v3 solo saves default to Siversk when no valid last-map exists.
  for (const saveKey of ['contact-front.siversk.solo.3', 'contact-front.siversk.solo.1']) {
    const storage = makeStorage({ [saveKey]: '{"saved":true}' });
    const mod = await loadScenario({ window: { location: { search: '' }, localStorage: storage } });
    assertScenarioMatches(mod, 'siversk');
  }

  // Valid last-map takes precedence over Siversk solo save.
  {
    const storage = makeStorage({
      'contact-front.last-map': 'laurelgate',
      'contact-front.siversk.solo.3': '{"saved":true}'
    });
    const mod = await loadScenario({ window: { location: { search: '' }, localStorage: storage } });
    assertScenarioMatches(mod, 'laurelgate');
  }

  // Storage read/write exceptions are swallowed cleanly.
  {
    const writeBlocked = makeStorage({}, { failSet: true });
    assertScenarioMatches(
      await loadScenario({ window: { location: { search: '?map=axle' }, localStorage: writeBlocked } }),
      'axle'
    );

    const readBlocked = makeStorage({}, { failGet: true });
    assertScenarioMatches(
      await loadScenario({ window: { location: { search: '' }, localStorage: readBlocked } }),
      'orchard'
    );

    const getterBlocked = {
      location: { search: '' },
      get localStorage() { throw new Error('localStorage unavailable'); }
    };
    assertScenarioMatches(await loadScenario({ window: getterBlocked }), 'orchard');
  }
});
