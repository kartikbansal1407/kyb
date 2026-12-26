"use client";

import * as React from "react";
import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { Sidebar } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const MAIN_MENU = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/products", label: "Products" },
  { href: "/production", label: "Production" },
  { href: "/purchases", label: "Purchases" },
  { href: "/sales", label: "Sales" },
  { href: "/payments", label: "Payments" },
  { href: "/parties", label: "Parties" },
  { href: "/labour", label: "Labour" },
  { href: "/adjustments", label: "Stock adjustment" },
  { href: "/reports", label: "Reports" },
];

const ACCOUNT_MENU = [
  { href: "/costing", label: "Costing" },
  { href: "/raw-materials", label: "Raw materials" },
  { href: "/settings", label: "Settings" },
];

interface TopBarProps {
  businessName: string;
  status: "ok" | "warn" | "error";
  statusLabel: string;
  collapsed: boolean;
  setCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  mobileOpen: boolean;
  setMobileOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const STATUS_COLORS: Record<string, string> = {
  ok: "bg-success",
  warn: "bg-warning",
  error: "bg-danger",
};

export function TopBar({ businessName, status, statusLabel, collapsed, setCollapsed, mobileOpen, setMobileOpen }: TopBarProps) {
  return (
    <header className="print-hidden fixed top-0 left-0 right-0 z-40 border-b border-border bg-surface">
      <div className="flex items-center justify-between h-14 px-3 sm:px-6">
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary sm:hidden"
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {collapsed ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 12H4" />
              )}
            </svg>
          </button>
          <button onClick={() => setMobileOpen(true)} className="hidden sm:flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" /></svg>
            <span>Menu</span>
          </button>
          <Link className="hidden sm:flex items-center gap-2" href="/dashboard">
            <span className="font-bold text-primary text-lg tracking-tight">KYB</span>
          </Link>
          <span className="hidden sm:block text-sm font-medium text-foreground">{businessName}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-secondary" title={statusLabel} aria-label={statusLabel}>
            <span className={`inline-block w-2.5 h-2.5 rounded-full ${STATUS_COLORS[status]}`} aria-hidden="true" />
            <span>{statusLabel}</span>
          </button>
          <details className="relative shrink-0">
            <summary className="inline-flex items-center gap-2 cursor-pointer list-none rounded border border-border px-3 py-1.5 text-sm font-medium hover:bg-secondary" role="button">
              <span className="sr-only">Account menu</span>
              <span className="hidden sm:inline">Account</span>
              <svg className="w-4 h-4 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" /></svg>
            </summary>
              <div className="absolute right-0 z-50 mt-2 grid w-48 gap-1 rounded border border-border bg-surface p-1 text-sm shadow-lg">
              {ACCOUNT_MENU.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded px-3 py-1.5 hover:bg-secondary block"
                  onClick={() => (document.querySelector("details[open]") as HTMLDetailsElement | null)?.removeAttribute("open")}
                >
                  {item.label}
                </Link>
              ))}
              <form action={logoutAction} className="border-t border-border pt-1 mt-1">
                <button type="submit" className="w-full rounded px-3 py-1.5 text-left hover:bg-secondary text-sm font-medium">
                  Logout
                </button>
              </form>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
