import { readStored, writeStored } from "../storage";
import type { GameSetup } from "./saved_game";

// Cards in a solo run.
export const RUN_LENGTH = 10;

const KEY = "smart10:best-runs";

// Runs only compare within the same deck and clock.
const slot = (setup: GameSetup) => `${setup.deckChoice}${setup.blitz ? ":blitz" : ""}`;
const loadBests = () => (readStored(KEY) ?? {}) as Record<string, unknown>;

export function bestRun(setup: GameSetup): number | null {
  const best = loadBests()[slot(setup)];
  return typeof best === "number" ? best : null;
}

export function recordRun(setup: GameSetup, score: number): void {
  if (score > (bestRun(setup) ?? 0)) {
    writeStored(KEY, { ...loadBests(), [slot(setup)]: score });
  }
}
