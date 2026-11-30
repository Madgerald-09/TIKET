ALTER TABLE "WaitlistEntry" ADD COLUMN "reference" TEXT;
UPDATE "WaitlistEntry" SET "reference" = 'WL-' || upper(replace(gen_random_uuid()::text, '-', '')) WHERE "reference" IS NULL;
ALTER TABLE "WaitlistEntry" ALTER COLUMN "reference" SET NOT NULL;
CREATE UNIQUE INDEX "WaitlistEntry_reference_key" ON "WaitlistEntry"("reference");
