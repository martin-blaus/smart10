import { useState } from "react";
import type { GameState } from "../types";
import { dailyMarks } from "../game/daily";
import { strings } from "../i18n/strings";

interface Props {
  day: string; // "2026-12-27"
  state: GameState;
  onBack: () => void;
}

export const marksText = (state: GameState) =>
  dailyMarks(state)
    .map((right) => (right ? "🟩" : "🟥"))
    .join("");

// How the daily card went, ready to share. No answers in the text, so it can't
// spoil the card for whoever receives it.
export function DailyResultScreen({ day, state, onBack }: Props) {
  const [copied, setCopied] = useState(false);
  const { score } = state.players[0];
  const marks = marksText(state);

  const share = async () => {
    const date = day.split("-").reverse().join("/");
    const text = strings.dailyShareText(date, marks, score, window.location.origin);
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      // Share sheet dismissed, or the browser refused: nothing to recover.
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-5 py-10 gap-6 text-center">
      <span className="eyebrow text-brass">{strings.dailyTitle}</span>
      <h1 className="font-display text-5xl font-bold text-parchment tabular-nums">
        {score} {strings.points}
      </h1>
      <p aria-hidden className="text-2xl tracking-wider wrap-anywhere">
        {marks}
      </p>
      <p className="text-parchment-dim">{strings.dailyTomorrow}</p>
      <div className="w-full max-w-sm flex flex-col gap-2.5">
        <button onClick={share} className="btn-brass text-lg">
          {copied ? strings.dailyCopied : strings.dailyShare}
        </button>
        <button onClick={onBack} className="btn-quiet">
          {strings.backHome}
        </button>
      </div>
    </div>
  );
}
