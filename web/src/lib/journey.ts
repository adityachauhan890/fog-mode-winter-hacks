import type { MobilityPreset, PlatformTransferScenario } from "@fogmode/engine";

export interface LegInput {
  trainNumber: string;
  fromStationCode: string;
  toStationCode: string;
  scheduledDepartureEpochMs: number;
  scheduledArrivalEpochMs: number;
  platform?: string;
}

export interface TrainCandidateInput {
  trainNumber: string;
  platform: string;
  departureEpochMs: number;
}

export interface JourneyInput {
  journeyId: string;
  legs: [LegInput, LegInput];
  mobilityPreset: MobilityPreset;
  platformTransferScenario: PlatformTransferScenario;
  isFogActive: boolean;
  alternateTrains: TrainCandidateInput[];
}

export interface JourneyRecord extends JourneyInput {
  currentState: "SAFE" | "WATCH" | "AT_RISK" | "MISSED";
  createdAt: number;
  lastEvaluatedAt?: number;
  subscriberEmail?: string;
  subscriptionArn?: string;
}

/** Stable seed ID so repeat page loads upsert the same demo journey instead of spawning new ones. */
export const DEMO_JOURNEY_ID = "demo-ndls-cnb-lko";

/**
 * New Delhi -> Kanpur Central -> Lucknow: a realistic winter-fog connection with a
 * mild delay already baked in, anchored to "right now" so it always reads as an
 * upcoming connection whenever a judge opens the app.
 */
export function buildDemoJourney(now: number = Date.now()): {
  journey: JourneyInput;
  ping: { reportedDelayMinutes: number; minutesSincePing: number };
} {
  const leg1ArrivalAtJunction = now + 10 * 60_000;
  const leg2Departure = leg1ArrivalAtJunction + 40 * 60_000;

  const journey: JourneyInput = {
    journeyId: DEMO_JOURNEY_ID,
    legs: [
      {
        trainNumber: "12002",
        fromStationCode: "NDLS",
        toStationCode: "CNB",
        scheduledDepartureEpochMs: now - 2 * 60 * 60_000,
        scheduledArrivalEpochMs: leg1ArrivalAtJunction,
        platform: "1",
      },
      {
        trainNumber: "15009",
        fromStationCode: "CNB",
        toStationCode: "LKO",
        scheduledDepartureEpochMs: leg2Departure,
        scheduledArrivalEpochMs: leg2Departure + 110 * 60_000,
        platform: "4",
      },
    ],
    mobilityPreset: "HEAVY_LUGGAGE",
    platformTransferScenario: "ADJACENT_PLATFORM",
    isFogActive: true,
    alternateTrains: [
      { trainNumber: "15010", platform: "4", departureEpochMs: leg2Departure + 35 * 60_000 },
      { trainNumber: "14218", platform: "3", departureEpochMs: leg2Departure + 95 * 60_000 },
    ],
  };

  return {
    journey,
    ping: { reportedDelayMinutes: 15, minutesSincePing: 2 },
  };
}
