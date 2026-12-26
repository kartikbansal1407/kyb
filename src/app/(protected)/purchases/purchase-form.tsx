"use client";

import { useEffect, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import { computeLine, computedRoundOff, isIntraState, type LineTotals, type GstRateKey } from "@/lib/money";
import { useFormDraft } from "@/lib/use-form-draft";
import { savePurchase } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/input";
import { Card, CardHead } from "@/components/ui/card";

type Gst = "ZERO" | "FIVE" | "TWELVE" | "EIGHTEEN" | "TWENTY_EIGHT";
type State = { error?: string; success?: string };

interface PurchaseLine {
  key: string;
  materialId: string;
  quantity: string;
  rate: string;
  gstRate: Gst;
}

interface Supplier {
  id: string;
  name: string;
  state: string;
}

interface Material {
  id: string;
  name: string;
  unit: string;
}

export interface InitialPurchase {
  id: string;
  partyId: string;
  date: string;
  supplierBillNo: string;
  isGst: boolean;
  pricesIncludeGst: boolean;
  roundOff: string;
  items: Array<{ materialId: string; quantity: string; rate: string; gstRate: Gst }>;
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
  return `line-${keyCounter}`;
}

function blankLine(): PurchaseLine {
  return { key: nextKey(), materialId: "", quantity: "", rate: "", gstRate: "EIGHTEEN" };
}

function fmt(value: Decimal): string {
  return value.toFixed(2);
}

export function PurchaseForm({
  suppliers,
  materials,
  businessState,
  today,
  initial
}: {
  suppliers: Supplier[];
  materials: Material[];
  businessState: string;
  today: string;
  initial?: InitialPurchase;
}) {
  const [state, action, pending] = useActionState<State, FormData>(savePurchase, {});
  const [partyId, setPartyId] = useState(initial?.partyId ?? suppliers[0]?.id ?? "");
  const [date, setDate] = useState(initial?.date ?? today);
  const [supplierBillNo, setSupplierBillNo] = useState(initial?.supplierBillNo ?? "");
  const [isGst, setIsGst] = useState(initial?.isGst ?? true);
  const [pricesIncludeGst, setPricesIncludeGst] = useState(initial?.pricesIncludeGst ?? false);
  const [roundOff, setRoundOff] = useState(initial?.roundOff ?? "0");
  const [roundOffEdited, setRoundOffEdited] = useState(Boolean(initial));
  const [items, setItems] = useState<PurchaseLine[]>(() =>
    initial
      ? initial.items.map((item) => ({ key: nextKey(), ...item }))
      : [blankLine()]
  );

  const snapshot = {
    partyId,
    date,
    supplierBillNo,
    isGst,
    pricesIncludeGst,
    roundOff,
    items: items.map(({ materialId, quantity, rate, gstRate }) => ({ materialId, quantity, rate, gstRate }))
  };
  const { pendingDraft, restore, discard, clearDraft } = useFormDraft(
    initial ? `purchase-${initial.id}` : "purchase-new",
    snapshot,
    (restored) => {
      setPartyId(restored.partyId);
      setDate(restored.date);
      setSupplierBillNo(restored.supplierBillNo);
      setIsGst(restored.isGst);
      setPricesIncludeGst(restored.pricesIncludeGst);
      setRoundOffEdited(true);
      setRoundOff(restored.roundOff);
      setItems(restored.items.map((item) => ({ key: nextKey(), ...item })));
    }
  );

  useEffect(() => {
    if (state.success) clearDraft();
  }, [state.success, clearDraft]);

  const supplier = suppliers.find((entry) => entry.id === partyId);
  const intraState = isIntraState(businessState, supplier?.state ?? "");

  const computedLines = items.map((item) => {
    try {
      const quantity = new Decimal(item.quantity.trim() || "0");
      const price = new Decimal(item.rate.trim() || "0");
      if (quantity.lte(0) || price.lte(0)) return null;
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
  const defaultRoundOff = allValid ? computedRoundOff(validLines) : new Decimal(0);
  const defaultRoundOffText = defaultRoundOff.toFixed(2);
  const roundOffValue = (() => {
    try {
      return new Decimal(roundOff.trim() || "0");
    } catch {
      return new Decimal(0);
    }
  })();
  const grandTotal = linesTotal.plus(roundOffValue);

  useEffect(() => {
    if (!roundOffEdited) setRoundOff(defaultRoundOffText);
  }, [defaultRoundOffText, roundOffEdited]);

  function updateLine(key: string, patch: Partial<PurchaseLine>) {
    setItems((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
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
    supplierBillNo,
    isGst,
    pricesIncludeGst,
    roundOff: roundOff.trim() || "0",
    items: items.map(({ materialId, quantity, rate, gstRate }) => ({
      materialId,
      quantity: quantity.trim(),
      rate: rate.trim(),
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
        <div className="rounded border border-amber-200 bg-amber-50 p-4">
          <p className="font-medium text-amber-800">An unsaved draft was found.</p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" onClick={restore}>
              Restore unsaved draft
            </Button>
            <Button variant="ghost" onClick={discard}>
              Discard
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Select label="Supplier" name="party" value={partyId} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setPartyId(event.target.value)} required>
          {suppliers.length === 0 && <option value="">No active suppliers</option>}
          {suppliers.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.name}</option>
          ))}
        </Select>
        <Input label="Date" name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        <Input label="Supplier bill no. (optional)" name="bill" value={supplierBillNo} onChange={(event) => setSupplierBillNo(event.target.value)} maxLength={100} />
      </div>

      <div className="flex flex-wrap items-end gap-3 pb-2 small">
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
              <th>Material</th>
              <th className="right">Quantity</th>
              <th className="right">Rate</th>
              <th className="right">GST</th>
              <th className="right">Taxable</th>
              <th className="right">Tax</th>
              <th className="right">Line total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const line = computedLines[index];
              const tax = line ? line.cgst.plus(line.sgst).plus(line.igst) : new Decimal(0);
              return (
                <tr key={item.key} className="border-b border-slate-100">
                  <td>
                    <Select
                      value={item.materialId}
                      onChange={(event: React.ChangeEvent<HTMLSelectElement>) => updateLine(item.key, { materialId: event.target.value })}
                      required
                      className="w-44"
                    >
                      <option value="">Select material</option>
                      {materials.map((material) => (
                        <option key={material.id} value={material.id}>{material.name} ({material.unit})</option>
                      ))}
                    </Select>
                  </td>
                  <td className="right">
                    <Input
                      name={item.key + "-qty"}
                      value={item.quantity}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => updateLine(item.key, { quantity: event.target.value })}
                      inputMode="decimal"
                      placeholder="0.000"
                      className="w-24"
                    />
                  </td>
                  <td className="right">
                    <Input
                      name={item.key + "-rate"}
                      value={item.rate}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => updateLine(item.key, { rate: event.target.value })}
                      inputMode="decimal"
                      placeholder="0.00"
                      className="w-24"
                    />
                  </td>
                  <td className="right">
                    <Select value={item.gstRate} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => updateLine(item.key, { gstRate: event.target.value as Gst })} disabled={!isGst} className="w-24">
                      {GST_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </Select>
                  </td>
                  <td className="right font-mono">{line ? fmt(line.taxableValue) : "—"}</td>
                  <td className="right font-mono">{line ? fmt(tax) : "—"}</td>
                  <td className="right font-mono">{line ? fmt(line.lineTotal) : "—"}</td>
                  <td>
                    <Button variant="ghost" onClick={() => removeLine(item.key)} disabled={items.length <= 1}>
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
        <span className="small text-slate-600">Shortcut: Ctrl+Enter adds a row. Enter saves.</span>
      </div>

      <Card padded>
        <CardHead title="Live summary" />
        <div className="grid gap-1">
          <div className="flex justify-between"><span className="small">Taxable value</span><span className="font-mono">{fmt(totals.taxableValue)}</span></div>
          {isGst && intraState && (
            <>
              <div className="flex justify-between"><span className="small">CGST</span><span className="font-mono">{fmt(totals.cgst)}</span></div>
              <div className="flex justify-between"><span className="small">SGST</span><span className="font-mono">{fmt(totals.sgst)}</span></div>
            </>
          )}
          {isGst && !intraState && (
            <div className="flex justify-between"><span className="small">IGST</span><span className="font-mono">{fmt(totals.igst)}</span></div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="small">Round off</span>
            <span className="flex items-center gap-2">
              <Input
                name="roundoff"
                value={roundOff}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => { setRoundOff(event.target.value); setRoundOffEdited(true); }}
                inputMode="decimal"
                className="w-24 font-mono text-right"
              />
              <Button variant="ghost" type="button" onClick={() => { setRoundOffEdited(false); setRoundOff(defaultRoundOffText); }}>
                computed
              </Button>
            </span>
          </div>
          <div className="flex justify-between border-t border-slate-300 pt-1 font-semibold"><span>Grand total</span><span className="font-mono">{fmt(grandTotal)}</span></div>
        </div>
      </Card>

      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {state.success} <Link href="/purchases" className="underline hover:text-blue-900">Back to purchases</Link>
        </p>
      )}
      <div>
        <Button variant="primary" type="submit" disabled={pending || Boolean(state.success) || !allValid}>
          {pending ? "Saving…" : initial ? "Save changes" : "Save purchase"}
        </Button>
      </div>
    </form>
  );
}
