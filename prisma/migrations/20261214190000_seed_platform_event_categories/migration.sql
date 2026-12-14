UPDATE public."EventCategory"
SET "isSystem" = TRUE, active = TRUE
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

INSERT INTO public."EventCategory" ("id", "organizationId", "name", "slug", "isSystem", "active")
SELECT
    'c' || substring(md5(default_category.slug) from 1 for 24),
    NULL,
    default_category.name,
    default_category.slug,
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
) AS default_category(name, slug)
WHERE NOT EXISTS (
    SELECT 1
    FROM public."EventCategory" existing_category
    WHERE existing_category."organizationId" IS NULL
      AND existing_category.slug = default_category.slug
);
