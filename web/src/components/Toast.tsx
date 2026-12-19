export interface ToastProps {
  message: string;
  tone?: "neutral" | "success";
}

export function Toast({ message, tone = "neutral" }: ToastProps) {
  return (
    <div
      className={`toast-enter fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-lg backdrop-blur ${
        tone === "success"
          ? "border-safe/40 bg-safe/10 text-emerald-300"
          : "border-slate-700/60 bg-elevated/95 text-slate-300"
      }`}
      role="status"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone === "success" ? "bg-safe" : "bg-frost"}`} />
      {message}
    </div>
  );
}
