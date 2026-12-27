import { useEffect, useRef, useState, type ReactNode } from "react";

interface Props {
  label: string; // what the sheet is asking, for assistive tech
  children: ReactNode;
}

// The bottom sheet both deferred-reveal panels live in — pinned above the
// safe-area inset and fading into the table felt. Shared so JudgePanel and
// ChoicePanel can't drift apart on positioning or z-order. Not modal: the card
// stays readable behind it (its pegs are disabled) and the turn can only end by
// answering, so there is nothing for Escape to do.
export function RevealSheet({ label, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  // It opens under the finger that asked for it, so let a double tap pass.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 300);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 bg-gradient-to-t from-[#122318] via-[#122318]/95 to-transparent fade-in outline-none"
      style={{ pointerEvents: armed ? undefined : "none" }}
    >
      <div className="relative w-full max-w-md mx-auto">{children}</div>
    </div>
  );
}
