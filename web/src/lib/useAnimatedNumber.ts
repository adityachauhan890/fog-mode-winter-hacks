import { useEffect, useRef, useState } from "react";

const DURATION_MS = 450;

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * Tweens a displayed number toward `value` on every change (cubic ease-out, 450ms),
 * so a backend trace update counts smoothly instead of snapping. Jumps straight to
 * the final value under prefers-reduced-motion.
 */
export function useAnimatedNumber(value: number): number {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);
  const rafRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    displayRef.current = display;
  });

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return undefined;
    }
    const from = displayRef.current;
    if (from === value) return undefined;

    const start = performance.now();
    function tick(now: number) {
      const t = Math.min(1, (now - start) / DURATION_MS);
      setDisplay(from + (value - from) * easeOutCubic(t));
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return display;
}
