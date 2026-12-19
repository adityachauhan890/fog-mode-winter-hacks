import {
  BASE_WALK_MIN,
  FOG_CROWD_MULTIPLIER,
  MOBILITY_BUFFER_MIN,
  PLATFORM_PENALTY_MIN,
  type MobilityPreset,
  type PlatformTransferScenario,
} from "@fogmode/engine";

export interface BufferBreakdown {
  baseWalk: number;
  platformPenalty: number;
  fogCrowdExtra: number;
  mobility: number;
}

/**
 * Decomposes the real computeRequiredBufferMin formula into its four named
 * components for the breakdown pills — same exported constants the engine itself
 * uses, so every number here is real, not illustrative.
 */
export function computeBufferBreakdown(
  scenario: PlatformTransferScenario,
  preset: MobilityPreset,
  isFogActive: boolean,
): BufferBreakdown {
  const platformPenalty = PLATFORM_PENALTY_MIN[scenario];
  const multiplier = isFogActive ? FOG_CROWD_MULTIPLIER.active : FOG_CROWD_MULTIPLIER.inactive;
  const walkAndPlatform = (BASE_WALK_MIN + platformPenalty) * multiplier;

  return {
    baseWalk: BASE_WALK_MIN,
    platformPenalty,
    fogCrowdExtra: walkAndPlatform - (BASE_WALK_MIN + platformPenalty),
    mobility: MOBILITY_BUFFER_MIN[preset],
  };
}
