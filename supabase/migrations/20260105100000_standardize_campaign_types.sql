-- Migration: standardize_campaign_types
-- Description: Updates existing campaigns to 'bucket' or 'drive' and adds check constraint.

-- 1. Update existing records
UPDATE public.campaigns
SET campaign_type = CASE
    WHEN goal_amount > 0 OR end_date IS NOT NULL THEN 'drive'
    ELSE 'bucket'
END;

-- 2. Add validation constraint
ALTER TABLE public.campaigns
    DROP CONSTRAINT IF EXISTS check_campaign_type;

ALTER TABLE public.campaigns
    ADD CONSTRAINT check_campaign_type 
    CHECK (campaign_type IN ('bucket', 'drive'));

-- 3. Add comment for documentation
COMMENT ON COLUMN public.campaigns.campaign_type IS 'Type of campaign: "bucket" (ongoing, no specific goal) or "drive" (time-bound/goal-based)';
