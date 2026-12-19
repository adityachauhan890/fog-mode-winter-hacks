import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { ulid } from "ulid";
import type { ConnectionState } from "@fogmode/engine";
import { CHAOS_PRESETS, type ChaosPresetName } from "@fogmode/engine";
import { evaluateJourney } from "../lib/evaluateJourney.js";
import { publishTelemetryUpdated } from "../lib/eventBus.js";
import { errorResponse, HttpError, jsonResponse } from "../lib/http.js";
import { getJourney, putJourney, updateJourneySubscription } from "../lib/journeyStore.js";
import { subscribeEmailToJourney, resolveSubscriptionStatus } from "../lib/notifications.js";
import { putTelemetrySnapshot } from "../lib/telemetryStore.js";
import { queryExecutionTraces } from "../lib/traceStore.js";
import type { JourneyRecord, LegInput, TrainCandidateRecord } from "../lib/types.js";

interface CreateJourneyBody {
  journeyId?: string;
  legs: [LegInput, LegInput];
  mobilityPreset: JourneyRecord["mobilityPreset"];
  platformTransferScenario: JourneyRecord["platformTransferScenario"];
  isFogActive?: boolean;
  alternateTrains?: TrainCandidateRecord[];
}

function parseBody<T>(event: APIGatewayProxyEventV2): T {
  if (!event.body) {
    throw new HttpError(400, "Request body is required");
  }
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf-8") : event.body;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new HttpError(400, "Request body must be valid JSON");
  }
}

function requireJourneyId(event: APIGatewayProxyEventV2): string {
  const journeyId = event.pathParameters?.journeyId;
  if (!journeyId) {
    throw new HttpError(400, "journeyId path parameter is required");
  }
  return journeyId;
}

async function createJourney(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const body = parseBody<CreateJourneyBody>(event);
  const journeyId = body.journeyId ?? ulid();
  const now = Date.now();

  const journey: JourneyRecord = {
    journeyId,
    legs: body.legs,
    mobilityPreset: body.mobilityPreset,
    platformTransferScenario: body.platformTransferScenario,
    isFogActive: body.isFogActive ?? true,
    alternateTrains: body.alternateTrains ?? [],
    currentState: "SAFE" as ConnectionState,
    createdAt: now,
  };

  await putJourney(journey);
  return jsonResponse(201, journey);
}

async function getJourneyHandler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const journeyId = requireJourneyId(event);
  const journey = await getJourney(journeyId);
  if (!journey) {
    throw new HttpError(404, `Journey not found: ${journeyId}`);
  }
  return jsonResponse(200, journey);
}

interface ChaosBody {
  preset: ChaosPresetName;
}

/**
 * Writes each fixture ping and evaluates it immediately, in sequence — not just a
 * single evaluation of the last ping. evaluateJourney only ever reads the latest
 * telemetry snapshot, so a multi-ping preset (the oscillation-jitter demo) needs one
 * evaluation per ping to actually replay the hysteresis/idempotency sequence rather
 * than skipping straight to the final ping's state.
 */
async function applyChaosPreset(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const journeyId = requireJourneyId(event);
  const { preset } = parseBody<ChaosBody>(event);

  const fixture = CHAOS_PRESETS[preset];
  if (!fixture) {
    throw new HttpError(400, `Unknown chaos preset: ${preset}`);
  }

  const journey = await getJourney(journeyId);
  if (!journey) {
    throw new HttpError(404, `Journey not found: ${journeyId}`);
  }

  let lastResult: Awaited<ReturnType<typeof evaluateJourney>> | undefined;
  for (const [index, ping] of fixture.pings.entries()) {
    const nowEpochMs = Date.now();
    const pingEpochMillis = nowEpochMs - Math.round(ping.minutesSincePing * 60_000) + index;
    await putTelemetrySnapshot(journeyId, 0, ping.reportedDelayMinutes, pingEpochMillis);
    lastResult = await evaluateJourney({ journeyId, triggerSource: "MANUAL_API", nowEpochMs });
  }

  // The custom-bus event still fires so the real dual-trigger path (EventBridge ->
  // EvaluatorFunction) also runs asynchronously against the final state, same as a
  // live telemetry update would.
  await publishTelemetryUpdated(journeyId);

  return jsonResponse(202, {
    journeyId,
    preset,
    pingsWritten: fixture.pings.length,
    journey: lastResult?.journey,
    trace: lastResult?.trace,
  });
}

async function manualEvaluate(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const journeyId = requireJourneyId(event);
  const { trace, journey } = await evaluateJourney({
    journeyId,
    triggerSource: "MANUAL_API",
    nowEpochMs: Date.now(),
  });
  return jsonResponse(200, { journey, trace });
}

interface SubscribeBody {
  email: string;
}

async function subscribe(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const journeyId = requireJourneyId(event);
  const { email } = parseBody<SubscribeBody>(event);

  const journey = await getJourney(journeyId);
  if (!journey) {
    throw new HttpError(404, `Journey not found: ${journeyId}`);
  }

  const subscriptionArn = await subscribeEmailToJourney(journeyId, email);
  await updateJourneySubscription(journeyId, email, subscriptionArn);

  return jsonResponse(202, { journeyId, email, status: "PENDING" });
}

async function subscriptionStatus(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const journeyId = requireJourneyId(event);
  const journey = await getJourney(journeyId);
  if (!journey) {
    throw new HttpError(404, `Journey not found: ${journeyId}`);
  }

  const resolved = await resolveSubscriptionStatus(journey.subscriptionArn, journey.subscriberEmail);
  if (resolved.status === "CONFIRMED" && resolved.subscriptionArn && resolved.subscriptionArn !== journey.subscriptionArn) {
    await updateJourneySubscription(journeyId, journey.subscriberEmail!, resolved.subscriptionArn);
  }

  return jsonResponse(200, { journeyId, email: journey.subscriberEmail, status: resolved.status });
}

async function getTraces(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const journeyId = requireJourneyId(event);
  const traces = await queryExecutionTraces(journeyId);
  return jsonResponse(200, { journeyId, traces });
}

type RouteHandler = (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyResultV2>;

const ROUTES: Record<string, RouteHandler> = {
  "POST /journeys": createJourney,
  "GET /journeys/{journeyId}": getJourneyHandler,
  "POST /journeys/{journeyId}/chaos": applyChaosPreset,
  "POST /journeys/{journeyId}/evaluate": manualEvaluate,
  "POST /journeys/{journeyId}/subscribe": subscribe,
  "GET /journeys/{journeyId}/subscription-status": subscriptionStatus,
  "GET /journeys/{journeyId}/traces": getTraces,
};

export async function handler(event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> {
  const route = ROUTES[event.routeKey];
  if (!route) {
    return jsonResponse(404, { error: `No route for ${event.routeKey}` });
  }
  try {
    return await route(event);
  } catch (error) {
    return errorResponse(error);
  }
}
