import { useEffect, useState } from "react";
import { onDisconnect, onValue, ref, update } from "firebase/database";
import { rtdb } from "../firebase/config";
import type { RoomPlayer } from "./room";

// Keeps this player's `connected` flag true while the app is open, through any
// number of dropped connections. Returns whether we are connected right now.
export function usePresence(roomCode: string, userId: string, me: RoomPlayer | undefined): boolean {
  const [online, setOnline] = useState(false);
  useEffect(() => onValue(ref(rtdb, ".info/connected"), (s) => setOnline(s.val() === true)), []);

  // Somebody without a seat must never write here: it would recreate one.
  const seated = me !== undefined && !me.left;

  // The server forgets the instruction when it runs, so give it again on every
  // reconnection.
  useEffect(() => {
    if (!online || !seated) return;
    const drop = onDisconnect(ref(rtdb, `rooms/${roomCode}/players/${userId}/connected`));
    drop.set(false).catch(() => {});
    return () => void drop.cancel().catch(() => {});
  }, [online, seated, roomCode, userId]);

  // Also covers a second tab of the same player closing.
  const marked = me?.connected === true && !me.skipped;
  useEffect(() => {
    if (!online || !seated || marked) return;
    update(ref(rtdb, `rooms/${roomCode}/players/${userId}`), {
      connected: true,
      skipped: null,
    }).catch(() => {});
  }, [online, seated, marked, roomCode, userId]);

  return online;
}
