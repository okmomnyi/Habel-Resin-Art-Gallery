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
  const isReceipt = m => m.subject === `Payment receipt · ${replacement.orderNumber}`;
  const matches = (await mails()).filter(isReceipt);
  assert.equal(matches.length, 1); assert.deepEqual(Buffer.from(matches[0].attachment[0].content, "base64"), bytes);
  assert.equal((await get(receiptPath(replacement.id), winner)).status, 404);
  assert.equal((await one("select count(*)::int as n from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [abandoned.id])).n,0);
  assert.equal((await get(receiptPath(abandoned.id), loser)).status, 404);
  assert((await mails()).find(m => m.subject.includes(order.orderNumber)).htmlContent.includes("will not be dispatched"));
  const archived = await one("select id from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [replacement.id]);
  const encrypted = await readFile(join(temp, archived.id + ".bin")); assert(!encrypted.includes(bytes.subarray(0, 8)));
  await expect(callback(paidRef), 200); assert.equal((await mails()).filter(isReceipt).length, 1);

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
  const received = (await mails()).filter(m => m.subject.startsWith("We received your custom artwork request") && m.subject.includes(commission.trackingNumber));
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
  assert.equal((await expect(get("/api/notifications", admin), 200)).unread, null);
  await expect(post("/api/notifications", { scope: "staff", keys: [`commission:${commission.id}`] }, admin), 403);
  const setup=await expect(post("/api/auth/admin/mfa/setup",{},admin),200);
  await expect(post("/api/auth/admin/mfa/confirm",{code:totpCodeForCounter(setup.secret,BigInt(Math.floor(Date.now()/30000)))},admin),200);
  assert.equal((await get(img.file_url,admin)).status,200);
  const patch = (path, body, actor = admin) => fetch(base + path, { method: "PATCH", headers: { origin, cookie: actor.cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
  const staffNote = "Fixture internal handling note";
  const { checkHandover } = await import("./core-handover.mjs");
  await checkHandover({ base, origin, admin, customer: loser, get, post, cron, one, client, expect, secret, temp });
  const totals = async () => (await expect(get("/api/admin/overview", admin), 200)).revenue;
  assert.equal((await totals()).allTime, "5.00", "Only the timely payment is revenue");
  const { paid } = await one("select paid_at::text as paid from orders where id=$1", [replacement.id]);
  const { boundary } = await one("select (date_trunc('day',now() at time zone 'Africa/Nairobi')-interval '3 hours')::text as boundary");
  await client.query("update orders set paid_at=$1::timestamp-interval '1 millisecond' where id=$2", [boundary, replacement.id]);
  assert.equal((await totals()).today, "0.00");
  await client.query("update orders set paid_at=$1::timestamp where id=$2", [boundary, replacement.id]);
  assert.equal((await totals()).today, "5.00");
  await client.query("update orders set paid_at=$1::timestamp where id=$2", [paid, replacement.id]);
  assert(!(await (await get("/admin/orders?q=NO-MATCH-FIXTURE", admin)).text()).includes(replacement.orderNumber));
  assert((await (await get(`/admin/orders?q=${replacement.orderNumber}&status=CONFIRMED`, admin)).text()).includes(replacement.orderNumber));
  assert((await (await get("/admin/history?view=stock", admin)).text()).includes("RESERVATION"));
  await expect(patch(`/api/admin/orders/${replacement.id}`, { status: "PROCESSING", note: staffNote }), 200);
  assert((await (await get(`/admin/orders/${replacement.id}`, admin)).text()).includes(staffNote));
  assert(!(await (await get(`/account/orders/${replacement.orderNumber}`, loser)).text()).includes(staffNote));
  const late = await one("select r.id from refunds r join payments p on p.id=r.payment_id where p.order_id=$1 and r.status='PENDING'", [order.id]);
  const closeLate = `/api/admin/orders/${order.id}/refunds/${late.id}`;
  const lateBody = { refundReference: "MOCK-LATE-0001", refundSentConfirmed: true };
  await expect(post(closeLate, lateBody, loser), 403);
  await expect(post(closeLate, { ...lateBody, refundSentConfirmed: false }, admin), 400);
  await Promise.all([expect(post(closeLate, lateBody, admin), 200), expect(post(closeLate, lateBody, admin), 200)]);
  assert.equal((await one("select status, provider_reference from refunds where id=$1", [late.id])).provider_reference, lateBody.refundReference);
  assert.equal((await one("select payment_status from orders where id=$1", [order.id])).payment_status, "REFUNDED");
  await expect(post(closeLate, { ...lateBody, refundReference: "DIFFERENT-REF" }, admin), 409);
  assert((await (await get(`/account/orders/payment-return?orderId=${order.id}`, winner)).text()).includes("Payment refunded"));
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
  const quotePath = `/api/admin/custom-requests/${custom.id}/quotations`, scope = {
    description: "Pressed flowers in a wall panel", amount: "110.00", deliveryAmount: "20.00", preparationDays: 3,
    deliveryTerms: "Delivery to the agreed address", expiresAt: new Date(Date.now() + 86400000).toISOString(),
  };
  await writeFile(join(temp, "mail-offline"), "");
  const oldOffer = await expect(post(quotePath, { ...scope, amount: "50.00" }, admin), 201);
  const offer = await expect(post(quotePath, scope, admin), 201);
  assert.equal(offer.emailDelivery, "queued");
  await expect(post(quotePath, { ...scope, amount: "50.50" }, admin), 400);
  assert.equal((await one("select status from quotations where id=$1", [oldOffer.id])).status, "CANCELLED");
  await expect(post(`/api/quotations/${oldOffer.id}/respond`, { decision: "ACCEPT" }, winner), 409);
  await expect(post(`/api/quotations/${oldOffer.id}/respond`, { decision: "DECLINE" }, winner), 409);
  await rm(join(temp, "mail-offline"));
  await client.query("update notification_logs set next_attempt_at=timestamp '2000-01-01' where idempotency_key in ($1,$2)", [`quote:${offer.id}`, `quote:${oldOffer.id}`]);
  await expect(cron(), 200);
  assert.equal((await one("select status from notification_logs where idempotency_key=$1", [`quote:${oldOffer.id}`])).status, "CANCELLED");
  assert.equal((await mails()).filter(m => m.subject.includes(custom.trackingNumber) && m.subject.includes("quotation")).length, 1);
  const invoices = async () => (await mails()).filter(m => m.subject.startsWith("Custom artwork invoice"));
  assert.equal((await invoices()).length, 0);
  await client.query("update addresses set is_default=true where id=$1", [winner.addressId]);
  const ownQuotes = (await expect(get("/api/account/custom-requests", winner), 200)).find(r => r.id === custom.id).quotations;
  assert(ownQuotes.length > 0 && ownQuotes.every(q => !("createdById" in q)));
  const temporaryTax = await one("insert into tax_configurations(id,vat_registered,vat_rate,price_inclusive,effective_from) values(gen_random_uuid(),true,1,false,timestamp '2000-01-01') returning id");
  const unpayable = await expect(post(`/api/quotations/${offer.id}/respond`, { decision: "ACCEPT" }, winner), 400);
  assert.equal(unpayable.code, "UNPAYABLE_TOTAL"); assert(unpayable.message.includes("131.30"));
  assert.equal((await one("select count(*)::int as n from orders where quotation_id=$1", [offer.id])).n, 0);
  assert.equal((await one("select status from quotations where id=$1", [offer.id])).status, "SENT");
  await client.query("delete from tax_configurations where id=$1", [temporaryTax.id]);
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
  const item = await one("select p.id,p.slug from order_items oi join products p on oi.product_id=p.id where oi.order_id=$1", [replacement.id]);
  const review = { orderId: replacement.id, productId: item.id, rating: 4, comment: "Verified fixture buyer comment." };
  await expect(post("/api/account/reviews", review, loser), 403);
  await expect(patch(`/api/admin/orders/${replacement.id}`, { status: "READY_FOR_DISPATCH" }), 200);
  const shipments = `/api/admin/orders/${replacement.id}/shipments`;
  const shipment = { courierName: "Fixture courier", deliveryCost: "0", trackingNumber: "FIXTURE-TRACK" };
  const dispatched = await expect(post(shipments, { ...shipment, status: "DISPATCHED" }, admin), 201);
  await expect(cron(), 200);
  await expect(post(shipments, { ...shipment, shipmentId: dispatched.id, status: "DELIVERED" }, admin), 201);
  await expect(cron(), 200);
  for (const kind of ["DISPATCH_CONFIRMATION", "DELIVERY_CONFIRMATION"]) {
    assert.equal((await one("select count(*)::int as n from notification_logs where order_id=$1 and notification_type=$2 and status='SENT'", [replacement.id, kind])).n, 1);
  }
  await expect(post("/api/account/reviews", review, winner), 403);
  await expect(post("/api/account/reviews", { ...review, rating: 6 }, loser), 400);
  await expect(post("/api/account/reviews", review, loser), 201);
  await expect(post("/api/account/reviews", review, loser), 409);
  assert(!(await (await get(`/shop/${item.slug}`)).text()).includes(review.comment));
  const moderation = `/api/admin/reviews/${(await one("select id from reviews where order_id=$1", [replacement.id])).id}`;
  await expect(patch(moderation, { approved: true }, loser), 403);
  await expect(patch(moderation, { approved: true }), 200);
  assert((await (await get(`/shop/${item.slug}`)).text()).includes(review.comment));
  assert((await (await get("/admin/history", admin)).text()).includes("REVIEW APPROVED"));
  await expect(upload(returnsPath,form(report),winner),404);
  const returned=await expect(upload(returnsPath,form(report),loser),201);
  assert.match(returned.trackingNumber,/^RET-\d+$/);
  const evidence=await one("select file_url from return_attachments where return_request_id=$1",[returned.id]);
  assert.equal((await get(evidence.file_url,admin)).status,200);assert.equal((await get(evidence.file_url,winner)).status,404);
  const otherCase = await expect(post(returnsPath, { ...report, description: "A second issue with this same test order." }, loser), 201);
  const cases = [returned, otherCase].map(r => `/api/admin/returns/${r.id}`);
  await Promise.all(cases.map(path => expect(patch(path, { status: "APPROVED" }), 200)));
  const partial = i => ({ status: "REFUND_RECORDED", refundAmount: "3.00", refundReference: `MOCK-PART-${i}`, refundSentConfirmed: true });
  const results = await Promise.all(cases.map((path, i) => patch(path, partial(i))));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const first = results.findIndex(r => r.ok), second = 1 - first;
  assert.equal((await totals()).allTime, "2.00", "Partial refund leaves the remaining sale value");
  assert((await (await get(`/account/orders/payment-return?orderId=${replacement.id}`, loser)).text()).includes("Payment partially refunded"));
  await expect(patch(cases[first], partial(first)), 200);
  await expect(patch(cases[first], { ...partial(first), refundAmount: "2.00" }), 409);
  await expect(patch(cases[second], { ...partial(first), refundAmount: "2.00" }), 409);
  await expect(patch(cases[second], { ...partial(second), refundAmount: "2.00" }), 200);
  assert.equal((await one("select sum(r.amount)::text as paid_back from refunds r join payments p on r.payment_id=p.id where p.order_id=$1", [replacement.id])).paid_back, "5.00");
  assert.equal((await one("select payment_status from orders where id=$1", [replacement.id])).payment_status, "REFUNDED");
  assert.equal((await totals()).allTime, "0.00");
  await expect(cron(), 200); await expect(cron(), 200);
  const notices = await mails();
  assert.equal(notices.filter(m => m.subject === `Paid studio order · ${replacement.orderNumber}` && m.to[0].email === "alerts@example.invalid").length, 1);
  assert.equal(notices.filter(m => m.subject === `New commission · ${commission.trackingNumber}` && m.to[0].email === "alerts@example.invalid").length, 1);
  assert.equal(notices.filter(m => m.subject === `Refund recorded · ${replacement.orderNumber}`).length, 2);
  assert.equal(notices.filter(m => m.subject === `Return request received · ${replacement.orderNumber}`).length, 2);
  assert.equal((await expect(get(`/api/admin/orders/${replacement.id}`, admin), 200)).id, replacement.id);
  assert((await expect(get("/api/admin/custom-requests", admin), 200)).some(r => r.trackingNumber === commission.trackingNumber));
  assert((await expect(get("/api/admin/returns", admin), 200)).some(r => r.trackingNumber === returned.trackingNumber));
  assert((await (await get(`/admin/orders/${replacement.id}`, admin)).text()).includes(replacement.orderNumber));
  const { checkNotifications } = await import("./notifications.mjs");
  const inboxOffer = await checkNotifications({ get, post, patch, expect, one, client, admin, winner, loser, replacement, commission, returned });
  if (process.argv.includes("--navigation")) {
    const { checkNavigation } = await import("./navigation.mjs");
    await checkNavigation({ base, origin, customer: winner, admin, inboxOffer });
  }
  const aged = await client.query("update sessions set second_factor_verified_at=second_factor_verified_at-interval '13 hours' where user_id=$1 and second_factor_verified_at is not null", [admin.id]);
  assert.equal(aged.rowCount, 1);
  await expect(post(closeLate, lateBody, admin), 403);
  assert.equal((await get(invoicePath, admin)).status, 403);
  await checkDenied(admin, 403);
  assert((await readdir(temp)).some(n=>n.endsWith(".bin")));
  console.log("Customer documents passed: private staff notes, quote replacement and email retries, blocked unpayable acceptance, receipt/invoice archives, photos, and concurrent/replayed manual refunds.");
}
