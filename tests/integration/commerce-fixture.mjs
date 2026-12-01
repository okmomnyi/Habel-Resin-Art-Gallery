// Loaded only by the disposable integration server; no real recipient or bucket is contacted.
import fs from "node:fs/promises";
import { join } from "node:path";
import { S3Client, S3ServiceException } from "@aws-sdk/client-s3";
const dir = process.env.TEST_COMMERCE_DIR;
if (!dir) throw new Error("Missing isolated commerce fixture directory");
S3Client.prototype.send = async function (command) {
  const { Key: key, Bucket: bucket, Body: body } = command.input;
  if (bucket !== "fixture" || !/^(?:customer\/v1\/[\da-f-]{36}\.bin|products\/[\da-f-]{36}\/[\da-f]{32}\.(?:png|jpg|webp|avif))$/.test(key)) throw new Error("Unexpected bucket or key");
  const path = join(dir, key.split("/").pop());
  const missing = () => new S3ServiceException({ name: "NoSuchKey", $fault: "client", $metadata: { httpStatusCode: 404 } });
  if (command.constructor.name === "HeadObjectCommand") {
    const stat = await fs.stat(path);
    const ext = path.split(".").pop();
    return { ContentLength: stat.size, ContentType: `image/${ext === "jpg" ? "jpeg" : ext}` };
  }
  if (command.constructor.name === "GetObjectCommand") {
    let bytes;
    try { bytes = await fs.readFile(path); } catch (e) { if (e.code === "ENOENT") throw missing(); throw e; }
    return { Body: { transformToByteArray: async () => bytes } };
  }
  if (command.constructor.name === "PutObjectCommand") {
    try { await fs.writeFile(path, body, { flag: "wx" }); }
    catch (e) { if (e.code === "EEXIST") throw new S3ServiceException({ name: "PreconditionFailed", $fault: "client", $metadata: { httpStatusCode: 412 } }); throw e; }
    return {};
  }
  if (command.constructor.name === "DeleteObjectCommand") { await fs.rm(path, { force: true }); return {}; }
  throw new Error("Unexpected storage operation");
};
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input.url ?? input);
  if (url.hostname === "api.clerk.com") {
    const headers = new Headers(init?.headers ?? input.headers);
    if (headers.get("authorization") !== `Bearer ${process.env.CLERK_SECRET_KEY}` || !process.env.TEST_CLERK_JWK) throw new Error("Missing test Clerk credentials");
    if (url.pathname === "/v1/jwks") return Response.json({ keys: [JSON.parse(process.env.TEST_CLERK_JWK)] });
    const resource = /^\/v1\/(users|sessions)\/((?:user|sess)_fixture[a-z0-9]+)$/.exec(url.pathname);
    if (!resource) throw new Error("Unexpected Clerk fixture operation");
    const data = JSON.parse(await fs.readFile(join(dir, `${resource[2]}.json`), "utf8"));
    return Response.json(data);
  }
  if (url.hostname === "api.brevo.com") {
    const body = init?.body ? await new Response(init.body).json() : await input.clone().json();
    if (url.pathname.startsWith("/v3/contacts")) {
      const email = body.email ?? decodeURIComponent(url.pathname.slice("/v3/contacts/".length));
      if (!email.endsWith("@example.invalid")) throw new Error("Non-fixture contact refused");
      try { await fs.access(join(dir, "list-offline")); return new Response(null, { status: 503 }); }
      catch (e) { if (e.code !== "ENOENT") throw e; }
      if (body.listIds) {
        try { await fs.access(join(dir, "list-delay")); await fs.writeFile(join(dir, "list-started"), ""); await new Promise(resolve => setTimeout(resolve, 750)); }
        catch (e) { if (e.code !== "ENOENT") throw e; }
      }
      await fs.appendFile(join(dir, "membership.jsonl"), JSON.stringify({ email, ...body }) + "\n");
      return new Response(null, { status: body.listIds ? 201 : 204 });
    }
    if (url.pathname !== "/v3/smtp/email") throw new Error("Unexpected Brevo operation");
    if (!body.to.every(to => to.email.endsWith("@example.invalid"))) throw new Error("Non-fixture recipient refused");
    try { await fs.access(join(dir, "mail-offline")); return new Response(null, { status: 503 }); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
    await fs.appendFile(join(dir, "mail.jsonl"), JSON.stringify(body) + "\n");
    return Response.json({ messageId: "fixture-message" }, { status: 201 });
  }
  if (!url.hostname.endsWith("safaricom.co.ke")) return originalFetch(input, init);
  if (url.hostname !== "sandbox.safaricom.co.ke") throw new Error("Live payments are not permitted in this test");
  if (url.pathname === "/oauth/v1/generate") return Response.json({ access_token: "fixture" });
  const body = init?.body ? await new Response(init.body).json() : await input.clone().json();
  if (url.pathname === "/mpesa/stkpush/v1/processrequest") {
    const ref = `test-${body.AccountReference}`;
    if (!/^[a-z0-9]{1,12}$/i.test(body.AccountReference)) throw new Error("Invalid account reference");
    const callback = new URL(body.CallBackURL);
    if (callback.origin !== "https://shop.example.invalid" || !/^\/api\/payments\/webhooks\/mpesa\/[a-f0-9]{64}$/.test(callback.pathname)) throw new Error("Invalid fixture callback");
    await fs.writeFile(join(dir, `${ref}.json`), JSON.stringify({ amount: body.Amount, callback: callback.pathname }), { flag: "wx" });
    try { await fs.access(join(dir, "ack-unavailable")); return new Response(null, { status: 503 }); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    return Response.json({ ResponseCode: "0", MerchantRequestID: "test-merchant", CheckoutRequestID: ref });
  }
  if (url.pathname === "/mpesa/stkpushquery/v1/query") {
    let resultCode = "0";
    try { resultCode = await fs.readFile(join(dir, "query-result"), "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    return Response.json({ ResponseCode: "0", ResultCode: resultCode || undefined, CheckoutRequestID: body.CheckoutRequestID });
  }
  throw new Error("Unexpected payment provider request");
};
