import { describe, expect, it } from "vitest";
import { amountInWords, integerInIndianWords } from "../src/lib/words";

describe("Indian amount in words", () => {
  it("handles zero and small amounts", () => {
    expect(amountInWords("0")).toBe("Rupees Zero Only");
    expect(amountInWords("1")).toBe("Rupees One Only");
    expect(amountInWords("19.5")).toBe("Rupees Nineteen and Fifty Paise Only");
  });

  it("uses Indian grouping for thousands and lakhs", () => {
    expect(integerInIndianWords(1250)).toBe("One Thousand Two Hundred Fifty");
    expect(integerInIndianWords(100000)).toBe("One Lakh");
    expect(integerInIndianWords(12345678)).toBe(
      "One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight"
    );
  });

  it("includes paise when present", () => {
    expect(amountInWords("12345678.90")).toBe(
      "Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Ninety Paise Only"
    );
    expect(amountInWords("1250.5")).toBe("Rupees One Thousand Two Hundred Fifty and Fifty Paise Only");
  });
});
