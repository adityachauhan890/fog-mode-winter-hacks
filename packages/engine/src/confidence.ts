/**
 * Patchy/stale telemetry confidence model (PLAN.md §2.1).
 *
 * Confidence in the latest reported delay decays exponentially with the time since the
 * last ping. Low confidence widens the arrival uncertainty band asymmetrically: trains
 * rarely run early, so the early side of the band is capped tighter than the late side.
 */

export const HALF_LIFE_MIN = 20;
export const DECAY_K = Math.log(2) / HALF_LIFE_MIN;
export const CONFIDENCE_FLOOR = 0.05;

export const BASE_UNCERTAINTY_MIN = 2;
export const EARLY_SPREAD_MAX_MIN = 15;
export const LATE_SPREAD_MAX_MIN = 60;

/** Confidence in [CONFIDENCE_FLOOR, 1], decaying exponentially with minutes since the last ping. */
export function confidence(minutesSincePing: number): number {
  return Math.max(CONFIDENCE_FLOOR, Math.exp(-DECAY_K * minutesSincePing));
}

export interface UncertaintyBand {
  earliestEta: number;
  expectedEta: number;
  worstCaseEta: number;
  earliestSpread: number;
  worstCaseSpread: number;
  confidence: number;
}

export interface UncertaintyBandInput {
  scheduledArrivalEpochMs: number;
  reportedDelayMinutes: number;
  minutesSincePing: number;
}

const MIN_TO_MS = 60_000;

/** Arrival uncertainty band [earliestEta, expectedEta, worstCaseEta], all as epoch ms. */
export function computeUncertaintyBand(input: UncertaintyBandInput): UncertaintyBand {
  const { scheduledArrivalEpochMs, reportedDelayMinutes, minutesSincePing } = input;
  const conf = confidence(minutesSincePing);

  const earliestSpread = BASE_UNCERTAINTY_MIN + (1 - conf) * EARLY_SPREAD_MAX_MIN;
  const worstCaseSpread = BASE_UNCERTAINTY_MIN + (1 - conf) * LATE_SPREAD_MAX_MIN;

  const expectedEta = scheduledArrivalEpochMs + reportedDelayMinutes * MIN_TO_MS;

  return {
    earliestEta: expectedEta - earliestSpread * MIN_TO_MS,
    expectedEta,
    worstCaseEta: expectedEta + worstCaseSpread * MIN_TO_MS,
    earliestSpread,
    worstCaseSpread,
    confidence: conf,
  };
}
