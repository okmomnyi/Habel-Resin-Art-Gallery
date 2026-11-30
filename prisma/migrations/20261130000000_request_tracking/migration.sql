BEGIN;
CREATE SEQUENCE "custom_request_tracking_seq" START WITH 100001;
CREATE SEQUENCE "return_request_tracking_seq" START WITH 100001;
ALTER TABLE "custom_requests"
  ADD COLUMN "tracking_number" TEXT NOT NULL DEFAULT ('ART-' || nextval('custom_request_tracking_seq')::text),
  ADD COLUMN "rejection_reason" TEXT;
ALTER TABLE "return_requests"
  ADD COLUMN "tracking_number" TEXT NOT NULL DEFAULT ('RET-' || nextval('return_request_tracking_seq')::text);
ALTER SEQUENCE "custom_request_tracking_seq" OWNED BY "custom_requests"."tracking_number";
ALTER SEQUENCE "return_request_tracking_seq" OWNED BY "return_requests"."tracking_number";
CREATE UNIQUE INDEX "custom_requests_tracking_number_key" ON "custom_requests"("tracking_number");
CREATE UNIQUE INDEX "return_requests_tracking_number_key" ON "return_requests"("tracking_number");
COMMIT;
