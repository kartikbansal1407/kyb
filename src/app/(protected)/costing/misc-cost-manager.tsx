"use client";

import { useActionState } from "react";
import { addMiscCost, deleteMiscCost, setMiscCostActive, updateMiscCost } from "./actions";

type State = { error?: string; success?: string };

function MiscCostRow({
  id,
  name,
  amountPerPiece,
  isActive
}: {
  id: string;
  name: string;
  amountPerPiece: string;
  isActive: boolean;
}) {
  const [updateState, updateAction, updating] = useActionState<State, FormData>(updateMiscCost, {});
  const [toggleState, toggleAction, toggling] = useActionState<State, FormData>(setMiscCostActive, {});
  const [deleteState, deleteAction, deleting] = useActionState<State, FormData>(deleteMiscCost, {});
  const error = updateState.error ?? toggleState.error ?? deleteState.error;

  return (
    <tr className="border-b border-slate-100">
      <td className="py-2 pr-2">
        <form action={updateAction} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={id} />
          <input name="name" defaultValue={name} required maxLength={200} className="w-48 rounded border border-slate-300 px-2 py-1" />
          <input name="amountPerPiece" defaultValue={amountPerPiece} required inputMode="decimal" className="w-28 rounded border border-slate-300 px-2 py-1" />
          <button type="submit" disabled={updating} className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50">Save</button>
        </form>
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      </td>
      <td className="py-2 pr-2">{isActive ? "Active" : "Inactive"}</td>
      <td className="py-2">
        <div className="flex flex-wrap items-center gap-2">
          <form action={toggleAction}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="active" value={isActive ? "false" : "true"} />
            <button type="submit" disabled={toggling} className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50">
              {isActive ? "Deactivate" : "Reactivate"}
            </button>
          </form>
          <form
            action={deleteAction}
            onSubmit={(event) => {
              if (!window.confirm("Delete this misc cost?")) event.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={id} />
            <button type="submit" disabled={deleting} className="rounded border border-red-300 px-2 py-1 text-xs text-red-700 disabled:opacity-50">Delete</button>
          </form>
        </div>
      </td>
    </tr>
  );
}

export function MiscCostManager({
  productId,
  rows
}: {
  productId: string;
  rows: Array<{ id: string; name: string; amountPerPiece: string; isActive: boolean }>;
}) {
  const [state, action, pending] = useActionState<State, FormData>(addMiscCost, {});

  return (
    <div className="grid gap-4">
      <form action={action} className="flex flex-wrap items-end gap-3 rounded border border-border bg-surface p-3">
        <input type="hidden" name="productId" value={productId} />
        <label className="grid gap-1 text-sm font-medium">
          Misc cost name
          <input name="name" required maxLength={200} placeholder="e.g. packaging" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Amount per piece
          <input name="amountPerPiece" required inputMode="decimal" placeholder="0.00" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Adding..." : "Add misc cost"}
        </button>
      </form>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-secondary text-secondary-foreground">
            <tr>
              <th className="py-2 pr-2">Name and amount per piece</th>
              <th className="py-2 pr-2">Status</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={3} className="py-3 text-muted-foreground">No misc costs yet.</td></tr>
            ) : rows.map((row) => <MiscCostRow key={row.id} {...row} />)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
