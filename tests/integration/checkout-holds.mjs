import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { hashPassword } from "../../src/modules/identity/crypto.ts";

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

const require = createRequire(import.meta.url);
const next = require.resolve("next/dist/bin/next");
const temp = await mkdtemp(join(tmpdir(), "habel-hold-check-"));
const cluster = join(temp, "db");
const secret = randomBytes(32).toString("base64url");
const dbPort = await freePort();
const database = `postgresql://hold_test:${secret}@127.0.0.1:${dbPort}/postgres`;
const pgCtl = process.platform === "win32" ? "pg_ctl.exe" : "pg_ctl";
let started = false, client, app, stopped;

try {
  const pwFile = join(temp, "password");
  await writeFile(pwFile, secret + "\n", { mode: 0o600 });
  execFileSync(process.platform === "win32" ? "initdb.exe" : "initdb", ["-D", cluster, "-U", "hold_test", `--pwfile=${pwFile}`, "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C"], { stdio: "ignore" });
  await rm(pwFile);
  execFileSync(pgCtl, ["-D", cluster, "-l", join(temp, "pg.log"), "-o",   `-p ${dbPort} -h 127.0.0.1${process.platform === "win32" ? "" : ` -k '${temp}'`}`, "-w", "start"], { stdio: "ignore" });
  started = true;
  client = new pg.Client({ connectionString: database });
  await client.connect();
  for (const dir of (await readdir("prisma/migrations", { withFileTypes: true })).filter(d => d.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    if (dir.name === "20261201020000_core_handover") {
      await client.query(`WITH c AS (INSERT INTO consent_records(id,email,consent_type,granted,source,notice_version,granted_at)
        VALUES(gen_random_uuid(),'legacy@example.invalid','MARKETING',true,'STOREFRONT_NEWSLETTER','old',now()) RETURNING id,email)
        INSERT INTO newsletter_subscriptions(id,email,consent_record_id) SELECT gen_random_uuid(),email,id FROM c`);
    }
    await client.query(await readFile(join("prisma", "migrations", dir.name, "migration.sql"), "utf8"));
  }
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const socialKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const env = {
    ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", APP_URL: "https://shop.example.invalid", DATABASE_URL: database, CRON_SECRET: secret, AUTH_SECRET: secret,
    CLERK_SOCIAL_SIGN_IN_ENABLED: "true", CLERK_PUBLISHABLE_KEY: `pk_test_${Buffer.from("clerk.example.invalid$").toString("base64")}`,
    CLERK_SECRET_KEY: `sk_test_${secret}`, TEST_CLERK_JWK: JSON.stringify({ ...socialKeys.publicKey.export({ format: "jwk" }), kid: "fixture", alg: "RS256", use: "sig" }),
    MPESA_ENVIRONMENT: "sandbox", MPESA_CONSUMER_KEY: "fixture", MPESA_CONSUMER_SECRET: "fixture", MPESA_PASSKEY: "fixture",
    MPESA_SHORTCODE: "174379", MPESA_PARTY_B: "", MPESA_CALLBACK_URL: "https://shop.example.invalid/api/payments/webhooks/mpesa", MPESA_TRANSACTION_TYPE: "CustomerPayBillOnline",
    TEST_COMMERCE_DIR: temp, R2_ACCOUNT_ID: "a".repeat(32), R2_ACCESS_KEY_ID: "fixture", R2_SECRET_ACCESS_KEY: secret, R2_BUCKET_NAME: "fixture",
    R2_PUBLIC_BASE_URL: "https://media.example.invalid", R2_CUSTOMER_ENCRYPTION_KEY: randomBytes(32).toString("base64url"), ADMIN_TOTP_ENCRYPTION_KEY: randomBytes(32).toString("base64url"),
    BREVO_LEGACY_NEWSLETTER_LIST_IDS: "11,12", BREVO_NEWSLETTER_LIST_ID: "23", CONTACT_RECIPIENT_EMAIL: "studio@example.invalid", STUDIO_ALERT_EMAIL: "alerts@example.invalid",
    BREVO_API_KEY: "fixture", BREVO_SENDER_EMAIL: "sender@example.invalid", CHECKOUT_SHIPPING_OPTIONS_JSON: JSON.stringify([{ code: "pickup", name: "Test pickup", amount: "0" }]),
  };
  if (!process.argv.includes("--built")) execFileSync(process.execPath, [next, "build", "--webpack"], { env, stdio: "inherit" });
  app = spawn(process.execPath, ["--import", new URL("./commerce-fixture.mjs", import.meta.url).href, next, "start", "-H", "127.0.0.1", "-p", String(port)], { env, stdio: "inherit" });
  stopped = once(app, "exit");
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  for (let i = 0; ; i++) {
    try { if ((await fetch(base + "/icon.svg")).ok) break; }
    catch (error) { if (error.cause?.code !== "ECONNREFUSED") throw error; }
    if (i >= 100 || app.exitCode !== null) throw new Error("Isolated app failed to start");
    await wait(200);
  }
  const one = async (sql, args = []) => (await client.query(sql, args)).rows[0];
  const post = (path, body, buyer) => fetch(base + path, { method: "POST", headers: {
    origin: env.APP_URL, "content-type": "application/json", ...(buyer ? { cookie: buyer.cookie, "x-forwarded-for": buyer.ip } : {}),
  }, body: JSON.stringify(body) });
  const expect = async (request, status) => {
    const r = await request, data = await r.json();
    assert.equal(r.status, status, JSON.stringify(data)); return data.data ?? data.error ?? data;
  };
  const passwordHash = await hashPassword(secret);
  async function buyer(n) {
    const id = randomUUID(), addressId = randomUUID(), email = `buyer${n}@example.invalid`, ip = `192.0.2.${n}`;
    await client.query("INSERT INTO users(id,name,email,password_hash,email_verified_at,updated_at) VALUES($1,'Test Buyer',$2,$3,now(),now())", [id, email, passwordHash]);
    await client.query("INSERT INTO addresses(id,user_id,recipient_name,phone,county,town,updated_at) VALUES($1,$2,'Test Buyer','0700000000','Test county','Test town',now())", [addressId, id]);
    const r = await post("/api/auth/login", { email, password: secret }); assert.equal(r.status, 200);
    return { id, addressId, ip, cookie: r.headers.getSetCookie().find(s => s.startsWith("__Host-resin_session=")).split(";")[0] };
  }
  async function artwork(stock, price = 50) {
    const id = randomUUID(), slug = `fixture-${id}`;
    await client.query("INSERT INTO products(id,name,slug,description,product_type,price,sku,is_published,updated_at) VALUES($1,'Test piece',$2,'Fixture','READY_MADE',$3,$2,true,now())", [id, slug, price]);
    await client.query("INSERT INTO inventory(id,product_id,quantity_on_hand,updated_at) VALUES($1,$2,$3,now())", [randomUUID(), id, stock]);
    return id;
  }
  const stock = id => one("SELECT quantity_on_hand AS hand, quantity_reserved AS reserved FROM inventory WHERE product_id=$1", [id]);
  const checkout = (buyer, lines, key = randomUUID()) => post("/api/checkout", { lines, addressId: buyer.addressId, shippingOptionCode: "pickup", idempotencyKey: key }, buyer);
  const start = (buyer, order) => post("/api/payments/mpesa/initiate", { orderId: order.id, idempotencyKey: randomUUID() }, buyer);
  const callback = async (ref, options = {}) => {
    const stk = JSON.parse(await readFile(join(temp, `${ref}.json`), "utf8"));
    return post(stk.callback, { Body: { stkCallback: { CheckoutRequestID: ref, ResultCode: options.code ?? 0,
      CallbackMetadata: { Item: options.amount === null ? [] : [{ Name: "Amount", Value: options.amount ?? stk.amount }, { Name: "MpesaReceiptNumber", Value: "FIXTURE001" }] } } } });
  };
  async function until(check) {
    for (let i = 0; i < 200; i++) { if (await check()) return; await wait(50); }
    throw new Error("Timed out waiting for recorded payment evidence or receipt");
  }
  const cron = () => fetch(base + "/api/cron/expire-orders", { method: "POST", headers: { authorization: `Bearer ${secret}` } });
  const expire = id => client.query("UPDATE orders SET expires_at=timestamp '2000-01-01' WHERE id=$1", [id]);
  const line = (productId, quantity) => ({ productId, quantity });

  const a = await buyer(1), b = await buyer(2), c = await buyer(3);
  const last = await artwork(1, 5), several = await artwork(3);
  await expect(checkout(c, [line(several, 2), line(last, 2)]), 409);
  assert.deepEqual(await stock(several), { hand: 3, reserved: 0 });
  await expect(checkout(c, [line(last, 1), line(last, 1)]), 409);
  const keys = [randomUUID(), randomUUID()];
  const race = await Promise.all([a, b].map((buyer, i) => checkout(buyer, [line(last, 1)], keys[i])));
  assert.deepEqual(race.map(r => r.status).sort(), [201, 409]);
  const won = race.findIndex(r => r.status === 201), [winner, loser] = won === 0 ? [a, b] : [b, a];
  const order = (await race[won].json()).data;
  assert.equal((await race[1 - won].json()).error.code, "INSUFFICIENT_STOCK");
  assert.equal((await one("SELECT (EXTRACT(EPOCH FROM (expires_at-created_at))*1000)::int AS ms FROM orders WHERE id=$1", [order.id])).ms, 600000);
  const replay = await expect(checkout(winner, [line(last, 1)], keys[won]), 201);
  assert.equal(replay.id, order.id); assert.equal(replay.expiresAt, order.expiresAt);
  assert.deepEqual(await stock(last), { hand: 1, reserved: 1 });
  const prompt = await expect(start(winner, order), 200);
  await expire(order.id);
  // No cron and no further request from the first customer: the competitor reclaims the expired unit.
  const replacement = await expect(checkout(loser, [line(last, 1)]), 201);
  await expect(checkout(winner, [line(last, 1)], keys[won]), 409);
  await expect(start(winner, order), 409);
  assert.deepEqual(await stock(last), { hand: 1, reserved: 1 });
  const ref = prompt.instruction.providerReference;
  const events = await Promise.all([expect(callback(ref), 200), expect(callback(ref), 200)]);
  assert.equal(events.filter(r => r.duplicate).length, 1);
  await until(async () => (await one("select status from orders where id=$1", [order.id])).status === "REFUND_PENDING");
  await until(async () => (await one("select status from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [order.id]))?.status === "SENT");
  assert.deepEqual(await stock(last), { hand: 1, reserved: 1 });
  assert.equal((await one("SELECT status FROM orders WHERE id=$1", [order.id])).status, "REFUND_PENDING");
  assert.equal((await one("SELECT count(*)::int AS n FROM refunds WHERE status='PENDING'")).n, 1);
  const timely = await expect(start(loser, replacement), 200);
  assert.equal(JSON.parse(await readFile(join(temp, `${timely.instruction.providerReference}.json`), "utf8")).amount, 5);
  const samePrompt = await expect(start(loser, replacement), 200);
  assert.equal(samePrompt.paymentId, timely.paymentId);
  await writeFile(join(temp, "mail-offline"), "");
  await expect(callback(timely.instruction.providerReference), 200);
  await until(async () => (await one("select status from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [replacement.id]))?.status === "FAILED");
  const receiptJob = await one("select id,status from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [replacement.id]);
  assert.equal(receiptJob.status, "FAILED");
  const pendingArchive = await readFile(join(temp, `${receiptJob.id}.bin`));
  await rm(join(temp, "mail-offline"));
  await client.query("update notification_logs set next_attempt_at=timestamp '2000-01-01' where id=$1", [receiptJob.id]);
  await expect(cron(), 200);
  assert.deepEqual(await readFile(join(temp, `${receiptJob.id}.bin`)), pendingArchive);
  await expect(callback(timely.instruction.providerReference), 200);
  assert.deepEqual(await stock(last), { hand: 0, reserved: 0 });
  assert.equal((await one("SELECT status FROM orders WHERE id=$1", [replacement.id])).status, "CONFIRMED");

  // Different buyers can reserve the remaining units of the same piece, not an exclusive SKU lock.
  const [two, single] = await Promise.all([expect(checkout(a, [line(several, 2)]), 201), expect(checkout(b, [line(several, 1)]), 201)]);
  assert.deepEqual(await stock(several), { hand: 3, reserved: 3 });
  await expect(start(a, two), 200);
  await client.query("UPDATE orders SET created_at=timestamp '2000-01-01', expires_at=timestamp '2099-01-01' WHERE id=$1", [two.id]);
  await Promise.all([expect(cron(), 200), expect(cron(), 200)]);
  assert.deepEqual(await stock(several), { hand: 3, reserved: 1 });
  await expect(post(`/api/orders/${single.id}/cancel`, {}, b), 200);
  assert.deepEqual(await stock(several), { hand: 3, reserved: 0 });
  const uncollected = await expect(checkout(c, [line(several, 3)]), 201);
  const uncollectedPrompt = await expect(start(c, uncollected), 200);
  await expire(uncollected.id);
  // Callback arrives before any sweeper: it must still enforce expiry itself.
  await expect(callback(uncollectedPrompt.instruction.providerReference), 200);
  await until(async () => (await one("select status from orders where id=$1", [uncollected.id])).status === "REFUND_PENDING");
  assert.deepEqual(await stock(several), { hand: 3, reserved: 0 });
  const abandoned = await expect(checkout(c, [line(several, 3)]), 201);
  await expire(abandoned.id);
  const availability = await expect(fetch(`${base}/api/cart/availability?id=${several}`), 200);
  assert.equal(availability[several], 3);
  assert.equal((await expect(cron(), 200)).expired, 0);
  const { checkCustomerDocuments } = await import("./customer-documents.mjs");
  await checkCustomerDocuments({ base, origin: env.APP_URL, temp, client, one, expect, post, cron, buyer, winner, loser, order, replacement, abandoned, secret, callback, paidRef: timely.instruction.providerReference });
  const discountBuyer = await buyer(14), discountedPiece = await artwork(1, 25);
  for (const [percent, expected] of [[10, "22.50"], [100, "0.00"]]) {
    const code = `FIXTURE${percent}`;
    await client.query("insert into coupons(id,code,discount_type,discount_value,start_at,updated_at) values($1,$2,'PERCENTAGE',$3,timestamp '2000-01-01',now())", [randomUUID(),code,percent]);
    const result = await expect(post("/api/checkout", { lines: [line(discountedPiece,1)], addressId: discountBuyer.addressId, shippingOptionCode: "pickup", couponCode: code, idempotencyKey: randomUUID() }, discountBuyer), 400);
    assert.equal(result.code, "UNPAYABLE_TOTAL"); assert(result.message.includes(expected));
  }
  assert.deepEqual(await stock(discountedPiece), { hand: 1, reserved: 0 });
  assert.equal((await one("select count(*)::int as n from orders where user_id=$1", [discountBuyer.id])).n, 0);
  const payer = await buyer(11);
  async function fiveShillingOrder() {
    const piece = await artwork(1, 5);
    const pending = await expect(checkout(payer, [line(piece, 1)]), 201);
    const instruction = await expect(start(payer, pending), 200);
    return { piece, id: pending.id, ref: instruction.instruction.providerReference };
  }
  const paymentState = id => one("select p.*,o.status as order_state from payments p join orders o on o.id=p.order_id where o.id=$1", [id]);
  const receipts = async id => (await one("select count(*)::int as n from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [id])).n;
  for (const [amount, issue] of [[4, "PAYMENT_AMOUNT_MISMATCH"], [null, "CALLBACK_AMOUNT_MISSING"]]) {
    const held = await fiveShillingOrder();
    await expect(callback(held.ref, { amount }), 200);
    await expect(cron(), 200);
    const p = await paymentState(held.id);
    assert.equal(p.reconciliation_issue, issue); assert.equal(p.order_state, "PENDING_PAYMENT"); assert.equal(p.paid_at, null);
    assert.equal(p.verification_attempts, 0); assert.equal(await receipts(held.id), 0);
    assert.deepEqual(await stock(held.piece), { hand: 1, reserved: 1 });
    await expire(held.id); await expect(cron(), 200); assert.deepEqual(await stock(held.piece), { hand: 1, reserved: 0 });
  }
  const absent = await fiveShillingOrder();
  await expect(cron(), 200);
  assert.equal((await paymentState(absent.id)).callback_received_at, null);
  assert.equal(await receipts(absent.id), 0); await expire(absent.id); await expect(cron(), 200);
  assert.deepEqual(await stock(absent.piece), { hand: 1, reserved: 0 });

  const retry = await fiveShillingOrder();
  const noToken = { Body: { stkCallback: { CheckoutRequestID: retry.ref, ResultCode: 0 } } };
  await expect(post("/api/payments/webhooks/mpesa", noToken), 404);
  await expect(post(`/api/payments/webhooks/mpesa/${"0".repeat(64)}`, noToken), 404);
  await expect(post("/api/payments/webhooks/mpesa", { padding: "x".repeat(17000) }), 413);
  assert.equal((await paymentState(retry.id)).callback_received_at, null);
  await writeFile(join(temp, "query-result"), "");
  await expect(callback(retry.ref), 200);
  await until(async () => (await one("select verification_attempts=1 and next_verification_at < updated_at + interval '40 seconds' as scheduled from payments where order_id=$1", [retry.id])).scheduled);
  assert.equal((await paymentState(retry.id)).order_state, "PENDING_PAYMENT"); assert.equal(await receipts(retry.id), 0);
  await rm(join(temp, "query-result"));
  await client.query("update payments set next_verification_at=timestamp '2000-01-01' where order_id=$1", [retry.id]);
  await expect(cron(), 200);
  await until(async () => (await paymentState(retry.id)).order_state === "CONFIRMED");
  assert.equal(await receipts(retry.id), 1);
  const failure = await fiveShillingOrder();
  await writeFile(join(temp, "query-result"), "1032");
  await expect(callback(failure.ref, { code: 1032, amount: null }), 200);
  await until(async () => (await paymentState(failure.id)).order_state === "CANCELLED");
  assert.equal((await paymentState(failure.id)).status, "CANCELLED"); assert.equal(await receipts(failure.id), 0);
  await expect(cron(), 200);
  assert.equal((await one("select status from notification_logs where order_id=$1 and notification_type='PAYMENT_FAILURE'", [failure.id])).status, "SENT");
  assert.deepEqual(await stock(failure.piece), { hand: 1, reserved: 0 });
  const conflict = await fiveShillingOrder();
  await expect(callback(conflict.ref), 200);
  await until(async () => (await paymentState(conflict.id)).reconciliation_issue === "MPESA_CALLBACK_QUERY_MISMATCH");
  assert.equal(await receipts(conflict.id), 0); await rm(join(temp, "query-result"));
  const uncertain = await expect(checkout(payer, [line(await artwork(1, 5), 1)]), 201);
  await writeFile(join(temp, "ack-unavailable"), "");
  const lostAck = await expect(start(payer, uncertain), 503); assert.equal(lostAck.code, "MPESA_REQUEST_OUTCOME_UNKNOWN");
  await rm(join(temp, "ack-unavailable"));
  assert.equal((await expect(start(payer, uncertain), 503)).code, lostAck.code);
  assert.equal((await one("select count(*)::int as n from payments where order_id=$1", [uncertain.id])).n, 1);
  assert.equal(await receipts(uncertain.id), 0);
  if (process.argv.includes("--payment-browser")) {
    const { checkPaymentBrowser } = await import("./payment-browser.mjs");
    await checkPaymentBrowser({ base, origin: env.APP_URL, customer: await buyer(13), productId: await artwork(1, 5), callback, until, temp });
  }
  console.log("Daraja KES 5 fixtures passed: exact payment and receipt, no callback, missing amount, KES 4 underpayment, query conflict, cancellation and verification retry. No handset contacted.");
  const { rehearseRecovery } = await import("./recovery.mjs");
  const { checkSocialSignIn } = await import("./social-sign-in.mjs");
  await checkSocialSignIn({ base, origin: env.APP_URL, client, expect, post, secret, temp, privateKey: socialKeys.privateKey, buyer: loser, order: replacement });
  await rehearseRecovery({ client, dbPort, secret, env, temp, port: await freePort(), next, order: replacement, owner: loser });
  console.log("Checkout holds passed: last-unit race, partial stock, cart limits, ten-minute expiry, replays, in-flight expiry, late refund review, timely settlement, cancellation and stock-read cleanup. No external payments.");
} finally {
  if (app) { app.kill(); await stopped; }
  if (client) await client.end();
  if (started) execFileSync(pgCtl, ["-D", cluster, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
  await rm(temp, { recursive: true, maxRetries: 5, retryDelay: 200 });
}
