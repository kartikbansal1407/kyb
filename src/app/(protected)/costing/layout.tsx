"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const COSTING_TABS = [
  { href: "/costing", label: "Product cost" },
  { href: "/costing/batches", label: "Batch costs" },
  { href: "/costing/production-cost", label: "Production cost" },
  { href: "/costing/opening-stock", label: "Opening stock cost" },
];

export default function CostingLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="space-y-6">
      <nav
        aria-label="Costing sections"
        className="print-hidden flex items-center gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface p-1.5"
      >
        {COSTING_TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={[
                "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-primary-light text-primary border border-primary-border"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground border border-transparent",
              ].join(" ")}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </div>
  );
}
