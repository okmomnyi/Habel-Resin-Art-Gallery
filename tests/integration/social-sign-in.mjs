import assert from "node:assert/strict";
import { randomUUID, sign } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function checkSocialSignIn({ base, origin, client, expect, post, secret, temp, privateKey, buyer, order }) {
  const login = await fetch(base + "/auth/login?next=%2Fcheckout");
  const loginPage = await login.text();
  assert(loginPage.includes("Continue with Google or Apple") && loginPage.includes('name="password"'));
  const { rows: [original] } = await client.query("select email,password_hash from users where id=$1", [buyer.id]);
  const newId = prefix => `${prefix}_fixture${randomUUID().replaceAll("-", "")}`;
  const originHeaders = { origin, "content-type": "application/json", "x-forwarded-for": "192.0.2.62" };
  const verify = token => fetch(base + "/api/auth/social/verify", { method: "POST", headers: { ...originHeaders, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const complete = (cookie, body) => fetch(base + "/api/auth/social/complete", { method: "POST", headers: { ...originHeaders, cookie }, body: JSON.stringify(body) });
  const cookie = (r, name) => r.headers.getSetCookie().find(s => s.startsWith(`__Host-${name}=`))?.split(";")[0];
  const get = (path, cookie) => fetch(base + path, { headers: { cookie } });
  async function identity(email, provider, subject = newId("user"), verified = true) {
    const sid = newId("sess"), now = Date.now(), time = Math.floor(now / 1000);
    const verification = { status: verified ? "verified" : "unverified", strategy: `oauth_${provider}` };
    const primary = { id: "email_fixture", email_address: email, verification, linked_to: [] };
    await writeFile(join(temp, `${subject}.json`), JSON.stringify({ object: "user", id: subject, first_name: "Test", last_name: "Buyer", primary_email_address_id: primary.id,
      email_addresses: [primary], external_accounts: [{ id: "eac_fixture", provider, provider_user_id: subject, email_address: email, verification }] }));
    await writeFile(join(temp, `${sid}.json`), JSON.stringify({ object: "session", id: sid, user_id: subject, client_id: "client_fixture", status: "active", created_at: now, expire_at: now + 86_400_000 }));
    const encode = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
    const signed = [encode({ alg: "RS256", kid: "fixture", typ: "JWT", cat: "cl_B7d4PD111AAA" }), encode({ v: 2, sub: subject, sid, iss: "https://clerk.example.invalid", azp: origin,
      sts: "active", iat: time, nbf: time - 5, exp: time + 60 })].join(".");
    return { subject, token: `${signed}.${sign("RSA-SHA256", Buffer.from(signed), privateKey).toString("base64url")}` };
  }
  async function ticket(identity) {
    const res = await verify(identity.token);
    await expect(res, 200);
    const value = cookie(res, "habel_social"); assert(value); return value;
  }
  await expect(verify(), 401);
  await expect(complete("", { action: "continue" }), 401);
  const google = await identity(original.email, "google");
  const first = await ticket(google);
  await expect(verify(google.token), 401);
  await expect(complete(first, { action: "create" }), 409);
  await expect(complete(first, { action: "link", email: original.email, password: "wrong-local-password" }), 403);
  const linked = await complete(first, { action: "link", email: original.email, password: secret }); await expect(linked, 200);
  const social = cookie(linked, "resin_session"); assert(social);
  assert.equal((await expect(get("/api/account/profile", social), 200)).id, buyer.id);
  assert((await (await get(`/account/orders/${order.orderNumber}`, social)).text()).includes(order.orderNumber));
  assert.equal((await client.query("select password_hash from users where id=$1", [buyer.id])).rows[0].password_hash, original.password_hash);
  const loginAgain = await post("/api/auth/login", { email: original.email, password: secret }, { ip: "192.0.2.63" }); await expect(loginAgain, 200);
  await expect(complete(first, { action: "continue" }), 401);
  const returning = await ticket(await identity(original.email, "google", google.subject));
  await expect(complete(returning, { action: "continue" }), 200);
  const relay = await ticket(await identity("fixture-relay@example.invalid", "apple"));
  const apple = await complete(relay, { action: "link", email: original.email, password: secret }); await expect(apple, 200);
  assert.equal((await expect(get("/api/account/profile", cookie(apple, "resin_session")), 200)).id, buyer.id);
  const newcomer = await ticket(await identity("new-apple@example.invalid", "apple"));
  const created = await complete(newcomer, { action: "create" }); await expect(created, 200);
  const newUser = await expect(get("/api/account/profile", cookie(created, "resin_session")), 200);
  assert.equal(newUser.email, "new-apple@example.invalid"); assert(newUser.emailVerifiedAt);
  assert.equal((await client.query("select password_hash from users where id=$1", [newUser.id])).rows[0].password_hash, null);
  const adminEmail = (await client.query("select email from users where role='ADMIN' limit 1")).rows[0].email;
  const cancelled = await ticket(await identity("abandoned@example.invalid", "google"));
  await expect(post("/api/auth/logout", {}, { cookie: cancelled, ip: "192.0.2.63" }), 200);
  await expect(complete(cancelled, { action: "create" }), 401);
  const staff = await ticket(await identity(adminEmail, "google"));
  await expect(complete(staff, { action: "link", email: adminEmail, password: secret }), 403);
  await expect(verify((await identity("unverified@example.invalid", "apple", newId("user"), false)).token), 403);
  await expect(post("/api/auth/logout", {}, { cookie: social, ip: "192.0.2.63" }), 200);
  await expect(get("/api/account/profile", social), 401);
  console.log("Social sign-in passed: Clerk SDK verified signed fixture sessions, Google and Apple relay linking, unchanged passwords and orders, new customers, replay rejection, staff exclusion and logout.");
}
