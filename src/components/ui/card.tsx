"use client";

import * as React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  padded?: boolean;
  elevated?: boolean;
  className?: string;
}

export function Card({ children, padded = true, elevated = false, className = "", ...props }: CardProps) {
  return (
    <div
      className={[
        "min-w-0 rounded-xl border border-border bg-surface",
        elevated ? "shadow-sm" : "",
        padded ? "p-5 sm:p-6" : "p-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")
        .trim()}
      {...props}
    >
      {children}
    </div>
  );
}

interface CardHeadProps {
  title: string;
  desc?: string;
  actions?: React.ReactNode;
  className?: string;
}

export function CardHead({ title, desc, actions, className = "" }: CardHeadProps) {
  return (
    <div className={["flex flex-wrap items-start justify-between gap-3 mb-4", className].filter(Boolean).join(" ").trim()}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  change?: { value: string; positive?: boolean; neutral?: boolean };
  children?: React.ReactNode;
  className?: string;
}

export function StatCard({ label, value, change, children, className = "" }: StatCardProps) {
  return (
    <div
      className={[
        "min-w-0 rounded-xl border border-border bg-surface p-5 shadow-sm",
        className,
      ]
        .filter(Boolean)
        .join(" ")
        .trim()}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-2xl font-bold text-foreground font-mono tabular truncate">{value}</p>
      {(children || change) && (
        <div
          className={`mt-2.5 text-xs font-semibold ${
            change
              ? change.neutral
                ? "text-muted-foreground"
                : change.positive
                  ? "text-success"
                  : "text-danger"
              : "text-muted-foreground"
          }`}
        >
          {children ?? change?.value}
        </div>
      )}
    </div>
  );
}
