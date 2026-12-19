export type MobilityPreset = "SOLO_LIGHT" | "HEAVY_LUGGAGE" | "ELDERLY_WHEELCHAIR";

export type PlatformTransferScenario =
  | "SAME_PLATFORM"
  | "ADJACENT_PLATFORM"
  | "FOOT_OVER_BRIDGE"
  | "ELEVATOR_LIFT";

export type ConnectionState = "SAFE" | "WATCH" | "AT_RISK" | "MISSED";

/** Epoch-millisecond clock, injected everywhere instead of calling Date.now() directly. */
export type Clock = () => number;

export interface TelemetryPing {
  /** Minutes of reported delay against the scheduled arrival, as of this ping. */
  reportedDelayMinutes: number;
  /** When this ping was captured, epoch ms. */
  pingEpochMs: number;
}

/**
 * Source of train-position telemetry. SimulatedTelemetryProvider (implemented in this
 * package) is the only wired-in implementation for the hackathon slice. LiveTelemetryProvider
 * is declared here as a documented contract for a future real rail-data adapter, and is never
 * invoked by the app — the UI always labels data from this interface as simulated.
 */
export interface TelemetryProvider {
  readonly kind: "simulated" | "live";
  getLatestPing(journeyId: string, legIndex: number): Promise<TelemetryPing | undefined>;
}
