import "server-only";
import { createHash } from "node:crypto";
import { IntegrationNotConfiguredError, type PaymentProvider, type PaymentInitiation, type ProviderPaymentInstruction, type VerifiedPaymentEvent } from "./contracts.ts";

type Json = Record<string, unknown>;
const parseJson = (value: unknown): Json => value && typeof value === "object" && !Array.isArray(value) ? value as Json : {};
const string = (value: unknown) => typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
const credentials = () => ({ key: process.env.MPESA_CONSUMER_KEY || "", secret: process.env.MPESA_CONSUMER_SECRET || "" });
const shortcode = () => process.env.MPESA_SHORTCODE || "";
const passkey = () => process.env.MPESA_PASSKEY || "";
const sandbox = () => {
  const value = (process.env.MPESA_ENVIRONMENT || "sandbox").toLowerCase();
  if (value !== "sandbox" && value !== "production") throw new IntegrationNotConfiguredError("Daraja environment (use sandbox or production)");
  return value === "sandbox";
};
const baseUrl = () => sandbox() ? "https://sandbox.safaricom.co.ke" : "https://api.safaricom.co.ke";
const timestamp = () => {
  const date = new Date();
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}${String(date.getUTCHours()).padStart(2, "0")}${String(date.getUTCMinutes()).padStart(2, "0")}${String(date.getUTCSeconds()).padStart(2, "0")}`;
};

export function normalizeMpesaPhone(value: string) {
  const compact = value.replace(/[\s()-]/g, "");
  const international = compact.startsWith("+") ? compact.slice(1) : compact;
  const normalized = international.startsWith("0") ? `254${international.slice(1)}` : international;
  if (!/^254[17]\d{8}$/.test(normalized)) throw new Error("MPESA_PHONE_INVALID");
  return normalized;
}

function assertConfigured() {
  const { key, secret } = credentials();
  if (!key || !secret || !/^\d{5,7}$/.test(shortcode()) || !passkey()) throw new IntegrationNotConfiguredError("Safaricom Daraja");
  sandbox();
}

async function getAccessToken() {
  assertConfigured();
  const { key, secret } = credentials();
  const response = await fetch(`${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` },
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const body = parseJson(await response.json().catch(() => null));
  const token = string(body.access_token);
  if (!response.ok || !token) throw new Error("MPESA_AUTHENTICATION_FAILED");
  return token;
}

async function darajaRequest(path: string, payload: Json) {
  const token = await getAccessToken();
  const response = await fetch(`${baseUrl()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const body = parseJson(await response.json().catch(() => null));
  if (!response.ok) throw new Error("MPESA_REQUEST_FAILED");
  return body;
}

function passwordAt(time: string) {
  return Buffer.from(`${shortcode()}${passkey()}${time}`).toString("base64");
}

function callbackUrl() {
  const value = process.env.MPESA_CALLBACK_URL || "";
  let url: URL;
  try { url = new URL(value); } catch { throw new IntegrationNotConfiguredError("Daraja HTTPS callback URL"); }
  if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new IntegrationNotConfiguredError("Daraja HTTPS callback URL");
  return url.toString();
}

function readStkCallback(rawBody: Uint8Array) {
  let payload: Json;
  try { payload = parseJson(JSON.parse(Buffer.from(rawBody).toString("utf8"))); }
  catch { throw new Error("MPESA_CALLBACK_INVALID"); }
  const body = parseJson(payload.Body);
  const callback = parseJson(body.stkCallback);
  const checkoutRequestId = string(callback.CheckoutRequestID);
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(checkoutRequestId)) throw new Error("MPESA_CHECKOUT_REFERENCE_INVALID");
  const codeText = string(callback.ResultCode);
  const resultCode = Number(codeText);
  if (!/^-?\d+$/.test(codeText) || !Number.isSafeInteger(resultCode)) throw new Error("MPESA_CALLBACK_RESULT_INVALID");
  return { checkoutRequestId, resultCode };
}

export class DarajaProvider implements PaymentProvider {
  readonly name = "MPESA";

  async initiate(input: PaymentInitiation): Promise<ProviderPaymentInstruction> {
    assertConfigured();
    const phoneNumber = normalizeMpesaPhone(input.customerPhone);
    const amount = Number(input.amount);
    if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("MPESA_AMOUNT_MUST_BE_WHOLE_KES");
    const time = timestamp();
    const transactionType = process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline";
    if (transactionType !== "CustomerPayBillOnline" && transactionType !== "CustomerBuyGoodsOnline") throw new IntegrationNotConfiguredError("Daraja transaction type");
    const response = await darajaRequest("/mpesa/stkpush/v1/processrequest", {
      BusinessShortCode: shortcode(),
      Password: passwordAt(time),
      Timestamp: time,
      TransactionType: transactionType,
      Amount: amount,
      PartyA: phoneNumber,
      PartyB: shortcode(),
      PhoneNumber: phoneNumber,
      CallBackURL: callbackUrl(),
      AccountReference: input.orderNumber,
      TransactionDesc: "Resin artwork order",
    });
    const providerReference = string(response.CheckoutRequestID);
    if (string(response.ResponseCode) !== "0" || !/^[A-Za-z0-9_-]{8,128}$/.test(providerReference) || !string(response.MerchantRequestID)) {
      throw new Error("MPESA_INITIATION_REJECTED");
    }
    return { providerReference, customerAction: { kind: "PROMPT", message: "M-Pesa prompt sent. Enter your M-Pesa PIN on your phone to complete payment." } };
  }

  async verifyWebhook(rawBody: Uint8Array): Promise<VerifiedPaymentEvent> {
    assertConfigured();
    const callback = readStkCallback(rawBody);
    const time = timestamp();
    const query = await darajaRequest("/mpesa/stkpushquery/v1/query", {
      BusinessShortCode: shortcode(),
      Password: passwordAt(time),
      Timestamp: time,
      CheckoutRequestID: callback.checkoutRequestId,
    });
    const resultCodeText = string(query.ResultCode);
    const resultCode = Number(resultCodeText);
    if (string(query.CheckoutRequestID) !== callback.checkoutRequestId || string(query.ResponseCode) !== "0" || !/^-?\d+$/.test(resultCodeText) || !Number.isSafeInteger(resultCode)) {
      throw new Error("MPESA_QUERY_NOT_FINAL");
    }
    if (resultCode !== callback.resultCode) throw new Error("MPESA_CALLBACK_QUERY_MISMATCH");
    const status = resultCode === 0 ? "SUCCEEDED" : "FAILED";
    const eventId = `mpesa:${callback.checkoutRequestId}:${createHash("sha256").update(String(resultCode)).digest("hex").slice(0, 16)}`;
    // The confirmed checkout ID is a server-generated Daraja reference. The order amount is read from our DB,
    // not trusted from the unauthenticated callback body (Daraja validates the amount on that STK request).
    return { eventId, providerReference: callback.checkoutRequestId, status, currency: "KES", occurredAt: new Date() };
  }

  async refund(): Promise<{ refundReference: string }> {
    throw new IntegrationNotConfiguredError("Automated M-Pesa refunds; record refunds manually after processing them in the M-Pesa business portal");
  }
}

export function getPaymentProvider(provider: string): PaymentProvider {
  if (provider !== "mpesa") throw new Error("PAYMENT_PROVIDER_UNSUPPORTED");
  return new DarajaProvider();
}
