import type { BufferBreakdown } from "../lib/bufferBreakdown.js";

function fmtTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

export interface UncertaintyTimelineProps {
  earliestEtaEpochMs: number;
  expectedEtaEpochMs: number;
  worstCaseEtaEpochMs: number;
  requiredBufferMin: number;
  connectingDepartureEpochMs: number;
  bufferBreakdown: BufferBreakdown;
}

const MIN_MS = 60_000;

export function UncertaintyTimeline(props: UncertaintyTimelineProps) {
  const {
    earliestEtaEpochMs,
    expectedEtaEpochMs,
    worstCaseEtaEpochMs,
    requiredBufferMin,
    connectingDepartureEpochMs,
    bufferBreakdown,
  } = props;

  const bufferEndEpochMs = expectedEtaEpochMs + requiredBufferMin * MIN_MS;

  const domainStart = earliestEtaEpochMs;
  const domainEnd = Math.max(worstCaseEtaEpochMs, connectingDepartureEpochMs, bufferEndEpochMs);
  const span = Math.max(1, domainEnd - domainStart);
  const padded = span * 0.08;
  const lo = domainStart - padded;
  const hi = domainEnd + padded;
  const totalSpan = hi - lo;

  const pct = (t: number) => Math.max(0, Math.min(100, ((t - lo) / totalSpan) * 100));

  const bandStartPct = pct(earliestEtaEpochMs);
  const bandEndPct = pct(worstCaseEtaEpochMs);
  const expectedPct = pct(expectedEtaEpochMs);
  const bufferStartPct = pct(expectedEtaEpochMs);
  const bufferEndPct = pct(bufferEndEpochMs);
  const cutoffPct = pct(connectingDepartureEpochMs);

  const overlapsCutoff = worstCaseEtaEpochMs > connectingDepartureEpochMs || bufferEndEpochMs > connectingDepartureEpochMs;

  return (
    <div>
      <div className="relative h-14 w-full">
        {/* base track */}
        <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-slate-800/80" />

        {/* uncertainty band: earliest -> worst case */}
        <div
          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-frost/40"
          style={{
            left: `${bandStartPct}%`,
            width: `${Math.max(0.5, bandEndPct - bandStartPct)}%`,
            transition: "left 500ms ease, width 500ms ease",
          }}
        />

        {/* required transfer buffer: hatched segment from expected -> expected+buffer */}
        <div
          className="absolute top-1/2 h-3 -translate-y-1/2 rounded-sm"
          style={{
            left: `${bufferStartPct}%`,
            width: `${Math.max(0.5, bufferEndPct - bufferStartPct)}%`,
            backgroundImage:
              "repeating-linear-gradient(135deg, rgba(56,189,248,0.55) 0 4px, rgba(56,189,248,0.15) 4px 8px)",
            border: "1px solid rgba(56,189,248,0.5)",
            transition: "left 500ms ease, width 500ms ease",
          }}
          title={`Required transfer buffer: ${requiredBufferMin} min`}
        />

        {/* expected ETA solid dot */}
        <div
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-canvas bg-frost shadow-[0_0_0_3px_rgba(56,189,248,0.25)]"
          style={{ left: `${expectedPct}%`, transition: "left 500ms ease" }}
        />

        {/* train B departure cutoff pin */}
        <div
          className="absolute top-0 bottom-0 w-px"
          style={{
            left: `${cutoffPct}%`,
            backgroundColor: overlapsCutoff ? "var(--color-missed)" : "rgb(100 116 139)",
            transition: "left 500ms ease, background-color 300ms ease",
          }}
        >
          <div
            className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45"
            style={{ backgroundColor: overlapsCutoff ? "var(--color-missed)" : "rgb(100 116 139)" }}
          />
          <div
            className={`absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-medium tnum ${
              overlapsCutoff ? "text-red-400" : "text-slate-500"
            }`}
          >
            {fmtTime(connectingDepartureEpochMs)}
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between text-[10px] text-slate-500">
        <span className="tnum">{fmtTime(earliestEtaEpochMs)} earliest</span>
        <span className="tnum font-semibold text-slate-300">{fmtTime(expectedEtaEpochMs)} expected</span>
        <span className="tnum">{fmtTime(worstCaseEtaEpochMs)} worst case</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <BreakdownPill label="Base walk" minutes={bufferBreakdown.baseWalk} />
        <BreakdownPill label="Platform swap" minutes={bufferBreakdown.platformPenalty} />
        <BreakdownPill label="Fog/crowd" minutes={bufferBreakdown.fogCrowdExtra} />
        <BreakdownPill label="Mobility" minutes={bufferBreakdown.mobility} />
      </div>
    </div>
  );
}

function BreakdownPill({ label, minutes }: { label: string; minutes: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-700/60 bg-elevated px-2 py-0.5 text-[10px] text-slate-400">
      {label} <span className="tnum font-medium text-slate-300">+{Math.round(minutes * 10) / 10}m</span>
    </span>
  );
}
