BEGIN;
ALTER TABLE "payments"
  ADD COLUMN "callback_token_hash" TEXT,
  ADD COLUMN "callback_reference" TEXT,
  ADD COLUMN "callback_result_code" INTEGER,
  ADD COLUMN "callback_amount" DECIMAL(12,2),
  ADD COLUMN "mpesa_receipt_number" TEXT,
  ADD COLUMN "callback_received_at" TIMESTAMP(3),
  ADD COLUMN "reconciliation_issue" TEXT,
  ADD COLUMN "next_verification_at" TIMESTAMP(3),
  ADD COLUMN "verification_attempts" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "payments_callback_token_hash_key" ON "payments"("callback_token_hash");
CREATE INDEX "payments_next_verification_at_idx" ON "payments"("next_verification_at");
COMMIT;
