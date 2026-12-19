import type { ChaosPresetName } from "@fogmode/engine";
import type { JourneyInput, JourneyRecord } from "./journey.js";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

/** True once a real HTTP API base URL has been configured (e.g. after `sam deploy`). */
export const isApiConfigured = BASE_URL.length > 0;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    throw new Error(`${init?.method ?? "GET"} ${path} failed: ${response.status}`);
  }
  return (await response.json()) as T;
}

export function createJourney(journey: JourneyInput): Promise<JourneyRecord> {
  return request<JourneyRecord>("/journeys", { method: "POST", body: JSON.stringify(journey) });
}

export function getJourney(journeyId: string): Promise<JourneyRecord> {
  return request<JourneyRecord>(`/journeys/${journeyId}`);
}

export interface ExecutionTrace {
  journeyId: string;
  traceEpochMillis: number;
  triggerSource: "SCHEDULED_TICK" | "TELEMETRY_EVENT" | "MANUAL_API";
  eventBridgeEventId?: string;
  beforeState: string;
  afterState: string;
  riskMathBreakdown: Record<string, number>;
  ledgerOutcome?: "SENT" | "SUPPRESSED_DUPLICATE";
  snsMessageId?: string;
}

export function manualEvaluate(journeyId: string): Promise<{ journey: JourneyRecord; trace: ExecutionTrace }> {
  return request(`/journeys/${journeyId}/evaluate`, { method: "POST" });
}

export function applyChaosPreset(
  journeyId: string,
  preset: ChaosPresetName,
): Promise<{ journeyId: string; preset: ChaosPresetName; pingsWritten: number; journey: JourneyRecord; trace: ExecutionTrace }> {
  return request(`/journeys/${journeyId}/chaos`, { method: "POST", body: JSON.stringify({ preset }) });
}

export function subscribeEmail(journeyId: string, email: string): Promise<{ status: "PENDING" }> {
  return request(`/journeys/${journeyId}/subscribe`, { method: "POST", body: JSON.stringify({ email }) });
}

export function getSubscriptionStatus(
  journeyId: string,
): Promise<{ journeyId: string; email?: string; status: "PENDING" | "CONFIRMED" }> {
  return request(`/journeys/${journeyId}/subscription-status`);
}

export function getTraces(journeyId: string): Promise<{ journeyId: string; traces: ExecutionTrace[] }> {
  return request(`/journeys/${journeyId}/traces`);
}
