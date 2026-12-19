/**
 * Dynamic platform-transfer buffer (PLAN.md §2.2): base junction walking time + a
 * platform-change penalty + a winter fog/crowd multiplier + a mobility-preset buffer.
 */

import type { MobilityPreset, PlatformTransferScenario } from "./types.js";

export const BASE_WALK_MIN = 5;

export const PLATFORM_PENALTY_MIN: Record<PlatformTransferScenario, number> = {
  SAME_PLATFORM: 0,
  ADJACENT_PLATFORM: 3,
  FOOT_OVER_BRIDGE: 8,
  ELEVATOR_LIFT: 6,
};

export const FOG_CROWD_MULTIPLIER = {
  active: 1.3,
  inactive: 1.0,
} as const;

export const MOBILITY_BUFFER_MIN: Record<MobilityPreset, number> = {
  SOLO_LIGHT: 0,
  HEAVY_LUGGAGE: 5,
  ELDERLY_WHEELCHAIR: 12,
};

export interface RequiredBufferInput {
  scenario: PlatformTransferScenario;
  preset: MobilityPreset;
  isFogActive: boolean;
}

export function computeRequiredBufferMin(input: RequiredBufferInput): number {
  const { scenario, preset, isFogActive } = input;
  const multiplier = isFogActive ? FOG_CROWD_MULTIPLIER.active : FOG_CROWD_MULTIPLIER.inactive;
  const walkAndPlatform = (BASE_WALK_MIN + PLATFORM_PENALTY_MIN[scenario]) * multiplier;
  return Math.ceil(walkAndPlatform) + MOBILITY_BUFFER_MIN[preset];
}
