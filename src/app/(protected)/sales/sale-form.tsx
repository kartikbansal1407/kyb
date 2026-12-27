"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import { computeLine, computedRoundOff, isIntraState, type LineTotals, type GstRateKey } from "@/lib/money";
import { useFormDraft } from "@/lib/use-form-draft";
import { saveSale } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/input";
import { Card, CardHead } from "@/components/ui/card";

type State = { error?: string; success?: string };
type Gst = "ZERO" | "FIVE" | "TWELVE" | "EIGHTEEN" | "TWENTY_EIGHT";

interface Customer {
  id: string;
  name: string;
  state: string;
}

interface Product {
  id: string;
  name: string;
  color: string;
  sellingPrice: string;
  gstRate: Gst;
}

interface SaleLine {
  key: string;
  productId: string;
  qty: string;
  price: string;
  weight: string;
  gstRate: Gst;
}

export interface InitialSale {
  id: string;
  partyId: string;
  date: string;
  placeOfSupplyState: string;
  isGst: boolean;
  pricesIncludeGst: boolean;
  items: Array<{ productId: string; qty: string; price: string; weight: string; gstRate: Gst }>;
}

const GST_OPTIONS: Array<{ value: Gst; label: string }> = [
  { value: "ZERO", label: "0%" },
  { value: "FIVE", label: "5%" },
  { value: "TWELVE", label: "12%" },
  { value: "EIGHTEEN", label: "18%" },
  { value: "TWENTY_EIGHT", label: "28%" }
];

let keyCounter = 0;
function nextKey(): string {
  keyCounter += 1;
  return `sale-line-${keyCounter}`;
}

function blankLine(): SaleLine {
  return { key: nextKey(), productId: "", qty: "1", price: "", weight: "", gstRate: "EIGHTEEN" };
}

function fmt(value: Decimal): string {
  return value.toFixed(2);
}

export function SaleForm({
  customers,
  products,
  stock,
  businessState,
  today,
  initial
}: {
  customers: Customer[];
  products: Product[];
  stock: Record<string, string>;
  businessState: string;
  today: string;
  initial?: InitialSale;
}) {
  const [state, action, pending] = useActionState<State, FormData>(saveSale, {});
  const initialCustomer = customers.find((entry) => entry.id === initial?.partyId) ?? customers[0];
  const [partyId, setPartyId] = useState(initial?.partyId ?? customers[0]?.id ?? "");
  const [date, setDate] = useState(initial?.date ?? today);
  const [placeOfSupplyState, setPlaceOfSupplyState] = useState(
    initial?.placeOfSupplyState ?? initialCustomer?.state ?? ""
  );
  const [isGst, setIsGst] = useState(initial?.isGst ?? true);
  const [pricesIncludeGst, setPricesIncludeGst] = useState(initial?.pricesIncludeGst ?? false);
  const [items, setItems] = useState<SaleLine[]>(() =>
    initial
      ? initial.items.map((item) => ({ key: nextKey(), ...item }))
      : [blankLine()]
  );

  const snapshot = {
    partyId,
    date,
    placeOfSupplyState,
    isGst,
    pricesIncludeGst,
    items: items.map(({ productId, qty, price, weight, gstRate }) => ({ productId, qty, price, weight, gstRate }))
  };
  const { pendingDraft, restore, discard, clearDraft } = useFormDraft(
    initial ? `sale-${initial.id}` : "sale-new",
    snapshot,
    (restored) => {
      setPartyId(restored.partyId);
      setDate(restored.date);
      setPlaceOfSupplyState(restored.placeOfSupplyState);
      setIsGst(restored.isGst);
      setPricesIncludeGst(restored.pricesIncludeGst);
      setItems(restored.items.map((item) => ({ key: nextKey(), ...item })));
    }
  );

  useEffect(() => {
    if (state.success) clearDraft();
  }, [state.success, clearDraft]);

  const intraState = isIntraState(businessState, placeOfSupplyState);
  const productMap = new Map(products.map((product) => [product.id, product]));

  const computedLines = items.map((item) => {
    try {
      const quantity = new Decimal(item.qty.trim() || "0");
      const price = new Decimal(item.price.trim() || "0");
      if (quantity.lte(0) || !quantity.eq(quantity.trunc()) || price.lte(0)) return null;
      return computeLine({
        quantity,
        price,
        gstRate: (isGst ? item.gstRate : "ZERO") as GstRateKey,
        isGst,
        pricesIncludeGst,
        intraState
      });
    } catch {
      return null;
    }
  });
  const allValid = items.length > 0 && computedLines.every((line) => line !== null);
  const validLines = computedLines.filter((line): line is LineTotals => line !== null);
  const linesTotal = validLines.reduce((sum, line) => sum.plus(line.lineTotal), new Decimal(0));
  const totals = validLines.reduce(
    (acc, line) => ({
      taxableValue: acc.taxableValue.plus(line.taxableValue),
      cgst: acc.cgst.plus(line.cgst),
      sgst: acc.sgst.plus(line.sgst),
      igst: acc.igst.plus(line.igst)
    }),
    { taxableValue: new Decimal(0), cgst: new Decimal(0), sgst: new Decimal(0), igst: new Decimal(0) }
  );
  const roundOff = allValid ? computedRoundOff(validLines) : new Decimal(0);
  const grandTotal = linesTotal.plus(roundOff);

  function updateLine(key: string, patch: Partial<SaleLine>) {
    setItems((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function selectParty(nextId: string) {
    setPartyId(nextId);
    const customer = customers.find((entry) => entry.id === nextId);
    if (customer) setPlaceOfSupplyState(customer.state);
  }

  function selectProduct(key: string, productId: string) {
    const product = productMap.get(productId);
    if (product) {
      updateLine(key, { productId, price: product.sellingPrice, gstRate: product.gstRate });
    } else {
      updateLine(key, { productId });
    }
  }

  function addLine() {
    setItems((current) => [...current, blankLine()]);
  }

  function removeLine(key: string) {
    setItems((current) => (current.length <= 1 ? current : current.filter((line) => line.key !== key)));
  }

  const payload = {
    ...(initial ? { id: initial.id } : {}),
    partyId,
    date,
    isGst,
    pricesIncludeGst,
    placeOfSupplyState: placeOfSupplyState.trim(),
    items: items.map(({ productId, qty, price, weight, gstRate }) => ({
      productId,
      qty: qty.trim(),
      price: price.trim(),
      weight: weight.trim(),
      gstRate: isGst ? gstRate : "ZERO"
    }))
  };

  return (
    <form
      action={action}
      className="grid gap-4"
      onKeyDown={(event: React.KeyboardEvent) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          addLine();
        }
      }}
    >
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      {pendingDraft && (
        <div className="rounded-lg border border-warning-border bg-warning-light p-4">
          <p className="font-semibold text-warning">An unsaved draft was found.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" onClick={restore} size="sm">
              Restore unsaved draft
            </Button>
            <Button variant="secondary" onClick={discard} size="sm">
              Discard
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Customer" name="party" value={partyId} onChange={(event) => selectParty(event.target.value)} required>
          {customers.length === 0 && <option value="">No active customers</option>}
          {customers.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.name}</option>
          ))}
        </Select>
        <Input label="Date" name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        <Input label="Place of supply (state)" name="place" value={placeOfSupplyState} onChange={(event) => setPlaceOfSupplyState(event.target.value)} required maxLength={100} />
      </div>

      <div className="flex flex-wrap items-end gap-3 pb-2 text-xs text-muted-foreground">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={isGst} onChange={(event) => setIsGst(event.target.checked)} />
          GST bill
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={pricesIncludeGst} onChange={(event) => setPricesIncludeGst(event.target.checked)} disabled={!isGst} />
          Prices include GST
        </label>
      </div>

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Product</th>
              <th className="right">Pieces</th>
              <th className="right">Price / piece</th>
              <th className="right">Weight (optional)</th>
              <th className="right">GST</th>
              <th className="right">Taxable</th>
              <th className="right">Tax</th>
              <th className="right">Line total</th>
              <th>Stock</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const line = computedLines[index];
              const tax = line ? line.cgst.plus(line.sgst).plus(line.igst) : new Decimal(0);
              const product = productMap.get(item.productId);
              const available = new Decimal(stock[item.productId] ?? 0);
              const qty = new Decimal(item.qty.trim() || "0");
              const short = qty.gt(available);
              return (
                <tr key={item.key} className="border-b border-border">
                  <td>
                    <Select
                      aria-label="Product"
                      value={item.productId}
                      onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectProduct(item.key, event.target.value)}
                      required
                      className="min-w-[190px]"
                    >
                      <option value="">Select product</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>{product.name} — {product.color}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="right">
                    <Input
                      name={item.key + "-qty"}
                      value={item.qty}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => updateLine(item.key, { qty: event.target.value })}
                      inputMode="numeric"
                      placeholder="1"
                      className="w-20"
                      error={short ? `Only ${available.toFixed(0)} available` : undefined}
                    />
                  </td>
                  <td className="right">
                    <Input
                      name={item.key + "-price"}
                      value={item.price}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => updateLine(item.key, { price: event.target.value })}
                      inputMode="decimal"
                      placeholder="0.00"
                      className="w-24"
                    />
                  </td>
                  <td className="right">
                    <Input
                      name={item.key + "-weight"}
                      value={item.weight}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => updateLine(item.key, { weight: event.target.value })}
                      inputMode="decimal"
                      placeholder="optional"
                      className="w-24"
                    />
                  </td>
                  <td className="right">
                    <Select aria-label="GST rate" value={item.gstRate} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => updateLine(item.key, { gstRate: event.target.value as Gst })} disabled={!isGst} className="min-w-[84px]">
                      {GST_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="right font-mono">{line ? fmt(line.taxableValue) : "—"}</td>
                  <td className="right font-mono">{line ? fmt(tax) : "—"}</td>
                  <td className="right font-mono">{line ? fmt(line.lineTotal) : "—"}</td>
                  <td className="right font-mono">
                    {product ? available.toString() : "—"}
                    {short && <span className="ml-1 text-xs font-medium text-danger">short</span>}
                  </td>
                  <td>
                    <Button variant="ghost" onClick={() => removeLine(item.key)} disabled={items.length <= 1} size="sm">
                      Remove
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3">
        <Button variant="primary" type="button" onClick={addLine}>
          + Add item
        </Button>
        <span className="text-xs text-muted-foreground">Shortcut: Ctrl+Enter adds a row. Enter saves.</span>
      </div>

      <Card>
        <CardHead title="Live summary" />
        <div className="grid gap-1">
          <div className="flex justify-between"><span className="text-xs text-muted-foreground">Taxable value</span><span className="font-mono">{fmt(totals.taxableValue)}</span></div>
          {isGst && intraState && (
            <>
              <div className="flex justify-between"><span className="text-xs text-muted-foreground">CGST</span><span className="font-mono">{fmt(totals.cgst)}</span></div>
              <div className="flex justify-between"><span className="text-xs text-muted-foreground">SGST</span><span className="font-mono">{fmt(totals.sgst)}</span></div>
            </>
          )}
          {isGst && !intraState && (
            <div className="flex justify-between"><span className="text-xs text-muted-foreground">IGST</span><span className="font-mono">{fmt(totals.igst)}</span></div>
          )}
          <div className="flex justify-between"><span className="text-xs text-muted-foreground">Round off (automatic)</span><span className="font-mono">{fmt(roundOff)}</span></div>
          <div className="flex justify-between border-t border-border pt-1 font-semibold">
            <span>Grand total</span>
            <span className="font-mono">{fmt(grandTotal)}</span>
          </div>
        </div>
      </Card>

      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.success && (
        <p role="status" className="mt-3 text-sm text-success">
          {state.success} <Link href="/sales" className="underline hover:text-primary">Back to sales</Link>
        </p>
      )}
      <div>
        <Button variant="primary" type="submit" loading={pending} disabled={Boolean(state.success) || !allValid} className="w-full">
          {pending ? "Saving…" : initial ? "Save changes" : "Save sale"}
        </Button>
      </div>
    </form>
  );
}
