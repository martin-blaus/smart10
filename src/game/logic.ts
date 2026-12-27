import type { Action, GameState, Player, PlayerStats, TurnOutcome } from "../types";
import { getCard } from "./deck";
import { isAnswerCard, isChoiceCard, scoresOnTap } from "../../data";

export const initialState: GameState = {
  phase: "setup",
  players: [],
  currentPlayerIndex: 0,
  roundStartPlayerIndex: 0,
  deck: [],
  usedCardIds: [],
  currentCardId: null,
  revealedOptions: [],
  pendingOptionIndex: null,
  answerShown: false,
  optionVerdicts: {},
  targetScore: 15,
  cardLimit: null,
  history: [],
  turn: 0,
  lastTurn: null,
  winnerIndexes: [],
  blitz: false,
};

// Firebase RTDB silently drops empty arrays, empty objects, and null values on
// write. A GameState round-tripped through the database therefore comes back
// with holes: `revealedOptions`/`usedCardIds`/`winnerIndexes` missing when
// empty, `optionVerdicts` missing when empty, and `pendingOptionIndex` missing
// when null. The reducer and UI assume these are always present (e.g.
// `revealedOptions.includes(...)`), so rehydrate them before use. Pure, so it
// stays safe to call inside an RTDB transaction.
export function normalizeGameState(raw: Partial<GameState>): GameState {
  return {
    ...initialState,
    ...raw,
    players: (raw.players ?? []).map((p) => ({
      ...p,
      score: p.score ?? 0,
      pendingPoints: p.pendingPoints ?? 0,
      roundStatus: p.roundStatus ?? "active",
      stats: { ...emptyStats(), ...(p.stats ?? {}) },
    })),
    deck: raw.deck ?? [],
    usedCardIds: raw.usedCardIds ?? [],
    revealedOptions: raw.revealedOptions ?? [],
    optionVerdicts: raw.optionVerdicts ?? {},
    history: raw.history ?? [],
    winnerIndexes: raw.winnerIndexes ?? [],
    pendingOptionIndex: raw.pendingOptionIndex ?? null,
    currentCardId: raw.currentCardId ?? null,
    lastTurn: raw.lastTurn
      ? {
          ...raw.lastTurn,
          optionIndex: raw.lastTurn.optionIndex ?? null,
          points: raw.lastTurn.points ?? 0,
        }
      : null,
  };
}

export function emptyStats(): PlayerStats {
  return {
    correct: 0,
    wrong: 0,
    timeouts: 0,
    planted: 0,
    bestStreak: 0,
    currentStreak: 0,
    bestRound: 0,
    biggestLoss: 0,
  };
}

function makePlayer(name: string, token: string): Player {
  return {
    name,
    token,
    score: 0,
    pendingPoints: 0,
    roundStatus: "active",
    stats: emptyStats(),
  };
}

// Next player (cyclic) whose round status is still "active". Returns the same
// index when only one active player remains (sole survivor keeps playing), or
// -1 when no player is active.
function nextActiveIndex(players: Player[], from: number): number {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n;
    if (players[i].roundStatus === "active") return i;
  }
  if (players[from]?.roundStatus === "active") return from;
  return -1;
}

// The round does NOT end just because every correct answer happens to be
// revealed — players can't see that, and deciding when to stop is the whole
// game. It ends only when nobody is active or the entire card is uncovered.
function allOptionsRevealed(state: GameState): boolean {
  const card = getCard(state.currentCardId);
  if (!card) return false;
  return state.revealedOptions.length >= card.options.length;
}

// Bank a player's pending points into their permanent score. `plant` marks a
// voluntary PASS (increments the `planted` stat); a forced bank at round end
// (the card ran out, or everyone else is out) passes `plant: false` since
// nobody chose to stop.
function bank(p: Player, plant: boolean): Player {
  return {
    ...p,
    score: p.score + p.pendingPoints,
    roundStatus: "passed" as const,
    stats: {
      ...p.stats,
      planted: p.stats.planted + (plant ? 1 : 0),
      bestRound: Math.max(p.stats.bestRound, p.pendingPoints),
    },
  };
}

// Bank the pending points of every still-active player and move to roundEnd.
function endRound(state: GameState): GameState {
  const players = state.players.map((p) =>
    p.roundStatus === "active" ? bank(p, false) : p,
  );
  return {
    ...state,
    players,
    phase: "roundEnd",
    history: [...state.history, players.map((p) => p.score)],
  };
}

// Who plays once the current turn is over, or null if the round ends instead
// (nobody active, or the whole card is uncovered).
export function nextPlayerIndex(state: GameState): number | null {
  if (allOptionsRevealed(state)) return null;
  const next = nextActiveIndex(state.players, state.currentPlayerIndex);
  return next === -1 ? null : next;
}

// Who has finished, judged between cards. One player has won, several are tied
// (so the next card is a tiebreaker), none means the game goes on. A run
// finishes with its last card.
export function finishersOf(state: GameState): number[] {
  if (state.cardLimit !== null) return state.history.length >= state.cardLimit ? [0] : [];
  const best = Math.max(...state.players.map((p) => p.score));
  if (best < state.targetScore) return [];
  return state.players.flatMap((p, i) => (p.score === best ? [i] : []));
}

function dealCard(state: GameState, startIndex: number): GameState {
  let deck = state.deck;
  let usedCardIds = state.usedCardIds;
  if (deck.length === 0) {
    // Ran out of unseen cards — recycle the played ones (deterministic, so the
    // reducer stays pure). Rare with a real deck; expected with the test set.
    deck = usedCardIds;
    usedCardIds = [];
  }
  const [nextCardId, ...rest] = deck;
  return {
    ...state,
    phase: "playing",
    players: state.players.map((p) => ({
      ...p,
      pendingPoints: 0,
      roundStatus: "active",
    })),
    currentPlayerIndex: startIndex,
    roundStartPlayerIndex: startIndex,
    deck: rest,
    usedCardIds: [...usedCardIds, nextCardId],
    currentCardId: nextCardId,
    revealedOptions: [],
    pendingOptionIndex: null,
    answerShown: false,
    optionVerdicts: {},
    turn: state.turn + 1,
    lastTurn: null,
  };
}

// Score a finished turn and hold in "resolving" so every client can show the
// outcome before CONTINUE moves on.
function resolveTurn(
  state: GameState,
  outcome: TurnOutcome,
  optionIndex: number | null,
): GameState {
  const pot = state.players[state.currentPlayerIndex].pendingPoints;
  return {
    ...state,
    players: state.players.map((p, i) =>
      i === state.currentPlayerIndex ? applyOutcome(p, outcome) : p,
    ),
    phase: "resolving",
    pendingOptionIndex: null,
    answerShown: false,
    lastTurn: {
      playerIndex: state.currentPlayerIndex,
      optionIndex,
      outcome,
      points: outcome === "correct" ? pot + 1 : pot,
    },
  };
}

function applyOutcome(p: Player, outcome: TurnOutcome): Player {
  if (outcome === "planted") return bank(p, true);
  if (outcome === "correct") {
    const currentStreak = p.stats.currentStreak + 1;
    return {
      ...p,
      pendingPoints: p.pendingPoints + 1,
      stats: {
        ...p.stats,
        correct: p.stats.correct + 1,
        currentStreak,
        bestStreak: Math.max(p.stats.bestStreak, currentStreak),
      },
    };
  }
  // Running out of time costs the same as a wrong answer; only stats differ.
  return {
    ...p,
    pendingPoints: 0,
    roundStatus: "failed",
    stats: {
      ...p.stats,
      wrong: p.stats.wrong + (outcome === "wrong" ? 1 : 0),
      timeouts: p.stats.timeouts + (outcome === "timeout" ? 1 : 0),
      currentStreak: 0,
      biggestLoss: Math.max(p.stats.biggestLoss, p.pendingPoints),
    },
  };
}

// Settle the pending reveal: record the verdict against its option, then
// resolve the turn. Shared by the table's verdict, the label pick, and running
// out of time mid-pick.
function settleReveal(
  state: GameState,
  optionIndex: number,
  outcome: "correct" | "wrong" | "timeout",
): GameState {
  return resolveTurn(
    {
      ...state,
      optionVerdicts: { ...state.optionVerdicts, [optionIndex]: outcome === "correct" },
    },
    outcome,
    optionIndex,
  );
}

export function reducer(state: GameState, action: Action): GameState {
  if ("turn" in action && action.turn !== state.turn) return state;
  switch (action.type) {
    case "START_GAME": {
      const players = action.players.map((p) => makePlayer(p.name, p.token));
      const base: GameState = {
        ...initialState,
        players,
        targetScore: action.targetScore,
        deck: action.deck,
        usedCardIds: [],
        blitz: action.blitz,
        cardLimit: action.cardLimit ?? null,
      };
      return dealCard(base, 0);
    }

    case "TAP_OPTION": {
      if (state.phase !== "playing") return state;
      if (state.pendingOptionIndex !== null) return state;
      if (state.revealedOptions.includes(action.optionIndex)) return state;
      const card = getCard(state.currentCardId);
      if (!card) return state;
      const option = card.options[action.optionIndex];
      if (!option) return state;
      const current = state.players[state.currentPlayerIndex];
      if (current.roundStatus !== "active") return state;

      const revealed: GameState = {
        ...state,
        revealedOptions: [...state.revealedOptions, action.optionIndex],
      };

      // Deferred cards only reveal here; JUDGE_ANSWER / CHOOSE_LABEL score them.
      if (!scoresOnTap(card)) {
        return { ...revealed, pendingOptionIndex: action.optionIndex };
      }

      // Boolean cards auto-validate on the tap. (card is narrowed to
      // BooleanCard here, so the option carries a `correct` flag.)
      return resolveTurn(
        revealed,
        card.options[action.optionIndex].correct ? "correct" : "wrong",
        action.optionIndex,
      );
    }

    case "SHOW_ANSWER": {
      if (state.phase !== "playing" || state.pendingOptionIndex === null) return state;
      const card = getCard(state.currentCardId);
      if (state.answerShown || !card || !isAnswerCard(card)) return state;
      return { ...state, answerShown: true };
    }

    case "JUDGE_ANSWER": {
      if (state.phase !== "playing") return state;
      if (state.pendingOptionIndex === null || !state.answerShown) return state;
      const card = getCard(state.currentCardId);
      if (!card || !isAnswerCard(card)) return state;
      return settleReveal(
        state,
        state.pendingOptionIndex,
        action.correct ? "correct" : "wrong",
      );
    }

    case "CHOOSE_LABEL": {
      if (state.phase !== "playing") return state;
      if (state.pendingOptionIndex === null) return state;
      const card = getCard(state.currentCardId);
      if (!card || !isChoiceCard(card)) return state;
      const option = card.options[state.pendingOptionIndex];
      if (!option) return state;
      return settleReveal(
        state,
        state.pendingOptionIndex,
        option.label === action.label ? "correct" : "wrong",
      );
    }

    case "PASS": {
      if (state.phase !== "playing") return state;
      if (state.pendingOptionIndex !== null) return state;
      const current = state.players[state.currentPlayerIndex];
      if (current.roundStatus !== "active") return state;
      return resolveTurn(state, "planted", null);
    }

    case "TIME_OUT": {
      if (state.phase !== "playing") return state;
      // Picking a label or saying the answer is still the player's thinking
      // time. Once the answer is out the table is judging, off the clock.
      if (state.answerShown) return state;
      const pending = state.pendingOptionIndex;
      if (pending === null) return resolveTurn(state, "timeout", null);
      return settleReveal(state, pending, "timeout");
    }

    case "FORFEIT": {
      if (state.phase !== "playing" || state.pendingOptionIndex === null) return state;
      return settleReveal(state, state.pendingOptionIndex, "wrong");
    }

    case "CONTINUE": {
      if (state.phase !== "resolving") return state;
      const next = nextPlayerIndex(state);
      if (next === null) return endRound(state);
      return {
        ...state,
        phase: "playing",
        currentPlayerIndex: next,
        turn: state.turn + 1,
      };
    }

    case "NEXT_ROUND": {
      if (state.phase !== "roundEnd") return state;
      const finishers = finishersOf(state);
      if (finishers.length === 1) {
        return { ...state, phase: "gameOver", winnerIndexes: finishers };
      }
      // Nobody there yet, or a tie: play another card.
      const nextStart =
        (state.roundStartPlayerIndex + 1) % state.players.length;
      return dealCard(state, nextStart);
    }

    case "RESUME":
      return action.state;

    case "RESTART":
      return initialState;

    default:
      return state;
  }
}
