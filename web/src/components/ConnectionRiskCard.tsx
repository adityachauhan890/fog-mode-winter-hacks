import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ConnectionState } from "@fogmode/engine";
import { ConfidenceGauge } from "./ConfidenceGauge.js";
import { UncertaintyTimeline } from "./UncertaintyTimeline.js";
import type { BufferBreakdown } from "../lib/bufferBreakdown.js";
import { describeFreshness, estimateMinutesSincePing } from "../lib/freshness.js";
import { useAnimatedNumber } from "../lib/useAnimatedNumber.js";
import { usePointerLight } from "../lib/usePointerLight.js";
import { STATE_BADGE_CLASS, STATE_HEX, STATE_LABEL } from "../lib/stateStyles.js";

function fmtMin(min: number): string {
  const rounded = Math.round(min);
  return `${rounded > 0 ? "+" : ""}${rounded} min`;
}

export interface ConnectionRiskCardProps {
  state: ConnectionState;
  earliestEtaEpochMs: number;
  expectedEtaEpochMs: number;
  worstCaseEtaEpochMs: number;
  connectingDepartureEpochMs: number;
  confidence: number;
  /** Exact when known (local preview); omit to derive an estimate from confidence. */
  minutesSincePing?: number;
  requiredBufferMin: number;
  bufferBreakdown: BufferBreakdown;
  pessimisticEffectiveMargin: number;
  source: "Instant local preview" | "Live AWS backend";
}

export function ConnectionRiskCard(props: ConnectionRiskCardProps) {
  const {
    state,
    earliestEtaEpochMs,
    expectedEtaEpochMs,
    worstCaseEtaEpochMs,
    connectingDepartureEpochMs,
    confidence,
    minutesSincePing,
    requiredBufferMin,
    bufferBreakdown,
    pessimisticEffectiveMargin,
    source,
  } = props;

  const freshness = describeFreshness(minutesSincePing ?? estimateMinutesSincePing(confidence));

  const [pulse, setPulse] = useState(false);
  const prevState = useRef(state);
  useEffect(() => {
    if (prevState.current !== state) {
      prevState.current = state;
      setPulse(true);
      const t = window.setTimeout(() => setPulse(false), 950);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [state]);

  const isMissedOrAtRisk = state === "AT_RISK" || state === "MISSED";
  const animatedMargin = useAnimatedNumber(pessimisticEffectiveMargin);
  const { containerRef, lightRef } = usePointerLight<HTMLDivElement>();

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-xl border border-slate-700/60 bg-panel p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]"
    >
      <span ref={lightRef} className="pointer-light" aria-hidden="true" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full border px-3 py-1 text-sm font-semibold tracking-wide ${STATE_BADGE_CLASS[state]} ${pulse ? "state-pulse" : ""}`}
            style={{ "--pulse-color": STATE_HEX[state] } as CSSProperties}
          >
            {STATE_LABEL[state]}
          </span>
          <span
            className={`tnum rounded-full border px-2 py-0.5 text-xs font-semibold ${
              isMissedOrAtRisk ? "border-missed/40 text-red-400" : "border-slate-700/60 text-slate-300"
            }`}
          >
            {fmtMin(animatedMargin)}
          </span>
        </div>
        <span className="text-xs font-medium text-slate-500">{source}</span>
      </div>

      <div className="relative mt-4 flex items-center gap-4">
        <ConfidenceGauge confidence={confidence} />
        <div>
          <div className="text-[11px] font-semibold text-slate-500">Telemetry freshness</div>
          <span
            className={`mt-1 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${
              freshness.isFresh
                ? "border-safe/40 bg-safe/10 text-emerald-400"
                : "border-watch/40 bg-watch/10 text-amber-400 border-dashed"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${freshness.isFresh ? "bg-safe" : "bg-watch"}`} />
            {freshness.label}
          </span>
        </div>
      </div>

      <div className="relative mt-5">
        <UncertaintyTimeline
          earliestEtaEpochMs={earliestEtaEpochMs}
          expectedEtaEpochMs={expectedEtaEpochMs}
          worstCaseEtaEpochMs={worstCaseEtaEpochMs}
          requiredBufferMin={requiredBufferMin}
          connectingDepartureEpochMs={connectingDepartureEpochMs}
          bufferBreakdown={bufferBreakdown}
        />
      </div>
    </div>
  );
}
