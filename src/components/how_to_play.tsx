import { useState } from "react";
import { strings } from "../i18n/strings";

// The rules in three short steps. Goes inside a Modal.
export function HowToPlay({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const steps = strings.howToSteps;
  const { icon, title, body } = steps[step];
  const last = step === steps.length - 1;

  return (
    <>
      <span className="eyebrow text-brass">
        {strings.howToTitle} · {step + 1}/{steps.length}
      </span>
      <div aria-live="polite" className="min-h-52 flex flex-col items-center justify-center gap-2.5">
        <span aria-hidden className="text-5xl select-none">
          {icon}
        </span>
        <h2 className="text-2xl font-bold text-parchment">{title}</h2>
        <p className="text-parchment-dim text-balance">{body}</p>
      </div>
      <div className="flex gap-2.5 mt-3">
        {step > 0 && (
          <button onClick={() => setStep(step - 1)} className="btn-quiet flex-1">
            {strings.back}
          </button>
        )}
        <button onClick={() => (last ? onDone() : setStep(step + 1))} className="btn-brass flex-1">
          {last ? strings.howToDone : strings.howToNext}
        </button>
      </div>
      {!last && (
        <button
          onClick={onDone}
          className="mt-2 min-h-11 px-4 text-sm text-parchment-dim underline cursor-pointer"
        >
          {strings.howToSkip}
        </button>
      )}
    </>
  );
}
