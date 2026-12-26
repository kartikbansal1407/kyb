"use client";

import * as React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  unit?: string;
  className?: string;
}

export function Input({ label, error, unit, className = "", ...props }: InputProps) {
  return (
    <div className="field">
      {label && <label className="label">{label}</label>}
      <div className="input-wrapper relative">
        <input
          className={["rounded-lg border input-border bg-surface text-foreground text-sm transition-colors focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary min-h-[40px] px-3 py-2", error ? "border-danger focus:border-danger focus:ring-danger" : "", className].filter(Boolean).join(" ").trim()}
          {...props}
        />
        {unit && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>}
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  className?: string;
}

export function Textarea({ label, error, className = "", ...props }: TextareaProps) {
  return (
    <div className="field">
      {label && <label className="label">{label}</label>}
      <textarea
        className={["rounded-lg border input-border bg-surface text-foreground text-sm transition-colors focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary min-h-[40px] px-3 py-2", error ? "border-danger focus:border-danger focus:ring-danger" : "", className].filter(Boolean).join(" ").trim()}
        {...props}
      />
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  className?: string;
}

export function Select({ label, error, className = "", ...props }: SelectProps) {
  return (
    <div className="field">
      {label && <label className="label">{label}</label>}
      <div className="relative">
        <select
          className={[
            "appearance-none w-full rounded-lg border input-border bg-surface text-foreground text-sm",
            "transition-colors focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary",
            "px-3 py-2 min-h-[40px]",
            "bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20fill%3D%27none%27%20viewBox%3D%270%200%2024%2024%27%3E%3Cpath%20stroke%3D%27%2364748b%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%20stroke-width%3D%271.5%27%20d%3D%27M19%209l-7%207-7-7%27%2F%3E%3C%2Fsvg%3E')]",
            "bg-no-repeat bg-right-2.5 bg-center bg-[size:1rem]",
            error ? "border-danger focus:border-danger focus:ring-danger" : "border-input-border",
            className,
          ].filter(Boolean).join(" ").trim()}
          {...props}
        />
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
