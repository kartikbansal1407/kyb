"use client";

import * as React from "react";
import { TopBar } from "@/components/layout/topbar";
import { Sidebar } from "@/components/layout/sidebar";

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

interface AppShellProps {
  children: React.ReactNode;
  businessName: string;
  status: "ok" | "warn" | "error";
  statusLabel: string;
}

export function AppShell({ children, businessName, status, statusLabel }: AppShellProps) {
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <>
      <TopBar
        businessName={businessName}
        status={status}
        statusLabel={statusLabel}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />
      <Sidebar items={MAIN_MENU} collapsed={collapsed} />
      <main className="pl-64 sm:pl-64 pt-20 pb-24 max-w-[1280px] mx-auto px-6 sm:px-8">
        {children}
      </main>
    </>
  );
}
