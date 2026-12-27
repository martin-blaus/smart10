import { useEffect, useRef, useState } from "react";
import type { Action, GameState } from "../types";
import { sounds } from "../sounds";

const FLIP_MS = 400; // the outcome lands as the peg finishes turning
// How long an outcome stays up, once it has landed, before play moves on.
const HOLD_MS = { correct: 400, planted: 600, wrong: 900, timeout: 1200 };
const BIG_LOSS_EXTRA_MS = 500;
// A new card appears under the finger that asked for it; ignore that finger.
const NEW_CARD_GUARD_MS = 400;
// Online, the acting player's device moves the game on. The others only step in
// after this grace period, in case that device is gone.
const FALLBACK_MS = 2500;

// Losing at least this much is worth a scene.
export const BIG_POT = 3;

interface Options {
  acting: boolean; // this device owns the current turn
  outcomeKnown: boolean; // the table just judged it, so there is no suspense
}

// Paces a turn's ending: peg flip → outcome → CONTINUE. Everything is derived
// from GameState, so every device in an online room sees the same.
export function useTurnFlow(
  state: GameState,
  dispatch: (action: Action) => void,
  { acting, outcomeKnown }: Options,
) {
  const [landedTurn, setLandedTurn] = useState<number | null>(null);
  const [readyTurn, setReadyTurn] = useState<number | null>(null);
  const dispatchRef = useRef(dispatch);
  useEffect(() => {
    dispatchRef.current = dispatch;
  });

  const { turn, lastTurn } = state;
  const result = state.phase === "resolving" ? lastTurn : null;
  const outcome = result?.outcome ?? null;
  const points = result?.points ?? 0;
  const flips = result !== null && result.optionIndex !== null && !outcomeKnown;
  const newCard = state.phase === "playing" && lastTurn === null;

  useEffect(() => {
    if (!newCard) return;
    const t = setTimeout(() => setReadyTurn(turn), NEW_CARD_GUARD_MS);
    return () => clearTimeout(t);
  }, [newCard, turn]);

  useEffect(() => {
    if (outcome === null) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const landMs = flips && !reduced ? FLIP_MS : 0;
    const bigLoss = (outcome === "wrong" || outcome === "timeout") && points >= BIG_POT;
    const land = setTimeout(() => {
      setLandedTurn(turn);
      if (outcome === "correct") sounds.correct(points);
      else if (outcome === "planted") sounds.bank();
      else sounds.wrong(bigLoss);
    }, landMs);
    const moveOn = setTimeout(
      () => dispatchRef.current({ type: "CONTINUE", turn }),
      landMs + HOLD_MS[outcome] + (bigLoss ? BIG_LOSS_EXTRA_MS : 0) + (acting ? 0 : FALLBACK_MS),
    );
    return () => {
      clearTimeout(land);
      clearTimeout(moveOn);
    };
  }, [outcome, points, turn, flips, acting]);

  return {
    // The finished turn, once its outcome may be shown.
    landed: landedTurn === turn ? result : null,
    guarding: newCard && readyTurn !== turn,
  };
}
