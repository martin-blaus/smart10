import { collection, getDocs } from "firebase/firestore";
import { db } from "./config";
import { setOverlay, type CardOverlayEntry } from "../game/card_store";
import { ALL_CARDS, type CardOption } from "../../data";

const BASE = new Map(ALL_CARDS.map((c) => [c.id, c]));

// Fetch the Firestore `cards` collection and reduce it to an overlay of only
// the differences from the bundled JSON (disabled flags + edited content), so
// the cache stays small. Fire-and-forget on app start; failures are ignored
// and gameplay falls back to the bundled cards.
export async function fetchCardOverlay(): Promise<void> {
  const snap = await getDocs(collection(db, "cards"));
  const map = new Map<string, CardOverlayEntry>();

  snap.forEach((docSnap) => {
    const d = docSnap.data();
    const base = BASE.get(docSnap.id);
    const entry: CardOverlayEntry = {};

    if (d.disabled === true) entry.disabled = true;

    if (base) {
      if (typeof d.question === "string" && d.question !== base.question) {
        entry.question = d.question;
      }
      if (Array.isArray(d.options) && JSON.stringify(d.options) !== JSON.stringify(base.options)) {
        entry.options = d.options as CardOption[];
      }
    } else {
      // Card lives only in Firestore — carry its content so it can still render.
      if (typeof d.question === "string") entry.question = d.question;
      if (Array.isArray(d.options)) entry.options = d.options as CardOption[];
    }

    if (entry.disabled || entry.question !== undefined || entry.options !== undefined) {
      map.set(docSnap.id, entry);
    }
  });

  setOverlay(map);
}
