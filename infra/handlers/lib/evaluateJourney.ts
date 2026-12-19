import { ALERT_COOLDOWN_MIN, evaluateTick } from "@fogmode/engine";
import { claimAlertLedgerSlot, recordLedgerSnsMessageId } from "./ledgerStore.js";
import { getJourney, updateJourneyState } from "./journeyStore.js";
import { getLatestTelemetrySnapshot } from "./telemetryStore.js";
import { publishAlertEmail } from "./notifications.js";
import { putExecutionTrace } from "./traceStore.js";
import type { ExecutionTraceRecord, JourneyRecord, RiskMathBreakdown, TriggerSource } from "./types.js";

export interface EvaluateJourneyOptions {
  journeyId: string;
  triggerSource: TriggerSource;
  nowEpochMs: number;
  eventBridgeEventId?: string;
}

export interface EvaluateJourneyResult {
  journey: JourneyRecord;
  trace: ExecutionTraceRecord;
}

function buildAlertMessage(journey: JourneyRecord, breakdown: RiskMathBreakdown): string {
  const [leg1, leg2] = journey.legs;
  const minutesToSpare = Math.round(breakdown.pessimisticEffectiveMargin);
  return [
    `Your connection at ${leg1.toStationCode} from train ${leg1.trainNumber} to train ${leg2.trainNumber} needs attention.`,
    `Required buffer: ${breakdown.requiredBufferMin} min. Pessimistic margin: ${minutesToSpare} min.`,
    `This is a Fog Mode simulated-telemetry demo alert — not a real rail service advisory.`,
  ].join(" ");
}

/**
 * The single idempotent evaluation flow used by both ApiFunction's manual /evaluate
 * route and EvaluatorFunction's two EventBridge triggers. All AWS I/O lives here;
 * the risk math itself is delegated entirely to @fogmode/engine's evaluateTick.
 */
export async function evaluateJourney(options: EvaluateJourneyOptions): Promise<EvaluateJourneyResult> {
  const { journeyId, triggerSource, nowEpochMs, eventBridgeEventId } = options;

  const journey = await getJourney(journeyId);
  if (!journey) {
    throw new Error(`Journey not found: ${journeyId}`);
  }

  const [leg1, leg2] = journey.legs;
  const latestPing = await getLatestTelemetrySnapshot(journeyId);

  const reportedDelayMinutes = latestPing?.reportedDelayMinutes ?? 0;
  const minutesSincePing = latestPing ? (nowEpochMs - latestPing.pingEpochMillis) / 60_000 : 0;

  const tick = evaluateTick({
    journeyId,
    currentState: journey.currentState,
    scheduledArrivalEpochMs: leg1.scheduledArrivalEpochMs,
    connectingDepartureEpochMs: leg2.scheduledDepartureEpochMs,
    reportedDelayMinutes,
    minutesSincePing,
    platformTransferScenario: journey.platformTransferScenario,
    mobilityPreset: journey.mobilityPreset,
    isFogActive: journey.isFogActive,
    nowEpochMs,
  });

  const riskMathBreakdown: RiskMathBreakdown = {
    confidence: tick.band.confidence,
    earliestEtaEpochMs: tick.band.earliestEta,
    expectedEtaEpochMs: tick.band.expectedEta,
    worstCaseEtaEpochMs: tick.band.worstCaseEta,
    requiredBufferMin: tick.requiredBufferMin,
    rawMargin: tick.margins.rawMargin,
    pessimisticEffectiveMargin: tick.margins.pessimisticEffectiveMargin,
    optimisticEffectiveMargin: tick.margins.optimisticEffectiveMargin,
  };

  let ledgerOutcome: ExecutionTraceRecord["ledgerOutcome"];
  let snsMessageId: string | undefined;

  if (tick.shouldAttemptAlert && tick.idempotencyKey) {
    const nowEpochMinutes = Math.floor(nowEpochMs / 60_000);
    const transitionEpochBucket = Math.floor(nowEpochMinutes / ALERT_COOLDOWN_MIN);
    const delayBucket = Math.round(reportedDelayMinutes / 5) * 5;

    ledgerOutcome = await claimAlertLedgerSlot(
      tick.idempotencyKey,
      journeyId,
      tick.targetState,
      transitionEpochBucket,
      delayBucket,
      nowEpochMs,
    );

    if (ledgerOutcome === "SENT") {
      snsMessageId = await publishAlertEmail(journeyId, tick.targetState, buildAlertMessage(journey, riskMathBreakdown));
      await recordLedgerSnsMessageId(tick.idempotencyKey, snsMessageId);
    }
  }

  const trace: ExecutionTraceRecord = {
    journeyId,
    traceEpochMillis: nowEpochMs,
    triggerSource,
    eventBridgeEventId,
    beforeState: journey.currentState,
    afterState: tick.targetState,
    riskMathBreakdown,
    ledgerOutcome,
    snsMessageId,
    ttl: 0, // overwritten by putExecutionTrace
  };

  await putExecutionTrace(trace);
  await updateJourneyState(journeyId, tick.targetState, nowEpochMs);

  return { journey: { ...journey, currentState: tick.targetState, lastEvaluatedAt: nowEpochMs }, trace };
}
