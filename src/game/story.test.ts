import { expect, it } from "vitest";
import type { GameState, PlayerStats } from "../types";
import { emptyStats, initialState } from "./logic";
import { turningPoint } from "./story";

function finished(history: number[][], stats: Partial<PlayerStats>[] = [{}, {}]): GameState {
  return {
    ...initialState,
    phase: "gameOver",
    winnerIndexes: [0],
    history,
    players: stats.map((s, i) => ({
      name: `P${i}`,
      token: "🦊",
      score: 0,
      pendingPoints: 0,
      roundStatus: "passed",
      stats: { ...emptyStats(), ...s },
    })),
  };
}

it("prefers the winner's comeback", () => {
  const s = finished([[0, 6], [10, 6]], [{}, { biggestLoss: 5 }]);
  expect(turningPoint(s)).toEqual({ kind: "comeback", playerIndex: 0, points: 6 });
});

it("falls back to the biggest pot lost, then the best round", () => {
  expect(turningPoint(finished([[5, 4]], [{ bestRound: 6 }, { biggestLoss: 4 }]))).toEqual({
    kind: "loss",
    playerIndex: 1,
    points: 4,
  });
  expect(turningPoint(finished([[5, 4]], [{ bestRound: 6 }, {}]))?.kind).toBe("round");
});

it("says nothing about an even game or a solo run", () => {
  expect(turningPoint(finished([[2, 1]]))).toBeNull();
  expect(turningPoint(finished([[9]], [{ biggestLoss: 6 }]))).toBeNull();
});
