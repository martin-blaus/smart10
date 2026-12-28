import { useEffect, useState } from "react";

// True once `active` has been true for `ms` without a break. A change of `key`
// starts the wait again.
export function useHeldFor(active: boolean, ms: number, key: string | null = null): boolean {
  const [held, setHeld] = useState<{ key: string | null } | null>(null);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setHeld({ key }), ms);
    return () => {
      clearTimeout(t);
      setHeld(null);
    };
  }, [active, ms, key]);
  return active && held !== null && held.key === key;
}
