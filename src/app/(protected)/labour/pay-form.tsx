"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { useFormDraft } from "@/lib/use-form-draft";
import { payLabour } from "./actions";

type State = { error?: string; success?: string };

export function PayForm({
  workerId,
  periodStart,
  periodEnd,
  due
}: {
  workerId: string;
  periodStart: string;
  periodEnd: string;
  due: string;
}) {
  const [state, action, pending] = useActionState<State, FormData>(payLabour, {});
  const [amount, setAmount] = useState(due === "0.00" ? "" : due);
  const draftKey = `labour-${workerId}-${periodStart}`;
  const { pendingDraft, restore, discard, clearDraft } = useFormDraft(
    draftKey,
    { amount },
    (restored) => setAmount(restored.amount)
  );

  useEffect(() => {
    if (state.success) clearDraft();
  }, [state.success, clearDraft]);

  const settled = due === "0.00" || due.startsWith("-");
  const payload = { workerId, periodStart, periodEnd, amount: amount.trim() };

  return (
    <form action={action} className="grid max-w-md gap-3">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      {pendingDraft && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium">An unsaved draft was found.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={restore} className="rounded bg-amber-600 px-3 py-1 text-white">Restore unsaved draft</button>
            <button type="button" onClick={discard} className="rounded border border-slate-300 px-3 py-1">Discard</button>
          </div>
        </div>
      )}
      <label className="grid gap-1 text-sm font-medium">
        Amount to pay
        <input
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          inputMode="decimal"
          placeholder="0.00"
          disabled={settled}
          className="rounded border border-slate-300 px-3 py-2 font-normal disabled:bg-slate-100"
        />
      </label>
      <p className="text-xs text-muted-foreground">Partial payments are allowed. The amount cannot be more than the due.</p>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={pending || settled || Boolean(state.success)}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Saving..." : "Save labour payment"}
        </button>
        {settled && <span className="text-sm text-muted-foreground">Mark as paid is disabled because the due is not above zero.</span>}
      </div>
    </form>
  );
}
