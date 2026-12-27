import { useEffect, useRef, useState } from "react";
import type { Action, GameState } from "../types";
import { nextPlayerIndex } from "../game/logic";
import { sounds } from "../sounds";

const REVEAL_MS = 650; // peg flip, before anything covers the card
const OVERLAY_MS = 1300;
const HOLD_MS = 900; // time to read the peg when no overlay follows
const FLIP_SOUND_MS = 400; // the sound lands as the peg finishes turning
// Online, the acting player's device moves the game on. The others only step in
// after this grace period, in case that device is gone.
const FALLBACK_MS = 2500;

interface Options {
  acting: boolean; // this device owns the current turn
  outcomeKnown: boolean; // the table just judged it, so there is no suspense
}

// Paces the presentation around turns: the "who starts" intro on each card, and
// the reveal → flash → CONTINUE sequence once a turn resolves. Everything is
// derived from GameState, so every device in an online room sees the same.
export function useTurnFlow(
  state: GameState,
  dispatch: (action: Action) => void,
  { acting, outcomeKnown }: Options,
) {
  const [overlayTurn, setOverlayTurn] = useState<number | null>(null);
  const [introSeenTurn, setIntroSeenTurn] = useState<number | null>(null);
  const dispatchRef = useRef(dispatch);
  useEffect(() => {
    dispatchRef.current = dispatch;
  });

  const { turn, lastTurn } = state;
  const resolving = state.phase === "resolving";
  const outcome = resolving && lastTurn ? lastTurn.outcome : null;
  const hasPeg = resolving && lastTurn !== null && lastTurn.optionIndex !== null;
  const next = resolving ? nextPlayerIndex(state) : null;
  const upNext = next !== null && next !== state.currentPlayerIndex ? next : null;
  const wantsOverlay = resolving && (upNext !== null || outcome === "timeout");
  const showIntro =
    state.phase === "playing" &&
    state.players.length > 1 &&
    lastTurn === null &&
    introSeenTurn !== turn;

  useEffect(() => {
    if (!showIntro) return;
    const t = setTimeout(() => setIntroSeenTurn(turn), OVERLAY_MS);
    return () => clearTimeout(t);
  }, [showIntro, turn]);

  useEffect(() => {
    if (outcome === null) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealMs = hasPeg && !reduced ? REVEAL_MS : 0;
    const timers = [
      setTimeout(
        () => {
          if (outcome === "correct") sounds.correct();
          else if (outcome === "planted") sounds.bank();
          else sounds.wrong();
        },
        hasPeg && !reduced && !outcomeKnown ? FLIP_SOUND_MS : 0,
      ),
      setTimeout(
        () => dispatchRef.current({ type: "CONTINUE", turn }),
        revealMs +
          (wantsOverlay ? OVERLAY_MS : outcome === "planted" ? 0 : HOLD_MS) +
          (acting ? 0 : FALLBACK_MS),
      ),
    ];
    if (wantsOverlay) timers.push(setTimeout(() => setOverlayTurn(turn), revealMs));
    return () => timers.forEach(clearTimeout);
  }, [outcome, turn, hasPeg, wantsOverlay, acting, outcomeKnown]);

  const showResult = wantsOverlay && overlayTurn === turn;
  return {
    overlay: showIntro
      ? { outcome: null, player: state.players[state.currentPlayerIndex] }
      : showResult
        ? { outcome, player: upNext === null ? null : state.players[upNext] }
        : null,
    skip: () => {
      if (showIntro) setIntroSeenTurn(turn);
      else if (acting) dispatch({ type: "CONTINUE", turn });
    },
  };
}
