CREATE OR REPLACE FUNCTION get_statement_data(
    p_shul_id uuid,
    p_person_id uuid,
    p_start_date timestamptz,
    p_end_date timestamptz
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_opening_invoiced numeric := 0;
    v_opening_paid numeric := 0;
    v_opening_balance numeric := 0;
    v_transactions json;
BEGIN
    -- 1. Calculate Opening Balance
    -- Sum of all invoices before start date
    SELECT COALESCE(SUM(total_amount), 0)
    INTO v_opening_invoiced
    FROM invoices
    WHERE shul_id = p_shul_id 
    AND customer_id = p_person_id 
    AND created_at < p_start_date
    AND status != 'cancelled';

    -- Sum of all payments before start date
    SELECT COALESCE(SUM(amount), 0)
    INTO v_opening_paid
    FROM payments
    WHERE shul_id = p_shul_id 
    AND person_id = p_person_id
    AND payment_date < p_start_date::date -- payments use 'payment_date' (date or string?), let's assume 'payment_date' is comparable. 
    -- Looking at types: 'payment_date' is string in Typescript but likely date/timestamp in DB.
    -- To be safe, cast to timestamp or date.
    AND status = 'completed';

    v_opening_balance := v_opening_invoiced - v_opening_paid;

    -- 2. Fetch Transactions
    -- We'll combine Invoices and Payments into a JSON array
    WITH invoice_txns AS (
        SELECT 
            id,
            created_at as date,
            'invoice' as type,
            title as description,
            total_amount as amount,
            (total_amount) as effect -- Increases balance
        FROM invoices
        WHERE shul_id = p_shul_id 
        AND customer_id = p_person_id 
        AND created_at >= p_start_date 
        AND created_at <= p_end_date
        AND status != 'cancelled'
    ),
    payment_txns AS (
        SELECT 
            id,
            payment_date::timestamptz as date, -- CAST to ensure type match
            'payment' as type,
            COALESCE(notes, 'Payment') as description,
            amount,
            (-amount) as effect -- Decreases balance
        FROM payments
        WHERE shul_id = p_shul_id 
        AND person_id = p_person_id
        AND payment_date >= p_start_date::date
        AND payment_date <= p_end_date::date
        AND status = 'completed'
    ),
    combined_txns AS (
        SELECT * FROM invoice_txns
        UNION ALL
        SELECT * FROM payment_txns
        ORDER BY date ASC
    )
    SELECT json_agg(combined_txns) INTO v_transactions FROM combined_txns;

    -- Return JSON object
    RETURN json_build_object(
        'opening_balance', v_opening_balance,
        'transactions', COALESCE(v_transactions, '[]'::json)
    );
END;
$$;
