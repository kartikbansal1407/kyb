"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import Decimal from "decimal.js";
import { saveProductCosting } from "./actions";

interface MaterialOption {
  id: string;
  name: string;
  unit: string;
}

interface RateMap {
  [materialId: string]: string | null;
}

interface RecipeLine {
  key: string;
  materialId: string;
  qtyPerPiece: string;
  wastagePercent: string;
}

interface MiscLine {
  key: string;
  id?: string;
  name: string;
  amountPerPiece: string;
}

interface InitialData {
  id?: string;
  name?: string;
  color?: string;
  sellingPrice?: string;
  hsnCode?: string;
  gstRate?: string;
  pieceRate?: string;
  recipe?: Array<{ materialId: string; qtyPerPiece: string; wastagePercent: string }>;
  misc?: Array<{ id?: string; name: string; amountPerPiece: string }>;
}

const GST_OPTIONS = ["ZERO", "FIVE", "TWELVE", "EIGHTEEN", "TWENTY_EIGHT"] as const;
const GST_LABELS: Record<string, string> = {
  ZERO: "0%",
  FIVE: "5%",
  TWELVE: "12%",
  EIGHTEEN: "18%",
  TWENTY_EIGHT: "28%"
};

function money(value: Decimal | null): string {
  return value ? value.toFixed(2) : "—";
}

export function ProductCostingForm({
  productId,
  materials,
  rateMap,
  initial
}: {
  productId?: string;
  materials: MaterialOption[];
  rateMap: RateMap;
  initial?: InitialData;
}) {
  const [state, action, pending] = useActionState(saveProductCosting, {});
  const [formError, setFormError] = useState<string | null>(null);

  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState(initial?.color ?? "Natural");
  const [sellingPrice, setSellingPrice] = useState(initial?.sellingPrice ?? "");
  const [hsnCode, setHsnCode] = useState(initial?.hsnCode ?? "");
  const [gstRate, setGstRate] = useState(initial?.gstRate ?? "EIGHTEEN");
  const [labourPerPiece, setLabourPerPiece] = useState(initial?.pieceRate ?? "");

  const [lines, setLines] = useState<RecipeLine[]>(
    initial?.recipe?.map((line, index) => ({
      key: `recipe-${index}`,
      materialId: line.materialId,
      qtyPerPiece: line.qtyPerPiece,
      wastagePercent: line.wastagePercent
    })) ?? []
  );
  const [miscs, setMiscs] = useState<MiscLine[]>(
    initial?.misc?.map((line, index) => ({
      key: `misc-${index}`,
      id: line.id,
      name: line.name,
      amountPerPiece: line.amountPerPiece
    })) ?? []
  );

  let keyCounter = miscs.length;
  function nextKey(): string {
    keyCounter += 1;
    return `line-${keyCounter}`;
  }

  function setLine(key: string, patch: Partial<RecipeLine>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addMaterialLine() {
    setLines((current) => [...current, { key: nextKey(), materialId: "", qtyPerPiece: "", wastagePercent: "0" }]);
  }

  function removeMaterialLine(key: string) {
    setLines((current) => current.filter((line) => line.key !== key));
  }

  function setMisc(key: string, patch: Partial<MiscLine>) {
    setMiscs((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function addMiscLine() {
    keyCounter += 1;
    setMiscs((current) => [...current, { key: `misc-${keyCounter}`, name: "", amountPerPiece: "0" }]);
  }

  function removeMiscLine(key: string) {
    setMiscs((current) => current.filter((line) => line.key !== key));
  }

  const usedMaterialIds = new Set(lines.filter((line) => line.materialId).map((line) => line.materialId));

  function safeDecimal(value: string): Decimal {
    try {
      const d = new Decimal(value || "0");
      return d.isNaN() ? new Decimal(0) : d;
    } catch {
      return new Decimal(0);
    }
  }

  function rowPrice(line: RecipeLine): Decimal | null {
    const rate = rateMap[line.materialId];
    return rate ? new Decimal(rate) : null;
  }

  function rowCost(line: RecipeLine): Decimal | null {
    const price = rowPrice(line);
    if (!price) return null;
    const qty = safeDecimal(line.qtyPerPiece);
    const wastage = safeDecimal(line.wastagePercent);
    return qty.times(price).times(new Decimal(1).plus(wastage.div(100)));
  }

  function buildPayload() {
    const recipe = lines
      .filter((line) => line.materialId)
      .map((line) => ({
        materialId: line.materialId,
        qtyPerPiece: line.qtyPerPiece.trim(),
        wastagePercent: line.wastagePercent.trim() || "0"
      }));
    const misc = miscs
      .filter((line) => line.name.trim())
      .map((line) => ({
        id: line.id,
        name: line.name.trim(),
        amountPerPiece: line.amountPerPiece.trim() || "0"
      }));
    return {
      id: productId,
      name: name.trim(),
      color: color.trim(),
      sellingPrice: sellingPrice.trim(),
      hsnCode: hsnCode.trim(),
      gstRate,
      pieceRate: labourPerPiece.trim(),
      recipe,
      misc
    };
  }

  function hasValidRecipe(): boolean {
    return lines.some(
      (line) =>
        line.materialId && new Decimal(line.qtyPerPiece || "0").gt(0)
    );
  }

  const missingRate = lines.some((line) => line.materialId && !rowPrice(line));
  const rawMaterialTotal = lines.reduce((sum, line) => {
    const cost = rowCost(line);
    return cost ? sum.plus(cost) : sum;
  }, new Decimal(0));
  const miscTotal = miscs.reduce((sum, line) => {
    const amount = new Decimal(line.amountPerPiece || "0");
    return amount.isNaN() || amount.isNegative() ? sum : sum.plus(amount);
  }, new Decimal(0));
  const labour = safeDecimal(labourPerPiece);
  const costPerPiece = rawMaterialTotal.plus(labour).plus(miscTotal);
  const selling = safeDecimal(sellingPrice);
  const margin = selling.minus(costPerPiece);
  const marginPercent = selling.gt(0) ? margin.div(selling).times(100) : new Decimal(0);

  return (
    <form action={action} className="grid max-w-6xl gap-4">
      <input type="hidden" name="payload" value={JSON.stringify(buildPayload())} />

      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="text-base font-semibold">Product details</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <label className="grid gap-1 text-sm font-medium">
            Name
            <input
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={200}
              className="rounded border border-input-border px-3 py-2 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Colour
            <input
              name="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              required
              maxLength={100}
              className="rounded border border-input-border px-3 py-2 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Selling price (per piece)
            <input
              name="sellingPrice"
              value={sellingPrice}
              onChange={(event) => setSellingPrice(event.target.value)}
              required
              inputMode="decimal"
              placeholder="0.00"
              className="rounded border border-input-border px-3 py-2 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            HSN code
            <input
              name="hsnCode"
              value={hsnCode}
              onChange={(event) => setHsnCode(event.target.value)}
              required
              maxLength={20}
              className="rounded border border-input-border px-3 py-2 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            GST %
            <select
              name="gstRate"
              value={gstRate}
              onChange={(event) => setGstRate(event.target.value)}
              className="rounded border border-input-border px-3 py-2 font-normal"
            >
              {GST_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {GST_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Labour cost per piece
            <input
              name="pieceRate"
              value={labourPerPiece}
              onChange={(event) => setLabourPerPiece(event.target.value)}
              required
              inputMode="decimal"
              placeholder="0.00"
              className="rounded border border-input-border px-3 py-2 font-normal"
            />
          </label>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Raw materials (per piece)</h2>
          <button
            type="button"
            onClick={addMaterialLine}
            disabled={pending}
            className="rounded border border-input-border px-3 py-1 text-sm"
          >
            + Add raw material
          </button>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Pick each raw material only once. Quantity is per finished piece. Price is fetched from the raw material.
        </p>
        {lines.length === 0 ? (
          <p className="rounded border border-dashed border-input-border p-3 text-sm text-muted-foreground">
            No raw materials yet. Add every material needed to make one piece.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2 pr-2">Raw material</th>
                  <th className="py-2 pr-2 text-right">Unit</th>
                  <th className="py-2 pr-2 text-right">Qty per piece</th>
                  <th className="py-2 pr-2 text-right">Wastage %</th>
                  <th className="py-2 pr-2 text-right">Price / unit</th>
                  <th className="py-2 pr-2 text-right">Cost / piece</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => {
                  const material = materials.find((item) => item.id === line.materialId);
                  const price = rowPrice(line);
                  const cost = rowCost(line);
                  return (
                    <tr key={line.key} className="border-b border-border">
                      <td className="py-2 pr-2">
                        <select
                          value={line.materialId}
                          onChange={(event) => setLine(line.key, { materialId: event.target.value })}
                          required
                          className="w-56 rounded border border-input-border px-2 py-1"
                        >
                          <option value="">Select material</option>
                          {materials
                            .filter((item) => !usedMaterialIds.has(item.id) || item.id === line.materialId)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name} ({item.unit})
                              </option>
                            ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2 text-right font-mono">
                        {material ? material.unit : "—"}
                      </td>
                      <td className="py-2 pr-2 text-right">
                        <input
                          value={line.qtyPerPiece}
                          onChange={(event) => setLine(line.key, { qtyPerPiece: event.target.value })}
                          required
                          inputMode="decimal"
                          placeholder="0.0000"
                          className="w-32 rounded border border-input-border px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="py-2 pr-2 text-right">
                        <input
                          value={line.wastagePercent}
                          onChange={(event) => setLine(line.key, { wastagePercent: event.target.value })}
                          required
                          inputMode="decimal"
                          placeholder="0"
                          className="w-24 rounded border border-input-border px-2 py-1 font-mono"
                        />
                      </td>
                      <td className="py-2 pr-2 text-right font-mono">
                        {price ? price.toFixed(2) : <span className="text-amber-700">no rate</span>}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono">
                        {cost ? cost.toFixed(2) : <span className="text-amber-700">—</span>}
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => removeMaterialLine(line.key)}
                          className="rounded border border-input-border px-2 py-1 text-xs"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {missingRate && (
          <p className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            Some materials have no rate yet. Add a purchase or opening rate so the cost is complete.
          </p>
        )}
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Miscellaneous costs (per piece, optional)</h2>
          <button
            type="button"
            onClick={addMiscLine}
            disabled={pending}
            className="rounded border border-input-border px-3 py-1 text-sm"
          >
            + Add misc cost
          </button>
        </div>
        {miscs.length === 0 ? (
          <p className="mt-3 rounded border border-dashed border-input-border p-3 text-sm text-muted-foreground">
            No miscellaneous costs yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2 pr-2">Name</th>
                  <th className="py-2 pr-2 text-right">Amount / piece</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {miscs.map((line) => (
                  <tr key={line.key} className="border-b border-border">
                    <td className="py-2 pr-2">
                      <input
                        value={line.name}
                        onChange={(event) => setMisc(line.key, { name: event.target.value })}
                        required
                        maxLength={200}
                        className="rounded border border-input-border px-2 py-1"
                      />
                    </td>
                    <td className="py-2 pr-2 text-right">
                      <input
                        value={line.amountPerPiece}
                        onChange={(event) => setMisc(line.key, { amountPerPiece: event.target.value })}
                        required
                        inputMode="decimal"
                        placeholder="0.00"
                        className="w-32 rounded border border-input-border px-2 py-1 font-mono"
                      />
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => removeMiscLine(line.key)}
                        className="rounded border border-input-border px-2 py-1 text-xs"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="text-base font-semibold">Cost build-up (live)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="py-2 pr-2">Material</th>
                <th className="py-2 pr-2 text-right">Unit</th>
                <th className="py-2 pr-2 text-right">Qty / piece</th>
                <th className="py-2 pr-2 text-right">Wastage %</th>
                <th className="py-2 pr-2 text-right">Price / unit</th>
                <th className="py-2 pr-2 text-right">Cost / piece</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 ? (
                <tr><td colSpan={6} className="py-4 text-muted-foreground">No materials yet.</td></tr>
              ) :
                lines.map((line) => {
                  const material = materials.find((item) => item.id === line.materialId);
                  const cost = rowCost(line);
                  return (
                    <tr key={line.key} className="border-b border-border">
                      <td className="py-2 pr-2">{material ? material.name : line.materialId}</td>
                      <td className="py-2 pr-2 text-right font-mono">{material ? material.unit : "—"}</td>
                      <td className="py-2 pr-2 text-right font-mono">{safeDecimal(line.qtyPerPiece).toFixed(4)}</td>
                      <td className="py-2 pr-2 text-right font-mono">{safeDecimal(line.wastagePercent).toFixed(2)}</td>
                      <td className="py-2 pr-2 text-right font-mono">
                        {rowPrice(line) ? rowPrice(line)!.toFixed(2) : <span className="text-amber-700">no rate</span>}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono">{money(cost)}</td>
                    </tr>
                  );
                })}
              <tr className="border-t border-input-border font-semibold">
                <td className="py-2 pr-2" colSpan={5}>Raw material total</td>
                <td className="py-2 pr-2 text-right font-mono">{money(rawMaterialTotal)}</td>
              </tr>
              <tr>
                <td className="py-2 pr-2" colSpan={5}>Labour cost per piece</td>
                <td className="py-2 pr-2 text-right font-mono">{money(labour)}</td>
              </tr>
              <tr>
                <td className="py-2 pr-2" colSpan={5}>Miscellaneous total per piece</td>
                <td className="py-2 pr-2 text-right font-mono">{money(miscTotal)}</td>
              </tr>
              <tr className="font-bold">
                <td className="py-2 pr-2" colSpan={5}>Cost per piece</td>
                <td className={`py-2 pr-2 text-right font-mono ${missingRate ? "text-amber-700" : ""}`}>
                  {missingRate ? <span>estimated</span> : money(costPerPiece)}
                </td>
              </tr>
              <tr>
                <td className="py-2 pr-2" colSpan={5}>Selling price</td>
                <td className="py-2 pr-2 text-right font-mono">{money(selling)}</td>
              </tr>
              <tr className={margin.isNegative() ? "text-red-700" : ""}>
                <td className="py-2 pr-2" colSpan={5}>Margin per piece</td>
                <td className="py-2 pr-2 text-right font-mono">
                  {money(margin)} <span className="text-xs">({marginPercent.toFixed(2)}%)</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
      {state.success && <p role="status" className="text-sm text-green-700">{state.success}</p>}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending || !hasValidRecipe()}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Saving..." : productId ? "Save costing" : "Add product costing"}
        </button>
        <Link href={productId ? `/costing/products/${productId}` : "/costing"} className="text-sm text-muted-foreground underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
