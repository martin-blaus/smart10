import { DATASETS, ALL_CARDS } from "../../data";
import type { Card, DatasetKey } from "../../data";
import { getOverlay } from "./card_store";
import { isPlayable } from "./card_check";

export type Rng = () => number;
export type DeckChoice = DatasetKey | "all";
export type { DatasetKey };

// Fisher-Yates. Pure given the rng; defaults to Math.random for real play.
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Seen cards are dealt in blocks of about this many, oldest block first, so
// they come back late without always coming back in the same order.
const SEEN_BLOCK = 10;

// A shuffled list of the chosen dataset's card ids, ready for START_GAME.
// `seen` (least recent first) go after every unseen card.
export function buildDeck(
  deckChoice: DeckChoice = "original",
  rng: Rng = Math.random,
  seen: readonly string[] = [],
): string[] {
  const cards = deckChoice === "all" ? ALL_CARDS : DATASETS[deckChoice];
  const overlay = getOverlay();
  const ids = cards
    .map((c) => c.id)
    .filter((id) => overlay.get(id)?.disabled !== true);
  const block = new Map(seen.map((id, i) => [id, Math.floor(i / SEEN_BLOCK)]));
  // sort() is stable, so each block keeps its shuffled order.
  return shuffle(ids, rng).sort((a, b) => (block.get(a) ?? -1) - (block.get(b) ?? -1));
}

const ALL_CARDS_MAPPED = ALL_CARDS;
const CARDS_BY_ID = new Map<string, Card>(ALL_CARDS_MAPPED.map((c) => [c.id, c]));

export function getCard(id: string | null): Card | null {
  if (!id) return null;
  const base = CARDS_BY_ID.get(id);
  if (!base) return null;
  const ov = getOverlay().get(id);
  if (!ov || (ov.question === undefined && ov.options === undefined)) return base;
  const edited = {
    ...base,
    ...(ov.question !== undefined ? { question: ov.question } : {}),
    ...(ov.options !== undefined ? { options: ov.options } : {}),
  };
  // Edits come from outside the app; a malformed one must not reach a game.
  return isPlayable(edited) ? edited : base;
}
