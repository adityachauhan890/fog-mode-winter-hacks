import { describe, expect, it } from "vitest";
import { CHAOS_PRESETS } from "./presets.js";
import { evaluateTick } from "./evaluateTick.js";
import type { ConnectionState } from "./types.js";

const SCHEDULED_ARRIVAL = Date.UTC(2026, 11, 20, 6, 0, 0);

/** Mirrors the real alert ledger's conditional PutItem: first writer for a key wins. */
function makeInMemoryLedger() {
  const seen = new Set<string>();
  return {
    tryClaim(key: string): "SENT" | "SUPPRESSED_DUPLICATE" {
      if (seen.has(key)) return "SUPPRESSED_DUPLICATE";
      seen.add(key);
      return "SENT";
    },
  };
}

function connectingDeparture(availableWindowMin: number): number {
  return SCHEDULED_ARRIVAL + availableWindowMin * 60_000;
}

describe("Fog Chaos Simulator presets, threaded through evaluateTick", () => {
  it("Normal Winter Haze reaches WATCH at worst and never attempts an alert", () => {
    const preset = CHAOS_PRESETS.NORMAL_WINTER_HAZE;
    const ping = preset.pings[0]!;
    const result = evaluateTick({
      journeyId: "demo-haze",
      currentState: "SAFE",
      scheduledArrivalEpochMs: SCHEDULED_ARRIVAL,
      connectingDepartureEpochMs: connectingDeparture(preset.availableWindowMin),
      reportedDelayMinutes: ping.reportedDelayMinutes,
      minutesSincePing: ping.minutesSincePing,
      platformTransferScenario: preset.platformTransferScenario,
      mobilityPreset: preset.mobilityPreset,
      isFogActive: preset.isFogActive,
      nowEpochMs: SCHEDULED_ARRIVAL,
    });

    expect(["SAFE", "WATCH"]).toContain(result.targetState);
    expect(result.shouldAttemptAlert).toBe(false);
  });

  it("GPS Blackout widens the band but stays at WATCH with no alert, despite 95m staleness", () => {
    const preset = CHAOS_PRESETS.GPS_BLACKOUT;
    const ping = preset.pings[0]!;
    const result = evaluateTick({
      journeyId: "demo-blackout",
      currentState: "SAFE",
      scheduledArrivalEpochMs: SCHEDULED_ARRIVAL,
      connectingDepartureEpochMs: connectingDeparture(preset.availableWindowMin),
      reportedDelayMinutes: ping.reportedDelayMinutes,
      minutesSincePing: ping.minutesSincePing,
      platformTransferScenario: preset.platformTransferScenario,
      mobilityPreset: preset.mobilityPreset,
      isFogActive: preset.isFogActive,
      nowEpochMs: SCHEDULED_ARRIVAL,
    });

    expect(result.band.worstCaseSpread).toBeGreaterThan(40); // genuinely wide band
    expect(result.targetState).toBe("WATCH");
    expect(result.shouldAttemptAlert).toBe(false);
  });

  it("Sudden Fog Cascade jumps to an alert-worthy state and fires exactly one ledger SENT", () => {
    const preset = CHAOS_PRESETS.SUDDEN_FOG_CASCADE;
    const ping = preset.pings[0]!;
    const ledger = makeInMemoryLedger();

    const result = evaluateTick({
      journeyId: "demo-cascade",
      currentState: "SAFE",
      scheduledArrivalEpochMs: SCHEDULED_ARRIVAL,
      connectingDepartureEpochMs: connectingDeparture(preset.availableWindowMin),
      reportedDelayMinutes: ping.reportedDelayMinutes,
      minutesSincePing: ping.minutesSincePing,
      platformTransferScenario: preset.platformTransferScenario,
      mobilityPreset: preset.mobilityPreset,
      isFogActive: preset.isFogActive,
      nowEpochMs: SCHEDULED_ARRIVAL,
    });

    expect(["AT_RISK", "MISSED"]).toContain(result.targetState);
    expect(result.shouldAttemptAlert).toBe(true);
    expect(ledger.tryClaim(result.idempotencyKey!)).toBe("SENT");

    // A coincidental second trigger (e.g. the 5-min scheduled sweep racing the
    // custom-bus event) landing on the same state within the same cooldown bucket
    // must not send a second email.
    expect(ledger.tryClaim(result.idempotencyKey!)).toBe("SUPPRESSED_DUPLICATE");
  });

  it("Platform Swap + Oscillation Jitter sends exactly one email across 3 jittery pings", () => {
    const preset = CHAOS_PRESETS.PLATFORM_SWAP_OSCILLATION_JITTER;
    const ledger = makeInMemoryLedger();
    const departure = connectingDeparture(preset.availableWindowMin);

    let currentState: ConnectionState = "SAFE";
    const outcomes: Array<"SENT" | "SUPPRESSED_DUPLICATE" | "NO_ALERT_ATTEMPTED"> = [];
    const statesSeen: ConnectionState[] = [];

    // 90 seconds apart, all well inside the 10-minute alert-cooldown bucket.
    preset.pings.forEach((ping, i) => {
      const nowEpochMs = SCHEDULED_ARRIVAL + i * 90_000;
      const result = evaluateTick({
        journeyId: "demo-jitter",
        currentState,
        scheduledArrivalEpochMs: SCHEDULED_ARRIVAL,
        connectingDepartureEpochMs: departure,
        reportedDelayMinutes: ping.reportedDelayMinutes,
        minutesSincePing: ping.minutesSincePing,
        platformTransferScenario: preset.platformTransferScenario,
        mobilityPreset: preset.mobilityPreset,
        isFogActive: preset.isFogActive,
        nowEpochMs,
      });

      statesSeen.push(result.targetState);
      currentState = result.targetState;

      if (!result.shouldAttemptAlert) {
        outcomes.push("NO_ALERT_ATTEMPTED");
      } else {
        outcomes.push(ledger.tryClaim(result.idempotencyKey!));
      }
    });

    // Ping 1 jumps SAFE -> AT_RISK and sends the only email; ping 2 doesn't clear the
    // downgrade bar and holds AT_RISK (hysteresis); ping 3 is still AT_RISK. Pings 2
    // and 3 both still attempt the ledger write (AT_RISK is alert-worthy on every
    // tick), but land in the same cooldown bucket as ping 1 and are suppressed.
    expect(statesSeen).toEqual(["AT_RISK", "AT_RISK", "AT_RISK"]);
    expect(outcomes).toEqual(["SENT", "SUPPRESSED_DUPLICATE", "SUPPRESSED_DUPLICATE"]);
  });
});
