import { useState } from "react";
import type { RankedTrain } from "@fogmode/engine";

function fmtTime(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

const TAG_STYLES: Record<RankedTrain["confidenceTag"], string> = {
  HIGH: "border-safe/40 bg-safe/10 text-emerald-400",
  MEDIUM: "border-watch/40 bg-watch/10 text-amber-400",
  LOW: "border-at-risk/40 bg-at-risk/10 text-orange-400",
};

function TicketRow({ train, isRecommended, isAggressive }: { train: RankedTrain; isRecommended: boolean; isAggressive: boolean }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(train.trainNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard permissions can be denied; fail quietly, nothing to recover
    }
  }

  return (
    <li
      className={`relative overflow-hidden rounded-lg border text-sm transition-colors ${
        isAggressive ? "border-slate-700/40 bg-white/[0.015] opacity-70" : "border-slate-700/60 bg-elevated"
      }`}
    >
      {/* ticket perforation notch */}
      <span className="pointer-events-none absolute -left-1.5 top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-canvas" />

      <button
        type="button"
        onClick={handleCopy}
        aria-label={`Copy train number ${train.trainNumber}`}
        className="w-full px-3 py-2.5 text-left transition-[transform,background-color] duration-150 hover:bg-white/[0.035] active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frost/60"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="tnum shrink-0 font-mono font-semibold text-slate-200">{train.trainNumber}</span>
          <span className="shrink-0 rounded border border-slate-700/60 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            PF {train.platform}
          </span>
          <span className="tnum shrink-0 font-mono text-slate-400">{fmtTime(train.departureEpochMs)}</span>
          <span className="ml-auto shrink-0 text-[10px] font-medium text-slate-600" aria-live="polite">
            {copied ? "Copied" : ""}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold tnum ${TAG_STYLES[train.confidenceTag]}`}
          >
            +{Math.round(train.marginMin)}m margin
          </span>

          {isRecommended && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-frost/40 bg-frost/10 px-2 py-0.5 text-[10px] font-semibold leading-snug whitespace-normal text-frost">
              #1 Recommended Backup
            </span>
          )}
          {isAggressive && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-slate-700/60 px-2 py-0.5 text-[10px] font-medium leading-snug whitespace-normal text-slate-500">
              Aggressive · tighter bet
            </span>
          )}
        </div>
      </button>
    </li>
  );
}

export interface RecoveryListProps {
  primary: RankedTrain[];
  aggressiveAlternate?: RankedTrain;
}

export function RecoveryList({ primary, aggressiveAlternate }: RecoveryListProps) {
  if (primary.length === 0 && !aggressiveAlternate) {
    return <p className="text-sm text-slate-500">No alternate trains configured for this journey.</p>;
  }

  return (
    <ul className="space-y-2">
      {aggressiveAlternate && <TicketRow train={aggressiveAlternate} isRecommended={false} isAggressive />}
      {primary.map((train, i) => (
        <TicketRow key={train.trainNumber} train={train} isRecommended={i === 0} isAggressive={false} />
      ))}
    </ul>
  );
}
