-- Migration: Create process_donation_transaction RPC
-- Description: Handles donation logic atomically (Invoice + Payment + Balance Update)

CREATE OR REPLACE FUNCTION process_donation_transaction(
    p_user_id UUID,
    p_amount NUMERIC,
    p_payment_method_id TEXT,
    p_campaign_id UUID,
    p_invoice_number TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_shul_id UUID;
    v_invoice_id UUID;
    v_payment_id UUID;
BEGIN
    -- 1. Validate User & Get Context
    SELECT shul_id INTO v_shul_id FROM people WHERE id = p_user_id;
    
    IF v_shul_id IS NULL THEN
        RAISE EXCEPTION 'User not found or not associated with a shul';
    END IF;

    -- 2. Create Invoice (Paid)
    INSERT INTO invoices (
        shul_id,
        person_id,
        invoice_number,
        campaign_id,
        invoice_date,
        due_date,
        description,
        total_amount,
        subtotal,
        balance_due,
        amount_paid,
        paid,
        status
    ) VALUES (
        v_shul_id,
        p_user_id,
        p_invoice_number,
        p_campaign_id,
        CURRENT_DATE,
        CURRENT_DATE,
        'Donation',
        p_amount,
        p_amount,
        0, -- Fully paid
        p_amount,
        true,
        'paid'
    ) RETURNING id INTO v_invoice_id;

    -- 3. Insert Payment Record
    INSERT INTO payments (
        shul_id,
        person_id,
        amount,
        payment_date,
        payment_method,
        status,
        notes
    ) VALUES (
        v_shul_id,
        p_user_id,
        p_amount,
        CURRENT_DATE,
        p_payment_method_id, -- Storing the ID/Token provided
        'completed',
        'Public Donation'
    ) RETURNING id INTO v_payment_id;

    -- 4. Application (Link Invoice <-> Payment)
    INSERT INTO payment_applications (
        payment_id,
        invoice_id,
        amount
    ) VALUES (
        v_payment_id,
        v_invoice_id,
        p_amount
    );

    -- 5. Update User Stats
    -- We update last_donation info. 
    -- We generally do NOT modify balance for a donation that is immediately paid off 
    -- (Net change to debt is 0: +Invoice -Payment = 0). 
    -- Assuming 'balance' tracks DEBT.
    UPDATE people
    SET 
        last_donation = p_amount,
        last_donation_date = CURRENT_DATE
    WHERE id = p_user_id;

    -- 6. Return Result
    RETURN json_build_object(
        'success', true,
        'invoice_id', v_invoice_id,
        'payment_id', v_payment_id
    );

EXCEPTION WHEN OTHERS THEN
    -- Transaction automatically rolls back on exception
    RAISE;
END;
$$;
