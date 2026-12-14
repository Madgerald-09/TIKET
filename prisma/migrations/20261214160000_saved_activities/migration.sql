CREATE TABLE public."SavedActivity" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SavedActivity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SavedActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SavedActivity_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES public."Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SavedActivity_userId_eventId_key" ON public."SavedActivity"("userId", "eventId");
CREATE INDEX "SavedActivity_userId_createdAt_idx" ON public."SavedActivity"("userId", "createdAt");
ALTER TABLE public."SavedActivity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."SavedActivity" FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public."SavedActivity" TO tiket_app;
CREATE POLICY tiket_saved_activity_read ON public."SavedActivity" FOR SELECT TO tiket_app USING ("userId" = tiket_security.actor_id());
CREATE POLICY tiket_saved_activity_create ON public."SavedActivity" FOR INSERT TO tiket_app WITH CHECK (
  "userId" = tiket_security.actor_id() AND tiket_security.public_event("eventId")
);
CREATE POLICY tiket_saved_activity_delete ON public."SavedActivity" FOR DELETE TO tiket_app USING ("userId" = tiket_security.actor_id());
