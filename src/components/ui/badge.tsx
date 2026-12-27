"use client";

import * as React from "react";

export type BadgeVariant = "outline" | "primary" | "success" | "danger" | "warning" | "secondary";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}

const variantStyles: Record<BadgeVariant, string> = {
  outline: "badge-outline",
  primary: "badge-primary",
  success: "badge-success",
  danger: "badge-danger",
  warning: "badge-warning",
  secondary: "badge-secondary",
};

export function Badge({ variant = "outline", className = "", children, ...props }: BadgeProps) {
  return (
    <span
      className={["badge", variantStyles[variant], className].filter(Boolean).join(" ").trim()}
      {...props}
    >
      {children}
    </span>
  );
}
