import { useEffect, useRef } from "react";

/**
 * A small pointer-tracked highlight clipped inside a card. Gated at the source
 * (fine pointer, hover-capable, motion allowed) so it never attaches a listener
 * at all on touch or under prefers-reduced-motion, rather than animating
 * something that then gets hidden.
 */
export function usePointerLight<C extends HTMLElement, L extends HTMLElement = HTMLSpanElement>() {
  const containerRef = useRef<C>(null);
  const lightRef = useRef<L>(null);

  useEffect(() => {
    const container = containerRef.current;
    const light = lightRef.current;
    if (!container || !light) return undefined;

    const enabled = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

    function handleMove(e: PointerEvent) {
      if (!enabled.matches || e.pointerType === "touch") return;
      const r = container!.getBoundingClientRect();
      light!.style.transform = `translate(${e.clientX - r.left - 90}px, ${e.clientY - r.top - 90}px)`;
      light!.style.opacity = "1";
    }
    function handleLeave() {
      light!.style.opacity = "0";
    }
    function handleEnabledChange() {
      light!.style.opacity = "0";
    }

    container.addEventListener("pointermove", handleMove);
    container.addEventListener("pointerleave", handleLeave);
    enabled.addEventListener("change", handleEnabledChange);

    return () => {
      container.removeEventListener("pointermove", handleMove);
      container.removeEventListener("pointerleave", handleLeave);
      enabled.removeEventListener("change", handleEnabledChange);
    };
  }, []);

  return { containerRef, lightRef };
}
