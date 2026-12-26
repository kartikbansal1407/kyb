"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { useFormDraft } from "@/lib/use-form-draft";
import { createAdjustment } from "./actions";

type State = { error?: string; success?: string };
type TargetType = "material" | "product";
type Reason = "OPENING" | "PHYSICAL_COUNT" | "DAMAGE" | "OTHER";

export function AdjustmentForm({
  materials,
  products,
  today
}: {
  materials: Array<{ id: string; name: string; unit: string }>;
  products: Array<{ id: string; name: string }>;
  today: string;
}) {
  const [state, action, pending] = useActionState<State, FormData>(createAdjustment, {});
  const [date, setDate] = useState(today);
  const [targetType, setTargetType] = useState<TargetType>("material");
  const [reason, setReason] = useState<Reason>("OPENING");
  const [targetId, setTargetId] = useState(materials[0]?.id ?? products[0]?.id ?? "");
  const [change, setChange] = useState("");
  const [unitRate, setUnitRate] = useState("");
  const [note, setNote] = useState("");

  const snapshot = { date, targetType, reason, targetId, change, unitRate, note };
  const { pendingDraft, restore, discard, clearDraft } = useFormDraft(
    "adjustment-new",
    snapshot,
    (restored) => {
      setDate(restored.date);
      setTargetType(restored.targetType);
      setReason(restored.reason);
      setTargetId(restored.targetId);
      setChange(restored.change);
      setUnitRate(restored.unitRate);
      setNote(restored.note);
    }
  );

  useEffect(() => {
    if (state.success) clearDraft();
  }, [state.success, clearDraft]);

  const needsUnitRate = targetType === "material" && reason === "OPENING";
  const productOpening = targetType === "product" && reason === "OPENING";
  const targets = targetType === "material" ? materials : products;

  function switchTargetType(next: TargetType) {
    setTargetType(next);
    const nextTargets = next === "material" ? materials : products;
    setTargetId(nextTargets[0]?.id ?? "");
  }

  return (
    <form action={action} className="grid max-w-2xl gap-3">
      {pendingDraft && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium">An unsaved draft was found.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={restore} className="rounded bg-amber-600 px-3 py-1 text-white">Restore unsaved draft</button>
            <button type="button" onClick={discard} className="rounded border border-slate-300 px-3 py-1">Discard</button>
          </div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Date
          <input type="date" name="date" value={date} onChange={(event) => setDate(event.target.value)} required className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Reason
          <select name="reason" value={reason} onChange={(event) => setReason(event.target.value as Reason)} className="rounded border border-slate-300 px-3 py-2 font-normal">
            <option value="OPENING">Opening</option>
            <option value="PHYSICAL_COUNT">Physical count</option>
            <option value="DAMAGE">Damage</option>
            <option value="OTHER">Other</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Stock type
          <select name="targetType" value={targetType} onChange={(event) => switchTargetType(event.target.value as TargetType)} className="rounded border border-slate-300 px-3 py-2 font-normal">
            <option value="material">Raw material</option>
            <option value="product">Product</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Item
          <select name="targetId" value={targetId} onChange={(event) => setTargetId(event.target.value)} required className="rounded border border-slate-300 px-3 py-2 font-normal">
            {targets.length === 0 && <option value="">No active items</option>}
            {targets.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
      </div>
      {productOpening && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          Product opening stock and its cost are entered in Costing → Opening stock cost.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Change (+ add / - remove)
          <input name="change" value={change} onChange={(event) => setChange(event.target.value)} inputMode="decimal" placeholder="e.g. 10 or -2.5" required className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        {needsUnitRate ? (
          <label className="grid gap-1 text-sm font-medium">
            Unit rate (required for OPENING)
            <input name="unitRate" value={unitRate} onChange={(event) => setUnitRate(event.target.value)} inputMode="decimal" required className="rounded border border-slate-300 px-3 py-2 font-normal" />
          </label>
        ) : (
          <input type="hidden" name="unitRate" value="" />
        )}
      </div>
      <label className="grid gap-1 text-sm font-medium">
        Note (optional)
        <textarea name="note" value={note} onChange={(event) => setNote(event.target.value)} rows={2} maxLength={500} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending || productOpening} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : "Save adjustment"}
        </button>
      </div>
    </form>
  );
}
