ALTER TABLE public."Registration"
  ADD COLUMN "ticketDeliveryContact" TEXT;

ALTER TABLE public."Registration"
  DROP CONSTRAINT "Registration_ticketDelivery_check";

ALTER TABLE public."Registration"
  ADD CONSTRAINT "Registration_ticketDelivery_check"
  CHECK ("ticketDelivery" IN ('EMAIL', 'TELEGRAM', 'WHATSAPP', 'PHYSICAL', 'OTHER'));

-- Manual bank transfers need more than the previous 30-minute hold. Preserve
-- current unpaid registrations so their attendees can still submit receipts.
UPDATE public."Registration" r
SET "reservationExpiresAt" = now() + interval '24 hours'
FROM public."Event" e
WHERE r."eventId" = e.id
  AND r.status = 'AWAITING_PAYMENT'
  AND r."reservationExpiresAt" <= now()
  AND e."registrationDeadline" > now();
