-- Migration: Add Idempotency to Donation Processing
-- Description: Adds unique constraint to payments.processor_transaction_id and updates RPCs to handle duplicates.

-- 1. Hardening: Add Unique Constraint to payments table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 
        FROM pg_constraint 
        WHERE conname = 'payments_processor_transaction_id_key'
    ) THEN
        ALTER TABLE payments 
        ADD CONSTRAINT payments_processor_transaction_id_key 
        UNIQUE (processor_transaction_id);
    END IF;
END $$;

-- 2. Update process_donation_transaction RPC (New Cardknox Flow)
CREATE OR REPLACE FUNCTION process_donation_transaction(
    p_user_id UUID,
    p_amount NUMERIC,
    p_payment_method_id TEXT,
    p_campaign_id UUID,
    p_invoice_number TEXT,
    p_transaction_id TEXT -- New param for Idempotency
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_shul_id UUID;
    v_invoice_id UUID;
    v_payment_id UUID;
    v_existing_payment_id UUID;
BEGIN
    -- 0. Idempotency Check
    SELECT id INTO v_existing_payment_id
    FROM payments
    WHERE processor_transaction_id = p_transaction_id
    LIMIT 1;

    IF v_existing_payment_id IS NOT NULL THEN
        SELECT invoice_id INTO v_invoice_id
        FROM payment_applications
        WHERE payment_id = v_existing_payment_id
        LIMIT 1;

        RETURN json_build_object(
            'success', true,
            'message', 'Duplicate transaction ignored',
            'invoice_id', v_invoice_id,
            'payment_id', v_existing_payment_id
        );
    END IF;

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
        notes,
        processor_transaction_id
    ) VALUES (
        v_shul_id,
        p_user_id,
        p_amount,
        CURRENT_DATE,
        p_payment_method_id,
        'completed',
        'Public Donation',
        p_transaction_id
    ) 
    ON CONFLICT (processor_transaction_id) DO NOTHING
    RETURNING id INTO v_payment_id;

    IF v_payment_id IS NULL THEN
        -- Race condition hit, fetch existing
        SELECT id INTO v_payment_id FROM payments WHERE processor_transaction_id = p_transaction_id;
        RETURN json_build_object(
            'success', true,
            'message', 'Duplicate transaction ignored (race condition)',
            'payment_id', v_payment_id
        );
    END IF;

    -- 4. Payment Application
    INSERT INTO payment_applications (payment_id, invoice_id, amount) 
    VALUES (v_payment_id, v_invoice_id, p_amount);

    -- 5. Update User Stats
    UPDATE people
    SET last_donation = p_amount, last_donation_date = CURRENT_DATE
    WHERE id = p_user_id;

    RETURN json_build_object('success', true, 'invoice_id', v_invoice_id, 'payment_id', v_payment_id);

EXCEPTION WHEN OTHERS THEN RAISE;
END;
$$;


-- 3. Update process_payment RPC (Stripe Webhook Flow)
-- Updated signature to include missing params used by Webhook
CREATE OR REPLACE FUNCTION process_payment(
    p_shul_id uuid,
    p_person_id uuid,
    p_invoice_id uuid,
    p_amount numeric,
    p_payment_method text,
    p_payment_date date,
    p_reference_number text DEFAULT NULL,
    p_notes text DEFAULT NULL,
    p_processor_account_id text DEFAULT NULL,
    p_processor_transaction_id text DEFAULT NULL,
    p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_payment_id uuid;
    v_invoice_total numeric;
    v_invoice_paid numeric;
    v_remaining_on_invoice numeric;
    v_payment_for_invoice numeric;
    v_donation_amount numeric;
    v_donation_invoice_id uuid;
    v_donation_campaign_id uuid;
    v_new_amount_paid numeric;
    v_new_balance_due numeric;
    v_new_status text;
    v_existing_id uuid;
BEGIN
    -- 0. Idempotency Check
    IF p_processor_transaction_id IS NOT NULL THEN
        SELECT id INTO v_existing_id FROM payments WHERE processor_transaction_id = p_processor_transaction_id LIMIT 1;
        IF v_existing_id IS NOT NULL THEN
            RETURN json_build_object('success', true, 'message', 'Duplicate ignored', 'payment_id', v_existing_id);
        END IF;
    END IF;

    -- 1. Get Invoice Details
    SELECT total_amount, amount_paid INTO v_invoice_total, v_invoice_paid
    FROM invoices WHERE id = p_invoice_id;

    v_remaining_on_invoice := v_invoice_total - COALESCE(v_invoice_paid, 0);

    -- 2. Calculate Split
    IF p_amount > v_remaining_on_invoice AND v_remaining_on_invoice >= 0 THEN
        v_payment_for_invoice := v_remaining_on_invoice;
        v_donation_amount := p_amount - v_remaining_on_invoice;
    ELSE
        v_payment_for_invoice := p_amount;
        v_donation_amount := 0;
    END IF;

    -- 3. Insert Payment Record
    INSERT INTO payments (
        shul_id, person_id, amount, payment_date, payment_method, reference_number, status, notes,
        processor_account_id, processor_transaction_id, metadata
    ) VALUES (
        p_shul_id, p_person_id, p_amount, p_payment_date, p_payment_method, p_reference_number, 'completed', p_notes,
        p_processor_account_id, p_processor_transaction_id, p_metadata
    ) 
    ON CONFLICT (processor_transaction_id) DO NOTHING
    RETURNING id INTO v_payment_id;

    -- Handle Race Condition
    IF v_payment_id IS NULL AND p_processor_transaction_id IS NOT NULL THEN
        SELECT id INTO v_payment_id FROM payments WHERE processor_transaction_id = p_processor_transaction_id;
        RETURN json_build_object('success', true, 'message', 'Duplicate ignored', 'payment_id', v_payment_id);
    END IF;

    -- 4. Handle Original Invoice Payment
    IF v_payment_for_invoice > 0 THEN
        INSERT INTO payment_applications (payment_id, invoice_id, amount)
        VALUES (v_payment_id, p_invoice_id, v_payment_for_invoice);

        v_new_amount_paid := COALESCE(v_invoice_paid, 0) + v_payment_for_invoice;
        v_new_balance_due := v_invoice_total - v_new_amount_paid;
        
        IF v_new_balance_due <= 0.01 THEN 
            v_new_status := 'paid'; v_new_balance_due := 0;
        ELSE 
            v_new_status := 'partial'; 
        END IF;

        UPDATE invoices
        SET amount_paid = v_new_amount_paid, balance_due = v_new_balance_due, status = v_new_status
        WHERE id = p_invoice_id;
    END IF;

    -- 5. Handle Donation (Overpayment)
    IF v_donation_amount > 0 THEN
        -- Find Campaign logic (simplified)
        SELECT id INTO v_donation_campaign_id FROM campaigns 
        WHERE shul_id = p_shul_id AND (name ILIKE 'General Donations' OR name ILIKE 'Donation%' OR name ILIKE 'General%')
        ORDER BY name ASC LIMIT 1;

        IF v_donation_campaign_id IS NULL THEN
             SELECT id INTO v_donation_campaign_id FROM campaigns WHERE shul_id = p_shul_id LIMIT 1;
        END IF;

        INSERT INTO invoices (
            shul_id, person_id, invoice_date, due_date, description, total_amount, subtotal, balance_due, amount_paid, paid, status, legacy_campaign
        ) VALUES (
            p_shul_id, p_person_id, p_payment_date, p_payment_date, 'General Donation (Overpayment)',
            v_donation_amount, v_donation_amount, 0, v_donation_amount, true, 'paid', 'General Donations'
        ) RETURNING id INTO v_donation_invoice_id;
        
        INSERT INTO payment_applications (payment_id, invoice_id, amount)
        VALUES (v_payment_id, v_donation_invoice_id, v_donation_amount);
    END IF;

    -- 6. Update Member Balance
    UPDATE people
    SET 
        balance = COALESCE(balance, 0) - v_payment_for_invoice,
        last_donation = CASE WHEN v_donation_amount > 0 THEN v_donation_amount ELSE last_donation END,
        last_donation_date = CASE WHEN v_donation_amount > 0 THEN p_payment_date ELSE last_donation_date END
    WHERE id = p_person_id;

    RETURN json_build_object('success', true, 'payment_id', v_payment_id);

EXCEPTION WHEN OTHERS THEN RAISE;
END;
$$;
