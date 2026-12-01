import { applyPercentDiscount, calculateVat, formatKes } from "../orders/money.ts";

export type DiscountRule =
  | { kind: "PERCENTAGE"; valueBasisPoints: number; maximumDiscount?: bigint }
  | { kind: "FIXED_AMOUNT"; value: bigint };

export function calculateDiscount(eligibleAmount: bigint, rule?: DiscountRule): bigint {
  if (eligibleAmount < 0n) throw new RangeError("Eligible amount cannot be negative");
  if (!rule) return 0n;
  if (rule.kind === "PERCENTAGE") return applyPercentDiscount(eligibleAmount, rule.valueBasisPoints, rule.maximumDiscount);
  return rule.value < 0n ? 0n : rule.value > eligibleAmount ? eligibleAmount : rule.value;
}

export function allocateAmount(total: bigint, weights: readonly bigint[]): bigint[] {
  if (total < 0n || weights.some((weight) => weight < 0n)) throw new RangeError("Amounts cannot be negative");
  const denominator = weights.reduce((sum, weight) => sum + weight, 0n);
  if (weights.length === 0) return [];
  if (denominator === 0n) return weights.map((_, index) => index === 0 ? total : 0n);
  const shares = weights.map((weight) => (total * weight) / denominator);
  let remainder = total - shares.reduce((sum, share) => sum + share, 0n);
  for (let index = 0; remainder > 0n; index++) {
    if (weights[index] === 0n) continue;
    shares[index] += 1n;
    remainder -= 1n;
  }
  return shares;
}

export function calculateCheckoutTotals(input: {
  subtotal: bigint;
  discount: bigint;
  shipping: bigint;
  vatRateBasisPoints: number;
  vatRegistered: boolean;
  pricesInclusive: boolean;
}): { taxableAmount: bigint; taxAmount: bigint; total: bigint } {
  if (input.subtotal < 0n || input.discount < 0n || input.discount > input.subtotal || input.shipping < 0n) throw new RangeError("Invalid checkout amounts");
  const netPrice = input.subtotal - input.discount + input.shipping;
  const taxAmount = input.vatRegistered ? calculateVat(netPrice, input.vatRateBasisPoints, input.pricesInclusive) : 0n;
  const taxableAmount = input.pricesInclusive ? netPrice - taxAmount : netPrice;
  const total = taxableAmount + taxAmount;
  return { taxableAmount, taxAmount, total };
}

export class UnpayableTotalError extends Error {
  readonly code = "UNPAYABLE_TOTAL";
  constructor(total: bigint) {
    super(`The total is KSh ${formatKes(total)}. M-Pesa needs a positive whole-shilling total. Change the cart or coupon, or ask the studio to revise the quotation. No order has been placed.`);
  }
}

export function requirePayableTotal(total: bigint) {
  if (total < 100n || total % 100n !== 0n) throw new UnpayableTotalError(total);
}

export function decimalPercentageToBasisPoints(value: { toFixed: (digits?: number) => string }): number {
  const fixed = value.toFixed(2);
  const match = /^(0|[1-9]\d{0,2})(?:\.(\d{1,2}))?$/.exec(fixed);
  if (!match) throw new RangeError("Invalid tax rate");
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0") || "0");
}

export function minorUnitsToDecimal(amount: bigint): string {
  return formatKes(amount);
}
