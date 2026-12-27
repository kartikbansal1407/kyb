"use client";

import * as React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  unit?: string;
  trailing?: React.ReactNode;
  className?: string;
}

export function Input({
  label,
  error,
  unit,
  trailing,
  className = "",
  id,
  ...props
}: InputProps) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className="field">
      {label && (
        <label htmlFor={inputId} className="label">
          {label}
        </label>
      )}
      <div className="relative w-full">
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={[
            "w-full rounded-lg border border-input-border bg-surface text-foreground text-sm",
            "placeholder:text-muted-foreground/70",
            "transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20",
            "disabled:bg-secondary disabled:opacity-70 disabled:cursor-not-allowed",
            "min-h-[40px] px-3 py-2",
            unit || trailing ? "pr-14" : "",
            error ? "border-danger focus:border-danger focus:ring-danger/20" : "",
            className,
          ]
            .filter(Boolean)
            .join(" ")
            .trim()}
          {...props}
        />
        {unit && (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
            {unit}
          </span>
        )}
        {trailing && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center">
            {trailing}
          </div>
        )}
      </div>
      {error && (
        <span id={errorId} role="alert" className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  className?: string;
}

export function Textarea({ label, error, className = "", id, ...props }: TextareaProps) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className="field">
      {label && (
        <label htmlFor={inputId} className="label">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        className={[
          "w-full rounded-lg border border-input-border bg-surface text-foreground text-sm",
          "placeholder:text-muted-foreground/70",
          "transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20",
          "disabled:bg-secondary disabled:opacity-70 disabled:cursor-not-allowed",
          "min-h-[80px] px-3 py-2",
          error ? "border-danger focus:border-danger focus:ring-danger/20" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")
          .trim()}
        {...props}
      />
      {error && (
        <span id={errorId} role="alert" className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  className?: string;
}

export function Select({ label, error, className = "", id, children, ...props }: SelectProps) {
  const autoId = React.useId();
  const selectId = id ?? autoId;
  const errorId = error ? `${selectId}-error` : undefined;

  return (
    <div className="field">
      {label && (
        <label htmlFor={selectId} className="label">
          {label}
        </label>
      )}
      <div className="relative w-full">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className={[
            "select-clean appearance-none w-full rounded-lg border border-input-border bg-surface text-foreground text-sm",
            "transition-colors focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20",
            "disabled:bg-secondary disabled:opacity-70 disabled:cursor-not-allowed",
            "pl-3 pr-9 py-2 min-h-[40px]",
            error ? "border-danger focus:border-danger focus:ring-danger/20" : "",
            className,
          ]
            .filter(Boolean)
            .join(" ")
            .trim()}
          {...props}
        >
          {children}
        </select>
        <svg
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
      {error && (
        <span id={errorId} role="alert" className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}
