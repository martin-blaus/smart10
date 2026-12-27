import type { Player, TurnResult } from "../types";
import { strings } from "../i18n/strings";

interface Props {
  player: Player;
  pot: number; // points at risk
  result: TurnResult | null; // how the turn just went, while it is on show
}

function resultText({ outcome, points }: TurnResult): string {
  switch (outcome) {
    case "correct":
      return strings.correctSo;
    case "planted":
      return strings.plantedWith(points);
    case "wrong":
      return points > 0 ? strings.wrongLost(points) : strings.wrongSo;
    case "timeout":
      return points > 0 ? strings.timeUpLost(points) : strings.timeUp;
  }
}

// Whose turn it is and how it ended. Each new message slides in, so a change of
// player shows without covering the card.
export function TurnBanner({ player, pot, result }: Props) {
  const tone =
    result === null || result.outcome === "planted"
      ? ""
      : result.outcome === "correct"
        ? "!bg-none !bg-[#17402a] !border-correct-hi/60"
        : "!bg-none !bg-[#4a2018] !border-wrong-hi/60";
  const text = result ? resultText(result) : player.name;

  return (
    <div
      aria-live="polite"
      className={
        "flex items-center justify-between gap-2 panel px-4 py-2 min-h-12 overflow-hidden transition-colors " +
        tone
      }
    >
      <span className="sr-only">{result ? text : strings.turnOf(player.name)}</span>
      <span
        key={`${player.name}:${text}`}
        aria-hidden="true"
        className="slide-in min-w-0 flex items-center gap-2"
      >
        <span className="select-none text-xl">{player.token}</span>
        <span className="min-w-0 font-display text-lg sm:text-xl font-semibold text-parchment leading-tight wrap-anywhere">
          {text}
        </span>
      </span>
      {pot > 0 && (
        <span
          key={pot}
          className="pop shrink-0 rounded-full bg-brass/20 text-brass border border-brass/40 px-3 py-1 text-sm font-bold tabular-nums"
        >
          +{pot}
          <span className="sr-only sm:not-sr-only"> {strings.thisCard}</span>
        </span>
      )}
    </div>
  );
}
