import assert from "node:assert/strict";
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { totpCodeForCounter } from "../../src/modules/identity/mfa.ts";

export async function checkCustomerDocuments({ base, origin, temp, client, one, expect, post, cron, buyer, winner, loser, order, replacement, abandoned, secret, callback, paidRef }) {
  const mails = async () => (await readFile(join(temp, "mail.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  const get = (path, actor) => fetch(base + path, { headers: actor ? { cookie: actor.cookie } : {} });
  const receiptPath = id => `/api/account/orders/${id}/receipt`;
  const receipt = await get(receiptPath(replacement.id), loser);
  assert.equal(receipt.status, 200); assert.equal(receipt.headers.get("content-type"), "application/pdf");
  const bytes = Buffer.from(await receipt.arrayBuffer()); assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  const matches = (await mails()).filter(m => m.subject.includes(replacement.orderNumber));
  assert.equal(matches.length, 1); assert.deepEqual(Buffer.from(matches[0].attachment[0].content, "base64"), bytes);
  assert.equal((await get(receiptPath(replacement.id), winner)).status, 404);
  assert.equal((await one("select count(*)::int as n from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [abandoned.id])).n,0);
  assert.equal((await get(receiptPath(abandoned.id), loser)).status, 404);
  assert((await mails()).find(m => m.subject.includes(order.orderNumber)).htmlContent.includes("will not be dispatched"));
  const archived = await one("select id from notification_logs where order_id=$1 and provider='commerce-brevo'", [replacement.id]);
  const encrypted = await readFile(join(temp, archived.id + ".bin")); assert(!encrypted.includes(bytes.subarray(0, 8)));
  await expect(callback(paidRef), 200); assert.equal((await mails()).filter(m => m.subject.includes(replacement.orderNumber)).length, 1);

  const photo = await sharp({ create: { width: 2400, height: 900, channels: 3, background: "blue" } }).png().toBuffer();
  function form(input, data = photo) {
    const f = new FormData(); for (const [k,v] of Object.entries(input)) f.set(k,v);
    f.append("photos", new Blob([data], { type: "image/png" }), "private-reference.png"); return f;
  }
  const upload = (path, data, actor) => fetch(base + path, { method: "POST", headers: { origin, cookie: actor.cookie, "x-forwarded-for": actor.ip }, body: data });
  const fields = { artworkType: "Floral panel", description: "A pressed flower wall panel for my hallway.", deliveryLocation: "Example town" };
  await expect(upload("/api/custom-requests", form(fields, Buffer.from("not an image")), loser), 400);
  await writeFile(join(temp, "mail-offline"), "");
  const commission = await expect(upload("/api/custom-requests", form(fields), loser), 201);
  assert.match(commission.trackingNumber, /^ART-\d+$/); assert.equal(commission.emailDelivery, "queued");
  await rm(join(temp, "mail-offline"));
  await client.query("update notification_logs set next_attempt_at=timestamp '2000-01-01' where idempotency_key=$1", [`art-received:${commission.id}`]);
  await Promise.all([expect(cron(),200),expect(cron(),200)]);
  const received = (await mails()).filter(m => m.subject.includes(commission.trackingNumber));
  assert.equal(received.length,1); assert(received[0].htmlContent.includes(`tracking=${commission.trackingNumber}`));
  const img = await one("select id,file_url,storage_key from custom_attachments where custom_request_id=$1", [commission.id]);
  const normalized = await get(img.file_url, loser); assert.equal(normalized.status,200); assert.equal(normalized.headers.get("cache-control"),"private, no-store");
  const image = await sharp(Buffer.from(await normalized.arrayBuffer())).metadata(); assert.equal(image.format,"jpeg");assert.equal(image.width,1800);assert.equal(image.exif,undefined);
  assert.equal((await get(img.file_url,winner)).status,404); assert.equal((await get(img.file_url)).status,401);
  const ciphertext = await readFile(join(temp,img.id+".bin"));assert(!ciphertext.includes(photo.subarray(0,8)));

  const admin = await buyer(9);
  await client.query("update users set role='ADMIN' where id=$1",[admin.id]);
  const email = "buyer9@example.invalid";
  const login=await post("/api/auth/login",{email,password:secret});assert.equal(login.status,200);
  admin.cookie=login.headers.getSetCookie().find(s=>s.startsWith("__Host-resin_session=")).split(";")[0];
  const adminReads = ["orders", `orders/${replacement.id}`, "custom-requests", "returns", "customers", "privacy-requests", "overview"];
  async function checkDenied(actor, status) {
    for (const resource of adminReads) {
      const response = await get(`/api/admin/${resource}`, actor);
      assert.equal(response.status, status, resource);
      assert.equal((await response.json()).error.code, status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN", resource);
    }
    const page = await fetch(`${base}/admin/orders/${replacement.id}`, { redirect: "manual", headers: actor ? { cookie: actor.cookie } : {} });
    const html = await page.text();
    assert(!html.includes(replacement.orderNumber));
    const location = page.status === 307 ? page.headers.get("location") : html.match(/<meta[^>]*http-equiv="refresh"[^>]*content="[^"]*url=([^"]+)"/i)?.[1];
    assert(location, `Expected a sign-in redirect, received ${page.status}`);
    assert.equal(new URL(location, base).pathname, actor === admin ? "/admin/mfa" : "/auth/login");
  }
  await checkDenied(undefined, 401);
  await checkDenied(loser, 403);
  await checkDenied(admin, 403);
  assert.equal((await get(img.file_url,admin)).status,403);
  const setup=await expect(post("/api/auth/admin/mfa/setup",{},admin),200);
  await expect(post("/api/auth/admin/mfa/confirm",{code:totpCodeForCounter(setup.secret,BigInt(Math.floor(Date.now()/30000)))},admin),200);
  assert.equal((await get(img.file_url,admin)).status,200);
  const change = (data,actor)=>fetch(`${base}/api/admin/custom-requests/${commission.id}`,{method:"PATCH",headers:{origin,cookie:actor.cookie,"content-type":"application/json"},body:JSON.stringify(data)});
  await expect(change({status:"DECLINED"},admin),400); await expect(change({status:"DECLINED",note:"Fixture reason"},loser),403);
  const quote = await expect(post(`/api/admin/custom-requests/${commission.id}/quotations`, {
    description: "Test wall panel quote", amount: "50.00", deliveryAmount: "0", preparationDays: 2, deliveryTerms: "Example town pickup",
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  }, admin),201);
  const reason="We cannot cast the specified <depth> safely.";
  await expect(change({status:"DECLINED",note:reason},admin),200);
  assert.equal((await one("select rejection_reason from custom_requests where id=$1",[commission.id])).rejection_reason,reason);
  await expect(change({status:"UNDER_REVIEW"},admin),409);
  assert.equal((await one("select status from quotations where id=$1",[quote.id])).status,"CANCELLED");
  await expect(post(`/api/quotations/${quote.id}/respond`, {decision:"ACCEPT"},loser),409);
  const declined=(await mails()).filter(m=>m.subject.includes(commission.trackingNumber)&&m.htmlContent.includes("&lt;depth&gt;"));
  assert.equal(declined.length,1);assert.equal(declined[0].to[0].email,(await one("select email from users where id=$1",[loser.id])).email);

  const custom = await expect(post("/api/custom-requests", fields, winner), 201);
  const offer = await expect(post(`/api/admin/custom-requests/${custom.id}/quotations`, {
    description: "Pressed flowers in a wall panel", amount: "110.00", deliveryAmount: "20.00", preparationDays: 3,
    deliveryTerms: "Delivery to the agreed address", expiresAt: new Date(Date.now() + 86400000).toISOString(),
  }, admin), 201);
  const invoices = async () => (await mails()).filter(m => m.subject.startsWith("Custom artwork invoice"));
  assert.equal((await invoices()).length, 0);
  await client.query("update addresses set is_default=true where id=$1", [winner.addressId]);
  const accept = () => expect(post(`/api/quotations/${offer.id}/respond`, { decision: "ACCEPT" }, winner), 200);
  const accepted = await accept(); assert.equal(accepted.totalAmount, "130.00");
  assert.equal((await accept()).orderId, accepted.orderId);
  const sent = await invoices(); assert.equal(sent.length, 1);
  assert(sent[0].textContent.includes("KES 130.00")); assert(sent[0].htmlContent.includes(`${origin}/brand/monogram.png`));
  const invoicePath = `/api/account/orders/${accepted.orderId}/invoice`;
  const invoice = await get(invoicePath, winner); assert.equal(invoice.status, 200);
  assert.equal(invoice.headers.get("cache-control"), "private, no-store");
  const invoiceBytes = Buffer.from(await invoice.arrayBuffer());
  assert.equal(invoiceBytes.subarray(0, 5).toString(), "%PDF-");
  assert.deepEqual(invoiceBytes, Buffer.from(sent[0].attachment[0].content, "base64"));
  assert.equal((await get(invoicePath, loser)).status, 404); assert.equal((await get(invoicePath)).status, 401);
  assert.equal((await get(invoicePath, admin)).status, 200);
  assert.equal((await get(`/api/account/orders/${replacement.id}/invoice`, loser)).status, 404);
  assert.equal((await get(receiptPath(accepted.orderId), winner)).status, 404);

  const returnsPath=`/api/orders/${replacement.id}/returns`, report={orderId:replacement.id,reason:"DAMAGED_DELIVERY",description:"The panel arrived with a chipped edge."};
  await expect(upload(returnsPath,form(report),loser),409);
  await client.query("update orders set status='DELIVERED' where id=$1",[replacement.id]);
  await expect(upload(returnsPath,form(report),winner),404);
  const returned=await expect(upload(returnsPath,form(report),loser),201);
  assert.match(returned.trackingNumber,/^RET-\d+$/);
  const evidence=await one("select file_url from return_attachments where return_request_id=$1",[returned.id]);
  assert.equal((await get(evidence.file_url,admin)).status,200);assert.equal((await get(evidence.file_url,winner)).status,404);
  assert.equal((await expect(get(`/api/admin/orders/${replacement.id}`, admin), 200)).id, replacement.id);
  assert((await expect(get("/api/admin/custom-requests", admin), 200)).some(r => r.trackingNumber === commission.trackingNumber));
  assert((await expect(get("/api/admin/returns", admin), 200)).some(r => r.trackingNumber === returned.trackingNumber));
  assert((await (await get(`/admin/orders/${replacement.id}`, admin)).text()).includes(replacement.orderNumber));
  if (process.argv.includes("--navigation")) {
    const { checkNavigation } = await import("./navigation.mjs");
    await checkNavigation({ base, origin, customer: winner, admin });
  }
  const aged = await client.query("update sessions set second_factor_verified_at=second_factor_verified_at-interval '13 hours' where user_id=$1 and second_factor_verified_at is not null", [admin.id]);
  assert.equal(aged.rowCount, 1);
  assert.equal((await get(invoicePath, admin)).status, 403);
  await checkDenied(admin, 403);
  assert((await readdir(temp)).some(n=>n.endsWith(".bin")));
  console.log("Customer documents passed: archived PDF equals emailed copy, replay and late-charge handling, private image processing, return ownership, commission references, retry and rejection email.");
}
