"use client";

import { useActionState } from "react";
import { createProduct, updateProduct } from "./actions";

type State = { error?: string; success?: string };
type Gst = "ZERO" | "FIVE" | "TWELVE" | "EIGHTEEN" | "TWENTY_EIGHT";

const GST_OPTIONS: Array<{ value: Gst; label: string }> = [
  { value: "ZERO", label: "0%" },
  { value: "FIVE", label: "5%" },
  { value: "TWELVE", label: "12%" },
  { value: "EIGHTEEN", label: "18%" },
  { value: "TWENTY_EIGHT", label: "28%" }
];

export function ProductForm({
  product
}: {
  product?: {
    id: string;
    name: string;
    color: string;
    sellingPrice: string;
    pieceRate: string;
    hsnCode: string;
    gstRate: Gst;
  };
}) {
  const [state, action, pending] = useActionState<State, FormData>(
    product ? updateProduct : createProduct,
    {}
  );

  return (
    <form action={action} className="grid max-w-2xl gap-3">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">
          Name
          <input name="name" defaultValue={product?.name ?? ""} required maxLength={200} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Colour
          <input name="color" defaultValue={product?.color ?? ""} required maxLength={100} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Selling price (per piece)
          <input name="sellingPrice" defaultValue={product?.sellingPrice ?? ""} required inputMode="decimal" placeholder="0.00" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Piece rate (labour per piece)
          <input name="pieceRate" defaultValue={product?.pieceRate ?? ""} required inputMode="decimal" placeholder="0.00" className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          HSN code
          <input name="hsnCode" defaultValue={product?.hsnCode ?? ""} required maxLength={20} className="rounded border border-slate-300 px-3 py-2 font-normal" />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          GST rate
          <select name="gstRate" defaultValue={product?.gstRate ?? "EIGHTEEN"} className="rounded border border-slate-300 px-3 py-2 font-normal">
            {GST_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {pending ? "Saving..." : product ? "Save product" : "Add product"}
        </button>
      </div>
    </form>
  );
}
