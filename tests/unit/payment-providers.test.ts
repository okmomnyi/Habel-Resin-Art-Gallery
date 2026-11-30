import assert from "node:assert/strict";
import test from "node:test";
import { getPaymentProvider, DarajaProvider, normalizeMpesaPhone, readStkCallback } from "../../src/modules/payments/providers.ts";

const names = ["MPESA_ENVIRONMENT", "MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET", "MPESA_SHORTCODE", "MPESA_PASSKEY", "MPESA_TRANSACTION_TYPE", "MPESA_CALLBACK_URL", "MPESA_PARTY_B"];
const callbackToken = "ab".repeat(32);
const saved = new Map(names.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
function configure() {
  process.env.MPESA_ENVIRONMENT = "sandbox";
  process.env.MPESA_CONSUMER_KEY = "consumer-key-test";
  process.env.MPESA_CONSUMER_SECRET = "consumer-secret-test";
  process.env.MPESA_SHORTCODE = "174379";
  process.env.MPESA_PASSKEY = "sandbox-passkey-test";
  process.env.MPESA_TRANSACTION_TYPE = "CustomerPayBillOnline";
  delete process.env.MPESA_PARTY_B;
  process.env.MPESA_CALLBACK_URL = "https://shop.example.test/api/payments/webhooks/mpesa";
}
test.afterEach(() => {
  for (const [key, value] of saved) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  globalThis.fetch = originalFetch;
});

test("normalizes common Kenyan phone formats and rejects invalid numbers", () => {
  assert.equal(normalizeMpesaPhone("0712 345 678"), "254712345678");
  assert.equal(normalizeMpesaPhone("+254 (712) 345-678"), "254712345678");
  assert.throws(() => normalizeMpesaPhone("071234"), /MPESA_PHONE_INVALID/);
});

test("Daraja initiates an integer-KES STK push with server-validated fields", async () => {
  configure();
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return requests.length === 1
      ? new Response(JSON.stringify({ access_token: "token-test" }), { status: 200 })
      : new Response(JSON.stringify({ ResponseCode: "0", MerchantRequestID: "merchant-test", CheckoutRequestID: "ws_CO_12345678" }), { status: 200 });
  };
  const provider = getPaymentProvider("mpesa");
  const instruction = await provider.initiate({ orderId: "order-id", orderNumber: "ORD-20261128-ABC12345", amount: "5.00", currency: "KES", customerEmail: "buyer@example.test", customerPhone: "0712345678", idempotencyKey: "d266969f-c812-42d0-bcad-c232a08cc603", callbackToken });
  const request = JSON.parse(String(requests[1]?.init?.body)) as Record<string, unknown>;
  assert.equal(provider.name, "MPESA");
  assert.equal(instruction.providerReference, "ws_CO_12345678");
  assert.equal(instruction.customerAction?.kind, "PROMPT");
  assert.equal(request.Amount, 5);
  assert.equal(request.PhoneNumber, "254712345678");
  assert.equal(request.TransactionType, "CustomerPayBillOnline");
  assert.equal(request.CallBackURL, `https://shop.example.test/api/payments/webhooks/mpesa/${callbackToken}`);
  assert.match(String(request.AccountReference), /^[a-z0-9]{1,12}$/i);
  assert(String(request.TransactionDesc).length <= 13);
  assert.match(String(request.Password), /^[A-Za-z0-9+/]+=*$/);
  assert.equal(requests[0]?.url, "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials");
  assert.equal(requests[1]?.url, "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest");
});

test("Daraja rejects fractional KES and does not send an STK request", async () => {
  configure();
  let requests = 0;
  globalThis.fetch = async () => { requests++; return new Response("{}", { status: 200 }); };
  await assert.rejects(new DarajaProvider().initiate({ orderId: "order-id", orderNumber: "ORD-12345678", amount: "10.50", currency: "KES", customerEmail: "buyer@example.test", customerPhone: "0712345678", idempotencyKey: "d266969f-c812-42d0-bcad-c232a08cc603", callbackToken }), /MPESA_AMOUNT_MUST_BE_WHOLE_KES/);
  assert.equal(requests, 0);
});

test("Daraja verifies the checkout ID independently and retains the callback amount for exact ledger matching", async () => {
  configure();
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init });
    return requests.length === 1
      ? new Response(JSON.stringify({ access_token: "token-test" }), { status: 200 })
      : new Response(JSON.stringify({ ResponseCode: "0", CheckoutRequestID: "ws_CO_12345678", ResultCode: "0" }), { status: 200 });
  };
  const callback = { Body: { stkCallback: { CheckoutRequestID: "ws_CO_12345678", ResultCode: 0, CallbackMetadata: { Item: [{ Name: "Amount", Value: 1 }] } } } };
  const event = await new DarajaProvider().verifyCallback(readStkCallback(new TextEncoder().encode(JSON.stringify(callback))));
  assert.equal(event.status, "SUCCEEDED");
  assert.equal(event.providerReference, "ws_CO_12345678");
  assert.equal(event.amount, "1.00");
  assert.equal(requests[1]?.url, "https://sandbox.safaricom.co.ke/mpesa/stkpushquery/v1/query");
  assert.match(String(requests[1]?.init?.body), /"CheckoutRequestID":"ws_CO_12345678"/);
});

test("Daraja rejects callback IDs that do not reconcile and never processes card or Paystack paths", async () => {
  configure();
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    return requests === 1 ? new Response(JSON.stringify({ access_token: "token-test" }), { status: 200 }) : new Response(JSON.stringify({ ResponseCode: "0", CheckoutRequestID: "ws_CO_DIFFERENT", ResultCode: "0" }), { status: 200 });
  };
  const callback = { Body: { stkCallback: { CheckoutRequestID: "ws_CO_12345678", ResultCode: 0 } } };
  await assert.rejects(new DarajaProvider().verifyCallback(readStkCallback(new TextEncoder().encode(JSON.stringify(callback)))), /MPESA_CALLBACK_QUERY_MISMATCH/);
  assert.throws(() => getPaymentProvider("card"), /PAYMENT_PROVIDER_UNSUPPORTED/);
  assert.throws(() => getPaymentProvider("paystack"), /PAYMENT_PROVIDER_UNSUPPORTED/);
});

test("an unanswered STK query is not a successful payment even if a callback claims success", async () => {
  configure();
  globalThis.fetch = async (input) => Response.json(String(input).includes("/oauth/")
    ? { access_token: "test" }
    : { ResponseCode: "0", CheckoutRequestID: "ws_CO_12345678" });
  const callback = { Body: { stkCallback: { CheckoutRequestID: "ws_CO_12345678", ResultCode: 0 } } };
  await assert.rejects(new DarajaProvider().verifyCallback(readStkCallback(new TextEncoder().encode(JSON.stringify(callback)))), /MPESA_QUERY_NOT_FINAL/);
});
