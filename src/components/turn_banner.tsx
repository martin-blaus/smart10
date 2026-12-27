import type { Player } from "../types";
import { strings } from "../i18n/strings";

interface Props {
  player: Player;
}

// Whose turn it is. Only avatar and name are visible, so the name fits beside
// the round's points on a phone; the full sentence is there for screen readers.
export function TurnBanner({ player }: Props) {
  return (
    <div
      aria-live="polite"
      className="flex items-center justify-between gap-2 panel px-4 py-2 min-h-12"
    >
      <span className="sr-only">{strings.turnOf(player.name)}</span>
      <span aria-hidden="true" className="min-w-0 flex items-center gap-2">
        <span className="select-none text-xl">{player.token}</span>
        <span className="min-w-0 font-display text-lg sm:text-xl font-semibold text-parchment leading-tight wrap-anywhere">
          {player.name}
        </span>
      </span>
      {player.pendingPoints > 0 && (
        <span
          key={player.pendingPoints}
          className="pop shrink-0 rounded-full bg-brass/20 text-brass border border-brass/40 px-3 py-1 text-sm font-bold tabular-nums"
        >
          +{player.pendingPoints}
          <span className="sr-only sm:not-sr-only"> {strings.thisRound}</span>
        </span>
      )}
    </div>
  );
}
