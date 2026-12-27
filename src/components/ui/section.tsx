"use client";

import * as React from "react";

interface SectionProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  className?: string;
}

export function Section({ children, className = "", ...props }: SectionProps) {
  return (
    <section className={["section", className].filter(Boolean).join(" ").trim()} {...props}>
      {children}
    </section>
  );
}

interface SectionHeadProps {
  title: string;
  desc?: string;
  kicker?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function SectionHead({ title, desc, kicker, actions, children, className = "" }: SectionHeadProps) {
  const rightContent = actions ?? children;
  return (
    <header
      className={[
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")
        .trim()}
    >
      <div className="min-w-0">
        {kicker && (
          <p className="text-[0.7rem] font-bold uppercase tracking-widest text-muted-foreground mb-1">
            {kicker}
          </p>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {desc && <p className="mt-1 text-sm text-muted-foreground">{desc}</p>}
      </div>
      {rightContent && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{rightContent}</div>
      )}
    </header>
  );
}
