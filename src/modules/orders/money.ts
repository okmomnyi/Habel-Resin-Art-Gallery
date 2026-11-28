/** Integer minor-unit money helpers. Inputs are decimal strings; JS floats are rejected. */
export type MinorUnits = bigint & { readonly __minorUnits: unique symbol };

const AMOUNT_PATTERN = /^(0|[1-9]\d{0,9})(?:\.(\d{1,2}))?$/;

export function parseKes(value: string): MinorUnits {
  if (typeof value !== "string") throw new TypeError("Amount must be a decimal string");
  const match = AMOUNT_PATTERN.exec(value);
  if (!match) throw new RangeError("Amount must be a non-negative KES amount with at most two decimal places");
  const cents = BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  return cents as MinorUnits;
}

export function formatKes(value: bigint): string {
  if (value < 0n) throw new RangeError("Money cannot be negative");
  return `${value / 100n}.${(value % 100n).toString().padStart(2, "0")}`;
}

export function multiplyKes(unitPrice: bigint, quantity: number): bigint {
  if (unitPrice < 0n || !Number.isSafeInteger(quantity) || quantity < 1) throw new RangeError("Invalid price or quantity");
  return unitPrice * BigInt(quantity);
}

/** VAT represented in basis points (16% = 1600). Round half up to the nearest cent. */
export function calculateVat(amount: bigint, rateBasisPoints: number, inclusive: boolean): bigint {
  if (amount < 0n || !Number.isInteger(rateBasisPoints) || rateBasisPoints < 0 || rateBasisPoints > 10000) {
    throw new RangeError("Invalid amount or tax rate");
  }
  if (rateBasisPoints === 0) return 0n;
  const numerator = inclusive ? amount * BigInt(rateBasisPoints) : amount * BigInt(rateBasisPoints);
  const denominator = inclusive ? BigInt(10000 + rateBasisPoints) : 10000n;
  return (numerator + denominator / 2n) / denominator;
}

export function applyPercentDiscount(amount: bigint, rateBasisPoints: number, maximum?: bigint): bigint {
  if (amount < 0n || !Number.isInteger(rateBasisPoints) || rateBasisPoints < 0 || rateBasisPoints > 10000) {
    throw new RangeError("Invalid amount or discount rate");
  }
  const discount = (amount * BigInt(rateBasisPoints) + 5000n) / 10000n;
  return maximum !== undefined && maximum < discount ? maximum : discount;
}
