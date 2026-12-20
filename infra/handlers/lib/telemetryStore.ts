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
    ingestedAt: Date.now(),
    legIndex,
    reportedDelayMinutes,
    ttl: Math.floor(pingEpochMillis / 1000) + TELEMETRY_SNAPSHOT_TTL_SECONDS,
  };
  await ddb.send(new PutCommand({ TableName: TABLES.telemetry, Item: record }));
}

const ingestionTime = (snapshot: TelemetrySnapshotRecord): number => snapshot.ingestedAt ?? snapshot.pingEpochMillis;

/**
 * Latest by ingestion time, not event time: a stale ping that just arrived (GPS Blackout)
 * must supersede a fresher-stamped one written earlier. The sort key is event time, so
 * this reads all of the journey's snapshots; the 24h TTL keeps that set small.
 */
export async function getLatestTelemetrySnapshot(
  journeyId: string,
): Promise<TelemetrySnapshotRecord | undefined> {
  let latest: TelemetrySnapshotRecord | undefined;
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLES.telemetry,
        KeyConditionExpression: "journeyId = :journeyId",
        ExpressionAttributeValues: { ":journeyId": journeyId },
        ScanIndexForward: false,
        ConsistentRead: true, // callers evaluate immediately after writing
        ExclusiveStartKey: startKey,
      }),
    );
    for (const item of (result.Items ?? []) as TelemetrySnapshotRecord[]) {
      if (!latest || ingestionTime(item) > ingestionTime(latest)) latest = item;
    }
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return latest;
}
