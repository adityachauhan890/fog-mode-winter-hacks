import { CONFIDENCE_FLOOR, DECAY_K } from "@fogmode/engine";

export interface Freshness {
  label: string;
  isFresh: boolean;
  isFloored: boolean;
}

const FRESH_CUTOFF_MIN = 5;

/**
 * Minutes-since-ping isn't part of the trace API response (only the confidence it
 * produced is), so for the live-backend card we invert the real exported decay
 * constants to estimate it — an honest derivation from real math, not a fabricated
 * value. The exact value is used directly wherever it's already known (the local
 * preview, which holds the real ping age).
 */
export function estimateMinutesSincePing(confidence: number): number | null {
  if (confidence <= CONFIDENCE_FLOOR + 1e-6) return null;
  return -Math.log(confidence) / DECAY_K;
}

export function describeFreshness(minutesSincePing: number | null): Freshness {
  if (minutesSincePing === null) {
    return { label: "Stale · 95m+ ago", isFresh: false, isFloored: true };
  }
  const rounded = Math.max(0, Math.round(minutesSincePing));
  const isFresh = rounded <= FRESH_CUTOFF_MIN;
  return {
    label: `${isFresh ? "Fresh" : "Stale"} · ${rounded}m ago`,
    isFresh,
    isFloored: false,
  };
}
