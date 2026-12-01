import { z } from "zod";

const slug = z.string().trim().min(2).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const money = z.string().regex(/^(0|[1-9]\d{0,9})(?:\.\d{1,2})?$/);
const optionalText = z.string().trim().max(5000).optional().nullable();

const categoryFields = {
  name: z.string().trim().min(2).max(100), slug, description: z.string().trim().max(1000).optional(), imageAlt: z.string().trim().max(200).optional(),
  displayOrder: z.number().int().min(0).max(10000), isActive: z.boolean(),
};
export const categoryCreateSchema = z.object({
  ...categoryFields, displayOrder: categoryFields.displayOrder.default(0), isActive: categoryFields.isActive.default(true),
});
export const categoryPatchSchema = z.object(categoryFields).partial().strict().refine((data) => Object.keys(data).length > 0, "At least one field is required");

export const couponCreateSchema = z.object({
  code: z.string().trim().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/).transform((value) => value.toUpperCase()),
  discountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]),
  discountValue: money,
  minimumOrderValue: money.optional(),
  maximumDiscount: money.optional(),
  startAt: z.string().datetime(),
  expiresAt: z.string().datetime().optional(),
  usageLimit: z.number().int().min(1).max(1000000).optional(),
  perCustomerLimit: z.number().int().min(1).max(100000).optional(),
}).superRefine((value, context) => {
  const numericValue = Number(value.discountValue);
  if (numericValue <= 0 || (value.discountType === "PERCENTAGE" && numericValue > 100)) {
    context.addIssue({ code: "custom", path: ["discountValue"], message: "Enter a positive discount; percentages cannot exceed 100." });
  }
  if (value.expiresAt && new Date(value.expiresAt) <= new Date(value.startAt)) {
    context.addIssue({ code: "custom", path: ["expiresAt"], message: "Expiry must be after the start date." });
  }
});
export const couponPatchSchema = z.union([
  z.object({ isActive: z.boolean() }).strict(),
  z.object({ published: z.boolean() }).strict(),
]);

const productFieldsSchema = z.object({
  name: z.string().trim().min(2).max(160), slug, description: z.string().trim().min(10).max(10000),
  productType: z.enum(["READY_MADE", "MADE_TO_ORDER"]), price: money, compareAtPrice: money.optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(), sku: z.string().trim().min(2).max(80),
  dimensions: optionalText, materials: optionalText, careInstructions: optionalText,
  preparationDays: z.number().int().min(0).max(365).optional().nullable(), stockTrackingEnabled: z.boolean().default(true),
  fragile: z.boolean().default(false), packagingInstructions: optionalText, isPublished: z.boolean().default(false), featured: z.boolean().default(false), initialStock: z.number().int().min(0).max(100000).default(0),
});
export const productCreateSchema = productFieldsSchema.refine((data) => data.initialStock === 0 || (data.productType === "READY_MADE" && data.stockTrackingEnabled), { message: "Initial stock requires a stock-tracked ready-made product", path: ["initialStock"] });
export const productPatchSchema = productFieldsSchema.omit({ initialStock: true }).partial().refine((data) => Object.keys(data).length > 0, "At least one field is required");
export const stockAdjustmentSchema = z.object({ delta: z.number().int().min(-100000).max(100000).refine((value) => value !== 0), reason: z.string().trim().min(3).max(300), variantId: z.string().uuid().optional().nullable() });
export const orderStatusSchema = z.object({ status: z.enum(["PROCESSING", "READY_FOR_DISPATCH", "DISPATCHED", "DELIVERED", "CANCELLED"]), note: z.string().trim().max(500).optional() });
export const manualShipmentSchema = z.object({
  shipmentId: z.string().uuid().optional(), courierName: z.string().trim().min(2).max(100), deliveryCost: money,
  trackingNumber: z.string().trim().max(100).optional(), trackingUrl: z.string().url().max(2000).optional(),
  dispatchedAt: z.string().datetime().optional(), status: z.enum(["PENDING", "READY_FOR_DISPATCH", "BOOKED", "DISPATCHED", "IN_TRANSIT", "DELIVERED", "FAILED", "CANCELLED", "RETURNED"]),
  proofOfDeliveryUrl: z.string().url().max(2000).optional(),
});
export const externalSaleSchema = z.object({
  channel: z.enum(["INSTAGRAM", "FACEBOOK", "WHATSAPP", "EXHIBITION", "PHYSICAL_SHOP", "DIRECT_SALE", "OTHER"]),
  soldAt: z.string().datetime(), notes: z.string().trim().max(1000).optional(),
  items: z.array(z.object({ productId: z.string().uuid(), variantId: z.string().uuid().optional().nullable(), quantity: z.number().int().min(1).max(1000), unitPrice: money })).min(1).max(50),
});
export const customRequestCreateSchema = z.object({
  artworkType: z.string().trim().min(2).max(100), description: z.string().trim().min(15).max(5000),
  preferredDimensions: z.string().trim().max(200).optional(), preferredColours: z.string().trim().max(300).optional(),
  budgetMin: money.optional(), budgetMax: money.optional(), deliveryLocation: z.string().trim().min(2).max(300), additionalNotes: z.string().trim().max(2000).optional(),
  // Only server-processed multipart files may be attached; do not accept caller-supplied storage keys.
  attachments: z.never().optional(),
});
export const quoteCreateSchema = z.object({ description: z.string().trim().min(5).max(3000), amount: money.refine((value) => Number(value) > 0, "Artwork amount must be greater than zero"), deliveryAmount: money, preparationDays: z.number().int().min(1).max(365), deliveryTerms: z.string().trim().min(5).max(1000), specialConditions: z.string().trim().max(2000).optional(), expiresAt: z.string().datetime() });
export const customRequestStatusSchema = z.object({ status: z.enum(["UNDER_REVIEW", "NEEDS_INFORMATION", "CANCELLED", "DECLINED"]), note: z.string().trim().max(500).optional() })
  .refine(input => input.status !== "DECLINED" || (input.note?.length ?? 0) >= 5, { message: "Give the customer a reason (5–500 characters).", path: ["note"] });
export const returnRequestCreateSchema = z.object({ orderId: z.string().uuid(), reason: z.enum(["DAMAGED_DELIVERY", "WRONG_ITEM", "MISSING_ITEM", "DESCRIPTION_MISMATCH", "OTHER"]), description: z.string().trim().min(10).max(3000), photos: z.never().optional() });
const refundReference = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9-]{4,63}$/, "Enter the M-Pesa refund transaction reference.");
export const lateRefundSchema = z.object({ refundReference, refundSentConfirmed: z.literal(true) }).strict();
export const returnResolutionSchema = z.object({ status: z.enum(["UNDER_REVIEW", "NEEDS_INFORMATION", "APPROVED", "REJECTED", "REPLACEMENT_ARRANGED", "REFUND_RECORDED", "RESOLVED"]), decision: z.string().trim().max(1000).optional(), resolution: z.string().trim().max(1000).optional(), refundAmount: money.optional(), refundReference: refundReference.optional(), refundSentConfirmed: z.boolean().optional() }).refine(
  value => value.status === "REFUND_RECORDED" ? Boolean(value.refundAmount && value.refundReference && value.refundSentConfirmed) : !value.refundAmount && !value.refundReference && !value.refundSentConfirmed,
  { message: "Only enter refund details when recording money already sent. Include the amount and M-Pesa refund reference and confirm the transfer.", path: ["refundSentConfirmed"] });
