import type { ConnectionState, MobilityPreset, PlatformTransferScenario } from "@fogmode/engine";

export interface LegInput {
  trainNumber: string;
  fromStationCode: string;
  toStationCode: string;
  scheduledDepartureEpochMs: number;
  scheduledArrivalEpochMs: number;
  platform?: string;
}

export interface TrainCandidateRecord {
  trainNumber: string;
  platform: string;
  departureEpochMs: number;
}

export interface JourneyRecord {
  journeyId: string;
  legs: [LegInput, LegInput];
  mobilityPreset: MobilityPreset;
  platformTransferScenario: PlatformTransferScenario;
  isFogActive: boolean;
  alternateTrains: TrainCandidateRecord[];
  subscriberEmail?: string;
  subscriptionArn?: string;
  currentState: ConnectionState;
  lastEvaluatedAt?: number;
  createdAt: number;
}

export interface TelemetrySnapshotRecord {
  journeyId: string;
  /** When the train reported its position (event time); drives staleness. */
  pingEpochMillis: number;
  /** When we wrote the snapshot; decides which one is latest. Absent on rows written before this field existed. */
  ingestedAt?: number;
  legIndex: number;
  reportedDelayMinutes: number;
  ttl: number;
}

export type LedgerOutcome = "SENT" | "SUPPRESSED_DUPLICATE";

export interface AlertLedgerRecord {
  idempotencyKey: string;
  journeyId: string;
  targetState: ConnectionState;
  transitionEpochBucket: number;
  delayBucket: number;
  outcome: LedgerOutcome;
  snsMessageId?: string;
  createdAt: number;
}

export type TriggerSource = "SCHEDULED_TICK" | "TELEMETRY_EVENT" | "MANUAL_API";

export interface RiskMathBreakdown {
  confidence: number;
  earliestEtaEpochMs: number;
  expectedEtaEpochMs: number;
  worstCaseEtaEpochMs: number;
  requiredBufferMin: number;
  rawMargin: number;
  pessimisticEffectiveMargin: number;
  optimisticEffectiveMargin: number;
}

export interface ExecutionTraceRecord {
  journeyId: string;
  traceEpochMillis: number;
  triggerSource: TriggerSource;
  eventBridgeEventId?: string;
  beforeState: ConnectionState;
  afterState: ConnectionState;
  riskMathBreakdown: RiskMathBreakdown;
  ledgerOutcome?: LedgerOutcome;
  snsMessageId?: string;
  ttl: number;
}
