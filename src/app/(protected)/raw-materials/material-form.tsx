"use client";

import Decimal from "decimal.js";
import { useActionState } from "react";
import { createMaterial, updateMaterial } from "./actions";

type State = { error?: string; success?: string };
type Unit = "KG" | "METRE" | "PIECE";

export function MaterialForm({
  material
}: {
  material?: { id: string; name: string; unit: Unit; price?: Decimal | null };
}) {
  const [state, action, pending] = useActionState<State, FormData>(
    material ? updateMaterial : createMaterial,
    {}
  );

  return (
    <form action={action} className="grid max-w-lg gap-3">
      {material && <input type="hidden" name="id" value={material.id} />}
      <label className="grid gap-1 text-sm font-medium">
        Name
        <input
          name="name"
          defaultValue={material?.name ?? ""}
          required
          maxLength={200}
          className="rounded border border-slate-300 px-3 py-2 font-normal"
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Unit
        <select
          name="unit"
          defaultValue={material?.unit ?? "KG"}
          className="rounded border border-slate-300 px-3 py-2 font-normal"
        >
          <option value="KG">KG</option>
          <option value="METRE">METRE</option>
          <option value="PIECE">PIECE</option>
        </select>
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Default price (per unit)
        <input
          name="price"
          defaultValue={material?.price?.toFixed(2) ?? ""}
          inputMode="decimal"
          placeholder="0.00"
          className="rounded border border-slate-300 px-3 py-2 font-normal"
        />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Saving..." : material ? "Save raw material" : "Add raw material"}
        </button>
      </div>
    </form>
  );
}
