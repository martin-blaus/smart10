import type { AnswerCardOption } from "../../data";
import { strings } from "../i18n/strings";
import { RevealSheet } from "./reveal_sheet";

interface Props {
  option: AnswerCardOption;
  onShow: () => void;
}

// First half of an open answer: the player commits out loud before anyone sees
// it. JudgePanel takes over once it is shown.
export function SayPanel({ option, onShow }: Props) {
  return (
    <RevealSheet label={strings.sayPrompt}>
      <div className="panel p-4 text-center border border-[color:var(--color-brass-deep)]/40">
        <span className="eyebrow text-parchment-dim block mb-1">{strings.choiceSubjectWas}</span>
        <p className="font-display text-xl sm:text-2xl font-bold text-brass text-balance">
          {option.text}
        </p>
        <p className="text-parchment-dim text-sm mt-2">{strings.sayPrompt}</p>
      </div>
      <button onClick={onShow} className="btn-brass w-full mt-3">
        {strings.showAnswer}
      </button>
    </RevealSheet>
  );
}
