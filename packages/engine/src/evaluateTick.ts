/**
 * Single pure entry point composing the engine's risk math for one evaluation tick:
 * confidence/uncertainty band -> transfer buffer -> hysteresis margins -> target state
 * -> (if alert-worthy) the alert-ledger idempotency key. This is what both the
 * Lambda EvaluatorFunction and the web's instant local preview call — all AWS I/O
 * (loading the journey, the conditional ledger write, publishing SNS) happens around
 * this function, never inside it.
 */

import { computeUncertaintyBand, type UncertaintyBand } from "./confidence.js";
import { computeRequiredBufferMin } from "./buffer.js";
import {
  computeEffectiveMargins,
  computeIdempotencyKey,
  computeTargetState,
  type EffectiveMargins,
} from "./stateMachine.js";
import type { ConnectionState, MobilityPreset, PlatformTransferScenario } from "./types.js";

export interface EvaluateTickInput {
  journeyId: string;
  currentState: ConnectionState;
  scheduledArrivalEpochMs: number;
  connectingDepartureEpochMs: number;
  reportedDelayMinutes: number;
  minutesSincePing: number;
  platformTransferScenario: PlatformTransferScenario;
  mobilityPreset: MobilityPreset;
  isFogActive: boolean;
  nowEpochMs: number;
}

export interface EvaluateTickResult {
  band: UncertaintyBand;
  requiredBufferMin: number;
  margins: EffectiveMargins;
  targetState: ConnectionState;
  /**
   * True whenever the target state is alert-worthy (AT_RISK or MISSED) — on the tick
   * that first reaches it, and on every subsequent tick that still finds it there
   * (e.g. a jittery re-ping, or the 5-minute sweep catching up with a custom-bus
   * event). A SAFE/WATCH heads-up never attempts an alert by itself — that's what
   * keeps "Normal Winter Haze" and "GPS Blackout" silent. The ledger's idempotency
   * key (not this flag) is what collapses repeated attempts into a single SENT.
   */
  shouldAttemptAlert: boolean;
  /** Present only when shouldAttemptAlert — the key the conditional ledger PutItem should use. */
  idempotencyKey?: string;
}

const ALERT_WORTHY_STATES: ReadonlySet<ConnectionState> = new Set(["AT_RISK", "MISSED"]);

const MIN_TO_MS = 60_000;

export function evaluateTick(input: EvaluateTickInput): EvaluateTickResult {
  const band = computeUncertaintyBand({
    scheduledArrivalEpochMs: input.scheduledArrivalEpochMs,
    reportedDelayMinutes: input.reportedDelayMinutes,
    minutesSincePing: input.minutesSincePing,
  });

  const requiredBufferMin = computeRequiredBufferMin({
    scenario: input.platformTransferScenario,
    preset: input.mobilityPreset,
    isFogActive: input.isFogActive,
  });

  const availableWindowMin =
    (input.connectingDepartureEpochMs - input.scheduledArrivalEpochMs) / MIN_TO_MS;

  const margins = computeEffectiveMargins({
    availableWindowMin,
    requiredBufferMin,
    reportedDelayMinutes: input.reportedDelayMinutes,
    earliestSpread: band.earliestSpread,
    worstCaseSpread: band.worstCaseSpread,
  });

  const targetState = computeTargetState({
    currentState: input.currentState,
    margins,
    expectedEtaEpochMs: band.expectedEta,
    connectingDepartureEpochMs: input.connectingDepartureEpochMs,
  });

  const shouldAttemptAlert = ALERT_WORTHY_STATES.has(targetState);

  return {
    band,
    requiredBufferMin,
    margins,
    targetState,
    shouldAttemptAlert,
    idempotencyKey: shouldAttemptAlert
      ? computeIdempotencyKey(input.journeyId, targetState, input.nowEpochMs)
      : undefined,
  };
}
