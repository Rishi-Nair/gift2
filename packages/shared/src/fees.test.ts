import { describe, expect, it } from "vitest";
import { calculateCheckout, formatMoney } from "./fees";

describe("calculateCheckout", () => {
  it("rounds a £20 UK gift up to £21", () => {
    const b = calculateCheckout({ currency: "GBP", giftMinor: 2000 });
    expect(b.totalMinor).toBe(2100);
    expect(b.serviceFeeMinor).toBe(100);
    expect(b.estimatedCardFeeMinor).toBe(52); // 1.5% of 2100 + 20 = 51.5 → 52
    expect(b.platformMarginMinor).toBe(48);
  });

  it("rounds a $20 US gift up to $21 with a thin margin", () => {
    const b = calculateCheckout({ currency: "USD", giftMinor: 2000 });
    expect(b.totalMinor).toBe(2100);
    expect(b.estimatedCardFeeMinor).toBe(91); // 2.9% of 2100 + 30 = 90.9 → 91
    expect(b.platformMarginMinor).toBe(9);
  });

  it("steps up a whole unit when a minimum margin is set", () => {
    const b = calculateCheckout({ currency: "USD", giftMinor: 2000, minPlatformMarginMinor: 50 });
    expect(b.totalMinor).toBe(2200);
    expect(b.serviceFeeMinor).toBe(200);
    expect(b.platformMarginMinor).toBeGreaterThanOrEqual(50);
  });

  it("never lets the card fee eat into the gift, across many amounts", () => {
    for (const currency of ["GBP", "USD"] as const) {
      for (let gift = 100; gift <= 200000; gift += 37) {
        const b = calculateCheckout({ currency, giftMinor: gift });
        expect(b.totalMinor - b.tipMinor - b.estimatedCardFeeMinor).toBeGreaterThanOrEqual(gift);
        expect(b.totalMinor % 100).toBe(0);
        expect(b.serviceFeeMinor).toBeGreaterThan(0);
      }
    }
  });

  it("adds the tip on top and counts it in the margin", () => {
    const b = calculateCheckout({ currency: "GBP", giftMinor: 2000, tipMinor: 200 });
    expect(b.totalMinor).toBe(2300);
    expect(b.tipMinor).toBe(200);
    expect(b.platformMarginMinor).toBe(2300 - 2000 - b.estimatedCardFeeMinor);
  });

  it("handles a gift with pence", () => {
    const b = calculateCheckout({ currency: "GBP", giftMinor: 2050 });
    expect(b.totalMinor).toBe(2200);
    expect(b.giftMinor).toBe(2050);
  });

  it("rejects gifts below the minimum and bad input", () => {
    expect(() => calculateCheckout({ currency: "GBP", giftMinor: 50 })).toThrow(RangeError);
    expect(() => calculateCheckout({ currency: "GBP", giftMinor: 20.5 })).toThrow(RangeError);
    expect(() => calculateCheckout({ currency: "GBP", giftMinor: 2000, tipMinor: -1 })).toThrow(RangeError);
  });
});

describe("formatMoney", () => {
  it("formats pounds and dollars", () => {
    expect(formatMoney(2100, "GBP")).toBe("£21.00");
    expect(formatMoney(2100, "USD")).toBe("$21.00");
  });
});
