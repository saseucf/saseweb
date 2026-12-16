-- One-time production cleanup for test records and published past events.
-- Run only after reviewing the matching rows.

BEGIN;

-- Workshop subcategories are now a single Workshop category.
UPDATE public.events
SET event_type = 'Workshop'
WHERE event_type LIKE 'Workshop - %';

-- Remove the explicitly identified test record and title-prefixed test records.
DELETE FROM public.events
WHERE status = 'published'
  AND (
    LOWER(BTRIM(title)) = 'testing'
    OR LOWER(BTRIM(title)) LIKE 'testing %'
  );

-- Remove published events after they have ended.
DELETE FROM public.events
WHERE status = 'published'
  AND end_time < NOW();

COMMIT;
