"use client";

import { useActionState, useState } from "react";
import { saveRecipe } from "./actions";

type State = { error?: string; success?: string };

interface MaterialOption {
  id: string;
  name: string;
  unit: string;
}

interface RecipeLine {
  key: string;
  materialId: string;
  qtyPerPiece: string;
  wastagePercent: string;
}

let keyCounter = 0;
function nextKey(): string {
  keyCounter += 1;
  return `recipe-line-${keyCounter}`;
}

export function RecipeForm({
  productId,
  materials,
  initial
}: {
  productId: string;
  materials: MaterialOption[];
  initial: Array<{ materialId: string; qtyPerPiece: string; wastagePercent: string }>;
}) {
  const [state, action, pending] = useActionState<State, FormData>(saveRecipe, {});
  const [lines, setLines] = useState<RecipeLine[]>(() =>
    initial.length > 0
      ? initial.map((line) => ({ key: nextKey(), ...line }))
      : []
  );

  function updateLine(key: string, patch: Partial<RecipeLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setLines((current) => [...current, {
      key: nextKey(),
      materialId: "",
      qtyPerPiece: "",
      wastagePercent: "0"
    }]);
  }

  const payload = {
    id: productId,
    recipe: lines.map(({ materialId, qtyPerPiece, wastagePercent }) => ({
      materialId,
      qtyPerPiece: qtyPerPiece.trim(),
      wastagePercent: wastagePercent.trim() || "0"
    }))
  };

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <p className="text-sm text-slate-600">
        Recipe quantities are for one finished piece. Production calculates material use automatically. Costs stay in Costing.
      </p>
      {lines.length === 0 ? (
        <p className="rounded border border-dashed border-slate-300 p-3 text-sm text-slate-600">
          No recipe yet. Add every raw material this product needs.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="py-2 pr-2">Raw material</th>
                <th className="py-2 pr-2">Quantity per piece</th>
                <th className="py-2 pr-2">Wastage %</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.key} className="border-b border-slate-100">
                  <td className="py-2 pr-2">
                    <select value={line.materialId} onChange={(event) => updateLine(line.key, { materialId: event.target.value })} required className="w-56 rounded border border-slate-300 px-2 py-1">
                      <option value="">Select material</option>
                      {materials.map((material) => (
                        <option key={material.id} value={material.id}>{material.name} ({material.unit})</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 pr-2">
                    <input value={line.qtyPerPiece} onChange={(event) => updateLine(line.key, { qtyPerPiece: event.target.value })} required inputMode="decimal" placeholder="0.0000" className="w-32 rounded border border-slate-300 px-2 py-1" />
                  </td>
                  <td className="py-2 pr-2">
                    <input value={line.wastagePercent} onChange={(event) => updateLine(line.key, { wastagePercent: event.target.value })} required inputMode="decimal" placeholder="0" className="w-24 rounded border border-slate-300 px-2 py-1" />
                  </td>
                  <td className="py-2">
                    <button type="button" onClick={() => setLines((current) => current.filter((entry) => entry.key !== line.key))} className="rounded border border-slate-300 px-2 py-1 text-xs">
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="button" onClick={addLine} className="rounded border border-slate-300 px-3 py-1 text-sm">Add material</button>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : "Save recipe"}
        </button>
      </div>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
    </form>
  );
}
