import "server-only";
import { createHash } from "node:crypto";
import { IntegrationNotConfiguredError, type PaymentProvider, type PaymentInitiation, type ProviderPaymentInstruction, type StkCallback, type VerifiedPaymentEvent } from "./contracts.ts";
import { parseKes, formatKes } from "../orders/money.ts";

type Json = Record<string, unknown>;
export class DarajaQueryConflict extends Error {
  readonly queriedReference: string;
  readonly queriedCode: number;
  constructor(reference: string, code: number) {
    super("MPESA_CALLBACK_QUERY_MISMATCH");
    this.queriedReference = reference;
    this.queriedCode = code;
  }
}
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
  // Daraja business time is Nairobi (UTC+03:00), regardless of the host timezone.
  return new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 19).replace(/\D/g, "");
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
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  const body = parseJson(await response.json().catch(() => null));
  const token = string(body.access_token);
  if (!response.ok || !token) throw new Error("MPESA_AUTHENTICATION_FAILED");
  return token;
}

async function darajaRequest(path: string, payload: Json) {
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
    });
  } catch { throw new Error("MPESA_REQUEST_OUTCOME_UNKNOWN"); }
  const body = parseJson(await response.json().catch(() => null));
  if (!response.ok) throw new Error(response.status >= 500 || response.status === 408 ? "MPESA_REQUEST_OUTCOME_UNKNOWN" : "MPESA_REQUEST_FAILED");
  return body;
}

function passwordAt(time: string) {
  return Buffer.from(`${shortcode()}${passkey()}${time}`).toString("base64");
}

function callbackUrl(token: string) {
  const value = process.env.MPESA_CALLBACK_URL || "";
  let url: URL;
  try { url = new URL(value); } catch { throw new IntegrationNotConfiguredError("Daraja HTTPS callback URL"); }
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search || !url.pathname.replace(/\/$/, "").endsWith("/api/payments/webhooks/mpesa")) throw new IntegrationNotConfiguredError("Daraja HTTPS callback URL");
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("MPESA_CALLBACK_TOKEN_INVALID");
  url.pathname = `${url.pathname.replace(/\/$/, "")}/${token}`;
  return url.toString();
}

export function readStkCallback(rawBody: Uint8Array): StkCallback {
  let payload: Json;
  try { payload = parseJson(JSON.parse(Buffer.from(rawBody).toString("utf8"))); }
  catch { throw new Error("MPESA_CALLBACK_INVALID"); }
  const body = parseJson(payload.Body);
  const callback = parseJson(body.stkCallback);
  const checkoutRequestId = string(callback.CheckoutRequestID);
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(checkoutRequestId)) throw new Error("MPESA_CHECKOUT_REFERENCE_INVALID");
  const codeText = string(callback.ResultCode);
  const resultCode = Number(codeText);
  if (!/^-?\d{1,9}$/.test(codeText)) throw new Error("MPESA_CALLBACK_RESULT_INVALID");
  const items = parseJson(callback.CallbackMetadata).Item;
  const values = (name: string) => Array.isArray(items) ? items.map(parseJson).filter(item => item.Name === name) : [];
  const amounts = values("Amount"), receipts = values("MpesaReceiptNumber");
  const reported = amounts.length === 1 ? string(amounts[0].Value) : "";
  const receipt = receipts.length === 1 ? string(receipts[0].Value) : "";
  return { checkoutRequestId, resultCode, amount: /^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(reported) ? formatKes(parseKes(reported)) : null,
    receiptNumber: /^[A-Z0-9]{8,32}$/.test(receipt) ? receipt : null };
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
    const partyB = process.env.MPESA_PARTY_B || shortcode();
    if (!/^\d{5,7}$/.test(partyB)) throw new IntegrationNotConfiguredError("Daraja receiving shortcode or till");
    const response = await darajaRequest("/mpesa/stkpush/v1/processrequest", {
      BusinessShortCode: shortcode(),
      Password: passwordAt(time),
      Timestamp: time,
      TransactionType: transactionType,
      Amount: amount,
      PartyA: phoneNumber,
      PartyB: partyB,
      PhoneNumber: phoneNumber,
      CallBackURL: callbackUrl(input.callbackToken),
      AccountReference: input.orderNumber.replace(/[^a-z0-9]/gi, "").slice(-12),
      TransactionDesc: "Resin artwork",
    });
    const providerReference = string(response.CheckoutRequestID);
    if (string(response.ResponseCode) && string(response.ResponseCode) !== "0") throw new Error("MPESA_INITIATION_REJECTED");
    if (string(response.ResponseCode) !== "0" || !/^[A-Za-z0-9_-]{8,128}$/.test(providerReference) || !string(response.MerchantRequestID)) throw new Error("MPESA_REQUEST_OUTCOME_UNKNOWN");
    return { providerReference, customerAction: { kind: "PROMPT", message: "M-Pesa prompt sent. Enter your M-Pesa PIN on your phone to complete payment." } };
  }

  async verifyCallback(callback: StkCallback): Promise<VerifiedPaymentEvent> {
    assertConfigured();
    const time = timestamp();
    const query = await darajaRequest("/mpesa/stkpushquery/v1/query", {
      BusinessShortCode: shortcode(),
      Password: passwordAt(time),
      Timestamp: time,
      CheckoutRequestID: callback.checkoutRequestId,
    });
    const resultCodeText = string(query.ResultCode);
    const resultCode = Number(resultCodeText);
    if (string(query.ResponseCode) !== "0" || !string(query.CheckoutRequestID) || !/^-?\d+$/.test(resultCodeText) || !Number.isSafeInteger(resultCode)) {
      throw new Error("MPESA_QUERY_NOT_FINAL");
    }
    const queriedReference = string(query.CheckoutRequestID);
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(queriedReference)) throw new Error("MPESA_QUERY_NOT_FINAL");
    if (queriedReference !== callback.checkoutRequestId || resultCode !== callback.resultCode) throw new DarajaQueryConflict(queriedReference, resultCode);
    const eventId = `mpesa:${callback.checkoutRequestId}:${createHash("sha256").update(String(resultCode)).digest("hex").slice(0, 16)}`;
    const event = { eventId, providerReference: callback.checkoutRequestId, currency: "KES" as const, occurredAt: new Date() };
    if (resultCode !== 0) return { ...event, status: resultCode === 1032 ? "CANCELLED" : "FAILED" };
    if (callback.amount === null) throw new Error("MPESA_CALLBACK_AMOUNT_MISSING");
    return { ...event, status: "SUCCEEDED", amount: callback.amount };
  }

  async refund(): Promise<{ refundReference: string }> {
    throw new IntegrationNotConfiguredError("Automated M-Pesa refunds; record refunds manually after processing them in the M-Pesa business portal");
  }
}

export function getPaymentProvider(provider: string): PaymentProvider {
  if (provider !== "mpesa") throw new Error("PAYMENT_PROVIDER_UNSUPPORTED");
  return new DarajaProvider();
}
