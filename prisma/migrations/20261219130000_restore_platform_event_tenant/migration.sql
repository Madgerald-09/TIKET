-- Platform-created events use this internal tenant. Earlier migration history
-- is intact, but production had lost the tenant row, causing event inserts to
-- fail their organization foreign key. Restore only this reserved row.
INSERT INTO public."Organization" AS organization
  ("id", "name", "slug", "description", "status", "verifiedAt", "createdAt", "updatedAt")
VALUES
  ('tiket-platform', 'TIKÉT', 'tiket-platform', 'Internal platform-managed event tenant.', 'VERIFIED', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO UPDATE
SET "name" = EXCLUDED."name",
    "slug" = EXCLUDED."slug",
    "description" = EXCLUDED."description",
    "status" = 'VERIFIED',
    "verifiedAt" = COALESCE(organization."verifiedAt", CURRENT_TIMESTAMP),
    "updatedAt" = CURRENT_TIMESTAMP;
