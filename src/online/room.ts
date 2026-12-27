import { ref, set, get, update, onDisconnect, serverTimestamp } from "firebase/database";
import { rtdb } from "../firebase/config";
import { buildDeck, type DeckChoice } from "../game/deck";
import { getSeenCards } from "../game/seen_cards";
import { initialState, reducer } from "../game/logic";
import type { GameState } from "../types";

const ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface RoomPlayer {
  name: string;
  token: string;
  joinedAt: number;
  connected: boolean;
  left?: boolean; // walked out mid-game; still in `order`, see leaveGame
}

export interface RoomSettings {
  targetScore: number;
  // Typed so a room can never carry a deck id that is no longer registered.
  deckChoice: DeckChoice;
}

export interface Room {
  createdAt: object;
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

/**
 * Generate a random 4-character uppercase alphanumeric room code.
 * Excludes confusing characters like 0, O, 1, I.
 */
export function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[idx];
  }
  return code;
}

/**
 * Create a new room in Firebase RTDB.
 */
export async function createRoom(
  code: string,
  hostUid: string,
  hostName: string,
  hostToken: string,
  targetScore: number = 15,
  deckChoice: DeckChoice = "original"
) {
  const roomRef = ref(rtdb, `rooms/${code}`);
  
  // Verify room doesn't exist already
  const snap = await get(roomRef);
  if (snap.exists()) {
    throw new Error("Room code already exists. Please retry.");
  }

  const roomData = {
    createdAt: serverTimestamp(),
    hostUid,
    status: "lobby",
    settings: {
      targetScore,
      deckChoice,
    },
    players: {
      [hostUid]: {
        name: hostName,
        token: hostToken,
        joinedAt: Date.now(),
        connected: true,
      },
    },
    order: [hostUid],
    game: null,
  };

  await set(roomRef, roomData);
  setupPresence(code, hostUid);
}

/**
 * Join an existing room in Firebase RTDB.
 */
export async function joinRoom(code: string, uid: string, name: string, token: string) {
  const roomRef = ref(rtdb, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) {
    throw new Error("La sala no existe.");
  }

  const room = snap.val() as Room;
  if (room.status !== "lobby") {
    throw new Error("La partida ya comenzó o terminó.");
  }

  if (room.players && Object.keys(room.players).length >= 8) {
    throw new Error("La sala está llena (máximo 8 jugadores).");
  }

  // Update players list and order
  const updates: Record<string, unknown> = {};
  updates[`players/${uid}`] = {
    name,
    token,
    joinedAt: Date.now(),
    connected: true,
  };

  if (!room.order.includes(uid)) {
    updates["order"] = [...room.order, uid];
  }

  await update(roomRef, updates);
  setupPresence(code, uid);
}

/**
 * Setup connection monitoring to set connected: false on player disconnect.
 */
export function setupPresence(code: string, uid: string) {
  const playerConnectedRef = ref(rtdb, `rooms/${code}/players/${uid}/connected`);
  // When disconnected from the Firebase server, set connected to false
  onDisconnect(playerConnectedRef).set(false);
}

/**
 * Leave a room. If host leaves, we can handle it (optional/V1 alerts user).
 */
export async function leaveRoom(code: string, uid: string) {
  const roomRef = ref(rtdb, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) return;

  const room = snap.val() as Room;
  const updates: Record<string, unknown> = {};

  // Remove player
  updates[`players/${uid}`] = null;
  updates["order"] = room.order.filter(id => id !== uid);

  // If host leaves, and other players are left, designate a new host (or end room)
  if (room.hostUid === uid) {
    const remainingPlayers = room.order.filter(id => id !== uid);
    if (remainingPlayers.length > 0) {
      updates["hostUid"] = remainingPlayers[0];
    } else {
      // Room empty, remove room
      await set(roomRef, null);
      return;
    }
  }

  await update(roomRef, updates);
}

/**
 * Leave while a game is on. Turns are matched to `order` by position, so the
 * player stays listed but marked as gone; the host's device plays past them.
 */
export async function leaveGame(code: string, uid: string, room: Room) {
  const updates: Record<string, unknown> = {
    [`players/${uid}/left`]: true,
    [`players/${uid}/connected`]: false,
  };
  if (room.hostUid === uid) {
    const others = room.order.filter((id) => id !== uid && !room.players[id]?.left);
    const heir = others.find((id) => room.players[id]?.connected) ?? others[0];
    if (!heir) {
      await set(ref(rtdb, `rooms/${code}`), null);
      return;
    }
    updates.hostUid = heir;
  }
  await update(ref(rtdb, `rooms/${code}`), updates);
}

/**
 * Deal a fresh game to everyone in the room. Host only; used by both the lobby
 * and "play again".
 */
export async function startOnlineGame(code: string, room: Room) {
  const order = room.order.filter((uid) => !room.players[uid].left);
  const state = reducer(initialState, {
    type: "START_GAME",
    players: order.map((uid) => ({
      name: room.players[uid].name,
      token: room.players[uid].token,
    })),
    targetScore: room.settings.targetScore,
    deck: buildDeck(room.settings.deckChoice, undefined, getSeenCards()),
    blitz: false,
  });
  await update(ref(rtdb, `rooms/${code}`), {
    order,
    game: { state, version: 1 },
    status: "playing",
  });
}
