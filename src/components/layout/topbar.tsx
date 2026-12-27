"use client";

import * as React from "react";
import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { ThemeToggle } from "./theme-toggle";

interface TopBarProps {
  businessName: string;
  status: "ok" | "warn" | "error";
  statusLabel: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onOpenMobile: () => void;
}

const STATUS_DOT: Record<"ok" | "warn" | "error", string> = {
  ok: "bg-success",
  warn: "bg-warning",
  error: "bg-danger",
};

const STATUS_BADGE: Record<"ok" | "warn" | "error", string> = {
  ok: "border-border text-foreground hover:bg-secondary",
  warn: "border-warning-border bg-warning-light text-warning hover:opacity-90",
  error: "border-danger-border bg-danger-light text-danger hover:opacity-90",
};

export function TopBar({
  businessName,
  status,
  statusLabel,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onOpenMobile,
}: TopBarProps) {
  return (
    <header className="print-hidden sticky top-0 z-30 h-14 border-b border-border bg-surface/95 backdrop-blur-sm">
      <div className="flex h-full items-center justify-between gap-3 px-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobile}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-sidebar"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground hover:bg-secondary transition-colors lg:hidden"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="hidden lg:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              {collapsed ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
              )}
            </svg>
          </button>

          <Link href="/dashboard" className="flex min-w-0 items-center gap-2 lg:hidden">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
              K
            </span>
            <span className="truncate text-sm font-semibold text-foreground">{businessName}</span>
          </Link>

          <span className="hidden lg:inline-block truncate text-sm font-semibold text-foreground">
            {businessName}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/settings#backups"
            title={`Backup status: ${statusLabel}. View details in Settings.`}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${STATUS_BADGE[status]}`}
          >
            <span className={`inline-block h-2 w-2 rounded-full ${STATUS_DOT[status]}`} aria-hidden="true" />
            <span className="hidden sm:inline">{statusLabel}</span>
            <span className="sm:hidden">{status === "ok" ? "Safe" : status === "warn" ? "Warning" : "Unsafe"}</span>
          </Link>

          <ThemeToggle />

          <form action={logoutAction}>
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-secondary-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span className="hidden sm:inline">Log out</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
