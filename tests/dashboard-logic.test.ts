import { describe, expect, it } from "vitest";
import {
  partyDue,
  stockValue,
  weightedAverageRate
} from "../src/lib/dashboard-logic";

describe("party balances in GST / non-GST buckets", () => {
  it("adds opening, bills and payments with the normal direction", () => {
    const due = partyDue({
      type: "CUSTOMER",
      openingGst: "100",
      openingNonGst: "50",
      openingSide: "THEY_OWE_ME",
      bills: { gst: "200", nonGst: "100" },
      payments: [{ amount: "80", bucket: "GST", direction: "IN" }]
    });
    expect(due.gst.toFixed(2)).toBe("220.00");
    expect(due.nonGst.toFixed(2)).toBe("150.00");
    expect(due.total.toFixed(2)).toBe("370.00");
  });

  it("a refund in the opposite direction increases the due in its bucket", () => {
    const due = partyDue({
      type: "CUSTOMER",
      openingGst: "100",
      openingNonGst: "50",
      openingSide: "THEY_OWE_ME",
      bills: { gst: "200", nonGst: "100" },
      payments: [
        { amount: "80", bucket: "GST", direction: "IN" },
        { amount: "30", bucket: "GST", direction: "OUT" }
      ]
    });
    expect(due.gst.toFixed(2)).toBe("250.00");
    expect(due.nonGst.toFixed(2)).toBe("150.00");
    expect(due.total.toFixed(2)).toBe("400.00");
  });

  it("uses the opening side and supplier direction", () => {
    const due = partyDue({
      type: "SUPPLIER",
      openingGst: "500",
      openingNonGst: "0",
      openingSide: "I_OWE_THEM",
      bills: { gst: "1000", nonGst: "300" },
      payments: [{ amount: "250", bucket: "GST", direction: "OUT" }]
    });
    expect(due.gst.toFixed(2)).toBe("250.00");
    expect(due.nonGst.toFixed(2)).toBe("300.00");
    expect(due.total.toFixed(2)).toBe("550.00");
  });
});

describe("stock value", () => {
  it("values a material stocked only by an OPENING adjustment", () => {
    const rate = weightedAverageRate({
      purchaseQty: 0,
      purchaseValue: 0,
      openingQty: "10",
      openingValue: "500"
    });
    expect(rate?.toFixed(2)).toBe("50.00");
    expect(stockValue("8", rate).toFixed(2)).toBe("400.00");
  });

  it("reports no rate when there is neither a purchase nor an opening rate", () => {
    const rate = weightedAverageRate({
      purchaseQty: 0,
      purchaseValue: 0,
      openingQty: 0,
      openingValue: 0
    });
    expect(rate).toBeNull();
    expect(stockValue("5", rate).toFixed(2)).toBe("0.00");
  });

  it("uses a weighted average across purchases and opening stock", () => {
    const rate = weightedAverageRate({
      purchaseQty: "10",
      purchaseValue: "1000",
      openingQty: "10",
      openingValue: "800"
    });
    expect(rate?.toFixed(2)).toBe("90.00");
    expect(stockValue("4", rate).toFixed(2)).toBe("360.00");
  });
});
