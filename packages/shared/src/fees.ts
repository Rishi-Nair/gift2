import type { Currency } from "./types";

/**
 * Card pricing per currency, in minor units (pence / cents).
 * Source: Stripe public pricing, checked 10 Dec 2026.
 *   UK standard cards: 1.5% + 20p   https://stripe.com/gb/pricing
 *   US cards:          2.9% + 30c   https://stripe.com/en-us/connect/pricing
 * Keep these in config so they can change without an app release later.
 */
export interface CardPricing {
  percent: number; // e.g. 0.015 for 1.5%
  fixedMinor: number; // e.g. 20 for 20p
}

export const CARD_PRICING: Record<Currency, CardPricing> = {
  GBP: { percent: 0.015, fixedMinor: 20 },
  USD: { percent: 0.029, fixedMinor: 30 },
};

/** Smallest gift a guest can give, in minor units. */
export const MIN_GIFT_MINOR: Record<Currency, number> = {
  GBP: 100,
  USD: 100,
};

/** One whole pound or dollar, in minor units. */
const UNIT = 100;

export interface CheckoutInput {
  currency: Currency;
  /** What the guest wants the recipient to get, in minor units. */
  giftMinor: number;
  /** Optional tip for the app, in minor units. Defaults to 0. */
  tipMinor?: number;
  /**
   * The least the app should keep from each payment after the card fee,
   * in minor units. Defaults to 0. Raise it to cover payout costs.
   */
  minPlatformMarginMinor?: number;
  pricing?: CardPricing;
}

export interface CheckoutBreakdown {
  currency: Currency;
  /** Goes to the recipient in full. */
  giftMinor: number;
  /** "Card fee and service": the round-up on top of the gift. */
  serviceFeeMinor: number;
  tipMinor: number;
  /** What the guest is charged. */
  totalMinor: number;
  /** Estimated card processing fee on the total. */
  estimatedCardFeeMinor: number;
  /** What the app keeps after the card fee (service fee + tip − card fee). */
  platformMarginMinor: number;
}

export function estimateCardFee(totalMinor: number, pricing: CardPricing): number {
  return Math.round(totalMinor * pricing.percent + pricing.fixedMinor);
}

function assertWholeMinor(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a whole, non-negative number of minor units`);
  }
}

/**
 * Works out what a guest pays for a gift.
 *
 * The gift plus the "card fee and service" is rounded up to the next whole
 * pound or dollar, so that the recipient gets the full gift, the card fee is
 * covered, and the app keeps what is left. The tip is added on top.
 */
export function calculateCheckout(input: CheckoutInput): CheckoutBreakdown {
  const pricing = input.pricing ?? CARD_PRICING[input.currency];
  const tipMinor = input.tipMinor ?? 0;
  const minMargin = input.minPlatformMarginMinor ?? 0;

  assertWholeMinor("giftMinor", input.giftMinor);
  assertWholeMinor("tipMinor", tipMinor);
  assertWholeMinor("minPlatformMarginMinor", minMargin);
  if (input.giftMinor < MIN_GIFT_MINOR[input.currency]) {
    throw new RangeError(
      `giftMinor must be at least ${MIN_GIFT_MINOR[input.currency]} for ${input.currency}`,
    );
  }

  // Start at the next whole unit strictly above the gift, so there is always
  // a visible service fee, then step up until the margin target is met.
  let roundedMinor = (Math.floor(input.giftMinor / UNIT) + 1) * UNIT;
  for (;;) {
    const totalMinor = roundedMinor + tipMinor;
    const cardFee = estimateCardFee(totalMinor, pricing);
    const margin = roundedMinor - input.giftMinor + tipMinor - cardFee;
    if (margin >= minMargin) {
      return {
        currency: input.currency,
        giftMinor: input.giftMinor,
        serviceFeeMinor: roundedMinor - input.giftMinor,
        tipMinor,
        totalMinor,
        estimatedCardFeeMinor: cardFee,
        platformMarginMinor: margin,
      };
    }
    roundedMinor += UNIT;
  }
}

export function formatMoney(minor: number, currency: Currency, locale?: string): string {
  return new Intl.NumberFormat(locale ?? (currency === "GBP" ? "en-GB" : "en-US"), {
    style: "currency",
    currency,
  }).format(minor / UNIT);
}
