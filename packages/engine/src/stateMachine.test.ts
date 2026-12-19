import { describe, expect, it } from "vitest";
import {
  ALERT_COOLDOWN_MIN,
  computeEffectiveMargins,
  computeIdempotencyKey,
  computeTargetState,
} from "./stateMachine.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const farFutureDeparture = DAY_MS; // always after expectedEta in these fixtures unless noted

describe("computeEffectiveMargins", () => {
  it("combines raw margin with asymmetric uncertainty weighting", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 45,
      requiredBufferMin: 16,
      reportedDelayMinutes: 15,
      earliestSpread: 3,
      worstCaseSpread: 6,
    });
    expect(margins.rawMargin).toBe(14);
    expect(margins.pessimisticEffectiveMargin).toBeCloseTo(12.2, 5);
    expect(margins.optimisticEffectiveMargin).toBeCloseTo(15.5, 5);
  });
});

describe("computeTargetState", () => {
  it("stays SAFE when margins are comfortable", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 60,
      requiredBufferMin: 10,
      reportedDelayMinutes: 0,
      earliestSpread: 3,
      worstCaseSpread: 6,
    });
    const next = computeTargetState({
      currentState: "SAFE",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("SAFE");
  });

  it("upgrades SAFE -> WATCH under mild delay (Normal Winter Haze shape)", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 45,
      requiredBufferMin: 16,
      reportedDelayMinutes: 15,
      earliestSpread: 3,
      worstCaseSpread: 6,
    });
    const next = computeTargetState({
      currentState: "SAFE",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("WATCH");
  });

  it("stays at WATCH (not AT_RISK) under pure staleness with no reported delay (GPS Blackout shape)", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 45,
      requiredBufferMin: 16,
      reportedDelayMinutes: 0,
      earliestSpread: 16,
      worstCaseSpread: 59,
    });
    const next = computeTargetState({
      currentState: "SAFE",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("WATCH");
  });

  it("jumps straight from SAFE to MISSED on a sudden large confirmed delay (Sudden Fog Cascade shape)", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 45,
      requiredBufferMin: 16,
      reportedDelayMinutes: 95,
      earliestSpread: 3.48,
      worstCaseSpread: 11.55,
    });
    const next = computeTargetState({
      currentState: "SAFE",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("MISSED");
  });

  it("holds AT_RISK in the hysteresis dead-zone instead of flickering back to WATCH", () => {
    // pessimistic says "WATCH-level" but optimistic doesn't clear the AT_RISK->WATCH bar.
    const margins = computeEffectiveMargins({
      availableWindowMin: 60,
      requiredBufferMin: 29,
      reportedDelayMinutes: 20,
      earliestSpread: 3.48,
      worstCaseSpread: 7.93,
    });
    expect(margins.pessimisticEffectiveMargin).toBeGreaterThan(5);
    expect(margins.pessimisticEffectiveMargin).toBeLessThan(20);
    expect(margins.optimisticEffectiveMargin).toBeLessThan(15);

    const next = computeTargetState({
      currentState: "AT_RISK",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("AT_RISK");
  });

  it("downgrades AT_RISK -> WATCH only once optimistic margin clears 15", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 60,
      requiredBufferMin: 10,
      reportedDelayMinutes: 0,
      earliestSpread: 10,
      worstCaseSpread: 2,
    });
    const next = computeTargetState({
      currentState: "AT_RISK",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("WATCH");
  });

  it("never leaves MISSED", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 200,
      requiredBufferMin: 5,
      reportedDelayMinutes: -50,
      earliestSpread: 2,
      worstCaseSpread: 2,
    });
    const next = computeTargetState({
      currentState: "MISSED",
      margins,
      expectedEtaEpochMs: 0,
      connectingDepartureEpochMs: farFutureDeparture,
    });
    expect(next).toBe("MISSED");
  });

  it("treats expectedEta past the connecting departure as MISSED regardless of margin math", () => {
    const margins = computeEffectiveMargins({
      availableWindowMin: 60,
      requiredBufferMin: 5,
      reportedDelayMinutes: 0,
      earliestSpread: 2,
      worstCaseSpread: 2,
    });
    const next = computeTargetState({
      currentState: "SAFE",
      margins,
      expectedEtaEpochMs: 1_000,
      connectingDepartureEpochMs: 500,
    });
    expect(next).toBe("MISSED");
  });
});

describe("computeIdempotencyKey", () => {
  it("is stable for timestamps within the same cooldown bucket", () => {
    const base = Date.UTC(2026, 11, 19, 10, 0, 0);
    const jitterLaterMs = base + 3 * 60_000; // +3 minutes, well inside a 10-min bucket
    expect(computeIdempotencyKey("J1", "AT_RISK", base)).toBe(
      computeIdempotencyKey("J1", "AT_RISK", jitterLaterMs),
    );
  });

  it("changes once the cooldown bucket rolls over", () => {
    const base = Date.UTC(2026, 11, 19, 10, 0, 0);
    const nextBucketMs = base + (ALERT_COOLDOWN_MIN + 1) * 60_000;
    expect(computeIdempotencyKey("J1", "AT_RISK", base)).not.toBe(
      computeIdempotencyKey("J1", "AT_RISK", nextBucketMs),
    );
  });

  it("differs by journeyId and by targetState", () => {
    const now = Date.UTC(2026, 11, 19, 10, 0, 0);
    expect(computeIdempotencyKey("J1", "AT_RISK", now)).not.toBe(computeIdempotencyKey("J2", "AT_RISK", now));
    expect(computeIdempotencyKey("J1", "AT_RISK", now)).not.toBe(computeIdempotencyKey("J1", "WATCH", now));
  });
});
