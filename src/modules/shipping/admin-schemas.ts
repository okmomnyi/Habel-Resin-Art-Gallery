import { z } from "zod";

const code = z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/);
const amount = z.string().regex(/^(0|[1-9]\d{0,8})(?:\.\d{1,2})?$/);
const fields = {
  code, name: z.string().trim().min(2).max(100), amount,
  estimatedDays: z.number().int().positive().max(90).optional(),
  provider: z.string().trim().min(2).max(80),
  displayOrder: z.number().int().min(0).max(10000),
  isActive: z.boolean(),
};
export const shippingCreateSchema = z.object({
  ...fields,
  displayOrder: fields.displayOrder.default(0),
  isActive: fields.isActive.default(true),
}).strict();
export const shippingPatchSchema = z.object(fields).partial().strict().refine((value) => Object.keys(value).length > 0, "At least one field is required");
