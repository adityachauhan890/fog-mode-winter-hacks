import { describe, expect, it } from "vitest";
import { computeRequiredBufferMin } from "./buffer.js";

describe("computeRequiredBufferMin", () => {
  it("is just the base walk for same-platform solo-light with no fog", () => {
    expect(
      computeRequiredBufferMin({ scenario: "SAME_PLATFORM", preset: "SOLO_LIGHT", isFogActive: false }),
    ).toBe(5);
  });

  it("matches the adjacent-platform + heavy-luggage + fog baseline (16 min)", () => {
    expect(
      computeRequiredBufferMin({ scenario: "ADJACENT_PLATFORM", preset: "HEAVY_LUGGAGE", isFogActive: true }),
    ).toBe(16);
  });

  it("matches the foot-over-bridge + wheelchair + fog baseline (29 min)", () => {
    expect(
      computeRequiredBufferMin({ scenario: "FOOT_OVER_BRIDGE", preset: "ELDERLY_WHEELCHAIR", isFogActive: true }),
    ).toBe(29);
  });

  it("increases monotonically with platform-transfer difficulty", () => {
    const base = { preset: "SOLO_LIGHT" as const, isFogActive: false };
    const same = computeRequiredBufferMin({ ...base, scenario: "SAME_PLATFORM" });
    const adjacent = computeRequiredBufferMin({ ...base, scenario: "ADJACENT_PLATFORM" });
    const elevator = computeRequiredBufferMin({ ...base, scenario: "ELEVATOR_LIFT" });
    const fob = computeRequiredBufferMin({ ...base, scenario: "FOOT_OVER_BRIDGE" });
    expect(same).toBeLessThan(adjacent);
    expect(adjacent).toBeLessThan(elevator);
    expect(elevator).toBeLessThan(fob);
  });

  it("increases monotonically with mobility need", () => {
    const base = { scenario: "SAME_PLATFORM" as const, isFogActive: false };
    const solo = computeRequiredBufferMin({ ...base, preset: "SOLO_LIGHT" });
    const heavy = computeRequiredBufferMin({ ...base, preset: "HEAVY_LUGGAGE" });
    const wheelchair = computeRequiredBufferMin({ ...base, preset: "ELDERLY_WHEELCHAIR" });
    expect(solo).toBeLessThan(heavy);
    expect(heavy).toBeLessThan(wheelchair);
  });

  it("fog always makes the buffer greater than or equal to no fog", () => {
    for (const scenario of ["SAME_PLATFORM", "ADJACENT_PLATFORM", "FOOT_OVER_BRIDGE", "ELEVATOR_LIFT"] as const) {
      for (const preset of ["SOLO_LIGHT", "HEAVY_LUGGAGE", "ELDERLY_WHEELCHAIR"] as const) {
        const noFog = computeRequiredBufferMin({ scenario, preset, isFogActive: false });
        const fog = computeRequiredBufferMin({ scenario, preset, isFogActive: true });
        expect(fog).toBeGreaterThanOrEqual(noFog);
      }
    }
  });
});
