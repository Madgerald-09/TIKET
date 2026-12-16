INSERT INTO public."Organization" AS org ("id", "name", "slug", "description", "status", "verifiedAt", "createdAt", "updatedAt")
VALUES (
  'tiket-platform',
  'TIKÉT',
  'tiket-platform',
  'Internal platform-managed event tenant.',
  'VERIFIED',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("id") DO UPDATE
SET "name" = EXCLUDED."name",
    "slug" = EXCLUDED."slug",
    "description" = EXCLUDED."description",
    "status" = 'VERIFIED',
    "verifiedAt" = COALESCE(org."verifiedAt", CURRENT_TIMESTAMP),
    "updatedAt" = CURRENT_TIMESTAMP;
