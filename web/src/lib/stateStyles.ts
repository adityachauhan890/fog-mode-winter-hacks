import type { ConnectionState } from "@fogmode/engine";

export const STATE_LABEL: Record<ConnectionState, string> = {
  SAFE: "Safe",
  WATCH: "Watch",
  AT_RISK: "At risk",
  MISSED: "Missed",
};

export const STATE_HEX: Record<ConnectionState, string> = {
  SAFE: "#10b981",
  WATCH: "#f59e0b",
  AT_RISK: "#f97316",
  MISSED: "#ef4444",
};

export const STATE_BADGE_CLASS: Record<ConnectionState, string> = {
  SAFE: "bg-safe/15 text-emerald-400 border-safe/40",
  WATCH: "bg-watch/15 text-amber-400 border-watch/40",
  AT_RISK: "bg-at-risk/15 text-orange-400 border-at-risk/40",
  MISSED: "bg-missed/15 text-red-400 border-missed/40",
};

export const STATE_DOT_CLASS: Record<ConnectionState, string> = {
  SAFE: "bg-safe",
  WATCH: "bg-watch",
  AT_RISK: "bg-at-risk",
  MISSED: "bg-missed",
};
