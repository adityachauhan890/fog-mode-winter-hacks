import { useEffect } from "react";
import type { ExecutionTrace } from "../lib/api.js";
import { CopyButton } from "./CopyButton.js";
import { STATE_DOT_CLASS } from "../lib/stateStyles.js";
import type { ConnectionState } from "@fogmode/engine";

function fmtTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

type Decision = "WRITE_SUCCEEDED_ALERT_SENT" | "SUPPRESSED_DUPLICATE" | "NO_ALERT_NEEDED";

function decisionFor(trace: ExecutionTrace): Decision {
  if (trace.ledgerOutcome === "SENT") return "WRITE_SUCCEEDED_ALERT_SENT";
  if (trace.ledgerOutcome === "SUPPRESSED_DUPLICATE") return "SUPPRESSED_DUPLICATE";
  return "NO_ALERT_NEEDED";
}

const DECISION_STYLE: Record<Decision, string> = {
  WRITE_SUCCEEDED_ALERT_SENT: "border-safe/40 bg-safe/10 text-emerald-400",
  SUPPRESSED_DUPLICATE: "border-slate-700/60 bg-white/[0.03] text-slate-400",
  NO_ALERT_NEEDED: "border-slate-700/60 bg-white/[0.03] text-slate-500",
};

const TRIGGER_LABEL: Record<ExecutionTrace["triggerSource"], string> = {
  MANUAL_API: "API",
  SCHEDULED_TICK: "EventBridge · schedule",
  TELEMETRY_EVENT: "EventBridge · telemetry",
};

interface PipelineNode {
  key: string;
  label: string;
}

const PIPELINE: PipelineNode[] = [
  { key: "api", label: "API" },
  { key: "eventbridge", label: "EventBridge" },
  { key: "lambda", label: "Lambda" },
  { key: "dynamodb", label: "DynamoDB" },
  { key: "sns", label: "SNS" },
];

function activeNodes(trace: ExecutionTrace | undefined): Set<string> {
  const active = new Set<string>();
  if (!trace) return active;
  if (trace.triggerSource === "MANUAL_API") active.add("api");
  if (trace.triggerSource === "SCHEDULED_TICK" || trace.triggerSource === "TELEMETRY_EVENT") {
    active.add("eventbridge");
  }
  active.add("lambda");
  active.add("dynamodb");
  if (trace.snsMessageId) active.add("sns");
  return active;
}

function PipelineFlowStrip({ latest }: { latest: ExecutionTrace | undefined }) {
  const active = activeNodes(latest);
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-3">
      {PIPELINE.map((node, i) => {
        const isActive = active.has(node.key);
        return (
          <div key={node.key} className="flex shrink-0 items-center gap-1.5">
            {i > 0 && (
              <div className="relative h-px w-5 bg-slate-700/60">
                {isActive && active.has(PIPELINE[i - 1]!.key) && (
                  <span className="pipeline-dot absolute top-1/2 h-1 w-1 -translate-y-1/2 rounded-full bg-frost" />
                )}
              </div>
            )}
            <span
              className={`whitespace-nowrap rounded-full border px-2 py-1 text-[10px] font-semibold tracking-wide transition ${
                isActive ? "border-frost/50 bg-frost/10 text-frost" : "border-slate-700/60 text-slate-600"
              }`}
            >
              {node.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function TraceCard({ trace }: { trace: ExecutionTrace }) {
  const decision = decisionFor(trace);
  const before = trace.beforeState as ConnectionState;
  const after = trace.afterState as ConnectionState;

  return (
    <li className="rounded-lg border border-slate-700/60 bg-elevated p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="tnum font-mono text-slate-400">{fmtTime(trace.traceEpochMillis)}</span>
        <span className="rounded bg-white/[0.04] px-1.5 py-0.5 text-slate-400">{TRIGGER_LABEL[trace.triggerSource]}</span>
      </div>

      <div className="mt-2 flex items-center gap-2 text-slate-300">
        <span className={`h-2 w-2 rounded-full ${STATE_DOT_CLASS[before]}`} />
        {before}
        <span className="text-slate-600">→</span>
        <span className={`h-2 w-2 rounded-full ${STATE_DOT_CLASS[after]}`} />
        <strong>{after}</strong>
        <span className={`ml-auto rounded-full border px-2 py-0.5 text-[10px] font-semibold ${DECISION_STYLE[decision]}`}>
          {decision.replaceAll("_", " ")}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded border border-slate-800 bg-canvas/40 p-2 tnum text-slate-500 sm:grid-cols-4">
        <div>conf <span className="text-slate-300">{Math.round(trace.riskMathBreakdown.confidence * 100)}%</span></div>
        <div>buffer <span className="text-slate-300">{Math.round(trace.riskMathBreakdown.requiredBufferMin)}m</span></div>
        <div>pess. margin <span className="text-slate-300">{Math.round(trace.riskMathBreakdown.pessimisticEffectiveMargin)}m</span></div>
        <div>opt. margin <span className="text-slate-300">{Math.round(trace.riskMathBreakdown.optimisticEffectiveMargin)}m</span></div>
      </div>

      {(trace.eventBridgeEventId || trace.snsMessageId) && (
        <div className="mt-2 flex flex-wrap gap-3">
          {trace.eventBridgeEventId && (
            <span className="flex items-center gap-1.5 text-slate-500">
              eventId <span className="font-mono text-slate-400">{trace.eventBridgeEventId.slice(0, 10)}…</span>
              <CopyButton value={trace.eventBridgeEventId} />
            </span>
          )}
          {trace.snsMessageId && (
            <span className="flex items-center gap-1.5 text-slate-500">
              snsMessageId <span className="font-mono text-slate-400">{trace.snsMessageId.slice(0, 10)}…</span>
              <CopyButton value={trace.snsMessageId} />
            </span>
          )}
        </div>
      )}
    </li>
  );
}

export interface ProofInspectorProps {
  open: boolean;
  onClose: () => void;
  traces: ExecutionTrace[];
}

export function ProofInspector({ open, onClose, traces }: ProofInspectorProps) {
  const sentCount = traces.filter((t) => t.ledgerOutcome === "SENT").length;
  const suppressedCount = traces.filter((t) => t.ledgerOutcome === "SUPPRESSED_DUPLICATE").length;
  const visible = traces.slice(0, 15);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-slate-700/60 bg-panel shadow-2xl transition-transform duration-300 ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
        role="dialog"
        aria-label="Live AWS Proof Inspector"
      >
        <div className="flex items-center justify-between border-b border-slate-700/60 px-4 py-3.5">
          <div>
            <div className="text-sm font-semibold text-slate-100">Live AWS Proof Inspector</div>
            <div className="tnum mt-0.5 text-[11px] text-slate-500">
              <span className="text-emerald-400">{sentCount} sent</span> ·{" "}
              <span className="text-slate-400">{suppressedCount} suppressed</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-white/5 hover:text-slate-200"
            aria-label="Close"
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="border-b border-slate-700/60">
          <PipelineFlowStrip latest={traces[0]} />
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {visible.length === 0 ? (
            <p className="text-xs text-slate-500">Trigger a chaos preset, or wait for the next evaluation.</p>
          ) : (
            <ul className="space-y-2">
              {visible.map((trace) => (
                <TraceCard key={trace.traceEpochMillis} trace={trace} />
              ))}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
