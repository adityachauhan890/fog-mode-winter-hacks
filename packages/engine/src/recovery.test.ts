import { describe, expect, it } from "vitest";
import { confidenceTag, rankConnectingTrains } from "./recovery.js";

const MIN_MS = 60_000;

describe("confidenceTag", () => {
  it("maps confidence bands to HIGH/MEDIUM/LOW", () => {
    expect(confidenceTag(0.95)).toBe("HIGH");
    expect(confidenceTag(0.7)).toBe("HIGH");
    expect(confidenceTag(0.5)).toBe("MEDIUM");
    expect(confidenceTag(0.4)).toBe("MEDIUM");
    expect(confidenceTag(0.1)).toBe("LOW");
  });
});

describe("rankConnectingTrains", () => {
  const expectedEtaEpochMs = 0;
  const earliestEtaEpochMs = -5 * MIN_MS;
  const requiredBufferMin = 10;

  const candidates = [
    { trainNumber: "T1", platform: "3", departureEpochMs: 2 * MIN_MS }, // before any cutoff
    { trainNumber: "T2", platform: "4", departureEpochMs: 6 * MIN_MS }, // in aggressive window only
    { trainNumber: "T3", platform: "5", departureEpochMs: 12 * MIN_MS }, // clears safe cutoff
    { trainNumber: "T4", platform: "6", departureEpochMs: 30 * MIN_MS }, // clears safe cutoff, later
  ];

  it("ranks only candidates at or after the safe cutoff, ascending by departure", () => {
    const { primary } = rankConnectingTrains({
      candidates,
      expectedEtaEpochMs,
      earliestEtaEpochMs,
      requiredBufferMin,
      confidence: 0.9,
    });
    expect(primary.map((t) => t.trainNumber)).toEqual(["T3", "T4"]);
    expect(primary[0]?.marginMin).toBeCloseTo(2, 5);
    expect(primary[0]?.confidenceTag).toBe("HIGH");
  });

  it("flags exactly one aggressive alternate between the aggressive and safe cutoffs", () => {
    const { aggressiveAlternate } = rankConnectingTrains({
      candidates,
      expectedEtaEpochMs,
      earliestEtaEpochMs,
      requiredBufferMin,
      confidence: 0.5,
    });
    expect(aggressiveAlternate?.trainNumber).toBe("T2");
    expect(aggressiveAlternate?.isAggressiveAlternate).toBe(true);
    expect(aggressiveAlternate?.confidenceTag).toBe("MEDIUM");
  });

  it("omits the aggressive alternate when no candidate falls in that window", () => {
    const { aggressiveAlternate } = rankConnectingTrains({
      candidates: [candidates[2]!, candidates[3]!],
      expectedEtaEpochMs,
      earliestEtaEpochMs,
      requiredBufferMin,
      confidence: 0.9,
    });
    expect(aggressiveAlternate).toBeUndefined();
  });
});
