import type { GameState } from "../types";
import { readStored, removeStored, writeStored } from "../storage";
import { getCard, type DeckChoice } from "./deck";
import { normalizeGameState } from "./logic";

const KEY = "smart10:game";

// What a local game was started with, so it can be dealt again.
export interface GameSetup {
  players: { name: string; token: string }[];
  target: number;
  deckChoice: DeckChoice;
  blitz: boolean;
  cardLimit: number | null; // set for solo runs
}

export interface SavedGame {
  state: GameState;
  setup: GameSetup;
}

export const isUnderway = (state: GameState) =>
  state.phase === "playing" || state.phase === "resolving" || state.phase === "roundEnd";

// A stored state made safe to play, or null. An app update may have dropped
// cards since it was saved: missing ones leave the deck, and a game whose
// current card is gone can't be resumed.
export function reviveState(raw: unknown): GameState | null {
  if (typeof raw !== "object" || raw === null) return null;
  const state = normalizeGameState(raw as Partial<GameState>);
  if (!getCard(state.currentCardId) || !state.players[state.currentPlayerIndex]) return null;
  return { ...state, deck: state.deck.filter((id) => getCard(id) !== null) };
}

export function saveGame(game: SavedGame): void {
  writeStored(KEY, game);
}

export function loadSavedGame(): SavedGame | null {
  const raw = readStored(KEY) as Partial<SavedGame> | null;
  const state = reviveState(raw?.state);
  if (!raw?.setup || !state || !isUnderway(state)) return null;
  return { state, setup: raw.setup };
}

export function clearSavedGame(): void {
  removeStored(KEY);
}
