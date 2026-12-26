"use client";

import { useActionState } from "react";
import { updateBusinessDetails } from "./actions";

type State = { error?: string; success?: string };

export function BusinessForm({
  initial
}: {
  initial: {
    businessName: string;
    address: string;
    gstin: string;
    state: string;
    invoicePrefix: string;
  };
}) {
  const [state, action, pending] = useActionState<State, FormData>(updateBusinessDetails, {});

  return (
    <form action={action} className="grid max-w-2xl gap-3">
      <label className="grid gap-1 text-sm font-medium">
        Business name
        <input name="businessName" defaultValue={initial.businessName} required maxLength={200} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Address
        <textarea name="address" defaultValue={initial.address} rows={3} maxLength={1000} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-medium">
          GSTIN (optional)
          <input name="gstin" defaultValue={initial.gstin} maxLength={20} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          State
          <input name="state" defaultValue={initial.state} required maxLength={100} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-medium">
        Invoice prefix
        <input name="invoicePrefix" defaultValue={initial.invoicePrefix} required maxLength={20} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : "Save business details"}
        </button>
      </div>
    </form>
  );
}
