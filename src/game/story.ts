import type { GameState } from "../types";

export interface TurningPoint {
  kind: "comeback" | "loss" | "round";
  playerIndex: number;
  points: number;
}

const COMEBACK_MIN = 4;
const LOSS_MIN = 3;
const ROUND_MIN = 4;

// The moment that decided a finished multiplayer game: the winner's comeback,
// else the biggest pot somebody lost, else the best round. Null when nothing
// stood out.
export function turningPoint(state: GameState): TurningPoint | null {
  const winner = state.winnerIndexes[0];
  if (winner === undefined || state.players.length < 2) return null;

  const deficit = Math.max(0, ...state.history.map((scores) => Math.max(...scores) - scores[winner]));
  if (deficit >= COMEBACK_MIN) return { kind: "comeback", playerIndex: winner, points: deficit };

  const top = (kind: "loss" | "round", values: number[], min: number): TurningPoint | null => {
    const points = Math.max(...values);
    return points >= min ? { kind, playerIndex: values.indexOf(points), points } : null;
  };
  return (
    top("loss", state.players.map((p) => p.stats.biggestLoss), LOSS_MIN) ??
    top("round", state.players.map((p) => p.stats.bestRound), ROUND_MIN)
  );
}
