'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once, on } = require('node:events');
const path = require('node:path');
const { Script } = require('node:vm');
const { build } = require('esbuild');

// Evaluate each player's actual scenario and handshake in a separate browser context.
let script;
test.before(async () => {
  const bundle = await build({
    stdin: {
      resolveDir: __dirname,
      contents: `
        export { roomRequest } from './gameController.js';
        export { roomSocketUrl } from './roomRoute.js';
        export { BATTLEFIELDS } from './battlefieldCatalog.mjs';
      `
    },
    // Drop unrelated renderer and simulation initializers from each test document.
    plugins: [{
      name: 'room-client',
      setup(builder) {
        builder.onResolve({ filter: /^\.\/.*\.js$/ }, args => ({
          path: path.resolve(args.resolveDir, args.path), sideEffects: false
        }));
      }
    }],
    bundle: true, write: false, format: 'iife', globalName: 'client', logLevel: 'silent'
  });
  script = new Script(bundle.outputFiles[0].text);
});

function browser(url, saved, solo = false) {
  const window = {
    location: new URL(url),
    localStorage: {
      getItem(key) { return key === 'contact-front.last-map' ? saved : null; },
      setItem() {}
    }
  };
  const context = { window, URL, URLSearchParams, __SOLO_BUILD__: solo };
  script.runInNewContext(context);
  return context.client;
}

test('solo and offline clients cannot request rooms', () => {
  for (const client of [browser('https://example.org/play/', null, true), browser('file:///index.html')]) {
    assert.equal(client.roomRequest('create', 'QA', 'orelia'), null);
    assert.equal(client.roomRequest('join', 'QA'), null);
  }
});

async function startRelay(t) {
  const server = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '../..'), env: { ...process.env, PORT: '0' }
  });
  t.after(() => server.kill());
  let errors = '';
  server.stderr.on('data', data => { errors += data; });
  const [banner] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw new Error(errors || 'Relay exited before listening'); })
  ]);
  return new URL(banner.toString().match(/http:\/\/\S+/)[0]);
}

async function connect(t, origin, code, client) {
  const socket = new WebSocket(client.roomSocketUrl(origin, code));
  // Queue both events when the second ready sends LOBBY_STATE and MATCH_START together.
  const inbox = on(socket, 'message');
  t.after(() => {
    inbox.return();
    socket.close();
  });
  await once(socket, 'open');
  return {
    send(message) { socket.send(JSON.stringify({ roomCode: code, ...message })); },
    async read(type, battlefield) {
      const { value: [event] } = await inbox.next();
      const message = JSON.parse(event.data);
      assert.equal(message.type, type, event.data);
      if (battlefield) {
        assert.equal(message.roomCode, code);
        assert.equal(message.mapId, battlefield.id);
        assert.equal(message.mapName, battlefield.name);
      }
      return message;
    }
  };
}

test('local relay pins the resolved battlefield before assigning seats', { timeout: 15000 }, async t => {
  const origin = await startRelay(t);
  const { BATTLEFIELDS } = browser(origin);
  for (const map of BATTLEFIELDS) {
    await t.test(map.name, async t => {
      const code = map.id.toUpperCase();
      const selected = browser(new URL('?map=' + map.id, origin));
      const saved = browser(origin, map.id);
      const host = await connect(t, origin, code, selected);
      const peer = await connect(t, origin, code, saved);
      host.send(selected.roomRequest('create', code, 'severia'));
      const created = await host.read('ROOM_JOINED', map);
      assert.equal(created.faction, 'severia');
      peer.send(saved.roomRequest('join', code));
      const joined = await peer.read('ROOM_JOINED', map);
      assert.equal(joined.faction, 'orelia');
      assert.equal(joined.seed, created.seed);
      await host.read('PEER_JOINED', map);
      for (const player of [host, peer]) {
        player.send({ type: 'SET_LOADOUT', ready: true, loadout: [] });
        await host.read('LOBBY_STATE', map);
        await peer.read('LOBBY_STATE', map);
      }
      await host.read('MATCH_START', map);
      await peer.read('MATCH_START', map);
      peer.send({ type: 'LEAVE_ROOM' });
      await peer.read('LEFT_ROOM', map);
      await host.read('PEER_LEFT', map);
    });
  }

  await t.test('saved map mismatch, invalid IDs and legacy omission leave the seat open', async t => {
    const code = 'SAVED';
    const [other, map] = BATTLEFIELDS;
    const selected = browser(origin, map.id);
    const wrong = browser(origin, other.id);
    const host = await connect(t, origin, code, selected);
    const peer = await connect(t, origin, code, wrong);
    host.send({ type: 'CREATE_ROOM', mapId: 'constructor' });
    await host.read('ERROR');
    host.send(selected.roomRequest('create', code, 'orelia'));
    await host.read('ROOM_JOINED', map);
    for (const request of [wrong.roomRequest('join', code), { type: 'JOIN_ROOM' },
      { type: 'JOIN_ROOM', mapId: null }, { type: 'JOIN_ROOM', mapId: '__proto__' }]) {
      peer.send(request);
      const error = await peer.read('ERROR', map);
      assert.ok(error.message.includes(map.name));
      assert.ok(error.message.includes('?map=' + map.id));
    }
    peer.send({ type: 'LIST_ROOMS' });
    const room = (await peer.read('ROOM_LIST')).rooms.find(room => room.roomCode === code);
    assert.equal(room.mapId, map.id);
    assert.deepEqual(room.players, { orelia: true, severia: false });
    peer.send(browser(new URL('?map=' + map.id, origin), other.id).roomRequest('join', code));
    await peer.read('ROOM_JOINED', map);
    await host.read('PEER_JOINED', map);
    host.send({ type: 'START_MATCH', mapId: other.id });
    await host.read('MATCH_START', map);
    await peer.read('MATCH_START', map);
  });
});
