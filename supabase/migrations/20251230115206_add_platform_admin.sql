-- Make shul_id nullable in user_roles to support global roles
ALTER TABLE "public"."user_roles" ALTER COLUMN "shul_id" DROP NOT NULL;

-- Add platform_admin to app_role enum
-- Note: 'ALTER TYPE ... ADD VALUE' cannot run inside a transaction block normally, 
-- but Supabase migrations sometimes handle this. If it fails, we might need to run it separately.
-- However, standard postgres requires it to be outside tx or in specific way. 
-- For safety in this script, we assume typical Supabase usage.
ALTER TYPE "public"."app_role" ADD VALUE IF NOT EXISTS 'platform_admin';

-- Create policy for platform_admin to view all shuls
DROP POLICY IF EXISTS "Platform admins can view all shuls" ON public."shuls";
CREATE POLICY "Platform admins can view all shuls"
    ON "public"."shuls"
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM user_roles 
            WHERE user_id = auth.uid() 
            AND role = 'platform_admin'
        )
    );

-- Create policy for platform_admin to view all users
DROP POLICY IF EXISTS "Platform admins can view all users" ON public."users";
CREATE POLICY "Platform admins can view all users"
    ON "public"."users"
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM user_roles 
            WHERE user_id = auth.uid() 
            AND role = 'platform_admin'
        )
    );

-- Create policy for platform_admin to view all user_roles
DROP POLICY IF EXISTS "Platform admins can view all user_roles" ON public."user_roles";
CREATE POLICY "Platform admins can view all user_roles"
    ON "public"."user_roles"
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM user_roles ur
            WHERE ur.user_id = auth.uid() 
            AND ur.role = 'platform_admin'
        )
    );
