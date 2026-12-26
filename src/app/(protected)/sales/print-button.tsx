"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print-hidden rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium"
    >
      Print invoice
    </button>
  );
}
