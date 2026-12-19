/**
 * Actionable recovery ranking (PLAN.md §2.4): rank next connecting trains departing
 * after expectedEta + requiredBuffer, and flag a tighter alternative departing after
 * earliestEta + requiredBuffer for passengers willing to bet on the best case.
 */

export type ConfidenceTag = "HIGH" | "MEDIUM" | "LOW";

export function confidenceTag(confidence: number): ConfidenceTag {
  if (confidence >= 0.7) return "HIGH";
  if (confidence >= 0.4) return "MEDIUM";
  return "LOW";
}

export interface TrainCandidate {
  trainNumber: string;
  platform: string;
  departureEpochMs: number;
}

export interface RankedTrain extends TrainCandidate {
  marginMin: number;
  confidenceTag: ConfidenceTag;
  isAggressiveAlternate: boolean;
}

export interface RankRecoveryInput {
  candidates: TrainCandidate[];
  expectedEtaEpochMs: number;
  earliestEtaEpochMs: number;
  requiredBufferMin: number;
  confidence: number;
}

export interface RankedRecovery {
  primary: RankedTrain[];
  aggressiveAlternate?: RankedTrain;
}

const MIN_TO_MS = 60_000;

export function rankConnectingTrains(input: RankRecoveryInput): RankedRecovery {
  const { candidates, expectedEtaEpochMs, earliestEtaEpochMs, requiredBufferMin, confidence } = input;

  const bufferMs = requiredBufferMin * MIN_TO_MS;
  const safeCutoff = expectedEtaEpochMs + bufferMs;
  const aggressiveCutoff = earliestEtaEpochMs + bufferMs;
  const tag = confidenceTag(confidence);

  const sorted = [...candidates].sort((a, b) => a.departureEpochMs - b.departureEpochMs);

  const primary: RankedTrain[] = sorted
    .filter((c) => c.departureEpochMs >= safeCutoff)
    .map((c) => ({
      ...c,
      marginMin: (c.departureEpochMs - safeCutoff) / MIN_TO_MS,
      confidenceTag: tag,
      isAggressiveAlternate: false,
    }));

  const aggressiveCandidate = sorted.find(
    (c) => c.departureEpochMs >= aggressiveCutoff && c.departureEpochMs < safeCutoff,
  );

  const aggressiveAlternate: RankedTrain | undefined = aggressiveCandidate
    ? {
        ...aggressiveCandidate,
        marginMin: (aggressiveCandidate.departureEpochMs - aggressiveCutoff) / MIN_TO_MS,
        confidenceTag: tag,
        isAggressiveAlternate: true,
      }
    : undefined;

  return { primary, aggressiveAlternate };
}
