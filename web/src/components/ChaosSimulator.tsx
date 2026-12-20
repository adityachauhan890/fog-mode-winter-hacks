import { CHAOS_PRESETS, type ChaosPresetName } from "@fogmode/engine";
import { usePointerLight } from "../lib/usePointerLight.js";

const PRESET_ORDER: ChaosPresetName[] = [
  "NORMAL_WINTER_HAZE",
  "GPS_BLACKOUT",
  "SUDDEN_FOG_CASCADE",
  "PLATFORM_SWAP_OSCILLATION_JITTER",
];

const PRESET_META: Record<ChaosPresetName, { label: string; subtitle: string }> = {
  NORMAL_WINTER_HAZE: { label: "Normal Haze", subtitle: "Mild delay, fresh signal" },
  GPS_BLACKOUT: { label: "GPS Blackout", subtitle: "95m stale, zero false alarm" },
  SUDDEN_FOG_CASCADE: { label: "Fog Cascade", subtitle: "Jumps to risk, one alert" },
  PLATFORM_SWAP_OSCILLATION_JITTER: { label: "Swap + Jitter ×3", subtitle: "Proves no duplicate spam" },
};

const PIPELINE_STEPS = ["Sending", "EventBridge", "Lambda", "DynamoDB"];

export interface ChaosSimulatorProps {
  disabled: boolean;
  loadingPreset: ChaosPresetName | null;
  onTrigger: (preset: ChaosPresetName) => void;
}

function PresetButton({
  preset,
  index,
  isLoading,
  disabled,
  onTrigger,
}: {
  preset: ChaosPresetName;
  index: number;
  isLoading: boolean;
  disabled: boolean;
  onTrigger: (preset: ChaosPresetName) => void;
}) {
  const meta = PRESET_META[preset];
  const { containerRef, lightRef } = usePointerLight<HTMLButtonElement>();

  return (
    <button
      ref={containerRef}
      type="button"
      disabled={disabled}
      onClick={() => onTrigger(preset)}
      className="group relative overflow-hidden rounded-lg border border-slate-700/60 bg-elevated p-3 text-left transition active:scale-[0.98] hover:border-frost/50 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span ref={lightRef} className="pointer-light" aria-hidden="true" />
      <div className="relative flex items-start gap-2.5">
        <span className="tnum mt-0.5 shrink-0 font-mono text-xs font-semibold text-frost/80">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-100">{meta.label}</div>
          <div className="mt-0.5 text-xs text-slate-500">{CHAOS_PRESETS[preset].description}</div>
          <div className="mt-1 text-[10px] font-medium text-slate-600">{meta.subtitle}</div>
        </div>
      </div>

      {isLoading && (
        <div className="relative mt-2.5 flex items-center gap-1.5 text-[10px] font-medium text-frost">
          {PIPELINE_STEPS.map((step, i) => (
            <span key={step} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-slate-600">→</span>}
              <span className="animate-pulse">{step}</span>
            </span>
          ))}
          <span className="relative ml-1 h-1 w-6 overflow-hidden rounded-full bg-slate-700/60">
            <span className="pipeline-dot absolute top-0 h-1 w-1.5 rounded-full bg-frost" />
          </span>
        </div>
      )}
    </button>
  );
}

export function ChaosSimulator({ disabled, loadingPreset, onTrigger }: ChaosSimulatorProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {PRESET_ORDER.map((preset, index) => (
        <PresetButton
          key={preset}
          preset={preset}
          index={index}
          isLoading={loadingPreset === preset}
          disabled={disabled || loadingPreset !== null}
          onTrigger={onTrigger}
        />
      ))}
    </div>
  );
}
