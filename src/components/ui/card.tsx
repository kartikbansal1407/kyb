import * as React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  padded?: boolean;
}

export function Card({ children, padded = true, className = "", ...props }: CardProps) {
  return (
    <div
      className={[
        "rounded border border-slate-200 bg-white",
        padded ? "p-4" : "",
        className,
      ].join(" ").trim()}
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
}

export function CardHead({ title, desc, actions }: CardHeadProps) {
  return (
    <div className="flex items-start justify-between gap-3 mb-2">
      <div>
        <h2 className="section-title">{title}</h2>
        {desc && <p className="section-desc">{desc}</p>}
      </div>
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </div>
  );
}
