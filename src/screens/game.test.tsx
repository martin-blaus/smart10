// @vitest-environment jsdom
import { StrictMode, useReducer } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ALL_CARDS, isAnswerCard, isChoiceCard } from "../../data";
import type { Card } from "../../data";
import { initialState, reducer } from "../game/logic";
import { strings } from "../i18n/strings";
import type { GameState } from "../types";
import { GameScreen } from "./game";

// Voting is the only part of the screen that needs Firebase.
vi.mock("../components/card_voting", () => ({ CardVoting: () => null }));

const boolCard = ALL_CARDS.find((c) => c.id === "orig-041")!; // ¿Es un número primo?
const answerCard = ALL_CARDS.find(isAnswerCard)!;
const choiceCard = ALL_CARDS.find(isChoiceCard)!;

let state: GameState;

function play(card: Card, names: string[], blitz = false) {
  function Harness() {
    const [s, dispatch] = useReducer(reducer, initialState, (init) =>
      reducer(init, {
        type: "START_GAME",
        players: names.map((name) => ({ name, token: "🦊" })),
        targetScore: 15,
        deck: [card.id],
        blitz,
      }),
    );
    state = s;
    return <GameScreen state={s} dispatch={dispatch} onQuit={() => {}} />;
  }
  // StrictMode doubles effects and updaters, which once made one timeout
  // knock out two players.
  render(
    <StrictMode>
      <Harness />
    </StrictMode>,
  );
  act(() => void vi.advanceTimersByTime(450)); // the new-card guard
}

// One second at a time so chained timers get their renders in between.
const wait = (seconds: number) => {
  for (let i = 0; i < seconds; i++) act(() => void vi.advanceTimersByTime(1000));
};
const tap = (text: string) => fireEvent.click(screen.getByText(text, { exact: true }));
const clock = () => screen.getByText(/^\d+s$/).textContent;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("a double tap plays only once", () => {
  play(boolCard, ["Ana", "Beto"]);
  wait(2);
  tap("43"); // prime
  tap("36"); // not prime: used to knock Beto out
  expect(state.revealedOptions).toHaveLength(1);
  wait(3);
  expect(state.currentPlayerIndex).toBe(1);
  expect(state.players.map((p) => p.roundStatus)).toEqual(["active", "active"]);
});

it("reveals the last tap before showing the round end", () => {
  play(boolCard, ["Ana"]);
  tap("36");
  expect(screen.queryByText(strings.roundEndTitle)).toBeNull();
  wait(2);
  expect(screen.getByText(strings.roundEndTitle)).toBeTruthy();
});

it("does not show a choice card's answer while asking for it", () => {
  play(choiceCard, ["Ana"]);
  const { text, label } = choiceCard.options[0];
  tap(text);
  expect(screen.getAllByText(label, { exact: true })).toHaveLength(1); // its button only
  tap(label);
  expect(state.optionVerdicts[0]).toBe(true);
});

it("keeps the solo Blitz clock running after a tap", () => {
  play(boolCard, ["Ana"], true);
  tap("43");
  wait(2);
  expect(state.turn).toBe(2);
  const before = parseInt(clock()!);
  wait(3);
  expect(parseInt(clock()!)).toBe(before - 3);
});

it("cancelling the plant dialog does not refill the clock", () => {
  play(boolCard, ["Ana"], true);
  wait(6);
  tap(strings.pass);
  wait(3);
  tap(strings.passConfirmNo);
  expect(clock()).toBe("9s");
});

it("one timeout knocks out one player", () => {
  play(boolCard, ["Ana", "Beto", "Caro"], true);
  wait(19);
  expect(state.players.map((p) => p.roundStatus)).toEqual(["failed", "active", "active"]);
  expect(state.currentPlayerIndex).toBe(1);
});

it("announces how the game goes on from the round end", () => {
  const names = ["Ana", "Beto"];
  const base = reducer(initialState, {
    type: "START_GAME",
    players: names.map((name) => ({ name, token: "🦊" })),
    targetScore: 10,
    deck: [boolCard.id],
    blitz: false,
  });
  const atRoundEnd = (scores: number[]) => {
    cleanup();
    const s: GameState = {
      ...base,
      phase: "roundEnd",
      players: base.players.map((p, i) => ({ ...p, score: scores[i], roundStatus: "passed" })),
    };
    render(<GameScreen state={s} dispatch={() => {}} onQuit={() => {}} />);
  };
  atRoundEnd([9, 4]);
  expect(screen.getByText(strings.nextCard)).toBeTruthy();
  atRoundEnd([11, 4]);
  expect(screen.getByText(strings.seeWinner)).toBeTruthy();
  atRoundEnd([11, 11]);
  expect(screen.getByText(strings.tiebreak)).toBeTruthy();
  expect(screen.getByText(strings.tiebreakNotice("Ana y Beto"))).toBeTruthy();
});

it("ignores a tap that lands as the card appears", () => {
  play(boolCard, ["Ana"]);
  cleanup();
  const fresh = reducer(state, { type: "RESTART" });
  const dispatch = vi.fn();
  const dealt = reducer(fresh, {
    type: "START_GAME",
    players: [{ name: "Ana", token: "🦊" }],
    targetScore: 15,
    deck: [boolCard.id],
    blitz: false,
  });
  render(<GameScreen state={dealt} dispatch={dispatch} onQuit={() => {}} />);
  tap("43");
  expect(dispatch).not.toHaveBeenCalled();
});

it("hides an open answer until the player asks for it", () => {
  play(answerCard, ["Ana"]);
  const { text, answer } = answerCard.options[0];
  tap(text);
  expect(screen.queryByText(answer, { exact: true })).toBeNull();
  tap(strings.showAnswer);
  expect(screen.getAllByText(answer, { exact: true }).length).toBeGreaterThan(0);
  tap(strings.judgeCorrect);
  act(() => void vi.advanceTimersByTime(300));
  expect(state.players[0].pendingPoints).toBe(1);
});

it("shows the stakes on the plant button, without giving a turn away early", () => {
  play(boolCard, ["Ana"]);
  tap("43");
  expect(screen.queryByText(strings.passWith(1))).toBeNull(); // peg still turning
  wait(1);
  expect(screen.getByText(strings.passWith(1))).toBeTruthy();
});
