-- Migration: Refactor Multi-Tenant User Model
-- Description: Decouples users from a single shul_id.
-- 1. Ensure all users have a corresponding entry in user_roles based on their current shul_id.
-- 2. Drop the shul_id and shul_specific columns from the users table.

BEGIN;

-- 1. Backfill user_roles
-- We want to make sure every user who has a shul_id is a member of that shul.
-- If a role already exists, we do nothing (ON CONFLICT DO NOTHING).
INSERT INTO public.user_roles (user_id, shul_id, role)
SELECT 
    id as user_id, 
    shul_id, 
    'admin' -- Defaulting legacy users to 'admin' as they were likely shul creators/admins
FROM 
    public.users 
WHERE 
    shul_id IS NOT NULL
ON CONFLICT (user_id, shul_id) DO NOTHING;

-- 2. Drop the tight coupling
-- SAFETY FIRST: We are commenting this out for Phase 1. 
-- We will keep the 'shul_id' column as a backup until we verify everything works 100%.
-- ALTER TABLE public.users DROP COLUMN IF EXISTS shul_id;

-- 3. Drop likely legacy columns
-- SAFETY FIRST: Keeping these for now too.
-- ALTER TABLE public.users DROP COLUMN IF EXISTS shul_specific_data;
-- ALTER TABLE public.users DROP COLUMN IF EXISTS legacy_member_id;

COMMIT;
