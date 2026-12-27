import type { ReactNode } from "react";

// The bottom sheet both deferred-reveal panels live in — pinned above the
// safe-area inset and fading into the table felt. Shared so JudgePanel and
// ChoicePanel can't drift apart on positioning or z-order.
export function RevealSheet({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 bg-gradient-to-t from-[#122318] via-[#122318]/95 to-transparent fade-in">
      <div className="relative w-full max-w-md mx-auto">{children}</div>
    </div>
  );
}
