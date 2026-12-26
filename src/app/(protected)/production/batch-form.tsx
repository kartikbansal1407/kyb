"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Decimal from "decimal.js";
import { recipeQuantities } from "@/lib/costing-logic";
import { useFormDraft } from "@/lib/use-form-draft";
import { saveBatch } from "./actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardHead } from "@/components/ui/card";

type State = { error?: string; success?: string };

interface RecipeLine {
  materialId: string;
  name: string;
  unit: string;
  qtyPerPiece: string;
  wastagePercent: string;
}

interface ProductOption {
  id: string;
  name: string;
  color: string;
  recipe: RecipeLine[];
}

interface WorkerOption {
  id: string;
  name: string;
}

interface BatchLine {
  key: string;
  materialId: string;
  name: string;
  unit: string;
  qtyPerPiece: string;
  wastagePercent: string;
}

export interface InitialBatch {
  id: string;
  productId: string;
  workerId: string;
  date: string;
  qtyMade: string;
  materials: RecipeLine[];
}

let keyCounter = 0;
function nextKey(): string {
  keyCounter += 1;
  return `batch-line-${keyCounter}`;
}

function toLines(recipe: RecipeLine[]): BatchLine[] {
  return recipe.map((line) => ({ key: nextKey(), ...line }));
}

function safeDecimal(value: string): Decimal | null {
  if (!value.trim()) return null;
  try {
    return new Decimal(value.trim());
  } catch {
    return null;
  }
}

export function BatchForm({
  products,
  workers,
  stock,
  originalUsed,
  today,
  initial
}: {
  products: ProductOption[];
  workers: WorkerOption[];
  stock: Record<string, string>;
  originalUsed: Record<string, string>;
  today: string;
  initial?: InitialBatch;
}) {
  const [state, action, pending] = useActionState(saveBatch, {});
  const [productId, setProductId] = useState(initial?.productId ?? products[0]?.id ?? "");
  const [workerId, setWorkerId] = useState(initial?.workerId ?? workers[0]?.id ?? "");
  const [date, setDate] = useState(initial?.date ?? today);
  const [qtyMade, setQtyMade] = useState(initial?.qtyMade ?? "");
  const [reapplyRecipe, setReapplyRecipe] = useState(false);
  const [lines, setLines] = useState<BatchLine[]>(() => {
    if (initial) return toLines(initial.materials);
    const first = products[0];
    return first ? toLines(first.recipe) : [];
  });

  const product = products.find((entry) => entry.id === productId);
  const snapshot = {
    productId,
    workerId,
    date,
    qtyMade,
    reapplyRecipe
  };
  const { pendingDraft, restore, discard, clearDraft } = useFormDraft(
    initial ? `batch-${initial.id}` : "batch-new",
    snapshot,
    (restored) => {
      setProductId(restored.productId);
      setWorkerId(restored.workerId);
      setDate(restored.date);
      setQtyMade(restored.qtyMade);
      setReapplyRecipe(restored.reapplyRecipe);
      const restoredProduct = products.find((entry) => entry.id === restored.productId);
      if (restoredProduct && (restored.reapplyRecipe || !initial || initial.productId !== restored.productId)) {
        setLines(toLines(restoredProduct.recipe));
      }
    }
  );

  useEffect(() => {
    if (state.success) clearDraft();
  }, [state.success, clearDraft]);

  const qtyDecimal = safeDecimal(qtyMade);
  const wholeQty = qtyDecimal !== null && qtyDecimal.gt(0) && qtyDecimal.eq(qtyDecimal.trunc());

  const calculated = useMemo(() => {
    if (!qtyDecimal || !wholeQty) return [];
    return recipeQuantities(qtyDecimal, lines.map((line) => ({
      materialId: line.materialId,
      name: line.name,
      unit: line.unit,
      qtyPerPiece: line.qtyPerPiece,
      wastagePercent: line.wastagePercent
    })));
  }, [lines, qtyDecimal, wholeQty]);

  const shortages = calculated.filter((line) => {
    const current = new Decimal(stock[line.materialId] ?? 0);
    const original = new Decimal(originalUsed[line.materialId] ?? 0);
    return line.quantityUsed.gt(current.plus(original));
  });

  function switchProduct(nextProductId: string) {
    setProductId(nextProductId);
    setReapplyRecipe(false);
    const next = products.find((entry) => entry.id === nextProductId);
    setLines(next ? toLines(next.recipe) : []);
  }

  function applyCurrentRecipe() {
    if (!product) return;
    setLines(toLines(product.recipe));
    setReapplyRecipe(true);
  }

  const payload = {
    ...(initial ? { id: initial.id } : {}),
    productId,
    workerId,
    date,
    qtyMade: qtyMade.trim(),
    reapplyRecipe
  };
  const disabled = pending || Boolean(state.success) || !wholeQty || lines.length === 0 || shortages.length > 0;

  return (
    <form action={action} className="grid gap-4">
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

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="col-span-full sm:col-span-2">
          <Select label="Product" name="product" value={productId} onChange={(event) => switchProduct(event.target.value)} required>
            {products.length === 0 && <option value="">No products</option>}
            {products.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name} — {entry.color}</option>
            ))}
          </Select>
        </div>
        <Select label="Worker" name="worker" value={workerId} onChange={(event) => setWorkerId(event.target.value)} required>
          {workers.length === 0 && <option value="">No active workers</option>}
          {workers.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.name}</option>
          ))}
        </Select>
        <Input label="Date" name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        <Input label="Pieces made" name="qty" value={qtyMade} onChange={(event) => setQtyMade(event.target.value)} inputMode="numeric" placeholder="0" required />
      </div>

      {qtyMade.trim() !== "" && !wholeQty && (
        <p className="text-sm text-red-700">Pieces made must be a whole number greater than zero.</p>
      )}

      {lines.length === 0 ? (
        <div className="rounded border border-amber-200 bg-amber-50 p-4">
          <p className="font-medium text-amber-800">This product has no recipe.</p>
          <p className="mt-1 small">
            Add its raw materials on the <Link href={product ? `/products/${product.id}` : "/products"} className="underline hover:text-blue-900">product recipe</Link> before producing it.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Raw material</th>
                <th className="right">Per piece</th>
                <th className="right">Wastage %</th>
                <th className="right">Quantity used</th>
                <th className="right">Wastage</th>
                <th className="right">Have now</th>
                <th className="right">Left after</th>
              </tr>
            </thead>
            <tbody>
              {calculated.map((line) => {
                const current = new Decimal(stock[line.materialId] ?? 0);
                const original = new Decimal(originalUsed[line.materialId] ?? 0);
                const after = current.plus(original).minus(line.quantityUsed);
                const short = after.isNegative();
                return (
                  <tr key={line.materialId} className="border-b border-slate-100">
                    <td>{line.name} <span className="small text-muted-foreground">({line.unit})</span></td>
                    <td className="num font-mono">{new Decimal(line.qtyPerPiece).toString()}</td>
                    <td className="num font-mono">{new Decimal(line.wastagePercent).toString()}</td>
                    <td className="num font-mono">{line.quantityUsed.toFixed(3)}</td>
                    <td className="num font-mono">{line.wastage.toFixed(3)}</td>
                    <td className="num font-mono">{current.toString()}</td>
                    <td className={`num font-mono ${short ? "red" : ""}`}>
                      {after.toString()}
                      {short && <span className="ml-1 small font-medium text-red-700">short</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {initial && (
        <div className="flex items-center gap-3 mt-2">
          <Button variant="ghost" onClick={applyCurrentRecipe}>
            Re-apply current recipe
          </Button>
          <span className="small text-slate-600">Uses this batch&rsquo;s saved recipe and rates unless you re-apply.</span>
        </div>
      )}

      {shortages.length > 0 && (
        <p className="mt-3 text-sm text-red-700">
          Not enough stock: {shortages.map((line) => line.name).join(", ")}. Reduce pieces or add stock first.
        </p>
      )}

      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      {state.success && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {state.success} <Link href="/production" className="underline hover:text-blue-900">Back to production</Link>
        </p>
      )}
      <div>
        <Button variant="primary" type="submit" disabled={disabled}>
          {pending ? "Saving…" : initial ? "Save changes" : "Save batch"}
        </Button>
      </div>
    </form>
  );
}
