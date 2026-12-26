"use client";

import * as React from "react";

interface SectionProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export function Section({ children, className = "", ...props }: SectionProps) {
  return (
    <div className={["mt-6", className].filter(Boolean).join(" ").trim()} {...props}>
      {children}
    </div>
  );
}

interface SectionHeadProps {
  title: string;
  desc?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function SectionHead({ title, desc, actions, children, className = "" }: SectionHeadProps) {
  return (
    <div className={["flex flex-wrap items-center justify-between gap-3 mb-4", className].filter(Boolean).join(" ").trim()}>
      <div>
        <p className="text-[0.75rem] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
        {desc && <p className="mt-0.5 text-sm text-foreground">{desc}</p>}
        {children}
      </div>
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </div>
  );
}
