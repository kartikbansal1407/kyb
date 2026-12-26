import { describe, expect, it, vi } from "vitest";
import Decimal from "decimal.js";

// server-only modules are safe to mock in tests; the functions themselves are server logic.
vi.mock("server-only", () => ({}));

import { applyMovements, currentStock } from "../src/lib/stock";
import { StockError } from "../src/lib/stock-logic";
import { batchMovements, reversalMovements } from "../src/lib/batch-logic";

const D = (value: string | number) => new Decimal(value);

type Movement = {
  productId?: string;
  materialId?: string;
  change: Decimal.Value;
  reason: string;
  refType: string;
  refId: string;
};

// In-memory stand-in for a Prisma transaction, exposing only what
// applyMovements / currentStock / lockStockItems touch.
class FakeTx {
  movements: Array<{ productId?: string | null; materialId?: string | null; change: Decimal.Value; date: Date; reason: string; refType: string; refId: string }> = [];
  knownIds = new Set<string>();

  async $queryRaw(): Promise<Array<{ id: string }>> {
    const id = Array.from(arguments).slice(1)[0];
    return this.knownIds.has(String(id)) ? [{ id: String(id) }] : [];
  }

  get stockMovement() {
    return {
      groupBy: async ({ by, where }: { by: string[]; where: any; _sum: any }) => {
        const field = by[0];
        const ids = where[field].in;
        return ids.map((id: string) => {
          let sum = new Decimal(0);
          for (const m of this.movements) {
            if ((m as any)[field] === id) sum = sum.plus(new Decimal((m as any).change ?? 0));
          }
          return { [field]: id, _sum: { change: sum } };
        });
      },
      createMany: async ({ data }: { data: Array<{ productId?: string; materialId?: string; change: Decimal.Value; date: Date; reason: string; refType: string; refId: string }> }) => {
        for (const m of data) this.movements.push(m);
        return { count: data.length };
      }
    };
  }
}

async function stockFor(tx: FakeTx, productId: string, materialId: string) {
  const stock = await currentStock(tx as any, [
    { productId, change: new Decimal(0) },
    { materialId, change: new Decimal(0) }
  ]);
  return {
    product: stock.get(`product:${productId}`) ?? new Decimal(0),
    material: stock.get(`material:${materialId}`) ?? new Decimal(0)
  };
}

async function apply(tx: FakeTx, movements: Movement[]) {
  await applyMovements(
    tx as any,
    movements.map((m) => ({
      productId: m.productId ?? null,
      materialId: m.materialId ?? null,
      change: new Decimal(m.change),
      date: new Date("2026-12-17T10:00:00Z"),
      reason: m.reason as any,
      refType: m.refType as any,
      refId: m.refId
    }))
  );
}

describe("stock chain", () => {
  it("connects purchase, production, sale and reversals through one stock ledger", async () => {
    const materialId = "m-stock-chain-material";
    const productId = "p-stock-chain-product";

    const tx = new FakeTx();
    tx.knownIds.add(materialId);
    tx.knownIds.add(productId);

    // 1. Buy 100 kg -> material stock 100.
    await apply(tx, [{
      materialId,
      change: D("100"),
      reason: "PURCHASE",
      refType: "PURCHASE",
      refId: "00000000-0000-0000-0000-000000000001"
    }]);
    expect((await stockFor(tx, productId, materialId)).material.toString()).toBe("100");

    // 2. Produce 10 pieces needing 2 kg each (wastage 0) -> material 80, product 10.
    await apply(tx, [
      { materialId, change: D("-20"), reason: "PRODUCTION_USE", refType: "BATCH", refId: "batch-1" },
      { productId, change: D("10"), reason: "PRODUCTION_OUTPUT", refType: "BATCH", refId: "batch-1" }
    ]);
    {
      const s = await stockFor(tx, productId, materialId);
      expect(s.material.toString()).toBe("80");
      expect(s.product.toString()).toBe("10");
    }

    // 3. Sell 4 pieces -> product 6.
    await apply(tx, [{
      productId,
      change: D("-4"),
      reason: "SALE",
      refType: "SALE",
      refId: "sale-1"
    }]);
    {
      const s = await stockFor(tx, productId, materialId);
      expect(s.product.toString()).toBe("6");
    }

    // 4. Try to sell 7 -> blocked (only 6 available).
    let blocked = false;
    try {
      await apply(tx, [{
        productId,
        change: D("-7"),
        reason: "SALE",
        refType: "SALE",
        refId: "sale-2"
      }]);
    } catch (error) {
      blocked = error instanceof StockError;
    }
    expect(blocked).toBe(true);
    expect((await stockFor(tx, productId, materialId)).product.toString()).toBe("6");

    // 5. Delete the sale -> reversal restores product to 10.
    await apply(tx, [{
      productId,
      change: D("4"),
      reason: "REVERSAL",
      refType: "SALE",
      refId: "sale-1"
    }]);
    {
      const s = await stockFor(tx, productId, materialId);
      expect(s.product.toString()).toBe("10");
    }

    // 6. Delete the production batch (nothing sold now) -> material 100, product 0.
    await apply(tx, reversalMovements(batchMovements(productId, D("10"), [
      { materialId, quantityUsed: D("20") }
    ])).map((m) => ({
      productId: m.productId ?? undefined,
      materialId: m.materialId ?? undefined,
      change: m.change,
      reason: m.reason,
      refType: "BATCH",
      refId: "batch-1"
    })));
    {
      const s = await stockFor(tx, productId, materialId);
      expect(s.material.toString()).toBe("100");
      expect(s.product.toString()).toBe("0");
    }

    // 7. Batch deletion is blocked if pieces were already sold.
    // Reproduce 10 (material 80, product 10), sell 4 (product 6).
    await apply(tx, [
      { materialId, change: D("-20"), reason: "PRODUCTION_USE", refType: "BATCH", refId: "batch-2" },
      { productId, change: D("10"), reason: "PRODUCTION_OUTPUT", refType: "BATCH", refId: "batch-2" },
      { productId, change: D("-4"), reason: "SALE", refType: "SALE", refId: "sale-3" }
    ]);
    let batchDeleteBlocked = false;
    try {
      await apply(tx, reversalMovements(batchMovements(productId, D("10"), [
        { materialId, quantityUsed: D("20") }
      ])).map((m) => ({
        productId: m.productId ?? undefined,
        materialId: m.materialId ?? undefined,
        change: m.change,
        reason: m.reason,
        refType: "BATCH",
        refId: "batch-2"
      })));
    } catch (error) {
      batchDeleteBlocked = error instanceof StockError;
    }
    expect(batchDeleteBlocked).toBe(true);
    expect((await stockFor(tx, productId, materialId)).product.toString()).toBe("6");

    // Delete the sale -> product back to 10, then batch delete allowed -> material 100, product 0.
    await apply(tx, [{
      productId,
      change: D("4"),
      reason: "REVERSAL",
      refType: "SALE",
      refId: "sale-3"
    }]);
    await apply(tx, reversalMovements(batchMovements(productId, D("10"), [
      { materialId, quantityUsed: D("20") }
    ])).map((m) => ({
      productId: m.productId ?? undefined,
      materialId: m.materialId ?? undefined,
      change: m.change,
      reason: m.reason,
      refType: "BATCH",
      refId: "batch-2"
    })));
    {
      const s = await stockFor(tx, productId, materialId);
      expect(s.material.toString()).toBe("100");
      expect(s.product.toString()).toBe("0");
    }
  });
});
