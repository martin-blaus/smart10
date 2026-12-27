// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./app";
import { strings } from "./i18n/strings";
import { loadSavedGame } from "./game/saved_game";

vi.mock("./components/card_voting", () => ({ CardVoting: () => null }));
vi.mock("./firebase/card_overlay", () => ({ fetchCardOverlay: () => Promise.resolve() }));
vi.mock("./firebase/seed", () => ({ seedDatabase: vi.fn() }));
vi.mock("./online/room", () => ({}));
vi.mock("./online/OnlineGameContainer", () => ({ default: () => null }));
vi.mock("./hooks/useAuth", () => ({ useAuth: () => ({ uid: null, loading: false }) }));

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

function startMulti(names: string[]) {
  click(strings.modeMulti);
  screen.getAllByRole("textbox").forEach((input, i) =>
    fireEvent.change(input, { target: { value: names[i] } }),
  );
  click(strings.setupStart);
}

function reload() {
  cleanup();
  render(<App />);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  localStorage.setItem("smart10:how-to-seen", "true");
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("resumes a game after a reload, exactly where it was", () => {
  render(<App />);
  startMulti(["Ana", "Beto"]);
  wait(2000);
  click(strings.pass);
  click(strings.passConfirmYes);
  wait(2000);
  const before = loadSavedGame()!.state;
  expect(before.currentPlayerIndex).toBe(1);

  reload();
  click(new RegExp(strings.resumeGame));
  expect(loadSavedGame()!.state).toEqual(before);
  expect(screen.getByText(strings.turnOf("Beto"))).toBeTruthy();
});

it("keeps the game when quitting from the menu, and asks before replacing it", () => {
  render(<App />);
  startMulti(["Ana", "Beto"]);
  const card = loadSavedGame()!.state.currentCardId;
  click(strings.menu);
  click(strings.quit);
  expect(screen.getByRole("button", { name: new RegExp(strings.resumeGame) })).toBeTruthy();

  startMulti(["Ana", "Beto"]);
  click(strings.cancel);
  expect(loadSavedGame()!.state.currentCardId).toBe(card);
});

it("restarts with the same players", () => {
  render(<App />);
  startMulti(["Ana", "Beto"]);
  wait(2000);
  click(strings.pass);
  click(strings.passConfirmYes);
  wait(2000);
  click(strings.menu);
  click(strings.restart);
  click(strings.restartYes);
  const { state } = loadSavedGame()!;
  expect(state.players.map((p) => [p.name, p.roundStatus])).toEqual([
    ["Ana", "active"],
    ["Beto", "active"],
  ]);
});

it("remembers the table", () => {
  render(<App />);
  click(strings.modeMulti);
  click("20");
  click(new RegExp(strings.back));
  startMulti(["Ana", "Beto"]);
  localStorage.removeItem("smart10:game");
  reload();
  click(strings.modeMulti);
  expect(screen.getAllByRole("textbox").map((i) => (i as HTMLInputElement).value)).toEqual([
    "Ana",
    "Beto",
  ]);
  expect(screen.getByRole("button", { name: "20" }).getAttribute("aria-pressed")).toBe("true");
});

it("ignores saved data it can't use", () => {
  localStorage.setItem("smart10:game", '{"state":{"phase":"playing","currentCardId":"gone"},"setup":{}}');
  localStorage.setItem("smart10:table", '{"names":"x","targetScore":999}');
  render(<App />);
  expect(screen.queryByRole("button", { name: new RegExp(strings.resumeGame) })).toBeNull();
  click(strings.modeMulti);
  expect(screen.getAllByRole("textbox")).toHaveLength(2);
});

it("explains the rules once, on first launch", () => {
  localStorage.clear();
  render(<App />);
  expect(screen.getByText(strings.howToSteps[0].title)).toBeTruthy();
  click(strings.howToSkip);
  reload();
  expect(screen.queryByText(strings.howToSteps[0].title)).toBeNull();
});
