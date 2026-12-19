import type { EventBridgeEvent } from "aws-lambda";
import { evaluateJourney } from "../lib/evaluateJourney.js";
import { scanActiveJourneys } from "../lib/journeyStore.js";

interface TelemetryUpdatedDetail {
  journeyId: string;
}

/**
 * Dual-triggered: the 5-minute EventBridge schedule (source "aws.events", empty
 * detail) sweeps every active journey; the custom-bus "fogmode.telemetry" /
 * "TelemetryUpdated" rule fast-paths a single journey right after a chaos
 * injection. Both converge on the same idempotent evaluateJourney() flow.
 */
export async function handler(event: EventBridgeEvent<string, unknown>): Promise<void> {
  const nowEpochMs = Date.now();

  if (event["detail-type"] === "TelemetryUpdated") {
    const { journeyId } = event.detail as TelemetryUpdatedDetail;
    await evaluateJourney({
      journeyId,
      triggerSource: "TELEMETRY_EVENT",
      nowEpochMs,
      eventBridgeEventId: event.id,
    });
    return;
  }

  const journeys = await scanActiveJourneys();
  await Promise.all(
    journeys.map((journey) =>
      evaluateJourney({
        journeyId: journey.journeyId,
        triggerSource: "SCHEDULED_TICK",
        nowEpochMs,
        eventBridgeEventId: event.id,
      }),
    ),
  );
}
