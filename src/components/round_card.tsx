import type { Card } from "../../data";
import { strings } from "../i18n/strings";
import { OptionPeg } from "./option_peg";

interface Props {
  card: Card;
  revealed: number[];
  revealAll?: boolean;
  cardNumber?: number; // nth card of the game, shown beside the category
  disabled?: boolean;
  // Heading level for the question. The screen's main heading is elsewhere at
  // round end, so the dial renders the question as plain text there.
  questionAs?: "h1" | "p";
  onTap?: (optionIndex: number) => void;
  justRevealedIndex?: number | null;
  // The option picked but not settled yet; its answer stays hidden.
  pendingIndex?: number | null;
  // Answer-card verdicts (option index → judged correct), used to color pegs.
  verdicts?: Record<number, boolean>;
}

// Each column of 5 pegs traces one side of an ellipse: the middle peg bows out
// the most, the top and bottom pegs pull in toward the poles. Together the two
// columns form the oval of the dial. `row` is 0..4 within a column.
const ELLIPSE_AMPLITUDE = 20; // px the middle peg bows outward
// The 5 bow magnitudes are fixed, so compute them once instead of per render.
const ARC_MAGNITUDE = [0, 1, 2, 3, 4].map((row) => {
  const t = (row - 2) / 2; // -1..1
  return ELLIPSE_AMPLITUDE * Math.sqrt(1 - t * t);
});
function arcOffset(row: number, side: "left" | "right"): number {
  return side === "left" ? -ARC_MAGNITUDE[row] : ARC_MAGNITUDE[row];
}

// On phones, a card with any option longer than this uses one full-width column
// instead of two narrow ones.
const WORDY_OPTION = 34;

// The signature "dial": a cream, brass-rimmed card with the question in the
// center and the 10 numbered answer pegs arranged in an oval around it.
export function RoundCard({
  card,
  revealed,
  revealAll,
  cardNumber,
  disabled,
  questionAs = "h1",
  onTap,
  justRevealedIndex,
  pendingIndex,
  verdicts,
}: Props) {
  const left = card.options.slice(0, 5);
  const right = card.options.slice(5, 10);
  const Question = questionAs;
  const wordy = card.options.some((o) => o.text.length > WORDY_OPTION);

  const renderPeg = (option: Card["options"][number], index: number) => {
    const row = index % 5;
    const side = index < 5 ? "left" : "right";
    return (
      <OptionPeg
        key={index}
        option={option}
        number={index + 1}
        revealed={revealAll || revealed.includes(index)}
        disabled={disabled ?? false}
        arc={arcOffset(row, side)}
        onTap={() => onTap?.(index)}
        justRevealed={!revealAll && justRevealedIndex === index}
        concealed={!revealAll && pendingIndex === index}
        verdict={verdicts?.[index]}
      />
    );
  };

  return (
    <div className="dial px-3 py-6 sm:px-10 sm:py-8">
      <div className="text-center mb-5 sm:mb-7 px-2">
        <span className="eyebrow text-brass-text">
          {card.category}
          {cardNumber !== undefined && ` · ${strings.cardNumber(cardNumber)}`}
        </span>
        <Question className="font-display text-xl sm:text-2xl font-semibold text-ink mt-1 leading-snug text-balance">
          {card.question}
        </Question>
      </div>
      <div
        className={
          "grid gap-x-1.5 gap-y-2 sm:grid-cols-2 sm:gap-x-4 " +
          (wordy ? "grid-cols-1" : "grid-cols-2")
        }
      >
        <div className="flex flex-col gap-2 sm:gap-4">
          {left.map((o, i) => renderPeg(o, i))}
        </div>
        <div className="flex flex-col gap-2 sm:gap-4">
          {right.map((o, i) => renderPeg(o, i + 5))}
        </div>
      </div>
    </div>
  );
}
