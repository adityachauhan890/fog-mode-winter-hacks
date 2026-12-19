import { ListSubscriptionsByTopicCommand, PublishCommand, SubscribeCommand } from "@aws-sdk/client-sns";
import type { ConnectionState } from "@fogmode/engine";
import { sns } from "./clients.js";
import { ALERTS_TOPIC_ARN } from "./config.js";

const PENDING_CONFIRMATION = "PendingConfirmation";

/**
 * Publishes as a plain string message (MessageStructure left unset) with
 * MessageAttributes.journeyId set, which is what makes each subscriber's
 * per-journey FilterPolicy actually apply.
 */
export async function publishAlertEmail(
  journeyId: string,
  targetState: ConnectionState,
  message: string,
): Promise<string> {
  const result = await sns.send(
    new PublishCommand({
      TopicArn: ALERTS_TOPIC_ARN,
      Message: message,
      Subject: `Fog Mode alert: journey ${journeyId} is now ${targetState}`,
      MessageAttributes: {
        journeyId: { DataType: "String", StringValue: journeyId },
        state: { DataType: "String", StringValue: targetState },
      },
    }),
  );
  if (!result.MessageId) {
    throw new Error("SNS Publish did not return a MessageId");
  }
  return result.MessageId;
}

export async function subscribeEmailToJourney(journeyId: string, email: string): Promise<string> {
  const result = await sns.send(
    new SubscribeCommand({
      TopicArn: ALERTS_TOPIC_ARN,
      Protocol: "email",
      Endpoint: email,
      Attributes: { FilterPolicy: JSON.stringify({ journeyId: [journeyId] }) },
      ReturnSubscriptionArn: true,
    }),
  );
  return result.SubscriptionArn ?? PENDING_CONFIRMATION;
}

export type SubscriptionStatus = "PENDING" | "CONFIRMED";

export async function resolveSubscriptionStatus(
  storedSubscriptionArn: string | undefined,
  email: string | undefined,
): Promise<{ status: SubscriptionStatus; subscriptionArn?: string }> {
  if (!storedSubscriptionArn || !email) {
    return { status: "PENDING" };
  }
  if (storedSubscriptionArn !== PENDING_CONFIRMATION) {
    return { status: "CONFIRMED", subscriptionArn: storedSubscriptionArn };
  }

  const list = await sns.send(new ListSubscriptionsByTopicCommand({ TopicArn: ALERTS_TOPIC_ARN }));
  const confirmed = list.Subscriptions?.find(
    (s) => s.Endpoint === email && s.SubscriptionArn && s.SubscriptionArn !== PENDING_CONFIRMATION,
  );
  if (confirmed?.SubscriptionArn) {
    return { status: "CONFIRMED", subscriptionArn: confirmed.SubscriptionArn };
  }
  return { status: "PENDING" };
}
