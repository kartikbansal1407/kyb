"use client";

import { useActionState, useState } from "react";
import { addProductOpening } from "./actions";

type State = { error?: string; success?: string };

export function OpeningStockForm({
  products,
  today
}: {
  products: Array<{ id: string; name: string; color: string }>;
  today: string;
}) {
  const [state, action, pending] = useActionState<State, FormData>(addProductOpening, {});
  const [productId, setProductId] = useState(products[0]?.id ?? "");

  return (
    <form action={action} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="grid gap-1 text-sm font-medium">
          Product
          <select name="productId" value={productId} onChange={(event) => setProductId(event.target.value)} required className="rounded border border-slate-300 px-3 py-2 font-normal">
            {products.length === 0 && <option value="">No active products</option>}
            {products.map((product) => (
              <option key={product.id} value={product.id}>{product.name} — {product.color}</option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Date
          <input type="date" name="date" defaultValue={today} required className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Opening pieces
          <input name="quantity" required inputMode="numeric" placeholder="0" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Cost per piece
          <input name="unitRate" required inputMode="decimal" placeholder="0.00" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
      </div>
      <label className="grid gap-1 text-sm font-medium">
        Note (optional)
        <input name="note" maxLength={500} className="rounded border border-slate-300 px-3 py-2 font-normal" />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending || products.length === 0} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : "Save opening stock"}
        </button>
      </div>
    </form>
  );
}
