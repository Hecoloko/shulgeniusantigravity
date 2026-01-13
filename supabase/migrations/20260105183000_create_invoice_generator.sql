-- Function to generate invoices from active manual-billing subscriptions (Pledges)
CREATE OR REPLACE FUNCTION generate_recurring_invoices()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_subscription RECORD;
    v_invoice_id uuid;
    v_count integer := 0;
BEGIN
    -- Loop through active subscriptions that are due for billing and are manual (not auto-charged by Stripe)
    FOR v_subscription IN 
        SELECT * FROM subscriptions 
        WHERE status = 'active' 
        AND billing_type = 'manual'
        AND next_billing_date <= CURRENT_DATE
    LOOP
        -- Create Invoice
        INSERT INTO invoices (
            shul_id,
            person_id,
            subscription_id,
            campaign_id,
            total_amount,
            balance_due,
            status,
            invoice_date,
            due_date,
            description,
            created_at
        ) VALUES (
            v_subscription.shul_id,
            v_subscription.person_id,
            v_subscription.id,
            v_subscription.campaign_id,
            v_subscription.amount, -- Installment amount
            v_subscription.amount, -- Full balance due
            'sent', -- Mark as sent/open
            CURRENT_DATE,
            CURRENT_DATE + INTERVAL '30 days', -- Net 30
            'Pledge Installment: ' || v_subscription.subscription_name,
            NOW()
        ) RETURNING id INTO v_invoice_id;

        -- Update Subscription: Advance date and increment count
        UPDATE subscriptions
        SET 
            next_billing_date = CASE 
                WHEN frequency = 'monthly' THEN next_billing_date + INTERVAL '1 month'
                WHEN frequency = 'yearly' THEN next_billing_date + INTERVAL '1 year'
                WHEN frequency = 'weekly' THEN next_billing_date + INTERVAL '1 week'
                ELSE next_billing_date + INTERVAL '1 month' -- Default
            END,
            installments_paid = COALESCE(installments_paid, 0) + 1
        WHERE id = v_subscription.id;

        -- Check if Pedge is Fulfilled (if max installments reached)
        IF v_subscription.number_of_installments IS NOT NULL THEN
             UPDATE subscriptions
             SET status = 'completed'
             WHERE id = v_subscription.id 
             AND installments_paid >= number_of_installments;
        END IF;

        v_count := v_count + 1;
    END LOOP;

    RETURN json_build_object(
        'success', true,
        'invoices_generated', v_count
    );
END;
$$;
