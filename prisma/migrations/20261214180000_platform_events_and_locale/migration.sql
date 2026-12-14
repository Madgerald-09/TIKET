-- Existing organization and membership rows remain intact for historical records.
-- New platform-created events use this non-user-facing tenant only to preserve
-- the existing tenant-scoped database and security policies.
CREATE TYPE public."EventPaymentMode" AS ENUM ('FREE', 'PAID');

ALTER TABLE public."User" ADD COLUMN "preferredLanguage" VARCHAR(2);
ALTER TABLE public."User" ADD CONSTRAINT "User_preferredLanguage_check"
  CHECK ("preferredLanguage" IS NULL OR "preferredLanguage" IN ('am', 'en'));

ALTER TABLE public."Event"
  ADD COLUMN "venue" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "registrationOpensAt" TIMESTAMP(3),
  ADD COLUMN "maxTicketsPerUser" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN "paymentMode" public."EventPaymentMode" NOT NULL DEFAULT 'PAID',
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'ETB',
  ADD COLUMN "archivedAt" TIMESTAMP(3);

UPDATE public."Event" e
SET "paymentMode" = CASE
  WHEN EXISTS (SELECT 1 FROM public."TicketCategory" t WHERE t."eventId" = e.id AND t.price > 0)
    THEN 'PAID'::public."EventPaymentMode"
  ELSE 'FREE'::public."EventPaymentMode"
END;

ALTER TABLE public."Event" ADD CONSTRAINT "Event_maxTicketsPerUser_check"
  CHECK ("maxTicketsPerUser" BETWEEN 1 AND 100);

ALTER TABLE public."Registration"
  ADD COLUMN "paymentMethodId" TEXT,
  ADD COLUMN "paymentDestinationSnapshot" JSONB;
ALTER TABLE public."Registration"
  ADD CONSTRAINT "Registration_paymentMethodId_fkey"
  FOREIGN KEY ("paymentMethodId") REFERENCES public."PaymentMethod"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Registration_paymentMethodId_idx" ON public."Registration"("paymentMethodId");

ALTER TABLE public."PaymentMethod"
  ADD COLUMN "eventId" TEXT,
  ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'ETB';
ALTER TABLE public."PaymentMethod"
  ADD CONSTRAINT "PaymentMethod_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES public."Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
DROP INDEX public."PaymentMethod_organizationId_name_key";
CREATE UNIQUE INDEX "PaymentMethod_eventId_name_key" ON public."PaymentMethod"("eventId", "name");
CREATE INDEX "PaymentMethod_eventId_active_idx" ON public."PaymentMethod"("eventId", "active");

ALTER TABLE public."Payment" ADD COLUMN "destinationSnapshot" JSONB;

-- Preserve the receiving-account details that were associated with existing
-- payment submissions before later payment-method edits can change them.
UPDATE public."Payment" p
SET "destinationSnapshot" = jsonb_build_object(
  'name', m.name,
  'provider', m.name,
  'accountHolder', m."accountHolder",
  'accountNumber', m."accountNumber",
  'instructions', m.instructions,
  'externalUrl', m."externalUrl",
  'currency', m.currency
)
FROM public."PaymentMethod" m
WHERE m.id = p."paymentMethodId";

UPDATE public."Registration" r
SET "paymentMethodId" = latest."paymentMethodId",
    "paymentDestinationSnapshot" = latest."destinationSnapshot"
FROM (
  SELECT DISTINCT ON (p."registrationId") p."registrationId", p."paymentMethodId", p."destinationSnapshot"
  FROM public."Payment" p
  ORDER BY p."registrationId", p."submittedAt" DESC
) latest
WHERE latest."registrationId" = r.id;

INSERT INTO public."Organization" (id, name, slug, description, status, "createdAt", "updatedAt")
VALUES ('tiket-platform', 'TIKÉT', 'tiket-platform', 'Internal platform-managed event tenant.', 'VERIFIED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public."PlatformSetting" (key, value, "updatedAt")
VALUES ('defaultLocale', '"am"'::jsonb, CURRENT_TIMESTAMP)
ON CONFLICT (key) DO NOTHING;

-- Keep historical tenant rows and records, while making the public event policy
-- serve only events managed by the platform's internal tenant.
CREATE OR REPLACE FUNCTION tiket_security.public_event(event_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, tiket_security, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public."Event" e
    JOIN public."Organization" o ON o.id = e."organizationId"
    WHERE e.id = event_id AND e."organizationId" = 'tiket-platform'
      AND e.status = 'PUBLISHED' AND e."archivedAt" IS NULL AND o.status = 'VERIFIED'
  )
$$;
ALTER FUNCTION tiket_security.public_event(text) OWNER TO tiket_rls_owner;
GRANT EXECUTE ON FUNCTION tiket_security.public_event(text) TO tiket_app;
