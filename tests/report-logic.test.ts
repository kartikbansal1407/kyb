import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import {
  buildPartyLedger,
  monthKey,
  openingReceivable,
  runningStock,
  summarizeGst,
  summarizeWastage
} from "../src/lib/report-logic";
import { parseDateOnly } from "../src/lib/dates";
import { serializeCsv } from "../src/lib/csv";

function day(value: string): Date {
  return parseDateOnly(value);
}

describe("party ledger", () => {
  it("signs opening balances by side", () => {
    const owed = openingReceivable("THEY_OWE_ME", { gst: "500", nonGst: "100" });
    const owing = openingReceivable("I_OWE_THEM", { gst: "500", nonGst: "100" });
    expect(new Decimal(owed.gst).toFixed(2)).toBe("500.00");
    expect(new Decimal(owing.gst).toFixed(2)).toBe("-500.00");
  });

  it("starts with the opening row and keeps bucket balances", () => {
    const rows = buildPartyLedger(
      { date: day("2026-04-01"), gst: "1000.00", nonGst: "-200.00" },
      [
        {
          date: day("2026-04-10"),
          createdAt: new Date("2026-04-10T10:00:00Z"),
          description: "Sale A",
          ref: "KYB/2026-27/0001",
          gstAmount: "590.00",
          nonGstAmount: "0"
        },
        {
          date: day("2026-04-10"),
          createdAt: new Date("2026-04-10T09:00:00Z"),
          description: "Payment received",
          ref: null,
          gstAmount: "-200.00",
          nonGstAmount: "50.00"
        }
      ]
    );

    expect(rows.map((row) => row.description)).toEqual([
      "Opening balance",
      "Payment received",
      "Sale A"
    ]);
    expect(rows[0]!.gstBalance.toFixed(2)).toBe("1000.00");
    expect(rows[1]!.gstBalance.toFixed(2)).toBe("800.00");
    expect(rows[1]!.nonGstBalance.toFixed(2)).toBe("-150.00");
    expect(rows[2]!.gstBalance.toFixed(2)).toBe("1390.00");
    expect(rows[2]!.nonGstBalance.toFixed(2)).toBe("-150.00");
  });
});

describe("GST summary", () => {
  it("groups output tax by month and rate", () => {
    const rows = summarizeGst([
      { month: "2026-04", ratePercent: 18, taxable: "100", cgst: "9", sgst: "9", igst: "0" },
      { month: "2026-04", ratePercent: 18, taxable: "50", cgst: "4.5", sgst: "4.5", igst: "0" },
      { month: "2026-05", ratePercent: 5, taxable: "200", cgst: "0", sgst: "0", igst: "10" }
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0]!.month).toBe("2026-04");
    expect(rows[0]!.taxable.toFixed(2)).toBe("150.00");
    expect(rows[0]!.totalTax.toFixed(2)).toBe("27.00");
    expect(rows[1]!.igst.toFixed(2)).toBe("10.00");
  });

  it("builds month keys from date-only values", () => {
    expect(monthKey(day("2026-01-05"))).toBe("2026-01");
  });
});

describe("wastage summary", () => {
  it("sums per material and computes the waste percentage", () => {
    const rows = summarizeWastage([
      { materialId: "m1", name: "Bamboo", unit: "KG", used: "100", wastage: "5" },
      { materialId: "m1", name: "Bamboo", unit: "KG", used: "100", wastage: "10" },
      { materialId: "m2", name: "Wire", unit: "METRE", used: "0", wastage: "0" }
    ]);

    expect(rows[0]!.name).toBe("Bamboo");
    expect(rows[0]!.used.toFixed(2)).toBe("200.00");
    expect(rows[0]!.wastage.toFixed(2)).toBe("15.00");
    expect(rows[0]!.wastePercent.toFixed(2)).toBe("7.50");
    expect(rows[1]!.wastePercent.toFixed(2)).toBe("0.00");
  });
});

describe("stock history", () => {
  it("orders movements and keeps a running balance", () => {
    const rows = runningStock([
      {
        date: day("2026-04-02"),
        createdAt: new Date("2026-04-02T10:00:00Z"),
        change: "-30",
        reason: "SALE",
        refType: "SALE",
        refId: "s1"
      },
      {
        date: day("2026-04-01"),
        createdAt: new Date("2026-04-01T10:00:00Z"),
        change: "100",
        reason: "PURCHASE",
        refType: "PURCHASE",
        refId: "p1"
      }
    ]);

    expect(rows.map((row) => row.balance.toFixed(2))).toEqual(["100.00", "70.00"]);
  });
});

describe("application CSV", () => {
  it("matches the export rules used by the CLI", () => {
    const csv = serializeCsv(["name", "value"], [
      { name: "plain, name", value: "=1+1" },
      { name: "normal", value: "-100.00" }
    ]);
    expect(csv).toBe('\uFEFF"name","value"\r\n"plain, name","\'=1+1"\r\n"normal","\'-100.00"\r\n');
  });
});
