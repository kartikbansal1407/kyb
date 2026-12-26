import { NextResponse } from "next/server";
import Decimal from "decimal.js";
import { requireSession } from "@/lib/session";
import { serializeCsv } from "@/lib/csv";
import { formatDateOnly, monthRangeFor, parseDateOnly, todayDateOnly } from "@/lib/dates";
import {
  loadCostingBatches,
  loadCostingOverview,
  loadOpeningStockCosting,
  loadProductionCostReport
} from "@/lib/costing";

export const dynamic = "force-dynamic";

function csvResponse(csv: string, filename: string): NextResponse {
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`
    }
  });
}

function money(value: Decimal): string {
  return value.toFixed(2);
}

function readDate(value: string | null, fallback: Date): Date {
  if (!value) return fallback;
  try {
    return parseDateOnly(value);
  } catch {
    return fallback;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ report: string }> }
) {
  try {
    await requireSession();
  } catch {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { report } = await context.params;
  const url = new URL(request.url);
  const today = todayDateOnly();
  const dateSuffix = formatDateOnly(today);

  try {
    if (report === "products") {
      const rows = await loadCostingOverview();
      const headers = [
        "Product", "Colour", "Selling price", "Raw material", "Labour", "Misc",
        "Cost per piece", "Margin per piece", "Margin %", "Missing rate"
      ];
      const data = rows.map(({ product, live }) => ({
        Product: product.name,
        Colour: product.color,
        "Selling price": money(new Decimal(product.sellingPrice.toString())),
        "Raw material": money(live.rawMaterial),
        Labour: money(live.labour),
        Misc: money(live.miscellaneous),
        "Cost per piece": money(live.costPerPiece),
        "Margin per piece": money(live.margin),
        "Margin %": live.marginPercent.toFixed(2),
        "Missing rate": live.missingRateMaterials.join("; ")
      }));
      return csvResponse(serializeCsv(headers, data), `costing-products-${dateSuffix}.csv`);
    }

    if (report === "batches") {
      const rows = await loadCostingBatches();
      const headers = [
        "Date", "Product", "Colour", "Worker", "Pieces", "Material", "Labour", "Misc",
        "Total", "Cost per piece", "Margin per piece", "Incomplete"
      ];
      const data = rows.map(({ batch, margin }) => ({
        Date: formatDateOnly(batch.date),
        Product: batch.product.name,
        Colour: batch.product.color,
        Worker: batch.worker.name,
        Pieces: batch.qtyMade.toString(),
        Material: money(batch.materialCost),
        Labour: money(batch.labourCost),
        Misc: money(batch.miscCost),
        Total: money(batch.totalCost),
        "Cost per piece": money(batch.costPerPiece),
        "Margin per piece": money(margin),
        Incomplete: batch.hasMissingRate ? "yes" : "no"
      }));
      return csvResponse(serializeCsv(headers, data), `costing-batches-${dateSuffix}.csv`);
    }

    if (report === "production") {
      const monthStart = monthRangeFor(new Date()).start;
      const from = readDate(url.searchParams.get("from"), monthStart);
      const to = readDate(url.searchParams.get("to"), today);
      const [start, end] = from.getTime() <= to.getTime() ? [from, to] : [to, from];
      const result = await loadProductionCostReport({ from: start, to: end });
      const headers = [
        "Month", "Product", "Colour", "Pieces", "Total cost", "Average cost per piece",
        "Selling price", "Margin per piece", "Incomplete"
      ];
      const data = result.monthlyRows.map((row) => ({
        Month: row.month,
        Product: row.productName,
        Colour: row.color,
        Pieces: row.pieces.toString(),
        "Total cost": money(row.totalCost),
        "Average cost per piece": money(row.averageCost),
        "Selling price": money(row.sellingPrice),
        "Margin per piece": money(row.margin),
        Incomplete: row.incomplete ? "yes" : "no"
      }));
      return csvResponse(serializeCsv(headers, data), `production-cost-${dateSuffix}.csv`);
    }

    if (report === "opening-stock") {
      const { openings } = await loadOpeningStockCosting();
      const headers = ["Date", "Product", "Colour", "Pieces", "Cost per piece", "Value", "Note"];
      const rows = openings.map((opening) => {
        const rate = opening.unitRate === null ? null : new Decimal(opening.unitRate.toString());
        const value = rate ? new Decimal(opening.change.toString()).times(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP) : null;
        return {
          Date: formatDateOnly(opening.date),
          Product: opening.product?.name ?? "Unknown",
          Colour: opening.product?.color ?? "",
          Pieces: opening.change.toString(),
          "Cost per piece": rate ? money(rate) : "",
          Value: value ? money(value) : "estimated",
          Note: opening.note ?? ""
        };
      });
      return csvResponse(serializeCsv(headers, rows), `opening-stock-cost-${dateSuffix}.csv`);
    }

    return new NextResponse("Unknown report.", { status: 404 });
  } catch {
    return new NextResponse("Could not export the report.", { status: 500 });
  }
}
