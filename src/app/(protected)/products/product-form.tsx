"use client";

import { useActionState } from "react";
import { createProduct, updateProduct } from "./actions";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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
    <form action={action} className="grid max-w-2xl gap-4">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label="Name" name="name" defaultValue={product?.name ?? ""} required maxLength={200} />
        <Input label="Colour" name="color" defaultValue={product?.color ?? ""} required maxLength={100} />
        <Input label="Selling price (per piece)" name="sellingPrice" defaultValue={product?.sellingPrice ?? ""} required inputMode="decimal" placeholder="0.00" />
        <Input label="Piece rate (labour per piece)" name="pieceRate" defaultValue={product?.pieceRate ?? ""} required inputMode="decimal" placeholder="0.00" />
        <Input label="HSN code" name="hsnCode" defaultValue={product?.hsnCode ?? ""} required maxLength={20} />
        <Select label="GST rate" name="gstRate" defaultValue={product?.gstRate ?? "EIGHTEEN"}>
          {GST_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </Select>
      </div>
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
          {pending ? "Saving…" : product ? "Save product" : "Add product"}
        </Button>
      </div>
    </form>
  );
}
