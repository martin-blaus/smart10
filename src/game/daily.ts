import { ALL_CARDS, isAnswerCard } from "../../data";
import type { GameState } from "../types";
import { readStored, writeStored } from "../storage";
import { getOverlay } from "./card_store";
import { getCard, shuffle } from "./deck";
import { reviveState } from "./saved_game";

const KEY = "smart10:daily";
const DAY_MS = 86_400_000;

// Local calendar day, "2026-12-27".
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Small seeded generator (mulberry32), so every device shuffles alike.
function seededRng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// Only cards the app checks itself: a result worth sharing can't be self-judged.
const DAILY_ORDER = shuffle(
  ALL_CARDS.filter((c) => !isAnswerCard(c)).map((c) => c.id),
  seededRng(10),
);

// The day's card, the same on every device. Goes through all of them before
// repeating, stepping over any that have been disabled.
export function dailyCardId(day: string): string {
  const start = Math.floor(Date.parse(day) / DAY_MS) % DAILY_ORDER.length;
  const order = [...DAILY_ORDER.slice(start), ...DAILY_ORDER.slice(0, start)];
  return order.find((id) => getOverlay().get(id)?.disabled !== true) ?? order[0];
}

// One attempt a day: the day's game is kept from its first move to its result.
export function saveDaily(day: string, state: GameState): void {
  writeStored(KEY, { day, state });
}

export function loadDaily(day: string): GameState | null {
  const raw = readStored(KEY) as { day?: unknown; state?: unknown } | null;
  return raw?.day === day ? reviveState(raw.state) : null;
}

// One mark per answer tried, in order: true when it was right.
export function dailyMarks(state: GameState): boolean[] {
  const card = getCard(state.currentCardId);
  if (!card) return [];
  return state.revealedOptions.map((i) => {
    const option = card.options[i];
    return "correct" in option ? option.correct : state.optionVerdicts[i] === true;
  });
}
