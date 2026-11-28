CREATE TABLE "shipping_options" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "estimated_days" INTEGER,
    "provider" VARCHAR(80) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipping_options_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "shipping_options_code_key" ON "shipping_options"("code");
CREATE INDEX "shipping_options_is_active_display_order_idx" ON "shipping_options"("is_active", "display_order");
