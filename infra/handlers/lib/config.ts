import { requireEnv } from "./env.js";

export const TABLES = {
  journeys: requireEnv("JOURNEYS_TABLE"),
  telemetry: requireEnv("TELEMETRY_TABLE"),
  ledger: requireEnv("LEDGER_TABLE"),
  traces: requireEnv("TRACE_TABLE"),
};

export const ALERTS_TOPIC_ARN = requireEnv("ALERTS_TOPIC_ARN");
export const FOG_BUS_NAME = requireEnv("FOG_BUS_NAME");

export const TELEMETRY_SNAPSHOT_TTL_SECONDS = 24 * 60 * 60;
export const EXECUTION_TRACE_TTL_SECONDS = 48 * 60 * 60;
