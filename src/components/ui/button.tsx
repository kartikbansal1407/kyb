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
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={[
        variantStyles[variant],
        sizeStyles[size],
        icon && "btn-icon",
        loading && "opacity-70",
        className,
      ].filter(Boolean).join(" ").trim()}
      {...props}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <span className="sr-only">Working…</span>
      ) : (
        <>
          {icon && <span className="mr-1">{icon}</span>}
          {children}
        </>
      )}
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
