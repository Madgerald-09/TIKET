ALTER TABLE public."Registration"
  ADD COLUMN "ticketDelivery" TEXT NOT NULL DEFAULT 'EMAIL';

ALTER TABLE public."Registration"
  ADD CONSTRAINT "Registration_ticketDelivery_check"
  CHECK ("ticketDelivery" IN ('EMAIL', 'PHYSICAL'));
