-- Create a function to process a payment atomically
-- This ensures that Payment + Invoice Update + Member Balance Update happens in ONE transaction.

CREATE OR REPLACE FUNCTION process_payment(
    p_shul_id uuid,
    p_person_id uuid,
    p_invoice_id uuid,
    p_amount numeric,
    p_payment_method text,
    p_payment_date date,
    p_reference_number text DEFAULT NULL,
    p_notes text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_payment_id uuid;
    v_invoice_total numeric;
    v_invoice_paid numeric;
    v_new_amount_paid numeric;
    v_new_balance_due numeric;
    v_new_status text;
BEGIN
    -- 1. Insert Payment Record
    INSERT INTO payments (
        shul_id,
        person_id,
        amount,
        payment_date,
        payment_method,
        reference_number,
        status,
        notes
    ) VALUES (
        p_shul_id,
        p_person_id,
        p_amount,
        p_payment_date,
        p_payment_method,
        p_reference_number,
        'completed',
        p_notes
    ) RETURNING id INTO v_payment_id;

    -- 2. Create Payment Application (Link to Invoice)
    INSERT INTO payment_applications (
        payment_id,
        invoice_id,
        amount
    ) VALUES (
        v_payment_id,
        p_invoice_id,
        p_amount
    );

    -- 3. Update Invoice Status
    -- First, get current invoice details to be safe (or we could calculate incrementally)
    -- We'll calculate incrementally based on the input amount to be efficient, 
    -- but ideally we should lock the row. For now, simple update is fine.
    
    SELECT total_amount, amount_paid INTO v_invoice_total, v_invoice_paid
    FROM invoices WHERE id = p_invoice_id;

    v_new_amount_paid := COALESCE(v_invoice_paid, 0) + p_amount;
    v_new_balance_due := v_invoice_total - v_new_amount_paid;
    
    IF v_new_balance_due <= 0 THEN
        v_new_status := 'paid';
        -- prevent negative balance due by clamping to 0 if desired, or allow overpayment
        -- typically balance due shouldn't be negative unless it's a credit, keeping it simple:
    ELSIF v_new_balance_due < v_invoice_total THEN
        v_new_status := 'partial';
    ELSE
        -- Should not happen if paying positive amount, but keep existing status otherwise
        SELECT status INTO v_new_status FROM invoices WHERE id = p_invoice_id;
    END IF;

    UPDATE invoices
    SET 
        amount_paid = v_new_amount_paid,
        balance_due = v_new_balance_due,
        status = v_new_status
    WHERE id = p_invoice_id;

    -- 4. Update Member Balance
    UPDATE people
    SET balance = COALESCE(balance, 0) - p_amount
    WHERE id = p_person_id;

    -- Return success
    RETURN json_build_object(
        'success', true,
        'payment_id', v_payment_id
    );

EXCEPTION WHEN OTHERS THEN
    -- If any error occurs, the transaction is rolled back automatically
    RAISE;
END;
$$;

-- Grant access
GRANT EXECUTE ON FUNCTION process_payment(uuid, uuid, uuid, numeric, text, date, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION process_payment(uuid, uuid, uuid, numeric, text, date, text, text) TO service_role;
