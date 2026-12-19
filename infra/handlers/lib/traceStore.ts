import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "./clients.js";
import { EXECUTION_TRACE_TTL_SECONDS, TABLES } from "./config.js";
import type { ExecutionTraceRecord } from "./types.js";

export async function putExecutionTrace(trace: ExecutionTraceRecord): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: TABLES.traces,
      Item: { ...trace, ttl: Math.floor(trace.traceEpochMillis / 1000) + EXECUTION_TRACE_TTL_SECONDS },
    }),
  );
}

export async function queryExecutionTraces(journeyId: string, limit = 20): Promise<ExecutionTraceRecord[]> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLES.traces,
      KeyConditionExpression: "journeyId = :journeyId",
      ExpressionAttributeValues: { ":journeyId": journeyId },
      ScanIndexForward: false,
      Limit: limit,
    }),
  );
  return (result.Items ?? []) as ExecutionTraceRecord[];
}
