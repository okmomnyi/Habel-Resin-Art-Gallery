import "server-only";
import { S3ServiceException } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/db";
import { readCustomerFile, writeCustomerFile } from "@/modules/storage/customer-files";
import { renderFinancialDocument } from "./financial-document";

async function archivedDocument(id: string, render: () => Promise<Buffer>) {
  const existing = await readCustomerFile(id);
  if (existing) return existing;
  const bytes = await render();
  try { await writeCustomerFile(id, bytes); return bytes; }
  catch (error) {
    if (!(error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412)) throw error;
    const archived = await readCustomerFile(id);
    if (!archived) throw new Error("Document archive unavailable after concurrent write");
    return archived;
  }
}

/** Once archived, re-send the original bytes instead of regenerating a possibly different receipt. */
export async function paymentReceipt(paymentId: string, archiveId: string) {
  const payment = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, include: {
    order: { include: { user: { select: { name: true, email: true } }, items: { orderBy: { id: "asc" } } } },
    refunds: { where: { idempotencyKey: `late-payment:${paymentId}` }, select: { id: true } },
  } });
  if (!payment.paidAt || !["SUCCEEDED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status)) throw new Error("Receipt requires a verified payment");
  const { order } = payment;
  const late = payment.refunds.length > 0;
  const filename = `Receipt-${order.orderNumber}.pdf`;
  const date = payment.paidAt;
  const bytes = await archivedDocument(archiveId, () => renderFinancialDocument(order, { kind: "receipt", date, method: payment.paymentMethod, reference: payment.providerReference ?? payment.id, received: payment.amount, late }));
  return { bytes, filename, orderNumber: order.orderNumber, recipient: order.user, late };
}

export async function customOrderInvoice(orderId: string, customerId?: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId: customerId, quotation: { is: { status: "ACCEPTED" } } }, include: {
    user: { select: { name: true, email: true } }, items: { orderBy: { id: "asc" } },
    quotation: { include: { customRequest: { select: { trackingNumber: true } } } },
  } });
  const quote = order?.quotation;
  if (!order || !quote) return null;
  const bytes = await archivedDocument(order.id, () => renderFinancialDocument(order, { kind: "invoice",
    date: order.createdAt, tracking: quote.customRequest.trackingNumber, preparationDays: quote.preparationDays, deliveryTerms: quote.deliveryTerms, conditions: quote.specialConditions }));
  return { bytes, filename: `Invoice-${order.orderNumber}.pdf`, orderNumber: order.orderNumber, recipient: order.user, total: `${order.currency} ${order.totalAmount.toFixed(2)}` };
}
