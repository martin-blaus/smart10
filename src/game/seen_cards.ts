import { readStored, writeStored } from "../storage";

const KEY = "smart10:seen-cards";

// Cards played on this device across all games, least recent first.
export function getSeenCards(): string[] {
  const raw = readStored(KEY);
  return Array.isArray(raw) ? raw.filter((id) => typeof id === "string") : [];
}

export function markCardSeen(id: string): void {
  writeStored(KEY, [...getSeenCards().filter((seen) => seen !== id), id]);
}
