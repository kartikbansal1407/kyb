import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session";
import { serializeCsv } from "@/lib/csv";
import {
  financialYearStartDate,
  formatDateOnly,
  parseDateOnly,
  todayDateOnly
} from "@/lib/dates";
import { loadGstSummary, loadPartyLedger, loadStockHistory, loadWastage } from "@/lib/reports";

export const dynamic = "force-dynamic";

function csvResponse(csv: string, filename: string): NextResponse {
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`
    }
  });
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
    if (report === "party-ledger") {
      const partyId = url.searchParams.get("party");
      if (!partyId) return new NextResponse("Missing party.", { status: 400 });
      const ledger = await loadPartyLedger(partyId);
      if (!ledger) return new NextResponse("Party not found.", { status: 404 });
      const headers = ["Date", "Description", "Reference", "GST amount", "Non-GST amount", "GST balance", "Non-GST balance"];
      const rows = ledger.rows.map((row) => ({
        Date: formatDateOnly(row.date),
        Description: row.description,
        Reference: row.ref ?? "",
        "GST amount": row.gstAmount.toFixed(2),
        "Non-GST amount": row.nonGstAmount.toFixed(2),
        "GST balance": row.gstBalance.toFixed(2),
        "Non-GST balance": row.nonGstBalance.toFixed(2)
      }));
      return csvResponse(serializeCsv(headers, rows), `party-ledger-${dateSuffix}.csv`);
    }

    if (report === "stock-history") {
      const target = url.searchParams.get("target") === "product" ? "product" : "material";
      const id = url.searchParams.get("id");
      if (!id) return new NextResponse("Missing item.", { status: 400 });
      const history = await loadStockHistory(target, id);
      if (!history) return new NextResponse("Item not found.", { status: 404 });
      const headers = ["Date", "Reason", "Reference type", "Reference ID", "Change", "Balance", "Unit"];
      const rows = history.rows.map((row) => ({
        Date: formatDateOnly(row.date),
        Reason: row.reason,
        "Reference type": row.refType,
        "Reference ID": row.refId,
        Change: row.change.toFixed(3),
        Balance: row.balance.toFixed(3),
        Unit: history.unit
      }));
      return csvResponse(serializeCsv(headers, rows), `stock-history-${dateSuffix}.csv`);
    }

    if (report === "gst-summary") {
      let from = financialYearStartDate(today);
      let to = today;
      const fromParam = url.searchParams.get("from");
      const toParam = url.searchParams.get("to");
      if (fromParam) from = parseDateOnly(fromParam);
      if (toParam) to = parseDateOnly(toParam);
      if (from.getTime() > to.getTime()) {
        const swap = from;
        from = to;
        to = swap;
      }
      const summary = await loadGstSummary(from, to);
      const headers = ["Kind", "Month", "Rate %", "Taxable", "CGST", "SGST", "IGST", "Total tax", "Number", "Party"];
      const taxRows = [
        ...summary.output.map((row) => ({
          Kind: "OUTPUT",
          Month: row.month,
          "Rate %": row.ratePercent.toFixed(0),
          Taxable: row.taxable.toFixed(2),
          CGST: row.cgst.toFixed(2),
          SGST: row.sgst.toFixed(2),
          IGST: row.igst.toFixed(2),
          "Total tax": row.totalTax.toFixed(2),
          Number: "",
          Party: ""
        })),
        ...summary.input.map((row) => ({
          Kind: "INPUT",
          Month: row.month,
          "Rate %": row.ratePercent.toFixed(0),
          Taxable: row.taxable.toFixed(2),
          CGST: row.cgst.toFixed(2),
          SGST: row.sgst.toFixed(2),
          IGST: row.igst.toFixed(2),
          "Total tax": row.totalTax.toFixed(2),
          Number: "",
          Party: ""
        })),
        ...summary.nonGstBills.map((bill) => ({
          Kind: bill.kind === "SALE" ? "NON-GST SALE" : "NON-GST PURCHASE",
          Month: formatDateOnly(bill.date).slice(0, 7),
          "Rate %": "",
          Taxable: bill.grandTotal.toFixed(2),
          CGST: "",
          SGST: "",
          IGST: "",
          "Total tax": "",
          Number: bill.number,
          Party: bill.partyName
        }))
      ];
      return csvResponse(serializeCsv(headers, taxRows), `gst-summary-${dateSuffix}.csv`);
    }

    if (report === "wastage") {
      const { summary } = await loadWastage();
      const headers = ["Material", "Unit", "Used", "Wastage", "Waste %"];
      const rows = summary.map((row) => ({
        Material: row.name,
        Unit: row.unit,
        Used: row.used.toFixed(3),
        Wastage: row.wastage.toFixed(3),
        "Waste %": row.wastePercent.toFixed(2)
      }));
      return csvResponse(serializeCsv(headers, rows), `wastage-${dateSuffix}.csv`);
    }

    if (report === "audit") {
      const entity = (url.searchParams.get("entity") ?? "").trim();
      const action = url.searchParams.get("action") ?? "";
      const entries = await prisma.auditLog.findMany({
        where: {
          ...(entity ? { entity: { contains: entity, mode: "insensitive" as const } } : {}),
          ...(action ? { action: action as never } : {})
        },
        orderBy: { createdAt: "desc" },
        take: 5000
      });
      const headers = ["When", "Action", "Entity", "Entity ID", "Before", "After"];
      const rows = entries.map((entry) => ({
        When: entry.createdAt.toISOString(),
        Action: entry.action,
        Entity: entry.entity,
        "Entity ID": entry.entityId ?? "",
        Before: entry.before ?? "",
        After: entry.after ?? ""
      }));
      return csvResponse(serializeCsv(headers, rows), `audit-${dateSuffix}.csv`);
    }

    return new NextResponse("Unknown report.", { status: 404 });
  } catch {
    return new NextResponse("Could not export the report.", { status: 500 });
  }
}
