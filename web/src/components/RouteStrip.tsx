import type { ConnectionState, PlatformTransferScenario } from "@fogmode/engine";

const SEVERITY: Record<ConnectionState, number> = {
  SAFE: 0.12,
  WATCH: 0.32,
  AT_RISK: 0.58,
  MISSED: 0.85,
};

const SCENARIO_SHORT: Record<PlatformTransferScenario, string> = {
  SAME_PLATFORM: "Same platform",
  ADJACENT_PLATFORM: "Adjacent platform",
  FOOT_OVER_BRIDGE: "Foot-over-bridge",
  ELEVATOR_LIFT: "Elevator / lift",
};

export interface RouteStripProps {
  fromStationCode: string;
  junctionStationCode: string;
  toStationCode: string;
  trainA: string;
  trainB: string;
  state: ConnectionState;
  platformTransferScenario: PlatformTransferScenario;
}

export function RouteStrip(props: RouteStripProps) {
  const { fromStationCode, junctionStationCode, toStationCode, trainA, trainB, state, platformTransferScenario } = props;
  const fog = SEVERITY[state];

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-700/60 bg-elevated px-4 py-3.5">
      <div className="route-fog-drift" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 70% 100% at 50% 50%, rgba(148,163,184,${fog}), transparent 70%)`,
          transition: "background 600ms ease",
        }}
      />
      <div className="relative flex items-center gap-2 sm:gap-3">
        <StationStop code={fromStationCode} />

        <TrackSegment trainLabel={trainA} />

        <JunctionIcon code={junctionStationCode} scenario={platformTransferScenario} />

        <TrackSegment trainLabel={trainB} />

        <StationStop code={toStationCode} />
      </div>
    </div>
  );
}

function StationStop({ code }: { code: string }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <span className="h-2.5 w-2.5 rounded-full border-2 border-frost bg-canvas" />
      <span className="font-mono text-xs font-semibold tracking-wide text-slate-200">{code}</span>
    </div>
  );
}

function TrackSegment({ trainLabel }: { trainLabel: string }) {
  return (
    <div className="relative flex h-6 min-w-10 flex-1 items-center">
      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-1 w-full">
        <line x1="0" y1="2" x2="100" y2="2" stroke="rgb(51 65 85)" strokeWidth="2" strokeDasharray="6 4" />
      </svg>
      <span className="absolute left-1/2 -top-4 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-semibold text-frost">
        {trainLabel}
      </span>
    </div>
  );
}

function JunctionIcon({ code, scenario }: { code: string; scenario: PlatformTransferScenario }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-1">
      <div className="flex h-7 w-7 items-center justify-center rounded-md border border-signal/50 bg-signal/10 text-signal">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none">
          <path d="M3 10h14M10 3v14M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>
      <span className="font-mono text-xs font-semibold tracking-wide text-slate-200">{code}</span>
      <span className="whitespace-nowrap text-[9px] text-slate-500">{SCENARIO_SHORT[scenario]}</span>
    </div>
  );
}
