"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import { useFormDraft } from "@/lib/use-form-draft";
import { createAdjustment } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";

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
    <form action={action} className="grid max-w-2xl gap-4">
      {pendingDraft && (
        <div className="rounded-lg border border-warning-border bg-warning-light p-3.5 text-sm">
          <p className="font-semibold text-warning">An unsaved draft was found.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="primary" size="sm" onClick={restore}>
              Restore unsaved draft
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={discard}>
              Discard
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Date"
          type="date"
          name="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
        />
        <Select
          label="Reason"
          name="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value as Reason)}
        >
          <option value="OPENING">Opening</option>
          <option value="PHYSICAL_COUNT">Physical count</option>
          <option value="DAMAGE">Damage</option>
          <option value="OTHER">Other</option>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select
          label="Stock type"
          name="targetType"
          value={targetType}
          onChange={(event) => switchTargetType(event.target.value as TargetType)}
        >
          <option value="material">Raw material</option>
          <option value="product">Product</option>
        </Select>
        <Select
          label="Item"
          name="targetId"
          value={targetId}
          onChange={(event) => setTargetId(event.target.value)}
          required
        >
          {targets.length === 0 && <option value="">No active items</option>}
          {targets.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </Select>
      </div>

      {productOpening && (
        <p className="rounded-lg border border-warning-border bg-warning-light p-3 text-sm text-warning">
          Product opening stock and its cost are entered in Costing → Opening stock cost.
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Change (+ add / - remove)"
          name="change"
          value={change}
          onChange={(event) => setChange(event.target.value)}
          inputMode="decimal"
          placeholder="e.g. 10 or -2.5"
          required
        />
        {needsUnitRate ? (
          <Input
            label="Unit rate (required for OPENING)"
            name="unitRate"
            value={unitRate}
            onChange={(event) => setUnitRate(event.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            required
          />
        ) : (
          <input type="hidden" name="unitRate" value="" />
        )}
      </div>

      <Textarea
        label="Note (optional)"
        name="note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={500}
        rows={2}
      />

      {state.error && (
        <p role="alert" className="rounded-lg border border-danger-border bg-danger-light px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="rounded-lg border border-success-border bg-success-light px-3 py-2 text-sm text-success">
          {state.success}
        </p>
      )}

      <div>
        <Button type="submit" variant="primary" loading={pending}>
          {pending ? "Saving…" : "Save adjustment"}
        </Button>
      </div>
    </form>
  );
}
