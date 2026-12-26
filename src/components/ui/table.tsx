"use client";

import * as React from "react";

interface DataTableProps extends React.HTMLAttributes<HTMLTableElement> {
  children: React.ReactNode;
  className?: string;
  striped?: boolean;
}

export function DataTable({ children, className = "", striped = true, ...props }: DataTableProps) {
  return (
    <table
      className={[
        "w-full border-collapse text-sm",
        striped ? "" : "divide-y divide-border",
        className,
      ].filter(Boolean).join(" ").trim()}
      {...props}
    >
      {children}
    </table>
  );
}

interface DataTheadProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  children: React.ReactNode;
}

export function DataThead({ children, ...props }: DataTheadProps) {
  return (
    <thead className="border-b border-border bg-secondary" {...props}>
      {children}
    </thead>
  );
}

interface DataThProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  children: React.ReactNode;
  className?: string;
}

export function DataTh({ children, className = "", ...props }: DataThProps) {
  return (
    <th
      className={[
        "text-[0.75rem] font-bold uppercase tracking-wider text-muted-foreground",
        "px-4 py-3 text-left border-b border-border",
        "sticky top-0 z-10 bg-secondary",
        className,
      ].filter(Boolean).join(" ").trim()}
      {...props}
    >
      {children}
    </th>
  );
}

interface DataTrProps extends React.HTMLAttributes<HTMLTableRowElement> {
  children: React.ReactNode;
  className?: string;
}

export function DataTr({ children, className = "", ...props }: DataTrProps) {
  return (
    <tr
      className={["border-b border-border last:border-0 hover:bg-secondary transition-colors", className].filter(Boolean).join(" ").trim()}
      {...props}
    >
      {children}
    </tr>
  );
}

interface DataTdProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  children: React.ReactNode;
  className?: string;
  numeric?: boolean;
}

export function DataTd({ children, className = "", numeric = false, ...props }: DataTdProps) {
  return (
    <td
      className={[
        "px-4 py-3 vertical-align-middle",
        numeric ? "text-right font-mono text-[0.875rem]" : "",
        className,
      ].filter(Boolean).join(" ").trim()}
      {...props}
    >
      {children}
    </td>
  );
}

interface DataTbodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  children: React.ReactNode;
}

export function DataTbody({ children, ...props }: DataTbodyProps) {
  return <tbody {...props}>{children}</tbody>;
}
