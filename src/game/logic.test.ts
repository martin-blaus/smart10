import { describe, it, expect, vi } from "vitest";
import { reducer, initialState, emptyStats, normalizeGameState } from "./logic";
import { shuffle } from "./deck";
import type { Action, GameState, Player, RoundStatus } from "../types";

// Decouple the reducer tests from shipped datasets: getCard returns fixtures so
// these tests stay valid no matter which cards ship. "card-011" resolves to an
// answer card; "card-choice" resolves to a choice card labelled A/B (even
// indexes are "A"); any other id resolves to a boolean card whose correct
// options are indexes 0,1,4,5,7,9 (matching CORRECT/WRONG and the reveals).
vi.mock("./deck", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./deck")>();
  const boolCard = {
    id: "bool",
    type: "boolean" as const,
    category: "Test",
    question: "?",
    options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({
      text: `o${i}`,
      correct: [0, 1, 4, 5, 7, 9].includes(i),
    })),
  };
  const answerCard = {
    id: "ans",
    type: "answer" as const,
    category: "Test",
    question: "?",
    options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({
      text: `s${i}`,
      answer: `a${i}`,
    })),
  };
  const choiceCard = {
    id: "cho",
    type: "choice" as const,
    category: "Test",
    question: "?",
    labels: ["A", "B"],
    options: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => ({
      text: `c${i}`,
      label: i % 2 === 0 ? "A" : "B",
    })),
  };
  return {
    ...actual,
    getCard: (id: string | null) =>
      id === "card-011" ? answerCard : id === "card-choice" ? choiceCard : boolCard,
  };
});

// card-001 (Pacific coast). Correct option indexes: 0,1,4,5,7,9.
const CORRECT = 0; // Chile
const WRONG = 2; // Bolivia

function player(name: string, over: Partial<Player> = {}): Player {
  return {
    name,
    token: "🦊",
    score: 0,
    pendingPoints: 0,
    roundStatus: "active",
    stats: emptyStats(),
    ...over,
  };
}

function playing(players: Player[], over: Partial<GameState> = {}): GameState {
  return {
    ...initialState,
    phase: "playing",
    players,
    currentPlayerIndex: 0,
    roundStartPlayerIndex: 0,
    currentCardId: "card-001",
    revealedOptions: [],
    targetScore: 15,
    deck: ["card-002"],
    ...over,
  };
}

// Plays an action on the current turn and moves past the result, so tests that
// only care about consequences can ignore the "resolving" pause.
type WithoutTurn<A> = A extends { turn: number } ? Omit<A, "turn"> : A;
function step(state: GameState, action: WithoutTurn<Action>): GameState {
  const next = reducer(state, { turn: state.turn, ...action } as Action);
  return next.phase === "resolving" ? reducer(next, { type: "CONTINUE", turn: next.turn }) : next;
}

describe("START_GAME", () => {
  it("deals the first card and initializes players", () => {
    const s = step(initialState, {
      type: "START_GAME",
      players: [
        { name: "Ana", token: "🦊" },
        { name: "Beto", token: "🦉" },
      ],
      targetScore: 20,
      deck: ["card-003", "card-001"],
      blitz: false,
    });
    expect(s.phase).toBe("playing");
    expect(s.currentCardId).toBe("card-003");
    expect(s.deck).toEqual(["card-001"]);
    expect(s.usedCardIds).toEqual(["card-003"]);
    expect(s.players.map((p) => p.name)).toEqual(["Ana", "Beto"]);
    expect(s.players.map((p) => p.token)).toEqual(["🦊", "🦉"]);
    expect(s.players.every((p) => p.score === 0)).toBe(true);
    expect(s.targetScore).toBe(20);
    expect(s.currentPlayerIndex).toBe(0);
  });
});

describe("TAP_OPTION", () => {
  it("correct tap adds a pending point and advances to the next active player", () => {
    const s = step(playing([player("A"), player("B"), player("C")]), {
      type: "TAP_OPTION",
      optionIndex: CORRECT,
    });
    expect(s.players[0].pendingPoints).toBe(1);
    expect(s.players[0].roundStatus).toBe("active");
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.revealedOptions).toEqual([CORRECT]);
  });

  it("skips players that are already out when advancing", () => {
    const s = step(
      playing([player("A"), player("B", { roundStatus: "passed" }), player("C")]),
      { type: "TAP_OPTION", optionIndex: CORRECT },
    );
    expect(s.currentPlayerIndex).toBe(2);
  });

  it("wrong tap clears pending points only and marks the player failed", () => {
    const s = step(
      playing([player("A", { pendingPoints: 3, score: 5 }), player("B")]),
      { type: "TAP_OPTION", optionIndex: WRONG },
    );
    expect(s.players[0].roundStatus).toBe("failed");
    expect(s.players[0].pendingPoints).toBe(0);
    expect(s.players[0].score).toBe(5); // banked score untouched
    expect(s.currentPlayerIndex).toBe(1);
  });

  it("is a no-op on an already-revealed option", () => {
    const start = playing([player("A"), player("B")], { revealedOptions: [CORRECT] });
    expect(step(start, { type: "TAP_OPTION", optionIndex: CORRECT })).toBe(
      start,
    );
  });

  it("sole survivor keeps taking consecutive turns", () => {
    const s = step(
      playing([
        player("A"),
        player("B", { roundStatus: "failed" }),
        player("C", { roundStatus: "passed" }),
      ]),
      { type: "TAP_OPTION", optionIndex: CORRECT },
    );
    expect(s.phase).toBe("playing");
    expect(s.currentPlayerIndex).toBe(0);
    expect(s.players[0].pendingPoints).toBe(1);
  });

  it("does NOT end the round when the last correct option is revealed (players must still decide)", () => {
    // All 6 correct revealed after this tap, but 4 wrong options remain hidden.
    // The sole active player must still choose to plant or risk another pick.
    const start = playing([player("A", { pendingPoints: 4 }), player("B", { roundStatus: "failed" })], {
      revealedOptions: [0, 1, 4, 5, 7],
    });
    const s = step(start, { type: "TAP_OPTION", optionIndex: 9 });
    expect(s.phase).toBe("playing");
    expect(s.players[0].pendingPoints).toBe(5); // still pending, not banked
    expect(s.players[0].roundStatus).toBe("active");
  });

  it("ends the round and banks active players when the whole card is uncovered", () => {
    // 9 of 10 options revealed; tapping the last one uncovers the entire card.
    const start = playing(
      [player("A", { pendingPoints: 4 }), player("B", { roundStatus: "failed" })],
      { revealedOptions: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
    );
    const s = step(start, { type: "TAP_OPTION", optionIndex: 9 });
    expect(s.phase).toBe("roundEnd");
    expect(s.players[0].roundStatus).toBe("passed");
    // index 9 (Japón) is correct → pending 4 + 1 = 5, banked.
    expect(s.players[0].score).toBe(5);
    expect(s.players[1].score).toBe(0);
  });
});

describe("PASS", () => {
  it("banks pending points and marks the player passed", () => {
    const s = step(
      playing([player("A", { pendingPoints: 2 }), player("B")]),
      { type: "PASS" },
    );
    expect(s.players[0].score).toBe(2);
    expect(s.players[0].roundStatus).toBe("passed");
    expect(s.currentPlayerIndex).toBe(1);
  });

  it("ends the round when the last active player passes", () => {
    const s = step(
      playing([player("A", { pendingPoints: 3 }), player("B", { roundStatus: "failed" })]),
      { type: "PASS" },
    );
    expect(s.phase).toBe("roundEnd");
    expect(s.players[0].score).toBe(3);
  });
});

describe("NEXT_ROUND", () => {
  const roundEnd = (players: Player[], over: Partial<GameState> = {}): GameState => ({
    ...playing(players, over),
    phase: "roundEnd",
  });

  it("ends the game when a unique leader reached the target", () => {
    const s = step(roundEnd([player("A", { score: 15 }), player("B", { score: 8 })]), {
      type: "NEXT_ROUND",
    });
    expect(s.phase).toBe("gameOver");
    expect(s.winnerIndexes).toEqual([0]);
  });

  it("plays a tiebreaker card when leaders tie at/above the target", () => {
    const s = step(roundEnd([player("A", { score: 16 }), player("B", { score: 16 })]), {
      type: "NEXT_ROUND",
    });
    expect(s.phase).toBe("playing");
    expect(s.currentCardId).toBe("card-002");
  });

  it("deals the next card and rotates the starting player when nobody won", () => {
    const s = step(roundEnd([player("A", { score: 10 }), player("B", { score: 8 })]), {
      type: "NEXT_ROUND",
    });
    expect(s.phase).toBe("playing");
    expect(s.roundStartPlayerIndex).toBe(1);
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.players.every((p) => p.roundStatus === "active")).toBe(true);
    expect(s.players.every((p) => p.pendingPoints === 0)).toBe(true);
  });

  it("recycles played cards when the deck is exhausted", () => {
    const s = step(
      roundEnd([player("A"), player("B")], {
        deck: [],
        usedCardIds: ["card-001", "card-002"],
      }),
      { type: "NEXT_ROUND" },
    );
    expect(s.phase).toBe("playing");
    expect(s.currentCardId).toBe("card-001");
    expect(s.deck).toEqual(["card-002"]);
    expect(s.usedCardIds).toEqual(["card-001"]);
  });
});

describe("RESTART", () => {
  it("returns to setup", () => {
    const s = step(playing([player("A")]), { type: "RESTART" });
    expect(s.phase).toBe("setup");
    expect(s.players).toEqual([]);
  });
});

describe("shuffle", () => {
  it("is a permutation and is deterministic given the rng", () => {
    const rng = () => 0.42; // fixed
    const a = shuffle([1, 2, 3, 4, 5], rng);
    const b = shuffle([1, 2, 3, 4, 5], rng);
    expect(a).toEqual(b);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("TIME_OUT", () => {
  it("fails the current player, resets pending points, and advances turn", () => {
    const p1 = player("Ana", { pendingPoints: 3, roundStatus: "active" });
    const p2 = player("Beto", { pendingPoints: 1, roundStatus: "active" });
    const s = step(playing([p1, p2]), { type: "TIME_OUT" });

    expect(s.players[0].roundStatus).toBe("failed");
    expect(s.players[0].pendingPoints).toBe(0);
    expect(s.currentPlayerIndex).toBe(1); // turn moves to Beto
    expect(s.phase).toBe("playing");
  });
});

describe("answer cards (self-judged)", () => {
  // card-011 is an answer-type card (10 answer options, no correct flags).
  const answering = (players: Player[], over: Partial<GameState> = {}): GameState =>
    playing(players, { currentCardId: "card-011", ...over });

  it("TAP_OPTION reveals the answer and waits for a verdict without scoring", () => {
    const s = step(answering([player("A"), player("B")]), {
      type: "TAP_OPTION",
      optionIndex: 3,
    });
    expect(s.revealedOptions).toEqual([3]);
    expect(s.pendingOptionIndex).toBe(3);
    expect(s.players[0].pendingPoints).toBe(0);
    expect(s.players[0].roundStatus).toBe("active");
    expect(s.currentPlayerIndex).toBe(0); // turn has not advanced
    expect(s.phase).toBe("playing");
  });

  it("blocks TAP_OPTION, PASS and TIME_OUT while a verdict is pending", () => {
    const start = answering([player("A"), player("B")], {
      revealedOptions: [3],
      pendingOptionIndex: 3,
      answerShown: true,
    });
    expect(step(start, { type: "TAP_OPTION", optionIndex: 5 })).toBe(start);
    expect(step(start, { type: "PASS" })).toBe(start);
    expect(step(start, { type: "TIME_OUT" })).toBe(start);
  });

  it("JUDGE_ANSWER correct adds a pending point, records the verdict, advances", () => {
    const start = answering([player("A"), player("B")], {
      revealedOptions: [3],
      pendingOptionIndex: 3,
      answerShown: true,
    });
    const s = step(start, { type: "JUDGE_ANSWER", correct: true });
    expect(s.players[0].pendingPoints).toBe(1);
    expect(s.players[0].roundStatus).toBe("active");
    expect(s.pendingOptionIndex).toBeNull();
    expect(s.optionVerdicts).toEqual({ 3: true });
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.players[0].stats).toMatchObject({ correct: 1, currentStreak: 1, bestStreak: 1 });
  });

  it("JUDGE_ANSWER wrong clears pending points and fails the player", () => {
    const start = answering([player("A", { pendingPoints: 3, score: 5 }), player("B")], {
      revealedOptions: [3],
      pendingOptionIndex: 3,
      answerShown: true,
    });
    const s = step(start, { type: "JUDGE_ANSWER", correct: false });
    expect(s.players[0].roundStatus).toBe("failed");
    expect(s.players[0].pendingPoints).toBe(0);
    expect(s.players[0].score).toBe(5); // banked score untouched
    expect(s.optionVerdicts).toEqual({ 3: false });
    expect(s.currentPlayerIndex).toBe(1);
    expect(s.players[0].stats).toMatchObject({ wrong: 1, timeouts: 0, currentStreak: 0 });
  });

  it("JUDGE_ANSWER is a no-op when no verdict is pending", () => {
    const start = answering([player("A"), player("B")]);
    expect(step(start, { type: "JUDGE_ANSWER", correct: true })).toBe(start);
  });

  it("ends the round and banks when the last option is judged", () => {
    const start = answering(
      [player("A", { pendingPoints: 4 }), player("B", { roundStatus: "failed" })],
      { revealedOptions: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], pendingOptionIndex: 9, answerShown: true },
    );
    const s = step(start, { type: "JUDGE_ANSWER", correct: true });
    expect(s.phase).toBe("roundEnd");
    expect(s.players[0].roundStatus).toBe("passed");
    expect(s.players[0].score).toBe(5); // pending 4 + 1, banked
  });

  it("START_GAME and NEXT_ROUND reset the judging state", () => {
    const s = step(initialState, {
      type: "START_GAME",
      players: [
        { name: "Ana", token: "🦊" },
        { name: "Beto", token: "🦉" },
      ],
      targetScore: 15,
      deck: ["card-011", "card-002"],
      blitz: false,
    });
    expect(s.pendingOptionIndex).toBeNull();
    expect(s.optionVerdicts).toEqual({});
  });
});

describe("stats", () => {
  it("accumulates a correct streak and resets it on a wrong answer", () => {
    const start = playing([player("A"), player("B", { roundStatus: "failed" })]);
    const s1 = step(start, { type: "TAP_OPTION", optionIndex: CORRECT });
    expect(s1.players[0].stats).toMatchObject({ correct: 1, currentStreak: 1, bestStreak: 1 });
    expect(s1.currentPlayerIndex).toBe(0); // sole survivor keeps the turn

    const s2 = step(s1, { type: "TAP_OPTION", optionIndex: 1 }); // also correct
    expect(s2.players[0].stats).toMatchObject({ correct: 2, currentStreak: 2, bestStreak: 2 });

    const s3 = step(s2, { type: "TAP_OPTION", optionIndex: WRONG });
    expect(s3.players[0].stats).toMatchObject({
      correct: 2,
      wrong: 1,
      currentStreak: 0,
      bestStreak: 2,
    });
  });

  it("preserves streak stats across NEXT_ROUND", () => {
    const players = [
      player("A", { stats: { ...emptyStats(), currentStreak: 3, bestStreak: 3 } }),
      player("B"),
    ];
    const start: GameState = { ...playing(players), phase: "roundEnd" };
    const s = step(start, { type: "NEXT_ROUND" });
    expect(s.players[0].stats).toMatchObject({ currentStreak: 3, bestStreak: 3 });
  });

  it("TIME_OUT counts as a timeout, not a wrong answer, and resets the streak", () => {
    const start = playing([
      player("A", { stats: { ...emptyStats(), currentStreak: 2, bestStreak: 2 } }),
      player("B"),
    ]);
    const s = step(start, { type: "TIME_OUT" });
    expect(s.players[0].stats).toMatchObject({
      wrong: 0,
      timeouts: 1,
      currentStreak: 0,
      bestStreak: 2,
    });
  });

  it("PASS increments planted and tracks the best single-round bank", () => {
    const first = step(
      playing([player("A", { pendingPoints: 3 }), player("B")]),
      { type: "PASS" },
    );
    expect(first.players[0].stats).toMatchObject({ planted: 1, bestRound: 3 });

    const second = step(
      playing([
        player("A", { pendingPoints: 1, stats: { ...emptyStats(), planted: 1, bestRound: 3 } }),
        player("B"),
      ]),
      { type: "PASS" },
    );
    // A smaller later round doesn't overwrite the best one.
    expect(second.players[0].stats).toMatchObject({ planted: 2, bestRound: 3 });
  });

  it("a forced bank at round end updates bestRound but not planted", () => {
    const start = playing(
      [player("A", { pendingPoints: 4 }), player("B", { roundStatus: "failed" })],
      { revealedOptions: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
    );
    const s = step(start, { type: "TAP_OPTION", optionIndex: 9 });
    expect(s.phase).toBe("roundEnd");
    expect(s.players[0].stats).toMatchObject({ bestRound: 5, planted: 0 });
  });

  it("START_GAME gives every player fresh stats", () => {
    const s = step(initialState, {
      type: "START_GAME",
      players: [
        { name: "Ana", token: "🦊" },
        { name: "Beto", token: "🦉" },
      ],
      targetScore: 15,
      deck: ["card-001"],
      blitz: false,
    });
    expect(s.players.map((p) => p.stats)).toEqual([emptyStats(), emptyStats()]);
  });
});

// Type-only touch so RoundStatus stays referenced if tests are trimmed.
const _status: RoundStatus = "active";
void _status;

describe("choice cards", () => {
  // Option 0 is labelled "A", option 1 is labelled "B" (see the deck mock).
  function choosing(optionIndex: number): GameState {
    const state = playing([player("Ana"), player("Bea")], {
      currentCardId: "card-choice",
    });
    return step(state, { type: "TAP_OPTION", optionIndex });
  }

  it("reveals the option and waits for a label instead of scoring", () => {
    const s = choosing(0);
    expect(s.revealedOptions).toEqual([0]);
    expect(s.pendingOptionIndex).toBe(0);
    expect(s.players[0].pendingPoints).toBe(0);
    expect(s.currentPlayerIndex).toBe(0);
  });

  it("scores and passes the turn when the label is right", () => {
    const s = step(choosing(0), { type: "CHOOSE_LABEL", label: "A" });
    expect(s.pendingOptionIndex).toBeNull();
    expect(s.optionVerdicts[0]).toBe(true);
    expect(s.players[0].pendingPoints).toBe(1);
    expect(s.players[0].stats.correct).toBe(1);
    expect(s.currentPlayerIndex).toBe(1);
  });

  it("fails the player for the round when the label is wrong", () => {
    const s = step(choosing(0), { type: "CHOOSE_LABEL", label: "B" });
    expect(s.optionVerdicts[0]).toBe(false);
    expect(s.players[0].pendingPoints).toBe(0);
    expect(s.players[0].roundStatus).toBe("failed");
    expect(s.players[0].stats.wrong).toBe(1);
  });

  it("ignores a label that is not on the card", () => {
    const s = step(choosing(0), { type: "CHOOSE_LABEL", label: "Z" });
    expect(s.optionVerdicts[0]).toBe(false);
    expect(s.players[0].roundStatus).toBe("failed");
  });

  it("ignores taps and PASS while a pick is pending", () => {
    const s = choosing(0);
    expect(step(s, { type: "TAP_OPTION", optionIndex: 3 })).toBe(s);
    expect(step(s, { type: "PASS" })).toBe(s);
  });

  it("ignores CHOOSE_LABEL when no pick is pending", () => {
    const s = playing([player("Ana")], { currentCardId: "card-choice" });
    expect(step(s, { type: "CHOOSE_LABEL", label: "A" })).toBe(s);
  });

  it("clears a pending pick when the next card is dealt", () => {
    // Solo, so a wrong pick leaves nobody active and closes the round at once.
    const solo = playing([player("Ana")], {
      currentCardId: "card-choice",
      deck: ["card-choice"],
    });
    const tapped = step(solo, { type: "TAP_OPTION", optionIndex: 0 });
    const failed = step(tapped, { type: "CHOOSE_LABEL", label: "B" });
    expect(failed.phase).toBe("roundEnd");
    const next = step(failed, { type: "NEXT_ROUND" });
    expect(next.pendingOptionIndex).toBeNull();
  });
});

describe("turn resolution", () => {
  const tap = (turn: number, optionIndex: number): Action => ({ type: "TAP_OPTION", turn, optionIndex });

  it("holds on the result before the turn passes", () => {
    const s = reducer(playing([player("A"), player("B")]), tap(0, CORRECT));
    expect(s.phase).toBe("resolving");
    expect(s.currentPlayerIndex).toBe(0);
    expect(s.lastTurn).toEqual({ playerIndex: 0, optionIndex: CORRECT, outcome: "correct", points: 1 });
  });

  it("a double tap never plays for the next player", () => {
    const first = reducer(playing([player("A"), player("B")]), tap(0, CORRECT));
    expect(reducer(first, tap(0, WRONG))).toBe(first);
    const next = reducer(first, { type: "CONTINUE", turn: 0 });
    expect(next.currentPlayerIndex).toBe(1);
    expect(reducer(next, tap(0, WRONG))).toBe(next); // arrived late
    expect(next.players[1].roundStatus).toBe("active");
  });

  it("shows the last reveal before the round ends", () => {
    const s = reducer(playing([player("A")]), tap(0, WRONG));
    expect(s.phase).toBe("resolving");
    expect(reducer(s, { type: "CONTINUE", turn: 0 }).phase).toBe("roundEnd");
  });

  it("a duplicate CONTINUE or TIME_OUT is ignored", () => {
    const out = reducer(playing([player("A"), player("B")]), { type: "TIME_OUT", turn: 0 });
    expect(reducer(out, { type: "TIME_OUT", turn: 0 })).toBe(out);
    const next = reducer(out, { type: "CONTINUE", turn: 0 });
    expect(reducer(next, { type: "CONTINUE", turn: 0 })).toBe(next);
    expect(reducer(next, { type: "TIME_OUT", turn: 0 })).toBe(next);
    expect(next.players[1].roundStatus).toBe("active");
  });

  it("running out of time mid-pick on a choice card fails the player", () => {
    const start = playing([player("A"), player("B")], { currentCardId: "card-choice" });
    const s = reducer(reducer(start, tap(0, 0)), { type: "TIME_OUT", turn: 0 });
    expect(s.lastTurn).toEqual({ playerIndex: 0, optionIndex: 0, outcome: "timeout", points: 0 });
    expect(s.optionVerdicts).toEqual({ 0: false });
    expect(s.pendingOptionIndex).toBeNull();
    expect(s.players[0].stats.timeouts).toBe(1);
  });

  it("starts a new turn number with each card", () => {
    const start: GameState = { ...playing([player("A")]), phase: "roundEnd", turn: 7 };
    const s = reducer(start, { type: "NEXT_ROUND" });
    expect(s.turn).toBe(8);
    expect(s.lastTurn).toBeNull();
  });

  it("survives a database round trip that drops nulls", () => {
    const s = reducer(playing([player("A"), player("B")]), { type: "PASS", turn: 0 });
    const raw = JSON.parse(JSON.stringify(s, (_k, v) => v ?? undefined));
    expect(normalizeGameState(raw).lastTurn).toEqual(s.lastTurn);
  });
});

describe("answer cards: say it before you see it", () => {
  const pending = () =>
    step(playing([player("A", { pendingPoints: 2 }), player("B")], { currentCardId: "card-011" }), {
      type: "TAP_OPTION",
      optionIndex: 3,
    });

  it("can't be judged until the answer is shown", () => {
    const s = pending();
    expect(s.answerShown).toBe(false);
    expect(step(s, { type: "JUDGE_ANSWER", correct: true })).toBe(s);
    const judged = step(step(s, { type: "SHOW_ANSWER" }), { type: "JUDGE_ANSWER", correct: true });
    expect(judged.players[0].pendingPoints).toBe(3);
  });

  it("runs the clock until the answer is shown, and not after", () => {
    const s = pending();
    expect(reducer(s, { type: "TIME_OUT", turn: s.turn }).lastTurn).toMatchObject({
      outcome: "timeout",
      points: 2,
    });
    const shown = step(s, { type: "SHOW_ANSWER" });
    expect(step(shown, { type: "TIME_OUT" })).toBe(shown);
  });

  it("FORFEIT settles it as a miss even before it is shown", () => {
    const s = step(pending(), { type: "FORFEIT" });
    expect(s.players[0].roundStatus).toBe("failed");
    expect(s.currentPlayerIndex).toBe(1);
  });
});

describe("runs and history", () => {
  const start = (cardLimit: number) =>
    reducer(initialState, {
      type: "START_GAME",
      players: [{ name: "A", token: "🦊" }],
      targetScore: 1,
      deck: ["c1", "c2", "c3"],
      blitz: false,
      cardLimit,
    });
  const playCard = (s: GameState) =>
    step(step(s, { type: "TAP_OPTION", optionIndex: CORRECT }), { type: "PASS" });

  it("ends after its last card, not on reaching the target", () => {
    let s = reducer(playCard(start(2)), { type: "NEXT_ROUND" });
    expect(s.phase).toBe("playing");
    s = reducer(playCard(s), { type: "NEXT_ROUND" });
    expect(s.phase).toBe("gameOver");
    expect(s.winnerIndexes).toEqual([0]);
    expect(s.history).toEqual([[1], [2]]);
  });

  it("remembers the biggest pot lost", () => {
    const s = step(playing([player("A", { pendingPoints: 4 }), player("B")]), {
      type: "TAP_OPTION",
      optionIndex: WRONG,
    });
    expect(s.players[0].stats.biggestLoss).toBe(4);
  });
});
