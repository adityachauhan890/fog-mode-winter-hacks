import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { ConnectionState } from "@fogmode/engine";
import { ddb } from "./clients.js";
import { TABLES } from "./config.js";
import type { LedgerOutcome } from "./types.js";

/**
 * Attempts the conditional write that is the actual double-send guard: the first
 * caller to reach a given idempotencyKey wins and gets SENT; every other caller
 * (a coincidental dual-trigger race, or jitter landing in the same cooldown bucket)
 * gets SUPPRESSED_DUPLICATE and must not publish to SNS.
 */
export async function claimAlertLedgerSlot(
  idempotencyKey: string,
  journeyId: string,
  targetState: ConnectionState,
  transitionEpochBucket: number,
  delayBucket: number,
  nowEpochMs: number,
): Promise<LedgerOutcome> {
  try {
    await ddb.send(
      new PutCommand({
        TableName: TABLES.ledger,
        Item: {
          idempotencyKey,
          journeyId,
          targetState,
          transitionEpochBucket,
          delayBucket,
          outcome: "SENT",
          createdAt: nowEpochMs,
        },
        ConditionExpression: "attribute_not_exists(idempotencyKey)",
      }),
    );
    return "SENT";
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) {
      return "SUPPRESSED_DUPLICATE";
    }
    throw error;
  }
}

export async function recordLedgerSnsMessageId(idempotencyKey: string, snsMessageId: string): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: TABLES.ledger,
      Key: { idempotencyKey },
      UpdateExpression: "SET snsMessageId = :id",
      ExpressionAttributeValues: { ":id": snsMessageId },
    }),
  );
}
