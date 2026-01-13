CREATE OR REPLACE FUNCTION process_payment(
    p_shul_id uuid,
    p_person_id uuid,
    p_invoice_id uuid,
    p_amount numeric,
    p_payment_method text,
    p_payment_date date,
    p_reference_number text DEFAULT NULL,
    p_notes text DEFAULT NULL,
    p_processor_account_id uuid DEFAULT NULL,
    p_processor_transaction_id text DEFAULT NULL,
    p_metadata jsonb DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_payment_id uuid;
    v_invoice_total numeric;
    v_invoice_paid numeric;
    v_campaign_id uuid;
    v_remaining_on_invoice numeric;
    v_payment_for_invoice numeric;
    v_donation_amount numeric;
    v_donation_invoice_id uuid;
    v_donation_campaign_id uuid;
    v_new_amount_paid numeric;
    v_new_balance_due numeric;
    v_new_status text;
BEGIN
    -- 1. Get Invoice Details (including campaign_id)
    SELECT total_amount, amount_paid, campaign_id INTO v_invoice_total, v_invoice_paid, v_campaign_id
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
        shul_id,
        person_id,
        amount,
        payment_date,
        payment_method,
        reference_number,
        status,
        notes,
        processor_account_id,
        processor_transaction_id,
        metadata,
        campaign_id
    ) VALUES (
        p_shul_id,
        p_person_id,
        p_amount,
        p_payment_date,
        p_payment_method,
        p_reference_number,
        'completed',
        p_notes,
        p_processor_account_id,
        p_processor_transaction_id,
        p_metadata,
        v_campaign_id -- Link to Invoice's campaign
    ) RETURNING id INTO v_payment_id;

    -- 4. Handle Original Invoice Payment
    IF v_payment_for_invoice > 0 THEN
        -- Insert Application
        INSERT INTO payment_applications (
            payment_id,
            invoice_id,
            amount
        ) VALUES (
            v_payment_id,
            p_invoice_id,
            v_payment_for_invoice
        );

        -- Update Invoice
        v_new_amount_paid := COALESCE(v_invoice_paid, 0) + v_payment_for_invoice;
        v_new_balance_due := v_invoice_total - v_new_amount_paid;
        
        IF v_new_balance_due <= 0.01 THEN -- tolerance for float issues
            v_new_status := 'paid';
            v_new_balance_due := 0; -- force zero
        ELSE
            v_new_status := 'partial';
        END IF;

        -- This UPDATE will fire the trigger to update people.balance
        UPDATE invoices
        SET 
            amount_paid = v_new_amount_paid,
            balance_due = v_new_balance_due,
            status = v_new_status
        WHERE id = p_invoice_id;
    END IF;

    -- 5. Handle Donation (Overpayment)
    IF v_donation_amount > 0 THEN
        -- Find Donation Campaign (Override original invoice campaign for the donation part)
        SELECT id INTO v_donation_campaign_id 
        FROM campaigns 
        WHERE shul_id = p_shul_id 
        AND (name ILIKE 'General Donations' OR name ILIKE 'Donation%' OR name ILIKE 'General%')
        ORDER BY name ASC 
        LIMIT 1;

        -- If no campaign found, create one or use first available (fallback)
        IF v_donation_campaign_id IS NULL THEN
             SELECT id INTO v_donation_campaign_id FROM campaigns WHERE shul_id = p_shul_id LIMIT 1;
        END IF;

        -- Create Donation Invoice
        -- This INSERT will fire the trigger to update people.balance (though balance_due is 0)
        INSERT INTO invoices (
            shul_id,
            person_id,
            invoice_date,
            due_date,
            description,
            total_amount,
            subtotal,
            balance_due,
            amount_paid,
            paid,
            status,
            legacy_campaign,
            campaign_id
        ) VALUES (
            p_shul_id,
            p_person_id,
            p_payment_date,
            p_payment_date,
            'General Donation (Overpayment)',
            v_donation_amount,
            v_donation_amount,
            0, -- Fully paid immediately
            v_donation_amount,
            true,
            'paid',
            'General Donations',
            v_donation_campaign_id
        ) RETURNING id INTO v_donation_invoice_id;
        
        -- Insert Application
        INSERT INTO payment_applications (
            payment_id,
            invoice_id,
            amount
        ) VALUES (
            v_payment_id,
            v_donation_invoice_id,
            v_donation_amount
        );
    END IF;

    -- 6. Update Member Stats (Last Donation Date/Amount) - kept separate from balance
    UPDATE people
    SET 
        -- usage of balance here is REMOVED, relying on trigger
        last_donation = CASE WHEN v_donation_amount > 0 THEN v_donation_amount ELSE last_donation END,
        last_donation_date = CASE WHEN v_donation_amount > 0 THEN p_payment_date ELSE last_donation_date END
    WHERE id = p_person_id;

    -- Return success
    RETURN json_build_object(
        'success', true,
        'payment_id', v_payment_id,
        'donation_amount', v_donation_amount,
        'donation_invoice_id', v_donation_invoice_id
    );

EXCEPTION WHEN OTHERS THEN
    RAISE;
END;
$$;
