import { useState } from "react";

export interface CopyButtonProps {
  value: string;
  label?: string;
}

export function CopyButton({ value, label = "Copy" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard permissions can be denied; fail quietly, nothing to recover
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded border border-slate-700/60 bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-medium text-slate-400 transition hover:border-frost/50 hover:text-frost"
    >
      {copied ? (
        <>
          <svg viewBox="0 0 16 16" className="h-3 w-3 text-safe" fill="none">
            <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Copied
        </>
      ) : (
        <>
          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none">
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.3" stroke="currentColor" strokeWidth="1.3" />
            <path d="M3 10.5V3.8A1.3 1.3 0 0 1 4.3 2.5h6.7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
          {label}
        </>
      )}
    </button>
  );
}
