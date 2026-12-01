import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

export async function checkPaymentBrowser({ base, origin, customer, productId, callback, until, temp }) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const [name, value] = customer.cookie.split("=");
    await context.addCookies([{ name, value, domain: new URL(base).hostname, path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]);
    await context.route("**/*", async route => {
      const request = route.request();
      if (new URL(request.url()).origin !== base) return route.abort();
      if (request.method() === "POST") {
        const headers = await request.allHeaders();
        if (headers.origin !== base) throw new Error("Unexpected browser origin");
        return route.fulfill({ response: await route.fetch({ maxRedirects: 0, headers: { ...headers, origin } }) });
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    await page.goto(`${base}/shop/fixture-${productId}`);
    await page.getByRole("button", { name: "Reject optional cookies" }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await page.getByRole("link", { name: "View cart", exact: true }).click();
    await page.getByRole("link", { name: "Continue to checkout" }).click();
    const created = page.waitForResponse(r => r.url() === `${base}/api/checkout` && r.request().method() === "POST");
    await page.getByRole("button", { name: "Confirm order" }).click();
    const checkoutResponse = await created, checkout = await checkoutResponse.json();
    assert.equal(checkoutResponse.status(), 201, checkout.error?.code);
    const order = checkout.data;
    assert.equal(order.total, "5.00");
    const prompt = page.waitForResponse(r => r.url() === `${base}/api/payments/mpesa/initiate`);
    await page.getByRole("button", { name: "Pay with M-Pesa" }).click();
    const ref = (await (await prompt).json()).data.instruction.providerReference;
    await page.getByRole("heading", { name: "Awaiting payment confirmation" }).waitFor();
    assert.equal((await callback(ref)).status, 200);
    await page.getByRole("heading", { name: "Payment confirmed" }).waitFor();
    await page.getByRole("link", { name: "View order", exact: true }).click();
    const emails = async () => (await readFile(join(temp, "mail.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line))    .filter(m => m.subject === `Payment receipt · ${order.orderNumber}`);
    await until(async () => (await emails()).length === 1);
    const downloaded = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download payment receipt (PDF)" }).click();
    const receipt = await downloaded;
    assert.equal(receipt.suggestedFilename(), `Receipt-${order.orderNumber}.pdf`);
    const bytes = await readFile(await receipt.path());
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    assert.deepEqual(bytes, Buffer.from((await emails())[0].attachment[0].content, "base64"));
    console.log("Browser: KES 5 artwork → cart → confirmed order → simulated Daraja prompt → automatic paid status → downloaded PDF identical to the email attachment.");
  } finally { await browser.close(); }
}
