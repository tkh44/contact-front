'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { buildSync } = require('esbuild');
const root = path.resolve(__dirname, '../..');

async function routes() {
  const result = buildSync({entryPoints:[path.join(__dirname,'roomRoute.js')], format:'esm', write:false});
  return import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
}

test('browser chooses the named room before the socket opens', async () => {
  const {roomCodeForInput, roomSocketUrl} = await routes();
  const code = roomCodeForInput('  alpha-01_234 56789?01234 ');
  assert.equal(code, 'ALPHA-01_234567890');
  assert.equal(roomCodeForInput('???'), 'BRIDGE-1');
  assert.equal(roomSocketUrl(new URL('https://example.com/'),code), 'wss://example.com/ws?room='+code);
});

async function exercise(t, origin) {
  const {roomSocketUrl} = await routes();
  async function open(code) {
    const ws = new WebSocket(roomSocketUrl(origin,code));
    t.after(() => ws.close());
    await once(ws,'open');
    return ws;
  }
  const host = await open('QA');
  const peer = await open('QA');
  const send = (socket,type,data={}) => socket.send(JSON.stringify({type,roomCode:'QA',...data}));
  async function receive(socket,type) {
    const [event] = await once(socket,'message');
    const msg = JSON.parse(event.data);
    assert.equal(msg.type,type,JSON.stringify(msg));
    return msg;
  }
  send(host,'CREATE_ROOM',{roomCode:'OTHER'});
  await receive(host,'ERROR');
  send(host,'CREATE_ROOM',{seed:479});
  assert.equal((await receive(host,'ROOM_JOINED')).faction,'orelia');
  const joined = receive(host,'PEER_JOINED');
  send(peer,'JOIN_ROOM');
  assert.equal((await receive(peer,'ROOM_JOINED')).seed,479);
  await joined;
  send(host,'TICK_CMDS',{tick:32,cmds:[{cmd:'HALT'}],hash:'0x12345678'});
  const packet = await receive(peer,'TICK_CMDS');
  assert.deepEqual(packet,{type:'TICK_CMDS',tick:32,cmds:[{cmd:'HALT'}],hash:'0x12345678',faction:'orelia'});
  send(peer,'JOIN_ROOM',{roomCode:'OTHER'});
  await receive(peer,'ERROR');
  send(peer,'TICK_CMDS',{tick:33,cmds:[]});
  assert.equal((await receive(host,'TICK_CMDS')).tick,33);
}

test('local relay accepts named upgrades and keeps room identity', {timeout:15000}, async t => {
  const server = spawn(process.execPath, ['server.js'], {cwd:root, env:{...process.env,PORT:'0'}});
  t.after(() => server.kill());
  const [banner] = await once(server.stdout,'data');
  await exercise(t,new URL(banner.toString().match(/http:\/\/\S+/)[0]));
});

test('direct SQLite MatchRoom upgrade relays ticks without switching rooms', {timeout:20000}, async t => {
  const {Miniflare} = require('miniflare');
  const bundle = buildSync({entryPoints:[path.join(root,'worker/index.ts')], format:'esm',
    bundle:true, external:['cloudflare:workers'], write:false});
  const mf = new Miniflare({
    cf:false, telemetry:{enabled:false},
    workers:[{config:{
      name:'contact-front', compatibilityDate:'2026-12-16',
      manifest:{mainModule:'room.mjs', modulesRoot:root,
        modules:{'room.mjs':{type:'esm',contents:bundle.outputFiles[0].text}}},
      env:{MATCH_ROOM:{type:'durable-object',worker:'contact-front',exportName:'MatchRoom'}},
      exports:{MatchRoom:{type:'durable-object',storage:'sqlite'}}
    },dev:{rootPath:root}}]
  });
  try {
    await exercise(t,await mf.ready);
  } finally {
    await mf.dispose();
  }
});
