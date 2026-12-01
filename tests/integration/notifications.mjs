import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function checkNotifications({ get, post, patch, expect, one, client, admin, winner, loser, replacement, commission, returned }) {
  const inbox = "/account?section=notifications", staffInbox = "/admin/notifications";
  const html = async (path, actor) => (await (await get(path, actor)).text());
  const unread = async actor => (await expect(get("/api/notifications", actor), 200)).unread;
  assert.equal(await unread(), null);
  const customerPage = await html(inbox, loser);
  assert(customerPage.includes("Order confirmed") && customerPage.includes(replacement.orderNumber));
  assert(!customerPage.includes("Fixture internal handling note"));
  assert(!(await html(inbox, winner)).includes(replacement.orderNumber));
  const staffPage = await html(staffInbox, admin);
  assert(staffPage.includes(commission.trackingNumber) && staffPage.includes(returned.trackingNumber));
  assert((await html(`/admin/returns?tracking=${returned.trackingNumber}`, admin)).includes(returned.trackingNumber));
  const history = await one("select id from order_status_history where order_id=$1 and new_status='CONFIRMED'", [replacement.id]);
  const mark = (actor, scope, key) => post("/api/notifications", { scope, keys: [key] }, actor);
  const key = `customer-order:${history.id}`;
  await expect(mark(winner, "customer", key), 404);
  await expect(mark(loser, "staff", `return:${returned.id}`), 403);
  const initial = await unread(loser), staffInitial = await unread(admin);
  await expect(mark(loser, "customer", key), 200); await expect(mark(loser, "customer", key), 200);
  assert.equal(await unread(loser), initial - 1); assert.equal(await unread(admin), staffInitial);
  await expect(mark(admin, "staff", `return:${returned.id}`), 200);
  assert.equal(await unread(admin), staffInitial - 1);

  const code = "INBOX3";
  const coupon = await expect(post("/api/admin/coupons", { code, discountType: "FIXED_AMOUNT", discountValue: "3.00",
    startAt: "2000-01-01T00:00:00Z", perCustomerLimit: 1, usageLimit: 2 }, admin), 201);
  const settings = `/api/admin/coupons/${coupon.id}`, claim = `/api/account/offers/${coupon.id}/claim`;
  assert.equal(coupon.publishedAt, null);
  await expect(post(claim, {}, loser), 404);
  await expect(patch(settings, { published: true }, loser), 403);
  await expect(patch(settings, { published: true }), 200);
  await expect(post(claim, {}), 401); await expect(post(claim, {}, admin), 403);
  await Promise.all([expect(post(claim, {}, loser), 200), expect(post(claim, {}, loser), 200)]);
  assert.equal((await one("select count(*)::int as n from coupon_claims where coupon_id=$1 and user_id=$2", [coupon.id, loser.id])).n, 1);
  assert.equal((await one("select count(*)::int as n from coupon_redemptions where coupon_id=$1", [coupon.id])).n, 0);
  assert((await html(inbox, loser)).includes("Use at checkout"));
  assert(!(await html(`/checkout?offer=${coupon.id}`, winner)).includes(code));
  await expect(patch(settings, { published: false }), 200);
  await expect(post(claim, {}, winner), 404);
  assert((await html("/checkout", loser)).includes(code), "Previously saved active offers remain usable when hidden");
  await expect(patch(settings, { published: true }), 200);
  await expect(patch(settings, { isActive: false }), 200);
  const pausedCheckout = await html(`/checkout?offer=${coupon.id}`, loser);
  assert(!pausedCheckout.includes(code)); assert(pausedCheckout.includes("Continue without this offer"));
  await expect(post(claim, {}, winner), 404);
  await expect(patch(settings, { isActive: true }), 200);
  await client.query("update coupons set expires_at=timestamp '2001-01-01' where id=$1", [coupon.id]);
  await expect(post(claim, {}, winner), 404);
  await client.query("update coupons set expires_at=null,start_at=timestamp '2099-01-01' where id=$1", [coupon.id]);
  await expect(post(claim, {}, winner), 404);
  await client.query("update coupons set start_at=timestamp '2000-01-01' where id=$1", [coupon.id]);
  const product = await one("select id from products where slug='paged-11'");
  const checkout = customer => post("/api/checkout", { lines: [{ productId: product.id, quantity: 1 }], addressId: customer.addressId,
    shippingOptionCode: "pickup", couponCode: code, idempotencyKey: randomUUID() }, customer);
  const order = await expect(checkout(loser), 201);
  assert.equal(order.discount, "3.00"); assert.equal(order.total, "120.00");
  assert.equal((await expect(checkout(loser), 409)).code, "COUPON_CUSTOMER_LIMIT_REACHED");
  await expect(post(claim, {}, loser), 404);
  await client.query("update coupons set usage_limit=1 where id=$1", [coupon.id]);
  await expect(post(claim, {}, winner), 404);
  await client.query("update coupons set usage_limit=2 where id=$1", [coupon.id]);
  console.log("Notifications passed: owned order updates, MFA studio activity, independent read receipts, explicit publication, idempotent claims, saved discounts and redemption limits.");
  return { couponId: coupon.id, productSlug: "paged-11", code };
}
