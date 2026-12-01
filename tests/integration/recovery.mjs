import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

// Only called with the private cluster and randomly generated secrets from checkout-holds.
export async function rehearseRecovery({ client, dbPort, secret, env, temp, port, next, order, owner }) {
  const dir = join(temp, "recovery"), dump = join(dir, "shop.dump");
  await mkdir(dir);
  const { id } = (await client.query("select id from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [order.id])).rows[0];
  await copyFile(join(temp, `${id}.bin`), join(dir, `${id}.bin`));
  const cli = ["-h", "127.0.0.1", "-p", String(dbPort), "-U", "hold_test", "--no-password"];
  const opts = { env: { ...process.env, PGPASSWORD: secret }, stdio: "inherit" };
  const exe = name => process.platform === "win32" ? `${name}.exe` : name;
  execFileSync(exe("pg_dump"), [...cli, "-Fc", "-f", dump, "postgres"], opts);
  await client.query("create database handover_recovered");
  execFileSync(exe("pg_restore"), [...cli, "--exit-on-error", "--no-owner", "-d", "handover_recovered", dump], opts);
  const database = new URL(env.DATABASE_URL); database.pathname = "/handover_recovered";
  const restored = new pg.Client({ connectionString: database.href });
  await restored.connect();
  let app, stopped;
  try {
    assert.equal((await restored.query("select id from notification_logs where order_id=$1 and notification_type='PAYMENT_CONFIRMATION'", [order.id])).rows[0].id, id);
    await restored.query("update newsletter_subscriptions set legacy_lists_pending=true,sync_due_at=(now() at time zone 'UTC') where email='legacy@example.invalid'");
    const config = { ...env, CLERK_SOCIAL_SIGN_IN_ENABLED: "false", DATABASE_URL: database.href, TEST_COMMERCE_DIR: dir, BREVO_LEGACY_NEWSLETTER_LIST_IDS: "", BREVO_NEWSLETTER_LIST_ID: "" };
    app = spawn(process.execPath, ["--import", new URL("./commerce-fixture.mjs", import.meta.url).href, next, "start", "-H", "127.0.0.1", "-p", String(port)], { env: config, stdio: "inherit" });
    stopped = once(app, "exit");
    const base = `http://127.0.0.1:${port}`;
    for (let i = 0; ; i++) {
      try { if ((await fetch(base + "/icon.svg")).ok) break; }
      catch (e) { if (e.cause?.code !== "ECONNREFUSED") throw e; }
      if (i >= 100 || app.exitCode !== null) throw new Error("Restored fixture did not start");
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    const result = await fetch(`${base}/api/account/orders/${order.id}/receipt`, { headers: { cookie: owner.cookie } });
    assert.equal(result.status, 200); assert.equal(result.headers.get("content-type"), "application/pdf");
    const bytes = Buffer.from(await result.arrayBuffer());
    const login = await (await fetch(base + "/auth/login")).text();
    assert(login.includes('name="password"') && !login.includes("Continue with Google or Apple"), "Password sign-in works independently with Clerk disabled");
    const mails = (await readFile(join(temp, "mail.jsonl"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    const sent = mails.find(m => m.subject === `Payment receipt · ${order.orderNumber}`);
    assert.deepEqual(bytes, Buffer.from(sent.attachment[0].content, "base64"));
    const cron = await fetch(base + "/api/cron/expire-orders", { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    assert.equal(cron.status, 200);
    assert((await cron.json()).data.newsletter.checked >= 1);
    const legacy = (await restored.query("select legacy_lists_pending,sync_due_at from newsletter_subscriptions where email='legacy@example.invalid'")).rows[0];
    assert(legacy.legacy_lists_pending && legacy.sync_due_at, "Unknown historical lists must not be marked reconciled");
    console.log("Recovery passed: fresh database from pg_dump, copied encrypted object, restored customer login and byte-identical receipt. No real backup or key accessed.");
  } finally {
    if (app) { app.kill(); await stopped; }
    await restored.end();
  }
}
