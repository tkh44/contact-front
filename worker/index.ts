import { DurableObject } from 'cloudflare:workers';

export interface Env {
  ASSETS: Fetcher;
  MATCH_ROOM: DurableObjectNamespace<MatchRoom>;
}

type Faction = 'orelia' | 'severia';

interface WsAttachment {
  clientId: string;
  roomCode: string | null;
  faction: Faction | null;
}

interface RoomLoadouts {
  orelia: string[] | null;
  severia: string[] | null;
}

interface RoomReady {
  orelia: boolean;
  severia: boolean;
}

interface PersistedRoomRow {
  [key: string]: SqlStorageValue;
  code: string;
  created: number;
  seed: number;
  started: number;
  loadouts_json: string;
  ready_json: string;
  updated_at: number;
}

interface RoomSnapshot {
  code: string;
  created: boolean;
  seed: number;
  started: boolean;
  loadouts: RoomLoadouts;
  ready: RoomReady;
}

const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000;

export function normalizeRoomCode(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 18);
  return cleaned || `BRIDGE-${Math.floor(100 + Math.random() * 900)}`;
}

function safeSend(ws: WebSocket, payload: unknown): void {
  try {
    ws.send(typeof payload === 'string' ? payload : JSON.stringify(payload));
  } catch {
    // Ignore closed/broken socket; webSocketClose cleans up state
  }
}

function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.log(
    JSON.stringify({
      service: 'contact-front',
      event,
      ts: new Date().toISOString(),
      ...fields
    })
  );
}

/**
 * MatchRoom Durable Object — 1 isolated SQLite-backed instance per multiplayer room code
 * (`env.MATCH_ROOM.getByName(roomCode)`), using the WebSocket Hibernation API
 * (`this.ctx.acceptWebSocket(server)`) and speaking the exact same JSON lockstep protocol
 * as `server.js` (`CREATE_ROOM`, `JOIN_ROOM`, `LIST_ROOMS`, `SET_LOADOUT`, `START_MATCH`,
 * `TICK_CMDS`, `LEAVE_ROOM`, `PING`).
 */
export class MatchRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          code TEXT NOT NULL,
          created INTEGER NOT NULL DEFAULT 0,
          seed INTEGER NOT NULL DEFAULT 2026,
          started INTEGER NOT NULL DEFAULT 0,
          loadouts_json TEXT NOT NULL DEFAULT '{"orelia":null,"severia":null}',
          ready_json TEXT NOT NULL DEFAULT '{"orelia":false,"severia":false}',
          updated_at INTEGER NOT NULL DEFAULT 0
        )
      `);
    });
  }

  private loadRoomSnapshot(fallbackCode = 'BRIDGE-1'): RoomSnapshot {
    const rows = this.ctx.storage.sql
      .exec<PersistedRoomRow>(
        'SELECT code, created, seed, started, loadouts_json, ready_json, updated_at FROM room_state WHERE id = 1'
      )
      .toArray();
    if (rows.length === 0) {
      return {
        code: fallbackCode,
        created: false,
        seed: 2026,
        started: false,
        loadouts: { orelia: null, severia: null },
        ready: { orelia: false, severia: false }
      };
    }
    const row = rows[0];
    let loadouts: RoomLoadouts = { orelia: null, severia: null };
    let ready: RoomReady = { orelia: false, severia: false };
    try {
      const parsed = JSON.parse(row.loadouts_json);
      if (parsed && typeof parsed === 'object') {
        loadouts = {
          orelia: Array.isArray(parsed.orelia) ? parsed.orelia : null,
          severia: Array.isArray(parsed.severia) ? parsed.severia : null
        };
      }
    } catch {
      // keep defaults
    }
    try {
      const parsed = JSON.parse(row.ready_json);
      if (parsed && typeof parsed === 'object') {
        ready = {
          orelia: Boolean(parsed.orelia),
          severia: Boolean(parsed.severia)
        };
      }
    } catch {
      // keep defaults
    }
    return {
      code: row.code || fallbackCode,
      created: row.created === 1,
      seed: Number.isInteger(row.seed) ? row.seed : 2026,
      started: row.started === 1,
      loadouts,
      ready
    };
  }

  private saveRoomSnapshot(snap: RoomSnapshot): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO room_state (id, code, created, seed, started, loadouts_json, ready_json, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code,
         created = excluded.created,
         seed = excluded.seed,
         started = excluded.started,
         loadouts_json = excluded.loadouts_json,
         ready_json = excluded.ready_json,
         updated_at = excluded.updated_at`,
      snap.code,
      snap.created ? 1 : 0,
      snap.seed,
      snap.started ? 1 : 0,
      JSON.stringify(snap.loadouts),
      JSON.stringify(snap.ready),
      Date.now()
    );
  }

  private getAttachment(ws: WebSocket): WsAttachment {
    const raw = ws.deserializeAttachment() as Partial<WsAttachment> | null;
    if (raw && typeof raw.clientId === 'string') {
      return {
        clientId: raw.clientId,
        roomCode: typeof raw.roomCode === 'string' ? raw.roomCode : null,
        faction: raw.faction === 'orelia' || raw.faction === 'severia' ? raw.faction : null
      };
    }
    const fresh: WsAttachment = {
      clientId: crypto.randomUUID(),
      roomCode: null,
      faction: null
    };
    ws.serializeAttachment(fresh);
    return fresh;
  }

  private getActivePlayers(excludeWs: WebSocket | null = null): Record<Faction, WebSocket | null> {
    const players: Record<Faction, WebSocket | null> = {
      orelia: null,
      severia: null
    };
    for (const sock of this.ctx.getWebSockets()) {
      if (excludeWs && sock === excludeWs) continue;
      const att = this.getAttachment(sock);
      if (att.faction === 'orelia' && !players.orelia) {
        players.orelia = sock;
      } else if (att.faction === 'severia' && !players.severia) {
        players.severia = sock;
      }
    }
    return players;
  }

  private playersSummary(players: Record<Faction, WebSocket | null>): { orelia: boolean; severia: boolean } {
    return {
      orelia: Boolean(players.orelia),
      severia: Boolean(players.severia)
    };
  }

  private broadcastRoom(payload: unknown, excludeWs: WebSocket | null = null): void {
    const players = this.getActivePlayers();
    for (const faction of ['orelia', 'severia'] as const) {
      const peer = players[faction];
      if (peer && peer !== excludeWs) {
        safeSend(peer, payload);
      }
    }
  }

  private detachSocketFromRoom(ws: WebSocket): void {
    const att = this.getAttachment(ws);
    if (!att.roomCode && !att.faction) return;

    const code = att.roomCode;
    const faction = att.faction;
    ws.serializeAttachment({
      clientId: att.clientId,
      roomCode: null,
      faction: null
    } satisfies WsAttachment);

    const snap = this.loadRoomSnapshot(code || 'BRIDGE-1');
    const remainingPlayers = this.getActivePlayers(ws);

    if (faction) {
      snap.ready[faction] = false;
    }

    if (!remainingPlayers.orelia && !remainingPlayers.severia) {
      snap.created = false;
      snap.started = false;
      snap.loadouts = { orelia: null, severia: null };
      snap.ready = { orelia: false, severia: false };
      this.saveRoomSnapshot(snap);
      return;
    }

    this.saveRoomSnapshot(snap);
    for (const f of ['orelia', 'severia'] as const) {
      const peer = remainingPlayers[f];
      if (peer) {
        safeSend(peer, {
          type: 'PEER_LEFT',
          roomCode: snap.code,
          faction,
          players: this.playersSummary(remainingPlayers)
        });
      }
    }
  }

  async getRoomSummary(): Promise<{
    active: boolean;
    roomCode: string;
    players: { orelia: boolean; severia: boolean };
    started: boolean;
  }> {
    const snap = this.loadRoomSnapshot();
    const players = this.getActivePlayers();
    const summary = this.playersSummary(players);
    return {
      active: snap.created && (summary.orelia || summary.severia),
      roomCode: snap.code,
      players: summary,
      started: snap.started
    };
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      const summary = await this.getRoomSummary();
      return Response.json(summary);
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    const initialAttachment: WsAttachment = {
      clientId: crypto.randomUUID(),
      roomCode: null,
      faction: null
    };
    server.serializeAttachment(initialAttachment);
    await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_TTL_MS);

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const rawText = typeof message === 'string' ? message : new TextDecoder().decode(message);
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawText);
    } catch {
      safeSend(ws, { type: 'ERROR', message: 'Invalid JSON message' });
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    // A named WebSocket can only create or join its own Durable Object.
    // Check before detaching a player or updating the SQLite snapshot.
    if (msg.type === 'CREATE_ROOM' || msg.type === 'JOIN_ROOM') {
      const code = normalizeRoomCode(msg.roomCode);
      if (!this.ctx.id.equals(this.env.MATCH_ROOM.idFromName(code))) {
        safeSend(ws, { type: 'ERROR', message: 'Room code does not match the connection.' });
        return;
      }
      msg.roomCode = code;
    }

    switch (msg.type) {
      case 'PING': {
        safeSend(ws, { type: 'PONG', t: typeof msg.t === 'number' ? msg.t : Date.now() });
        break;
      }

      case 'LIST_ROOMS': {
        const summary = await this.getRoomSummary();
        safeSend(ws, {
          type: 'ROOM_LIST',
          rooms: summary.active
            ? [
                {
                  roomCode: summary.roomCode,
                  players: summary.players,
                  started: summary.started
                }
              ]
            : []
        });
        break;
      }

      case 'CREATE_ROOM': {
        this.detachSocketFromRoom(ws);
        const code = normalizeRoomCode(msg.roomCode);
        const existingSnap = this.loadRoomSnapshot(code);
        const activePlayers = this.getActivePlayers(ws);

        if (existingSnap.created && (activePlayers.orelia || activePlayers.severia)) {
          safeSend(ws, {
            type: 'ERROR',
            message: `Room ${code} already exists. Join it or pick another code.`
          });
          return;
        }

        const faction: Faction = msg.faction === 'severia' ? 'severia' : 'orelia';
        const seed =
          typeof msg.seed === 'number' && Number.isInteger(msg.seed)
            ? msg.seed
            : (Date.now() & 0x7fffffff) || 2026;

        const nextSnap: RoomSnapshot = {
          code,
          created: true,
          seed,
          started: false,
          loadouts: { orelia: null, severia: null },
          ready: { orelia: false, severia: false }
        };
        this.saveRoomSnapshot(nextSnap);

        const att = this.getAttachment(ws);
        ws.serializeAttachment({
          clientId: att.clientId,
          roomCode: code,
          faction
        } satisfies WsAttachment);

        const updatedPlayers = this.getActivePlayers();
        logEvent('room_created', { roomCode: code, faction, seed });

        safeSend(ws, {
          type: 'ROOM_JOINED',
          roomCode: code,
          faction,
          isHost: true,
          seed: nextSnap.seed,
          players: this.playersSummary(updatedPlayers),
          loadouts: nextSnap.loadouts,
          ready: nextSnap.ready
        });
        break;
      }

      case 'JOIN_ROOM': {
        this.detachSocketFromRoom(ws);
        const code = normalizeRoomCode(msg.roomCode);
        const snap = this.loadRoomSnapshot(code);
        const activePlayers = this.getActivePlayers(ws);

        if (!snap.created || (!activePlayers.orelia && !activePlayers.severia)) {
          safeSend(ws, { type: 'ERROR', message: `Room ${code} not found.` });
          return;
        }

        const openFaction: Faction | null = !activePlayers.orelia
          ? 'orelia'
          : !activePlayers.severia
            ? 'severia'
            : null;

        if (!openFaction) {
          safeSend(ws, {
            type: 'ERROR',
            message: `Room ${code} is already full (2/2 players).`
          });
          return;
        }

        const att = this.getAttachment(ws);
        ws.serializeAttachment({
          clientId: att.clientId,
          roomCode: code,
          faction: openFaction
        } satisfies WsAttachment);

        const updatedPlayers = this.getActivePlayers();
        const summary = this.playersSummary(updatedPlayers);
        logEvent('room_joined', { roomCode: code, faction: openFaction });

        safeSend(ws, {
          type: 'ROOM_JOINED',
          roomCode: code,
          faction: openFaction,
          isHost: false,
          seed: snap.seed,
          players: summary,
          loadouts: snap.loadouts,
          ready: snap.ready
        });

        this.broadcastRoom(
          {
            type: 'PEER_JOINED',
            roomCode: code,
            faction: openFaction,
            seed: snap.seed,
            players: summary,
            loadouts: snap.loadouts,
            ready: snap.ready
          },
          ws
        );
        break;
      }

      case 'SET_LOADOUT': {
        const att = this.getAttachment(ws);
        if (!att.roomCode || !att.faction) return;
        const snap = this.loadRoomSnapshot(att.roomCode);
        if (!snap.created) return;

        if (Array.isArray(msg.loadout)) {
          snap.loadouts[att.faction] = msg.loadout.filter((x): x is string => typeof x === 'string');
        }
        if (typeof msg.ready === 'boolean') {
          snap.ready[att.faction] = msg.ready;
        }

        const activePlayers = this.getActivePlayers();
        const shouldAutoStart =
          Boolean(activePlayers.orelia) &&
          Boolean(activePlayers.severia) &&
          snap.ready.orelia &&
          snap.ready.severia &&
          !snap.started;

        if (shouldAutoStart) {
          snap.started = true;
        }
        this.saveRoomSnapshot(snap);

        this.broadcastRoom({
          type: 'LOBBY_STATE',
          roomCode: snap.code,
          seed: snap.seed,
          players: this.playersSummary(activePlayers),
          loadouts: snap.loadouts,
          ready: snap.ready
        });

        if (shouldAutoStart) {
          logEvent('match_started', { roomCode: snap.code, seed: snap.seed, trigger: 'both_ready' });
          this.broadcastRoom({
            type: 'MATCH_START',
            roomCode: snap.code,
            seed: snap.seed,
            loadouts: snap.loadouts
          });
        }
        break;
      }

      case 'START_MATCH': {
        const att = this.getAttachment(ws);
        if (!att.roomCode) return;
        const snap = this.loadRoomSnapshot(att.roomCode);
        if (!snap.created) return;

        snap.started = true;
        if (msg.loadouts && typeof msg.loadouts === 'object') {
          const incoming = msg.loadouts as Record<string, unknown>;
          if (Array.isArray(incoming.orelia)) {
            snap.loadouts.orelia = incoming.orelia.filter((x): x is string => typeof x === 'string');
          }
          if (Array.isArray(incoming.severia)) {
            snap.loadouts.severia = incoming.severia.filter((x): x is string => typeof x === 'string');
          }
        }
        this.saveRoomSnapshot(snap);

        logEvent('match_started', { roomCode: snap.code, seed: snap.seed, trigger: 'host_start' });
        this.broadcastRoom({
          type: 'MATCH_START',
          roomCode: snap.code,
          seed: snap.seed,
          loadouts: snap.loadouts
        });
        break;
      }

      case 'TICK_CMDS': {
        const att = this.getAttachment(ws);
        if (!att.roomCode || !att.faction) return;
        const tick = typeof msg.tick === 'number' && Number.isInteger(msg.tick) ? msg.tick : 0;
        const cmds = Array.isArray(msg.cmds) ? msg.cmds : [];
        const hash = typeof msg.hash === 'string' ? msg.hash : null;

        this.broadcastRoom(
          {
            type: 'TICK_CMDS',
            tick,
            faction: att.faction,
            cmds,
            hash
          },
          ws
        );
        break;
      }

      case 'LEAVE_ROOM': {
        this.detachSocketFromRoom(ws);
        safeSend(ws, { type: 'LEFT_ROOM' });
        break;
      }

      default:
        break;
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string, _wasClean: boolean): Promise<void> {
    this.detachSocketFromRoom(ws);
    try {
      if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
        ws.close(code, reason);
      } else {
        ws.close();
      }
    } catch {
      // Already closed
    }
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    this.detachSocketFromRoom(ws);
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // Already closed
    }
  }

  async alarm(): Promise<void> {
    if (this.ctx.getWebSockets().length === 0) {
      this.ctx.storage.sql.exec('DELETE FROM room_state');
    } else {
      await this.ctx.storage.setAlarm(Date.now() + ROOM_IDLE_TTL_MS);
    }
  }
}

/**
 * Legacy WebSocket router for clients that connect to `/ws` first
 * and send `{ type: "CREATE_ROOM" | "JOIN_ROOM", roomCode }` as their
 * initial JSON frame. Connects each room session to its own isolated `MatchRoom` Durable Object
 * via `env.MATCH_ROOM.getByName(roomCode)`.
 */
function handleDynamicRoomWebSocket(env: Env): Response {
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();

  let roomWs: WebSocket | null = null;
  let activeRoomCode: string | null = null;
  let connectingPromise: Promise<WebSocket> | null = null;

  const closeRoomWs = () => {
    const prev = roomWs;
    roomWs = null;
    activeRoomCode = null;
    connectingPromise = null;
    if (prev) {
      try {
        prev.close(1000, 'Room switch or client disconnect');
      } catch {
        // ignore
      }
    }
  };

  const connectToRoomDo = async (roomCode: string): Promise<WebSocket> => {
    closeRoomWs();
    activeRoomCode = roomCode;
    const stub = env.MATCH_ROOM.getByName(roomCode);
    const resp = await stub.fetch(`https://match-room.internal/ws?room=${encodeURIComponent(roomCode)}`, {
      headers: { Upgrade: 'websocket' }
    });
    const doSocket = resp.webSocket;
    if (!doSocket) {
      throw new Error(`Failed to upgrade WebSocket to MatchRoom ${roomCode}`);
    }
    doSocket.accept();
    doSocket.addEventListener('message', (ev) => {
      safeSend(server, ev.data);
    });
    doSocket.addEventListener('close', () => {
      if (roomWs === doSocket) {
        roomWs = null;
        activeRoomCode = null;
      }
    });
    doSocket.addEventListener('error', () => {
      if (roomWs === doSocket) {
        roomWs = null;
        activeRoomCode = null;
      }
    });
    roomWs = doSocket;
    return doSocket;
  };

  server.addEventListener('message', async (ev) => {
    const rawText = typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data as ArrayBuffer);
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawText);
    } catch {
      safeSend(server, { type: 'ERROR', message: 'Invalid JSON message' });
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'PING') {
      safeSend(server, { type: 'PONG', t: typeof msg.t === 'number' ? msg.t : Date.now() });
      return;
    }

    if (msg.type === 'LIST_ROOMS') {
      if (roomWs) {
        safeSend(roomWs, rawText);
      } else {
        safeSend(server, { type: 'ROOM_LIST', rooms: [] });
      }
      return;
    }

    if (msg.type === 'CREATE_ROOM' || msg.type === 'JOIN_ROOM') {
      const targetCode = normalizeRoomCode(msg.roomCode);
      const normalizedPayload = JSON.stringify({ ...msg, roomCode: targetCode });
      try {
        connectingPromise = connectToRoomDo(targetCode);
        const targetSocket = await connectingPromise;
        connectingPromise = null;
        safeSend(targetSocket, normalizedPayload);
      } catch (err) {
        connectingPromise = null;
        logEvent('ws_room_connect_error', {
          roomCode: targetCode,
          error: err instanceof Error ? err.message : String(err)
        });
        safeSend(server, { type: 'ERROR', message: `Unable to connect to room ${targetCode}.` });
      }
      return;
    }

    if (msg.type === 'LEAVE_ROOM') {
      if (connectingPromise) {
        try {
          await connectingPromise;
        } catch {
          // ignore
        }
      }
      if (roomWs) {
        safeSend(roomWs, rawText);
        closeRoomWs();
      }
      safeSend(server, { type: 'LEFT_ROOM' });
      return;
    }

    // Forward lockstep lobby & tick messages (SET_LOADOUT, START_MATCH, TICK_CMDS)
    if (connectingPromise) {
      try {
        const targetSocket = await connectingPromise;
        safeSend(targetSocket, rawText);
        return;
      } catch {
        return;
      }
    }
    if (roomWs && activeRoomCode) {
      safeSend(roomWs, rawText);
    }
  });

  server.addEventListener('close', () => {
    closeRoomWs();
  });
  server.addEventListener('error', () => {
    closeRoomWs();
  });

  return new Response(null, {
    status: 101,
    webSocket: client
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health & room inspection API endpoints
    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        service: 'contact-front',
        title: 'CONTACT FRONT: THE LAST SPAN',
        runtime: 'cloudflare-workers',
        durableObject: 'MatchRoom (SQLite + WebSocket Hibernation)',
        timestamp: new Date().toISOString()
      });
    }

    if (url.pathname.startsWith('/api/rooms/')) {
      const code = normalizeRoomCode(decodeURIComponent(url.pathname.slice('/api/rooms/'.length)));
      const stub = env.MATCH_ROOM.getByName(code);
      const summary = await stub.getRoomSummary();
      return Response.json(summary);
    }

    // WebSocket Lockstep Multiplayer Relay (/ws or /ws/<roomCode> or /ws?room=<roomCode>)
    if (url.pathname === '/ws' || url.pathname.startsWith('/ws/')) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected Upgrade: websocket', {
          status: 426,
          headers: { Upgrade: 'websocket' }
        });
      }

      const pathRoom = url.pathname.startsWith('/ws/') ? decodeURIComponent(url.pathname.slice(4)) : '';
      const queryRoom = url.searchParams.get('room') || url.searchParams.get('roomCode') || '';
      const explicitRoom = (pathRoom || queryRoom).trim();

      if (explicitRoom) {
        // Direct 0-hop WebSocket termination inside the hibernatable MatchRoom Durable Object
        const code = normalizeRoomCode(explicitRoom);
        const stub = env.MATCH_ROOM.getByName(code);
        return stub.fetch(request);
      }

      // Dynamic room routing when client connects to `/ws` and sends CREATE_ROOM / JOIN_ROOM
      return handleDynamicRoomWebSocket(env);
    }

    // Fallback to Workers Static Assets binding (static files normally serve at edge before Worker)
    return env.ASSETS.fetch(request);
  }
} satisfies ExportedHandler<Env>;
