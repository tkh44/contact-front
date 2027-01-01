// Exercise each shared battlefield through the local lobby, including both
// WebSocket peers, the real renderer and the side-specific convoy controls.
'use strict';
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { BATTLEFIELDS } = require('../../src/game/battlefieldCatalog.mjs');
const assert = require('node:assert/strict');

async function play(url, map) {
  url.searchParams.set('map', map);
  const room = 'B1' + require('crypto').randomBytes(3).toString('hex').toUpperCase();
  const errors = [];
  const clients = [];
  const sleep = (n) => new Promise((r) => setTimeout(r, n));
  async function until(predicate, what) {
    for (let i = 0; i < 400; i++) {
      if (errors.length) throw Error(errors.join('; '));
      if (predicate()) return;
      await sleep(50);
    }
    throw Error('Timeout ' + what);
  }

  const b = await chromium.launch({
    executablePath:
      process.env.CHROME_BIN ||
      (require('node:fs').existsSync('/opt/google/chrome/chrome')
        ? '/opt/google/chrome/chrome'
        : undefined),
    args: [
      '--ignore-gpu-blocklist',
      '--enable-gpu',
      '--use-gl=angle',
      '--use-angle=vulkan',
      '--enable-features=Vulkan',
      '--disable-vulkan-surface',
      '--mute-audio',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
  try {
    for (const faction of ['orelia', 'severia']) {
      const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
      p.setDefaultTimeout(15000);
      const received = [],
        sent = [];
      clients.push({ p, faction, received, sent });
      p.on('websocket', (s) => {
        s.on('framesent', (f) => sent.push(JSON.parse(f.payload)));
        s.on('framereceived', (f) => {
          let x = JSON.parse(f.payload);
          received.push(x);
          if (x.type === 'ERROR') errors.push(x.message);
        });
        s.on('socketerror', (e) => errors.push(String(e)));
      });
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text().slice(0, 220));
      });
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
      });
    }
    await Promise.all(
      clients.map(async ({ p }) => {
        await p.goto(url.toString(), { waitUntil: 'domcontentloaded' });
        await p.locator('[data-choice="mp"]').click();
        await p.locator('#mp-room-input').fill(room);
      })
    );
    for (const { p, faction, received } of clients) {
      await p.click(faction === 'orelia' ? '#btn-mp-create' : '#btn-mp-join');
      await until(() => received.some((m) => m.type === 'ROOM_JOINED'), 'join ' + faction);
      const x = received.find((m) => m.type === 'ROOM_JOINED');
      assert.equal(x.mapId, map);
      assert.equal(x.faction, faction);
      assert.equal(x.roomCode, room);
    }
    await Promise.all(clients.map(({ p }) => p.click('#btn-mp-ready')));
    await until(() => clients.every((c) => c.received.some((x) => x.type === 'MATCH_START')), 'start');
    const starts = clients.map((c) => c.received.find((x) => x.type === 'MATCH_START'));
    assert.equal(starts[0].mapId, map);
    assert.deepEqual(starts[0], starts[1]);
    console.log('room joined + started', map, room, starts[0].seed);
    await until(
      () => clients.every((c) => c.sent.some((x) => x.type === 'TICK_CMDS' && x.tick >= 8)),
      'first ticks'
    );
    await Promise.all(clients.map(({p})=>require('./player.cjs').checkBattleViewport(p)));
    let dispatch;
    if (map === 'axle') {
      const selector = '[data-number="1"] [data-driver="west"]';
      const enemyButton = clients[1].p.locator(selector);
      assert.equal(
        (await enemyButton.isVisible()) && (await enemyButton.isEnabled()),
        false,
        'Severia should not control convoy'
      );
      await clients[0].p.locator(selector).click();
      const hasTruck = (m) =>
        m.cmds?.some((cmd) => cmd.cmd === 'CONVOY' && cmd.action === 'west' && cmd.faction === 'orelia');
      await until(() => clients[1].received.some(hasTruck), 'truck command on peer');
      dispatch = clients[1].received.find(hasTruck).tick;
      console.log('truck received', dispatch);
    }
    const goal = (dispatch || 0) + 96;
    await until(
      () => clients.every((c) => c.received.some((m) => m.type === 'TICK_CMDS' && m.tick >= goal)),
      'advance ' + goal
    );
    const hashes = clients.map((c) =>
      c.sent
        .filter((x) => x.type === 'TICK_CMDS' && x.hash && x.tick <= goal)
        .map((x) => [x.tick, x.hash])
    );
    assert.deepEqual(hashes[0], hashes[1]);
    assert(hashes[0].length >= 3);
    for (const [i, c] of clients.entries()) {
      assert(c.sent.some((m) => m.type === 'SET_LOADOUT' && m.ready));
      const inbound = c.received.filter((m) => m.type === 'TICK_CMDS' && m.tick <= goal);
      assert.equal(inbound.length, goal - 1);
      assert.deepEqual(
        inbound.map((x) => x.tick),
        Array.from({ length: goal - 1 }, (_, j) => j + 2)
      );
      assert(inbound.every((x) => x.faction === clients[1 - i].faction));
      const state = await c.p.evaluate(() => {
        const s = window.__ironCrossingGame.getState(),
          truck = s.units.find((u) => u.truckNumber === 1 && u.isConvoy);
        return { phase: s.phase, tick: s.tick, route: truck?.route, status: truck?.convoyStatus };
      });
      console.log(c.faction, state);
      assert.equal(state.phase, 'battle');
      assert(state.tick >= goal - 5);
      if (dispatch) assert.equal(state.route, 'west');
    }
    assert.deepEqual(errors, []);
    console.log('PASS', map, hashes[0]);
  } catch (e) {
    console.error(String(e), errors);
    for (const c of clients)
      console.error(
        c.faction,
        c.sent.at(-1),
        c.received.at(-1),
        await c.p
          .locator('body')
          .innerText({ timeout: 1500 })
          .then((x) => x.slice(0, 520))
          .catch(() => '')
      );
    throw e;
  } finally {
    await b.close();
  }
}

async function run() {
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    const [banner] = await Promise.race([
      once(server.stdout, 'data'),
      once(server, 'exit').then(() => {
        throw Error('Local relay exited before listening');
      }),
    ]);
    const origin = new URL(banner.toString().match(/http:\/\/\S+/)[0]);
    assert.equal(origin.hostname, '127.0.0.1');
    for (const { id } of BATTLEFIELDS) await play(new URL(origin), id);
  } finally {
    server.kill();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
