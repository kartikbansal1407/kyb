import { describe, expect, it } from "vitest";
import { decimalSchema } from "../src/lib/schemas";

describe("decimalSchema", () => {
  it("accepts whole numbers when places is zero", () => {
    const schema = decimalSchema({ places: 0, max: "10", label: "Quantity" });
    expect(schema.safeParse("5").success).toBe(true);
    expect(schema.safeParse("5.0").success).toBe(false);
    expect(schema.safeParse("5.5").success).toBe(false);
    expect(schema.safeParse("").success).toBe(false);
  });

  it("still applies fixed precision above zero places", () => {
    const schema = decimalSchema({ places: 2, max: "10", label: "Amount" });
    expect(schema.safeParse("5.25").success).toBe(true);
    expect(schema.safeParse("5.255").success).toBe(false);
  });
});
