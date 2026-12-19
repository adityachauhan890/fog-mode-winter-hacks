import { describe, expect, it } from "vitest";
import { CONFIDENCE_FLOOR, computeUncertaintyBand, confidence } from "./confidence.js";

const MIN = 60_000;

describe("confidence", () => {
  it("is near 1 for a very fresh ping", () => {
    expect(confidence(0)).toBeCloseTo(1, 5);
  });

  it("decays to about 0.93 after 2 minutes", () => {
    expect(confidence(2)).toBeCloseTo(0.933, 2);
  });

  it("floors at CONFIDENCE_FLOOR for long staleness", () => {
    expect(confidence(95)).toBeCloseTo(CONFIDENCE_FLOOR, 5);
    expect(confidence(10_000)).toBe(CONFIDENCE_FLOOR);
  });
});

describe("computeUncertaintyBand", () => {
  const scheduledArrivalEpochMs = 1_000_000_000;

  it("produces a tight band for a fresh, on-time signal", () => {
    const band = computeUncertaintyBand({
      scheduledArrivalEpochMs,
      reportedDelayMinutes: 0,
      minutesSincePing: 2,
    });

    expect(band.confidence).toBeGreaterThan(0.9);
    expect((scheduledArrivalEpochMs - band.earliestEta) / MIN).toBeCloseTo(3, 0);
    expect((band.worstCaseEta - scheduledArrivalEpochMs) / MIN).toBeCloseTo(6, 0);
    expect(band.expectedEta).toBe(scheduledArrivalEpochMs);
  });

  it("produces a wide band for a 95-minute-stale signal", () => {
    const band = computeUncertaintyBand({
      scheduledArrivalEpochMs,
      reportedDelayMinutes: 0,
      minutesSincePing: 95,
    });

    expect(band.confidence).toBeCloseTo(CONFIDENCE_FLOOR, 5);
    expect((scheduledArrivalEpochMs - band.earliestEta) / MIN).toBeCloseTo(16, 0);
    expect((band.worstCaseEta - scheduledArrivalEpochMs) / MIN).toBeCloseTo(59, 0);
  });

  it("widens strictly as staleness increases", () => {
    const fresh = computeUncertaintyBand({
      scheduledArrivalEpochMs,
      reportedDelayMinutes: 10,
      minutesSincePing: 2,
    });
    const stale = computeUncertaintyBand({
      scheduledArrivalEpochMs,
      reportedDelayMinutes: 10,
      minutesSincePing: 95,
    });

    expect(stale.earliestSpread).toBeGreaterThan(fresh.earliestSpread);
    expect(stale.worstCaseSpread).toBeGreaterThan(fresh.worstCaseSpread);
    expect(stale.confidence).toBeLessThan(fresh.confidence);
    expect(stale.expectedEta).toBe(fresh.expectedEta);
  });
});
