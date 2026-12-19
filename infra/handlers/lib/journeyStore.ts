import { GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { ConnectionState } from "@fogmode/engine";
import { ddb } from "./clients.js";
import { TABLES } from "./config.js";
import type { JourneyRecord } from "./types.js";

export async function putJourney(journey: JourneyRecord): Promise<void> {
  await ddb.send(new PutCommand({ TableName: TABLES.journeys, Item: journey }));
}

export async function getJourney(journeyId: string): Promise<JourneyRecord | undefined> {
  const result = await ddb.send(
    new GetCommand({ TableName: TABLES.journeys, Key: { journeyId } }),
  );
  return result.Item as JourneyRecord | undefined;
}

export async function updateJourneyState(
  journeyId: string,
  currentState: ConnectionState,
  lastEvaluatedAt: number,
): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: TABLES.journeys,
      Key: { journeyId },
      UpdateExpression: "SET currentState = :state, lastEvaluatedAt = :at",
      ExpressionAttributeValues: { ":state": currentState, ":at": lastEvaluatedAt },
    }),
  );
}

/**
 * Bounded scan for the 5-minute sweep. Fine at hackathon scale; a GSI on currentState
 * is the obvious optimization if this ever needed to handle many journeys.
 */
export async function scanActiveJourneys(): Promise<JourneyRecord[]> {
  const result = await ddb.send(
    new ScanCommand({
      TableName: TABLES.journeys,
      FilterExpression: "currentState <> :missed",
      ExpressionAttributeValues: { ":missed": "MISSED" },
    }),
  );
  return (result.Items ?? []) as JourneyRecord[];
}

export async function updateJourneySubscription(
  journeyId: string,
  subscriberEmail: string,
  subscriptionArn: string,
): Promise<void> {
  await ddb.send(
    new UpdateCommand({
      TableName: TABLES.journeys,
      Key: { journeyId },
      UpdateExpression: "SET subscriberEmail = :email, subscriptionArn = :arn",
      ExpressionAttributeValues: { ":email": subscriberEmail, ":arn": subscriptionArn },
    }),
  );
}
