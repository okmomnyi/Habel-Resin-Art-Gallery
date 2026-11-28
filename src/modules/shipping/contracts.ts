export interface DeliveryAddress {
  county: string;
  town: string;
  area?: string;
  postalCode?: string;
}

export interface ShippingParcel {
  weightGrams?: number;
  fragile: boolean;
  declaredValue: string;
}

export interface CourierRate {
  serviceCode: string;
  serviceName: string;
  amount: string;
  currency: "KES";
  estimatedDays?: number;
}

export interface CourierProvider {
  readonly name: string;
  getRates(input: { origin: DeliveryAddress; destination: DeliveryAddress; parcel: ShippingParcel }): Promise<readonly CourierRate[]>;
  book(input: { orderNumber: string; origin: DeliveryAddress; destination: DeliveryAddress; parcel: ShippingParcel; serviceCode: string }): Promise<{ courierReference: string; trackingNumber?: string; trackingUrl?: string }>;
  getTracking(input: { courierReference: string; trackingNumber?: string }): Promise<{ status: string; events: readonly { occurredAt: Date; description: string }[] }>;
}

export class UnconfiguredCourierProvider implements CourierProvider {
  readonly name: string;
  constructor(name: string) { this.name = name; }
  async getRates(): Promise<readonly CourierRate[]> { throw new Error(`${this.name} courier is not configured`); }
  async book(): Promise<{ courierReference: string }> { throw new Error(`${this.name} courier is not configured`); }
  async getTracking(): Promise<{ status: string; events: readonly { occurredAt: Date; description: string }[] }> { throw new Error(`${this.name} courier is not configured`); }
}

/** Manual booking captures operator-provided facts; it never invents a rate or tracking status. */
export interface ManualShipmentRecord {
  courierName: string;
  deliveryCost: string;
  trackingNumber?: string;
  trackingUrl?: string;
  dispatchedAt?: Date;
  status: "PENDING" | "READY_FOR_DISPATCH" | "BOOKED" | "DISPATCHED" | "IN_TRANSIT" | "DELIVERED" | "FAILED" | "CANCELLED" | "RETURNED";
  proofOfDeliveryUrl?: string;
}
