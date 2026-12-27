import { useEffect, useRef, useState } from "react";

export const BLITZ_SECONDS = 15;

// Seconds left in the current turn. Refills only when `turn` changes: pausing
// (running = false) keeps whatever was left.
export function useBlitzClock(turn: number, running: boolean, onTimeout: () => void): number {
  const [clock, setClock] = useState({ turn, left: BLITZ_SECONDS });
  const left = clock.turn === turn ? clock.left : BLITZ_SECONDS;
  const onTimeoutRef = useRef(onTimeout);
  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  });

  useEffect(() => {
    if (!running || left <= 0) return;
    const t = setTimeout(() => {
      setClock({ turn, left: left - 1 });
      if (left === 1) onTimeoutRef.current();
    }, 1000);
    return () => clearTimeout(t);
  }, [running, turn, left]);

  return left;
}
