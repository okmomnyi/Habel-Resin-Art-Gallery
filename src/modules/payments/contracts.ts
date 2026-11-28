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
}

export interface ProviderPaymentInstruction {
  providerReference: string;
  /** User-facing redirect/checkout URL, if supported by the provider. */
  redirectUrl?: string;
  /** Optional provider-specific next step; it never represents a successful payment. */
  customerAction?: { kind: "PROMPT" | "REDIRECT"; message: string };
}

export interface VerifiedPaymentEvent {
  eventId: string;
  providerReference: string;
  merchantReference?: string;
  status: "SUCCEEDED" | "FAILED" | "CANCELLED";
  /** Daraja query confirms the server-created STK request by checkout ID; it does not return a trusted amount. */
  amount?: string;
  currency: "KES";
  occurredAt: Date;
}

export interface PaymentProvider {
  readonly name: string;
  initiate(input: PaymentInitiation): Promise<ProviderPaymentInstruction>;
  verifyWebhook(rawBody: Uint8Array, headers: Headers): Promise<VerifiedPaymentEvent>;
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
  async verifyWebhook(): Promise<VerifiedPaymentEvent> { throw new IntegrationNotConfiguredError(this.name); }
  async refund(): Promise<{ refundReference: string }> { throw new IntegrationNotConfiguredError(this.name); }
}
