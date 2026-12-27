import type { CardOption } from "../../data";
import { optionReveal } from "../../data";

interface Props {
  option: CardOption;
  number: number; // 1-based position on the card
  revealed: boolean;
  disabled: boolean;
  arc: number; // horizontal nudge (px) following the dial's oval; wide screens only
  onTap: () => void;
  justRevealed?: boolean;
  // Picked but not settled: keep the hidden half (answer/label and info) off the
  // dial, or it would give the answer away while the player is still choosing.
  concealed?: boolean;
  // Answer- and choice-card options only: the outcome once delivered.
  // `undefined` means not yet resolved (or never tapped) → reveals neutrally.
  verdict?: boolean;
}

// One answer on the dial: a numbered brass peg + its label. On reveal a boolean
// option flips to green (correct) or red (wrong) with ✓ / ✗; an answer or
// choice option shows its hidden answer/label — colored by the outcome, or
// neutral brass until it has one.
export function OptionPeg({
  option,
  number,
  revealed,
  disabled,
  arc,
  onTap,
  justRevealed,
  concealed,
  verdict,
}: Props) {
  const shell =
    "flex items-center gap-2 sm:gap-2.5 rounded-3xl pl-1.5 pr-2 sm:pr-3 py-1.5 text-left border min-h-12 w-full";
  const disc =
    "grid place-items-center shrink-0 w-7 h-7 sm:w-9 sm:h-9 rounded-full font-display font-bold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]";
  // Brass number disc, shared by the unrevealed peg and the neutral (unjudged)
  // reveal of an answer option.
  const numberDisc =
    disc + " bg-gradient-to-b from-brass-hi to-[color:var(--color-brass-deep)] text-brass-ink";

  // `value` is the hidden half to print (an answer, a label, or nothing for a
  // boolean); `outcome` colours the peg, and is null until a deferred option
  // has been settled. The peg needs no knowledge of card types beyond this.
  const { value: revealedValue, outcome } = optionReveal(option, verdict);

  const shellColor =
    outcome === null
      ? "border-brass/40 bg-cream-hi"
      : outcome
        ? "border-correct/40 bg-correct-soft"
        : "border-wrong/40 bg-wrong-soft";

  // Arc offset lives on this wrapper so it never collides with the flip /
  // press transforms applied to the peg itself.
  return (
    <div
      data-peg
      className="w-full relative sm:translate-x-(--arc)"
      style={{ "--arc": `${arc}px` } as React.CSSProperties}
    >
      {revealed ? (
        <div className={shell + " peg-flip relative " + shellColor}>
          {justRevealed && (
            <div
              className="absolute -inset-px bg-cream-hi border border-[color:var(--color-cream-edge)] rounded-3xl z-10 flex items-center gap-2 sm:gap-2.5 pl-1.5 pr-2 sm:pr-3 suspense-cover pointer-events-none"
              aria-hidden
            >
              <span className="grid place-items-center shrink-0 w-7 h-7 sm:w-9 sm:h-9 rounded-full font-display font-bold text-sm bg-gradient-to-b from-brass-hi to-[color:var(--color-brass-deep)] text-brass-ink">
                {number}
              </span>
              <span className="peg-text text-sm text-ink leading-tight">
                {option.text}
              </span>
            </div>
          )}
          {outcome === null ? (
            <span className={numberDisc} aria-hidden>
              {number}
            </span>
          ) : (
            <span
              className={disc + " text-white " + (outcome ? "bg-correct" : "bg-wrong")}
              aria-hidden
            >
              {outcome ? "✓" : "✗"}
            </span>
          )}
          <span className="peg-text">
            <span className="block text-sm font-bold text-ink leading-tight">
              {option.text}
            </span>
            {!concealed && revealedValue !== null && (
              <span className="block text-[0.8rem] font-semibold text-brass-text leading-tight">
                {revealedValue}
              </span>
            )}
            {!concealed && option.info && (
              <span className="block text-xs text-ink-soft leading-tight">
                {option.info}
              </span>
            )}
          </span>
        </div>
      ) : (
        <button
          onClick={onTap}
          disabled={disabled}
          className={
            shell +
            " bg-cream-hi border-[color:var(--color-cream-edge)] font-semibold" +
            " shadow-[0_1px_3px_rgba(90,60,10,0.18)] transition-[filter,scale]" +
            " hover:brightness-[1.02] active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100"
          }
        >
          <span className={numberDisc}>{number}</span>
          <span className="peg-text text-sm text-ink leading-tight">
            {option.text}
          </span>
        </button>
      )}
    </div>
  );
}
