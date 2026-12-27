import type { ChoiceCardOption } from "../../data";
import { strings } from "../i18n/strings";
import { RevealSheet } from "./reveal_sheet";

interface Props {
  option: ChoiceCardOption; // the revealed subject the player must classify
  labels: string[]; // the card's closed label set (2-4)
  onChoose: (label: string) => void;
}

// The pick step on a choice card: the subject is revealed and the player picks
// which of the card's labels it belongs to. Deliberately does NOT render
// `option.info` the way JudgePanel does — here the answer hasn't been given
// yet, so the hint would give away the label. Unlike JudgePanel this is the
// player's own answer, not the table's verdict, so it auto-validates and there
// is no swipe — just one button per label.
export function ChoicePanel({ option, labels, onChoose }: Props) {
  return (
    <RevealSheet label={strings.choicePrompt}>
      <div className="panel p-4 text-center border border-[color:var(--color-brass-deep)]/40">
        <span className="eyebrow text-parchment-dim block mb-1">
          {strings.choiceSubjectWas}
        </span>
        <p className="font-display text-xl sm:text-2xl font-bold text-brass text-balance">
          {option.text}
        </p>
        <p className="text-parchment-dim text-sm mt-2">{strings.choicePrompt}</p>
      </div>

      {/* Two labels sit side by side; three or four wrap onto their own rows
          so a long label never gets squeezed. */}
      <div
        className={
          "grid gap-2.5 mt-3 " + (labels.length === 2 ? "grid-cols-2" : "grid-cols-1")
        }
      >
        {labels.map((label) => (
          <button
            key={label}
            onClick={() => onChoose(label)}
            className="btn-brass text-base"
          >
            {label}
          </button>
        ))}
      </div>
    </RevealSheet>
  );
}
