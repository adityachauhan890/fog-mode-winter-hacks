import { PutEventsCommand } from "@aws-sdk/client-eventbridge";
import { eventBridge } from "./clients.js";
import { FOG_BUS_NAME } from "./config.js";

export async function publishTelemetryUpdated(journeyId: string): Promise<void> {
  await eventBridge.send(
    new PutEventsCommand({
      Entries: [
        {
          EventBusName: FOG_BUS_NAME,
          Source: "fogmode.telemetry",
          DetailType: "TelemetryUpdated",
          Detail: JSON.stringify({ journeyId }),
        },
      ],
    }),
  );
}
