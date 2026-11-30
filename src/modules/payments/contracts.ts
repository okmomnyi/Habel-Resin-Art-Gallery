export type PaymentMethod = "MPESA";
export type PaymentStatus = "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export interface PaymentInitiation {
  orderId: string;
  orderNumber: string;
  amount: string;
  currency: "KES";
  customerEmail: string;
  customerPhone: string;
  idempotencyKey: string;
  callbackToken: string;
}

export interface ProviderPaymentInstruction {
  providerReference: string;
  /** User-facing redirect/checkout URL, if supported by the provider. */
  redirectUrl?: string;
  /** Optional provider-specific next step; it never represents a successful payment. */
  customerAction?: { kind: "PROMPT" | "REDIRECT"; message: string };
}

export interface StkCallback {
  checkoutRequestId: string;
  resultCode: number;
  amount: string | null;
  receiptNumber: string | null;
}

export type VerifiedPaymentEvent = {
  eventId: string;
  providerReference: string;
  merchantReference?: string;
  currency: "KES";
  occurredAt: Date;
} & ({ status: "SUCCEEDED"; amount: string } | { status: "FAILED" | "CANCELLED"; amount?: never });

export interface PaymentProvider {
  readonly name: string;
  initiate(input: PaymentInitiation): Promise<ProviderPaymentInstruction>;
  verifyCallback(callback: StkCallback): Promise<VerifiedPaymentEvent>;
  refund(input: { providerReference: string; amount: string; idempotencyKey: string }): Promise<{ refundReference: string }>;
}

export class IntegrationNotConfiguredError extends Error {
  readonly code = "INTEGRATION_NOT_CONFIGURED";
  constructor(integration: string) {
    super(`${integration} integration is not configured`);
    this.name = "IntegrationNotConfiguredError";
  }
}

/** Use until credentials and a real provider adapter are configured. It intentionally cannot succeed. */
export class UnconfiguredPaymentProvider implements PaymentProvider {
  readonly name: string;
  constructor(name: string) { this.name = name; }
  async initiate(): Promise<ProviderPaymentInstruction> { throw new IntegrationNotConfiguredError(this.name); }
  async verifyCallback(): Promise<VerifiedPaymentEvent> { throw new IntegrationNotConfiguredError(this.name); }
  async refund(): Promise<{ refundReference: string }> { throw new IntegrationNotConfiguredError(this.name); }
}
