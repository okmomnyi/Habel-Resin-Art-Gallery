-- New online attempts are recorded as Paystack for both card and Paystack-enabled local channels.
-- Retain prior enum values for compatibility with existing/historical records.
ALTER TYPE "PaymentMethod" ADD VALUE 'PAYSTACK';
ALTER TYPE "PaymentProvider" ADD VALUE 'PAYSTACK';
