import { useAnimatedNumber } from "../lib/useAnimatedNumber.js";

export interface ConfidenceGaugeProps {
  confidence: number;
  size?: number;
}

const STROKE = 6;

export function ConfidenceGauge({ confidence, size = 56 }: ConfidenceGaugeProps) {
  const radius = (size - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, confidence));
  const offset = circumference * (1 - pct);
  const color = pct >= 0.7 ? "var(--color-safe)" : pct >= 0.4 ? "var(--color-watch)" : "var(--color-at-risk)";
  const animatedPct = useAnimatedNumber(pct * 100);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.15)"
          strokeWidth={STROKE}
        />
        <circle
          className="gauge-arc"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="tnum text-xs font-semibold text-slate-200">{Math.round(animatedPct)}%</span>
      </div>
    </div>
  );
}
