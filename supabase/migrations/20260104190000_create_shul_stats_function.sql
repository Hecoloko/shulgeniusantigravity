-- Create a function to get high-level stats for the dashboard and invoices page
-- This avoids fetching thousands of rows to the client just to sum them up.

CREATE OR REPLACE FUNCTION get_shul_stats(p_shul_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_member_count bigint;
    v_campaign_count bigint;
    v_total_pledged numeric;
    v_total_collected numeric;
    v_total_outstanding numeric;
BEGIN
    -- 1. Member Count
    SELECT COUNT(*) INTO v_member_count
    FROM people
    WHERE shul_id = p_shul_id;

    -- 2. Campaign Count
    SELECT COUNT(*) INTO v_campaign_count
    FROM campaigns
    WHERE shul_id = p_shul_id;

    -- 3. Financials from Invoices
    -- Total Pledged: Sum of all non-cancelled invoices
    -- Total Outstanding: Sum of balance_due of all non-cancelled invoices
    SELECT 
        COALESCE(SUM(total_amount), 0),
        COALESCE(SUM(balance_due), 0)
    INTO 
        v_total_pledged,
        v_total_outstanding
    FROM invoices
    WHERE shul_id = p_shul_id 
    AND status != 'cancelled';

    -- 4. Financials from Payments
    -- Total Collected: Sum of all completed payments
    -- We use the payments table directly to capture all cash-in, even if unapplied (future proofing)
    SELECT COALESCE(SUM(amount), 0) INTO v_total_collected
    FROM payments
    WHERE shul_id = p_shul_id 
    AND status = 'completed';

    -- Return as a JSON object
    RETURN json_build_object(
        'member_count', v_member_count,
        'campaign_count', v_campaign_count,
        'total_pledged', v_total_pledged,
        'total_collected', v_total_collected,
        'total_outstanding', v_total_outstanding
    );
END;
$$;

-- Grant access to authenticated users
GRANT EXECUTE ON FUNCTION get_shul_stats(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION get_shul_stats(uuid) TO service_role;
