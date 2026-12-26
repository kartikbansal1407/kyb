"use client";

import * as React from "react";

export function MobileMenu({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className="inline-flex items-center gap-2 rounded border border-slate-300 px-3 py-2 text-sm font-medium"
      aria-expanded={open}
      aria-controls="main-menu"
    >
      <span className="sr-only">Menu</span>
      {open ? "Close" : "Menu"}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {open ? (
          <>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </>
        ) : (
          <>
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </>
        )}
      </svg>
    </button>
  );
}

export function DataSafetyLight({ status }: { status: "ok" | "warn" | "error" }) {
  const colors: Record<string, string> = {
    ok: "bg-green-700",
    warn: "bg-amber-600",
    error: "bg-red-700",
  };
  const labels: Record<string, string> = {
    ok: "Data safe",
    warn: "Backup warning",
    error: "Data unsafe",
  };
  return (
    <button
      className="inline-flex items-center gap-1 rounded border border-slate-300 px-3 py-1.5 text-xs font-medium"
      title={labels[status]}
      aria-label={labels[status]}
    >
      <span className={`inline-block w-2 h-2 rounded-full ${colors[status]}`} aria-hidden="true" />
      {labels[status]}
    </button>
  );
}
