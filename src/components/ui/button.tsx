"use client";

import * as React from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: "bg-blue-900 text-white border-blue-900 hover:bg-blue-800",
  secondary: "bg-white text-slate-800 border-slate-300 hover:bg-slate-50",
  danger: "bg-white text-red-700 border-red-700 hover:bg-red-50",
  ghost: "bg-transparent text-slate-600 hover:bg-slate-100",
};

export function Button({
  children,
  variant = "primary",
  loading = false,
  disabled = false,
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center gap-2 rounded border px-4 py-2 text-sm font-medium min-h-[40px] transition-colors",
        variantStyles[variant],
        className,
      ].join(" ")}
      {...props}
    >
      {loading ? <span className="sr-only">Working…</span> : children}
    </button>
  );
}

export function PrimaryButton(props: ButtonProps) {
  return <Button variant="primary" {...props} />;
}
export function SecondaryButton(props: ButtonProps) {
  return <Button variant="secondary" {...props} />;
}
export function DangerButton(props: ButtonProps) {
  return <Button variant="danger" {...props} />;
}
