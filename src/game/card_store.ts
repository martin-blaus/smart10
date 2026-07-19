import type { CardOption } from "../../data";

// A per-card overlay applied on top of the bundled JSON at read time. Only
// carries fields that differ from the bundle: `disabled` hides a card from
// new decks; `question`/`options` replace edited content.
export interface CardOverlayEntry {
  disabled?: boolean;
  question?: string;
  options?: CardOption[];
}

const CACHE_KEY = "smart10_card_overlay_v1";

function loadCachedOverlaySync(): Map<string, CardOverlayEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as { data?: Record<string, CardOverlayEntry> };
    return new Map(Object.entries(parsed.data ?? {}));
  } catch {
    return new Map();
  }
}

let overlay: Map<string, CardOverlayEntry> = loadCachedOverlaySync();

export function getOverlay(): Map<string, CardOverlayEntry> {
  return overlay;
}

export function setOverlay(next: Map<string, CardOverlayEntry>): void {
  overlay = next;
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ fetchedAt: Date.now(), data: Object.fromEntries(next) }),
    );
  } catch {
    // localStorage unavailable or over quota — in-memory overlay still works.
  }
}
