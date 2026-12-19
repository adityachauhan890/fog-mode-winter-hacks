/**
 * Hysteresis + alert-fatigue suppression state machine (PLAN.md §2.3).
 *
 * SAFE -> WATCH -> AT_RISK -> MISSED, with asymmetric entry/exit thresholds: an upgrade
 * (things getting worse) is evaluated against the stricter "pessimistic" margin and can
 * jump straight to the worst applicable severity in a single tick (a sudden +95m delay
 * should not wait for several ticks to reach MISSED). A downgrade (things calming down)
 * is evaluated against the more lenient "optimistic" margin and only ever steps down one
 * level per tick, which is what keeps a momentarily-recovering signal from flapping back
 * and forth across the alert boundary.
 */

import type { ConnectionState } from "./types.js";

export const UNCERTAINTY_PENALTY = 0.3;
export const UNCERTAINTY_RELIEF = 0.5;

export const SAFE_TO_WATCH_THRESHOLD = 20;
export const WATCH_TO_AT_RISK_THRESHOLD = 5;
export const AT_RISK_TO_MISSED_THRESHOLD = -15;
export const AT_RISK_TO_WATCH_THRESHOLD = 15;
export const WATCH_TO_SAFE_THRESHOLD = 30;

export const ALERT_COOLDOWN_MIN = 10;

export interface EffectiveMarginsInput {
  /** connectingDepartureEpochMs - scheduledArrivalEpochMs, in minutes. */
  availableWindowMin: number;
  requiredBufferMin: number;
  reportedDelayMinutes: number;
  earliestSpread: number;
  worstCaseSpread: number;
}

export interface EffectiveMargins {
  rawMargin: number;
  pessimisticEffectiveMargin: number;
  optimisticEffectiveMargin: number;
}

export function computeEffectiveMargins(input: EffectiveMarginsInput): EffectiveMargins {
  const rawMargin = input.availableWindowMin - input.requiredBufferMin - input.reportedDelayMinutes;
  return {
    rawMargin,
    pessimisticEffectiveMargin: rawMargin - UNCERTAINTY_PENALTY * input.worstCaseSpread,
    optimisticEffectiveMargin: rawMargin + UNCERTAINTY_RELIEF * input.earliestSpread,
  };
}

const SEVERITY_RANK: Record<ConnectionState, number> = {
  SAFE: 0,
  WATCH: 1,
  AT_RISK: 2,
  MISSED: 3,
};

/** Exported so callers (e.g. evaluateTick) can detect a severity upgrade without duplicating the ladder. */
export function severityRank(state: ConnectionState): number {
  return SEVERITY_RANK[state];
}

function computeUpgradeBand(
  pessimisticEffectiveMargin: number,
  expectedEtaEpochMs: number,
  connectingDepartureEpochMs: number,
): ConnectionState {
  if (pessimisticEffectiveMargin < AT_RISK_TO_MISSED_THRESHOLD || expectedEtaEpochMs > connectingDepartureEpochMs) {
    return "MISSED";
  }
  if (pessimisticEffectiveMargin < WATCH_TO_AT_RISK_THRESHOLD) {
    return "AT_RISK";
  }
  if (pessimisticEffectiveMargin < SAFE_TO_WATCH_THRESHOLD) {
    return "WATCH";
  }
  return "SAFE";
}

export interface TargetStateInput {
  currentState: ConnectionState;
  margins: EffectiveMargins;
  expectedEtaEpochMs: number;
  connectingDepartureEpochMs: number;
}

export function computeTargetState(input: TargetStateInput): ConnectionState {
  const { currentState, margins, expectedEtaEpochMs, connectingDepartureEpochMs } = input;

  if (currentState === "MISSED") {
    return "MISSED";
  }

  const upgradeBand = computeUpgradeBand(
    margins.pessimisticEffectiveMargin,
    expectedEtaEpochMs,
    connectingDepartureEpochMs,
  );

  if (SEVERITY_RANK[upgradeBand] > SEVERITY_RANK[currentState]) {
    return upgradeBand;
  }
  if (SEVERITY_RANK[upgradeBand] === SEVERITY_RANK[currentState]) {
    return currentState;
  }

  if (currentState === "AT_RISK" && margins.optimisticEffectiveMargin > AT_RISK_TO_WATCH_THRESHOLD) {
    return "WATCH";
  }
  if (currentState === "WATCH" && margins.optimisticEffectiveMargin > WATCH_TO_SAFE_THRESHOLD) {
    return "SAFE";
  }
  return currentState;
}

/**
 * Deterministic idempotency key for the alert ledger's conditional write. Keying on a
 * 10-minute time bucket (not a continuously-varying value) means repeated EventBridge
 * ticks or 1-3 minute telemetry jitter that keep re-landing on the same target state
 * within the same cooldown window always produce the same key, so the conditional
 * DynamoDB PutItem fails on all but the first and no duplicate SNS email goes out.
 */
export function computeIdempotencyKey(journeyId: string, targetState: ConnectionState, nowEpochMs: number): string {
  const nowEpochMinutes = Math.floor(nowEpochMs / 60_000);
  const transitionEpochBucket = Math.floor(nowEpochMinutes / ALERT_COOLDOWN_MIN);
  return `${journeyId}#${targetState}#${transitionEpochBucket}`;
}
