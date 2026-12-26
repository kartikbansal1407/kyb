import { describe, expect, it } from "vitest";
import { serializeCsv } from "../scripts/csv.mjs";

describe("CSV export", () => {
  it("adds a BOM, quotes cells, and neutralizes formula-leading values", () => {
    const csv = serializeCsv(["name", "value"], [
      { name: "plain, name", value: "=1+1" },
      { name: "normal", value: "-100.00" }
    ]);

    expect(csv).toBe('\uFEFF"name","value"\r\n"plain, name","\'=1+1"\r\n"normal","\'-100.00"\r\n');
  });
});
