import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Terrain } from "@lucasmarkes/hairline/react";
import { evaluateTick, rankConnectingTrains, type ChaosPresetName, type ConnectionState } from "@fogmode/engine";
import { ChaosSimulator } from "./components/ChaosSimulator.js";
import { ConnectionRiskCard } from "./components/ConnectionRiskCard.js";
import { JourneyForm } from "./components/JourneyForm.js";
import { ProofInspector } from "./components/ProofInspector.js";
import { RecoveryList } from "./components/RecoveryList.js";
import { RouteStrip } from "./components/RouteStrip.js";
import { SubscribeForm } from "./components/SubscribeForm.js";
import { TelemetryBadge } from "./components/TelemetryBadge.js";
import { Toast } from "./components/Toast.js";
import {
  applyChaosPreset,
  createJourney,
  getTraces,
  isApiConfigured,
  manualEvaluate,
  type ExecutionTrace,
} from "./lib/api.js";
import { computeBufferBreakdown } from "./lib/bufferBreakdown.js";
import { buildDemoJourney, DEMO_JOURNEY_ID, type JourneyInput } from "./lib/journey.js";

interface ActiveJourney {
  journey: JourneyInput;
  ping: { reportedDelayMinutes: number; minutesSincePing: number };
}

type BackendStatus = "unavailable" | "loading" | "ready" | "error";

interface ToastState {
  id: number;
  message: string;
  tone: "neutral" | "success";
}

function FogMarkIcon() {
  return (
    <svg viewBox="0 0 28 28" className="h-6 w-6 shrink-0 text-frost" fill="none">
      <circle cx="14" cy="11" r="6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4 18h20M6 22h16M2 14h5M21 14h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export default function App() {
  const [active, setActive] = useState<ActiveJourney>(() => buildDemoJourney());
  const [showForm, setShowForm] = useState(false);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("unavailable");
  const [backendTrace, setBackendTrace] = useState<ExecutionTrace | null>(null);
  const [traces, setTraces] = useState<ExecutionTrace[]>([]);
  const [chaosLoading, setChaosLoading] = useState<ChaosPresetName | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const isDemo = active.journey.journeyId === DEMO_JOURNEY_ID;

  const showToast = useCallback((message: string, tone: ToastState["tone"] = "neutral") => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 3500);
  }, []);

  const refreshTraces = useCallback(async (journeyId: string) => {
    try {
      const result = await getTraces(journeyId);
      setTraces(result.traces);
    } catch (err) {
      console.error("Failed to refresh traces", err);
    }
  }, []);

  useEffect(() => {
    if (!isApiConfigured) {
      setBackendStatus("unavailable");
      return;
    }
    let cancelled = false;
    setBackendStatus("loading");
    setBackendTrace(null);
    setTraces([]);

    (async () => {
      try {
        await createJourney(active.journey);
        if (isDemo) {
          await applyChaosPreset(active.journey.journeyId, "NORMAL_WINTER_HAZE");
        }
        const result = await manualEvaluate(active.journey.journeyId);
        if (!cancelled) {
          setBackendTrace(result.trace);
          setBackendStatus("ready");
          await refreshTraces(active.journey.journeyId);
        }
      } catch (err) {
        console.error("Background hydration against the live API failed", err);
        if (!cancelled) setBackendStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active.journey.journeyId]);

  const handleChaos = useCallback(
    async (preset: ChaosPresetName) => {
      const journeyId = active.journey.journeyId;
      setChaosLoading(preset);
      try {
        const result = await applyChaosPreset(journeyId, preset);
        setBackendTrace(result.trace);
        setBackendStatus("ready");
        await refreshTraces(journeyId);

        if (result.trace.ledgerOutcome === "SENT") {
          showToast("Alert sent — 1 SNS email dispatched", "success");
        } else if (result.trace.ledgerOutcome === "SUPPRESSED_DUPLICATE") {
          showToast("Alert suppressed — no duplicate spam");
        } else {
          showToast(`No alert needed — connection is ${result.trace.afterState}`);
        }

        // The custom-bus EventBridge trigger fired by applyChaosPreset runs
        // asynchronously and usually lands a second or two after our manual
        // evaluate call — refresh once more so its (suppressed-duplicate) trace
        // shows up too, proving the dual-trigger race resolves correctly.
        window.setTimeout(() => refreshTraces(journeyId), 3_000);
      } catch (err) {
        console.error("Chaos preset failed", err);
      } finally {
        setChaosLoading(null);
      }
    },
    [active.journey.journeyId, refreshTraces, showToast],
  );

  const preview = useMemo(() => {
    const [leg1, leg2] = active.journey.legs;
    return evaluateTick({
      journeyId: active.journey.journeyId,
      currentState: "SAFE",
      scheduledArrivalEpochMs: leg1.scheduledArrivalEpochMs,
      connectingDepartureEpochMs: leg2.scheduledDepartureEpochMs,
      reportedDelayMinutes: active.ping.reportedDelayMinutes,
      minutesSincePing: active.ping.minutesSincePing,
      platformTransferScenario: active.journey.platformTransferScenario,
      mobilityPreset: active.journey.mobilityPreset,
      isFogActive: active.journey.isFogActive,
      nowEpochMs: Date.now(),
    });
  }, [active]);

  const recovery = useMemo(
    () =>
      rankConnectingTrains({
        candidates: active.journey.alternateTrains,
        expectedEtaEpochMs: preview.band.expectedEta,
        earliestEtaEpochMs: preview.band.earliestEta,
        requiredBufferMin: preview.requiredBufferMin,
        confidence: preview.band.confidence,
      }),
    [active.journey.alternateTrains, preview],
  );

  const bufferBreakdown = useMemo(
    () =>
      computeBufferBreakdown(active.journey.platformTransferScenario, active.journey.mobilityPreset, active.journey.isFogActive),
    [active.journey.platformTransferScenario, active.journey.mobilityPreset, active.journey.isFogActive],
  );

  const [leg1, leg2] = active.journey.legs;
  const liveAws = backendStatus === "ready";
  const heroFromBackend = liveAws && backendTrace !== null;

  const sentCount = traces.filter((t) => t.ledgerOutcome === "SENT").length;
  const suppressedCount = traces.filter((t) => t.ledgerOutcome === "SUPPRESSED_DUPLICATE").length;

  return (
    <div className="relative min-h-screen bg-canvas text-slate-200">
      <div className="fog-vignette" />

      <header className="sticky top-0 z-30 border-b border-slate-700/60 bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 sm:gap-4">
          <div className="flex items-center gap-2">
            <FogMarkIcon />
            <span className="text-base font-semibold text-slate-100">Fog Mode</span>
            <div
              aria-hidden="true"
              className="hidden h-8 w-10 shrink-0 overflow-hidden rounded-sm motion-reduce:pointer-events-none sm:block"
              style={
                {
                  "--hairline-plate": "var(--color-canvas)",
                  "--hairline-hi": "var(--color-frost)",
                  "--hairline-edge": "#94a3b8",
                  "--hairline-mid": "#475569",
                  "--hairline-lo": "#1e293b",
                  "--hairline-stroke": "0.85",
                } as CSSProperties
              }
            >
              <Terrain theme="dark" intensity={0.35} />
            </div>
          </div>

          <div className="hidden min-w-0 flex-1 items-center gap-2 font-mono text-xs text-slate-500 sm:flex">
            <span className="truncate rounded-full border border-slate-700/60 px-2.5 py-1">
              {leg1.fromStationCode} → {leg1.toStationCode} → {leg2.toStationCode}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="hidden rounded-full border border-slate-700/60 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-frost/50 hover:text-frost sm:inline-block"
            >
              + New Trip
            </button>
            <div className="hidden sm:block">
              <TelemetryBadge liveAws={liveAws} />
            </div>
            <button
              type="button"
              onClick={() => setInspectorOpen(true)}
              className="flex items-center gap-2 rounded-full border border-frost/40 bg-frost/10 px-3 py-1.5 text-xs font-semibold text-frost transition hover:bg-frost/20"
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-frost opacity-60 motion-reduce:animate-none" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-frost" />
              </span>
              AWS Proof Inspector
              <span className="tnum hidden text-[10px] font-medium text-slate-400 min-[420px]:inline">
                Sent <span key={sentCount} className="counter-pop text-emerald-400">{sentCount}</span> · Suppressed{" "}
                <span key={`s-${suppressedCount}`} className="counter-pop text-slate-300">
                  {suppressedCount}
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 py-5">
        <div className="mb-3 flex items-center justify-between gap-3 sm:hidden">
          <TelemetryBadge liveAws={liveAws} />
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-full border border-slate-700/60 px-3 py-1.5 text-xs font-semibold text-slate-300"
          >
            + New Trip
          </button>
        </div>

        {showForm && (
          <div className="mb-5">
            <JourneyForm
              onCreate={(journey) => {
                setActive({ journey, ping: { reportedDelayMinutes: 0, minutesSincePing: 0 } });
                setShowForm(false);
              }}
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-4">
            <RouteStrip
              fromStationCode={leg1.fromStationCode}
              junctionStationCode={leg1.toStationCode}
              toStationCode={leg2.toStationCode}
              trainA={leg1.trainNumber}
              trainB={leg2.trainNumber}
              state={heroFromBackend ? (backendTrace!.afterState as ConnectionState) : preview.targetState}
              platformTransferScenario={active.journey.platformTransferScenario}
            />

            {heroFromBackend ? (
              <ConnectionRiskCard
                state={backendTrace!.afterState as ConnectionState}
                earliestEtaEpochMs={backendTrace!.riskMathBreakdown.earliestEtaEpochMs}
                expectedEtaEpochMs={backendTrace!.riskMathBreakdown.expectedEtaEpochMs}
                worstCaseEtaEpochMs={backendTrace!.riskMathBreakdown.worstCaseEtaEpochMs}
                connectingDepartureEpochMs={leg2.scheduledDepartureEpochMs}
                confidence={backendTrace!.riskMathBreakdown.confidence}
                requiredBufferMin={backendTrace!.riskMathBreakdown.requiredBufferMin}
                bufferBreakdown={bufferBreakdown}
                pessimisticEffectiveMargin={backendTrace!.riskMathBreakdown.pessimisticEffectiveMargin}
                source="Live AWS backend"
              />
            ) : (
              <ConnectionRiskCard
                state={preview.targetState}
                earliestEtaEpochMs={preview.band.earliestEta}
                expectedEtaEpochMs={preview.band.expectedEta}
                worstCaseEtaEpochMs={preview.band.worstCaseEta}
                connectingDepartureEpochMs={leg2.scheduledDepartureEpochMs}
                confidence={preview.band.confidence}
                minutesSincePing={active.ping.minutesSincePing}
                requiredBufferMin={preview.requiredBufferMin}
                bufferBreakdown={bufferBreakdown}
                pessimisticEffectiveMargin={preview.margins.pessimisticEffectiveMargin}
                source="Instant local preview"
              />
            )}

            {backendStatus === "loading" && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="skeleton-shimmer h-3 w-40 rounded" />
                Confirming with the live AWS backend…
              </div>
            )}
            {backendStatus === "unavailable" && (
              <p className="text-xs text-slate-600">
                Backend not configured — showing the local engine preview only. Set VITE_API_BASE_URL after `sam deploy`.
              </p>
            )}
            {backendStatus === "error" && (
              <p className="text-xs text-red-400">Couldn't reach the live backend — showing the local engine preview only.</p>
            )}

            <section className="rounded-xl border border-slate-700/60 bg-panel p-4">
              <h2 className="mb-0.5 text-sm font-semibold text-slate-200">Fog Chaos Simulator</h2>
              <p className="mb-3 text-xs text-slate-500">
                Each preset writes real simulated telemetry, fires a real EventBridge event, and evaluates against the
                live AWS backend — not a client-side mock.
              </p>
              <ChaosSimulator
                disabled={!isApiConfigured || backendStatus !== "ready"}
                loadingPreset={chaosLoading}
                onTrigger={handleChaos}
              />
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-700/60 bg-panel p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-200">Recovery options</h2>
              <RecoveryList primary={recovery.primary} aggressiveAlternate={recovery.aggressiveAlternate} />
            </section>

            <section className="rounded-xl border border-slate-700/60 bg-panel p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-200">Get notified</h2>
              <SubscribeForm journeyId={active.journey.journeyId} />
            </section>
          </aside>
        </div>
      </main>

      <ProofInspector open={inspectorOpen} onClose={() => setInspectorOpen(false)} traces={traces} />

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
  );
}
