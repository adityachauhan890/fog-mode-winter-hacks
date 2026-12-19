import { useEffect, useRef, useState, type FormEvent } from "react";
import { getSubscriptionStatus, isApiConfigured, subscribeEmail } from "../lib/api.js";

const POLL_INTERVAL_MS = 5_000;
const POLL_ATTEMPTS = 24; // ~2 minutes

export interface SubscribeFormProps {
  journeyId: string;
}

type Phase = "idle" | "pending" | "confirmed" | "error";

const PHASE_PILL: Record<Phase, { label: string; className: string }> = {
  idle: { label: "Not subscribed", className: "border-slate-700/60 text-slate-400" },
  pending: { label: "Pending confirmation", className: "border-watch/40 bg-watch/10 text-amber-400" },
  confirmed: { label: "Confirmed ✓", className: "border-safe/40 bg-safe/10 text-emerald-400" },
  error: { label: "Couldn't subscribe", className: "border-missed/40 bg-missed/10 text-red-400" },
};

export function SubscribeForm({ journeyId }: SubscribeFormProps) {
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [smsOpen, setSmsOpen] = useState(false);
  const pollRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearInterval(pollRef.current), []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isApiConfigured) {
      setPhase("error");
      return;
    }
    try {
      await subscribeEmail(journeyId, email);
      setPhase("pending");
      let attempts = 0;
      pollRef.current = window.setInterval(async () => {
        attempts += 1;
        const result = await getSubscriptionStatus(journeyId).catch(() => undefined);
        if (result?.status === "CONFIRMED") {
          setPhase("confirmed");
          window.clearInterval(pollRef.current);
        } else if (attempts >= POLL_ATTEMPTS) {
          window.clearInterval(pollRef.current);
        }
      }, POLL_INTERVAL_MS);
    } catch {
      setPhase("error");
    }
  }

  const pill = PHASE_PILL[phase];

  return (
    <div className="space-y-3">
      <form onSubmit={handleSubmit} className="space-y-2">
        <input
          type="email"
          required
          disabled={phase === "confirmed"}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full min-w-0 rounded-md border border-slate-700/60 bg-canvas/60 px-2.5 py-1.5 text-sm text-slate-200 placeholder:text-slate-600 focus:border-frost/60 focus:outline-none disabled:opacity-60"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={phase === "confirmed"}
            className="rounded-md border border-frost/40 bg-frost/10 px-3 py-1.5 text-sm font-medium text-frost transition hover:bg-frost/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Subscribe
          </button>
          <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${pill.className}`}>{pill.label}</span>
        </div>
      </form>

      {phase === "pending" && (
        <p className="text-xs text-amber-400">Check your email to confirm the subscription.</p>
      )}
      {phase === "error" && (
        <p className="text-xs text-red-400">
          {isApiConfigured ? "Couldn't subscribe — try again." : "Backend not configured (VITE_API_BASE_URL)."}
        </p>
      )}

      <div className="rounded-lg border border-slate-800">
        <button
          type="button"
          onClick={() => setSmsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-slate-400 hover:text-slate-200"
        >
          <span>SMS Preview (India DLT inactive)</span>
          <span className="text-slate-600">{smsOpen ? "▲" : "▼"}</span>
        </button>
        {smsOpen && (
          <div className="border-t border-slate-800 px-3 py-3">
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-dashed border-watch/50 bg-watch/10 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
              SIMULATED PREVIEW — NOT A REAL SMS
            </div>
            <div className="max-w-xs rounded-lg border border-slate-700/60 bg-canvas/60 p-3 font-mono text-[11px] text-slate-400">
              <div className="mb-1 text-slate-600">FOG-MODE → {email || "+91 •••• ••••••"}</div>
              <p className="text-slate-300">
                Fog Mode: Your connection at the junction is AT_RISK. Pessimistic margin −12 min. This is a simulated
                preview — Indian carrier SMS is not sent (DLT template registration + SMS sandbox not in scope).
                Real alerts are delivered via SNS email only.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
