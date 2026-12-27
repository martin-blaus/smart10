import type { Player, TurnOutcome } from "../types";
import { strings } from "../i18n/strings";

interface Props {
  outcome: TurnOutcome | null; // null when a card is just starting
  player: Player | null; // who plays next; null when nobody new does
  onSkip: () => void;
}

const OUTCOME_LABEL: Record<TurnOutcome, string> = {
  correct: strings.correctSo,
  wrong: strings.wrongSo,
  timeout: strings.timeUp,
  planted: strings.statusPassed,
};

// Brief full-screen flash between turns: how the last one went and who is next.
// Purely presentational — useTurnFlow decides when it shows and for how long.
export function TurnTransition({ outcome, player, onSkip }: Props) {
  const good = outcome === "correct";
  const bad = outcome === "wrong" || outcome === "timeout";

  return (
    <div
      onClick={onSkip}
      role="status"
      aria-live="assertive"
      className={
        "fixed inset-0 z-50 backdrop-blur-sm flex flex-col items-center justify-center px-6 text-center fade-in [overscroll-behavior:contain] " +
        (good ? "bg-[#17402a]/95" : bad ? "bg-[#4a2018]/95" : "bg-[#122318]/95")
      }
    >
      {outcome && (
        <span
          className={
            "eyebrow text-2xl mb-6 " +
            (good ? "text-correct-hi" : bad ? "text-wrong-hi" : "text-parchment-dim")
          }
        >
          {OUTCOME_LABEL[outcome]}
        </span>
      )}
      {player && (
        <>
          <span className="eyebrow text-parchment-dim mb-3">{strings.turnNext}</span>
          <div className="flex flex-col items-center gap-2">
            <span aria-hidden="true" className="select-none text-5xl">
              {player.token}
            </span>
            <span className="font-display text-3xl font-bold text-parchment">
              {player.name}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
