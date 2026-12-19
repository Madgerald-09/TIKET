-- Restore the built-in platform categories if they were removed after their
-- original seed migrations. Preserve existing category IDs and names where the
-- expected slug already exists, and leave organization-owned categories alone.
UPDATE public."EventCategory"
SET "isSystem" = TRUE,
    active = TRUE
WHERE "organizationId" IS NULL
  AND slug IN (
    'church-trips',
    'conferences',
    'youth-events',
    'retreats',
    'religious-celebrations',
    'seminars',
    'workshops',
    'community-events',
    'charity-events'
  );

INSERT INTO public."EventCategory" ("id", "organizationId", "name", "slug", "isSystem", active)
SELECT
  'c' || substring(md5(category.slug) FROM 1 FOR 24),
  NULL,
  category.name,
  category.slug,
  TRUE,
  TRUE
FROM (
  VALUES
    ('Church Trips', 'church-trips'),
    ('Conferences', 'conferences'),
    ('Youth Events', 'youth-events'),
    ('Retreats', 'retreats'),
    ('Religious Celebrations', 'religious-celebrations'),
    ('Seminars', 'seminars'),
    ('Workshops', 'workshops'),
    ('Community Events', 'community-events'),
    ('Charity Events', 'charity-events')
) AS category(name, slug)
WHERE NOT EXISTS (
  SELECT 1
  FROM public."EventCategory" existing
  WHERE existing."organizationId" IS NULL
    AND existing.slug = category.slug
)
ON CONFLICT ("id") DO NOTHING;
