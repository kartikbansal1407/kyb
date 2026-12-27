"use client";

import * as React from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "default" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary: "btn-base btn-primary",
  secondary: "btn-base btn-secondary",
  danger: "btn-base btn-danger",
  ghost: "btn-base btn-ghost",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "btn-sm",
  default: "",
  lg: "btn-lg",
};

export function Button({
  children,
  variant = "primary",
  size = "default",
  loading = false,
  disabled = false,
  className = "",
  icon,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={[
        variantStyles[variant],
        sizeStyles[size],
        icon && !children ? "btn-icon" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")
        .trim()}
      {...props}
      aria-busy={loading || undefined}
    >
      {loading && (
        <svg
          className="h-4 w-4 animate-spin shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
          <path className="opacity-85" fill="currentColor" d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z" />
        </svg>
      )}
      {!loading && icon && <span className="shrink-0">{icon}</span>}
      {children}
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
export function GhostButton(props: ButtonProps) {
  return <Button variant="ghost" {...props} />;
}
