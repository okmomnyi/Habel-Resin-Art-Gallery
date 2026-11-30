import "server-only";
import PDFDocument from "pdfkit";
import { S3ServiceException } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/db";
import { readCustomerFile, writeCustomerFile } from "@/modules/storage/customer-files";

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
  let bytes = await readCustomerFile(archiveId);
  if (!bytes) {
    const pdf = new PDFDocument({ size: "A4", margin: 48, info: { Title: `Payment receipt ${order.orderNumber}`, Author: "Habel Resin Art Gallery" } });
    const render = new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      pdf.on("data", chunk => chunks.push(chunk)); pdf.once("error", reject);
      pdf.once("end", () => resolve(Buffer.concat(chunks)));
    });
    const money = (amount: { toFixed: (digits: number) => string }) => `${payment.currency} ${amount.toFixed(2)}`;
    pdf.fontSize(22).text("Habel Resin Art Gallery").moveDown(0.5).fontSize(16).text("Payment receipt").moveDown();
    pdf.fontSize(11).text(`Order: ${order.orderNumber}`).text(`Buyer: ${order.user.name}`).text(`Confirmed: ${payment.paidAt.toISOString()} (UTC)`)
      .text(`Payment: ${payment.paymentMethod} / ${payment.providerReference ?? payment.id}`).moveDown();
    for (const item of order.items) pdf.text(`${item.quantity} x ${item.productNameSnapshot}   |   ${money(item.unitPrice)} each`);
    pdf.moveDown().text(`Subtotal: ${money(order.subtotal)}`).text(`Discount: ${money(order.discountAmount)}`).text(`Delivery: ${money(order.shippingAmount)}`);
    if (order.taxRegistrationStatusSnapshot) pdf.text(`VAT${order.taxInclusive ? " (included)" : ""}: ${money(order.taxAmount)}`);
    pdf.moveDown().fontSize(15).text(`Amount received: ${money(payment.amount)}`).moveDown().fontSize(10)
      .text(late ? "Payment received after the reservation closed. This is not a fulfilment confirmation. Contact the studio about your refund review." : "Keep this receipt and quote your order number when contacting the studio.");
    pdf.end();
    bytes = await render;
    try { await writeCustomerFile(archiveId, bytes); }
    catch (error) {
      if (!(error instanceof S3ServiceException && error.$metadata.httpStatusCode === 412)) throw error;
      const archived = await readCustomerFile(archiveId);
      if (!archived) throw new Error("Receipt archive unavailable after concurrent write");
      bytes = archived;
    }
  }
  return { bytes, filename, orderNumber: order.orderNumber, recipient: order.user, late };
}
