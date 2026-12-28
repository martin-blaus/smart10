import {
  get,
  onValue,
  ref,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type DataSnapshot,
} from "firebase/database";
import { rtdb } from "../firebase/config";
import { buildDeck, type DeckChoice } from "../game/deck";
import { getSeenCards } from "../game/seen_cards";
import { initialState, reducer } from "../game/logic";
import { freeToken } from "../game/tokens";
import type { GameState } from "../types";

const ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_PLAYERS = 8;
// A code can be reused after this long. Matches database.rules.json.
const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000;

export interface RoomPlayer {
  name: string;
  token: string;
  joinedAt: number;
  connected: boolean;
  left?: boolean; // walked out mid-game; still in `order`, see leaveRoom
  skipped?: boolean; // the others gave up waiting; cleared on reconnecting
}

export interface RoomSettings {
  targetScore: number;
  // Typed so a room can never carry a deck id that is no longer registered.
  deckChoice: DeckChoice;
}

export interface Room {
  createdAt: number;
  hostUid: string;
  status: "lobby" | "playing" | "finished";
  settings: RoomSettings;
  players: Record<string, RoomPlayer>;
  order: string[];
  game: {
    state: Partial<GameState>; // RTDB drops empty values; normalize on read
    version: number;
  } | null;
}

const roomRef = (code: string) => ref(rtdb, `rooms/${code}`);

// Codes avoid characters that are easy to confuse, like 0 and O.
function generateRoomCode(): string {
  return Array.from(
    { length: 4 },
    () => ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)],
  ).join("");
}

// Change a room atomically, so people acting at once can't undo each other.
// `change` may run several times; returning undefined leaves the room as it is
// and null deletes it. Resolves to whether anything was written.
async function changeRoom(
  code: string,
  change: (room: Room) => Room | null | undefined,
): Promise<boolean> {
  // A transaction starts from the locally cached value. Without a listener that
  // is "no room", which would be rejected instead of retried.
  let stop = () => {};
  const first = await new Promise<DataSnapshot>((resolve, reject) => {
    stop = onValue(roomRef(code), resolve, reject);
  });
  try {
    if (!first.exists()) return false;
    const { committed } = await runTransaction(
      roomRef(code),
      (room: Room | null) => (room === null ? undefined : change(room)),
      { applyLocally: false },
    );
    return committed;
  } finally {
    stop();
  }
}

// Not taking turns until they come back.
export const isAway = (p: RoomPlayer | undefined) =>
  p !== undefined && (p.left === true || (p.skipped === true && !p.connected));

// Who should run the room if `hostUid` can't: the first connected player.
export function nextHost(room: Room): string | undefined {
  const others = room.order.filter(
    (uid) => uid !== room.hostUid && room.players[uid] && !room.players[uid].left,
  );
  return others.find((uid) => room.players[uid].connected) ?? others[0];
}

const isGameOn = (room: Room) =>
  room.status === "playing" && room.game?.state.phase !== "gameOver";

/** Open a room and return its code. */
export async function createRoom(uid: string, name: string, token: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateRoomCode();
    const existing = (await get(roomRef(code))).val() as Room | null;
    if (existing && existing.createdAt > Date.now() - ROOM_LIFETIME_MS) continue;
    await set(roomRef(code), {
      createdAt: serverTimestamp(),
      hostUid: uid,
      status: "lobby",
      settings: { targetScore: 15, deckChoice: "original" } satisfies RoomSettings,
      players: { [uid]: { name, token, joinedAt: Date.now(), connected: true } },
      order: [uid],
    });
    return code;
  }
  throw new Error("No se pudo crear la sala. Probá de nuevo.");
}

/**
 * Join a room, or return to it: someone already on the list gets their seat
 * back even mid-game.
 */
export async function joinRoom(code: string, uid: string, name: string, token: string) {
  let problem = "La sala no existe.";
  const joined = await changeRoom(code, (room) => {
    const seat = room.players[uid];
    if (seat) {
      room.players[uid] = { ...seat, connected: true };
      delete room.players[uid].left;
      delete room.players[uid].skipped;
      return room;
    }
    if (room.status !== "lobby") {
      problem = "La partida ya comenzó o terminó.";
      return undefined;
    }
    const others = Object.values(room.players);
    if (others.length >= MAX_PLAYERS) {
      problem = `La sala está llena (máximo ${MAX_PLAYERS} jugadores).`;
      return undefined;
    }
    room.players[uid] = {
      name,
      token: freeToken(others.map((p) => p.token), token),
      joinedAt: Date.now(),
      connected: true,
    };
    room.order = [...room.order, uid];
    return room;
  });
  if (!joined) throw new Error(problem);
}

/** Whether this player still has a seat to go back to after a reload. */
export async function canReturn(code: string, uid: string): Promise<boolean> {
  const room = (await get(roomRef(code))).val() as Room | null;
  const seat = room?.players?.[uid];
  return !!seat && !seat.left && room!.createdAt > Date.now() - ROOM_LIFETIME_MS;
}

/**
 * Take a player out of the room: themselves leaving, or the host removing them.
 * Turns are matched to `order` by position, so while a game is on they stay
 * listed but marked as gone, and the host's device plays past them.
 */
export async function leaveRoom(code: string, uid: string) {
  await changeRoom(code, (room) => {
    if (!room.players[uid]) return undefined;
    const heir = room.hostUid === uid ? nextHost(room) : room.hostUid;
    if (!heir) return null; // last one out
    room.hostUid = heir;
    if (isGameOn(room)) {
      room.players[uid] = { ...room.players[uid], left: true, connected: false };
    } else {
      delete room.players[uid];
      room.order = room.order.filter((id) => id !== uid);
    }
    return room;
  });
}

/** Stop waiting for a disconnected player until they come back. */
export async function skipPlayer(code: string, uid: string) {
  await update(ref(rtdb, `rooms/${code}/players/${uid}`), { skipped: true });
}

/** Take over from a host who is gone, unless somebody already has. */
export async function claimHost(code: string, uid: string, from: string) {
  await runTransaction(ref(rtdb, `rooms/${code}/hostUid`), (current) =>
    current === from ? uid : undefined,
  );
}

/**
 * Deal a fresh game to everyone in the room. Host only; used by both the lobby
 * and "play again".
 */
export async function startOnlineGame(code: string, uid: string) {
  await changeRoom(code, (room) => {
    if (room.hostUid !== uid || isGameOn(room)) return undefined;
    const order = room.order.filter((id) => room.players[id] && !room.players[id].left);
    const players = Object.fromEntries(order.map((id) => [id, room.players[id]]));
    const state = reducer(initialState, {
      type: "START_GAME",
      players: order.map((id) => ({ name: players[id].name, token: players[id].token })),
      targetScore: room.settings.targetScore,
      deck: buildDeck(room.settings.deckChoice, undefined, getSeenCards()),
      blitz: false,
    });
    return { ...room, order, players, status: "playing", game: { state, version: 1 } };
  });
}
