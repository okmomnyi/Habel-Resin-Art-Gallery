import { z } from "zod";
import { prisma } from "@/lib/db";

const optionSchema = z.object({
  code: z.string().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(1).max(80),
  amount: z.string().regex(/^(0|[1-9]\d{0,9})(?:\.\d{1,2})?$/),
  estimatedDays: z.number().int().positive().max(90).optional(),
  provider: z.string().trim().min(1).max(80).default("Manual booking"),
});

export type ConfiguredShippingOption = z.infer<typeof optionSchema>;

function environmentShippingOptions(): ConfiguredShippingOption[] {
  const raw = process.env.CHECKOUT_SHIPPING_OPTIONS_JSON;
  if (!raw?.trim()) return [];
  try {
    const parsed = z.array(optionSchema).max(20).parse(JSON.parse(raw));
    const codes = new Set<string>();
    for (const option of parsed) {
      if (codes.has(option.code)) return [];
      codes.add(option.code);
    }
    return parsed;
  } catch {
    return [];
  }
}

/** Active admin-managed rates take precedence; environment JSON remains a bootstrap fallback until the first option is saved. */
export async function getConfiguredShippingOptions(): Promise<ConfiguredShippingOption[]> {
  const [optionCount, active] = await Promise.all([
    prisma.shippingOption.count(),
    prisma.shippingOption.findMany({ where: { isActive: true }, orderBy: [{ displayOrder: "asc" }, { name: "asc" }] }),
  ]);
  if (optionCount > 0) return active.map((option) => ({ code: option.code, name: option.name, amount: option.amount.toFixed(2), estimatedDays: option.estimatedDays ?? undefined, provider: option.provider }));
  return environmentShippingOptions();
}
