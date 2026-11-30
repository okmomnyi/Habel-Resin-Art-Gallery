import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { brandName, brandTagline } from "../../lib/brand.ts";
import { appUrl } from "../../lib/app-url.ts";

type Amount = { toFixed: (digits: number) => string };
type Order = {
  orderNumber: string; currency: string; user: { name: string; email: string };
  items: { productNameSnapshot: string; quantity: number; unitPrice: Amount; totalAmount: Amount }[];
  subtotal: Amount; discountAmount: Amount; shippingAmount: Amount; taxAmount: Amount; taxRateSnapshot: Amount;
  taxRegistrationStatusSnapshot: boolean; taxInclusive: boolean; totalAmount: Amount;
};
type Details =
  | { kind: "receipt"; date: Date; method: string; reference: string; received: Amount; late: boolean }
  | { kind: "invoice"; date: Date; tracking: string; preparationDays: number; deliveryTerms: string; conditions: string | null };

export async function renderFinancialDocument(order: Order, details: Details): Promise<Buffer> {
  const receipt = details.kind === "receipt";
  const title = receipt ? "Payment receipt" : "Custom artwork invoice";
  const ref = `${receipt ? "Receipt" : "INV"}-${order.orderNumber}`;
  const contact = new URL("/contact", appUrl());
  const logo = await readFile(join(process.cwd(), "public", "brand", "monogram.png"));
  const pdf = new PDFDocument({ size: "A4", margins: { top: 118, bottom: 66, left: 48, right: 48 }, bufferPages: true,
    info: { Title: `${title} | ${order.orderNumber}`, Author: brandName, Subject: ref } });
  const bytes = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    pdf.on("data", chunk => chunks.push(chunk)); pdf.once("error", reject);
    pdf.once("end", () => resolve(Buffer.concat(chunks)));
  });
  const left = 48, width = pdf.page.width - 2 * left, right = left + width;
  const ink = "#292522", bronze = "#6b502d", rule = "#c5ac83";
  const money = (v: Amount) => `${order.currency} ${v.toFixed(2)}`;
  const space = (points: number) => { if (pdf.y + points > pdf.page.height - pdf.page.margins.bottom) pdf.addPage(); };
  const text = (value: string, size = 11) => pdf.font("Helvetica").fontSize(size).fillColor(ink).text(value, left, pdf.y, { width, lineGap: 2 });
  const label = (value: string) => pdf.font("Helvetica-Bold").fontSize(9).fillColor(bronze).text(value, left, pdf.y, { width, characterSpacing: 0.8 });
  const line = (y: number) => pdf.moveTo(left, y).lineTo(right, y).strokeColor(rule).lineWidth(0.65).stroke();
  function amountRow(name: string, value: Amount, bold = false) {
    const y = pdf.y;
    pdf.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 14 : 11).fillColor(ink);
    pdf.text(name, left, y, { width: width * 0.57 });
    pdf.text(money(value), left + width * 0.57, y, { width: width * 0.43, align: "right" });
    pdf.x = left; pdf.y += 4;
  }
  pdf.font("Times-Roman").fontSize(30).fillColor(ink).text(title, left, pdf.y, { width });
  const issued = details.date.toLocaleString("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "long", ...(receipt ? { timeStyle: "short" } : {}) });
  text(`${ref}   |   ${issued}${receipt ? " EAT" : ""}`, 10);
  pdf.moveDown(); label(receipt ? "RECEIVED FROM" : "BILL TO");
  text(order.user.name); text(order.user.email, 10);
  pdf.moveDown(0.5);
  text(`Order: ${order.orderNumber}`, 10);
  text(receipt ? `Payment: ${details.method} / ${details.reference}` : `Custom artwork request: ${details.tracking}`, 10);
  pdf.moveDown(); label("ARTWORK AND CHARGES"); line(pdf.y + 3); pdf.y += 12;
  for (const item of order.items) {
    space(50); text(item.productNameSnapshot);
    space(19); amountRow(`${item.quantity} x ${money(item.unitPrice)}`, item.totalAmount);
    pdf.y += 4;
  }
  space(135); line(pdf.y); pdf.y += 10;
  amountRow("Subtotal", order.subtotal); amountRow("Discount", order.discountAmount); amountRow("Delivery", order.shippingAmount);
  if (order.taxRegistrationStatusSnapshot) amountRow(`VAT ${order.taxRateSnapshot.toFixed(2)}%${order.taxInclusive ? " (included)" : ""}`, order.taxAmount);
  amountRow(receipt ? "Amount received" : "Confirmed order total", receipt ? details.received : order.totalAmount, true);
  pdf.moveDown();
  if (details.kind === "invoice") {
    space(44); label("ACCEPTED TERMS");
    text(`Preparation: ${details.preparationDays} days. ${details.deliveryTerms}`);
    if (details.conditions) text(details.conditions);
  }
  space(40); pdf.moveDown(0.5);
  text(receipt ? (details.late ? "Payment arrived after the reservation closed. This order will not be dispatched. Contact the studio about your refund review." : "Keep this receipt as confirmation of your payment.")
    : "Issued on acceptance of your quotation. This records the agreed order total, not proof of payment or a tax invoice. Check your order for its current payment status.", 10);
  const { count } = pdf.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    pdf.switchToPage(i);
    pdf.image(logo, left, 36, { width: 55, height: 55 });
    pdf.fillColor(ink).font("Times-Roman").fontSize(25).text(brandName, left + 69, 42, { lineBreak: false });
    pdf.fillColor(bronze).font("Helvetica").fontSize(10).text(brandTagline, left + 69, 72, { lineBreak: false });
    line(102);
    const bottom = pdf.page.height - 49;
    line(bottom); pdf.font("Helvetica").fontSize(9).fillColor(bronze);
    pdf.text(`Kenya · ${contact.host}${contact.pathname}`, left, bottom + 9, { width: width * 0.6, height: 24, link: contact.href });
    const pageRef = `${order.orderNumber}   |   ${i + 1} / ${count}`;
    pdf.text(pageRef, right - pdf.widthOfString(pageRef), bottom + 9, { lineBreak: false });
  }
  pdf.end();
  return bytes;
}
