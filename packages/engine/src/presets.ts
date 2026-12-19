/**
 * Fog Chaos Simulator fixtures (PLAN.md §4). These are the single source of truth for
 * the 4 one-click demo presets — reused by the /chaos API handler and the web UI so the
 * numbers shown to a judge are exactly the numbers exercised by the engine's own tests.
 */

import type { MobilityPreset, PlatformTransferScenario } from "./types.js";

export type ChaosPresetName =
  | "NORMAL_WINTER_HAZE"
  | "GPS_BLACKOUT"
  | "SUDDEN_FOG_CASCADE"
  | "PLATFORM_SWAP_OSCILLATION_JITTER";

export interface ChaosPresetPing {
  reportedDelayMinutes: number;
  minutesSincePing: number;
}

export interface ChaosPresetFixture {
  name: ChaosPresetName;
  description: string;
  platformTransferScenario: PlatformTransferScenario;
  mobilityPreset: MobilityPreset;
  isFogActive: boolean;
  /** connectingDepartureEpochMs - scheduledArrivalEpochMs, in minutes. */
  availableWindowMin: number;
  /** Applied in sequence; a single-element array is a one-shot preset. */
  pings: ChaosPresetPing[];
}

export const CHAOS_PRESETS: Record<ChaosPresetName, ChaosPresetFixture> = {
  NORMAL_WINTER_HAZE: {
    name: "NORMAL_WINTER_HAZE",
    description: "Normal Winter Haze: +15m delay, fresh 2m-old signal.",
    platformTransferScenario: "ADJACENT_PLATFORM",
    mobilityPreset: "HEAVY_LUGGAGE",
    isFogActive: true,
    availableWindowMin: 45,
    pings: [{ reportedDelayMinutes: 15, minutesSincePing: 2 }],
  },
  GPS_BLACKOUT: {
    name: "GPS_BLACKOUT",
    description:
      "GPS Blackout: 95m-stale telemetry widens the uncertainty band without falsely firing panic spam.",
    platformTransferScenario: "ADJACENT_PLATFORM",
    mobilityPreset: "HEAVY_LUGGAGE",
    isFogActive: true,
    availableWindowMin: 45,
    pings: [{ reportedDelayMinutes: 0, minutesSincePing: 95 }],
  },
  SUDDEN_FOG_CASCADE: {
    name: "SUDDEN_FOG_CASCADE",
    description:
      "Sudden Fog Cascade: +95m delay transitions straight to AT_RISK/MISSED, fires exactly one SNS email.",
    platformTransferScenario: "ADJACENT_PLATFORM",
    mobilityPreset: "HEAVY_LUGGAGE",
    isFogActive: true,
    availableWindowMin: 45,
    pings: [{ reportedDelayMinutes: 95, minutesSincePing: 5 }],
  },
  PLATFORM_SWAP_OSCILLATION_JITTER: {
    name: "PLATFORM_SWAP_OSCILLATION_JITTER",
    description:
      "Platform Swap + Oscillation Jitter: 3 pings hovering around the AT_RISK threshold, proving hysteresis + idempotency.",
    platformTransferScenario: "FOOT_OVER_BRIDGE",
    mobilityPreset: "ELDERLY_WHEELCHAIR",
    isFogActive: true,
    availableWindowMin: 60,
    pings: [
      { reportedDelayMinutes: 24, minutesSincePing: 3 },
      { reportedDelayMinutes: 20, minutesSincePing: 3 },
      { reportedDelayMinutes: 25, minutesSincePing: 3 },
    ],
  },
};
