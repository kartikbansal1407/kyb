"use client";

import * as React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  unit?: string;
}

export function Input({ label, error, unit, className = "", ...props }: InputProps) {
  return (
    <div className="field">
      {label && <label className="label">{label}</label>}
      <div className="input-wrapper">
        <input
          className={["rounded border px-3 py-2 text-sm font-normal transition-colors", className].join(" ")}
          {...props}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, className = "", ...props }: TextareaProps) {
  return (
    <div className="field">
      {label && <label className="label">{label}</label>}
      <textarea
        className={["rounded border px-3 py-2 text-sm font-normal transition-colors", className].join(" ")}
        {...props}
      />
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export function Select({ label, error, className = "", ...props }: SelectProps) {
  return (
    <div className="field">
      {label && <label className="label">{label}</label>}
      <select
        className={["rounded border px-3 py-2 text-sm font-normal transition-colors", className].join(" ")}
        {...props}
      />
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}
