-- Delete orphaned auth users that have no corresponding public.users record
-- These were created before the trigger was properly attached
DELETE FROM auth.users 
WHERE id NOT IN (SELECT id FROM public.users WHERE id IS NOT NULL);