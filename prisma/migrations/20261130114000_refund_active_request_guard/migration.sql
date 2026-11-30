ALTER TABLE "Refund" ADD COLUMN "activeKey" TEXT;

CREATE UNIQUE INDEX "Refund_activeKey_key" ON "Refund"("activeKey");
