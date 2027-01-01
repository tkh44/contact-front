'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { registerHooks } = require('node:module');
const { pathToFileURL } = require('node:url');

// Only the browser catalog needs ESM semantics in this CommonJS server.
const catalogPath = require.resolve('./src/game/battlefieldCatalog.js');
const catalogUrl = pathToFileURL(catalogPath).href;
const catalogHook = registerHooks({
  load(url, context, nextLoad) {
    return nextLoad(url, url === catalogUrl ? { ...context, format: 'module' } : context);
  }
});
const { BATTLEFIELDS, findBattlefield } = require(catalogPath);
catalogHook.deregister();

const ROOT_DIR = path.resolve(__dirname);
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT ?? 4173);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD = 512 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream'
};

function sendError(res, statusCode, message) {
  res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

// ============================================================================
// ZERO-DEPENDENCY RFC 6455 WEBSOCKET LOCKSTEP RELAY (/ws)
// ============================================================================
const rooms = new Map(); // roomCode -> RoomState
let nextClientId = 1;

function encodeWsFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf || '');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function wsSend(client, data) {
  if (!client || client.closed || !client.socket || client.socket.destroyed) return;
  try {
    const json = typeof data === 'string' ? data : JSON.stringify(data);
    client.socket.write(encodeWsFrame(0x1, Buffer.from(json, 'utf8')));
  } catch {
    // ignore broken pipe; close handler will clean up
  }
}

function wsSendControl(client, opcode, payload) {
  if (!client || client.closed || !client.socket || client.socket.destroyed) return;
  try {
    client.socket.write(encodeWsFrame(opcode, payload || Buffer.alloc(0)));
  } catch {
    // ignore
  }
}

function normalizeRoomCode(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 18);
  return cleaned || `BRIDGE-${Math.floor(100 + Math.random() * 900)}`;
}

function roomIdentity(room) {
  return { roomCode: room.code, mapId: room.battlefield.id, mapName: room.battlefield.name };
}

// Before map selection, room clients could only play Siversk.
function requestedBattlefield(mapId = BATTLEFIELDS[0].id) {
  return findBattlefield(mapId);
}

function roomPlayersSummary(room) {
  return {
    orelia: Boolean(room.players.orelia),
    severia: Boolean(room.players.severia)
  };
}

function broadcastRoom(room, payload, excludeClient = null) {
  for (const faction of ['orelia', 'severia']) {
    const peer = room.players[faction];
    if (peer && peer !== excludeClient) {
      wsSend(peer, payload);
    }
  }
}

function detachClientFromRoom(client) {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  const code = client.roomCode;
  const faction = client.faction;
  client.roomCode = null;
  client.faction = null;
  if (!room) return;

  if (faction && room.players[faction] === client) {
    room.players[faction] = null;
    room.ready[faction] = false;
  }

  broadcastRoom(room, {
    type: 'PEER_LEFT',
    ...roomIdentity(room),
    faction,
    players: roomPlayersSummary(room)
  });

  if (!room.players.orelia && !room.players.severia) {
    rooms.delete(code);
  }
}

function handleWsMessage(client, rawText) {
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch {
    wsSend(client, { type: 'ERROR', message: 'Invalid JSON message' });
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  if (client.route && (msg.type === 'CREATE_ROOM' || msg.type === 'JOIN_ROOM') &&
      normalizeRoomCode(msg.roomCode) !== client.route) {
    wsSend(client, { type: 'ERROR', message: 'Room code does not match the connection.' });
    return;
  }

  switch (msg.type) {
    case 'PING': {
      wsSend(client, { type: 'PONG', t: msg.t || Date.now() });
      break;
    }

    case 'LIST_ROOMS': {
      const list = [];
      for (const room of rooms.values()) {
        list.push({
          ...roomIdentity(room),
          players: roomPlayersSummary(room),
          started: room.started
        });
      }
      wsSend(client, { type: 'ROOM_LIST', rooms: list });
      break;
    }

    case 'CREATE_ROOM': {
      const battlefield = requestedBattlefield(msg.mapId);
      if (!battlefield) {
        wsSend(client, { type: 'ERROR', message: 'Unknown battlefield. Select a valid map and try again.' });
        return;
      }
      const code = normalizeRoomCode(msg.roomCode);
      if (rooms.has(code)) {
        wsSend(client, { type: 'ERROR', message: `Room ${code} already exists. Join it or pick another code.` });
        return;
      }
      detachClientFromRoom(client);
      const faction = msg.faction === 'severia' ? 'severia' : 'orelia';
      const seed = Number.isInteger(msg.seed) ? msg.seed : (Date.now() & 0x7fffffff) || 2026;
      const room = {
        code,
        battlefield,
        seed,
        started: false,
        players: { orelia: null, severia: null },
        loadouts: { orelia: null, severia: null },
        ready: { orelia: false, severia: false }
      };
      room.players[faction] = client;
      rooms.set(code, room);
      client.roomCode = code;
      client.faction = faction;

      wsSend(client, {
        type: 'ROOM_JOINED',
        ...roomIdentity(room),
        faction,
        isHost: true,
        seed: room.seed,
        players: roomPlayersSummary(room),
        loadouts: room.loadouts,
        ready: room.ready
      });
      break;
    }

    case 'JOIN_ROOM': {
      const code = normalizeRoomCode(msg.roomCode);
      const room = rooms.get(code);
      if (!room) {
        wsSend(client, { type: 'ERROR', message: `Room ${code} not found.` });
        return;
      }
      if (requestedBattlefield(msg.mapId)?.id !== room.battlefield.id) {
        wsSend(client, {
          type: 'ERROR',
          ...roomIdentity(room),
          message: `Room ${code} uses ${room.battlefield.name}. Open ?map=${room.battlefield.id} and join again.`
        });
        return;
      }
      if (client.roomCode === code) {
        wsSend(client, { type: 'ERROR', message: `Already in room ${code}.` });
        return;
      }
      const openFaction = !room.players.orelia ? 'orelia' : !room.players.severia ? 'severia' : null;
      if (!openFaction) {
        wsSend(client, { type: 'ERROR', message: `Room ${code} is already full (2/2 players).` });
        return;
      }
      detachClientFromRoom(client);
      room.players[openFaction] = client;
      client.roomCode = code;
      client.faction = openFaction;

      wsSend(client, {
        type: 'ROOM_JOINED',
        ...roomIdentity(room),
        faction: openFaction,
        isHost: false,
        seed: room.seed,
        players: roomPlayersSummary(room),
        loadouts: room.loadouts,
        ready: room.ready
      });

      broadcastRoom(
        room,
        {
          type: 'PEER_JOINED',
          ...roomIdentity(room),
          faction: openFaction,
          seed: room.seed,
          players: roomPlayersSummary(room),
          loadouts: room.loadouts,
          ready: room.ready
        },
        client
      );
      break;
    }

    case 'SET_LOADOUT': {
      if (!client.roomCode || !client.faction) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      if (Array.isArray(msg.loadout)) {
        room.loadouts[client.faction] = msg.loadout;
      }
      if (typeof msg.ready === 'boolean') {
        room.ready[client.faction] = msg.ready;
      }
      broadcastRoom(room, {
        type: 'LOBBY_STATE',
        ...roomIdentity(room),
        seed: room.seed,
        players: roomPlayersSummary(room),
        loadouts: room.loadouts,
        ready: room.ready
      });

      if (room.players.orelia && room.players.severia && room.ready.orelia && room.ready.severia && !room.started) {
        room.started = true;
        broadcastRoom(room, {
          type: 'MATCH_START',
          ...roomIdentity(room),
          seed: room.seed,
          loadouts: room.loadouts
        });
      }
      break;
    }

    case 'START_MATCH': {
      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      room.started = true;
      if (msg.loadouts && typeof msg.loadouts === 'object') {
        if (Array.isArray(msg.loadouts.orelia)) room.loadouts.orelia = msg.loadouts.orelia;
        if (Array.isArray(msg.loadouts.severia)) room.loadouts.severia = msg.loadouts.severia;
      }
      broadcastRoom(room, {
        type: 'MATCH_START',
        ...roomIdentity(room),
        seed: room.seed,
        loadouts: room.loadouts
      });
      break;
    }

    case 'TICK_CMDS': {
      if (!client.roomCode || !client.faction) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const tick = Number.isInteger(msg.tick) ? msg.tick : 0;
      const cmds = Array.isArray(msg.cmds) ? msg.cmds : [];
      const hash = typeof msg.hash === 'string' ? msg.hash : null;
      broadcastRoom(
        room,
        {
          type: 'TICK_CMDS',
          tick,
          faction: client.faction,
          cmds,
          hash
        },
        client
      );
      break;
    }

    case 'LEAVE_ROOM': {
      const room = rooms.get(client.roomCode);
      detachClientFromRoom(client);
      wsSend(client, { type: 'LEFT_ROOM', ...(room && roomIdentity(room)) });
      break;
    }

    default:
      break;
  }
}

function attachWsClient(socket, initialHead, route) {
  const client = {
    id: nextClientId++,
    route,
    socket,
    roomCode: null,
    faction: null,
    closed: false,
    buffer: Buffer.alloc(0),
    fragOpcode: 0,
    fragChunks: []
  };

  function cleanup() {
    if (client.closed) return;
    client.closed = true;
    detachClientFromRoom(client);
    if (!socket.destroyed) socket.destroy();
  }

  function processBuffer() {
    while (client.buffer.length >= 2) {
      const b0 = client.buffer[0];
      const b1 = client.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (client.buffer.length < 4) return;
        payloadLen = client.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (client.buffer.length < 10) return;
        const bigLen = client.buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_WS_PAYLOAD)) {
          wsSendControl(client, 0x8);
          cleanup();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_WS_PAYLOAD) {
        wsSendControl(client, 0x8);
        cleanup();
        return;
      }

      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + payloadLen;
      if (client.buffer.length < frameLen) return;

      const maskKey = masked ? client.buffer.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(client.buffer.subarray(offset + maskLen, frameLen));
      client.buffer = client.buffer.subarray(frameLen);

      if (masked && maskKey) {
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        wsSendControl(client, 0x8);
        cleanup();
        return;
      }
      if (opcode === 0x9) {
        wsSendControl(client, 0xa, payload);
        continue;
      }
      if (opcode === 0xa) {
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          if (opcode === 0x1) handleWsMessage(client, payload.toString('utf8'));
        } else {
          client.fragOpcode = opcode;
          client.fragChunks = [payload];
        }
      } else if (opcode === 0x0 && client.fragOpcode) {
        client.fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(client.fragChunks);
          const op = client.fragOpcode;
          client.fragOpcode = 0;
          client.fragChunks = [];
          if (op === 0x1) handleWsMessage(client, full.toString('utf8'));
        }
      }
    }
  }

  socket.on('data', (chunk) => {
    if (client.closed) return;
    client.buffer = client.buffer.length ? Buffer.concat([client.buffer, chunk]) : chunk;
    processBuffer();
  });

  socket.on('close', cleanup);
  socket.on('end', cleanup);
  socket.on('error', cleanup);

  if (initialHead && initialHead.length > 0) {
    client.buffer = Buffer.from(initialHead);
    processBuffer();
  }
}

// ============================================================================
// STATIC HTTP SERVER
// ============================================================================
const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendError(res, 405, 'Method Not Allowed');
  }

  let pathname;
  try {
    const urlObj = new URL(req.url, `http://${HOST}:${PORT}`);
    pathname = decodeURIComponent(urlObj.pathname);
    // fs.stat rejects a decoded NUL synchronously, before its callback.
    if (pathname.includes('\0')) return sendError(res, 400, 'Bad Request');
  } catch {
    return sendError(res, 400, 'Bad Request');
  }

  if (pathname === '/guide') {
    res.writeHead(302, { Location: '/guide/' });
    return res.end();
  }
  if (pathname === '/') {
    pathname = '/index.html';
  }

  const resolvedPath = path.resolve(ROOT_DIR, `.${pathname}`);
  if (resolvedPath !== ROOT_DIR && !resolvedPath.startsWith(ROOT_DIR + path.sep)) {
    return sendError(res, 403, 'Forbidden');
  }

  fs.stat(resolvedPath, (statErr, stats) => {
    if (statErr) {
      return sendError(res, 404, 'Not Found');
    }

    const filePath = stats.isDirectory() ? path.join(resolvedPath, 'index.html') : resolvedPath;
    fs.stat(filePath, (fileErr, fileStats) => {
      if (fileErr || !fileStats.isFile()) {
        return sendError(res, 404, 'Not Found');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': fileStats.size,
        'Cache-Control': 'no-store'
      });

      if (req.method === 'HEAD') {
        return res.end();
      }

      const stream = fs.createReadStream(filePath);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendError(res, 500, 'Internal Server Error');
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    });
  });
});

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  let route;
  try {
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    pathname = url.pathname;
    const room = url.searchParams.get('room');
    route = room ? normalizeRoomCode(room) : null;
  } catch {
    socket.destroy();
    return;
  }

  const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
  const wsKey = req.headers['sec-websocket-key'];
  if (pathname !== '/ws' || upgradeHeader !== 'websocket' || typeof wsKey !== 'string') {
    socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    socket.destroy();
    return;
  }

  const acceptKey = crypto
    .createHash('sha1')
    .update(wsKey.trim() + WS_GUID)
    .digest('base64');

  socket.setNoDelay(true);
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${acceptKey}\r\n` +
      '\r\n'
  );

  attachWsClient(socket, head, route);
});

server.listen(PORT, HOST, () => {
  console.log(`CONTACT FRONT: THE LAST SPAN server + Lockstep WS listening at http://${HOST}:${server.address().port} (WS: /ws)`);
});
