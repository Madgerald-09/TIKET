CREATE OR REPLACE FUNCTION tiket_security.public_event_remaining(event_id text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, tiket_security
AS $$
  SELECT GREATEST(0, e.capacity - COUNT(p.id)::integer)
  FROM public."Event" e
  LEFT JOIN public."Registration" r
    ON r."eventId" = e.id
   AND (
     r.status IN ('APPROVED', 'PAYMENT_PENDING')
     OR (r.status = 'AWAITING_PAYMENT' AND r."reservationExpiresAt" > now())
   )
  LEFT JOIN public."RegistrationParticipant" p ON p."registrationId" = r.id
  WHERE e.id = event_id
    AND e.status = 'PUBLISHED'
    AND e."archivedAt" IS NULL
  GROUP BY e.id, e.capacity
$$;
ALTER FUNCTION tiket_security.public_event_remaining(text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.public_event_remaining(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.public_event_remaining(text) TO tiket_app;

CREATE OR REPLACE FUNCTION tiket_security.public_ticket_category_remaining(category_id text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, tiket_security
AS $$
  SELECT GREATEST(0, c.capacity - COUNT(r.id)::integer)
  FROM public."TicketCategory" c
  JOIN public."Event" e ON e.id = c."eventId"
  LEFT JOIN public."RegistrationParticipant" p ON p."ticketCategoryId" = c.id
  LEFT JOIN public."Registration" r
    ON r.id = p."registrationId"
   AND (
     r.status IN ('APPROVED', 'PAYMENT_PENDING')
     OR (r.status = 'AWAITING_PAYMENT' AND r."reservationExpiresAt" > now())
   )
  WHERE c.id = category_id
    AND c.active = true
    AND e.status = 'PUBLISHED'
    AND e."archivedAt" IS NULL
  GROUP BY c.id, c.capacity
$$;
ALTER FUNCTION tiket_security.public_ticket_category_remaining(text) OWNER TO tiket_rls_owner;
REVOKE ALL ON FUNCTION tiket_security.public_ticket_category_remaining(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tiket_security.public_ticket_category_remaining(text) TO tiket_app;
