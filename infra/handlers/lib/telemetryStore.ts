import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./clients.js";
import { TABLES, TELEMETRY_SNAPSHOT_TTL_SECONDS } from "./config.js";
import type { TelemetrySnapshotRecord } from "./types.js";

export async function putTelemetrySnapshot(
  journeyId: string,
  legIndex: number,
  reportedDelayMinutes: number,
  pingEpochMillis: number,
): Promise<void> {
  const record: TelemetrySnapshotRecord = {
    journeyId,
    pingEpochMillis,
    legIndex,
    reportedDelayMinutes,
    ttl: Math.floor(pingEpochMillis / 1000) + TELEMETRY_SNAPSHOT_TTL_SECONDS,
  };
  await ddb.send(new PutCommand({ TableName: TABLES.telemetry, Item: record }));
}

export async function getLatestTelemetrySnapshot(
  journeyId: string,
): Promise<TelemetrySnapshotRecord | undefined> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLES.telemetry,
      KeyConditionExpression: "journeyId = :journeyId",
      ExpressionAttributeValues: { ":journeyId": journeyId },
      ScanIndexForward: false,
      Limit: 1,
    }),
  );
  return result.Items?.[0] as TelemetrySnapshotRecord | undefined;
}
