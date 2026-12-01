import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { access, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createNewsletterUnsubscribeToken } from "../../src/modules/communications/newsletter.ts";

export async function checkHandover({ base, origin, admin, customer, get, post, cron, one, client, expect, secret, temp }) {
  const jsonl = async name => (await readFile(join(temp, name), "utf8")).trim().split("\n").map(line => JSON.parse(line));
  const { email } = await one("select email from users where id=$1", [customer.id]);
  const preference = (body, cookie = customer.cookie) => fetch(base + "/api/account/marketing-preferences", { method: "PUT",
    headers: { origin, cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
  const staffConsent = async () => (await expect(get(`/api/admin/customers?q=${encodeURIComponent(email)}`, admin), 200)).find(u => u.id === customer.id).marketingConsent;
  const legacy = await one("select unsubscribed_at,legacy_lists_pending,sync_due_at from newsletter_subscriptions where email='legacy@example.invalid'");
  assert(legacy.unsubscribed_at); assert.equal(legacy.legacy_lists_pending, false); assert.equal(legacy.sync_due_at, null);
  assert.deepEqual((await jsonl("membership.jsonl")).find(r => r.email === "legacy@example.invalid").unlinkListIds.sort(), [11,12,23]);
  await expect(post("/api/newsletter", { email, consent: true }), 410);
  await expect(preference({ subscribed: true }, ""), 401);
  await expect(preference({ subscribed: true, email: "other@example.invalid" }), 400);
  await client.query("update users set email_verified_at=null where id=$1", [customer.id]);
  await expect(preference({ subscribed: true }), 403);
  await client.query("update users set email_verified_at=now() where id=$1", [customer.id]);
  // Sign fixture links with the app's temporary key, not any developer configuration.
  const before = process.env.AUTH_SECRET;
  let token;
  try { process.env.AUTH_SECRET = secret; token = createNewsletterUnsubscribeToken(email); }
  finally { if (before === undefined) delete process.env.AUTH_SECRET; else process.env.AUTH_SECRET = before; }
  const withdraw = () => post("/api/newsletter/unsubscribe", { token });
  await writeFile(join(temp, "list-delay"), "");
  const subscribing = preference({ subscribed: true });
  for (let i = 0; ; i++) {
    try { await access(join(temp, "list-started")); break; }
    catch (e) { if (e.code !== "ENOENT" || i >= 150) throw e; }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  await expect(withdraw(), 202);
  await expect(subscribing, 202);
  await rm(join(temp, "list-delay"));
  await expect(cron(), 200);
  assert.equal(await staffConsent(), false);
  assert.deepEqual((await jsonl("membership.jsonl")).filter(r => r.email === email).at(-1).unlinkListIds, [23]);
  await writeFile(join(temp, "list-offline"), "");
  await expect(preference({ subscribed: true }), 202);
  await rm(join(temp, "list-offline"));
  await client.query("update newsletter_subscriptions set sync_due_at=(now() at time zone 'UTC') where email=$1", [email]);
  await expect(cron(), 200);
  assert.equal(await staffConsent(), true);
  assert.equal((await expect(preference({ subscribed: true }), 200)).providerSync, "unchanged");
  assert.equal((await jsonl("mail.jsonl")).filter(m => m.subject === "Studio notes subscription" && m.to[0].email === email).length, 1);
  await client.query("update newsletter_subscriptions set synced_list_id=11 where email=$1", [email]);
  await expect(cron(), 200);
  assert((await jsonl("membership.jsonl")).some(r => r.email === email && r.unlinkListIds?.includes(11)));
  await expect(withdraw(), 200);
  assert.equal(await staffConsent(), false);
  assert.equal((await expect(get("/api/account/marketing-preferences", customer), 200)).subscribed, false);

  const key = randomUUID(), enquiry = { name: "Fixture visitor", email: "visitor@example.invalid", message: "Private enquiry about a fixture artwork." };
  const contact = () => fetch(base + "/api/contact", { method: "POST", headers: { origin, "idempotency-key": key, "content-type": "application/json" }, body: JSON.stringify(enquiry) });
  await expect(contact(), 202); await expect(contact(), 202); await expect(cron(), 200);
  const inbox = await jsonl("mail.jsonl");
  const acks = inbox.filter(m => m.to[0].email === enquiry.email);
  assert.equal(acks.length, 1); assert(!acks[0].textContent.includes(enquiry.message));
  const studio = inbox.filter(m => m.replyTo?.email === enquiry.email);
  assert.equal(studio.length, 1); assert.equal(studio[0].to[0].email, "studio@example.invalid");

  await client.query(`insert into products(id,name,slug,description,product_type,price,sku,is_published,deleted_at,updated_at)
    select gen_random_uuid(),'Series item '||n,'paged-'||n,'FixtureSeries','MADE_TO_ORDER',
    case when n=51 then 124 else 123 end,'PAGED-'||n,n<>52,case when n=53 then now() end,now() from generate_series(1,53) n`);
  const all = new Set();
  for (const [page, expected] of [[1,24],[2,24],[3,2]]) {
    const html = await (await get(`/shop?q=FixtureSeries&minPrice=123&maxPrice=123&sort=price-asc&page=${page}`)).text();
    const slugs = new Set(Array.from(html.matchAll(/href="\/shop\/(paged-\d+)"/g), m => m[1]));
    assert.equal(slugs.size, expected);
    for (const slug of slugs) { assert(!all.has(slug)); all.add(slug); }
  }
  const sitemap = await (await get("/sitemap.xml")).text();
  assert(sitemap.includes(`${origin}/shop/paged-50</loc>`)); assert(!sitemap.includes("/shop/paged-52<")); assert(!sitemap.includes("/shop/paged-53<")); assert(!sitemap.includes("/account"));
  const thirdSearchPage = await (await get("/search?q=FixtureSeries&page=3")).text();
  assert.equal(new Set(Array.from(thirdSearchPage.matchAll(/href="\/shop\/(paged-\d+)"/g), m => m[1])).size, 3);
  await client.query(`with pieces as (update products set product_type='READY_MADE' where slug in (select 'paged-'||n from generate_series(1,10) n) returning id)
    insert into inventory(id,product_id,quantity_on_hand,updated_at) select gen_random_uuid(),id,0,now() from pieces`);
  const dashboard = await expect(get("/api/admin/overview", admin), 200);
  const { count } = await one("select count(*)::int as count from inventory where quantity_on_hand-quantity_reserved<=low_stock_threshold");
  assert(count > 8); assert.equal(dashboard.counts.lowStock, count); assert.equal(dashboard.lowStock.length, 8);
  console.log("Core handover: verified-only consent, racing link withdrawal, provider outage, historical lists, staff consent, contact deduplication, 50 paginated works and sitemap passed.");
}
